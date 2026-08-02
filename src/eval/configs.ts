import {
  DEFAULT_ELO_CONFIG,
  DEFAULT_ENGINE_CONFIG,
  DEFAULT_WHR_CONFIG,
  type EloConfig,
  type WhrConfig,
} from '../engine/main'
import type { NamedConfig } from './harness'

/**
 * Configs to evaluate: `npm run eval`.
 *
 * Every match is scored (the eval is prequential — see harness.ts), and the
 * report gives two views of the same predictions: all matches, and only those
 * between players with >=5 prior games (EVAL_MIN_GAMES). A candidate has to beat
 * the reference on both, by more than its 95% CI, before it gets promoted into
 * DEFAULT_WHR_CONFIG in src/engine/main.ts.
 */

export const baseline: NamedConfig = {
  name: 'baseline (production)',
  config: DEFAULT_ENGINE_CONFIG,
}

const whr = (name: string, overrides: Partial<WhrConfig>): NamedConfig => ({
  name,
  config: { ...DEFAULT_WHR_CONFIG, ...overrides },
})

const elo = (name: string, overrides: Partial<EloConfig>): NamedConfig => ({
  name,
  config: { ...DEFAULT_ELO_CONFIG, ...overrides },
})

export const candidates: NamedConfig[] = [
  baseline,
  // The model WHR replaced, kept so every run shows whether it is still an improvement.
  elo('elo (old prod)', {}),
  whr('drift=4', { driftEloPerStep: 4 }),
  whr('drift=10', { driftEloPerStep: 10 }),
  whr('prior=150', { priorEloStdev: 150 }),
  whr('prior=300', { priorEloStdev: 300 }),
  whr('no shrink', { varianceShrink: false }),
  whr('step=4 matches', { matchesPerStep: 4 }),
]
