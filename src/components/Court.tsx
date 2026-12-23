import type { PlayerName } from '../engine/types'

interface CourtPlayer {
  name: PlayerName
  elo: number
  /** What the match did to the rating. */
  eloDelta?: number
  /** For teams that have not played yet, where there is no change to show. */
  matchCount?: number
}

export interface CourtSide {
  label: string
  won?: boolean
  players: CourtPlayer[]
  totalElo: number
  winProbability: number
  /** A last line, under the players. */
  note?: string
}

function Side({ side, right }: { side: CourtSide; right?: boolean }) {
  return (
    <div className={`min-w-0 px-4 pt-2.5 pb-3 ${right ? 'text-right' : ''} ${side.won ? 'bg-ball' : ''}`}>
      <div className="text-sm font-bold">{side.label}</div>
      <div className="text-2xl leading-tight font-extrabold">{Math.round(side.totalElo)}</div>
      <div className="text-xs">{(side.winProbability * 100).toFixed(1)}% to win</div>
      <ul className="mt-2.5 space-y-1.5">
        {side.players.map(({ name, elo, eloDelta, matchCount }) => (
          <li key={name} className="leading-tight">
            <div className="font-bold">{name}</div>
            <div className="text-sm">
              {Math.round(elo)}
              {eloDelta !== undefined && (
                <span className={`font-bold ${eloDelta >= 0 ? 'text-up' : 'text-down'}`}>
                  {' '}{eloDelta >= 0 ? '+' : ''}{eloDelta.toFixed(1)}
                </span>
              )}
              {matchCount !== undefined && ` · ${matchCount} matches`}
            </div>
          </li>
        ))}
      </ul>
      {side.note && <div className="mt-2.5 text-sm">{side.note}</div>}
    </div>
  )
}

/** Two teams facing each other across the net. The side that won is yellow. */
export function Court({ left, right }: { left: CourtSide; right: CourtSide }) {
  return (
    <div className="relative grid h-full grid-cols-2 overflow-hidden bg-white md:rounded-2xl">
      <Side side={left} />
      <Side side={right} right />
      {/* The net from above. */}
      <svg viewBox="0 0 48 48" aria-hidden="true" className="absolute top-3.5 left-1/2 size-12 -translate-x-1/2 stroke-ink">
        <circle cx="24" cy="24" r="21.5" className="fill-white" strokeWidth="4" />
        <path d="M10 8.5v31M17 4v40M24 3v42M31 4v40M38 8.5v31M8.5 10h31M4 17h40M3 24h42M4 31h40M8.5 38h31" strokeWidth="1" />
      </svg>
    </div>
  )
}
