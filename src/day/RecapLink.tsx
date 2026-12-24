import { Link } from 'react-router-dom'
import { formatDay } from '../data/day'
import type { PlayedMatch } from '../data/load'
import { playedDays } from './summary'

/** The way to a day's card. `quiet` is for beside a heading that repeats for every day. */
export function RecapLink({ day, quiet = false }: { day: string; quiet?: boolean }) {
  return (
    <Link
      to={`/day/${day}`}
      aria-label={`Recap of ${formatDay(day)}`}
      className={`flex min-h-11 shrink-0 items-center font-medium text-accent ${quiet ? 'px-3' : 'rounded-lg bg-fill px-4'}`}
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
