import type { Engine } from '../engine/main'
import type { PlayerName } from '../engine/types'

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
          <h2 className="mb-2 text-sm font-medium text-muted">{name}</h2>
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
                    className="min-h-11 rounded-lg bg-fill px-3.5 py-1 text-left leading-tight disabled:cursor-not-allowed disabled:text-muted disabled:opacity-60 aria-pressed:bg-accent aria-pressed:text-on-accent"
                  >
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
