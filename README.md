# spklo

Spikeball ratings for me and my friends, at [spike.losha.dev](https://spike.losha.dev).

- `server/`: the Rust server: the log of games, and the ratings (Whole-History Rating) it works out from them. See [server/README.md](server/README.md) and [docs/ratings.md](docs/ratings.md).
- `src/`: the web app, which draws them. `npm run dev` shows the live games.
- `server/src/bin/eval/`: how good the predictions are. `npm run eval`, which needs Rust.

To see a change of the server in the app, run both: the server as in [server/README.md](server/README.md#run-it-here), and `SPIKE_URL=http://localhost:8080 npm run dev`.

## Ratings

There is one table: a row per game, with everyone's rating right after it. A row is worked out from the games so far, and never changes for what is played later. The rating now is the last row, a graph is one person's column, a change is a row minus the one above, and a chance to win comes from the row above. The server makes this table and every page reads it (`src/engine/history.ts`), so none of them can show another number for the same moment.

A rating also moves a little in games someone sits out: other results say something about the people they played with, and a new player shifts the scale.
