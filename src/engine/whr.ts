import type { Match, MatchAnalysis, PlayerName, RatingEngine } from "./types.ts";
import { MatchBook, assertTwoVsTwo } from "./bookkeeping.ts";
import { solveSymmetricTridiagonal, tridiagonalInverseDiagonal } from "./tridiagonal.ts";

/**
 * Whole-History Rating (Coulom, 2008), adapted to 2v2.
 *
 * Every player has a rating *curve*, not a number: one rating point per time
 * step they played on. The model maximises
 *
 *     sum over games   log P(observed result)
 *   + sum over players  log P(rating curve)
 *
 * where a team's strength is the sum of its two players' ratings and
 * P(A beats B) = sigmoid(strength(A) - strength(B)), and a player's curve is a
 * Brownian motion: r(t2) - r(t1) ~ N(0, w^2 * (t2 - t1)), started from a
 * N(0, prior^2) debut prior. The prior is what makes the fit identifiable —
 * without it, adding a constant to everyone's rating leaves every 2v2 result
 * unchanged.
 *
 * Fitting is Newton's method applied to one player's whole curve at a time,
 * cycling over players ("sweeps"). Each player's Hessian is tridiagonal, so a
 * Newton step costs O(number of rating points).
 *
 * Unlike Elo, a WHR rating is not a running total: a game played today revises
 * what we believe about a player's strength *last month* too. That retroactive
 * smoothing is the point of the model, but it means predictions have to be made
 * carefully — see `analyzeMatch`.
 */

/** Elo points per unit of natural (base-e logistic) rating. */
export const ELO_PER_NAT = 400 / Math.LN10;
/** Elo shown for a player sitting exactly at the prior mean. Cosmetic only. */
export const ELO_ORIGIN = 500;

export function natToElo(rating: number): number {
    return ELO_ORIGIN + rating * ELO_PER_NAT;
}

/** Convert an Elo *spread* (stdev, drift) to natural units — no origin shift. */
export function eloSpreadToNat(elo: number): number {
    return elo / ELO_PER_NAT;
}

export interface WhrConfig {
    model: "whr";
    /**
     * Rating drift: how many Elo points of standard deviation a player's true
     * strength accumulates per time step of elapsed time. Higher = the model
     * forgets older games faster.
     */
    driftEloPerStep: number;
    /** Standard deviation (Elo) of the prior on a player's rating at their debut. */
    priorEloStdev: number;
    /**
     * Matches per time step. 1 gives every match its own step; larger values
     * group consecutive matches into "days" whose rating is held constant,
     * which is closer to the original paper and slightly cheaper.
     */
    matchesPerStep: number;
    /**
     * Shrink predictions toward 50% in proportion to how uncertain the four
     * ratings are (Glicko-style). Uses the posterior variances WHR already
     * computes from the Hessian.
     */
    varianceShrink: boolean;
    /**
     * Cap on the Newton sweeps run after each new match, warm-started from the
     * previous fit. Sweeping stops early once the fit stops moving, which is the
     * normal case — the cap only bites on the first few matches, before any
     * ratings have settled.
     */
    incrementalSweeps: number;
    /** Maximum Newton sweeps in `finalize()`, for the ratings the UI displays. */
    finalSweeps: number;
}

/** Newton steps larger than this (natural units) are clipped, for stability. */
const MAX_NEWTON_STEP = 1.0;
/** `finalize()` stops early once the largest rating move drops below this. */
const CONVERGENCE_TOLERANCE = 1e-7;
/**
 * Same, for the refit after each match. Looser because it runs hundreds of
 * times: 1e-4 natural units is 0.017 Elo, well under anything ever displayed.
 */
const INCREMENTAL_TOLERANCE = 1e-4;
/** Keeps -log(p) finite when the model is very confident. */
const PROBABILITY_EPSILON = 1e-12;

interface PlayerHistory {
    /** Time steps at which this player has a rating point, strictly increasing. */
    steps: number[];
    /** Natural-scale rating at each step. */
    ratings: number[];
    /** Posterior variance at each step (natural units squared). */
    variances: number[];
    /** Indices into `games` for the games played at each step. */
    games: number[][];
}

interface GameRecord {
    winners: PlayerName[];
    losers: PlayerName[];
    /** Which rating point of each of the four players this game attaches to. */
    pointIndex: Map<PlayerName, number>;
    /** Value of `levelShift` when this match was predicted — see `recenter`. */
    shiftAtPrediction: number;
    analysis: MatchAnalysis;
}

function sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-x));
}

function clampProbability(p: number): number {
    return Math.min(1 - PROBABILITY_EPSILON, Math.max(PROBABILITY_EPSILON, p));
}

export class WhrEngine implements RatingEngine {
    config: WhrConfig;
    pairMatchCounts: Map<string, number>;
    /** Sum of -log(p) over the predictions made so far. */
    bceLoss: number;

    private book = new MatchBook();
    private history = new Map<PlayerName, PlayerHistory>();
    private games: GameRecord[] = [];
    private matchesSeen = 0;
    private driftVariance: number;
    private priorVariance: number;
    /**
     * Total amount `recenter()` has slid every rating by, in natural units.
     * Ratings recorded at different times therefore live on different zeroes;
     * the difference in this value converts between them.
     */
    private levelShift = 0;

    constructor(config: WhrConfig) {
        this.config = config;
        this.pairMatchCounts = this.book.pairMatchCounts;
        this.bceLoss = 0;
        const drift = eloSpreadToNat(config.driftEloPerStep);
        this.driftVariance = drift * drift;
        const prior = eloSpreadToNat(config.priorEloStdev);
        this.priorVariance = prior * prior;
    }

    // ---------------------------------------------------------------- queries

    getPlayers(): PlayerName[] {
        return Array.from(this.history.keys());
    }

    getElo(player: PlayerName): number {
        return natToElo(this.getRating(player));
    }

    getEloStdev(player: PlayerName): number {
        const h = this.history.get(player);
        if (!h || h.steps.length === 0) return this.config.priorEloStdev;
        return Math.sqrt(h.variances[h.variances.length - 1]) * ELO_PER_NAT;
    }

    getMatchCount(player: PlayerName): number {
        return this.book.getMatchCount(player);
    }

    getPairMatchCount(player1: PlayerName, player2: PlayerName): number {
        return this.book.getPairMatchCount(player1, player2);
    }

    getCombinedElo(players: Set<PlayerName>): number {
        return Array.from(players).reduce((sum, player) => sum + this.getElo(player), 0);
    }

    /** The chance `team` beats `opponents` in the next match, from what has been fitted so far. */
    getWinProbability(team: Set<PlayerName>, opponents: Set<PlayerName>): number {
        const step = this.nextStep();
        let strengthDiff = 0;
        let totalVariance = 0;
        for (const player of team) {
            const { mean, variance } = this.beliefAt(player, step);
            strengthDiff += mean;
            totalVariance += variance;
        }
        for (const player of opponents) {
            const { mean, variance } = this.beliefAt(player, step);
            strengthDiff -= mean;
            totalVariance += variance;
        }
        // Averaging the logistic over a Gaussian belief pulls it toward 50%.
        // 3/pi^2 is the usual logistic-to-probit matching constant (Glicko's g).
        const shrink = this.config.varianceShrink
            ? 1 / Math.sqrt(1 + (3 * totalVariance) / (Math.PI * Math.PI))
            : 1;
        return clampProbability(sigmoid(strengthDiff * shrink));
    }

    /** The time step the next match falls in. */
    private nextStep(): number {
        return Math.floor(this.matchesSeen / this.config.matchesPerStep);
    }

    /**
     * A player's whole rating curve, in Elo, with a 1-sigma band. This is the
     * retrospective fit — the same game can move points that are already in the
     * past — so it is what the player page should plot.
     */
    getRatingHistory(player: PlayerName): { step: number; elo: number; eloStdev: number }[] {
        const h = this.history.get(player);
        if (!h) return [];
        return h.steps.map((step, i) => ({
            step,
            elo: natToElo(h.ratings[i]),
            eloStdev: Math.sqrt(h.variances[i]) * ELO_PER_NAT,
        }));
    }

    /** Latest fitted natural rating; 0 (the prior mean) for an unseen player. */
    private getRating(player: PlayerName): number {
        const h = this.history.get(player);
        if (!h || h.ratings.length === 0) return 0;
        return h.ratings[h.ratings.length - 1];
    }

    /**
     * Belief about a player at `step`, given only what has been fitted so far.
     * Brownian motion is a martingale, so the mean is just their last rating;
     * the variance grows with the gap since they last played.
     */
    private beliefAt(player: PlayerName, step: number): { mean: number; variance: number } {
        const h = this.history.get(player);
        if (!h || h.steps.length === 0) return { mean: 0, variance: this.priorVariance };
        const last = h.steps.length - 1;
        const gap = Math.max(0, step - h.steps[last]);
        return { mean: h.ratings[last], variance: h.variances[last] + this.driftVariance * gap };
    }

    // ------------------------------------------------------------ predict/fit

    analyzeMatch(match: Match): MatchAnalysis {
        assertTwoVsTwo(match);
        const step = this.nextStep();
        const winners = Array.from(match.winner);
        const losers = Array.from(match.loser);

        // --- Predict first, from the fit that has not seen this result yet.
        const expectedWinProbability = this.getWinProbability(match.winner, match.loser);
        this.bceLoss += -Math.log(expectedWinProbability);

        const beforeElos: { [key in PlayerName]: number } = {};
        for (const player of [...winners, ...losers]) beforeElos[player] = this.getElo(player);

        // --- Then fold the result in and refit.
        const shiftAtPrediction = this.levelShift;
        const pointIndex = new Map<PlayerName, number>();
        const gameIndex = this.games.length;
        for (const player of [...winners, ...losers]) {
            pointIndex.set(player, this.appendPoint(player, step, gameIndex));
        }
        const analysis: MatchAnalysis = {
            eloChanges: new Map<PlayerName, number>(),
            expectedWinProbability,
            winTeam: match.winner,
            loseTeam: match.loser,
            beforeElos,
        };
        this.games.push({ winners, losers, pointIndex, shiftAtPrediction, analysis });
        this.book.record(match);
        this.matchesSeen += 1;

        // Refit to convergence, not for a fixed number of sweeps. A half-converged
        // fit keeps drifting toward the optimum on every later refit, and that
        // drift would land in the next match's `eloChanges` as if the match had
        // caused it — enough to show a player losing rating for a win.
        for (let sweep = 0; sweep < this.config.incrementalSweeps; sweep++) {
            if (this.sweep() < INCREMENTAL_TOLERANCE) break;
        }
        this.refreshVariances();

        // What this match did to each player's rating, as of right now. WHR may
        // revise it again later; `smoothedElos` records where it ended up.
        //
        // The refit may also have slid the whole scale (a debut changes the mean
        // everyone is measured against), which is not something this match did to
        // anyone. Undo that shift so a change of +3 means "the model thinks you
        // are 3 points better than it did", not "you gained 5 and everybody lost 2".
        const shiftDuringRefit = this.levelShift - shiftAtPrediction;
        for (const player of [...winners, ...losers]) {
            const rating = this.history.get(player)!.ratings[pointIndex.get(player)!];
            analysis.eloChanges.set(
                player,
                natToElo(rating - shiftDuringRefit) - beforeElos[player],
            );
        }
        return analysis;
    }

    /**
     * Run WHR to convergence and back-fill each match with the final smoothed
     * ratings. The incremental sweeps during `analyzeMatch` keep the fit close
     * to optimal, so this usually converges in a handful of iterations.
     */
    finalize(): void {
        for (let sweep = 0; sweep < this.config.finalSweeps; sweep++) {
            if (this.sweep() < CONVERGENCE_TOLERANCE) break;
        }
        this.refreshVariances();
        for (const game of this.games) {
            const smoothed: { [key in PlayerName]: number } = {};
            for (const [player, index] of game.pointIndex) {
                smoothed[player] = natToElo(this.history.get(player)!.ratings[index]);
            }
            game.analysis.smoothedElos = smoothed;

            // Re-express the ratings this match was predicted from on the final
            // scale. They were recorded before later debuts moved the zero, so
            // as stored they are not comparable with each other, with the rating
            // curves, or with the numbers on the players page. Only the level
            // moves — every difference, and so every prediction, is untouched.
            const rebase = (this.levelShift - game.shiftAtPrediction) * ELO_PER_NAT;
            for (const player of Object.keys(game.analysis.beforeElos)) {
                game.analysis.beforeElos[player] += rebase;
            }
        }
    }

    /** Add (or reuse) this player's rating point for `step`, returning its index. */
    private appendPoint(player: PlayerName, step: number, gameIndex: number): number {
        let h = this.history.get(player);
        if (!h) {
            h = { steps: [], ratings: [], variances: [], games: [] };
            this.history.set(player, h);
        }
        const last = h.steps.length - 1;
        if (last >= 0 && h.steps[last] === step) {
            h.games[last].push(gameIndex);
            return last;
        }
        // Seed the new point at the player's last known rating (the martingale
        // mean); Newton takes it from there.
        h.steps.push(step);
        h.ratings.push(last >= 0 ? h.ratings[last] : 0);
        h.variances.push(last >= 0 ? h.variances[last] : this.priorVariance);
        h.games.push([gameIndex]);
        return h.steps.length - 1;
    }

    /** One Newton pass over every player. Returns the largest rating move made. */
    private sweep(): number {
        let maxDelta = 0;
        for (const player of this.history.keys()) {
            maxDelta = Math.max(maxDelta, this.updatePlayer(player));
        }
        return Math.max(maxDelta, this.recenter());
    }

    /**
     * Slide every rating by a constant so the mean debut rating is 0.
     *
     * Every game here is 2v2 between four distinct players, so adding the same
     * constant to everyone leaves every predicted result — and every Brownian
     * term — untouched. Only the debut prior notices, and it is minimised
     * exactly at the mean, so this is a closed-form optimisation step, not a
     * cosmetic normalisation.
     *
     * Without it, that flat direction is the one thing per-player Newton steps
     * cannot fix quickly: each player alone barely moves the level, so the fit
     * crawls along it for thousands of sweeps.
     */
    private recenter(): number {
        let sum = 0;
        let count = 0;
        for (const h of this.history.values()) {
            if (h.ratings.length === 0) continue;
            sum += h.ratings[0];
            count += 1;
        }
        if (count === 0) return 0;
        const shift = -sum / count;
        for (const h of this.history.values()) {
            for (let i = 0; i < h.ratings.length; i++) h.ratings[i] += shift;
        }
        this.levelShift += shift;
        return Math.abs(shift);
    }

    /**
     * Gradient and negated Hessian of the log-posterior of one player's whole
     * rating curve, holding every other player fixed.
     *
     * Game term, for a player whose team wins with probability q:
     *   d/dr  = outcome - q          d2/dr2 = -q(1 - q)
     * Brownian term between consecutive points, precision p = 1/(w^2 * dt):
     *   couples the two points with -p on the Hessian's off-diagonal.
     */
    private buildSystem(h: PlayerHistory, player: PlayerName) {
        const n = h.steps.length;
        const diagonal = new Float64Array(n); // of the NEGATED Hessian
        const offDiagonal = new Float64Array(Math.max(0, n - 1));
        const gradient = new Float64Array(n);

        for (let i = 0; i < n; i++) {
            const rating = h.ratings[i];
            for (const gameIndex of h.games[i]) {
                const game = this.games[gameIndex];
                const won = game.winners.includes(player);
                let diff = 0;
                for (const p of game.winners) diff += p === player ? rating : this.ratingInGame(p, gameIndex);
                for (const p of game.losers) diff -= p === player ? rating : this.ratingInGame(p, gameIndex);
                // Probability that *this player's* team wins.
                const q = sigmoid(won ? diff : -diff);
                gradient[i] += (won ? 1 : 0) - q;
                diagonal[i] += q * (1 - q);
            }
        }

        for (let i = 0; i < n - 1; i++) {
            const dt = h.steps[i + 1] - h.steps[i];
            const precision = 1 / (this.driftVariance * dt);
            const delta = h.ratings[i + 1] - h.ratings[i];
            diagonal[i] += precision;
            diagonal[i + 1] += precision;
            offDiagonal[i] = -precision;
            gradient[i] += precision * delta;
            gradient[i + 1] -= precision * delta;
        }

        const priorPrecision = 1 / this.priorVariance;
        diagonal[0] += priorPrecision;
        gradient[0] -= priorPrecision * h.ratings[0];

        return { diagonal, offDiagonal, gradient };
    }

    /** One Newton step on a player's whole curve. Returns the largest move. */
    private updatePlayer(player: PlayerName): number {
        const h = this.history.get(player)!;
        const n = h.steps.length;
        if (n === 0) return 0;

        const { diagonal, offDiagonal, gradient } = this.buildSystem(h, player);
        const step = solveSymmetricTridiagonal(diagonal, offDiagonal, gradient);

        let maxDelta = 0;
        for (let i = 0; i < n; i++) {
            const move = Math.max(-MAX_NEWTON_STEP, Math.min(MAX_NEWTON_STEP, step[i]));
            h.ratings[i] += move;
            maxDelta = Math.max(maxDelta, Math.abs(move));
        }
        return maxDelta;
    }

    /** Marginal posterior variances, from the diagonal of the inverse Hessian. */
    private refreshVariances(): void {
        for (const [player, h] of this.history) {
            if (h.steps.length === 0) continue;
            const { diagonal, offDiagonal } = this.buildSystem(h, player);
            const variances = tridiagonalInverseDiagonal(diagonal, offDiagonal);
            for (let i = 0; i < variances.length; i++) h.variances[i] = variances[i];
        }
    }

    /** A teammate's or opponent's rating at the point that game attaches to. */
    private ratingInGame(player: PlayerName, gameIndex: number): number {
        const game = this.games[gameIndex];
        return this.history.get(player)!.ratings[game.pointIndex.get(player)!];
    }
}
