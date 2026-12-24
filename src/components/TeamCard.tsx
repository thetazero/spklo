import { Link } from 'react-router-dom'
import { detailsLink } from '../data/detailsLink'
import type { PlayerName } from '../engine/types'
import { PlayerLabel } from './PlayerLabel'

interface PlayerInfo {
  name: PlayerName
  elo: number
  matchCount: number
}

interface TeamCardProps {
  players: PlayerInfo[]
  pairMatchCount: number
  wins: number
  losses: number
  totalElo: number
}

export function TeamCard({ players, pairMatchCount, wins, losses, totalElo }: TeamCardProps) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:gap-10">
      <div>
        <dt className="text-sm text-muted">Team ELO</dt>
        <dd className="text-2xl font-semibold">{Math.round(totalElo)}</dd>
      </div>
      <div>
        <dt className="text-sm text-muted">Matches together</dt>
        <dd>
          <span className="text-2xl font-semibold">{pairMatchCount}</span>{' '}
          <span className="text-sm whitespace-nowrap text-muted">{wins}W · {losses}L</span>
        </dd>
      </div>
      {players.map(({ name, elo, matchCount }) => (
        <div key={name} className="relative min-h-11">
          <dt className="text-sm text-muted">
            {/* Wide enough for a thumb: the link covers the rating below it too. */}
            <Link to={detailsLink(name)} className="font-medium text-accent hover:underline after:absolute after:inset-0">
              <PlayerLabel name={name} />
            </Link>
          </dt>
          <dd>
            <span className="font-semibold">{Math.round(elo)}</span>{' '}
            <span className="text-sm text-muted whitespace-nowrap">{matchCount} matches</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}
