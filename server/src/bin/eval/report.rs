//! The metrics as text.

use std::f64::consts::LN_2;
use std::fmt::Write;

use crate::Scored;
use crate::metrics::{Delta, View, bucket_count};

fn percent(x: f64, decimals: usize) -> String {
    format!("{:.decimals$}%", x * 100.0)
}

/// How far the expected is from the real, or a dash where the real is 0.
fn difference(expected: f64, real: f64) -> String {
    let percent = (expected - real) / real * 100.0;
    match percent {
        _ if real == 0.0 && expected != 0.0 => "—".into(),
        _ if percent > 0.0 => format!("+{percent:.1}%"),
        _ if real == 0.0 => "0.0%".into(),
        _ => format!("{percent:.1}%"),
    }
}

fn view(out: &mut String, title: &str, view: &View) {
    let n = view.chances.len();
    let _ = writeln!(out, "{title}:\n  matches ............. {n}");
    if n == 0 {
        return;
    }
    let s = view.summary();
    let _ = writeln!(out, "  avg log loss ........ {:.4}   (baseline {LN_2:.4})", s.loss);
    let _ = writeln!(out, "  total log loss ...... {:.2}", s.total_loss);
    let _ = writeln!(out, "  skill score ......... {}   (0% = coin flip, 100% = perfect)", percent(s.skill, 1));
    let _ = writeln!(out, "  implied win prob .... {}", percent(s.implied, 2));
    let _ = writeln!(out, "  accuracy ............ {}", percent(s.accuracy, 1));
    let _ = writeln!(out, "  brier ............... {:.4}", s.brier);
    let _ = writeln!(out, "  calibration err ..... {}   ({} buckets)", percent(s.calibration_error, 2), bucket_count(n));
    let _ = writeln!(out, "\n  — calibration —\n  range      predicted  observed   diff     n");
    for b in view.buckets() {
        let range = format!("{}-{}%", (b.from * 100.0).round(), (b.to * 100.0).round());
        let (predicted, observed) = (percent(b.predicted, 1), percent(b.observed, 1));
        let _ = writeln!(out, "  {range:<9}  {predicted:>8}  {observed:>8}  {:>7}  {:>4}", difference(b.predicted, b.observed), b.count);
    }
    let _ = writeln!(out, "\n  — per-player calibration —\n  player        exp wins  act wins   diff     n");
    for p in view.players() {
        let _ = writeln!(out, "  {:<12}  {:>8.1}  {:>8}  {:>7}  {:>4}", p.name, p.expected, p.wins, difference(p.expected, p.wins as f64), p.games);
    }
    let quarters: Vec<String> = view.quarters().iter().map(|loss| format!("{loss:.4}")).collect();
    let _ = writeln!(out, "  by quarter (oldest→newest): {}", quarters.join("  "));
}

/// Everything about one model.
pub fn full(scored: &Scored) -> String {
    let line = "=".repeat(64);
    let mut out = format!(
        "{line}\n  {}\n  {} matches, all scored prequentially (no train/test split)\n{line}\n\n",
        scored.name,
        scored.all.chances.len(),
    );
    view(&mut out, "ALL MATCHES", &scored.all);
    out.push('\n');
    view(&mut out, &format!("EXPERIENCED ONLY (every player had ≥ {} prior games)", scored.experienced.min_games), &scored.experienced);
    out
}

/// `−0.0132 ±0.0041*`
fn cell(candidate: &View, reference: &View) -> String {
    if std::ptr::eq(candidate, reference) {
        return "     — (ref)".into();
    }
    let delta = Delta::between(&candidate.losses(), &reference.losses());
    let (sign, mark) = (if delta.mean >= 0.0 { '+' } else { '−' }, if delta.significant() { '*' } else { ' ' });
    format!("{sign}{:.4} ±{:.4}{mark}", delta.mean.abs(), delta.half)
}

/// A line for each model, the best first, against the first of them.
pub fn comparison(models: &[Scored]) -> String {
    let (line, thin) = ("=".repeat(104), format!("  {}", "-".repeat(100)));
    let reference = &models[0];
    let mut out = format!(
        "{line}\n  CONFIG COMPARISON (sorted by log loss on matches between players with ≥{} prior games)\n{line}\n",
        reference.experienced.min_games,
    );
    let _ = writeln!(out, "  rank  config                    exp loss  Δ vs ref (95% CI)   all loss  Δ vs ref (95% CI)   exp acc\n{thin}");
    let mut sorted: Vec<&Scored> = models.iter().collect();
    sorted.sort_by(|a, b| a.experienced.summary().loss.total_cmp(&b.experienced.summary().loss));
    for (i, model) in sorted.iter().enumerate() {
        let (experienced, all) = (model.experienced.summary(), model.all.summary());
        let _ = writeln!(
            out,
            "  {:>4}  {:<24}  {:>8.4}  {:>17}  {:>8.4}  {:>17}  {:>6.1}%",
            i + 1,
            model.name,
            experienced.loss,
            cell(&model.experienced, &reference.experienced),
            all.loss,
            cell(&model.all, &reference.all),
            experienced.accuracy * 100.0,
        );
    }
    let _ = write!(
        out,
        "{thin}
  Δ is the paired per-match log-loss difference vs. the reference config (negative = better).
  \"*\" = the 95% CI excludes zero, i.e. the difference is larger than the noise.
  A config must win BOTH columns to be a real improvement: \"exp\" is blind to newcomers,
  \"all\" is dominated by them.
{line}"
    );
    out
}
