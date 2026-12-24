import { Card } from './parts'
import { RatingLine } from './RatingLine'
import { ratingPoints, reached, valueAt } from './trace'
import { useDrawn } from './useDrawn'
import { fell, type PlayerWrapped } from './wrapped'

/** `2026-09-07` as "Sep 7". */
const shortDay = (day: string) =>
  new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)))
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** A rating up this much leads with that, for someone without a place to show. */
const GAIN_MIN = 5

export function RatingCard({ ratings, year, place }: { ratings: PlayerWrapped['ratings']; year: string; place: string | null }) {
  const drawn = useDrawn()
  const elos = ratings.map((r) => r.elo)
  const [first, now] = [elos[0], elos.at(-1)!].map(Math.round)
  const gain = !place && now - first >= GAIN_MIN
  // It may dip on the way, and a gain does not go below nothing.
  const shown = (elo: number) => (gain ? `+${Math.max(0, Math.round(elo) - first)}` : `${Math.round(elo)}`)
  return (
    // Read out as the finished card: only the hidden number changes.
    <Card label={`Your rating over ${year}`} text={shown(Math.max(...elos))} big={(
      <>
        <span aria-hidden="true" className="tabular-nums">{shown(valueAt(elos, reached(ratingPoints(elos)), drawn))}</span>
        <span className="sr-only">{shown(now)}</span>
      </>
    )}>
      {place && <p>{place} overall</p>}
      <RatingLine ratings={ratings} drawn={drawn} dayText={shortDay} />
      {fell(ratings) && (
        <p className={`mt-4 text-base text-muted rating-late ${drawn === 1 ? '' : 'rating-hidden'}`}>You'll get them in {Number(year) + 1}.</p>
      )}
    </Card>
  )
}
