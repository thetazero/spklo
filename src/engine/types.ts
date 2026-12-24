export type PlayerName = string;

export interface Match {
    winner: Set<PlayerName>;
    loser: Set<PlayerName>;
    /** The day it was played, like 2026-12-23, if that is known. */
    played?: string | null;
}

/** Everyone's rating at one moment. Nobody edits one: the next match makes a new one. */
export interface Table {
    readonly elo: Readonly<Record<PlayerName, number>>;
    /** How unsure the model is of each rating, as a standard deviation in Elo. Nothing if it does not say. */
    readonly stdev: Readonly<Record<PlayerName, number>>;
}

/**
 * One match and everyone's rating right after it. It is worked out from this match and the ones above it alone, and
 * never written again, so no later match changes it.
 */
export interface Row {
    readonly winTeam: ReadonlySet<PlayerName>;
    readonly loseTeam: ReadonlySet<PlayerName>;
    readonly played: string | null;
    /** The chance the winners had, from the row above. */
    readonly expectedWinProbability: number;
    /** The ratings of the row above: the very same object. */
    readonly before: Table;
    readonly after: Table;
}

/**
 * A rating model: hand it the matches in order. Both the incremental Elo model and WHR are one, so they are
 * interchangeable. What it says is written down by `rate`, and that is all the pages see.
 */
export interface RatingEngine {
    /** Take in a match, and give the chance its winners had from the matches before it alone. */
    addMatch(match: Match): number;
    /** Everyone's rating from the matches so far. */
    getTable(): Table;
    /** The chance `team` beats `opponents` if they played next. */
    getWinProbability(team: ReadonlySet<PlayerName>, opponents: ReadonlySet<PlayerName>): number;
}
