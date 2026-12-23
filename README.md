# spklo

Spikeball ratings for me and my friends, at [spike.losha.dev](https://spike.losha.dev).

- `src/`: the web app. The ratings (Whole-History Rating) are worked out in the browser. `npm run dev` shows the live games.
- `server/`: the Rust server and the log of games. See [server/README.md](server/README.md).
- `src/eval/`: how good the predictions are. `npm run eval`.
