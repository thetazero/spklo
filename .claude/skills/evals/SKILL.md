---
name: evals
description: Run and iterate the offline rating-model eval (every match scored prequentially, no train/test split; paired 95% CIs decide whether a candidate really wins). Use when the user wants to tune the rating algorithm, compare WHR or Elo settings, check model calibration/log-loss, or run `npm run eval`. Covers reading the report, adding candidate configs, and promoting a winner.
---

# Rating model evals

`npm run eval` scores the rating formula on every game and compares the candidates in `MODELS`
(`server/src/bin/eval/main.rs`) with what the site uses. **Read `server/src/bin/eval/README.md` first**: how to run it, how to
read the report, why there is no train/test split, and how to ship a winner.

- The formula and `PRODUCTION`, its settings on the site: `server/src/whr.rs`. The Elo model it replaced is kept as a
  candidate to compare with, in `server/src/bin/eval/elo.rs`.
- A raw loss that looks better without a `*` is noise: say so, and do not report it as a win.
- Ship only a candidate that is better in **both** columns. Do not bring back a train/test split: every prediction is made
  before the model has seen the game.
