export type PlayerName = string;

/** Everyone's rating at one moment. Nobody edits one: the next match has its own. */
export interface Table {
    readonly elo: Readonly<Record<PlayerName, number>>;
    /** How unsure each rating is, as a standard deviation in Elo. */
    readonly stdev: Readonly<Record<PlayerName, number>>;
    /** What someone who is not in it is rated. */
    readonly newcomer: number;
}

/** One match and everyone's rating right after it. No later match changes it. */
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
