import { ratingPoints, reached, valueAt, type Point, type Shared } from './trace'
import type { PlayerWrapped } from './wrapped'

const path = (points: Point[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('')

/**
 * Someone's rating at each match, `drawn` of it there so far, with its first, last and highest written by it.
 * `dayText` is how the day of the highest is written. With `lit`, that year's stretch is in blue, and the years are written under it.
 * `second` is another line on the same scale, in blue.
 */
export function RatingLine({ ratings, drawn, dayText, lit, shared, second }: {
  ratings: PlayerWrapped['ratings']; drawn: number; dayText: (day: string) => string; lit?: string
  shared?: Shared; second?: { points: Point[]; elo: number; name: string; drawn: number }
}) {
  const elos = ratings.map((r) => r.elo)
  const last = elos.length - 1
  const high = Math.max(...elos)
  const top = elos.indexOf(high)
  const points = ratingPoints(elos, shared)
  const at = reached(points)
  const x = (i: number) => points[i][0], y = (i: number) => points[i][1]

  // The first rating is written on the side the line leaves free, and not where it would run into the highest.
  const early = elos.slice(0, 1 + Math.ceil(last / 3))
  const startAbove = early.reduce((sum, elo) => sum + elo, 0) / early.length < elos[0]
  // The two last ratings are written on the far sides of the lines, if those end close together.
  const [endX, endY] = second?.points.at(-1) ?? [0, 0]
  const under = endY >= y(last)
  const close = !!second && Math.abs(endY - y(last)) < 48
  // A highest that is about the first or the last says nothing new.
  const showTop = high - elos[0] >= 2 && high - elos[last] >= 2 && !close
  const showStart = !showTop || !startAbove || x(top) > 110
  const topAnchor = x(top) < 50 ? 'start' : x(top) > 262 ? 'end' : 'middle'
  // The last is written above a line that rises to it, and under one that falls. The highest is always above.
  const endAbove = close ? under : !showTop && valueAt(elos, points.map(([px]) => px), x(last) - 40) <= elos[last]
  // Room for the numbers above and below the line, and no more.
  const heights = [...points, ...second?.points ?? []].map(([, py]) => py)
  const bottom = Math.max(...heights) + 26
  const from = Math.min(...heights) - 30, to = bottom + (lit ? 18 : 0)

  // Where the lit year begins. The line up to there is in the main colour.
  const turn = lit ? ratings.findIndex((r) => r.day.startsWith(`${lit}-`)) : -1
  const split = turn < 0 ? last : turn
  const share = (start: number, end: number) => (end > start ? Math.min(1, Math.max(0, (drawn - start) / (end - start))) : 1)

  const late = (i: number) => `rating-late ${drawn >= at[i] ? '' : 'rating-hidden'}`
  const line = { pathLength: 1, strokeDasharray: 1, fill: 'none', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return (
    <svg viewBox={`0 ${from} 312 ${to - from}`} className="mt-4 w-full overflow-visible" role="img"
      aria-label={`Started at ${Math.round(elos[0])}, highest ${Math.round(high)}, ${dayText(ratings[top].day)}, now ${Math.round(elos[last])}${second ? `, and ${Math.round(second.elo)} ${second.name}` : ''}`}>
      <path {...line} d={path(points.slice(0, split + 1))} strokeDashoffset={1 - share(0, at[split])} stroke="var(--color-fg)" />
      {turn >= 0 && drawn > at[turn] && (
        <path {...line} d={path(points.slice(turn))} strokeDashoffset={1 - share(at[turn], 1)} stroke="var(--color-accent)" />
      )}
      {second && second.drawn > 0 && (
        <path {...line} d={path(second.points)} strokeDashoffset={1 - second.drawn} stroke="var(--color-accent)" />
      )}
      <g fill="var(--color-muted)" fontSize="13">
        {showStart && <text x={Math.max(2, x(0) - 4)} y={y(0) + (startAbove ? -12 : 21)}>{Math.round(elos[0])}</text>}
        {showTop && (
          <g className={late(top)}>
            <circle cx={x(top)} cy={y(top)} r="3.5" fill={turn >= 0 && top >= turn ? 'var(--color-accent)' : 'var(--color-fg)'} />
            <text x={x(top)} y={y(top) - 12} textAnchor={topAnchor}>
              <tspan fill="var(--color-fg)" fontWeight="600">{Math.round(high)}</tspan> {dayText(ratings[top].day)}
            </text>
          </g>
        )}
        {turn > 0 && (
          <>
            <text x="2" y={bottom + 14}>{ratings[0].day.slice(0, 4)}</text>
            <text x={Math.min(x(turn), 281)} y={bottom + 14} fill="var(--color-accent)" className={late(turn)}>{lit}</text>
          </>
        )}
      </g>
      <g className={late(last)}>
        <circle cx={x(last)} cy={y(last)} r="5" fill={second ? 'var(--color-fg)' : 'var(--color-accent)'} />
        <text x="311" y={y(last) + (endAbove ? -12 : 21)} textAnchor="end" fill="var(--color-fg)" fontSize="13" fontWeight="600">
          {Math.round(elos[last])}
        </text>
      </g>
      {second && (
        <g className={`rating-late ${second.drawn === 1 ? '' : 'rating-hidden'}`} fontSize="13">
          <circle cx={endX} cy={endY} r="5" fill="var(--color-accent)" />
          <text x={endX < 110 ? endX - 4 : endX + 5} y={endY + (under ? 21 : -12)} textAnchor={endX < 110 ? 'start' : 'end'} fill="var(--color-muted)">
            <tspan fill="var(--color-accent)" fontWeight="600">{Math.round(second.elo)}</tspan> {second.name}
          </text>
        </g>
      )}
    </svg>
  )
}
