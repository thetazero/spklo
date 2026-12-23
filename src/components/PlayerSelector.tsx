import type { Engine } from '../engine/main'
import type { PlayerName } from '../engine/types'
import { Ball } from './Ball'

interface PlayerSelectorProps {
  engine: Engine
  selectedPlayers: PlayerName[]
  onPlayerSelect: (player: PlayerName, shiftKey: boolean) => void
  /** Past this many, the rest cannot be picked. */
  maxPlayers?: number
}

const REGULARS = 12

export function PlayerSelector({ engine, selectedPlayers, onPlayerSelect, maxPlayers = Infinity }: PlayerSelectorProps) {
  const isFull = selectedPlayers.length >= maxPlayers

  // The people most likely to be there come first; both groups are by name.
  const byMatches = engine.getPlayers().sort((a, b) => engine.getMatchCount(b) - engine.getMatchCount(a))
  const groups = [
    { name: 'Regulars', players: byMatches.slice(0, REGULARS).sort() },
    { name: 'Everyone else', players: byMatches.slice(REGULARS).sort() },
  ].filter(group => group.players.length > 0)

  return (
    <div className="space-y-5">
      {groups.map(({ name, players }) => (
        <section key={name}>
          <h2 className="mb-2 font-bold">{name}</h2>
          <ul className="flex flex-wrap gap-2">
            {players.map((player) => {
              const isSelected = selectedPlayers.includes(player)
              return (
                <li key={player}>
                  <button
                    data-player={player}
                    aria-pressed={isSelected}
                    onClick={(e) => onPlayerSelect(player, e.shiftKey)}
                    disabled={!isSelected && isFull}
                    className="flex min-h-11 items-center gap-2 rounded-full border-2 border-ink bg-white py-1 pr-4 pl-3 text-left leading-tight font-semibold not-aria-pressed:hover:bg-ball disabled:pointer-events-none disabled:border-line disabled:text-soft aria-pressed:bg-ink aria-pressed:text-white"
                  >
                    {/* The empty ring is where the ball goes, so picking someone never moves the others. */}
                    {isSelected
                      ? <Ball className="size-4" />
                      : <span aria-hidden="true" className="size-4 shrink-0 rounded-full border-2 border-current opacity-50" />}
                    {player}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
