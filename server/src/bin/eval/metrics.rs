//! How good a list of predictions was. Each is the chance the winners were given before the game was played, so
//! every game is one the model had not seen, and there is nothing to hold out.

use std::collections::HashMap;
use std::f64::consts::LN_2;

use spklo::log::Team;

pub type Teams = (Team, Team);

/// The predictions of one model for the games that count, which are the same for every model.
pub struct View {
    /// Everyone in these games had played at least this many before.
    pub min_games: usize,
    pub games: Vec<Teams>,
    pub chances: Vec<f64>,
}

pub struct Summary {
    /// The sum of -ln(p), and its mean: the number to get down.
    pub total_loss: f64,
    pub loss: f64,
    /// 0 is a coin flip, 1 is perfect.
    pub skill: f64,
    /// The geometric mean of the chances the winners were given.
    pub implied: f64,
    /// How often the favourite won; an even game is half.
    pub accuracy: f64,
    /// The mean of (1 - p)^2.
    pub brier: f64,
    /// How far predicted and real win rates are apart, over the buckets.
    pub calibration_error: f64,
}

pub struct Bucket {
    pub from: f64,
    pub to: f64,
    pub predicted: f64,
    pub observed: f64,
    pub count: usize,
}

pub struct Player {
    pub name: String,
    pub expected: f64,
    pub wins: usize,
    pub games: usize,
}

pub fn mean(numbers: &[f64]) -> f64 {
    numbers.iter().fold(0.0, |sum, x| sum + x) / numbers.len() as f64
}

/// For each game, the fewest any of its four had played before it.
pub fn min_prior_games(games: &[Teams]) -> Vec<usize> {
    let mut played: HashMap<&String, usize> = HashMap::new();
    let mut fewest = Vec::new();
    for (win, lose) in games {
        let four = || win.iter().chain(lose);
        fewest.push(four().map(|name| played.get(name).copied().unwrap_or(0)).min().expect("four players"));
        for name in four() {
            *played.entry(name).or_default() += 1;
        }
    }
    fewest
}

/// Two data points a game, and a bucket wants about 25.
pub fn bucket_count(games: usize) -> usize {
    (games * 2 / 25).clamp(2, 10)
}

impl View {
    pub fn losses(&self) -> Vec<f64> {
        self.chances.iter().map(|p| -libm::log(*p)).collect()
    }

    pub fn summary(&self) -> Summary {
        let losses = self.losses();
        let loss = mean(&losses);
        let right = self.chances.iter().map(|p| if *p > 0.5 { 1.0 } else if *p == 0.5 { 0.5 } else { 0.0 });
        let buckets = self.buckets();
        let points: usize = buckets.iter().map(|bucket| bucket.count).sum();
        Summary {
            total_loss: losses.iter().fold(0.0, |sum, x| sum + x),
            loss,
            skill: 1.0 - loss / LN_2,
            implied: (-loss).exp(),
            accuracy: mean(&right.collect::<Vec<_>>()),
            brier: mean(&self.chances.iter().map(|p| (1.0 - p) * (1.0 - p)).collect::<Vec<_>>()),
            calibration_error: buckets.iter().map(|b| b.count as f64 / points as f64 * (b.predicted - b.observed).abs()).sum(),
        }
    }

    /// Predicted and real win rates from 50% to 100%, the surest first. A game counts twice, once for each team.
    pub fn buckets(&self) -> Vec<Bucket> {
        let n = bucket_count(self.chances.len());
        let size = 0.5 / n as f64;
        let points: Vec<(f64, bool)> = self.chances.iter().flat_map(|p| [(*p, true), (1.0 - p, false)]).collect();
        let mut buckets = Vec::new();
        for i in (0..n).rev() {
            let (from, to) = (0.5 + i as f64 * size, 0.5 + (i + 1) as f64 * size);
            let inside = |p: f64| p >= from && (p < to || i == n - 1);
            let points: Vec<_> = points.iter().filter(|(p, _)| inside(*p)).collect();
            if !points.is_empty() {
                let count = points.len();
                let predicted = points.iter().map(|(p, _)| p).sum::<f64>() / count as f64;
                let observed = points.iter().filter(|(_, won)| *won).count() as f64 / count as f64;
                buckets.push(Bucket { from, to, predicted, observed, count });
            }
        }
        buckets
    }

    /// Those with more than five games, by name.
    pub fn players(&self) -> Vec<Player> {
        let mut players: Vec<Player> = Vec::new();
        for ((win, lose), chance) in self.games.iter().zip(&self.chances) {
            for (team, chance, won) in [(win, *chance, 1), (lose, 1.0 - chance, 0)] {
                for name in team {
                    let i = players.iter().position(|player| player.name == *name).unwrap_or_else(|| {
                        players.push(Player { name: name.clone(), expected: 0.0, wins: 0, games: 0 });
                        players.len() - 1
                    });
                    players[i].expected += chance;
                    players[i].wins += won;
                    players[i].games += 1;
                }
            }
        }
        players.retain(|player| player.games > 5);
        players.sort_by_key(|player| player.name.to_lowercase());
        players
    }

    /// The loss of each quarter of the games, oldest first: whether the model gets better with more games.
    pub fn quarters(&self) -> Vec<f64> {
        let losses = self.losses();
        let part = |i: usize| &losses[losses.len() * i / 4..losses.len() * (i + 1) / 4];
        (0..4).map(part).filter(|part| !part.is_empty()).map(mean).collect()
    }
}

/// One model against another, game by game. The same games are hard for both, so this sees much smaller
/// differences than two averages would.
pub struct Delta {
    /// Below 0 is better.
    pub mean: f64,
    /// Half of the 95% confidence interval.
    pub half: f64,
}

impl Delta {
    pub fn between(candidate: &[f64], reference: &[f64]) -> Delta {
        let deltas: Vec<f64> = candidate.iter().zip(reference).map(|(a, b)| a - b).collect();
        if deltas.len() < 2 {
            return Delta { mean: 0.0, half: 0.0 };
        }
        let mean = mean(&deltas);
        let variance = deltas.iter().map(|d| (d - mean).powi(2)).sum::<f64>() / (deltas.len() - 1) as f64;
        Delta { mean, half: 1.96 * (variance / deltas.len() as f64).sqrt() }
    }

    /// Whether 0 is outside the interval: more than noise.
    pub fn significant(&self) -> bool {
        self.mean.abs() > self.half
    }
}
