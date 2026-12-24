import type { History } from '../engine/history'
import { useVariants } from '../data/variants'
import type { PlayerName } from '../engine/types'
import { PlayerLabel } from './PlayerLabel'

interface PlayerSelectorProps {
  history: History
  selectedPlayers: PlayerName[]
  onPlayerSelect: (player: PlayerName, shiftKey: boolean) => void
  /** Past this many, the rest cannot be picked. */
  maxPlayers?: number
}

const REGULARS = 12

export function PlayerSelector({ history, selectedPlayers, onPlayerSelect, maxPlayers = Infinity }: PlayerSelectorProps) {
  const isFull = selectedPlayers.length >= maxPlayers

  const { person, label } = useVariants()

  // The people most likely to be there come first, and someone's variants stay with them. Both groups are by name.
  const byMatches = history.getPlayers().sort((a, b) => history.getMatchCount(b) - history.getMatchCount(a))
  const regulars = new Set(byMatches.filter(player => person(player) === player).slice(0, REGULARS))
  const inGroup = (regular: boolean) => byMatches
    .filter(player => regulars.has(person(player)) === regular)
    .sort((a, b) => (label(a) < label(b) ? -1 : 1))
  const groups = [
    { name: 'Regulars', players: inGroup(true) },
    { name: 'Everyone else', players: inGroup(false) },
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
                    <PlayerLabel name={player} />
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
