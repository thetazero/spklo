import type { Match, PlayerName, Row } from "./types.ts";

export function getPairKey(player1: PlayerName, player2: PlayerName): string {
    return player1 < player2 ? `${player1}:${player2}` : `${player2}:${player1}`;
}

/**
 * Per-player and per-pair match counts. Not a rating input — just co-occurrence
 * bookkeeping for the pages.
 */
export class MatchBook {
    matchCounts: Map<PlayerName, number> = new Map();
    pairMatchCounts: Map<string, number> = new Map();

    record(row: Pick<Row, "winTeam" | "loseTeam">): void {
        for (const player of [...row.winTeam, ...row.loseTeam]) {
            this.matchCounts.set(player, this.getMatchCount(player) + 1);
        }
        for (const team of [row.winTeam, row.loseTeam]) {
            const [p1, p2] = Array.from(team);
            const key = getPairKey(p1, p2);
            this.pairMatchCounts.set(key, (this.pairMatchCounts.get(key) || 0) + 1);
        }
    }

    getMatchCount(player: PlayerName): number {
        return this.matchCounts.get(player) || 0;
    }

    getPairMatchCount(player1: PlayerName, player2: PlayerName): number {
        return this.pairMatchCounts.get(getPairKey(player1, player2)) || 0;
    }
}

/** Both models require exactly 2v2. */
export function assertTwoVsTwo(match: Match): void {
    if (match.winner.size !== 2 || match.loser.size !== 2) {
        throw new Error(
            `Expected exactly 2 players per team, got ${match.winner.size} winners and ${match.loser.size} losers`,
        );
    }
}
