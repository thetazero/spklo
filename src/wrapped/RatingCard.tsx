import { Card } from './parts'
import { RatingLine } from './RatingLine'
import { ratingPoints, reached, valueAt } from './trace'
import { useDrawn } from './useDrawn'
import { fell, type PlayerWrapped, type Variant } from './wrapped'

/** `2026-09-07` as "Sep 7". */
const shortDay = (day: string) =>
  new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)))
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** A rating up this much leads with that, for someone without a place to show. */
const GAIN_MIN = 5

const HOW = {
  left: { start: 'Left-handed', name: 'left-handed' },
  injured: { start: 'Injured', name: 'injured' },
}

/** With `variant`, how they do left-handed or injured comes in after it, on the same scale. */
export function RatingCard({ ratings: played, year, place, variant }: {
  ratings: PlayerWrapped['ratings']; year: string; place: string | null; variant?: (Variant & { place: string | null }) | null
}) {
  const both = useDrawn(variant ? 2 : 1)
  const drawn = Math.min(1, both)
  const matches = variant ? 1 + Math.max(...variant.at, ...variant.usualAt) : played.length
  // The usual rating holds after the last match with it, so its line goes on to the end.
  const holds = variant && variant.usualAt.at(-1)! < matches - 1
  const ratings = holds ? [...played, played.at(-1)!] : played
  const elos = ratings.map((r) => r.elo)
  const other = variant?.ratings.map((r) => r.elo) ?? []
  const shared = variant ? { elos: [...elos, ...other], at: holds ? [...variant.usualAt, matches - 1] : variant.usualAt, matches } : undefined
  const [first, now] = [elos[0], elos.at(-1)!].map(Math.round)
  const gain = !place && now - first >= GAIN_MIN
  // It may dip on the way, and a gain does not go below nothing.
  const shown = (elo: number) => (gain ? `+${Math.max(0, Math.round(elo) - first)}` : `${Math.round(elo)}`)
  return (
    // Read out as the finished card: only the hidden number changes.
    <Card label={`Your rating over ${year}`} text={shown(Math.max(...elos))} big={(
      <>
        <span aria-hidden="true" className="tabular-nums">{shown(valueAt(elos, reached(ratingPoints(elos, shared)), drawn))}</span>
        <span className="sr-only">{shown(now)}</span>
      </>
    )}>
      {place && <p>{place} overall</p>}
      <RatingLine ratings={ratings} drawn={drawn} dayText={shortDay} shared={shared} second={variant && shared && {
        points: ratingPoints(other, { ...shared, at: variant.at }), elo: other.at(-1)!, name: HOW[variant.how].name, drawn: both - drawn,
      } || undefined} />
      {variant?.place && (
        <p className={`mt-4 text-base rating-late ${both === 2 ? '' : 'rating-hidden'}`}>{HOW[variant.how].start}, you're {variant.place} overall.</p>
      )}
      {fell(ratings) && (
        <p className={`mt-4 text-base text-muted rating-late ${drawn === 1 ? '' : 'rating-hidden'}`}>You'll get them in {Number(year) + 1}.</p>
      )}
    </Card>
  )
}
