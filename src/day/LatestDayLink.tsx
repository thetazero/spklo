import { Link } from 'react-router-dom'
import { formatDay } from '../data/day'
import type { PlayedMatch } from '../data/load'
import { playedDays } from './summary'

/** Above the matches: the way to the day cards. The other days are linked from the card. */
export function LatestDayLink({ matches }: { matches: PlayedMatch[] }) {
  const day = playedDays(matches).at(-1)
  if (!day) return null
  return (
    <Link to={`/day/${day}`} className="mb-4 flex min-h-11 items-center font-medium underline underline-offset-4">
      Replay {formatDay(day)}
    </Link>
  )
}
