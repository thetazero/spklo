import { Link } from 'react-router-dom'
import { formatDay } from '../data/day'
import type { PlayedMatch } from '../data/load'
import { playedDays } from './summary'

/** Beside a day's heading: the way to its card. */
export function RecapLink({ day }: { day: string }) {
  return (
    <Link
      to={`/day/${day}`}
      aria-label={`Recap of ${formatDay(day)}`}
      className="flex min-h-11 shrink-0 items-center rounded-lg bg-fill px-4 font-medium text-accent"
    >
      Recap
    </Link>
  )
}

/** The last day played, for the first page. */
export function LatestDay({ matches }: { matches: PlayedMatch[] }) {
  const day = playedDays(matches).at(-1)
  if (!day) return null
  const count = matches.filter((match) => match.played === day).length
  return (
    <section aria-label="Last day played" className="flex items-center justify-between gap-3 border-y border-line px-4 py-2 md:px-0">
      <p>
        <time dateTime={day} className="block font-medium">{formatDay(day)}</time>
        <span className="text-sm text-muted">{count} {count === 1 ? 'match' : 'matches'}</span>
      </p>
      <RecapLink day={day} />
    </section>
  )
}
