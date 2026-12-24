import { Link, useParams } from 'react-router-dom'
import { Page } from '../components/Page'
import { formatDay } from '../data/day'
import type { PlayedMatch } from '../data/load'
import { DayCard } from './DayCard'
import { playedDays, summarizeDay } from './summary'

/** `#/day/2026-12-23`, or `#/day` for the latest. */
export function DayPage({ matches }: { matches: PlayedMatch[] }) {
  const days = playedDays(matches)
  const day = useParams().day ?? days.at(-1)
  const summary = day ? summarizeDay(matches, day) : null
  const earlier = day && days.filter((other) => other < day).at(-1)
  const later = day && days.find((other) => other > day)
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

  return (
    <Page title={day ? formatDay(day) : 'Days'} intro={summary ? `${summary.matches.length} ${summary.matches.length === 1 ? 'match' : 'matches'}` : undefined}>
      {day && summary
        ? <DayCard key={day} day={day} summary={summary} still={still} />
        : <p className="px-4 text-muted md:px-0">No matches {day ? 'recorded for that day' : 'have a date yet'}.</p>}
      <nav aria-label="Other days" className="mt-2 flex max-w-md justify-between px-4 text-sm md:px-0">
        {earlier ? <DayLink day={earlier} /> : <span />}
        {later && <DayLink day={later} />}
      </nav>
    </Page>
  )
}

function DayLink({ day }: { day: string }) {
  return <Link to={`/day/${day}`} className="flex min-h-11 items-center font-medium text-accent">{formatDay(day)}</Link>
}
