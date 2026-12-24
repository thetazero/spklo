import { useId, useState } from 'react'
import type { PlayedMatch } from '../data/load'
import type { PlayerName } from '../engine/types'

interface Side {
  won: boolean
  players: { name: PlayerName; elo: number; eloDelta: number }[]
  winProbability: number
}

function toSide(match: PlayedMatch, won: boolean): Side {
  const players = [...(won ? match.winTeam : match.loseTeam)].map((name) => {
    const eloDelta = match.eloChanges.get(name)
    if (eloDelta === undefined) throw new Error(`No rating change for ${name}`)
    return { name, elo: match.beforeElos[name] || 500, eloDelta }
  })
  return { won, players, winProbability: won ? match.expectedWinProbability : 1 - match.expectedWinProbability }
}

/** Breaks between the words and players, and only inside a name if it is wider than its column. */
function Names({ before, names, className = '' }: { before?: string; names: PlayerName[]; className?: string }) {
  return (
    <span className={`min-w-0 leading-snug ${className}`}>
      {names.map((name, i) => (
        <span key={name}>
          <span className="inline-block max-w-full">
            {i === 0 && before && <span className="text-muted">{before} </span>}
            {name}
            {i < names.length - 1 && ' +'}
          </span>{' '}
        </span>
      ))}
    </span>
  )
}

/** Who beat whom; the ratings behind it open under that. */
export function MatchRow({ match, selectedPlayers }: { match: PlayedMatch; selectedPlayers: PlayerName[] }) {
  const [isOpen, setIsOpen] = useState(false)
  const id = useId()
  // The winners go on the left, except that the selected players always do.
  const isSelected = selectedPlayers.length > 0
  const selectedLost = isSelected && selectedPlayers.every((name) => match.loseTeam.has(name))
  const left = toSide(match, !selectedLost)
  const right = toSide(match, selectedLost)
  const names = (side: Side) => side.players.map(({ name }) => name)
  const partners = names(left).filter((name) => !selectedPlayers.includes(name))
  const columns = !isSelected ? 'grid-cols-[1fr_1fr_1rem]'
    : partners.length > 0 ? 'grid-cols-[2.25rem_2fr_3fr_1rem]' : 'grid-cols-[2.25rem_1fr_1rem]'

  return (
    <li className="border-b border-line">
      <button
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        onClick={() => setIsOpen(!isOpen)}
        className={`grid min-h-12 w-full items-center gap-x-2 px-4 py-2 text-left text-[0.9375rem] md:gap-x-3 md:px-0 md:text-base ${columns}`}
      >
        {/* The page already says who is selected, so their rows say how it went, and who else was there. */}
        {isSelected ? (
          <>
            <span className={left.won ? 'font-semibold' : 'text-muted'}>{left.won ? 'Won' : 'Lost'}</span>
            {partners.length > 0 && <Names before="with" names={partners} />}
            <Names before="vs" names={names(right)} />
          </>
        ) : (
          <>
            <Names names={names(left)} className="font-semibold" />
            <span className="sr-only">beat</span>
            <Names names={names(right)} className="text-muted" />
          </>
        )}
        <svg viewBox="0 0 16 16" aria-hidden="true" className={`size-4 text-muted ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="m4 6 4 4 4-4" />
        </svg>
      </button>
      {isOpen && (
        <div id={id} className="grid max-w-xs gap-4 px-4 pt-1 pb-4 text-sm md:px-0">
          <Ratings side={left} />
          <Ratings side={right} />
        </div>
      )}
    </li>
  )
}

function Ratings({ side }: { side: Side }) {
  const total = side.players.reduce((sum, { elo }) => sum + elo, 0)
  return (
    <div>
      <p className="mb-1 text-muted">
        {side.won ? 'Won' : 'Lost'}, with a {(side.winProbability * 100).toFixed(1)}% chance to win
      </p>
      <dl className="grid grid-cols-[1fr_auto_auto] gap-x-4 gap-y-0.5">
        {side.players.map(({ name, elo, eloDelta }) => (
          <div key={name} className="col-span-3 grid grid-cols-subgrid">
            <dt className="min-w-0">{name}</dt>
            <dd className="text-right">{Math.round(elo)}</dd>
            <dd className={`w-12 text-right ${eloDelta >= 0 ? 'text-up' : 'text-down'}`}>{eloDelta >= 0 ? '+' : ''}{eloDelta.toFixed(1)}</dd>
          </div>
        ))}
        <div className="col-span-3 grid grid-cols-subgrid text-muted">
          <dt>Team ELO</dt>
          <dd className="text-right">{Math.round(total)}</dd>
          <dd className="w-12" />
        </div>
      </dl>
    </div>
  )
}
