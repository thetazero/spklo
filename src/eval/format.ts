import { BASELINE_LOG_LOSS, type SummaryStats, type CalibrationBucket, type PlayerStats } from './metrics'
import { formatRelativeDiff, computeRelativeDifference, defaultCalibrationBucketCount } from './metrics'
import { chronologicalSegments, type ComparisonRow, type EvalReport, type EvalView, type PairedDelta, type SplitMetrics } from './harness'

const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`

function summaryLines(s: SummaryStats): string[] {
  return [
    `  matches ............. ${s.totalMatches}`,
    `  avg log loss ........ ${s.avgLogLoss.toFixed(4)}   (baseline ${BASELINE_LOG_LOSS.toFixed(4)})`,
    `  total log loss ...... ${s.totalLogLoss.toFixed(2)}`,
    `  skill score ......... ${pct(s.skillScore)}   (0% = coin flip, 100% = perfect)`,
    `  implied win prob .... ${pct(s.impliedWinProbability, 2)}`,
    `  accuracy ............ ${pct(s.accuracy)}`,
    `  brier ............... ${s.brier.toFixed(4)}`,
    `  calibration err ..... ${pct(s.ece, 2)}   (${defaultCalibrationBucketCount(s.totalMatches)} buckets)`,
  ]
}

function calibrationTable(buckets: CalibrationBucket[]): string[] {
  const lines = ['  range      predicted  observed   diff     n']
  for (const b of buckets) {
    const range = `${(b.minProb * 100).toFixed(0)}-${(b.maxProb * 100).toFixed(0)}%`.padEnd(9)
    const diff = computeRelativeDifference(b.predictedWinRate, b.observedWinRate)
    lines.push(
      `  ${range}  ${pct(b.predictedWinRate).padStart(8)}  ${pct(b.observedWinRate).padStart(8)}  ${formatRelativeDiff(diff).padStart(7)}  ${String(b.count).padStart(4)}`,
    )
  }
  return lines
}

function playerTable(players: PlayerStats[]): string[] {
  const lines = ['  player        exp wins  act wins   diff     n']
  for (const p of players) {
    const diff = computeRelativeDifference(p.expectedWins, p.actualWins)
    lines.push(
      `  ${p.player.padEnd(12)}  ${p.expectedWins.toFixed(1).padStart(8)}  ${String(p.actualWins).padStart(8)}  ${formatRelativeDiff(diff).padStart(7)}  ${String(p.totalMatches).padStart(4)}`,
    )
  }
  return lines
}

function metricsBlock(title: string, split: SplitMetrics, verbose: boolean): string[] {
  const lines = [`${title}:`, ...summaryLines(split.summary)]
  if (verbose) {
    lines.push('', '  — calibration —', ...calibrationTable(split.calibration))
    lines.push('', '  — per-player calibration —', ...playerTable(split.players))
  }
  return lines
}

/** `0.6821 0.6604 0.6390 0.6112` — log loss per chronological quarter. */
function segmentLine(view: EvalView): string {
  const segs = chronologicalSegments(view)
  if (segs.length < 2) return ''
  return `  by quarter (oldest→newest): ${segs.map(s => s.toFixed(4)).join('  ')}`
}

/** Full human-readable report for a single config over the whole history. */
export function formatReport(report: EvalReport, verbose = true): string {
  const header = [
    '='.repeat(64),
    `  ${report.name}`,
    `  ${report.totalMatches} matches, all scored prequentially (no train/test split)`,
    '='.repeat(64),
  ]
  return [
    ...header,
    '',
    ...metricsBlock('ALL MATCHES', report.all.metrics, verbose),
    segmentLine(report.all),
    '',
    ...metricsBlock(
      `EXPERIENCED ONLY (every player had ≥ ${report.experienced.minGames} prior games)`,
      report.experienced.metrics,
      verbose,
    ),
    segmentLine(report.experienced),
    '',
  ].join('\n')
}

/** `-0.0132 ±0.0041 *` — negative is better, `*` means the CI excludes zero. */
function deltaCell(d: PairedDelta | null): string {
  if (!d) return '     — (ref)'
  const sign = d.meanDelta >= 0 ? '+' : '−'
  const mark = d.significant ? '*' : ' '
  return `${sign}${Math.abs(d.meanDelta).toFixed(4)} ±${d.halfWidth95.toFixed(4)}${mark}`
}

/** One-line-per-config leaderboard, assumed already sorted best-first. */
export function formatComparison(rows: ComparisonRow[]): string {
  const minGames = rows[0]?.report.experienced.minGames ?? 0
  const lines = [
    '='.repeat(104),
    `  CONFIG COMPARISON (sorted by log loss on matches between players with ≥${minGames} prior games)`,
    '='.repeat(104),
    '  rank  config                    exp loss  Δ vs ref (95% CI)   all loss  Δ vs ref (95% CI)   exp acc',
    '  ' + '-'.repeat(100),
  ]
  rows.forEach((row, i) => {
    const exp = row.report.experienced.metrics.summary
    const all = row.report.all.metrics.summary
    lines.push(
      `  ${String(i + 1).padStart(4)}  ${row.report.name.padEnd(24)}  ${exp.avgLogLoss.toFixed(4).padStart(8)}  ${deltaCell(row.vsBaseExperienced).padStart(17)}  ${all.avgLogLoss.toFixed(4).padStart(8)}  ${deltaCell(row.vsBaseAll).padStart(17)}  ${(exp.accuracy * 100).toFixed(1).padStart(6)}%`,
    )
  })
  lines.push('  ' + '-'.repeat(100))
  lines.push(
    `  Δ is the paired per-match log-loss difference vs. the reference config (negative = better).`,
    `  "*" = the 95% CI excludes zero, i.e. the difference is larger than the noise.`,
    `  A config must win BOTH columns to be a real improvement: "exp" is blind to newcomers,`,
    `  "all" is dominated by them.`,
  )
  lines.push('='.repeat(104))
  return lines.join('\n')
}
