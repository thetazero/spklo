//! The games, as an append-only log: one JSON event a line, never rewritten.
//! What the games are now is what replaying it gives.

use std::fs::{File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Deserializer, Serialize};

pub type Team = [String; 2];
/// The winners' points, then the losers'.
pub type Score = [u8; 2];

/// Which collection a game came from: the letters file of 2021, or everything since.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Era {
    Old,
    #[default]
    New,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase", deny_unknown_fields)]
pub enum Change {
    /// A game that was played. `played` is a date, or null for one nobody dated.
    Game {
        #[serde(default)]
        era: Era,
        played: Option<String>,
        win: Team,
        lose: Team,
        /// Only kept: nothing is worked out from it.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        score: Option<Score>,
    },
    /// A correction: only the fields it names change. `"played": null` takes the date away, and `"score": null` the score.
    Fix {
        game: u64,
        #[serde(default, deserialize_with = "named", skip_serializing_if = "Option::is_none")]
        played: Option<Option<String>>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        win: Option<Team>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        lose: Option<Team>,
        #[serde(default, deserialize_with = "named", skip_serializing_if = "Option::is_none")]
        score: Option<Option<Score>>,
    },
    Remove { game: u64, why: String },
    /// `name` is `of` playing another way, such as left-handed: the same person, rated apart.
    /// A later one for the same name replaces it, and `"of": null` undoes it.
    Variant {
        name: String,
        // Said outright, so that leaving it out is a mistake and not an undo.
        #[serde(deserialize_with = "Option::deserialize")]
        of: Option<String>,
        #[serde(rename = "as", default, skip_serializing_if = "Option::is_none")]
        how: Option<String>,
    },
}

/// Tells a field that is there and null, `Some(None)`, from one that is not there, `None`.
fn named<'de, T: Deserialize<'de>, D: Deserializer<'de>>(field: D) -> Result<Option<Option<T>>, D::Error> {
    Option::deserialize(field).map(Some)
}

/// A line of the log. Ids count up from 1 with no gaps; a game's id is its event's.
#[derive(Clone, Debug, Serialize, Deserialize)]
struct Event {
    id: u64,
    /// When it was recorded, UTC.
    at: String,
    /// The next line was recorded by the same request, so without it this one does not count.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    more: bool,
    #[serde(flatten)]
    change: Change,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Game {
    pub id: u64,
    pub era: Era,
    pub played: Option<String>,
    pub win: Team,
    pub lose: Team,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub score: Option<Score>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Variant {
    pub name: String,
    pub of: String,
    #[serde(rename = "as")]
    pub how: String,
}

#[derive(Clone, Debug, Default)]
pub struct State {
    /// How many events there have been, which is also the last one's id.
    pub events: u64,
    games: Vec<Game>,
    variants: Vec<Variant>,
}

fn check_date(date: &str) -> Result<(), String> {
    let bad = || format!("not a date like 2026-12-23: {date:?}");
    let shape = date.len() == 10
        && date.bytes().enumerate().all(|(i, b)| if i == 4 || i == 7 { b == b'-' } else { b.is_ascii_digit() });
    if !shape {
        return Err(bad());
    }
    let (y, m, d): (u32, u32, u32) =
        (date[..4].parse().unwrap(), date[5..7].parse().unwrap(), date[8..].parse().unwrap());
    let leap = y % 4 == 0 && (y % 100 != 0 || y % 400 == 0);
    let days = match m {
        2 => 28 + leap as u32,
        4 | 6 | 9 | 11 => 30,
        1..=12 => 31,
        _ => 0,
    };
    if d >= 1 && d <= days { Ok(()) } else { Err(bad()) }
}

fn is_text(text: &str) -> bool {
    !text.is_empty() && text.trim() == text && text.len() <= 40 && !text.chars().any(char::is_control)
}

pub fn same(a: &str, b: &str) -> bool {
    a.to_lowercase() == b.to_lowercase()
}

/// Who a name is: themselves, unless it is a variant of someone.
pub fn person<'a>(variants: &'a [Variant], name: &'a str) -> &'a str {
    variants.iter().find(|v| same(&v.name, name)).map_or(name, |v| &v.of)
}

fn check_game(game: &Game, variants: &[Variant]) -> Result<(), String> {
    if let Some(date) = &game.played {
        check_date(date)?;
    }
    if let Some([won, lost]) = game.score && won <= lost {
        return Err(format!("the winners' points come first and are more: not {won}-{lost}"));
    }
    let players: Vec<&String> = game.win.iter().chain(&game.lose).collect();
    for (i, name) in players.iter().enumerate() {
        if !is_text(name) {
            return Err(format!("not a player's name: {name:?}"));
        }
        if players[..i].iter().any(|other| same(other, name)) {
            return Err(format!("{name} is in the game twice"));
        }
        if let Some(other) = players[..i].iter().find(|other| same(person(variants, other), person(variants, name))) {
            return Err(format!("{other} and {name} are the same person"));
        }
    }
    Ok(())
}

impl State {
    fn find(&mut self, id: u64) -> Result<usize, String> {
        self.games.iter().position(|g| g.id == id).ok_or(format!("there is no game {id}"))
    }

    /// The name as the games spell it, if anyone of that name has played.
    fn player(&self, name: &str) -> Option<&String> {
        self.games.iter().flat_map(|g| g.win.iter().chain(&g.lose)).find(|player| same(player, name))
    }

    /// The variants with this one in place of any of the same name.
    fn with_variant(&self, name: &str, of: &str, how: &str) -> Result<Vec<Variant>, String> {
        if !is_text(name) {
            return Err(format!("not a player's name: {name:?}"));
        }
        if !is_text(how) {
            return Err(format!("not a way to play, like \"left-handed\": {how:?}"));
        }
        let of = self.player(of).ok_or(format!("{of} has not played a game"))?;
        if same(name, of) {
            return Err(format!("{name} cannot be a variant of themselves"));
        }
        let mut variants: Vec<Variant> = self.variants.iter().filter(|v| !same(&v.name, name)).cloned().collect();
        for v in &variants {
            if same(&v.name, of) {
                return Err(format!("{of} is already {}, {}", v.of, v.how));
            }
            if same(&v.of, name) {
                return Err(format!("{name} has a variant, {}, so cannot be one", v.name));
            }
            if same(&v.of, of) && same(&v.how, how) {
                return Err(format!("{of}, {}, is already {}", v.how, v.name));
            }
        }
        let name = self.player(name).cloned().unwrap_or(name.into());
        variants.push(Variant { name, of: of.clone(), how: how.into() });
        for game in &self.games {
            check_game(game, &variants).map_err(|e| format!("in game {}, {e}", game.id))?;
        }
        Ok(variants)
    }

    /// Changes nothing when it fails.
    fn apply(&mut self, change: &Change) -> Result<(), String> {
        let id = self.events + 1;
        match change {
            Change::Game { era, played, win, lose, score } => {
                let game = Game { id, era: *era, played: played.clone(), win: win.clone(), lose: lose.clone(), score: *score };
                check_game(&game, &self.variants)?;
                self.games.push(game);
            }
            Change::Fix { game, played, win, lose, score } => {
                if played.is_none() && win.is_none() && lose.is_none() && score.is_none() {
                    return Err("a fix that changes nothing".into());
                }
                let i = self.find(*game)?;
                let mut fixed = self.games[i].clone();
                fixed.played = played.clone().unwrap_or(fixed.played);
                fixed.win = win.clone().unwrap_or(fixed.win);
                fixed.lose = lose.clone().unwrap_or(fixed.lose);
                fixed.score = score.unwrap_or(fixed.score);
                check_game(&fixed, &self.variants)?;
                self.games[i] = fixed;
            }
            Change::Remove { game, why } => {
                if why.trim().is_empty() {
                    return Err("say why the game is removed".into());
                }
                let i = self.find(*game)?;
                self.games.remove(i);
            }
            Change::Variant { name, of: Some(of), how: Some(how) } => self.variants = self.with_variant(name, of, how)?,
            Change::Variant { of: Some(_), how: None, .. } => return Err("say what the variant plays \"as\"".into()),
            Change::Variant { of: None, how: Some(_), .. } => return Err("an \"as\" with no one it is of".into()),
            Change::Variant { name, of: None, how: None } => {
                let i = self.variants.iter().position(|v| same(&v.name, name)).ok_or(format!("{name} is not a variant"))?;
                self.variants.remove(i);
            }
        }
        self.events = id;
        Ok(())
    }

    pub fn variants(&self) -> &[Variant] {
        &self.variants
    }

    /// In the order they were played: undated ones first, then by date, then as recorded.
    pub fn games(&self) -> Vec<Game> {
        let mut games = self.games.clone();
        games.sort_by(|a, b| a.played.cmp(&b.played).then(a.id.cmp(&b.id)));
        games
    }
}

#[derive(Debug)]
pub enum AppendError {
    /// The log has moved on since the caller read it: here is how many events it has.
    Moved(u64),
    Bad(String),
    Io(io::Error),
}

pub struct Log {
    file: File,
    bytes: Vec<u8>,
    state: State,
    /// A write failed and could not be undone: nothing more is written until a restart.
    broken: bool,
}

impl Log {
    /// Opens and replays it. A write cut short, which nobody was told had worked, is moved to
    /// `<path>.torn`: a last line with no newline, and the lines before it of the same request.
    /// Any other bad line is an error.
    pub fn open(path: &Path) -> Result<Log, String> {
        let fail = |e: io::Error| format!("{}: {e}", path.display());
        let mut file = OpenOptions::new().read(true).append(true).create(true).open(path).map_err(fail)?;
        let mut bytes = Vec::new();
        file.read_to_end(&mut bytes).map_err(fail)?;

        let mut events: Vec<(Event, usize)> = Vec::new();
        let mut read = 0;
        for line in bytes.split_inclusive(|b| *b == b'\n').filter(|line| line.ends_with(b"\n")) {
            let event = serde_json::from_slice(line).map_err(|e| format!("{}:{}: {e}", path.display(), events.len() + 1))?;
            read += line.len();
            events.push((event, read));
        }
        while events.pop_if(|(event, _)| event.more).is_some() {}
        let whole = events.last().map_or(0, |(_, end)| *end);
        let mut state = State::default();
        for (n, (event, _)) in events.iter().enumerate() {
            let at = |e: String| format!("{}:{}: {e}", path.display(), n + 1);
            if event.id != state.events + 1 {
                return Err(at(format!("event {} where {} should be", event.id, state.events + 1)));
            }
            state.apply(&event.change).map_err(at)?;
        }
        if whole < bytes.len() {
            let torn = path.with_extension("jsonl.torn");
            let mut out = OpenOptions::new().append(true).create(true).open(&torn).map_err(fail)?;
            out.write_all(&bytes[whole..]).and_then(|()| if bytes.ends_with(b"\n") { Ok(()) } else { out.write_all(b"\n") }).and_then(|()| out.sync_all()).map_err(fail)?;
            file.set_len(whole as u64).and_then(|()| file.sync_all()).map_err(fail)?;
            eprintln!("the last write was cut short: moved {} bytes to {}", bytes.len() - whole, torn.display());
            bytes.truncate(whole);
        }
        Ok(Log { file, bytes, state, broken: false })
    }

    pub fn state(&self) -> &State {
        &self.state
    }

    /// The log exactly as it is on disk.
    pub fn bytes(&self) -> &[u8] {
        &self.bytes
    }

    /// Records them all or none, and returns once they are on disk. `after` is how many events
    /// the caller had seen, so a retry or a stale edit is refused instead of recorded twice.
    pub fn append(&mut self, after: u64, changes: Vec<Change>, now: SystemTime) -> Result<(), AppendError> {
        if self.broken {
            return Err(AppendError::Io(io::Error::other("an earlier write failed; restart the server")));
        }
        if after != self.state.events {
            return Err(AppendError::Moved(self.state.events));
        }
        if changes.is_empty() {
            return Err(AppendError::Bad("no events".into()));
        }
        let (mut state, mut lines, at, last) = (self.state.clone(), Vec::new(), utc(now), changes.len() - 1);
        for (i, change) in changes.into_iter().enumerate() {
            state.apply(&change).map_err(|e| AppendError::Bad(format!("event {}: {e}", i + 1)))?;
            let event = Event { id: state.events, at: at.clone(), more: i < last, change };
            serde_json::to_writer(&mut lines, &event).expect("an event is always JSON");
            lines.push(b'\n');
        }
        if let Err(e) = self.file.write_all(&lines).and_then(|()| self.file.sync_all()) {
            let undone = self.file.set_len(self.bytes.len() as u64).and_then(|()| self.file.sync_all());
            self.broken = undone.is_err();
            return Err(AppendError::Io(e));
        }
        self.bytes.extend_from_slice(&lines);
        self.state = state;
        Ok(())
    }
}

/// 2026-12-23T22:05:00Z
fn utc(now: SystemTime) -> String {
    let secs = now.duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs());
    let (days, s) = (secs / 86400, secs % 86400);
    // Civil from days (Howard Hinnant's), for dates after 1970.
    let z = days + 719_468;
    let (era, doe) = (z / 146_097, z % 146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let (d, m) = (doy - (153 * mp + 2) / 5 + 1, if mp < 10 { mp + 3 } else { mp - 9 });
    let y = yoe + era * 400 + (m <= 2) as u64;
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z", s / 3600, s / 60 % 60, s % 60)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::{env, fs, path::PathBuf, process, time::Duration};

    fn temp(name: &str) -> PathBuf {
        let dir = env::temp_dir().join(format!("spklo-{}-{name}", process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir.join("games.jsonl")
    }
    fn team(a: &str, b: &str) -> Team {
        [a.into(), b.into()]
    }
    fn game(played: Option<&str>) -> Change {
        Change::Game { era: Era::New, played: played.map(Into::into), win: team("Losha", "Neel"), lose: team("Simon", "Axel"), score: None }
    }
    fn add(log: &mut Log, changes: Vec<Change>) -> Result<(), AppendError> {
        log.append(log.state().events, changes, UNIX_EPOCH)
    }

    #[test]
    fn replays_to_the_same_games() {
        let path = temp("replay");
        let mut log = Log::open(&path).unwrap();
        add(&mut log, vec![game(None), game(Some("2026-12-23")), game(None)]).unwrap();
        let fix = Change::Fix { game: 2, played: None, win: None, lose: Some(team("Simon", "August")), score: None };
        add(&mut log, vec![fix]).unwrap();
        add(&mut log, vec![Change::Remove { game: 1, why: "twice".into() }]).unwrap();
        let games = log.state().games();
        assert_eq!(games.iter().map(|g| g.id).collect::<Vec<_>>(), [3, 2]);
        assert_eq!((games[1].lose.clone(), games[1].played.as_deref()), (team("Simon", "August"), Some("2026-12-23")));
        let again = Log::open(&path).unwrap();
        assert_eq!((again.state().games(), again.state().events), (games, 5));
        assert_eq!(again.bytes(), log.bytes());
        assert_eq!(fs::read(&path).unwrap(), log.bytes());
    }

    #[test]
    fn a_game_recorded_late_goes_where_it_was_played() {
        let mut log = Log::open(&temp("late")).unwrap();
        add(&mut log, vec![game(Some("2026-12-23")), game(Some("2026-12-20")), game(None)]).unwrap();
        assert_eq!(log.state().games().iter().map(|g| g.id).collect::<Vec<_>>(), [3, 2, 1]);
    }

    #[test]
    fn a_fix_can_take_the_date_away() {
        let path = temp("undate");
        let mut log = Log::open(&path).unwrap();
        add(&mut log, vec![game(Some("2026-12-20")), game(Some("2026-12-21"))]).unwrap();
        let fix = |json| vec![serde_json::from_str(json).unwrap()];
        add(&mut log, fix(r#"{"type":"fix","game":1,"win":["Losha","August"]}"#)).unwrap();
        assert_eq!(log.state().games()[0].played.as_deref(), Some("2026-12-20"));
        add(&mut log, fix(r#"{"type":"fix","game":2,"played":null}"#)).unwrap();
        let games = log.state().games();
        assert_eq!((games[0].id, games[0].played.clone()), (2, None));
        assert_eq!(Log::open(&path).unwrap().state().games(), games);
    }

    #[test]
    fn a_score_is_kept_and_can_be_fixed_or_taken_away() {
        let path = temp("score");
        let mut log = Log::open(&path).unwrap();
        let game = r#"{"type":"game","played":null,"win":["Losha","Neel"],"lose":["Simon","Axel"]"#;
        send(&mut log, &format!(r#"[{game}}},{game},"score":[21,17]}}]"#)).unwrap();
        let scores = |log: &Log| log.state().games().iter().map(|g| g.score).collect::<Vec<_>>();
        assert_eq!(scores(&log), [None, Some([21, 17])]);
        let lines = String::from_utf8(log.bytes().to_vec()).unwrap();
        assert!(!lines.lines().next().unwrap().contains("score") && lines.ends_with(",\"score\":[21,17]}\n"), "{lines}");
        // A fix of something else leaves it.
        send(&mut log, r#"[{"type":"fix","game":2,"played":"2026-12-24"},{"type":"fix","game":1,"score":[25,23]}]"#).unwrap();
        assert_eq!(scores(&log), [Some([25, 23]), Some([21, 17])]);
        send(&mut log, r#"[{"type":"fix","game":1,"score":null}]"#).unwrap();
        assert_eq!(scores(&log), [None, Some([21, 17])]);
        assert_eq!(scores(&Log::open(&path).unwrap()), scores(&log));

        let before = log.bytes().to_vec();
        for bad in ["[17,21]", "[21,21]", "[21]", "[21,17,3]", "[21,-1]", "[300,17]", "\"21-17\""] {
            assert!(send(&mut log, &format!(r#"[{game},"score":{bad}}}]"#)).is_err(), "{bad}");
            assert!(send(&mut log, &format!(r#"[{{"type":"fix","game":2,"score":{bad}}}]"#)).is_err(), "{bad}");
        }
        assert_eq!(log.bytes(), before);
    }

    #[test]
    fn a_bad_event_records_none_of_them() {
        let path = temp("bad");
        let mut log = Log::open(&path).unwrap();
        let dated = |d: &str| game(Some(d));
        let same = Change::Game { era: Era::New, played: None, win: team("Losha", "Neel"), lose: team("losha", "Axel"), score: None };
        let blank = Change::Game { era: Era::New, played: None, win: team("Losha", ""), lose: team("Simon", "Axel"), score: None };
        let nothing = Change::Fix { game: 1, played: None, win: None, lose: None, score: None };
        let missing = Change::Remove { game: 9, why: "x".into() };
        for bad in [dated("2026-02-29"), dated("2026-13-01"), dated("12/23/2026"), dated("2026-1é-1"), same, blank, nothing, missing] {
            let result = add(&mut log, vec![game(None), bad.clone()]);
            assert!(matches!(result, Err(AppendError::Bad(_))), "{bad:?}");
        }
        assert_eq!((log.state().events, fs::read(&path).unwrap().len()), (0, 0));
        add(&mut log, vec![dated("2028-02-29")]).unwrap();
    }

    /// Events as they are sent, on a log where Losha, Neel, Simon and Axel have played.
    fn send(log: &mut Log, events: &str) -> Result<(), String> {
        match add(log, serde_json::from_str(events).map_err(|e| e.to_string())?) {
            Ok(()) => Ok(()),
            Err(AppendError::Bad(why)) => Err(why),
            Err(e) => panic!("{e:?}"),
        }
    }
    const LEFT: &str = r#"[{"type":"variant","name":"LoshaLeft","of":"Losha","as":"left-handed"}]"#;

    #[test]
    fn a_variant_can_be_added_replaced_and_undone() {
        let path = temp("variant");
        let mut log = Log::open(&path).unwrap();
        add(&mut log, vec![game(None)]).unwrap();
        // The person is spelled as in the games.
        send(&mut log, &LEFT.replace("\"Losha\"", "\"losha\"")).unwrap();
        let variant = |of: &str, how: &str| [Variant { name: "LoshaLeft".into(), of: of.into(), how: how.into() }];
        assert_eq!(log.state().variants(), variant("Losha", "left-handed"));
        assert_eq!(serde_json::to_string(log.state().variants()).unwrap(), r#"[{"name":"LoshaLeft","of":"Losha","as":"left-handed"}]"#);
        send(&mut log, r#"[{"type":"variant","name":"loshaleft","of":"Neel","as":"injured"}]"#).unwrap();
        assert_eq!(log.state().variants()[0].of, "Neel");
        assert_eq!(log.state().variants().len(), 1);
        send(&mut log, LEFT).unwrap();
        let again = Log::open(&path).unwrap();
        assert_eq!((again.state().variants(), again.state().events), (&variant("Losha", "left-handed")[..], 4));
        assert_eq!(again.state().games(), log.state().games());
        send(&mut log, r#"[{"type":"variant","name":"LoshaLeft","of":null}]"#).unwrap();
        assert!(Log::open(&path).unwrap().state().variants().is_empty());
        assert!(String::from_utf8(log.bytes().to_vec()).unwrap().ends_with("\"type\":\"variant\",\"name\":\"LoshaLeft\",\"of\":null}\n"));
    }

    #[test]
    fn a_variant_that_makes_no_sense_is_refused() {
        let mut log = Log::open(&temp("variant-bad")).unwrap();
        add(&mut log, vec![game(None)]).unwrap();
        send(&mut log, LEFT).unwrap();
        let before = log.bytes().to_vec();
        let long = "x".repeat(41);
        for (name, of, how, why) in [
            ("KatieLeft", "Katie", "left-handed", "has not played"),
            ("LoshaLeftInjured", "LoshaLeft", "injured", "has not played"),
            ("neel", "Neel", "injured", "of themselves"),
            ("Losha", "Neel", "injured", "has a variant"),
            ("Losha2", "Losha", "Left-handed", "is already LoshaLeft"),
            ("Axel", "Losha", "injured", "in game 1, Losha and Axel are the same person"),
            ("Neel", "Losha", "injured", "same person"),
            ("NeelLeft", "Neel", "", "not a way to play"),
            ("NeelLeft", "Neel", " left", "not a way to play"),
            ("NeelLeft", "Neel", &long, "not a way to play"),
            ("", "Neel", "injured", "not a player's name"),
            (&long, "Neel", "injured", "not a player's name"),
        ] {
            let event = json!([{"type":"variant","name":"SimonLeft","of":"Simon","as":"left-handed"}, {"type":"variant","name":name,"of":of,"as":how}]);
            let said = send(&mut log, &event.to_string()).unwrap_err();
            assert!(said.contains(why), "{name}: {said}");
        }
        for (event, why) in [
            (r#"{"type":"variant","name":"NeelLeft","of":"Neel"}"#, "as"),
            (r#"{"type":"variant","name":"NeelLeft"}"#, "missing field `of`"),
            (r#"{"type":"variant","name":"NeelLeft","of":null}"#, "not a variant"),
            (r#"{"type":"variant","name":"LoshaLeft","of":null,"as":"injured"}"#, "no one"),
        ] {
            let said = send(&mut log, &format!("[{event}]")).unwrap_err();
            assert!(said.contains(why), "{event}: {said}");
        }
        assert_eq!((log.bytes(), log.state().events, log.state().variants().len()), (&before[..], 2, 1));

        // One who has played is still not someone to have variants of their own.
        send(&mut log, r#"[{"type":"game","played":null,"win":["LoshaLeft","Neel"],"lose":["Simon","Axel"]}]"#).unwrap();
        let said = send(&mut log, r#"[{"type":"variant","name":"Both","of":"LoshaLeft","as":"injured"}]"#).unwrap_err();
        assert!(said.contains("already Losha, left-handed"), "{said}");
    }

    #[test]
    fn nobody_plays_a_game_with_or_against_themselves() {
        let mut log = Log::open(&temp("variant-game")).unwrap();
        add(&mut log, vec![game(None)]).unwrap();
        send(&mut log, LEFT).unwrap();
        send(&mut log, r#"[{"type":"variant","name":"LoshaHurt","of":"Losha","as":"injured"}]"#).unwrap();
        for bad in [
            r#"{"type":"game","played":null,"win":["Losha","LoshaLeft"],"lose":["Simon","Axel"]}"#,
            r#"{"type":"game","played":null,"win":["loshaleft","Neel"],"lose":["Simon","losha"]}"#,
            r#"{"type":"game","played":null,"win":["LoshaLeft","Neel"],"lose":["LoshaHurt","Axel"]}"#,
            r#"{"type":"fix","game":1,"lose":["LoshaLeft","Axel"]}"#,
        ] {
            let said = send(&mut log, &format!("[{bad}]")).unwrap_err();
            assert!(said.contains("are the same person"), "{bad}: {said}");
        }
        send(&mut log, r#"[{"type":"fix","game":1,"win":["LoshaLeft","Neel"]}]"#).unwrap();
        assert_eq!(log.state().events, 4);
    }

    #[test]
    fn a_retry_is_refused() {
        let mut log = Log::open(&temp("retry")).unwrap();
        log.append(0, vec![game(None)], UNIX_EPOCH).unwrap();
        assert!(matches!(log.append(0, vec![game(None)], UNIX_EPOCH), Err(AppendError::Moved(1))));
    }

    #[test]
    fn a_write_cut_short_is_set_aside_and_a_damaged_log_is_refused() {
        let path = temp("torn");
        add(&mut Log::open(&path).unwrap(), vec![game(None)]).unwrap();
        let good = fs::read(&path).unwrap();
        fs::write(&path, [&good[..], b"{\"id\":2,"].concat()).unwrap();
        let mut log = Log::open(&path).unwrap();
        assert_eq!(fs::read(&path).unwrap(), good);
        assert_eq!(fs::read(path.with_extension("jsonl.torn")).unwrap(), b"{\"id\":2,\n");
        add(&mut log, vec![game(None)]).unwrap();
        assert_eq!(Log::open(&path).unwrap().state().events, 2);

        fs::write(&path, [&good[..], b"nonsense\n", &good[..]].concat()).unwrap();
        assert!(Log::open(&path).err().unwrap().contains(":2:"));
        fs::write(&path, [&good[..], &good[..]].concat()).unwrap();
        assert!(Log::open(&path).err().unwrap().contains("event 1 where 2"));
    }

    #[test]
    fn a_crash_part_way_through_a_request_records_none_of_it() {
        let path = temp("part");
        let mut log = Log::open(&path).unwrap();
        add(&mut log, vec![game(None), game(None)]).unwrap();
        let good = log.bytes().to_vec();
        add(&mut log, vec![game(None), game(None), game(None)]).unwrap();
        let all = log.bytes().to_vec();
        for cut in good.len()..all.len() {
            fs::write(&path, &all[..cut]).unwrap();
            let mut log = Log::open(&path).unwrap();
            assert_eq!((log.state().events, log.bytes()), (2, &good[..]), "cut at {cut}");
            assert_eq!(fs::read(&path).unwrap(), good);
            add(&mut log, vec![game(None)]).unwrap();
            assert_eq!(Log::open(&path).unwrap().state().events, 3);
        }
        fs::write(&path, &all).unwrap();
        assert_eq!(Log::open(&path).unwrap().state().events, 5);
    }

    #[test]
    fn times() {
        let at = |s| utc(UNIX_EPOCH + Duration::from_secs(s));
        assert_eq!(at(0), "1970-01-01T00:00:00Z");
        assert_eq!(at(951_782_399), "2000-02-28T23:59:59Z");
        assert_eq!(at(951_782_400), "2000-02-29T00:00:00Z");
        assert_eq!(at(1_798_063_500), "2026-12-23T22:05:00Z");
    }
}
