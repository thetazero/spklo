//! What the server answers, and how it starts.

use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Instant, SystemTime};
use std::{env, io, process};

use axum::Router;
use axum::extract::{DefaultBodyLimit, Json, Request, State};
use axum::http::{HeaderMap, StatusCode, Uri, header};
use axum::middleware::{Next, from_fn_with_state};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use serde::Deserialize;
use serde_json::json;
use sha2::{Digest, Sha256};
use tokio::signal::unix::{SignalKind, signal};

use crate::log::{AppendError, Change, Log};
use crate::metrics::{self, Requests};
use crate::ratings::{self, Ratings};
use crate::balanced;

static FILES: &[(&str, &[u8])] = include!(concat!(env!("OUT_DIR"), "/files.rs"));

struct App {
    log: Arc<Mutex<Log>>,
    ratings: Ratings,
    requests: Requests,
    /// SHA-256 of the token that may write. Without one, nobody can.
    token: Option<[u8; 32]>,
}
type Shared = State<Arc<App>>;

impl App {
    fn new(log: Log, token: Option<[u8; 32]>) -> App {
        let log = Arc::new(Mutex::new(log));
        let read = log.clone();
        App { ratings: Ratings::start(move || read.lock().unwrap().state().clone()), requests: Requests::default(), log, token }
    }
}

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

/// Whether the site should be shown at all; if not, box shows `down.html` for every request. The log is read before
/// anything is served, so an answer is enough. The ratings don't count: without them games can still be read, recorded and,
/// if one of them is the reason, corrected.
async fn healthz(State(app): Shared) -> impl IntoResponse {
    ([(header::CACHE_CONTROL, "no-store")], format!("ok, {} events\n", app.log.lock().unwrap().state().events))
}

/// Times every request, whatever it's answered.
async fn timed(State(app): Shared, request: Request, next: Next) -> Response {
    let (start, kind) = (Instant::now(), metrics::kind(request.uri().path()));
    let response = next.run(request).await;
    if let Some(kind) = kind {
        app.requests.add(kind, response.status().as_u16(), start.elapsed());
    }
    response
}

async fn metrics_page(State(app): Shared) -> impl IntoResponse {
    let mut page = String::new();
    {
        let log = app.log.lock().unwrap();
        metrics::gauge(&mut page, "spike_games", "Games in the log.", log.state().games().len());
        metrics::gauge(&mut page, "spike_events", "Lines in the log.", log.state().events);
    }
    let (seconds, failed) = app.ratings.last();
    metrics::gauge(&mut page, "spike_rating_seconds", "How long the ratings last took to work out.", seconds);
    metrics::gauge(&mut page, "spike_rating_failed", "1 if they couldn't be worked out the last time.", u8::from(failed));
    app.requests.write(&mut page, "spike_request_seconds");
    ([(header::CONTENT_TYPE, "text/plain; version=0.0.4; charset=utf-8"), (header::CACHE_CONTROL, "no-store")], page)
}

/// The whole ratings table with its games, or 304 for a browser that has it.
async fn history(State(app): Shared, headers: HeaderMap) -> Response {
    let Some(published) = app.ratings.latest().await else { return no_ratings() };
    let answer = &published.answer;
    let kept = [(header::CACHE_CONTROL, "no-cache"), (header::ETAG, answer.etag.as_str())];
    let known = headers.get_all(header::IF_NONE_MATCH).iter().filter_map(|value| value.to_str().ok());
    if known.flat_map(|value| value.split(',')).any(|tag| tag.trim() == answer.etag) {
        return (StatusCode::NOT_MODIFIED, kept).into_response();
    }
    (kept, [(header::CONTENT_TYPE, "application/json")], answer.body.clone()).into_response()
}

/// The fairest teams from the people named.
async fn balanced(State(app): Shared, uri: Uri) -> Response {
    let mut names = Vec::new();
    for (key, value) in form_urlencoded::parse(uri.query().unwrap_or("").as_bytes()) {
        if key != "players" {
            return error(StatusCode::BAD_REQUEST, format!("there is no {key:?}: name them as players=A&players=B"));
        }
        names.push(value.into_owned());
    }
    let Some(published) = app.ratings.latest().await else { return no_ratings() };
    let table = &published.table;
    match balanced::fairest(table, &names) {
        Ok(matchups) => {
            let body = Json(json!({ "version": table.version, "matchups": matchups }));
            ([(header::CACHE_CONTROL, "no-cache")], body).into_response()
        }
        Err(e) => error(StatusCode::BAD_REQUEST, e),
    }
}

fn no_ratings() -> Response {
    error(StatusCode::SERVICE_UNAVAILABLE, "the ratings could not be worked out; the games are safe")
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
        Ok(()) => {
            app.ratings.wake();
            games_json(&log).into_response()
        }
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

fn router(app: Arc<App>) -> Router {
    Router::new()
        .route("/healthz", get(healthz))
        .route("/metrics", get(metrics_page))
        .route("/api/games", get(games))
        .route("/api/log", get(raw_log))
        .route("/api/history", get(history))
        .route("/api/balanced", get(balanced))
        .route("/api/events", post(append))
        .fallback(get(file))
        .layer(DefaultBodyLimit::max(256 * 1024))
        .layer(from_fn_with_state(app.clone(), timed))
        .with_state(app)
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
    axum::serve(listener, router(Arc::new(App::new(log, token)))).await.map_err(|e: io::Error| e.to_string())
}

/// The whole server: listens until it is told to stop.
pub fn main() {
    ratings::die_on_panic();
    let runtime = tokio::runtime::Builder::new_current_thread().enable_all().build().expect("a runtime");
    if let Err(e) = runtime.block_on(serve()) {
        eprintln!("error: {e}");
        process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::whr::tests::{games, golden, log_with, rate};
    use axum::body::to_bytes;
    use tower::ServiceExt;
    use serde_json::Value;

    fn app(name: &str, games: &[crate::whr::tests::Teams]) -> Arc<App> {
        Arc::new(App::new(log_with(name, games), Some(Sha256::digest("test").into())))
    }
    async fn read(response: Response) -> (StatusCode, HeaderMap, Value) {
        let (parts, body) = response.into_parts();
        let bytes = to_bytes(body, usize::MAX).await.unwrap();
        (parts.status, parts.headers, serde_json::from_slice(&bytes).unwrap_or(Value::Null))
    }
    fn header(name: header::HeaderName, value: &str) -> HeaderMap {
        HeaderMap::from_iter([(name, value.parse().unwrap())])
    }
    async fn send(app: &Arc<App>, events: Value) -> StatusCode {
        let after = app.log.lock().unwrap().state().events;
        let body = json!({ "after": after, "events": events }).to_string();
        append(State(app.clone()), header(header::AUTHORIZATION, "Bearer test"), body.into()).await.status()
    }
    /// The history once it has caught up with the log.
    async fn caught_up(app: &Arc<App>) -> (HeaderMap, Value) {
        let events = app.log.lock().unwrap().state().events;
        for _ in 0..5000 {
            let (code, headers, body) = read(history(State(app.clone()), HeaderMap::new()).await).await;
            assert_eq!(code, 200);
            if body["table"]["version"] == events {
                return (headers, body);
            }
            std::thread::sleep(std::time::Duration::from_millis(1));
        }
        panic!("the ratings did not catch up");
    }

    #[tokio::test]
    async fn history_is_the_whole_table_and_304_for_who_has_it() {
        let app = app("history", &games(&golden()));
        let (headers, body) = caught_up(&app).await;
        let table = &body["table"];
        assert_eq!((&body["failed"], table["newcomer"].as_f64()), (&Value::Null, Some(500.0)));
        for (i, row) in rate(&games(&golden())).1.iter().enumerate() {
            let near = |given: &Value, real: f64, by: f64| (given.as_f64().unwrap() - real).abs() <= by;
            assert!(near(&table["chances"][i], row.chance, 5.1e-9));
            for (given, real) in [(&table["elos"][i], &row.elos), (&table["stdevs"][i], &row.stdevs)] {
                assert_eq!(given.as_array().unwrap().len(), real.len());
                assert!(real.iter().enumerate().all(|(k, real)| near(&given[k], *real, 5.1e-7)));
                // And as pages show them.
                assert!(real.iter().enumerate().all(|(k, real)| given[k].as_f64().unwrap().round() == real.round()));
            }
        }
        let etag = headers[header::ETAG].to_str().unwrap();
        let ask = |tag: &str| history(State(app.clone()), header(header::IF_NONE_MATCH, tag));
        for (tag, code) in [(etag, 304), (&format!("\"x\", {etag}"), 304), ("W/\"x\"", 200)] {
            let (status, headers, _) = read(ask(tag).await).await;
            assert_eq!((status.as_u16(), headers[header::ETAG].to_str().unwrap()), (code, etag));
        }
        // Not a game, but it is in the answer.
        send(&app, json!([{"type":"variant","name":"left","of":"0","as":"left-handed"}])).await;
        let (headers, after) = caught_up(&app).await;
        assert_ne!(headers[header::ETAG], etag);
        assert_eq!(after["table"]["elos"], table["elos"]);
        assert_eq!(after["table"]["variants"][0]["name"], "left");
    }

    #[tokio::test]
    async fn it_is_up_with_no_games_and_with_no_ratings() {
        let answer = async |app: &Arc<App>| {
            let answer = healthz(State(app.clone())).await.into_response();
            (answer.status().as_u16(), String::from_utf8(to_bytes(answer.into_body(), usize::MAX).await.unwrap().to_vec()).unwrap())
        };
        assert_eq!(answer(&app("up-empty", &[])).await, (200, "ok, 0 events\n".into()));

        let log = log_with("up-unrated", &games(&golden()));
        let app = Arc::new(App { log: Arc::new(Mutex::new(log)), ratings: Ratings::none(), requests: Requests::default(), token: None });
        assert_eq!(history(State(app.clone()), HeaderMap::new()).await.status(), 503);
        assert_eq!(answer(&app).await, (200, "ok, 414 events\n".into()));
    }

    #[tokio::test]
    async fn metrics_say_how_long_each_type_of_request_took() {
        let app = app("metrics", &games(&golden()));
        caught_up(&app).await;
        let routes = router(app.clone());
        let ask = async |path: &str| {
            let request = Request::builder().uri(path).body(axum::body::Body::empty()).unwrap();
            let body = routes.clone().oneshot(request).await.unwrap().into_body();
            String::from_utf8(to_bytes(body, usize::MAX).await.unwrap().to_vec()).unwrap()
        };
        for path in ["/api/history", "/api/history", "/api/balanced", "/nothing", "/healthz", "/metrics"] {
            ask(path).await;
        }
        let page = ask("/metrics").await;
        let counts: Vec<_> = page.lines().filter_map(|l| l.strip_prefix("spike_request_seconds_count")).collect();
        let types = [r#"{type="balanced",status="4xx"} 1"#, r#"{type="file",status="4xx"} 1"#, r#"{type="history",status="2xx"} 2"#];
        assert_eq!(counts, types);
        assert!(page.contains("\nspike_games 414\n") && page.contains("\nspike_rating_failed 0\n"), "{page}");
        let took = page.lines().find_map(|l| l.strip_prefix("spike_rating_seconds ")).unwrap();
        assert!(took.parse::<f64>().unwrap() > 0.0);
    }

    #[tokio::test]
    async fn an_empty_log_has_an_empty_table() {
        let app = app("empty", &[]);
        let (_, body) = caught_up(&app).await;
        assert_eq!((&body["table"]["games"], &body["table"]["elos"], &body["table"]["version"]), (&json!([]), &json!([]), &json!(0)));
        assert_eq!(send(&app, json!([{"type":"game","played":null,"win":["A","B"],"lose":["C","D"]}])).await, 200);
        assert_eq!(caught_up(&app).await.1["table"]["players"], json!(["A", "B", "C", "D"]));
    }

    #[tokio::test]
    async fn balanced_answers_or_says_what_is_wrong() {
        let app = app("balanced", &games(&golden()));
        let ask = async |query: &str| read(balanced(State(app.clone()), query.parse().unwrap()).await).await;
        let (code, _, body) = ask("/api/balanced?players=0&players=1&players=2&players=3").await;
        assert_eq!((code.as_u16(), body["matchups"].as_array().unwrap().len(), &body["version"]), (200, 3, &json!(414)));
        for (query, why) in [
            ("/api/balanced", "not 0"),
            ("/api/balanced?players=0&players=1&players=2", "not 3"),
            (&format!("/api/balanced?{}", "players=0&".repeat(21)), "not 21"),
            ("/api/balanced?players=0&players=1&players=2&players=2", "named twice"),
            ("/api/balanced?players=0&players=1&players=2&players=A%26B", "\\\"A&B\\\" has not played"),
            ("/api/balanced?player=0", "players=A"),
        ] {
            let (code, _, body) = ask(query).await;
            assert!(code == 400 && body["error"].to_string().contains(why), "{query}: {body}");
        }
    }
}
