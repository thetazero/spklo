import { Card } from './parts'
import { RatingLine } from './RatingLine'
import { ratingPoints, reached, valueAt } from './trace'
import { useDrawn } from './useDrawn'
import type { PlayerWrapped } from './wrapped'

/** `2026-09-07` as "Sep 7". */
const shortDay = (day: string) =>
  new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)))
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** A rating down this much over the year gets a kind word. */
const FELL_MIN = 10

export function RatingCard({ ratings, year, place }: { ratings: PlayerWrapped['ratings']; year: string; place: string | null }) {
  const drawn = useDrawn()
  const elos = ratings.map((r) => r.elo)
  // Of the numbers as shown.
  const [first, now] = [elos[0], elos.at(-1)!].map(Math.round)
  return (
    // Read out as the finished card: only the hidden number changes.
    <Card label={`Your rating over ${year}`} text={`${now}`} big={(
      <>
        <span aria-hidden="true" className="tabular-nums">{Math.round(valueAt(elos, reached(ratingPoints(elos)), drawn))}</span>
        <span className="sr-only">{now}</span>
      </>
    )}>
      {place && <p>{place} overall</p>}
      <RatingLine ratings={ratings} drawn={drawn} dayText={shortDay} />
      {first - now >= FELL_MIN && (
        <p className={`mt-4 text-base text-muted rating-late ${drawn === 1 ? '' : 'rating-hidden'}`}>You'll get them in {Number(year) + 1}.</p>
      )}
    </Card>
  )
}
