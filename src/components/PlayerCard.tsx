import type { PlayerName } from '../engine/types'

interface PlayerCardProps {
  player: PlayerName
  elo: number
  matchCount: number
  wins: number
  losses: number
  /** 1-sigma posterior uncertainty, if the model has one (WHR does, Elo doesn't). */
  eloStdev?: number
}

export function PlayerCard({ player, elo, matchCount, wins, losses, eloStdev = 0 }: PlayerCardProps) {
  return (
    <div className="bg-gray-900 rounded-lg p-4 sm:p-6">
      <div className="grid grid-cols-3 gap-3 sm:gap-6">
        <div className="text-center min-w-0">
          <div className="text-gray-400 text-xs sm:text-sm mb-1">Player</div>
          <div className="text-lg sm:text-2xl font-bold text-gray-100 truncate">{player}</div>
        </div>

        <div className="text-center min-w-0">
          <div className="text-gray-400 text-xs sm:text-sm mb-1">ELO</div>
          <div className="text-2xl sm:text-3xl font-bold text-blue-400">
            {Math.round(elo)}
            {eloStdev > 0 && (
              <span className="text-base font-normal text-gray-500"> ±{Math.round(eloStdev)}</span>
            )}
          </div>
        </div>

        <div className="text-center min-w-0">
          <div className="text-gray-400 text-xs sm:text-sm mb-1">Matches</div>
          <div className="text-lg sm:text-xl font-semibold text-gray-100">
            {matchCount}
          </div>
          <div className="text-xs">
            <span className="text-green-400">{wins}W</span>
            <span className="text-gray-500"> · </span>
            <span className="text-red-400">{losses}L</span>
          </div>
        </div>
      </div>
    </div>
  )
}
