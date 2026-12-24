import { useEffect, useState } from 'react'
import { Card } from './parts'
import { reached, valueAt, type Point } from './trace'
import type { PlayerWrapped } from './wrapped'

type Ratings = PlayerWrapped['ratings']

/** `2026-09-07` as "Sep 7". */
const shortDay = (day: string) =>
  new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)))
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** A rating down this much over the year gets a kind word. */
const FELL_MIN = 10

/** The line waits for the card to come in. */
const ENTER_MS = 350
const DRAW_MS = 1600

/** How much of the line is drawn, from 0 to 1: slow at both ends. The line, the number and the labels all go by it. */
function useDrawn(): number {
  const [drawn, setDrawn] = useState(() => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 1 : 0))
  const done = drawn === 1
  useEffect(() => {
    if (done) return
    let start: number | undefined
    const step = (now: number) => {
      start ??= now + ENTER_MS
      const t = Math.min(1, Math.max(0, (now - start) / DRAW_MS))
      setDrawn(t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    let frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [done])
  return drawn
}

export function RatingCard({ ratings, year, place }: { ratings: Ratings; year: string; place: string | null }) {
  const drawn = useDrawn()
  const elos = ratings.map((r) => r.elo)
  const last = elos.length - 1
  const low = Math.min(...elos), high = Math.max(...elos)
  const top = elos.indexOf(high)
  // A year that hardly moved is drawn nearly flat.
  const span = Math.max(high - low, 25)
  const x = (i: number) => 6 + (i / Math.max(last, 1)) * 300
  const y = (elo: number) => 138 - ((elo - low) / span) * 106
  const points = elos.map((elo, i): Point => [x(i), y(elo)])
  const at = reached(points)

  // The first rating is written on the side the line leaves free, and not where it would run into the highest.
  const early = elos.slice(0, 1 + Math.ceil(last / 3))
  const startAbove = early.reduce((sum, elo) => sum + elo, 0) / early.length < elos[0]
  // A highest that is about the first or the last says nothing new.
  const showTop = high - elos[0] >= 2 && high - elos[last] >= 2
  const showStart = !showTop || !startAbove || x(top) > 110
  const topAnchor = x(top) < 50 ? 'start' : x(top) > 262 ? 'end' : 'middle'
  // The last is written above a line that rises to it, and under one that falls. The highest is always above.
  const endAbove = !showTop && valueAt(elos, elos.map((_, i) => x(i)), x(last) - 40) <= elos[last]
  // Room for the numbers above and below the line, and no more.
  const from = y(high) - 30, to = y(low) + 26

  // Of the numbers as shown.
  const [first, now] = [elos[0], elos[last]].map(Math.round)
  const late = (share: number) => `rating-late ${drawn >= share ? '' : 'rating-hidden'}`
  return (
    // Read out as the finished card: only the hidden number changes.
    <Card label={`Your rating over ${year}`} big={(
      <>
        <span aria-hidden="true" className="tabular-nums">{Math.round(valueAt(elos, at, drawn))}</span>
        <span className="sr-only">{now}</span>
      </>
    )}>
      {place && <p>{place} overall</p>}
      <svg viewBox={`0 ${from} 312 ${to - from}`} className="mt-4 w-full overflow-visible" role="img"
        aria-label={`Started at ${first}, highest ${Math.round(high)} on ${shortDay(ratings[top].day)}, now ${now}`}>
        <path
          pathLength={1} strokeDasharray={1} strokeDashoffset={1 - drawn}
          d={points.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(2)} ${py.toFixed(2)}`).join('')}
          fill="none" stroke="var(--color-fg)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
        />
        <g fill="var(--color-muted)" fontSize="13">
          {showStart && <text x="2" y={y(elos[0]) + (startAbove ? -12 : 21)}>{first}</text>}
          {showTop && (
            <g className={late(at[top])}>
              <circle cx={x(top)} cy={y(high)} r="3.5" fill="var(--color-fg)" />
              <text x={x(top)} y={y(high) - 12} textAnchor={topAnchor}>
                <tspan fill="var(--color-fg)" fontWeight="600">{Math.round(high)}</tspan> {shortDay(ratings[top].day)}
              </text>
            </g>
          )}
        </g>
        <g className={late(1)}>
          <circle cx={x(last)} cy={y(elos[last])} r="5" fill="var(--color-accent)" />
          <text x="311" y={y(elos[last]) + (endAbove ? -12 : 21)} textAnchor="end" fill="var(--color-fg)" fontSize="13" fontWeight="600">
            {now}
          </text>
        </g>
      </svg>
      {first - now >= FELL_MIN && <p className={`mt-4 text-base text-muted ${late(1)}`}>You'll get them in {Number(year) + 1}.</p>}
    </Card>
  )
}
