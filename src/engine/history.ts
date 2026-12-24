import type { Match, PlayerName, RatingEngine, Row, Table } from "./types.ts";
import { MatchBook } from "./bookkeeping.ts";

/** What someone is rated before their first match. */
export const NEWCOMER = 500;

export const emptyTable: Table = { elo: {}, stdev: {} };

export const eloIn = (table: Table, player: PlayerName): number => table.elo[player] ?? NEWCOMER;

/** What a match did to someone's rating: its row minus the row above. */
export const changeIn = (row: Row, player: PlayerName): number => eloIn(row.after, player) - eloIn(row.before, player);

export const playedIn = (row: Row, player: PlayerName): boolean => row.winTeam.has(player) || row.loseTeam.has(player);

/** Every row, written once, right after its match. */
export function writeRows(matches: Match[], engine: RatingEngine): Row[] {
    let before = emptyTable;
    return matches.map((match) => {
        const expectedWinProbability = engine.addMatch(match);
        const after = engine.getTable();
        const row = { winTeam: match.winner, loseTeam: match.loser, played: match.played ?? null, expectedWinProbability, before, after };
        before = after;
        return row;
    });
}

/**
 * Every match in order with the ratings after it. This is all the pages know about ratings: the current ones are the
 * last row, a graph is one column read downwards, and a year is the rows up to its end.
 */
export class History {
    readonly rows: readonly Row[];
    private readonly now: Table;
    private readonly book = new MatchBook();

    constructor(rows: readonly Row[]) {
        this.rows = rows;
        this.now = rows.at(-1)?.after ?? emptyTable;
        for (const row of rows) this.book.record(row);
    }

    /** The rows up to the end of a day. Matches without a date came before all those with one. */
    until(day: string): History {
        const after = this.rows.findIndex((row) => row.played !== null && row.played > day);
        return after < 0 ? this : new History(this.rows.slice(0, after));
    }

    getPlayers(): PlayerName[] {
        return [...this.book.matchCounts.keys()];
    }

    getElo(player: PlayerName): number {
        return eloIn(this.now, player);
    }

    getEloStdev(player: PlayerName): number {
        return this.now.stdev[player] ?? 0;
    }

    getMatchCount(player: PlayerName): number {
        return this.book.getMatchCount(player);
    }

    getPairMatchCount(player1: PlayerName, player2: PlayerName): number {
        return this.book.getPairMatchCount(player1, player2);
    }
}
