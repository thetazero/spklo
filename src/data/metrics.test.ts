import { describe, expect, it } from 'vitest'
import { rowsOf } from '../engine/testRows'
import { BASELINE_LOG_LOSS, computeRelativeDifference, computeSummaryStats, defaultCalibrationBucketCount, formatRelativeDiff } from './metrics'

describe('metric math', () => {
  const mk = (p: number) =>
    rowsOf([{ played: null, win: ['A', 'B'], lose: ['C', 'D'], chance: p }])[0]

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
