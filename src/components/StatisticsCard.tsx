import type { SummaryStats } from '../eval/metrics'
import { BASELINE_LOG_LOSS } from '../eval/metrics'

interface StatisticItemProps {
  label: string
  value: string | number
}

function StatisticItem({ label, value }: StatisticItemProps) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-3">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  )
}

interface StatisticsCardProps {
  summary: SummaryStats
}

export function StatisticsCard({ summary }: StatisticsCardProps) {
  return (
    <section>
      <dl className="px-4 md:grid md:grid-cols-2 md:gap-x-10 md:px-0">
        <StatisticItem label="Total Matches" value={summary.totalMatches} />
        <StatisticItem label="Accuracy" value={`${(summary.accuracy * 100).toFixed(1)}%`} />
        <StatisticItem label="Implied Win Probability" value={`${(summary.impliedWinProbability * 100).toFixed(3)}%`} />
        <StatisticItem label="Skill vs Coin Flip" value={`${(summary.skillScore * 100).toFixed(1)}%`} />
        <StatisticItem label="Average BCE Loss" value={summary.avgLogLoss.toFixed(4)} />
        <StatisticItem label="Total BCE Loss" value={summary.totalLogLoss.toFixed(2)} />
        <StatisticItem label="Brier Score" value={summary.brier.toFixed(4)} />
        <StatisticItem label="Calibration Error" value={`${(summary.ece * 100).toFixed(2)}%`} />
      </dl>
      <p className="px-4 pt-3 text-sm text-muted md:px-0">
        Baseline (coin-flip) log loss: {BASELINE_LOG_LOSS.toFixed(4)}. Skill = 1 − avg loss / baseline.
      </p>
    </section>
  )
}
