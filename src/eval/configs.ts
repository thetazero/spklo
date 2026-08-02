import {
  DEFAULT_ELO_CONFIG,
  DEFAULT_ENGINE_CONFIG,
  DEFAULT_WHR_CONFIG,
  type EloConfig,
  type WhrConfig,
} from '../engine/main'
import type { NamedConfig } from './harness'

/**
 * Configs to evaluate.
 *   npm run eval                              (single 80/20 split, full report)
 *   npx vitest run src/eval/multisplit.test.ts  (robust mean over splits)
 * Both apply the experience filter by default (EVAL_MIN_GAMES=5) — they score
 * only matches where every player already had >=5 prior games, so tuning is not
 * dominated by unconverged-rating noise. Override with EVAL_MIN_GAMES=0 to score
 * everything. Then promote the winner into DEFAULT_WHR_CONFIG in
 * src/engine/main.ts.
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
  whr('drift=6', { driftEloPerStep: 6 }),
  whr('drift=16', { driftEloPerStep: 16 }),
  whr('prior=500', { priorEloStdev: 500 }),
  whr('prior=2000', { priorEloStdev: 2000 }),
  whr('no shrink', { varianceShrink: false }),
  whr('step=4 matches', { matchesPerStep: 4 }),
]
