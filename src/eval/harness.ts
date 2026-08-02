import type { Match } from '../engine/types'
import { createRatingEngine, type EngineConfig, type MatchAnalysis } from '../engine/main'
import {
  computeSummaryStats,
  computeCalibrationBuckets,
  computePlayerStats,
  type SummaryStats,
  type CalibrationBucket,
  type PlayerStats,
} from './metrics'

export interface SplitMetrics {
  summary: SummaryStats
  calibration: CalibrationBucket[]
  players: PlayerStats[]
}

/**
 * Metrics over one subset of the match history, plus the per-match log losses
 * that produced them. The losses are kept so two configs can be compared
 * *paired* (match by match) rather than by their averages alone — see
 * `pairedDelta`.
 */
export interface EvalView {
  /** Experience threshold this view applied (0 = every match scored). */
  minGames: number
  /** Indices into the full match list, ascending. Config-independent. */
  indices: number[]
  /** -ln(p) for each scored match, aligned with `indices`. */
  logLosses: number[]
  metrics: SplitMetrics
}

export interface EvalReport {
  name: string
  totalMatches: number
  /** Every match, scored prequentially. The honest whole-dataset objective. */
  all: EvalView
  /**
   * Only matches where all four players already had >= `minGames` prior games.
   * Same predictions, fewer of them — it drops the cold-start noise that
   * dominates a debutant's first results. Blind to how a config treats
   * newcomers, which is exactly why both views are always reported.
   */
  experienced: EvalView
}

/**
 * For each match, the fewest prior games any of its four players had going in
 * (prequential). A match with a debutant scores 0. Config-independent, so it is
 * computed once from the raw match order.
 */
export function computeMinPriorGames(matches: Match[]): number[] {
  const seen = new Map<string, number>()
  return matches.map(m => {
    const players = [...m.winner, ...m.loser]
    const minPrior = Math.min(...players.map(p => seen.get(p) ?? 0))
    for (const p of players) seen.set(p, (seen.get(p) ?? 0) + 1)
    return minPrior
  })
}

function metricsFor(matches: MatchAnalysis[]): SplitMetrics {
  return {
    summary: computeSummaryStats(matches),
    calibration: computeCalibrationBuckets(matches),
    players: computePlayerStats(matches),
  }
}

function viewFor(analyzed: MatchAnalysis[], minPrior: number[], minGames: number): EvalView {
  const indices: number[] = []
  for (let i = 0; i < analyzed.length; i++) {
    if (minPrior[i] >= minGames) indices.push(i)
  }
  const scored = indices.map(i => analyzed[i])
  return {
    minGames,
    indices,
    logLosses: scored.map(m => -Math.log(m.expectedWinProbability)),
    metrics: metricsFor(scored),
  }
}

/**
 * Run the engine over every match in chronological order and score all of them.
 *
 * There is no train/test split, because there is nothing to hold out: the eval
 * is **prequential**. Every prediction in `MatchAnalysis.expectedWinProbability`
 * was recorded before that match's own result reached the model, so *every*
 * match is already an out-of-sample prediction. Splitting only threw away
 * sample size — it did not buy independence the sequential scan hadn't already
 * given us.
 *
 * What a split cannot protect against either way is selection bias: pick the
 * winner of a leaderboard scored on this dataset and you have tuned on this
 * dataset. `pairedDelta` is the honest guard there — it says whether a
 * candidate's edge is bigger than the run-to-run noise.
 */
export function runEval(
  matches: Match[],
  config: EngineConfig,
  name = 'model',
  minGames = 5,
): EvalReport {
  // Note: `finalize()` is deliberately not called. It re-fits the ratings the UI
  // displays using the whole history; the metrics here only use the prediction
  // each match was scored with *before* its result was known.
  const engine = createRatingEngine(config)
  // The engine emits per-seed debug lines via console.log; silence them for the
  // batch run (we score many configs) and restore afterwards so the report prints.
  const realLog = console.log
  console.log = () => {}
  let analyzed: MatchAnalysis[]
  try {
    analyzed = matches.map(m => engine.analyzeMatch(m))
  } finally {
    console.log = realLog
  }

  const minPrior = computeMinPriorGames(matches)

  return {
    name,
    totalMatches: matches.length,
    all: viewFor(analyzed, minPrior, 0),
    experienced: viewFor(analyzed, minPrior, minGames),
  }
}

export interface PairedDelta {
  /** mean(candidate loss) - mean(baseline loss) over the shared matches. Negative = better. */
  meanDelta: number
  /** Half-width of the 95% CI on `meanDelta` (paired, normal approximation). */
  halfWidth95: number
  /** Matches the two configs were compared on. */
  n: number
  /** True when the whole CI sits below zero — a real improvement, not noise. */
  significant: boolean
}

/**
 * Compare two configs match-by-match on the same slice. The per-match losses are
 * highly correlated across configs (both find the same blowouts easy and the
 * same upsets hard), so pairing cancels most of the variance and detects far
 * smaller true differences than comparing two independent averages would.
 *
 * This replaces the old multi-split robustness run: it answers the same
 * question ("is this edge real or is it noise?") from one pass over all the
 * data instead of four passes over overlapping subsets.
 */
export function pairedDelta(candidate: EvalView, base: EvalView): PairedDelta {
  const baseByIndex = new Map(base.indices.map((idx, k) => [idx, base.logLosses[k]]))
  const deltas: number[] = []
  candidate.indices.forEach((idx, k) => {
    const b = baseByIndex.get(idx)
    if (b !== undefined) deltas.push(candidate.logLosses[k] - b)
  })

  const n = deltas.length
  if (n < 2) return { meanDelta: 0, halfWidth95: 0, n, significant: false }

  const mean = deltas.reduce((a, b) => a + b, 0) / n
  const variance = deltas.reduce((a, d) => a + (d - mean) ** 2, 0) / (n - 1)
  const halfWidth95 = 1.96 * Math.sqrt(variance / n)

  return {
    meanDelta: mean,
    halfWidth95,
    n,
    significant: Math.abs(mean) > halfWidth95,
  }
}

/**
 * Average log loss over each chronological chunk of the scored matches. A
 * diagnostic, not an objective: it shows whether the model is still improving
 * as history accumulates, or degrading as the player pool turns over.
 */
export function chronologicalSegments(view: EvalView, chunks = 4): number[] {
  const n = view.logLosses.length
  if (n === 0) return []
  const out: number[] = []
  for (let c = 0; c < chunks; c++) {
    const from = Math.floor((n * c) / chunks)
    const to = Math.floor((n * (c + 1)) / chunks)
    if (to <= from) continue
    const slice = view.logLosses.slice(from, to)
    out.push(slice.reduce((a, b) => a + b, 0) / slice.length)
  }
  return out
}

export interface NamedConfig {
  name: string
  config: EngineConfig
}

export interface ComparisonRow {
  report: EvalReport
  /** Paired delta vs. the reference config on the experienced view (null for the reference itself). */
  vsBaseExperienced: PairedDelta | null
  /** Paired delta vs. the reference config on every match. */
  vsBaseAll: PairedDelta | null
}

/**
 * Score several configs over the same matches, each against `baseName` as the
 * reference, sorted by log loss on the experienced view (best first).
 */
export function compareConfigs(
  matches: Match[],
  configs: NamedConfig[],
  minGames = 5,
  baseName = configs[0]?.name,
): ComparisonRow[] {
  const reports = configs.map(({ name, config }) => runEval(matches, config, name, minGames))
  const base = reports.find(r => r.name === baseName)

  return reports
    .map(report => ({
      report,
      vsBaseExperienced:
        base && base !== report ? pairedDelta(report.experienced, base.experienced) : null,
      vsBaseAll: base && base !== report ? pairedDelta(report.all, base.all) : null,
    }))
    .sort(
      (a, b) =>
        a.report.experienced.metrics.summary.avgLogLoss -
        b.report.experienced.metrics.summary.avgLogLoss,
    )
}
