import { useRef, useState } from 'react'
import { formatDay } from '../data/day'
import type { PlayedMatch } from '../data/load'
import { RecapLink } from '../day/RecapLink'
import type { PlayerName } from '../engine/types'
import { Button } from './Button'
import { MatchResult } from './MatchResult'

interface MatchTableProps {
  matches: PlayedMatch[]
  selectedPlayers?: PlayerName[]
}

const MATCHES_PER_PAGE = 20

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
          <div className="flex min-h-11 items-center gap-1 px-4 pt-4 text-sm md:px-0">
            <h3 className="font-semibold">
              {day.played ? <time dateTime={day.played}>{formatDay(day.played)}</time> : 'Date not recorded'}
            </h3>
            {day.played && <RecapLink day={day.played} quiet />}
          </div>
          <ol className="md:grid md:grid-cols-2 md:gap-x-10">
            {day.matches.map(({ key, match }) => (
              <li key={key} className="mx-4 border-b border-line py-3 md:mx-0">
                <MatchResult match={match} losersFirst={selectedLost(match)} />
              </li>
            ))}
          </ol>
        </section>
      ))}

      <div className="flex items-center justify-between gap-2 p-4 md:justify-center md:gap-6">
        <Button className="w-28" onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 0}>Previous</Button>
        <span className="text-center text-sm text-muted">
          <span className="block font-medium">Page {currentPage + 1} of {totalPages}</span>
          {reversedMatches.length} matches
        </span>
        <Button className="w-28" onClick={() => goToPage(currentPage + 1)} disabled={currentPage >= totalPages - 1}>Next</Button>
      </div>
    </div>
  )
}
