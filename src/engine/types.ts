export type PlayerName = string;

export interface Match {
    winner: Set<PlayerName>;
    loser: Set<PlayerName>;
}

export interface MatchAnalysis {
    /** Rating movement (Elo points) attributed to this match, per player. */
    eloChanges: Map<PlayerName, number>;
    /** Probability the model gave the actual winner *before* seeing the result. */
    expectedWinProbability: number;
    winTeam: Set<PlayerName>;
    loseTeam: Set<PlayerName>;
    /** Ratings the prediction above was made from. */
    beforeElos: { [key in PlayerName]: number };
    /**
     * Whole-history ratings of the four players at this match's time, i.e. the
     * final fit that also knows what happened *after*. Only WHR fills this in,
     * and only once `finalize()` has run.
     */
    smoothedElos?: { [key in PlayerName]: number };
}

/**
 * What the pages and the eval harness need from a rating model. Both the
 * incremental Elo model and WHR implement it, so they are interchangeable.
 */
export interface RatingEngine {
    /** Current rating, on the familiar ~500-centred Elo scale. */
    getElo(player: PlayerName): number;
    /** Posterior standard deviation of that rating, in Elo points (0 if the model has none). */
    getEloStdev(player: PlayerName): number;
    getMatchCount(player: PlayerName): number;
    /** Every player the model has seen. */
    getPlayers(): PlayerName[];
    getCombinedElo(players: Set<PlayerName>): number;
    /** The chance `team` beats `opponents` in the next match. */
    getWinProbability(team: Set<PlayerName>, opponents: Set<PlayerName>): number;
    getPairMatchCount(player1: PlayerName, player2: PlayerName): number;
    /** How many matches each teammate pair has played together (Teams UI stat). */
    pairMatchCounts: Map<string, number>;
    /** Predict, then learn from, one match. Must be called in chronological order. */
    analyzeMatch(match: Match): MatchAnalysis;
    /**
     * Called once after the last match. Elo has nothing to do here; WHR runs its
     * remaining Newton iterations and back-fills the smoothed history.
     */
    finalize(): void;
}
