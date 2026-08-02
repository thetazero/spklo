---
name: evals
description: Run and iterate the offline rating-model eval (every match scored prequentially, no train/test split; paired 95% CIs decide whether a candidate really wins). Use when the user wants to tune the rating algorithm, compare WHR or Elo EngineConfig hyperparameters, check model calibration/log-loss, or run `npm run eval`. Covers reading the report, adding candidate configs, and promoting a winner.
---

# Rating model evals

The rating model is tuned offline via `src/eval/` — no dev/preview server. It scores
**every** match in the history, in chronological order. All metrics come from
`src/eval/metrics.ts`, the same code the Stats page uses.

Production runs **WHR** (Whole-History Rating — `src/engine/whr.ts`); the older
incremental **Elo** model (`src/engine/elo.ts`) is still there and is kept in the
candidate list as the comparison baseline. `EngineConfig` is a union of the two,
discriminated by `model: 'whr' | 'elo'`.

## Running

From the project root:

```bash
npm run eval            # full-history report + config leaderboard
npm run eval:refresh    # re-pull the live Google Sheet first, then eval
npm run eval:watch      # re-run automatically on save while iterating
```

Env overrides:

- `EVAL_DATASET=old|both` — `both` (default) = local matches.json + live sheet; `old` = local only (fully offline, reproducible).
- `EVAL_MIN_GAMES=5` — the threshold for the "experienced players" view (below).

## Why there is no train/test split

The eval is **prequential**: the model predicts each match before that match's result
reaches it (`MatchAnalysis.expectedWinProbability` is recorded pre-update, and WHR's
refit at match *i* has only seen matches `< i`). No future information flows backwards,
so *every* match is already an out-of-sample prediction. The old 80/20 split bought no
extra independence — it just shrank the scored set to ~30 matches, where nothing under
~0.01 log loss was distinguishable from noise. Do not reintroduce it.

Selection bias is the real risk (pick the leaderboard winner and you tuned on this
dataset), and a split never fixed that either. The guard is the paired CI below.

## Two views, always both

One engine pass, two subsets of the same predictions:

- **ALL MATCHES** — honest whole-dataset number, but a large share is cold-start noise.
- **EXPERIENCED ONLY** — matches where all four players had ≥`EVAL_MIN_GAMES` (default 5)
  prior games. Cleaner signal, blind to how a config treats newcomers.

They disagree sharply on WHR's debut prior (`priorEloStdev`): the filtered view wants it
huge, the unfiltered view punishes that hard. The shipped value beats old Elo on both.

## Iterating the model (the tuning loop)

1. Edit `src/eval/configs.ts` — add a candidate to the `candidates` array:
   ```ts
   whr('drift=6', { driftEloPerStep: 6 }),   // or elo('normalK=12', { normalK: 12 })
   ```
   `baseline` is the shipped production config and is the reference every Δ is measured
   against. WHR's knobs: `driftEloPerStep` (how fast strength is allowed to change),
   `priorEloStdev` (debut prior), `matchesPerStep` (time granularity),
   `varianceShrink` (pull predictions toward 50% by rating uncertainty),
   `incrementalSweeps` / `finalSweeps` (Newton iterations).
2. Run `npm run eval`.
3. Read the **CONFIG COMPARISON** table. Each row shows, per view, the **paired
   per-match log-loss delta vs. the reference with a 95% CI** — negative = better, `*`
   = the CI excludes zero. Pairing match-by-match cancels the shared difficulty of each
   match, so it resolves much smaller true differences than comparing averages. A raw
   loss that looks better without a `*` is noise; say so rather than reporting it as a win.
4. Ship only a candidate that improves **both** columns, ideally with a `*`. Copy its
   values into `DEFAULT_WHR_CONFIG` in `src/engine/main.ts` (`DEFAULT_ENGINE_CONFIG`
   points at it).

## What's reported

Per view:

- **avg log loss** (BCE / cross-entropy) — headline metric to minimize.
- **skill score** — `1 − avgLogLoss / ln(2)`; 0% = coin flip, 100% = perfect.
- **implied win probability**, **accuracy**, **Brier score**, **calibration error (ECE)**.
- **calibration table** — predicted vs. observed win rate per probability bucket.
- **per-player calibration** — expected vs. actual wins per player.
- **by quarter** — log loss over each chronological quarter of the scored matches;
  a drift diagnostic, not an objective.

## Key files

- `src/eval/configs.ts` — candidate configs to compare (edit this to iterate).
- `src/eval/metrics.ts` — all metric math; shared with the Stats-page UI components.
- `src/eval/harness.ts` — the prequential run, the two views, `pairedDelta`.
- `src/eval/data.ts` — loads + caches match data (`.eval-cache.json`, gitignored).
- `src/eval/eval.test.ts` — the vitest entry that prints the report.
- `src/engine/main.ts` — `DEFAULT_WHR_CONFIG` / `DEFAULT_ELO_CONFIG`, where a tuned winner gets promoted.
- `src/engine/whr.ts` — the production model; `src/engine/elo.ts` — the baseline it replaced.

## Notes

- Runs on the already-installed **vitest** (no extra deps). It's a test file, so it also
  guards the metric and paired-comparison math with assertions.
- `vite.config.ts` excludes `.claude/**` from vitest, so stale worktree checkouts don't
  print a second eval report.
- WHR re-fits the *whole* history after every match, so its prediction for match *i*
  comes from a fit that has seen only matches before it. The harness deliberately skips
  `engine.finalize()` — that step exists for the ratings the UI displays, and letting it
  run would not change (or leak into) any metric here.
