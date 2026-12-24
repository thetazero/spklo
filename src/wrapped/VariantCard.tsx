import { Card } from './parts'
import type { PlayerWrapped, Variant } from './wrapped'
import { count } from './count'

type Ratings = PlayerWrapped['ratings']

const HOW = {
  left: { start: 'Left-handed', short: 'left-handed' },
  injured: { start: 'Injured', short: 'injured' },
}

/** Where the last rating of each day goes: the day in milliseconds, and the rating. */
const byDay = (ratings: Ratings) =>
  [...new Map(ratings.map(({ day, elo }) => [Date.parse(day), elo]))]

/** How good someone is left-handed or injured, next to how they usually play. */
export function VariantCard({ usual, variant, place }: { usual: Ratings; variant: Variant; place: string | null }) {
  const { start, short } = HOW[variant.how]
  return (
    <Card label={place ? `${start}, you're` : `${start}, you played`} big={place ? `${place} overall` : count(variant.matches, 'game', 'games')}>
      <TwoLines usual={usual} other={variant.ratings} short={short} />
      <p className="mt-4">Won {variant.wins} of {variant.matches}</p>
    </Card>
  )
}

function TwoLines({ usual, other, short }: { usual: Ratings; other: Ratings; short: string }) {
  const mine = byDay(usual), theirs = byDay(other)
  const days = [...mine, ...theirs].map(([day]) => day)
  const elos = [...mine, ...theirs].map(([, elo]) => elo)
  const first = Math.min(...days), end = Math.max(...days)
  const low = Math.min(...elos), high = Math.max(...elos)
  const x = (day: number) => 6 + ((day - first) / Math.max(end - first, 1)) * 300
  const y = (elo: number) => 134 - ((elo - low) / Math.max(high - low, 25)) * 106

  const now = mine.at(-1)![1]
  const [lastDay, last] = theirs.at(-1)!
  const gap = Math.abs(Math.round(now) - Math.round(last))
  // The usual rating holds after the last match with it, so its line goes on to the end.
  const line = (points: [number, number][]) =>
    points.map(([day, elo], i) => `${i ? 'L' : 'M'}${x(day).toFixed(1)} ${y(elo).toFixed(1)}`).join('')

  // The two last ratings are written on the far sides of the lines, and the gap between them where there is room.
  const above = now >= last
  const right = x(lastDay)
  const nearest = mine.filter(([day]) => day <= lastDay).at(-1)?.[1] ?? mine[0][1]
  const from = Math.min(y(nearest), y(last)) + 6, to = Math.max(y(nearest), y(last)) - 9
  const anchor = right < 60 ? 'start' : right > 250 ? 'end' : 'middle'

  return (
    <svg viewBox="0 0 312 162" className="w-full overflow-visible" role="img"
      aria-label={`Rated ${Math.round(now)} usually and ${Math.round(last)} ${short}, ${gap} apart`}>
      <path className="wrapped-line" pathLength={1} d={line([...mine, [end, now]])}
        fill="none" stroke="var(--color-fg)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {theirs.length > 1 && (
        <path className="wrapped-line" pathLength={1} d={line(theirs)}
          fill="none" stroke="var(--color-accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      )}
      <circle cx={right} cy={y(last)} r="5" fill="var(--color-accent)" />
      <g fill="var(--color-muted)" fontSize="13">
        <text x="306" y={y(now) + (above ? -12 : 22)} textAnchor="end">
          <tspan fill="var(--color-fg)" fontWeight="600">{Math.round(now)}</tspan> usual
        </text>
        <text x={Math.min(Math.max(right, 4), 306)} y={y(last) + (above ? 22 : -12)} textAnchor={anchor}>
          <tspan fill="var(--color-accent)" fontWeight="600">{Math.round(last)}</tspan> {short}
        </text>
        {to - from > 36 && (
          <>
            <path d={`M${right} ${from}V${to}`} stroke="var(--color-muted)" strokeDasharray="2 4" />
            <text x={right + (right > 100 ? -10 : 10)} y={(from + to) / 2 + 5} textAnchor={right > 100 ? 'end' : 'start'}>
              {gap} apart
            </text>
          </>
        )}
      </g>
    </svg>
  )
}
