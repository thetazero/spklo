import { Link } from 'react-router-dom'
import type { Engine } from '../engine/main'
import { detailsLink } from '../data/detailsLink'
import { Table } from './Table'

interface PlayerRankingsProps {
  engine: Engine
}

const columns = [
  { header: 'Player', type: 'string' as const },
  { header: 'ELO', type: 'number' as const },
  { header: 'Matches', type: 'number' as const },
]

export function PlayerRankings({ engine }: PlayerRankingsProps) {
  const rows = engine.getPlayers()
    .map(player => ({ player, elo: engine.getElo(player), stdev: engine.getEloStdev(player) }))
    .sort((a, b) => b.elo - a.elo)
    .map(({ player, elo, stdev }) => {
      const matchCount = engine.getMatchCount(player)
      return [
        {
          simple: player,
          rendered: (
            <Link to={detailsLink(player)} className="flex min-h-12 items-center leading-tight font-medium hover:underline">
              {player}
            </Link>
          ),
        },
        // WHR also knows how sure it is, so show the 1-sigma band.
        {
          simple: elo,
          rendered: (
            <span className="whitespace-nowrap">
              <span className="font-semibold">{Math.round(elo)}</span>
              {stdev > 0 && <span className="inline-block w-11 text-sm text-muted">±{Math.round(stdev)}</span>}
            </span>
          ),
        },
        { simple: matchCount, rendered: <span className="text-muted">{matchCount}</span> },
      ]
    })

  return <Table label="Players by rating" columns={columns} rows={rows} sortedBy={1} ranked />
}
