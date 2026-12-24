import type { Line } from './drawings'
import { ems } from './text'
import { boxesOf, place, reached, traces, valueAt, type Point } from './trace'
import { dayName, monthName } from './words'

/** Of the numbers on it. */
const SIZE = 13

const path = (points: Point[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('')

/**
 * A rating from game to game, with its first, last and highest written by it. `drawn` is how much of it is there, up to 1.
 * The second line is drawn in the same time, however short it is, and its name is there from the start: someone who sees
 * that waits for it. It is in blue; but over several years the lit one is, and the second line is thin and grey.
 */
export function RatingLine({ line, drawn }: { line: Line; drawn: number }) {
  const { second, year } = line
  const { first: { values, points }, second: other } = traces(line)
  const last = values.length - 1
  const high = Math.max(...values)
  const top = values.indexOf(high)
  const highDay = line.points[top].day
  const highText = highDay && (year ? monthName(highDay) : dayName(highDay, 'short'))
  const at = reached(points)
  const x = (i: number) => points[i][0], y = (i: number) => points[i][1]

  const end = other?.points.at(-1)
  const [endX, endY] = end ?? [0, 0]
  // A highest that is about the first or the last says nothing new.
  const showTop = high - values[0] >= 5 && high - values[last] >= 5

  // The labels one after another, the most important first, each clear of the lines and of those before it.
  const taken = [points, other?.points ?? []].flatMap(boxesOf)
  for (const [dotX, dotY] of [points[last], ...end ? [end] : []]) taken.push({ left: dotX - 5, right: dotX + 5, top: dotY - 5, bottom: dotY + 5 })
  const label = (text: string, weight: 400 | 700, anchorY: number, from: (width: number) => number, above: boolean, farthest?: number, sides?: boolean[]) => {
    const width = ems(text, weight) * SIZE
    const left = Math.min(311 - width, Math.max(2, from(width)))
    const found = place(taken, anchorY, left, left + width, above, farthest, sides)
    // Two labels stand further apart than a label and a line.
    if (found) taken.push({ ...found, top: found.top - 3, bottom: found.bottom + 3 })
    return found
  }
  const rises = valueAt(values, points.map(([px]) => px), x(last) - 40) <= values[last]
  const endLabel = label(`${Math.round(values[last])}`, 700, y(last), () => 311, end ? endY >= y(last) : !showTop && rises)
  const secondText = second && other ? `${Math.round(other.values.at(-1)!)} ${second.how}` : ''
  // Never beyond the other line, where it would seem to be that one's. If its own line is in the way, before that begins.
  const secondAt = (from: (width: number) => number) => label(secondText, 700, endY, from, endY < y(last), undefined, [endY < y(last)])
  const secondLabel = second && other
    ? secondAt((width) => (endX < 110 ? endX - 4 : endX + 5 - width)) ?? secondAt((width) => other.points[0][0] - 6 - width)
    : null
  const topLabel = showTop ? label(`${Math.round(high)} ${highText ?? ''}`, 700, y(top), (width) => x(top) - width / 2, true) : null
  // Where the first few games left no room for it, the first rating is left out.
  const startLabel = label(`${Math.round(values[0])}`, 400, y(0), () => x(0) - 4, values[Math.min(1, last)] <= values[0], 16)
  // Room for all of that, and no more.
  const bottom = Math.max(...taken.map((box) => box.bottom)) + 6
  const from = Math.min(...taken.map((box) => box.top)) - 6, to = bottom + (year ? 18 : 0)

  // Where the lit year begins, before its first game. The line up to there is in the main colour.
  const turn = year ? line.points.findIndex((point) => point.day?.startsWith(`${year}-`)) - 1 : -1
  const split = turn < 0 ? last : turn
  const share = (start: number, end: number) => (end > start ? Math.min(1, Math.max(0, (drawn - start) / (end - start))) : 1)

  // Blue is the lit year, where there is one.
  const secondColour = year ? 'var(--color-muted)' : 'var(--color-accent)'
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
      {other && <path {...stroke} d={path(other.points)} strokeDashoffset={1 - drawn} strokeWidth={year ? 1.5 : 2.5} stroke={secondColour} />}
      <g fill="var(--color-muted)" fontSize={SIZE}>
        {startLabel && <text x={startLabel.left} y={startLabel.y}>{Math.round(values[0])}</text>}
        {topLabel && (
          <g className={late(drawn >= at[top])}>
            <circle cx={x(top)} cy={y(top)} r="3.5" fill={turn >= 0 && top > turn ? 'var(--color-accent)' : 'var(--color-fg)'} />
            <text x={topLabel.left} y={topLabel.y}>
              <tspan fill="var(--color-fg)" fontWeight="600">{Math.round(high)}</tspan> {highText}
            </text>
          </g>
        )}
        {turn > 0 && (
          <>
            <text x="2" y={bottom + 14}>{line.points[1].day?.slice(0, 4)}</text>
            <text x={Math.min(x(turn), 281)} y={bottom + 14} fill="var(--color-accent)" className={late(drawn >= at[turn])}>{year}</text>
          </>
        )}
      </g>
      <g className={late(drawn >= at[last])}>
        <circle cx={x(last)} cy={y(last)} r="5" fill={second && !year ? 'var(--color-fg)' : 'var(--color-accent)'} />
        <text x="311" y={endLabel?.y ?? y(last) - 12} textAnchor="end" fill="var(--color-fg)" fontSize={SIZE} fontWeight="600">
          {Math.round(values[last])}
        </text>
      </g>
      {second && other && (
        <g fontSize={SIZE} fill={secondColour}>
          <circle cx={other.points[0][0]} cy={other.points[0][1]} r={year ? 1.5 : 2.5} />
          <circle cx={endX} cy={endY} r={year ? 3.5 : 5} className={late(drawn === 1)} />
          <text x={secondLabel?.right ?? endX} y={secondLabel?.y ?? endY + 21} textAnchor="end">
            <tspan className={late(drawn === 1)} fontWeight="600">{Math.round(other.values.at(-1)!)}</tspan> <tspan fill="var(--color-muted)">{second.how}</tspan>
          </text>
        </g>
      )}
    </svg>
  )
}
