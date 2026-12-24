import type { Match, PlayerName, RatingEngine } from "./types.ts";

import { EloEngine, type EloConfig } from "./elo.ts";
import { History, writeRows } from "./history.ts";
import { WhrEngine, type WhrConfig } from "./whr.ts";

export type { Match, PlayerName, RatingEngine, Row, Table } from "./types.ts";
export { EloEngine, type EloConfig } from "./elo.ts";
export { History, changeIn, eloIn, playedIn, writeRows } from "./history.ts";
export { WhrEngine, type WhrConfig, natToElo, ELO_ORIGIN, ELO_PER_NAT } from "./whr.ts";

export type EngineConfig = EloConfig | WhrConfig;

/**
 * Whole-History Rating. Unlike Elo, it re-fits every player's entire rating
 * curve after each result, so a rating reflects every match so far, and moves
 * a little when someone's old teammates play — see src/engine/whr.ts.
 *
 * Tuned with the offline harness (`npm run eval`), which scores every match
 * prequentially and reports both all matches and only those between players
 * with >=5 prior games.
 */
export const DEFAULT_WHR_CONFIG: WhrConfig = {
    model: "whr",
    // Tuned over a drift x prior sweep scored on BOTH eval objectives, because
    // they disagree sharply. Judged only on matches between experienced players
    // (EVAL_MIN_GAMES=5), a very weak debut prior keeps winning — it lets a
    // newcomer be rated off their own results immediately. Judged on every match,
    // that same prior is a disaster: it makes the model wildly overconfident
    // about players it has barely seen, and newcomers are a large share of the
    // recent data. These values beat the old Elo model on both objectives.
    driftEloPerStep: 6,
    priorEloStdev: 200,
    matchesPerStep: 1,
    varianceShrink: true,
    // A cap, not a count: the refit after each match stops as soon as it stops
    // moving. Leaving it half-converged makes each later refit finish digesting
    // *earlier* matches, and that movement then shows up in the next row
    // of the table as if its match had caused it.
    incrementalSweeps: 100,
};

/**
 * The previous production model, kept as the eval baseline. A per-pair "team
 * chemistry" adjustment was evaluated and removed: it OVERFIT — lower train
 * loss but higher held-out loss on matches between rated players.
 */
export const DEFAULT_ELO_CONFIG: EloConfig = {
    model: "elo",
    normalK: 20.0,
    highK: 80,
    highKMatchCount: 10,
};

export const DEFAULT_ENGINE_CONFIG: EngineConfig = DEFAULT_WHR_CONFIG;

export function createRatingEngine(config: EngineConfig = DEFAULT_ENGINE_CONFIG): RatingEngine {
    return config.model === "whr" ? new WhrEngine(config) : new EloEngine(config);
}

/** The chance the first team beats the second if they played next. */
export type Chance = (team: ReadonlySet<PlayerName>, opponents: ReadonlySet<PlayerName>) => number;

/** The whole history of these matches, which are in the order played, and what it says of the next one. */
export function rate(matches: Match[], config: EngineConfig = DEFAULT_ENGINE_CONFIG): { history: History; chance: Chance } {
    const engine = createRatingEngine(config);
    const history = new History(writeRows(matches, engine));
    return { history, chance: (team, opponents) => engine.getWinProbability(team, opponents) };
}
