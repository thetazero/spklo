//! The fairest teams from a group of people, as the Balanced page shows them.

use serde::Serialize;

use crate::log::{person, same};
use crate::ratings::{Table, rounded};

pub const PLAYERS: std::ops::RangeInclusive<usize> = 4..=20;
const SHOWN: usize = 10;

#[derive(Debug, Serialize)]
pub struct Player {
    pub name: String,
    pub elo: f64,
    pub games: usize,
}

#[derive(Debug, Serialize)]
pub struct Side {
    pub players: [Player; 2],
    /// The two ratings added up.
    pub elo: f64,
    pub chance: f64,
    /// How many games these two have played as a team.
    pub together: usize,
}

#[derive(Debug, Serialize)]
pub struct Matchup {
    pub difference: f64,
    pub teams: [Side; 2],
}

/// The ten matchups with the smallest difference in rating, closest first; of equals, as they were named.
/// Nobody is in one twice, not as themselves and a variant either.
pub fn fairest(table: &Table, names: &[String]) -> Result<Vec<Matchup>, String> {
    if !PLAYERS.contains(&names.len()) {
        return Err(format!("name {} to {} players, not {}", PLAYERS.start(), PLAYERS.end(), names.len()));
    }
    for (i, name) in names.iter().enumerate() {
        if !table.players.contains_key(name) {
            return Err(format!("{name:?} has not played a game"));
        }
        if names[..i].contains(name) {
            return Err(format!("{name} is named twice"));
        }
    }
    let elo = |i: usize| table.players[&names[i]].0;
    let people: Vec<&str> = names.iter().map(|name| person(&table.variants, name)).collect();
    let different = |i: usize, j: usize| !same(people[i], people[j]);

    let n = names.len();
    let pairs: Vec<[usize; 2]> = (0..n).flat_map(|i| (i + 1..n).map(move |j| [i, j])).filter(|[i, j]| different(*i, *j)).collect();
    let mut matchups = Vec::new();
    for (k, &one) in pairs.iter().enumerate() {
        for &two in &pairs[k + 1..] {
            if one.iter().all(|i| two.iter().all(|j| different(*i, *j))) {
                matchups.push(((elo(one[0]) + elo(one[1]) - (elo(two[0]) + elo(two[1]))).abs(), one, two));
            }
        }
    }
    matchups.sort_by(|a, b| a.0.total_cmp(&b.0));

    let shown = matchups.into_iter().take(SHOWN).map(|(difference, one, two)| {
        let team = |pair: [usize; 2]| pair.map(|i| names[i].as_str());
        let chance = table.forecast.chance(team(one), team(two));
        let side = |pair: [usize; 2], chance: f64| Side {
            players: pair.map(|i| Player { name: names[i].clone(), elo: rounded(elo(i), 6), games: table.players[&names[i]].1 }),
            elo: rounded(elo(pair[0]) + elo(pair[1]), 6),
            chance: rounded(chance, 8),
            together: table.games_together(&names[pair[0]], &names[pair[1]]),
        };
        Matchup { difference: rounded(difference, 6), teams: [side(one, chance), side(two, 1.0 - chance)] }
    });
    Ok(shown.collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::log::Change;
    use crate::ratings::Rater;
    use crate::whr::tests::{games, golden, log_with, updated};
    use serde_json::Value;
    use std::time::UNIX_EPOCH;

    /// 44 picks from the live players, variants among them, and what the page made of them when it worked it out itself.
    #[test]
    fn gives_the_matchups_the_page_always_had() {
        let saved: Value = serde_json::from_str(include_str!("../tests/balanced.json")).unwrap();
        let mut log = log_with("fairest", &games(&golden()));
        let text = |value: &Value| value.as_str().unwrap().to_string();
        for v in saved["variants"].as_array().unwrap() {
            let change = Change::Variant { name: text(&v["name"]), of: Some(text(&v["of"])), how: Some(text(&v["as"])) };
            log.append(log.state().events, vec![change], UNIX_EPOCH).unwrap();
        }
        let games = log.state().games();
        let table = Rater::new().follow(&games).publish(log.state().events, &games, log.state().variants()).table;
        let picks = saved["picks"].as_array().unwrap();
        assert_eq!(picks.len(), 44);
        let now = |pick: &Value| -> Vec<Value> {
            let names: Vec<String> = pick[0].as_array().unwrap().iter().map(text).collect();
            let matchups = fairest(&table, &names).unwrap();
            matchups.iter().map(|Matchup { difference, teams: [one, two] }| {
                assert!((one.chance + two.chance - 1.0).abs() < 1.1e-8);
                let four: Vec<&String> = one.players.iter().chain(&two.players).map(|player| &player.name).collect();
                serde_json::json!([four, difference, one.elo, two.elo, one.chance, one.together, one.players[0].games])
            }).collect()
        };
        let lines = || picks.iter().map(|pick| serde_json::json!([pick[0], now(pick)]).to_string()).collect::<Vec<_>>().join(",\n");
        if updated("tests/balanced.json", || format!("{{\"variants\":{},\n\"picks\":[\n{}\n]}}\n", saved["variants"], lines())) {
            return;
        }
        for pick in picks {
            let shown = |m: &Value| {
                let number = |i: usize, decimals| rounded(m[i].as_f64().unwrap(), decimals);
                (m[0].clone(), number(1, 6), number(2, 6), number(3, 6), number(4, 8), m[5].clone(), m[6].clone())
            };
            let then = pick[1].as_array().unwrap();
            assert_eq!(now(pick).iter().map(shown).collect::<Vec<_>>(), then.iter().map(shown).collect::<Vec<_>>(), "{}", pick[0]);
        }
    }
}
