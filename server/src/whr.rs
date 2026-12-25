//! Whole-History Rating (Coulom, 2008), adapted to 2v2: games in, everyone's rating out.
//! This is the only place that knows how a rating or a chance to win is worked out.
//!
//! Every player has a rating *curve*, not a number: one point per time step they played on. The
//! model maximises
//!
//! ```text
//!     sum over games    log P(the result)
//!   + sum over players  log P(their curve)
//! ```
//!
//! where a team is as strong as the sum of its two players, P(A beats B) = sigmoid(A - B), and a
//! curve is a Brownian motion, r(t2) - r(t1) ~ N(0, w^2 (t2 - t1)), that starts from N(0, prior^2).
//! The prior is what pins the level: without it, adding a constant to everyone changes no result.
//!
//! It is fitted by Newton's method on one player's whole curve at a time, going round the players
//! ("sweeps"). A player's Hessian is tridiagonal, so a step costs O(their points).
//!
//! A game played today also revises what the fit believes about last month. That is how it gets
//! today's ratings right, but only the fit sees it: what is shown is each rating as it was after
//! each game, and those are written once. See docs/ratings.md.

use std::collections::HashMap;
use std::f64::consts::{LN_10, PI};

use crate::log::Team;

/// Elo points per unit of natural (base e) rating.
const ELO_PER_NAT: f64 = 400.0 / LN_10;
/// What someone is rated before their first game.
pub const NEWCOMER: f64 = 500.0;
/// Newton steps larger than this (natural units) are cut short, for stability.
const MAX_NEWTON_STEP: f64 = 1.0;
/// The refit after a game stops once no rating moves by more than this: 1e-4 is 0.017 Elo. On the
/// real games it leaves every rating within 0.05 Elo of the exact fit.
const TOLERANCE: f64 = 1e-4;
/// Keeps -log(p) finite when the model is very sure.
const PROBABILITY_EPSILON: f64 = 1e-12;

#[derive(Clone, Copy, Debug)]
pub struct Config {
    /// How much a player's true strength drifts, as the Elo standard deviation gathered per time
    /// step. Higher forgets older games faster.
    pub drift_elo_per_step: f64,
    /// Standard deviation (Elo) of the prior on a first rating.
    pub prior_elo_stdev: f64,
    /// Games per time step. 1 gives every game its own.
    pub games_per_step: usize,
    /// Pull chances toward 50% by how unsure the four ratings are (like Glicko).
    pub variance_shrink: bool,
    /// The most sweeps after one game. A cap, not a count: they stop when nothing moves any more.
    pub max_sweeps: usize,
}

/// Tuned on two objectives, because they disagree: judged only on games between experienced players
/// a very weak prior keeps winning, and judged on every game that same prior is far too sure about
/// people it has barely seen.
pub const PRODUCTION: Config = Config {
    drift_elo_per_step: 6.0,
    prior_elo_stdev: 200.0,
    games_per_step: 1,
    variance_shrink: true,
    max_sweeps: 100,
};

/// The same bits on every machine. `f64::exp` is whatever the platform's C library does, so a
/// laptop and the image could differ in the last digit; this is also what browsers use.
fn sigmoid(x: f64) -> f64 {
    1.0 / (1.0 + libm::exp(-x))
}

/// What the model thinks of someone's rating at one moment, in natural units.
#[derive(Clone, Copy, Debug)]
struct Belief {
    mean: f64,
    variance: f64,
}

/// The chance the first team beats the second.
fn chance(team: [Belief; 2], opponents: [Belief; 2], shrink: bool) -> f64 {
    let (mut difference, mut variance) = (0.0, 0.0);
    for belief in team {
        difference += belief.mean;
        variance += belief.variance;
    }
    for belief in opponents {
        difference -= belief.mean;
        variance += belief.variance;
    }
    // Averaging the logistic over a Gaussian belief pulls it toward 50%. 3/pi^2 is the usual
    // logistic-to-probit constant (Glicko's g).
    let shrink = if shrink { 1.0 / f64::sqrt(1.0 + (3.0 * variance) / (PI * PI)) } else { 1.0 };
    sigmoid(difference * shrink).clamp(PROBABILITY_EPSILON, 1.0 - PROBABILITY_EPSILON)
}

/// What is needed to say how the next game would go, whoever plays it.
#[derive(Clone, Debug)]
pub struct Forecast {
    beliefs: HashMap<String, Belief>,
    newcomer: Belief,
    shrink: bool,
}

impl Forecast {
    /// The chance `team` beats `opponents` in the next game.
    pub fn chance(&self, team: [&str; 2], opponents: [&str; 2]) -> f64 {
        let of = |name: &str| self.beliefs.get(name).copied().unwrap_or(self.newcomer);
        chance(team.map(of), opponents.map(of), self.shrink)
    }
}

/// What one game left behind. Players are in the order they first played, as in `Whr::players`;
/// those who had not played yet are not in it.
#[derive(Clone, Debug, PartialEq)]
pub struct Row {
    /// The chance the winners had, from the games before this one alone.
    pub chance: f64,
    /// Everyone's rating after it, in Elo.
    pub elos: Vec<f64>,
    /// How unsure each of those is, as a standard deviation in Elo.
    pub stdevs: Vec<f64>,
}

/// One player's rating points, in natural units.
#[derive(Clone, Debug, Default)]
struct Curve {
    /// The time steps they played on, strictly increasing. The other three go with it.
    steps: Vec<usize>,
    ratings: Vec<f64>,
    variances: Vec<f64>,
    /// The games played at each point.
    games: Vec<Vec<usize>>,
}

#[derive(Clone, Debug)]
struct Game {
    /// The two winners, then the two losers.
    players: [usize; 4],
    /// Which point of each one's curve the game belongs to.
    points: [usize; 4],
}

/// The fit so far. Give it the games in the order played.
#[derive(Clone, Debug)]
pub struct Whr {
    config: Config,
    drift_variance: f64,
    prior_variance: f64,
    players: Vec<String>,
    curves: Vec<Curve>,
    games: Vec<Game>,
}

impl Whr {
    pub fn new(config: Config) -> Whr {
        let drift = config.drift_elo_per_step / ELO_PER_NAT;
        let prior = config.prior_elo_stdev / ELO_PER_NAT;
        Whr {
            config,
            drift_variance: drift * drift,
            prior_variance: prior * prior,
            players: Vec::new(),
            curves: Vec::new(),
            games: Vec::new(),
        }
    }

    /// Everyone who has played, in the order they first did: winners before losers.
    pub fn players(&self) -> &[String] {
        &self.players
    }

    /// Takes in the next game and gives its row.
    pub fn add(&mut self, win: &Team, lose: &Team) -> Row {
        let step = self.next_step();
        let players = [&win[0], &win[1], &lose[0], &lose[1]].map(|name| self.number(name));
        // The chance comes from the fit that has not seen the result.
        let [a, b, c, d] = players.map(|player| self.belief(player, step));
        let chance = chance([a, b], [c, d], self.config.variance_shrink);

        let game = self.games.len();
        let points = players.map(|player| self.add_point(player, step, game));
        self.games.push(Game { players, points });
        // Until nothing moves, not a fixed number of times. A half-finished fit goes on moving at the
        // next game, and its row would show that as if its own result had caused it.
        for _ in 0..self.config.max_sweeps {
            if self.sweep() < TOLERANCE {
                break;
            }
        }
        self.refresh_variances();

        let last = |of: fn(&Curve) -> &Vec<f64>| self.curves.iter().map(move |curve| *of(curve).last().expect("a point"));
        Row {
            chance,
            elos: last(|curve| &curve.ratings).map(|rating| NEWCOMER + rating * ELO_PER_NAT).collect(),
            stdevs: last(|curve| &curve.variances).map(|variance| variance.sqrt() * ELO_PER_NAT).collect(),
        }
    }

    pub fn forecast(&self) -> Forecast {
        let step = self.next_step();
        Forecast {
            beliefs: self.players.iter().enumerate().map(|(i, name)| (name.clone(), self.belief(i, step))).collect(),
            newcomer: Belief { mean: 0.0, variance: self.prior_variance },
            shrink: self.config.variance_shrink,
        }
    }

    /// The time step the next game falls in.
    fn next_step(&self) -> usize {
        self.games.len() / self.config.games_per_step
    }

    /// A player's place in `players`, given one if they are new.
    fn number(&mut self, name: &str) -> usize {
        self.players.iter().position(|player| player == name).unwrap_or_else(|| {
            self.players.push(name.into());
            self.curves.push(Curve::default());
            self.players.len() - 1
        })
    }

    /// A Brownian motion is a martingale, so the mean is the last rating; the variance grows with
    /// the time since they last played.
    fn belief(&self, player: usize, step: usize) -> Belief {
        let curve = &self.curves[player];
        let Some(last) = curve.steps.len().checked_sub(1) else {
            return Belief { mean: 0.0, variance: self.prior_variance };
        };
        let gap = step.saturating_sub(curve.steps[last]);
        Belief { mean: curve.ratings[last], variance: curve.variances[last] + self.drift_variance * gap as f64 }
    }

    /// Adds a point for this step, or takes the one that is there, and says which it is.
    fn add_point(&mut self, player: usize, step: usize, game: usize) -> usize {
        let prior = self.prior_variance;
        let curve = &mut self.curves[player];
        if curve.steps.last() == Some(&step) {
            curve.games.last_mut().expect("a point").push(game);
        } else {
            // It starts where the last one is; Newton takes it from there.
            curve.steps.push(step);
            curve.ratings.push(curve.ratings.last().copied().unwrap_or(0.0));
            curve.variances.push(curve.variances.last().copied().unwrap_or(prior));
            curve.games.push(vec![game]);
        }
        curve.steps.len() - 1
    }

    /// One Newton step for every player. Gives the largest move.
    fn sweep(&mut self) -> f64 {
        let mut largest: f64 = 0.0;
        for player in 0..self.curves.len() {
            let step = self.system(player).solve();
            for (rating, step) in self.curves[player].ratings.iter_mut().zip(step) {
                let step = step.clamp(-MAX_NEWTON_STEP, MAX_NEWTON_STEP);
                *rating += step;
                largest = largest.max(step.abs());
            }
        }
        largest.max(self.recenter())
    }

    /// Slides every rating by the same amount so that the mean first rating is 0.
    ///
    /// That changes no result and no curve's shape; only the prior on first ratings notices, and it
    /// is best exactly there. So this is part of the fit, and not for looks: one player's Newton
    /// step barely moves the level, and without this the fit creeps toward it for thousands of sweeps.
    fn recenter(&mut self) -> f64 {
        let sum = self.curves.iter().fold(0.0, |sum, curve| sum + curve.ratings[0]);
        let shift = -sum / self.curves.len() as f64;
        for rating in self.curves.iter_mut().flat_map(|curve| &mut curve.ratings) {
            *rating += shift;
        }
        shift.abs()
    }

    fn refresh_variances(&mut self) {
        for player in 0..self.curves.len() {
            self.curves[player].variances = self.system(player).inverse_diagonal();
        }
    }

    /// Gradient and negated Hessian of the log-posterior of one player's curve, everyone else held still.
    ///
    /// A game their team wins with probability q adds outcome - q to the gradient and q(1 - q) to
    /// the diagonal. Two points in a row are tied by the precision 1 / (w^2 dt).
    fn system(&self, player: usize) -> System {
        let curve = &self.curves[player];
        let n = curve.steps.len();
        let mut system = System { diagonal: vec![0.0; n], off_diagonal: vec![0.0; n - 1], gradient: vec![0.0; n] };
        for (i, games) in curve.games.iter().enumerate() {
            for &game in games {
                let Game { players, points } = &self.games[game];
                let rating = |k: usize| self.curves[players[k]].ratings[points[k]];
                let difference = rating(0) + rating(1) - rating(2) - rating(3);
                let won = players[..2].contains(&player);
                let q = sigmoid(if won { difference } else { -difference });
                system.gradient[i] += if won { 1.0 } else { 0.0 } - q;
                system.diagonal[i] += q * (1.0 - q);
            }
        }
        for i in 0..n - 1 {
            let gap = (curve.steps[i + 1] - curve.steps[i]) as f64;
            let precision = 1.0 / (self.drift_variance * gap);
            let difference = curve.ratings[i + 1] - curve.ratings[i];
            system.diagonal[i] += precision;
            system.diagonal[i + 1] += precision;
            system.off_diagonal[i] = -precision;
            system.gradient[i] += precision * difference;
            system.gradient[i + 1] -= precision * difference;
        }
        let prior = 1.0 / self.prior_variance;
        system.diagonal[0] += prior;
        system.gradient[0] -= prior * curve.ratings[0];
        system
    }
}

/// A symmetric tridiagonal matrix and the right-hand side that goes with it. Every row is
/// diagonally dominant, so neither routine needs to pivot. Both are O(n), and n is at least 1.
struct System {
    diagonal: Vec<f64>,
    /// `off_diagonal[i]` is at (i, i + 1) and (i + 1, i).
    off_diagonal: Vec<f64>,
    gradient: Vec<f64>,
}

impl System {
    /// The y for which matrix * y = gradient (Thomas algorithm).
    fn solve(&self) -> Vec<f64> {
        let System { diagonal: a, off_diagonal: b, gradient: g } = self;
        let n = a.len();
        let mut c = vec![0.0; n];
        let mut y = vec![0.0; n];
        let mut pivot = a[0];
        y[0] = g[0] / pivot;
        for i in 1..n {
            c[i - 1] = b[i - 1] / pivot;
            pivot = a[i] - b[i - 1] * c[i - 1];
            y[i] = (g[i] - b[i - 1] * y[i - 1]) / pivot;
        }
        for i in (0..n - 1).rev() {
            y[i] -= c[i] * y[i + 1];
        }
        y
    }

    /// The diagonal of the inverse, which is each point's variance: 1 / (f + b - a), with f and b
    /// the pivots of elimination from either end. The textbook ratio of determinants overflows on
    /// a long history.
    fn inverse_diagonal(&self) -> Vec<f64> {
        let System { diagonal: a, off_diagonal: b, .. } = self;
        let n = a.len();
        let (mut forward, mut backward) = (a.clone(), a.clone());
        for i in 1..n {
            forward[i] = a[i] - (b[i - 1] * b[i - 1]) / forward[i - 1];
        }
        for i in (0..n - 1).rev() {
            backward[i] = a[i] - (b[i] * b[i]) / backward[i + 1];
        }
        (0..n).map(|i| 1.0 / (forward[i] + backward[i] - a[i])).collect()
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::log::{Change, Era, Log};
    use std::time::UNIX_EPOCH;
    use std::{env, fs, process};

    pub type Teams = (Team, Team);
    /// Who played (winners first), the chance, everyone's rating and ±.
    pub type Golden = Vec<GoldenRow>;
    pub type GoldenRow = ([u32; 4], f64, Vec<f64>, Vec<f64>);

    /// The live games up to 2026-12-23, with numbers for names.
    /// Written by the TypeScript this was ported from, before that was deleted.
    pub fn golden() -> Golden {
        serde_json::from_str(include_str!("../tests/golden.json")).unwrap()
    }
    /// With `UPDATE_SAVED=1`, writes what a test compares with anew instead, for a change of the formula. From this folder.
    pub fn updated(path: &str, text: impl FnOnce() -> String) -> bool {
        let update = env::var("UPDATE_SAVED").is_ok_and(|v| v == "1");
        if update {
            fs::write(format!("{}/{path}", env!("CARGO_MANIFEST_DIR")), text()).unwrap();
        }
        update
    }
    /// A saved table with other numbers, in the shape of the file.
    fn text(rows: &[Row], golden: &Golden) -> String {
        let line = |(row, was): (&Row, &GoldenRow)| serde_json::to_string(&(was.0, row.chance, &row.elos, &row.stdevs)).unwrap();
        format!("[\n{}\n]", rows.iter().zip(golden).map(line).collect::<Vec<_>>().join(",\n"))
    }
    fn teams([a, b, c, d]: [u32; 4]) -> Teams {
        let name = |n: u32| n.to_string();
        ([name(a), name(b)], [name(c), name(d)])
    }
    pub fn games(golden: &Golden) -> Vec<Teams> {
        golden.iter().map(|row| teams(row.0)).collect()
    }
    /// The same made-up league for the same seed. People join as it goes on.
    pub fn league(seed: u64, games: usize) -> Vec<Teams> {
        let mut state = seed;
        let mut random = move |below: usize| {
            state = state * 48271 % 2147483647;
            state as usize % below
        };
        let game = |i: usize| {
            let mut people: Vec<u32> = (0..5 + i as u32 / 4).collect();
            teams([0; 4].map(|_| people.swap_remove(random(people.len()))))
        };
        (0..games).map(game).collect()
    }
    pub fn log_with(name: &str, games: &[Teams]) -> Log {
        let dir = env::temp_dir().join(format!("spklo-{}-ratings-{name}", process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let mut log = Log::open(&dir.join("games.jsonl")).unwrap();
        let game = |(win, lose): &Teams| Change::Game { era: Era::New, played: None, win: win.clone(), lose: lose.clone(), score: None };
        if !games.is_empty() {
            log.append(0, games.iter().map(game).collect(), UNIX_EPOCH).unwrap();
        }
        log
    }
    pub fn rate(games: &[Teams]) -> (Whr, Vec<Row>) {
        rate_as(PRODUCTION, games)
    }
    fn rate_as(config: Config, games: &[Teams]) -> (Whr, Vec<Row>) {
        let mut whr = Whr::new(config);
        let rows = games.iter().map(|(win, lose)| whr.add(win, lose)).collect();
        (whr, rows)
    }
    /// For what is true of the formula whatever the site has as `PRODUCTION`, which can then be tuned.
    const TRIED: Config = Config { drift_elo_per_step: 6.0, prior_elo_stdev: 200.0, games_per_step: 1, variance_shrink: true, max_sweeps: 100 };

    fn elo(whr: &Whr, player: u32) -> f64 {
        let curve = &whr.curves[whr.players.iter().position(|name| *name == player.to_string()).unwrap()];
        curve.ratings.last().unwrap() * ELO_PER_NAT
    }
    fn times(n: usize, game: [u32; 4]) -> Vec<Teams> {
        vec![teams(game); n]
    }

    /// Not "about the same": the same bits, on every machine.
    #[test]
    fn gives_the_numbers_the_site_always_had() {
        let golden = golden();
        assert_eq!(golden.len(), 414);
        let rows = rate(&games(&golden)).1;
        if updated("tests/golden.json", || text(&rows, &golden) + "\n") {
            return;
        }
        for (i, (now, (_, chance, elos, stdevs))) in rows.iter().zip(&golden).enumerate() {
            assert_eq!((now.chance, &now.elos, &now.stdevs), (*chance, elos, stdevs), "game {i}");
        }
    }

    /// Small leagues with other settings, saved from the same TypeScript: what the live games never come to, and the eval does.
    #[test]
    fn gives_the_same_numbers_with_other_settings() {
        type Settings = (f64, f64, usize, bool, usize);
        let saved: Vec<(Settings, Golden)> = serde_json::from_str(include_str!("../tests/settings.json")).unwrap();
        let mut anew = Vec::new();
        for (settings, golden) in saved {
            let (drift_elo_per_step, prior_elo_stdev, games_per_step, variance_shrink, max_sweeps) = settings;
            let config = Config { drift_elo_per_step, prior_elo_stdev, games_per_step, variance_shrink, max_sweeps };
            let rows = rate_as(config, &games(&golden)).1;
            anew.push((serde_json::to_string(&settings).unwrap(), text(&rows, &golden), rows, golden, config));
        }
        let all = || anew.iter().map(|(settings, rows, ..)| format!("[{settings},{rows}]")).collect::<Vec<_>>().join(",\n");
        if updated("tests/settings.json", || format!("[\n{}\n]\n", all())) {
            return;
        }
        for (_, _, rows, golden, config) in &anew {
            for (i, (now, (_, chance, elos, stdevs))) in rows.iter().zip(golden).enumerate() {
                assert_eq!((now.chance, &now.elos, &now.stdevs), (*chance, elos, stdevs), "{config:?}, game {i}");
            }
        }
    }

    #[test]
    fn a_row_never_changes_for_what_came_later() {
        let mut leagues: Vec<_> = (1..30).map(|seed| league(seed, 40)).collect();
        leagues.push(games(&golden())[..150].to_vec());
        for games in leagues {
            let rows = rate(&games).1;
            for n in (0..games.len()).step_by(7) {
                assert_eq!(rate(&games[..n]).1, rows[..n]);
            }
        }
    }

    #[test]
    fn the_forecast_is_the_chance_the_next_game_is_given() {
        let games = league(5, 60);
        for n in 0..games.len() {
            let mut whr = rate(&games[..n]).0;
            let (win, lose) = &games[n];
            let team = |team: &Team| [team[0].clone(), team[1].clone()];
            let (a, b) = (team(win), team(lose));
            let ask = |a: &Team, b: &Team| whr.forecast().chance([&a[0], &a[1]], [&b[0], &b[1]]);
            let (chance, other) = (ask(&a, &b), ask(&b, &a));
            assert!((chance + other - 1.0).abs() < 1e-12);
            assert_eq!(whr.add(win, lose).chance, chance);
        }
        assert_eq!(rate(&[]).0.forecast().chance(["a", "b"], ["c", "d"]), 0.5);
    }

    #[test]
    fn who_wins_goes_up_and_who_carries_goes_up_most() {
        let (whr, _) = rate_as(TRIED, &times(20, [0, 1, 2, 3]));
        assert!(elo(&whr, 0) > elo(&whr, 2) + 50.0);
        assert!((elo(&whr, 0) - elo(&whr, 1)).abs() < 0.1 && (elo(&whr, 2) - elo(&whr, 3)).abs() < 0.1);
        // 0 wins with everyone, 1 only with 0.
        let (whr, _) = rate_as(TRIED, &[times(10, [0, 1, 2, 3]), times(10, [0, 2, 1, 3])].concat());
        assert!(elo(&whr, 0) > elo(&whr, 1) && elo(&whr, 0) > elo(&whr, 2));
    }

    #[test]
    fn a_win_always_widens_the_margin_between_the_teams() {
        // A winner's own rating can fall, when the fit decides their partner carried them. The margin cannot.
        let mut whr = Whr::new(TRIED);
        for i in 0..60 {
            let [a, b, c, d] = [0, 1, 2, 3].map(|k| (i + k) % 6);
            let four = if i % 2 == 0 { [a, b, c, d] } else { [a, c, b, d] };
            let margin = |whr: &Whr| {
                let elo = |p: u32| if whr.players.contains(&p.to_string()) { elo(whr, p) } else { 0.0 };
                elo(four[0]) + elo(four[1]) - elo(four[2]) - elo(four[3])
            };
            let before = margin(&whr);
            let (win, lose) = teams(four);
            whr.add(&win, &lose);
            assert!(margin(&whr) > before - 1e-6, "game {i}");
        }
    }

    #[test]
    fn it_is_less_sure_of_who_has_played_less() {
        let (_, rows) = rate_as(TRIED, &[times(20, [0, 1, 2, 3]), times(1, [0, 1, 2, 4])].concat());
        let stdevs = &rows.last().unwrap().stdevs;
        assert!(stdevs[4] > stdevs[0] && stdevs[0] > 0.0);
        let games = times(7, [0, 1, 2, 3]);
        let chance = |variance_shrink| rate_as(Config { variance_shrink, ..TRIED }, &games).1[6].chance;
        assert!(0.5 < chance(true) && chance(true) < chance(false));
    }

    #[test]
    fn games_can_share_a_step() {
        let points = |games_per_step| rate_as(Config { games_per_step, ..TRIED }, &times(12, [0, 1, 2, 3])).0.curves[0].steps.clone();
        assert_eq!((points(4), points(1).len()), (vec![0, 1, 2], 12));
    }

    /// The real check that the fit is right: worked out from scratch, without the gradient code, moving any one point
    /// makes the log-posterior worse.
    #[test]
    fn the_fit_is_the_best_there_is() {
        let order = [[0, 1, 2, 3], [0, 2, 1, 3], [1, 3, 0, 2], [0, 3, 1, 2], [2, 3, 0, 1], [0, 1, 2, 3], [1, 2, 0, 3], [0, 2, 1, 3]];
        for (drift_elo_per_step, prior_elo_stdev) in [(6.0, 200.0), (12.0, 100.0), (3.0, 400.0), (40.0, 150.0)] {
            best_at(Config { drift_elo_per_step, prior_elo_stdev, ..TRIED }, &order.map(teams));
        }
    }
    fn best_at(config: Config, games: &[Teams]) {
        let (mut whr, _) = rate_as(config, games);
        // To the end: after a game the fit stops a little short of it.
        while whr.sweep() > 1e-12 {}
        let posterior = |whr: &Whr| {
            let mut total = 0.0;
            for Game { players, points } in &whr.games {
                let r = |k: usize| whr.curves[players[k]].ratings[points[k]];
                total += (1.0 / (1.0 + (-(r(0) + r(1) - r(2) - r(3))).exp())).ln();
            }
            let variance = |elo: f64| (elo / ELO_PER_NAT).powi(2);
            for Curve { steps, ratings, .. } in &whr.curves {
                total -= ratings[0].powi(2) / (2.0 * variance(config.prior_elo_stdev));
                for i in 1..steps.len() {
                    total -= (ratings[i] - ratings[i - 1]).powi(2) / (2.0 * variance(config.drift_elo_per_step) * (steps[i] - steps[i - 1]) as f64);
                }
            }
            total
        };
        let best = posterior(&whr);
        for player in 0..4 {
            for point in 0..whr.curves[player].ratings.len() {
                for nudge in [1e-3, -1e-3] {
                    let fitted = whr.curves[player].ratings[point];
                    whr.curves[player].ratings[point] += nudge;
                    assert!(posterior(&whr) < best, "{config:?}: player {player} point {point}");
                    whr.curves[player].ratings[point] = fitted;
                }
            }
        }
    }

    #[test]
    fn the_matrix_is_solved_and_inverted() {
        // [[4, 1, 0], [1, 3, 1], [0, 1, 2]]
        let system = |gradient: [f64; 3]| System { diagonal: vec![4.0, 3.0, 2.0], off_diagonal: vec![1.0, 1.0], gradient: gradient.into() };
        let y = system([1.0, 2.0, 3.0]).solve();
        let back = [4.0 * y[0] + y[1], y[0] + 3.0 * y[1] + y[2], y[1] + 2.0 * y[2]];
        assert!(back.iter().zip([1.0, 2.0, 3.0]).all(|(a, b)| (a - b).abs() < 1e-12));
        let inverse = system([0.0; 3]).inverse_diagonal();
        for i in 0..3 {
            let mut unit = [0.0; 3];
            unit[i] = 1.0;
            assert!((inverse[i] - system(unit).solve()[i]).abs() < 1e-12);
        }
        let long = System { diagonal: vec![200.0; 400], off_diagonal: vec![-99.0; 399], gradient: vec![0.0; 400] };
        assert!(long.inverse_diagonal().iter().all(|v| v.is_finite() && *v > 0.0));
    }
}
