import type { Match, PlayerName, RatingEngine, Table } from "./types.ts";

import { calculateChanges } from "./eloChanger.ts";
import { PlayerEloState } from "./PlayerEloState.ts";
import { assertTwoVsTwo } from "./bookkeeping.ts";

export interface EloConfig {
    model: "elo";
    highK: number;
    normalK: number;
    highKMatchCount: number;
}

/**
 * The original incremental Elo model: team rating is the sum of the two
 * players' Elos, and each result nudges the four ratings by a K-scaled share of
 * the surprise. Kept as the baseline the WHR model is evaluated against.
 */
export class EloEngine implements RatingEngine {
    playerState: PlayerEloState;
    config: EloConfig;

    constructor(config: EloConfig) {
        this.config = config;
        this.playerState = new PlayerEloState({
            normalK: config.normalK,
            highK: config.highK,
            highKMatchCount: config.highKMatchCount,
        });
    }

    getElo(player: PlayerName): number {
        return this.playerState.getElo(player);
    }

    /** Elo carries no uncertainty estimate. */
    getTable(): Table {
        return { elo: { ...this.playerState.elos }, stdev: {} };
    }

    getKFactor(player: PlayerName): number {
        return this.playerState.getKFactor(player);
    }

    getCombinedElo(players: ReadonlySet<PlayerName>): number {
        return Array.from(players).reduce((sum, player) => sum + this.getElo(player), 0);
    }

    getWinProbability(team: ReadonlySet<PlayerName>, opponents: ReadonlySet<PlayerName>): number {
        return 1 / (1 + Math.pow(10, (this.getCombinedElo(opponents) - this.getCombinedElo(team)) / 400));
    }

    addMatch(match: Match): number {
        assertTwoVsTwo(match);
        // Combined team ELOs = sum of the two players' ratings.
        const winnerElo = this.getCombinedElo(match.winner);
        const loserElo = this.getCombinedElo(match.loser);

        const { playerChanges, expectedWinProbability } = calculateChanges(
            match.winner,
            match.loser,
            winnerElo,
            loserElo,
            (player) => this.getKFactor(player),
        );

        for (const [player, change] of playerChanges) {
            this.playerState.addElo(player, change);
            this.playerState.incrementMatchCount(player);
        }
        return expectedWinProbability;
    }
}
