# The server

`spike.losha.dev`: one Rust program with the web app built into it, and the log of games behind it.

## The log

`/data/games.jsonl`, one JSON event a line, only ever added to. Replaying it gives the games.

```json
{"id":404,"at":"2026-12-23T22:05:00Z","type":"game","era":"new","played":"2026-12-23","win":["Losha","Neel"],"lose":["Simon","Axel"]}
{"id":405,"at":"2026-12-23T22:09:00Z","type":"fix","game":404,"lose":["Simon","August"]}
{"id":406,"at":"2026-12-24T18:00:00Z","type":"remove","game":398,"why":"entered twice"}
{"id":407,"at":"2026-12-24T18:05:00Z","type":"variant","name":"CrippleNeel","of":"Neel","as":"injured"}
```

- `at` is when it was recorded (UTC); `played` is the day of the game, `null` where nobody kept it.
- A `fix` changes only the fields it names; `"played":null` takes the date away.
- A `variant` says a name is someone playing another way. They stay rated apart, but no game can have both in it, or two
  variants of one person. A later one for the same name replaces it; `"of":null` (without `as`) undoes it.
- `era` is `old` for the letters-only file of 2021 and `new` for everything since.
- Games are in the order played: undated ones first, then by day, then as recorded.
- `"more":true` says the next line came in the same request. A request counts only when all its lines are there.
- A request cut short by a crash was never confirmed to anyone: its lines go to `games.jsonl.torn`. Any other bad line
  stops the server from starting.

## The API

| | |
|---|---|
| `GET /api/games` | `{"events": 406, "games": [{id, era, played, win, lose}], "variants": [{name, of, as}]}` |
| `GET /api/log` | the log as it is on disk |
| `POST /api/events` | `{"after": 406, "events": [...]}` without `id` and `at`: records all or none. Needs `Authorization: Bearer <token>` |

`after` is the `events` you last read. If the log has moved on, the answer is 409, so sending twice can't record twice.

Reading is public. The token's SHA-256 is `SPKLO_TOKEN_SHA256`, so the box repo holds no secret; without it nobody can write.
Also: `SPKLO_DATA` (`/data`), `PORT` (`8080`), `SPKLO_BIND` (`0.0.0.0`).

## Run it here

```sh
npm run build && cd server && SPKLO_DATA=/tmp SPKLO_BIND=127.0.0.1 cargo run
```

## Deploy

Merging to `main` publishes `ghcr.io/thetazero/spklo`. The version that is live is pinned in `projects/spike.yml` in `thetazero/box`.

An image older than an event type refuses to start on a log that has one, as with `variant`. Once one is recorded, fix
forward instead of going back.

## Backups

`.github/workflows/backup.yml` commits the log to the `backup` branch every day, and fails if the log lost or changed
anything it had. To restore: put the branch's `games.jsonl` in `/srv/data/spike/` on the box, owned by 1000, and restart the container.
