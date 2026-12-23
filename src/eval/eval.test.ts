import { describe, it, expect, beforeAll } from 'vitest'
import type { Match } from '../engine/types'
import { loadEvalMatches, type EvalDataset } from './data'
import { runEval, compareConfigs, pairedDelta, chronologicalSegments } from './harness'
import { formatReport, formatComparison } from './format'
import { baseline, candidates } from './configs'
import {
  computeSummaryStats,
  defaultCalibrationBucketCount,
  computeRelativeDifference,
  formatRelativeDiff,
  BASELINE_LOG_LOSS,
} from './metrics'
import type { MatchAnalysis } from '../engine/main'

/**
 * The offline eval. Run it with:
 *
 *   npm run eval            # every game (cached), full report + leaderboard
 *   npm run eval:refresh    # fetch the live games again, then eval
 *   EVAL_DATASET=old npm run eval
 *   EVAL_MIN_GAMES=10 npm run eval   # move the "experienced" threshold
 *
 * Every match is scored — the eval is prequential, so there is nothing to hold
 * out. See the comment on `runEval` in harness.ts.
 */

const dataset = (process.env.EVAL_DATASET as EvalDataset) || 'both'
// Threshold for the second, cold-start-free view of the same predictions. Every
// match is still scored in the `all` view; this only decides which matches also
// count toward the "experienced" numbers.
const minGames = process.env.EVAL_MIN_GAMES ? Number(process.env.EVAL_MIN_GAMES) : 5
const refresh = process.env.EVAL_REFRESH === '1'

let matches: Match[]

beforeAll(async () => {
  const loaded = await loadEvalMatches(dataset, refresh)
  matches = loaded.matches
  console.log(`\nloaded ${matches.length} matches — source: ${loaded.source}\n`)
}, 30_000)

describe('eval report', () => {
  it('prints the full-history report and the config leaderboard', () => {
    const report = runEval(matches, baseline.config, baseline.name, minGames)
    console.log('\n' + formatReport(report, true))

    const leaderboard = compareConfigs(matches, candidates, minGames, baseline.name)
    console.log('\n' + formatComparison(leaderboard) + '\n')

    // Sanity: both views are non-empty and their metrics are finite.
    expect(report.all.metrics.summary.totalMatches).toBe(matches.length)
    expect(report.experienced.metrics.summary.totalMatches).toBeGreaterThan(0)
    expect(Number.isFinite(report.all.metrics.summary.avgLogLoss)).toBe(true)
    expect(Number.isFinite(report.experienced.metrics.summary.avgLogLoss)).toBe(true)
  }, 600_000)

  it('beats a coin-flip baseline over the whole history', () => {
    const report = runEval(matches, baseline.config, baseline.name, minGames)
    expect(report.all.metrics.summary.avgLogLoss).toBeLessThan(BASELINE_LOG_LOSS)
    expect(report.all.metrics.summary.skillScore).toBeGreaterThan(0)
  }, 600_000)
})

describe('paired comparison', () => {
  const view = (indices: number[], logLosses: number[]) =>
    ({ minGames: 0, indices, logLosses, metrics: null }) as never

  it('reports zero difference against itself', () => {
    const v = view([0, 1, 2], [0.5, 0.6, 0.7])
    const d = pairedDelta(v, v)
    expect(d.meanDelta).toBeCloseTo(0, 12)
    expect(d.significant).toBe(false)
    expect(d.n).toBe(3)
  })

  it('pairs on match index, ignoring matches the other view did not score', () => {
    const cand = view([0, 1, 5], [0.4, 0.4, 0.4])
    const base = view([1, 5, 9], [0.5, 0.6, 0.1])
    const d = pairedDelta(cand, base)
    expect(d.n).toBe(2) // indices 1 and 5 only
    expect(d.meanDelta).toBeCloseTo((-0.1 + -0.2) / 2, 12)
  })

  it('calls a consistent edge significant and a noisy one not', () => {
    const idx = Array.from({ length: 100 }, (_, i) => i)
    const base = view(idx, idx.map(() => 0.7))
    // Every match improves by exactly 0.05 — zero variance, clearly real.
    const consistent = view(idx, idx.map(() => 0.65))
    expect(pairedDelta(consistent, base).significant).toBe(true)
    // Same mean edge, but swamped by alternating ±1 swings.
    const noisy = view(idx, idx.map((_, i) => 0.65 + (i % 2 === 0 ? 1 : -1)))
    expect(pairedDelta(noisy, base).significant).toBe(false)
  })

  it('splits the scored matches into chronological chunks', () => {
    const v = view([0, 1, 2, 3], [1, 1, 3, 3])
    expect(chronologicalSegments(v, 2)).toEqual([1, 3])
    expect(chronologicalSegments(view([], []), 4)).toEqual([])
  })
})

describe('metric math', () => {
  const mk = (p: number): MatchAnalysis =>
    ({ expectedWinProbability: p, winTeam: new Set(['A']), loseTeam: new Set(['B']) }) as unknown as MatchAnalysis

  it('computes log loss, accuracy and brier from known inputs', () => {
    const s = computeSummaryStats([mk(0.5), mk(0.5)])
    expect(s.avgLogLoss).toBeCloseTo(BASELINE_LOG_LOSS, 10)
    expect(s.accuracy).toBe(0.5) // p === 0.5 counts as half
    expect(s.brier).toBeCloseTo(0.25, 10)
    expect(s.skillScore).toBeCloseTo(0, 10)
  })

  it('rewards confident correct predictions', () => {
    const s = computeSummaryStats([mk(0.9), mk(0.8)])
    expect(s.accuracy).toBe(1)
    expect(s.avgLogLoss).toBeLessThan(BASELINE_LOG_LOSS)
    expect(s.impliedWinProbability).toBeGreaterThan(0.8)
  })

  it('reports an empty slice as all-zero rather than NaN', () => {
    const s = computeSummaryStats([])
    expect(s.totalMatches).toBe(0)
    expect(Number.isNaN(s.avgLogLoss)).toBe(false)
  })

  it('scales calibration buckets with sample size (~25 datapoints per bucket)', () => {
    expect(defaultCalibrationBucketCount(0)).toBe(2) // floor
    expect(defaultCalibrationBucketCount(30)).toBe(2) // 60 datapoints
    expect(defaultCalibrationBucketCount(60)).toBe(4) // 120 datapoints
    expect(defaultCalibrationBucketCount(240)).toBe(10) // ceiling
  })

  it('reports relative difference against zero actual as n/a, not Infinity', () => {
    expect(computeRelativeDifference(0, 0)).toBe(0)
    expect(Number.isNaN(computeRelativeDifference(3, 0))).toBe(true)
    expect(formatRelativeDiff(computeRelativeDifference(3, 0))).toBe('—')
    expect(formatRelativeDiff(computeRelativeDifference(6, 4))).toBe('+50.0%')
  })
})
