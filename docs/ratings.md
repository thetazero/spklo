# Ratings on the server

The log of games is the truth. The ratings are worked out from it, once, on the server. Browsers only draw them.

## The table

One row per game, in the order played: the winners' chance before it, and everyone's rating and ± after it. A row is
worked out from the games up to it, so later games never change it. The table is never saved: it is made again at start.

## The shape

- **The formula** is `server/src/whr.rs`: games in, one row out per game. It knows nothing of the log, the web or threads.
  It is the only place that knows how a rating or a chance is worked out. It goes round the players in the order they first
  played, and that order is part of the formula.
- **One thread owns the ratings** (`server/src/ratings.rs`), so there is no lock on the formula's state. A write only wakes it.
  It then reads the games from the log itself, so what it reads is always the newest, and ten fixes in a row cost one or two
  rebuilds.
- **It does not ask what kind of change it was.** If the games only go on from those it has rated, it adds the new rows.
  If not, it starts again from the first game. Adding, fixing, removing, a late or undated game and a variant all go this way.
- **It publishes one finished answer**: games, variants, ratings and version from one reading of the log, already as the bytes
  to send, with their hash. An answer is never edited, only replaced. Requests take the latest one, so they never wait for a
  rebuild and never see half of one. Only right after a start do they wait, for the first.
- **The log comes first.** A game is written and confirmed whatever the ratings do. If the formula crashes, or gives something that
  is not a number, its state is dropped, the reason goes to the server's output, and the last good table stays up
  with `failed`, the version it could not rate. With no good table yet, the answer is 503. The next write tries again from the first
  game. A crash anywhere else ends the process, as it always did.
- **Memory is the limit.** The table grows with games times players. About 2000 games and 250 players fit in the 32 MB
  the container has, five times the games there are now; the CI checks that. Past that the container is stopped for
  memory, the log's part of the server with it, and needs a higher limit in the box repo.

## What browsers get

- `GET /api/history`: the table. The ETag is a hash of what is sent, not the version, because a new formula changes the
  numbers and not the games.
- `GET /api/balanced?players=A&players=B…`: the ten fairest matchups of 4 to 20 names, with everything the page shows about
  them, so that one answer comes from one table.
- Graphs, day recaps and Wrapped stay in the browser and only read the table (`src/engine/history.ts`). If `failed` is set, every
  page but an open Wrapped story says that the latest changes are missing. After a 503 there is only an error. Balanced has
  the history loaded again when its answer is from a newer version.

Ratings and ± go out with six decimals, chances with eight: pages show one at most, and it nearly halves the size. The
server does not compress; Caddy in front of it does.

## Not here

A database, live updates while a page is open, Wrapped on the server, or keeping old numbers when the formula changes.
