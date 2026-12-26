//! The ratings table: made from the log by one thread, and handed out finished. See docs/ratings.md.

use std::cell::Cell;
use std::collections::HashMap;
use std::panic::{self, AssertUnwindSafe};
use std::sync::{Arc, Mutex};
use std::thread::{self, Thread};
use std::time::Instant;
use std::{fmt::Write as _, io, io::Write as _, process};

use axum::body::Bytes;
use serde::{Serialize, Serializer};
use sha2::{Digest, Sha256};
use tokio::sync::watch;

use crate::log::{Game, State, Team, Variant};
use crate::whr::{Forecast, NEWCOMER, PRODUCTION, Row, Whr};

/// What is known about the players right after the last game of one version of the log.
pub struct Table {
    pub version: u64,
    /// Everyone who has played: their rating and how many games they have played.
    pub players: HashMap<String, (f64, usize)>,
    /// How many games two have played as a team, by their names in either order.
    pub together: HashMap<Team, usize>,
    pub variants: Vec<Variant>,
    pub forecast: Forecast,
}

/// What `/api/history` answers. Its hash is of its own bytes, so the two cannot disagree.
#[derive(Clone)]
pub struct Answer {
    pub body: Bytes,
    pub etag: String,
}

impl Answer {
    fn new(body: Vec<u8>) -> Answer {
        let mut etag = String::from("W/\"");
        for byte in &Sha256::digest(&body)[..16] {
            write!(etag, "{byte:02x}").expect("a string takes anything");
        }
        etag.push('"');
        Answer { body: body.into(), etag }
    }
}

/// The last good table, ready to be sent. Never changed, only replaced by the next one.
#[derive(Clone)]
pub struct Published {
    pub table: Arc<Table>,
    pub answer: Answer,
}

impl Published {
    /// The same table, marked with a later version that could not be rated.
    fn marked(&self, failed: u64) -> Published {
        let rest = self.answer.body.strip_prefix(NOT_FAILED).expect("how every table starts");
        let body = [format!(r#"{{"failed":{failed}"#).as_bytes(), rest].concat();
        Published { table: self.table.clone(), answer: Answer::new(body) }
    }
}

const NOT_FAILED: &[u8] = br#"{"failed":null"#;

/// None: no version could be rated since the start.
pub type Outcome = Option<Arc<Published>>;

/// The games rated so far, and a row for each. Remakes itself when they are no longer what was played.
pub struct Rater {
    whr: Whr,
    teams: Vec<(Team, Team)>,
    rows: Vec<Row>,
}

impl Rater {
    pub fn new() -> Rater {
        Rater { whr: Whr::new(PRODUCTION), teams: Vec::new(), rows: Vec::new() }
    }

    pub fn follow(self, games: &[Game]) -> Rater {
        let goes_on = self.teams.len() <= games.len()
            && self.teams.iter().zip(games).all(|((win, lose), game)| *win == game.win && *lose == game.lose);
        let mut rater = if goes_on {
            self
        } else {
            // First, so that there are never two in memory.
            drop(self);
            Rater::new()
        };
        for game in &games[rater.teams.len()..] {
            rater.rows.push(rater.whr.add(&game.win, &game.lose));
            rater.teams.push((game.win.clone(), game.lose.clone()));
        }
        rater
    }

    pub fn publish(&self, version: u64, games: &[Game], variants: &[Variant]) -> Published {
        let numbers = |row: &Row| row.elos.iter().chain(&row.stdevs).all(|x| x.is_finite()) && row.chance.is_finite();
        if let Some(i) = self.rows.iter().position(|row| !numbers(row)) {
            panic!("game {} gave a rating that is not a number", games[i].id);
        }
        let mut players: HashMap<String, (f64, usize)> = HashMap::new();
        let mut together = HashMap::new();
        if let Some(last) = self.rows.last() {
            players.extend(self.whr.players().iter().cloned().zip(last.elos.iter().map(|elo| (*elo, 0))));
        }
        for team in games.iter().flat_map(|game| [&game.win, &game.lose]) {
            for name in team {
                players.get_mut(name).expect("everyone in a game has a rating").1 += 1;
            }
            *together.entry(sorted(team.clone())).or_default() += 1;
        }
        let history = History {
            failed: None,
            table: Rows {
                version,
                newcomer: NEWCOMER,
                variants,
                games,
                players: self.whr.players(),
                chances: Numbers(self.rows.iter().map(|row| rounded(row.chance, 8))),
                elos: Numbers(self.rows.iter().map(|row| Numbers(row.elos.iter().map(|x| rounded(*x, 6))))),
                stdevs: Numbers(self.rows.iter().map(|row| Numbers(row.stdevs.iter().map(|x| rounded(*x, 6))))),
            },
        };
        let body = serde_json::to_vec(&history).expect("a table is always JSON");
        let table = Table {
            version,
            players,
            together,
            variants: variants.to_vec(),
            forecast: self.whr.forecast(),
        };
        Published { table: Arc::new(table), answer: Answer::new(body) }
    }
}

#[derive(Serialize)]
struct History<T> {
    failed: Option<u64>,
    table: T,
}

/// `chances[i]`, `elos[i]` and `stdevs[i]` go with `games[i]`. A row of ratings is in the order of `players`, and stops at
/// the last one who had played by then.
#[derive(Serialize)]
struct Rows<'a, C: Serialize, E: Serialize, S: Serialize> {
    version: u64,
    /// What someone is rated before their first game.
    newcomer: f64,
    variants: &'a [Variant],
    games: &'a [Game],
    players: &'a [String],
    chances: C,
    elos: E,
    stdevs: S,
}

/// A list that is written as it is worked out, without a copy of the table.
struct Numbers<I>(I);

impl<I: Iterator<Item: Serialize> + Clone> Serialize for Numbers<I> {
    fn serialize<S: Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        to.collect_seq(self.0.clone())
    }
}

/// Pages show one decimal at most. The rest is there so that what they work out from it rounds as it would have.
pub fn rounded(x: f64, decimals: i32) -> f64 {
    let scale = 10f64.powi(decimals);
    (x * scale).round() / scale
}

fn sorted(mut team: Team) -> Team {
    team.sort();
    team
}

impl Table {
    pub fn games_together(&self, a: &str, b: &str) -> usize {
        self.together.get(&sorted([a.into(), b.into()])).copied().unwrap_or(0)
    }
}

#[cfg(panic = "abort")]
compile_error!("a panic in the ratings must be caught, so the profile cannot have panic = \"abort\"");

thread_local! {
    /// Whether a panic on this thread is about to be caught.
    static CAUGHT: Cell<bool> = const { Cell::new(false) };
}

/// Makes a panic end the process, wherever it happens, unless it is in the ratings. Otherwise one in a request that holds the
/// log would leave a server that is up and answers nothing.
pub fn die_on_panic() {
    let print = panic::take_hook();
    panic::set_hook(Box::new(move |info| {
        print(info);
        if !CAUGHT.get() {
            process::abort();
        }
    }));
}

/// None if it panicked, which has then been printed.
fn caught<T>(work: impl FnOnce() -> T) -> Option<T> {
    CAUGHT.set(true);
    let result = panic::catch_unwind(AssertUnwindSafe(work));
    CAUGHT.set(false);
    result.ok()
}

/// The ratings, for the rest of the server.
pub struct Ratings {
    thread: Thread,
    latest: watch::Receiver<Option<Outcome>>,
    last: Arc<Mutex<(f64, bool)>>,
}

impl Ratings {
    /// Starts rating what `read` gives, on a thread of its own.
    pub fn start(read: impl Fn() -> State + Send + 'static) -> Ratings {
        let mut rater = None;
        Ratings::keep(read, move |state| {
            // Taken, so that after a panic there is none, and the next attempt starts from the first game.
            let games = state.games();
            let now = rater.take().unwrap_or_else(Rater::new).follow(&games);
            let published = now.publish(state.events, &games, state.variants());
            rater = Some(now);
            published
        })
    }

    fn keep(read: impl Fn() -> State + Send + 'static, mut rate: impl FnMut(&State) -> Published + Send + 'static) -> Ratings {
        let (publish, latest) = watch::channel(None);
        let last = Arc::new(Mutex::new((0.0, false)));
        let tell = last.clone();
        let work = move || -> () {
            let (mut done, mut good): (_, Outcome) = (None, None);
            loop {
                let state = read();
                if done == Some(state.events) {
                    // Woken since the reading, this does not stop at all.
                    thread::park();
                    continue;
                }
                let start = Instant::now();
                let rated = caught(|| rate(&state));
                *tell.lock().unwrap() = (start.elapsed().as_secs_f64(), rated.is_none());
                done = Some(state.events);
                let outcome = match rated {
                    Some(published) => {
                        // Not println, which would end the server if nobody took its output.
                        let _ = writeln!(io::stdout(), "rated version {} in {:.1?}", state.events, start.elapsed());
                        good = Some(Arc::new(published));
                        good.clone()
                    }
                    None => {
                        let _ = writeln!(io::stderr(), "could not rate version {}, see the panic above; the games are safe", state.events);
                        good.as_ref().map(|good| Arc::new(good.marked(state.events)))
                    }
                };
                publish.send_replace(Some(outcome));
            }
        };
        let thread = thread::Builder::new().name("ratings".into()).spawn(work).expect("a thread");
        Ratings { thread: thread.thread().clone(), latest, last }
    }

    /// Of a server that could not rate any version.
    #[cfg(test)]
    pub fn none() -> Ratings {
        Ratings::keep(State::default, |_| panic!("for a test"))
    }

    /// How many seconds it last took, and whether it failed. 0 until it has been done once.
    pub fn last(&self) -> (f64, bool) {
        *self.last.lock().unwrap()
    }

    /// Says the log has changed. Does not wait, and cannot fail.
    pub fn wake(&self) {
        self.thread.unpark();
    }

    /// The latest outcome. Waits only for the first one after a start.
    pub async fn latest(&self) -> Outcome {
        let mut latest = self.latest.clone();
        let outcome = latest.wait_for(Option::is_some).await.expect("the ratings thread never ends");
        outcome.clone().expect("some")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::log::{Change, Era, Log};
    use crate::whr::tests::{games, golden, league, log_with, rate, updated};
    use std::sync::atomic::{AtomicUsize, Ordering::SeqCst};
    use std::sync::mpsc;
    use serde_json::json;
    use std::time::{Duration, UNIX_EPOCH};

    fn add(log: &mut Log, change: Change) {
        log.append(log.state().events, vec![change], UNIX_EPOCH).unwrap();
    }
    fn name(n: u32) -> String {
        n.to_string()
    }
    fn game(played: Option<&str>, [a, b, c, d]: [u32; 4]) -> Change {
        Change::Game { era: Era::New, played: played.map(Into::into), win: [name(a), name(b)], lose: [name(c), name(d)], score: None }
    }

    /// Whatever happens to the log, following it gives what starting from nothing would.
    #[test]
    fn following_the_log_is_the_same_as_starting_again() {
        for (k, start) in [games(&golden())[..60].to_vec(), league(1, 40), league(2, 25), vec![]].iter().enumerate() {
            let mut log = log_with(&format!("follow{k}"), start);
            let mut rater = Rater::new();
            let mut changes = vec![
                game(Some("2026-12-23"), [0, 1, 2, 3]),
                game(Some("2026-12-23"), [0, 7, 2, 90]),
                game(Some("2026-12-20"), [3, 1, 2, 0]),
                game(None, [91, 2, 1, 0]),
                Change::Variant { name: "left".into(), of: Some(name(1)), how: Some("left-handed".into()) },
                Change::Fix { game: 1, played: Some(Some("2026-12-22".into())), win: None, lose: None, score: None },
                Change::Fix { game: 2, played: None, win: Some([name(3), name(2)]), lose: Some([name(1), name(92)]), score: None },
                game(Some("2026-12-24"), [0, 1, 2, 3]),
                Change::Remove { game: 3, why: "twice".into() },
                Change::Variant { name: "left".into(), of: None, how: None },
            ];
            changes.reverse();
            loop {
                let state = log.state().clone();
                let games = state.games();
                rater = rater.follow(&games);
                let teams: Vec<_> = games.iter().map(|game| (game.win.clone(), game.lose.clone())).collect();
                assert_eq!(rater.rows, rate(&teams).1);
                assert_eq!(rater.publish(state.events, &games, state.variants()).answer.body, Rater::new().follow(&games).publish(state.events, &games, state.variants()).answer.body);
                let Some(change) = changes.pop() else { break };
                add(&mut log, change);
            }
        }
    }

    /// The tests of the site read this answer from a file, and it is what this gives for the games in it.
    #[test]
    fn the_answer_saved_for_the_site_is_ours() {
        let path = "../src/wrapped/history.json";
        let saved = std::fs::read_to_string(format!("{}/{path}", env!("CARGO_MANIFEST_DIR"))).unwrap();
        let table = &serde_json::from_str::<serde_json::Value>(&saved).unwrap()["table"];
        let games: Vec<Game> = serde_json::from_value(table["games"].clone()).unwrap();
        let variants: Vec<Variant> = serde_json::from_value(table["variants"].clone()).unwrap();
        let now = Rater::new().follow(&games).publish(table["version"].as_u64().unwrap(), &games, &variants).answer.body;
        if !updated(path, || String::from_utf8(now.to_vec()).unwrap()) {
            assert!(now == saved, "if the formula changed on purpose, see src/bin/eval/README.md");
        }
    }

    #[test]
    fn only_a_change_of_who_played_starts_again() {
        let mut log = log_with("again", &league(3, 30));
        let mut rater = Rater::new().follow(&log.state().games());
        let mut starts_again = |change| {
            add(&mut log, change);
            // A mark that a new start would lose.
            rater.rows[0].chance = 9.0;
            rater = std::mem::replace(&mut rater, Rater::new()).follow(&log.state().games());
            rater.rows[0].chance != 9.0
        };
        assert!(!starts_again(game(Some("2026-12-23"), [0, 1, 2, 3])));
        assert!(!starts_again(Change::Variant { name: "left".into(), of: Some(name(1)), how: Some("left-handed".into()) }));
        assert!(!starts_again(Change::Fix { game: 30, played: Some(Some("2026-12-22".into())), win: None, lose: None, score: None }));
        assert!(starts_again(Change::Remove { game: 31, why: "twice".into() }));
    }

    async fn until(ratings: &Ratings, wanted: impl Fn(&Outcome) -> bool) -> Outcome {
        for _ in 0..5000 {
            let outcome = ratings.latest().await;
            if wanted(&outcome) {
                return outcome;
            }
            thread::sleep(Duration::from_millis(1));
        }
        panic!("the ratings did not get there");
    }
    fn body(outcome: &Outcome) -> serde_json::Value {
        serde_json::from_slice(&outcome.as_ref().unwrap().answer.body).unwrap()
    }
    fn published(state: &State) -> Published {
        let games = state.games();
        Rater::new().follow(&games).publish(state.events, &games, state.variants())
    }
    type Shared = Arc<Mutex<Log>>;
    fn shared(name: &str, games: usize) -> (Shared, impl Fn() -> State + Send + use<>) {
        let log = Arc::new(Mutex::new(log_with(name, &league(4, games))));
        (log.clone(), move || log.lock().unwrap().state().clone())
    }

    #[tokio::test]
    async fn a_crash_keeps_the_last_good_table_and_says_so_until_it_works_again() {
        let (log, read) = shared("crash", 5);
        let ratings = Ratings::keep(read, |state| {
            // Six games crash it, as eight would not.
            assert!(state.games().len() != 6, "made to fail");
            published(state)
        });
        let good = until(&ratings, Option::is_some).await.unwrap();
        for (failed, version) in [(json!(6), 5), (json!(null), 7)] {
            add(&mut log.lock().unwrap(), game(None, [0, 1, 2, 3]));
            ratings.wake();
            let now = until(&ratings, |now| body(now)["failed"] == failed && body(now)["table"]["version"] == version).await.unwrap();
            assert_ne!(now.answer.etag, good.answer.etag);
            assert_eq!(Arc::ptr_eq(&now.table, &good.table), version == 5);
        }
        assert_eq!(Log::state(&log.lock().unwrap()).games().len(), 7);
    }

    #[tokio::test]
    async fn a_crash_at_the_start_is_an_answer_too() {
        let (log, read) = shared("crash-start", 5);
        let ratings = Ratings::keep(read, |state| if state.events == 5 { panic!("made to fail") } else { published(state) });
        assert!(ratings.latest().await.is_none());
        add(&mut log.lock().unwrap(), game(None, [0, 1, 2, 3]));
        ratings.wake();
        assert_eq!(body(&until(&ratings, Option::is_some).await)["table"]["version"], 6);
    }

    #[test]
    #[should_panic(expected = "game 3 gave a rating that is not a number")]
    fn a_rating_that_is_not_a_number_is_a_crash() {
        let log = log_with("nan", &league(4, 5));
        let games = log.state().games();
        let mut rater = Rater::new().follow(&games);
        rater.rows[2].elos[0] = f64::NAN;
        rater.publish(5, &games, &[]);
    }

    #[tokio::test]
    async fn readers_get_a_whole_table_during_a_rebuild_and_a_burst_costs_one_more() {
        let (log, read) = shared("burst", 5);
        let (count, (go, gate)) = (Arc::new(AtomicUsize::new(0)), mpsc::channel::<()>());
        let counted = count.clone();
        let ratings = Ratings::keep(read, move |state| {
            if counted.fetch_add(1, SeqCst) > 0 {
                gate.recv().unwrap();
            }
            published(state)
        });
        until(&ratings, Option::is_some).await;
        for i in 0..20 {
            let fix = Change::Fix { game: 1 + i % 5, played: None, win: Some([name(100 + i as u32), name(200)]), lose: None, score: None };
            add(&mut log.lock().unwrap(), fix);
            ratings.wake();
            if i == 0 {
                // The rebuild for the first has begun, and does not end before the others are written.
                while count.load(SeqCst) < 2 {
                    thread::sleep(Duration::from_millis(1));
                }
            }
            assert_eq!(body(&ratings.latest().await)["table"]["version"], 5);
        }
        go.send(()).unwrap();
        go.send(()).unwrap();
        let last = until(&ratings, |now| body(now)["table"]["version"] == 25).await;
        let state = log.lock().unwrap().state().clone();
        assert_eq!(body(&last)["table"], body(&Some(Arc::new(published(&state))))["table"]);
        assert_eq!(count.load(SeqCst), 3);
    }

    #[test]
    #[ignore = "run by the test below, in a process of its own"]
    fn dies() {
        die_on_panic();
        assert!(caught(|| panic!("in the ratings")).is_none());
        println!("caught that");
        let _ = panic::catch_unwind(|| panic!("not in the ratings"));
        println!("still here");
    }
    #[test]
    fn a_panic_outside_the_ratings_ends_the_process() {
        let run = process::Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "ratings::tests::dies", "--ignored", "--nocapture"])
            .output()
            .unwrap();
        let said = String::from_utf8_lossy(&run.stdout);
        assert!(!run.status.success() && said.contains("caught that") && !said.contains("still here"), "{said}");
    }
}
