import { useRef, useState } from 'react'
import { formatDay } from '../data/day'
import type { PlayedMatch } from '../data/load'
import type { PlayerName } from '../engine/types'
import { Court, type CourtSide } from './Court'

interface MatchTableProps {
  matches: PlayedMatch[]
  selectedPlayers?: PlayerName[]
}

const MATCHES_PER_PAGE = 20

function toSide(match: PlayedMatch, won: boolean): CourtSide {
  const players = Array.from(won ? match.winTeam : match.loseTeam).map((name) => {
    const eloDelta = match.eloChanges.get(name)
    if (eloDelta === undefined) {
      console.log(match)
      throw new Error('Elo delta missing for a player')
    }
    return { name, elo: match.beforeElos[name] || 500, eloDelta }
  })
  return {
    label: won ? 'Won' : 'Lost',
    won,
    players,
    totalElo: players.reduce((sum, p) => sum + p.elo, 0),
    winProbability: won ? match.expectedWinProbability : 1 - match.expectedWinProbability,
  }
}

export function MatchTable({ matches, selectedPlayers = [] }: MatchTableProps) {
  const [currentPage, setCurrentPage] = useState(0)
  const topRef = useRef<HTMLDivElement>(null)

  // Reverse order to show newest first
  const reversedMatches = [...matches].reverse()
  const totalPages = Math.ceil(reversedMatches.length / MATCHES_PER_PAGE)
  const startIdx = currentPage * MATCHES_PER_PAGE
  const endIdx = startIdx + MATCHES_PER_PAGE
  const currentMatches = reversedMatches.slice(startIdx, endIdx)

  const goToPage = (page: number) => {
    setCurrentPage(page)
    topRef.current?.scrollIntoView()
  }

  // The winners go on the left, except that the selected players always do.
  const selectedLost = (match: PlayedMatch): boolean =>
    selectedPlayers.length > 0 && selectedPlayers.every(p => match.loseTeam.has(p))

  // Matches in a row from the same day share one heading.
  const days: { played: string | null; matches: { key: number; match: PlayedMatch }[] }[] = []
  currentMatches.forEach((match, idx) => {
    if (days.at(-1)?.played !== match.played) days.push({ played: match.played, matches: [] })
    days.at(-1)!.matches.push({ key: startIdx + idx, match })
  })

  return (
    <div ref={topRef} className="md:scroll-mt-14">
      {days.map((day) => (
        <section key={day.matches[0].key}>
          <h3 className="px-4 pt-4 pb-2 font-bold md:px-0">
            {day.played ? <time dateTime={day.played}>{formatDay(day.played)}</time> : 'Date not recorded'}
          </h3>
          <ol className="grid gap-2 md:grid-cols-2 md:gap-4">
            {day.matches.map(({ key, match }) => {
              const winners = toSide(match, true)
              const losers = toSide(match, false)
              return (
                <li key={key}>
                  {selectedLost(match) ? <Court left={losers} right={winners} /> : <Court left={winners} right={losers} />}
                </li>
              )
            })}
          </ol>
        </section>
      ))}

      <div className="flex items-center justify-between gap-2 p-4 md:justify-center md:gap-6">
        <PageButton onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 0}>Previous</PageButton>
        <span className="text-center text-sm">
          <span className="block font-bold">Page {currentPage + 1} of {totalPages}</span>
          {reversedMatches.length} matches
        </span>
        <PageButton onClick={() => goToPage(currentPage + 1)} disabled={currentPage >= totalPages - 1}>Next</PageButton>
      </div>
    </div>
  )
}

function PageButton(props: { onClick: () => void; disabled: boolean; children: string }) {
  return (
    <button
      {...props}
      className="min-h-12 w-28 rounded-full bg-ink font-bold text-white hover:bg-soft disabled:cursor-not-allowed disabled:bg-line disabled:text-soft"
    />
  )
}
