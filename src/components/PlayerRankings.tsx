import type { Engine } from '../engine/main'
import { Table } from './Table'

interface PlayerRankingsProps {
  engine: Engine
}

export function PlayerRankings({ engine }: PlayerRankingsProps) {
  const columns = [
    { header: 'Player', type: 'string' as const },
    { header: 'ELO', type: 'number' as const },
    { header: 'Matches', type: 'number' as const },
  ]

  const rows = engine.getPlayers()
    .map(player => ({ player, elo: engine.getElo(player), stdev: engine.getEloStdev(player) }))
    .sort((a, b) => b.elo - a.elo)
    .map(({ player, elo, stdev }) => {
      const matchCount = engine.getMatchCount(player)
      return [
        // Player column
        { simple: player, rendered: <span className="font-medium text-gray-100">{player}</span> },
        // ELO column — WHR also knows how sure it is, so show the 1-sigma band.
        {
          simple: elo,
          rendered: (
            <span className="font-semibold text-gray-100">
              {Math.round(elo)}
              {stdev > 0 && <span className="text-gray-500 font-normal text-sm"> ±{Math.round(stdev)}</span>}
            </span>
          ),
        },
        // Matches column
        { simple: matchCount, rendered: <span className="text-gray-400">{matchCount}</span> },
      ]
    })

  return (
    <div className="bg-gray-800 rounded-lg shadow-md p-6 mb-8">
      <Table columns={columns} rows={rows} />
    </div>
  )
}
