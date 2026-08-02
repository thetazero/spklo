import type { PlayerName } from '../engine/types'

interface PlayerInfo {
  name: PlayerName
  elo: number
  matchCount: number
}

interface TeamCardProps {
  player1: PlayerInfo
  player2: PlayerInfo
  pairMatchCount: number
  // Omitted where no match history is available (e.g. hypothetical matchups).
  wins?: number
  losses?: number
  totalElo: number
}

export function TeamCard({
  player1,
  player2,
  pairMatchCount,
  wins,
  losses,
  totalElo
}: TeamCardProps) {
  return (
    <div className="bg-gray-900 rounded-lg p-4 sm:p-6">
      {/* On mobile this is a 2x2 grid: the two team-level stats on top, the two
          players below. On sm+ it flattens back to a single row. */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6">
        <div className="text-center min-w-0 order-1">
          <div className="text-gray-400 text-xs sm:text-sm mb-1">Team ELO</div>
          <div className="text-2xl sm:text-3xl font-bold text-blue-400">
            {Math.round(totalElo)}
          </div>
        </div>

        <div className="text-center min-w-0 order-3 sm:order-2">
          <div className="text-gray-400 text-xs sm:text-sm mb-1 truncate">{player1.name}</div>
          <div className="text-lg sm:text-xl font-semibold text-gray-100">
            {Math.round(player1.elo)}
          </div>
          <div className="text-xs text-gray-400">
            {player1.matchCount} matches
          </div>
        </div>

        <div className="text-center min-w-0 order-4 sm:order-3">
          <div className="text-gray-400 text-xs sm:text-sm mb-1 truncate">{player2.name}</div>
          <div className="text-lg sm:text-xl font-semibold text-gray-100">
            {Math.round(player2.elo)}
          </div>
          <div className="text-xs text-gray-400">
            {player2.matchCount} matches
          </div>
        </div>

        <div className="text-center min-w-0 order-2 sm:order-4">
          <div className="text-gray-400 text-xs sm:text-sm mb-1">Matches together</div>
          <div className="text-lg sm:text-xl font-semibold text-gray-100">

            {pairMatchCount}
          </div>
          {wins !== undefined && losses !== undefined && (
            <div className="text-xs">
              <span className="text-green-400">{wins}W</span>
              <span className="text-gray-500"> · </span>
              <span className="text-red-400">{losses}L</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
