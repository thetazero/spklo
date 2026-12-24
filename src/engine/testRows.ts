import { emptyTable, eloIn } from "./history.ts";
import type { PlayerName, Row, Table } from "./types.ts";

/** For tests: a match, and what its winners gained and its losers lost. */
export interface Played {
    played: string | null;
    win: PlayerName[];
    lose: PlayerName[];
    chance?: number;
    points?: number;
}

/** For tests: rows with made-up ratings. */
export function rowsOf(matches: Played[]): Row[] {
    let before = emptyTable;
    return matches.map(({ played, win, lose, chance = 0.6, points = 10 }) => {
        const elo = { ...before.elo };
        for (const name of win) elo[name] = eloIn(before, name) + points;
        for (const name of lose) elo[name] = eloIn(before, name) - points;
        const after: Table = { elo, stdev: {} };
        const row = { winTeam: new Set(win), loseTeam: new Set(lose), played, expectedWinProbability: chance, before, after };
        before = after;
        return row;
    });
}
