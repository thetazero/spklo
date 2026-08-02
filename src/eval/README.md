# Offline model eval

Score the rating model over the entire match history, entirely in Node, no
dev/preview server. Everything the Stats page shows is computed here from the
same code (`metrics.ts`), plus extra metrics.

## Run it

```bash
npm run eval            # both datasets (cached), full report + leaderboard
npm run eval:refresh    # re-pull the live Google Sheet, then eval
npm run eval:watch      # re-run on save while iterating

EVAL_DATASET=old npm run eval      # local matches.json only (fully offline/reproducible)
EVAL_MIN_GAMES=10 npm run eval     # move the "experienced players" threshold (default 5)
```

## Why there is no train/test split

The eval is **prequential**: the model predicts each match before that match's
result reaches it (`MatchAnalysis.expectedWinProbability` is recorded pre-update,
and WHR's refit at match *i* has only seen matches `< i`). So *every* match is
already an out-of-sample prediction — no future information flows backwards into
an earlier one. Holding out the last 20% never bought independence the sequential
scan hadn't already given us; it only cut the sample size to ~30 matches, where
differences under ~0.01 log loss were pure noise.

What a split genuinely couldn't fix is **selection bias**: if you pick the winner
of a leaderboard scored on this dataset, you have tuned on this dataset either
way. The guard for that is the paired CI in the comparison table, not a split.

## Two views, both always reported

Same predictions, different subsets:

- **ALL MATCHES** — every match. The honest whole-dataset number, but dominated
  by cold starts (a debutant's first games are mostly rating noise).
- **EXPERIENCED ONLY** — matches where all four players already had ≥5 prior
  games (`EVAL_MIN_GAMES`). Cleaner signal, but blind to how a config treats
  newcomers.

They disagree, sharply, on knobs like WHR's `priorEloStdev` — so a candidate has
to win both before it ships. Both come from one engine pass, so this costs nothing.

## How to iterate the model

1. Open `configs.ts` and add a candidate: `whr('my-idea', { driftEloPerStep: 8 })`.
2. `npm run eval` — read the **CONFIG COMPARISON** leaderboard.
3. Each row shows, against the reference config (`baseline` = shipped), the
   **paired per-match log-loss delta with a 95% CI**. Negative = better; a `*`
   means the CI excludes zero, i.e. the edge is bigger than the noise. Pairing
   match-by-match cancels the shared difficulty of each match, so it resolves far
   smaller true differences than comparing two averages would.
4. Promote a candidate that wins *both* columns with a `*` into
   `DEFAULT_WHR_CONFIG` in `src/engine/main.ts`.

## What's measured

For each view:

- **avg log loss** (a.k.a. BCE / cross-entropy) — the headline number to minimize.
- **skill score** — `1 − avgLogLoss / ln(2)`; 0% = coin flip, 100% = perfect.
- **implied win probability**, **accuracy**, **Brier score**, **calibration error (ECE)**.
- **calibration table** — predicted vs. observed win rate per probability bucket.
- **per-player calibration** — expected vs. actual wins per player.
- **by quarter** — log loss over each chronological quarter of the scored
  matches. A diagnostic: it shows whether the model keeps improving as history
  accumulates or degrades as the player pool turns over.

## Data

`data.ts` mirrors the app's `DatasetType.BOTH` (local `matches.json` + the live sheet)
but caches the combined set to `src/data/.eval-cache.json` (gitignored) so repeated
tuning runs see identical data. `npm run eval:refresh` re-pulls the sheet.
