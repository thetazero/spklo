//! How good the predictions are, for tuning the formula: `npm run eval`. See README.md in this folder.

mod elo;
mod metrics;
mod report;

use std::path::Path;
use std::process::Command;
use std::{env, fs};

use serde::Deserialize;
use spklo::log::Team;
use spklo::whr::{self, PRODUCTION, Whr};

use elo::Elo;
use metrics::{Teams, View, min_prior_games};

enum Model {
    Whr(whr::Config),
    Elo(elo::Config),
}

/// The models to compare. The first is the reference, and has the full report. One that is better in both
/// columns, by more than the noise, is worth making `PRODUCTION` in `whr.rs`.
const MODELS: &[(&str, Model)] = &[
    ("baseline (production)", Model::Whr(PRODUCTION)),
    // What WHR replaced, so that every run shows whether it is still better.
    ("elo (old prod)", Model::Elo(elo::OLD_PRODUCTION)),
    ("drift=4", Model::Whr(whr::Config { drift_elo_per_step: 4.0, ..PRODUCTION })),
    ("drift=10", Model::Whr(whr::Config { drift_elo_per_step: 10.0, ..PRODUCTION })),
    ("prior=150", Model::Whr(whr::Config { prior_elo_stdev: 150.0, ..PRODUCTION })),
    ("prior=300", Model::Whr(whr::Config { prior_elo_stdev: 300.0, ..PRODUCTION })),
    ("no shrink", Model::Whr(whr::Config { variance_shrink: false, ..PRODUCTION })),
    ("step=4 matches", Model::Whr(whr::Config { games_per_step: 4, ..PRODUCTION })),
];

impl Model {
    /// The chance the winners of each game had, from the games before it alone.
    fn chances(&self, games: &[Teams]) -> Vec<f64> {
        match self {
            Model::Whr(config) => {
                let mut whr = Whr::new(*config);
                games.iter().map(|(win, lose)| whr.add(win, lose).chance).collect()
            }
            Model::Elo(config) => {
                let mut elo = Elo::new(*config);
                games.iter().map(|(win, lose)| elo.add(win, lose)).collect()
            }
        }
    }
}

/// One model's predictions, seen two ways, because they disagree about newcomers.
struct Scored {
    name: &'static str,
    all: View,
    /// Only the games in which everyone had played a few before.
    experienced: View,
}

fn score(name: &'static str, model: &Model, games: &[Teams], min_games: usize) -> Scored {
    let (chances, prior) = (model.chances(games), min_prior_games(games));
    let view = |min_games: usize| {
        let counts = |i: &usize| prior[*i] >= min_games;
        let (games, chances) = (0..games.len()).filter(counts).map(|i| (games[i].clone(), chances[i])).unzip();
        View { min_games, games, chances }
    };
    Scored { name, all: view(0), experienced: view(min_games) }
}

#[derive(Deserialize)]
struct Games {
    games: Vec<Game>,
}
#[derive(Deserialize)]
struct Game {
    era: String,
    win: Team,
    lose: Team,
}

/// The live games, kept in a file so that every run sees the same ones until `EVAL_REFRESH=1`.
fn load() -> Result<(Vec<Game>, String), String> {
    let kept = Path::new(env!("CARGO_MANIFEST_DIR")).join(".games-cache.json");
    let mut source = format!("cache ({})", kept.display());
    if !kept.exists() || env::var("EVAL_REFRESH").is_ok_and(|v| v == "1") {
        let url = format!("{}/api/games", env::var("SPIKE_URL").unwrap_or("https://spike.losha.dev".into()));
        let got = Command::new("curl").args(["-fsS", &url]).output().map_err(|e| format!("curl: {e}"))?;
        if got.status.success() && serde_json::from_slice::<Games>(&got.stdout).is_ok() {
            fs::write(&kept, &got.stdout).map_err(|e| format!("{}: {e}", kept.display()))?;
            source = format!("{url} (fetched, cached)");
        } else {
            let why = format!("could not get {url}: {}", String::from_utf8_lossy(&got.stderr).trim());
            if !kept.exists() {
                return Err(why);
            }
            source = format!("cache — {why}");
        }
    }
    let text = fs::read(&kept).map_err(|e| format!("{}: {e}", kept.display()))?;
    let Games { games } = serde_json::from_slice(&text).map_err(|e| format!("{}: {e}", kept.display()))?;
    Ok((games, source))
}

fn run() -> Result<(), String> {
    let min_games = match env::var("EVAL_MIN_GAMES") {
        Ok(text) => text.parse().map_err(|_| format!("EVAL_MIN_GAMES is not a number: {text:?}"))?,
        Err(_) => 5,
    };
    let old_only = match env::var("EVAL_DATASET").as_deref() {
        Ok("old") => true,
        Ok("both") | Err(_) => false,
        Ok(other) => return Err(format!("EVAL_DATASET is old or both, not {other:?}")),
    };
    let (games, source) = load()?;
    let games: Vec<Teams> = games.into_iter().filter(|game| !old_only || game.era == "old").map(|game| (game.win, game.lose)).collect();
    println!("loaded {} matches — source: {source}\n", games.len());
    let models: Vec<Scored> = MODELS.iter().map(|(name, model)| score(name, model, &games, min_games)).collect();
    if models[0].experienced.chances.is_empty() {
        return Err(format!("no game in which everyone had played {min_games} before"));
    }
    println!("{}\n{}", report::full(&models[0]), report::comparison(&models));
    Ok(())
}

fn main() {
    if let Err(e) = run() {
        eprintln!("error: {e}");
        std::process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::metrics::Delta;

    /// Compares with a file, or with `UPDATE_SAVED=1` writes it, for a change of the formula. From `server/`.
    fn check(path: &str, now: &str) {
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join(path);
        if env::var("UPDATE_SAVED").is_ok_and(|v| v == "1") {
            fs::write(&path, now).unwrap();
        }
        assert_eq!(fs::read_to_string(&path).unwrap(), now);
    }

    /// The live games of 2026-12-23. The numbers are those of the TypeScript this was before.
    #[test]
    fn reports_what_it_always_did() {
        type Rest = serde::de::IgnoredAny;
        let golden: Vec<([u32; 4], Rest, Rest, Rest)> = serde_json::from_str(include_str!("../../../tests/golden.json")).unwrap();
        let games: Vec<Teams> = golden.iter().map(|(four, ..)| {
            let [a, b, c, d] = four.map(|n| n.to_string());
            ([a, b], [c, d])
        }).collect();
        let models: Vec<Scored> = MODELS.iter().map(|(name, model)| score(name, model, &games, 5)).collect();
        check("tests/eval.txt", &format!("{}\n{}\n", report::full(&models[0]), report::comparison(&models)));

        // The Stats page works these out itself, from what it is served, and has a test with the same file.
        let summary = models[0].all.summary();
        let shown = serde_json::json!({
            "loss": format!("{:.6}", summary.loss),
            "skill": format!("{:.6}", summary.skill),
            "accuracy": format!("{:.6}", summary.accuracy),
            "brier": format!("{:.6}", summary.brier),
            "calibrationError": format!("{:.6}", summary.calibration_error),
        });
        check("../src/data/metrics.json", &format!("{shown:#}\n"));
    }

    fn view(chances: &[f64]) -> View {
        let team = |a: &str, b: &str| [a.to_string(), b.to_string()];
        View { min_games: 0, games: vec![(team("a", "b"), team("c", "d")); chances.len()], chances: chances.into() }
    }

    #[test]
    fn scores_known_predictions() {
        let even = view(&[0.5, 0.5]).summary();
        assert!((even.loss - std::f64::consts::LN_2).abs() < 1e-12 && even.skill.abs() < 1e-12);
        assert_eq!((even.accuracy, even.brier), (0.5, 0.25));
        let sure = view(&[0.9, 0.8]).summary();
        assert!(sure.accuracy == 1.0 && sure.implied > 0.8 && sure.loss < even.loss);
        assert_eq!([0, 30, 60, 240].map(metrics::bucket_count), [2, 2, 4, 10]);
        // One that is certain is in the highest bucket.
        assert_eq!(view(&[1.0]).buckets()[0].count, 1);
        assert_eq!(view(&[0.5, 0.5, 0.25, 0.25]).quarters().len(), 4);
        assert_eq!(view(&[0.5]).quarters().len(), 1);
    }

    #[test]
    fn tells_an_edge_from_noise() {
        let reference = [0.7; 100];
        let always: Vec<f64> = reference.iter().map(|loss| loss - 0.05).collect();
        let noisy: Vec<f64> = always.iter().enumerate().map(|(i, loss)| loss + if i % 2 == 0 { 1.0 } else { -1.0 }).collect();
        assert!(Delta::between(&always, &reference).significant());
        assert!(!Delta::between(&noisy, &reference).significant());
        assert!(!Delta::between(&reference, &reference).significant());
    }

    #[test]
    fn counts_the_games_before() {
        let team = |a: &str, b: &str| [a.to_string(), b.to_string()];
        let games = [(team("a", "b"), team("c", "d")), (team("a", "c"), team("b", "d")), (team("a", "b"), team("c", "e"))];
        assert_eq!(min_prior_games(&games), [0, 1, 0]);
    }
}
