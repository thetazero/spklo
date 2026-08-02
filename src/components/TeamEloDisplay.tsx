interface Player {
  name: string
  elo: number
  eloDelta?: number
}

interface TeamEloDisplayProps {
  players: Player[]
  showTotal?: boolean
  /** One player per line instead of the inline "total = a + b" form. Used on narrow screens. */
  stacked?: boolean
}

export function TeamEloDisplay({
  players,
  showTotal = true,
  stacked = false
}: TeamEloDisplayProps) {
  const totalElo = players.reduce((sum, p) => sum + p.elo, 0)

  const deltaClass = (delta: number) =>
    delta >= 0 ? 'text-green-400 font-semibold' : 'text-red-400 font-semibold'

  const formatDelta = (delta: number) => `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`

  if (stacked) {
    return (
      <div className="text-sm">
        {showTotal && (
          <div className="font-bold text-lg text-gray-100 mb-1">{totalElo.toFixed(0)}</div>
        )}
        <div className="space-y-0.5">
          {players.map((player) => (
            <div key={player.name} className="flex justify-between gap-2">
              <span className="font-medium text-gray-100 truncate">{player.name}</span>
              <span className="text-gray-400 shrink-0">
                {Math.round(player.elo)}
                {player.eloDelta !== undefined && (
                  <span className={deltaClass(player.eloDelta)}>
                    {' '}{formatDelta(player.eloDelta)}
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="text-sm">
      {showTotal && (
        <>
          <span className="font-bold text-lg text-gray-100">{totalElo.toFixed(0)}</span>
          <span className="text-gray-400"> = </span>
        </>
      )}
      {players.map((player, index) => (
        <span key={player.name}>
          <span className="font-medium text-gray-100">{player.name}</span>
          <span className="text-gray-400"> ({Math.round(player.elo)}</span>
          {player.eloDelta !== undefined && (
            <span className={deltaClass(player.eloDelta)}>
              {formatDelta(player.eloDelta)}
            </span>
          )}
          <span className="text-gray-400">)</span>
          {index < players.length - 1 && <span className="text-gray-400"> + </span>}
        </span>
      ))}
    </div>
  )
}
