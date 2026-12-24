import { History, eloIn } from "./history.ts";
import type { PlayerName, Row, Table } from "./types.ts";

/** For tests: a match, and what its winners gained and its losers lost. */
export interface Played {
    played: string | null;
    win: PlayerName[];
    lose: PlayerName[];
    chance?: number;
    points?: number;
}

const start: Table = { elo: {}, stdev: {}, newcomer: 500 };

/** For tests: rows with made-up ratings. `others`: what a match does to those who sit it out. */
export function rowsOf(matches: Played[], others = 0): Row[] {
    let before = start;
    return matches.map(({ played, win, lose, chance = 0.6, points = 10 }) => {
        const elo = Object.fromEntries(Object.entries(before.elo).map(([name, was]) => [name, was + others]));
        for (const name of win) elo[name] = eloIn(before, name) + points;
        for (const name of lose) elo[name] = eloIn(before, name) - points;
        const after: Table = { ...before, elo };
        const row = { winTeam: new Set(win), loseTeam: new Set(lose), played, expectedWinProbability: chance, before, after };
        before = after;
        return row;
    });
}

export const historyOf = (rows: readonly Row[]) => new History(rows, start, 1);
