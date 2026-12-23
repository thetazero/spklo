import type { PlayerName } from '../engine/types'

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
    <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:gap-10">
      <div>
        <dt className="text-sm font-bold">Team ELO</dt>
        <dd className="text-3xl font-extrabold">{Math.round(totalElo)}</dd>
      </div>
      <div>
        <dt className="text-sm font-bold">Matches together</dt>
        <dd>
          <span className="text-3xl font-extrabold">{pairMatchCount}</span>{' '}
          <span className="font-medium whitespace-nowrap">{wins}W · {losses}L</span>
        </dd>
      </div>
      {players.map(({ name, elo, matchCount }) => (
        <div key={name}>
          <dt className="text-sm font-bold">{name}</dt>
          <dd>
            <span className="text-xl font-extrabold">{Math.round(elo)}</span>{' '}
            <span className="text-sm font-medium whitespace-nowrap">{matchCount} matches</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}
