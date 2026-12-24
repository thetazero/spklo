//! spike.losha.dev: the web app and the log of games behind it. See server/README.md.

mod log;

use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::SystemTime;
use std::{env, io, process};

use axum::Router;
use axum::extract::{DefaultBodyLimit, Json, State};
use axum::http::{HeaderMap, StatusCode, Uri, header};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use serde::Deserialize;
use serde_json::json;
use sha2::{Digest, Sha256};
use tokio::signal::unix::{SignalKind, signal};

use log::{AppendError, Change, Log};

static FILES: &[(&str, &[u8])] = include!(concat!(env!("OUT_DIR"), "/files.rs"));

struct App {
    log: Mutex<Log>,
    /// SHA-256 of the token that may write. Without one, nobody can.
    token: Option<[u8; 32]>,
}
type Shared = State<Arc<App>>;

fn error(code: StatusCode, message: impl Into<String>) -> Response {
    (code, Json(json!({ "error": message.into() }))).into_response()
}

fn games_json(log: &Log) -> Json<serde_json::Value> {
    Json(json!({ "events": log.state().events, "games": log.state().games(), "variants": log.state().variants() }))
}

async fn games(State(app): Shared) -> impl IntoResponse {
    ([(header::CACHE_CONTROL, "no-cache")], games_json(&app.log.lock().unwrap()))
}

async fn raw_log(State(app): Shared) -> impl IntoResponse {
    let headers = [(header::CONTENT_TYPE, "application/x-ndjson"), (header::CACHE_CONTROL, "no-cache")];
    (headers, app.log.lock().unwrap().bytes().to_vec())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Append {
    after: u64,
    events: Vec<Change>,
}

fn may_write(app: &App, headers: &HeaderMap) -> bool {
    let sent = headers.get(header::AUTHORIZATION).and_then(|v| v.as_bytes().strip_prefix(b"Bearer "));
    // Hashes are compared, not tokens, so how long it takes says nothing about the token.
    matches!((sent, app.token), (Some(sent), Some(hash)) if <[u8; 32]>::from(Sha256::digest(sent)) == hash)
}

async fn append(State(app): Shared, headers: HeaderMap, body: axum::body::Bytes) -> Response {
    if !may_write(&app, &headers) {
        return error(StatusCode::UNAUTHORIZED, "missing or wrong token");
    }
    let Append { after, events } = match serde_json::from_slice(&body) {
        Ok(body) => body,
        Err(e) => return error(StatusCode::BAD_REQUEST, e.to_string()),
    };
    let mut log = app.log.lock().unwrap();
    match log.append(after, events, SystemTime::now()) {
        Ok(()) => games_json(&log).into_response(),
        Err(AppendError::Bad(e)) => error(StatusCode::BAD_REQUEST, e),
        Err(AppendError::Moved(events)) => {
            error(StatusCode::CONFLICT, format!("the log has {events} events, not {after}: read it again"))
        }
        Err(AppendError::Io(e)) => {
            eprintln!("could not write the log: {e}");
            error(StatusCode::INTERNAL_SERVER_ERROR, "could not write the log: nothing was recorded")
        }
    }
}

async fn file(uri: Uri) -> Response {
    let path = if uri.path() == "/" { "/index.html" } else { uri.path() };
    let Some((name, bytes)) = FILES.iter().find(|(name, _)| *name == path) else {
        return error(StatusCode::NOT_FOUND, format!("nothing at {path}"));
    };
    let kind = match name.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        _ => "application/octet-stream",
    };
    // Vite names what is in /assets/ by its content.
    let cache = if name.starts_with("/assets/") { "public, max-age=31536000, immutable" } else { "no-cache" };
    ([(header::CONTENT_TYPE, kind), (header::CACHE_CONTROL, cache)], *bytes).into_response()
}

fn router(app: App) -> Router {
    Router::new()
        .route("/api/games", get(games))
        .route("/api/log", get(raw_log))
        .route("/api/events", post(append))
        .fallback(get(file))
        .layer(DefaultBodyLimit::max(256 * 1024))
        .with_state(Arc::new(app))
}

fn parse_hash(hex: &str) -> Option<[u8; 32]> {
    if hex.len() != 64 || !hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let mut out = [0; 32];
    for (i, byte) in out.iter_mut().enumerate() {
        *byte = u8::from_str_radix(&hex[2 * i..2 * i + 2], 16).ok()?;
    }
    Some(out)
}

async fn serve() -> Result<(), String> {
    let var = |name: &str, default: &str| env::var(name).unwrap_or(default.into());
    let path = PathBuf::from(var("SPKLO_DATA", "/data")).join("games.jsonl");
    let hash = var("SPKLO_TOKEN_SHA256", "");
    let token = match hash.as_str() {
        "" => None,
        hex => Some(parse_hash(hex).ok_or("SPKLO_TOKEN_SHA256 is not 64 hex digits")?),
    };
    let log = Log::open(&path)?;
    let writes = if token.is_some() { "with a token" } else { "off (no SPKLO_TOKEN_SHA256)" };
    let address = format!("{}:{}", var("SPKLO_BIND", "0.0.0.0"), var("PORT", "8080"));
    let listener = tokio::net::TcpListener::bind(&address).await.map_err(|e| format!("{address}: {e}"))?;
    println!("{address}: {} games, {} events; writes {writes}", log.state().games().len(), log.state().events);

    // As a container's first process it gets no default handling of SIGTERM. A write never spans
    // an await, so stopping between two polls cannot cut one short.
    let mut term = signal(SignalKind::terminate()).map_err(|e| e.to_string())?;
    let mut int = signal(SignalKind::interrupt()).map_err(|e| e.to_string())?;
    tokio::spawn(async move {
        term.recv().await;
        process::exit(0)
    });
    tokio::spawn(async move {
        int.recv().await;
        process::exit(0)
    });
    axum::serve(listener, router(App { log: Mutex::new(log), token })).await.map_err(|e: io::Error| e.to_string())
}

fn main() {
    let runtime = tokio::runtime::Builder::new_current_thread().enable_all().build().expect("a runtime");
    if let Err(e) = runtime.block_on(serve()) {
        eprintln!("error: {e}");
        process::exit(1);
    }
}
