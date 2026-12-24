# How good the predictions are

Scores the rating formula (`server/src/whr.rs`) on every game, to compare changes to it. It needs Rust and `curl`, and is not
in the image that is deployed.

```bash
npm run eval                      # every game (cached), full report and comparison
npm run eval:refresh              # get the live games again first
EVAL_DATASET=old npm run eval     # only the games tagged `old` (2021)
EVAL_MIN_GAMES=10 npm run eval    # who counts as experienced (default 5)
```

## Why there is no train/test split

The eval is **prequential**: the model predicts each match before that match's
result reaches it (`Row::chance` is taken before the update,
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

## How to change the formula

1. Add a candidate to `MODELS` in `main.rs`: `("my idea", Model::Whr(whr::Config { drift_elo_per_step: 8.0, ..PRODUCTION }))`.
2. `npm run eval`, and read the **CONFIG COMPARISON**.
3. Each row shows, against the first (`baseline`, what the site uses), the **paired per-match log-loss difference with a 95%
   CI**. Negative is better; a `*` means that the CI excludes zero. Going match by match cancels how hard each match is, so
   it sees much smaller differences than two averages would.
4. Make one that wins *both* columns with a `*` the `PRODUCTION` of `whr.rs`.
5. The numbers on the site change, so the files that hold them have to. `npm run formula` writes them all anew: the saved tables
   in `server/tests/`, the matches and metrics the site's tests read, and the Wrapped stories. Read in the diff what changed,
   `src/wrapped/stories.txt` above all.
6. `npx vitest run`. Some tests in `src/wrapped/` name real people's cards with their numbers, such as an 18% win. Those that no
   longer hold are changed by hand, because each is there to show a rule: look for someone else it is true of.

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

The live games, kept in `server/.games-cache.json` (gitignored) so that every run sees the same ones. The Stats page works out its
own log loss and calibration from the table (`src/data/metrics.ts`); a test holds the two together.
