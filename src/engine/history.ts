import type { PlayerName, Row, Table } from "./types.ts";
import { MatchBook } from "./bookkeeping.ts";

export type { PlayerName, Row, Table } from "./types.ts";

export const eloIn = (table: Table, player: PlayerName): number => table.elo[player] ?? table.newcomer;

/** What a match did to someone's rating: its row minus the row above. */
export const changeIn = (row: Row, player: PlayerName): number => eloIn(row.after, player) - eloIn(row.before, player);

export const playedIn = (row: Row, player: PlayerName): boolean => row.winTeam.has(player) || row.loseTeam.has(player);

/**
 * Every match in order with the ratings after it, as the server worked them out. This is all the pages know about
 * ratings: the current ones are the last row, a graph is one column read downwards, and a year is the rows up to its end.
 */
export class History {
    readonly rows: readonly Row[];
    /** Which version of the games it is of: a later one has a higher number. */
    readonly version: number;
    private readonly start: Table;
    private readonly now: Table;
    private readonly book = new MatchBook();

    /** `start`: how things stood before the first row. */
    constructor(rows: readonly Row[], start: Table, version: number) {
        this.rows = rows;
        this.version = version;
        this.start = start;
        this.now = rows.at(-1)?.after ?? start;
        for (const row of rows) this.book.record(row);
    }

    /** The rows up to the end of a day. Matches without a date came before all those with one. */
    until(day: string): History {
        const after = this.rows.findIndex((row) => row.played !== null && row.played > day);
        return after < 0 ? this : new History(this.rows.slice(0, after), this.start, this.version);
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
