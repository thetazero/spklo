import { useVariants } from '../data/variants'
import type { MatchAnalysis } from '../engine/main'
import {
  computePlayerStats,
  computeRelativeDifference,
  formatRelativeDiff,
} from '../eval/metrics'
import { PlayerLabel } from './PlayerLabel'
import { Table } from './Table'

interface PlayerCalibrationCardProps {
  matches: MatchAnalysis[]
}

export function PlayerCalibrationCard({ matches }: PlayerCalibrationCardProps) {
  const { label } = useVariants()
  const playerStats = computePlayerStats(matches)

  const columns = [
    { header: 'Player', type: 'string' as const },
    { header: 'Expected Wins', type: 'number' as const },
    { header: 'Actual Wins', type: 'number' as const },
    { header: 'Difference', type: 'number' as const },
    { header: 'Matches', type: 'number' as const }
  ]

  const rows = playerStats.map((stats) => {
    const relativeDifference = computeRelativeDifference(stats.expectedWins, stats.actualWins)

    return [
      {
        simple: label(stats.player),
        rendered: <span className="font-medium"><PlayerLabel name={stats.player} /></span>
      },
      {
        simple: stats.expectedWins,
        rendered: stats.expectedWins.toFixed(1)
      },
      {
        simple: stats.actualWins,
        rendered: `${stats.actualWins}`
      },
      {
        simple: relativeDifference,
        rendered: (
          <span className="font-medium">
            {formatRelativeDiff(relativeDifference)}
          </span>
        )
      },
      {
        simple: stats.totalMatches,
        rendered: stats.totalMatches
      }
    ]
  })

  return (
    <section>
      <h2 className="px-4 pb-2 text-lg font-semibold md:px-0">Player Calibration</h2>
      <Table label="Player Calibration" columns={columns} rows={rows} />
    </section>
  )
}
