//! The model the site had before Whole-History Rating, kept to compare with: a team is as strong as its two
//! ratings added up, and each result moves all four by a share of the surprise.

use std::collections::HashMap;

use spklo::log::Team;
use spklo::whr::NEWCOMER;

#[derive(Clone, Copy)]
pub struct Config {
    pub normal_k: f64,
    /// For someone's first games, `high_k_games` of them.
    pub high_k: f64,
    pub high_k_games: usize,
}

pub const OLD_PRODUCTION: Config = Config { normal_k: 20.0, high_k: 80.0, high_k_games: 10 };

pub struct Elo {
    config: Config,
    /// Everyone's rating and how many games they have played.
    players: HashMap<String, (f64, usize)>,
}

impl Elo {
    pub fn new(config: Config) -> Elo {
        Elo { config, players: HashMap::new() }
    }

    fn of(&self, name: &str) -> (f64, usize) {
        self.players.get(name).copied().unwrap_or((NEWCOMER, 0))
    }

    /// Takes in the next game, and gives the chance its winners had.
    pub fn add(&mut self, win: &Team, lose: &Team) -> f64 {
        let elo = |team: &Team| self.of(&team[0]).0 + self.of(&team[1]).0;
        let chance = 1.0 / (1.0 + libm::pow(10.0, (elo(lose) - elo(win)) / 400.0));
        let k = |name: &String| if self.of(name).1 < self.config.high_k_games { self.config.high_k } else { self.config.normal_k };
        let (win_k, lose_k) = (win.each_ref().map(k), lose.each_ref().map(k));
        let (win_total, lose_total) = (win_k[0] + win_k[1], lose_k[0] + lose_k[1]);
        // What the winners gain together, which each of a team has a part of as large as their K.
        let change = (win_total + lose_total) / 2.0 * (1.0 - chance);
        let won = win.iter().zip(win_k).map(|(name, k)| (name, k / win_total * change));
        let lost = lose.iter().zip(lose_k).map(|(name, k)| (name, -(k / lose_total) * change));
        for (name, change) in won.chain(lost).collect::<Vec<_>>() {
            let (elo, games) = self.of(name);
            self.players.insert(name.clone(), (elo + change, games + 1));
        }
        chance
    }
}
