import type { Match, MatchAnalysis, PlayerName, RatingEngine } from "./types.ts";

import { calculateChanges } from "./eloChanger.ts";
import { PlayerEloState } from "./PlayerEloState.ts";
import { MatchBook, assertTwoVsTwo } from "./bookkeeping.ts";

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
    bceLoss: number;
    pairMatchCounts: Map<string, number>;
    config: EloConfig;

    private book = new MatchBook();

    constructor(config: EloConfig) {
        this.config = config;
        this.playerState = new PlayerEloState({
            normalK: config.normalK,
            highK: config.highK,
            highKMatchCount: config.highKMatchCount,
        });
        this.bceLoss = 0;
        this.pairMatchCounts = this.book.pairMatchCounts;
    }

    getElo(player: PlayerName): number {
        return this.playerState.getElo(player);
    }

    /** Elo carries no uncertainty estimate. */
    getEloStdev(): number {
        return 0;
    }

    getPlayers(): PlayerName[] {
        return Object.keys(this.playerState.elos);
    }

    getMatchCount(player: PlayerName): number {
        return this.playerState.getMatchCount(player);
    }

    getKFactor(player: PlayerName): number {
        return this.playerState.getKFactor(player);
    }

    getPairMatchCount(player1: PlayerName, player2: PlayerName): number {
        return this.book.getPairMatchCount(player1, player2);
    }

    getCombinedElo(players: Set<PlayerName>): number {
        return Array.from(players).reduce((sum, player) => sum + this.getElo(player), 0);
    }

    getWinProbability(team: Set<PlayerName>, opponents: Set<PlayerName>): number {
        return 1 / (1 + Math.pow(10, (this.getCombinedElo(opponents) - this.getCombinedElo(team)) / 400));
    }

    analyzeMatch(match: Match): MatchAnalysis {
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

        // Update BCE loss: -log(p) where p is the predicted probability of the actual outcome
        this.bceLoss += -Math.log(expectedWinProbability);

        // Capture state before updating
        const beforeElos: { [key in PlayerName]: number } = {};
        for (const player of [...match.winner, ...match.loser]) {
            beforeElos[player] = this.getElo(player);
        }

        for (const [player, change] of playerChanges) {
            this.playerState.addElo(player, change);
            this.playerState.incrementMatchCount(player);
        }
        this.book.record(match);

        return {
            eloChanges: playerChanges,
            expectedWinProbability,
            winTeam: match.winner,
            loseTeam: match.loser,
            beforeElos,
        };
    }

    /** Nothing to do — Elo ratings are already final after the last match. */
    finalize(): void {}
}
