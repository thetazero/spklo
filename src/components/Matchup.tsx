import type { PlayerName } from '../engine/types'
import { PlayerLabel } from './PlayerLabel'

interface SidePlayer {
  name: PlayerName
  elo: number
  matchCount: number
}

export interface MatchupSide {
  label: string
  players: SidePlayer[]
  totalElo: number
  winProbability: number
  /** A last line, under the players. */
  note?: string
}

function Side({ side }: { side: MatchupSide }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted">{side.label}</div>
      <ul className="mt-1 space-y-1.5">
        {side.players.map(({ name, elo, matchCount }) => (
          <li key={name} className="leading-tight">
            <div><PlayerLabel name={name} /></div>
            <div className="text-sm text-muted">
              {Math.round(elo)} · {matchCount} matches
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-2 text-xs leading-normal text-muted">
        <div>Team ELO {Math.round(side.totalElo)}</div>
        <div>{(side.winProbability * 100).toFixed(1)}% to win</div>
        {side.note && <div>{side.note}</div>}
      </div>
    </div>
  )
}

/** Two teams that could play, side by side. */
export function Matchup({ left, right }: { left: MatchupSide; right: MatchupSide }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <Side side={left} />
      <Side side={right} />
    </div>
  )
}
