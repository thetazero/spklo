import { Page } from '../components/Page'
import { StatisticsCard } from '../components/StatisticsCard'
import { CalibrationCard } from '../components/CalibrationCard'
import { PlayerCalibrationCard } from '../components/PlayerCalibrationCard'
import type { MatchAnalysis } from '../engine/main'
import { computeSummaryStats } from '../eval/metrics'

interface StatsPageProps {
  matches: MatchAnalysis[]
}

export function StatsPage({ matches }: StatsPageProps) {
  const summary = computeSummaryStats(matches)
  return (
    <Page title="Stats" intro="How well the ratings predict a match before it is played.">
      <div className="space-y-8 pb-6">
        <StatisticsCard summary={summary} />
        <CalibrationCard matches={matches} numBuckets={5} />
        <PlayerCalibrationCard matches={matches} />
      </div>
    </Page>
  )
}
