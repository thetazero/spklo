# spklo

Spikeball ratings for me and my friends, at [spike.losha.dev](https://spike.losha.dev).

- `src/`: the web app. The ratings (Whole-History Rating) are worked out in the browser. `npm run dev` shows the live games.
- `server/`: the Rust server and the log of games. See [server/README.md](server/README.md).
- `src/eval/`: how good the predictions are. `npm run eval`.

## Ratings

There is one table: a row per game, with everyone's rating right after it. A row is worked out from the games so far, and never changes for what is played later. The rating now is the last row, a graph is one person's column, a change is a row minus the one above, and a chance to win comes from the row above. Every page reads this table (`src/engine/history.ts`), so none of them can show another number for the same moment.

A rating also moves a little in games someone sits out: other results say something about the people they played with, and a new player shifts the scale.
