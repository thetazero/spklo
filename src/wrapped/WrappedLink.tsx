import { Link } from 'react-router-dom'
import type { PlayedMatch } from '../data/load'
import type { PlayerName } from '../engine/types'
import { playerLink, wrappedLink } from './links'
import { latestWrappedYear, personOf, wrappedPeople } from './wrapped'

const look = 'flex min-h-11 shrink-0 items-center rounded-lg bg-fill px-4 font-medium text-accent'

/** For the first page, under the last day played. */
export function LatestWrapped({ matches }: { matches: PlayedMatch[] }) {
  const year = latestWrappedYear(matches)
  if (!year) return null
  return (
    <section aria-label="Wrapped" className="flex items-center justify-between gap-3 border-b border-line px-4 py-2 md:px-0">
      <p>
        <span className="block font-medium">{year} wrapped</span>
        <span className="text-sm text-muted">Everyone's year, and yours</span>
      </p>
      <Link to={wrappedLink(year)} aria-label={`${year} wrapped`} className={look}>Open</Link>
    </section>
  )
}

/** On a player's own page, if they have one. */
export function PlayerWrappedLink({ matches, name }: { matches: PlayedMatch[]; name: PlayerName }) {
  const year = latestWrappedYear(matches)
  const who = personOf(matches, name)
  if (!year || !wrappedPeople(matches, year).some((one) => one.name === who)) return null
  return <Link to={playerLink(year, who)} className={look}>{year} wrapped</Link>
}
