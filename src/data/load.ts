import { History } from "../engine/history.ts";
import type { PlayerName, Row, Table } from "../engine/types.ts";
import type { Variant } from "./variants.ts";

type Team = [PlayerName, PlayerName];

/** A game as the server (`server/`) gives it. */
export interface Game {
  id: number;
  /** `old`: the letters-only file of 2021. `new`: everything since. */
  era: "old" | "new";
  /** The day it was played, like 2026-12-23; null for the games from before days were kept. */
  played: string | null;
  win: Team;
  lose: Team;
}

/** What `GET /api/history` gives; see server/README.md. The lists of numbers go with `games`. */
export interface HistoryAnswer {
  /** A newer version of the games that the server could not rate, if there is one. */
  failed: number | null;
  table: {
    version: number;
    newcomer: number;
    variants: Variant[];
    games: Game[];
    /** In the order they first played, which is the order of each row of ratings. */
    players: PlayerName[];
    chances: number[];
    elos: number[][];
    stdevs: number[][];
  };
}

export interface Data {
  history: History;
  variants: Variant[];
  /** Whether the ratings are behind the games. */
  behind: boolean;
}

export function readHistory({ failed, table }: HistoryAnswer): Data {
  const { newcomer, variants, games, players, chances, elos, stdevs } = table;
  const named = (numbers: number[]) => Object.fromEntries(numbers.map((number, i) => [players[i], number]));
  const start: Table = { elo: {}, stdev: {}, newcomer };
  let before = start;
  const rows = games.map(({ win, lose, played }, i): Row => {
    const after = { elo: named(elos[i]), stdev: named(stdevs[i]), newcomer };
    const row = { winTeam: new Set(win), loseTeam: new Set(lose), played, expectedWinProbability: chances[i], before, after };
    before = after;
    return row;
  });
  return { history: new History(rows, start, table.version), variants, behind: failed !== null };
}

/** Every match in the order played with the ratings after it, and which names are someone playing another way. */
export async function fetchHistory(origin: string = ""): Promise<Data> {
  const response = await fetch(`${origin}/api/history`);
  if (!response.ok) throw new Error(`Could not load the matches: ${response.status}`);
  return readHistory(await response.json());
}
