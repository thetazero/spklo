import type { Line } from './drawings'
import { reached, traces, valueAt, type Point } from './trace'
import { dayName, monthName } from './words'

const path = (points: Point[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('')

/**
 * A rating from game to game, with its first, last and highest written by it. `drawn` is how much of it is there: up to 1,
 * and up to 2 with the second line, which is in blue. Over several years the lit one is in blue, with the years under it.
 */
export function RatingLine({ line, drawn: both }: { line: Line; drawn: number }) {
  const { second, year } = line
  const { first: { values, points }, second: other } = traces(line)
  const drawn = Math.min(1, both)
  const last = values.length - 1
  const high = Math.max(...values)
  const top = values.indexOf(high)
  const highDay = line.points[top].day
  const highText = highDay && (year ? monthName(highDay) : dayName(highDay, 'short'))
  const at = reached(points)
  const x = (i: number) => points[i][0], y = (i: number) => points[i][1]

  // The first rating is written on the side the line leaves free, and not where it would run into the highest.
  const early = values.slice(0, 1 + Math.ceil(last / 3))
  const startAbove = early.reduce((sum, value) => sum + value, 0) / early.length < values[0]
  // The two last ratings are written on the far sides of the lines, if those end close together.
  const [endX, endY] = other?.points.at(-1) ?? [0, 0]
  const under = endY >= y(last)
  const close = !!other && Math.abs(endY - y(last)) < 48
  // A highest that is about the first or the last says nothing new.
  const showTop = high - values[0] >= 2 && high - values[last] >= 2 && !close
  const showStart = !showTop || !startAbove || x(top) > 110
  // The last is written above a line that rises to it, and under one that falls. The highest is always above.
  const endAbove = close ? under : !showTop && valueAt(values, points.map(([px]) => px), x(last) - 40) <= values[last]
  // Room for the numbers above and below the line, and no more.
  const heights = [...points, ...other?.points ?? []].map(([, py]) => py)
  const bottom = Math.max(...heights) + 26
  const from = Math.min(...heights) - 30, to = bottom + (year ? 18 : 0)

  // Where the lit year begins. The line up to there is in the main colour.
  const turn = year ? line.points.findIndex((point) => point.day?.startsWith(`${year}-`)) : -1
  const split = turn < 0 ? last : turn
  const share = (start: number, end: number) => (end > start ? Math.min(1, Math.max(0, (drawn - start) / (end - start))) : 1)

  const late = (there: boolean) => `line-late ${there ? '' : 'line-hidden'}`
  const stroke = { pathLength: 1, strokeDasharray: 1, fill: 'none', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const said = [
    `Started at ${Math.round(values[0])}`, `highest ${Math.round(high)}`, highText, `now ${Math.round(values[last])}`,
    second && other && `and ${Math.round(other.values.at(-1)!)} ${second.how}`,
  ]
  return (
    <svg viewBox={`0 ${from} 312 ${to - from}`} className="w-full overflow-visible" role="img" aria-label={said.filter(Boolean).join(', ')}>
      <path {...stroke} d={path(points.slice(0, split + 1))} strokeDashoffset={1 - share(0, at[split])} stroke="var(--color-fg)" />
      {turn >= 0 && drawn > at[turn] && (
        <path {...stroke} d={path(points.slice(turn))} strokeDashoffset={1 - share(at[turn], 1)} stroke="var(--color-accent)" />
      )}
      {other && both > 1 && <path {...stroke} d={path(other.points)} strokeDashoffset={2 - both} stroke="var(--color-accent)" />}
      <g fill="var(--color-muted)" fontSize="13">
        {showStart && <text x={Math.max(2, x(0) - 4)} y={y(0) + (startAbove ? -12 : 21)}>{Math.round(values[0])}</text>}
        {showTop && (
          <g className={late(drawn >= at[top])}>
            <circle cx={x(top)} cy={y(top)} r="3.5" fill={turn >= 0 && top >= turn ? 'var(--color-accent)' : 'var(--color-fg)'} />
            <text x={x(top)} y={y(top) - 12} textAnchor={x(top) < 50 ? 'start' : x(top) > 262 ? 'end' : 'middle'}>
              <tspan fill="var(--color-fg)" fontWeight="600">{Math.round(high)}</tspan> {highText}
            </text>
          </g>
        )}
        {turn > 0 && (
          <>
            <text x="2" y={bottom + 14}>{line.points[0].day?.slice(0, 4)}</text>
            <text x={Math.min(x(turn), 281)} y={bottom + 14} fill="var(--color-accent)" className={late(drawn >= at[turn])}>{year}</text>
          </>
        )}
      </g>
      <g className={late(drawn >= at[last])}>
        <circle cx={x(last)} cy={y(last)} r="5" fill={second ? 'var(--color-fg)' : 'var(--color-accent)'} />
        <text x="311" y={y(last) + (endAbove ? -12 : 21)} textAnchor="end" fill="var(--color-fg)" fontSize="13" fontWeight="600">
          {Math.round(values[last])}
        </text>
      </g>
      {second && other && (
        <g className={late(both === 2)} fontSize="13">
          <circle cx={endX} cy={endY} r="5" fill="var(--color-accent)" />
          <text x={endX < 110 ? endX - 4 : endX + 5} y={endY + (under ? 21 : -12)} textAnchor={endX < 110 ? 'start' : 'end'} fill="var(--color-muted)">
            <tspan fill="var(--color-accent)" fontWeight="600">{Math.round(other.values.at(-1)!)}</tspan> {second.how}
          </text>
        </g>
      )}
    </svg>
  )
}
