---
name: evals
description: Run and iterate the offline rating-model eval (train on first 80% of matches, evaluate on held-out last 20%). Use when the user wants to tune the rating algorithm, compare WHR or Elo EngineConfig hyperparameters, check model calibration/log-loss, or run `npm run eval`. Covers reading the report, adding candidate configs, and promoting a winner.
---

# Rating model evals

The rating model is tuned offline via `src/eval/` — no dev/preview server. It trains on
the first 80% of matches (chronological) and scores the held-out last 20%. All metrics
come from `src/eval/metrics.ts`, the same code the Stats page uses.

Production runs **WHR** (Whole-History Rating — `src/engine/whr.ts`); the older
incremental **Elo** model (`src/engine/elo.ts`) is still there and is kept in the
candidate list as the comparison baseline. `EngineConfig` is a union of the two,
discriminated by `model: 'whr' | 'elo'`.

## Running

From the project root:

```bash
npm run eval            # 80/20 split, full train/test report + config leaderboard
npm run eval:refresh    # re-pull the live Google Sheet first, then eval
npm run eval:watch      # re-run automatically on save while iterating
```

Env overrides:

- `EVAL_DATASET=old|both` — `both` (default) = local matches.json + live sheet; `old` = local only (fully offline, reproducible).
- `EVAL_SPLIT=0.8` — move the train/test boundary.

If the user just wants to see current numbers, run `npm run eval` and summarize the
**TEST (held-out)** block and the leaderboard for them.

## Iterating the model (the tuning loop)

1. Edit `src/eval/configs.ts` — add a candidate to the `candidates` array:
   ```ts
   whr('drift=6', { driftEloPerStep: 6 }),   // or elo('normalK=12', { normalK: 12 })
   ```
   `baseline` is always the shipped production config, so every candidate is scored against it.
   WHR's knobs: `driftEloPerStep` (how fast strength is allowed to change),
   `priorEloStdev` (debut prior), `matchesPerStep` (time granularity),
   `varianceShrink` (pull predictions toward 50% by rating uncertainty),
   `incrementalSweeps` / `finalSweeps` (Newton iterations).
2. Run `npm run eval`.
3. Read the **CONFIG COMPARISON** table (sorted by held-out **test log loss**, lower = better).
   Watch the train-vs-test gap — a candidate that only improves train loss is overfitting.
   **Then re-run with `EVAL_MIN_GAMES=0` before believing any winner.** The default
   filter scores only matches between experienced players, so it is blind to how a
   config treats newcomers — and newcomers are a large share of recent matches. WHR's
   debut prior (`priorEloStdev`) trades directly between the two: the filtered
   objective wanted 1000, the unfiltered one wanted 200, and the shipped value is
   the one that beats the old Elo model on *both*.
4. Prefer `npx vitest run src/eval/multisplit.test.ts` before shipping — a single 80/20
   split scores only ~30 matches, so differences under ~0.01 log loss there are noise.
5. To ship a winner, copy its values into `DEFAULT_WHR_CONFIG` in `src/engine/main.ts`
   (`DEFAULT_ENGINE_CONFIG` points at it).

## What's reported

Separately for **train** (first 80%), **test** (held-out last 20%), and overall:

- **avg log loss** (BCE / cross-entropy) — headline metric to minimize.
- **skill score** — `1 − avgLogLoss / ln(2)`; 0% = coin flip, 100% = perfect.
- **implied win probability**, **accuracy**, **Brier score**, **calibration error (ECE)**.
- **calibration table** — predicted vs. observed win rate per probability bucket.
- **per-player calibration** — expected vs. actual wins per player.

## Key files

- `src/eval/configs.ts` — candidate configs to compare (edit this to iterate).
- `src/eval/metrics.ts` — all metric math; shared with the Stats-page UI components.
- `src/eval/harness.ts` — runs the prequential 80/20 split.
- `src/eval/data.ts` — loads + caches match data (`.eval-cache.json`, gitignored).
- `src/eval/eval.test.ts` — the vitest entry that prints the report.
- `src/engine/main.ts` — `DEFAULT_WHR_CONFIG` / `DEFAULT_ELO_CONFIG`, where a tuned winner gets promoted.
- `src/engine/whr.ts` — the production model; `src/engine/elo.ts` — the baseline it replaced.

## Notes

- Runs on the already-installed **vitest** (no extra deps). It's a test file, so it also
  guards the metric math with a few assertions.
- The eval is **prequential**: each held-out prediction was made before that match updated
  the ratings, so the last-20% numbers are genuinely out-of-sample even though the online
  model keeps learning. This mirrors how the live app scores itself.
- WHR re-fits the *whole* history after every match, so its prequential predictions come
  from a fit that has seen only the earlier matches. The harness deliberately skips
  `engine.finalize()` — that step exists for the ratings the UI displays, and letting it
  run would not change (or leak into) any metric here.
