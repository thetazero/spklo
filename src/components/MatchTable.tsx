import { useState } from 'react'
import type { MatchAnalysis } from '../engine/main'
import type { PlayerName } from '../engine/types'
import { TeamEloDisplay } from './TeamEloDisplay'

interface MatchTableProps {
  matches: MatchAnalysis[]
  selectedPlayers?: PlayerName[]
}

const MATCHES_PER_PAGE = 20

export function MatchTable({ matches, selectedPlayers = [] }: MatchTableProps) {
  const [currentPage, setCurrentPage] = useState(0)

  // Reverse order to show newest first
  const reversedMatches = [...matches].reverse()
  const totalPages = Math.ceil(reversedMatches.length / MATCHES_PER_PAGE)
  const startIdx = currentPage * MATCHES_PER_PAGE
  const endIdx = startIdx + MATCHES_PER_PAGE
  const currentMatches = reversedMatches.slice(startIdx, endIdx)

  const getPlayerElo = (player: PlayerName, analysis: MatchAnalysis): number => {
    return analysis.beforeElos[player] || 500
  }

  const formatPercent = (value: number): string => {
    return `${(value * 100).toFixed(1)}%`
  }

  // Check if selected players are in a team
  const isSelectedTeam = (team: Set<PlayerName>): boolean => {
    if (selectedPlayers.length === 0) return false
    if (selectedPlayers.length === 1) {
      return team.has(selectedPlayers[0])
    }
    // Two players selected - check if both are in the team
    return selectedPlayers.every(p => team.has(p))
  }

  // Determine column headers
  const hasSelectedPlayers = selectedPlayers.length > 0
  const teamAHeader = hasSelectedPlayers ? 'Team A' : 'Winning Team'
  const teamBHeader = hasSelectedPlayers ? 'Team B' : 'Losing Team'

  // Derive the display data once, then render it as a table on sm+ and as
  // stacked cards on narrow screens.
  const rows = currentMatches.map((analysis, idx) => {
    // Determine if we need to swap teams (selected players should be on left)
    const selectedOnWinSide = isSelectedTeam(analysis.winTeam)
    const selectedOnLoseSide = isSelectedTeam(analysis.loseTeam)
    const shouldSwap = hasSelectedPlayers && selectedOnLoseSide && !selectedOnWinSide

    // Team A (left column) and Team B (right column)
    const teamA = shouldSwap ? analysis.loseTeam : analysis.winTeam
    const teamB = shouldSwap ? analysis.winTeam : analysis.loseTeam

    const [teamA1, teamA2] = Array.from(teamA)
    const [teamB1, teamB2] = Array.from(teamB)

    // Win probability is always from winner's perspective, adjust if swapped
    const winProbability = shouldSwap ? 1 - analysis.expectedWinProbability : analysis.expectedWinProbability

    const a1EloDelta = analysis.eloChanges.get(teamA1);
    const a2EloDelta = analysis.eloChanges.get(teamA2);
    const b1EloDelta = analysis.eloChanges.get(teamB1);
    const b2EloDelta = analysis.eloChanges.get(teamB2);

    if (a1EloDelta === undefined || a2EloDelta === undefined || b1EloDelta === undefined || b2EloDelta === undefined) {
      console.log(analysis)
      throw new Error('Elo delta missing for a player');
    }

    return {
      key: startIdx + idx,
      teamAPlayers: [
        { name: teamA1, elo: getPlayerElo(teamA1, analysis), eloDelta: a1EloDelta },
        { name: teamA2, elo: getPlayerElo(teamA2, analysis), eloDelta: a2EloDelta }
      ],
      teamBPlayers: [
        { name: teamB1, elo: getPlayerElo(teamB1, analysis), eloDelta: b1EloDelta },
        { name: teamB2, elo: getPlayerElo(teamB2, analysis), eloDelta: b2EloDelta }
      ],
      winProbability,
      teamAWon: !shouldSwap
    }
  })

  return (
    <div className="w-full my-6 sm:my-8">
      {/* Mobile: one card per match */}
      <div className="space-y-3 sm:hidden">
        {rows.map((row) => (
          <div key={row.key} className="bg-gray-800 border border-gray-700 rounded-lg p-3">
            <div className="flex items-baseline justify-between gap-2 mb-1">
              <span className="text-xs uppercase tracking-wide text-gray-400">
                {teamAHeader}
                {row.teamAWon && <span className="ml-1 text-green-400 normal-case">won</span>}
              </span>
              <span className="text-xs text-gray-400">
                win {formatPercent(row.winProbability)}
              </span>
            </div>
            <TeamEloDisplay players={row.teamAPlayers} showTotal={true} stacked={true} />

            <div className="my-3 border-t border-gray-700" />

            <div className="text-xs uppercase tracking-wide text-gray-400 mb-1">
              {teamBHeader}
              {!row.teamAWon && <span className="ml-1 text-green-400 normal-case">won</span>}
            </div>
            <TeamEloDisplay players={row.teamBPlayers} showTotal={true} stacked={true} />
          </div>
        ))}
      </div>

      {/* sm+: full table */}
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-gray-700 text-gray-100">
              <th className="p-3 text-left font-semibold">{teamAHeader}</th>
              <th className="p-3 text-left font-semibold">{teamBHeader}</th>
              <th className="p-3 text-left font-semibold">Win Probability</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-b border-gray-700 hover:bg-gray-800">
                <td className="p-3">
                  <TeamEloDisplay players={row.teamAPlayers} showTotal={true} />
                </td>
                <td className="p-3">
                  <TeamEloDisplay players={row.teamBPlayers} showTotal={true} />
                </td>
                <td className="p-3 text-gray-100">{formatPercent(row.winProbability)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap justify-center items-center gap-2 sm:gap-4 mt-6 p-2 sm:p-4">
        <button
          onClick={() => setCurrentPage(currentPage - 1)}
          disabled={currentPage === 0}
          className="min-h-11 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed"
        >
          Previous
        </button>
        <span className="text-xs sm:text-sm text-gray-400 text-center">
          Page {currentPage + 1} of {totalPages}
          <span className="hidden sm:inline"> ({reversedMatches.length} matches)</span>
        </span>
        <button
          onClick={() => setCurrentPage(currentPage + 1)}
          disabled={currentPage >= totalPages - 1}
          className="min-h-11 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed"
        >
          Next
        </button>
      </div>
    </div>
  )
}
