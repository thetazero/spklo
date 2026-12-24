import { useState, useMemo, useRef, useEffect } from 'react'
import { capital, useVariants } from '../data/variants'
import type { PlayerName } from '../engine/types'
import { eloIn, type History, type Row } from '../engine/history'

interface EloGraphProps {
  history: History
  selectedPlayers: PlayerName[]
  /** Who else the one selected player plays as. Each gets a line, on one count of all their matches. */
  otherSelves?: PlayerName[]
}

const NOBODY: PlayerName[] = []

export function EloGraph({ history, selectedPlayers, otherSelves = NOBODY }: EloGraphProps) {
  const { how, label } = useVariants()
  /** Which match is read out; the latest one until someone points at another. */
  const [picked, setPicked] = useState<number | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(800)

  /**
   * The rating right after each match, and whose line it is on: the selected players' is 0. `slot` counts the matches,
   * and has one more at the end for what the ratings are now, as they also move a little when others play.
   */
  const { points: series, slots, now } = useMemo(() => {
    const { rows } = history
    const players = selectedPlayers.slice(0, 2)
    // One player: every match they played. Two: only the ones they played
    // together, charted as the team's combined rating.
    const lines = [players, ...otherSelves.map(p => [p])]
    const eloAt = (row: Row, line: number) => lines[line].reduce((sum, p) => sum + eloIn(row.after, p), 0)
    const played = players.length === 0 ? [] : rows.flatMap(row => {
      const line = lines.findIndex(line => line.every(p => row.winTeam.has(p)) || line.every(p => row.loseTeam.has(p)))
      return line < 0 ? [] : [{ row, line }]
    })
    const points = played.map(({ row, line }, slot) => ({ slot, line, elo: eloAt(row, line) }))
    const since = [...new Set(played.map(({ line }) => line))]
      .filter(line => played.filter(match => match.line === line).at(-1)!.row !== rows.at(-1))
      .sort((a, b) => a - b)
    points.push(...since.map(line => ({ slot: played.length, line, elo: eloAt(rows.at(-1)!, line) })))
    const now = since.length > 0
    return { points, slots: played.length + (now ? 1 : 0), now }
  }, [selectedPlayers, otherSelves, history])
  const eloHistory = series.map(({ elo }) => elo)

  // Draw the chart at whatever width the container actually has, so it never
  // forces the page to scroll sideways on a phone.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const update = () => setWidth(Math.max(260, el.clientWidth))
    update()

    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [eloHistory.length])

  if (eloHistory.length === 0) return null

  const minElo = Math.min(...eloHistory)
  const maxElo = Math.max(...eloHistory)
  const range = maxElo - minElo
  const padding = Math.max(range * 0.1, 50) // 10% padding or at least 50 points

  const chartMin = minElo - padding
  const chartMax = maxElo + padding
  const chartRange = chartMax - chartMin

  // SVG dimensions
  const isNarrow = width < 500
  const height = isNarrow ? 220 : 300
  const marginRight = 12
  const marginTop = 12
  const marginBottom = isNarrow ? 36 : 40

  const tickFontSize = 12
  const pointRadius = 2.5

  // Reserve enough room on the left for the widest tick label.
  const yTickChars = Math.max(
    String(Math.round(chartMin)).length,
    String(Math.round(chartMax)).length
  )
  const marginLeft = Math.round(8 + yTickChars * tickFontSize * 0.62)

  const chartWidth = width - marginLeft - marginRight
  const chartHeight = height - marginTop - marginBottom

  // Calculate points for the line
  const lastSlot = slots - 1
  // A single-match history has no span to spread over; pin it to the left edge.
  const xOf = (slot: number) => marginLeft + (lastSlot > 0 ? slot / lastSlot : 0) * chartWidth
  const points = series.map(({ elo, line, slot }) => {
    const y = marginTop + chartHeight - ((elo - chartMin) / chartRange) * chartHeight
    return { x: xOf(slot), y, elo, line, slot }
  })

  const lines = [selectedPlayers[0], ...otherSelves]
    .map((name, line) => ({ name, line, points: points.filter(p => p.line === line) }))
    .filter(({ points }) => points.length > 0)
  const highest = [...lines].sort((a, b) => b.points.at(-1)!.elo - a.points.at(-1)!.elo)[0]

  const pathOf = (points: { x: number; y: number }[]) =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')

  // Y-axis ticks
  const yTickCount = isNarrow ? 4 : 5
  const yTicks = Array.from({ length: yTickCount }, (_, i) => {
    const value = chartMin + (chartRange * i) / (yTickCount - 1)
    const y = marginTop + chartHeight - ((value - chartMin) / chartRange) * chartHeight
    return { value, y }
  })

  // X-axis ticks (fewer labels when there is less room for them)
  const xTickTarget = isNarrow ? 5 : 10
  const xTickInterval = Math.max(1, Math.floor(slots / xTickTarget))
  const named = (slot: number) => (now && slot === lastSlot ? 'Now' : `Match ${slot + 1}`)
  // The last one always gets its label, so one just before it would sit on top of it.
  const xTicks = Array.from({ length: slots }, (_, slot) => slot).filter(slot =>
    slot === lastSlot || (slot % xTickInterval === 0 && lastSlot - slot >= xTickInterval / 2)
  )

  // Hundreds of matches on a phone would run the dots together into a rope, so
  // they are only drawn when there is room between them.
  const showDots = slots === 1 || chartWidth / lastSlot >= pointRadius * 3

  // Until someone points at a match, the latest on the selected players' own line.
  const activeSlot = Math.min(picked ?? points.filter(({ line }) => line === 0).at(-1)!.slot, lastSlot)
  const active = points.find(({ slot }) => slot === activeSlot)!
  const as = (line: number) => how(lines.find(l => l.line === line)!.name) ?? 'usual'
  const activeAs = lines.length > 1 ? `, ${as(active.line)}` : ''

  // Pick by the nearest match, so a finger can slide along the line.
  const pickNearest = (e: React.PointerEvent<SVGSVGElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left
    const index = Math.round(((x - marginLeft) / chartWidth) * lastSlot)
    setPicked(Math.max(0, Math.min(lastSlot, index)))
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const target = {
      ArrowLeft: activeSlot - 1,
      ArrowRight: activeSlot + 1,
      Home: 0,
      End: lastSlot,
    }[e.key]
    if (target === undefined) return
    e.preventDefault()
    setPicked(Math.max(0, Math.min(lastSlot, target)))
  }

  return (
    <section className="px-4 pt-2 pb-3 md:px-0">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-lg font-semibold">ELO over time</h2>
        <p className="text-sm text-muted">
          {named(activeSlot)}{activeAs}: <span className="text-base font-semibold text-fg">{Math.round(active.elo)}</span>
        </p>
      </div>
      <div ref={containerRef} className="w-full">
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="max-w-full cursor-crosshair touch-pan-y select-none"
          role="slider"
          tabIndex={0}
          aria-label={`ELO over time for ${lines.length > 1 ? lines.map(l => label(l.name)).join(' and ') : selectedPlayers.map(label).join(' and ')}, by match`}
          aria-valuemin={1}
          aria-valuemax={slots}
          aria-valuenow={activeSlot + 1}
          aria-valuetext={`${named(activeSlot)}${activeAs}, ELO ${Math.round(active.elo)}`}
          onKeyDown={handleKeyDown}
          onPointerDown={pickNearest}
          onPointerMove={pickNearest}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null) }}
        >
          {/* Y-axis ticks and labels */}
          {yTicks.map((tick, i) => (
            <g key={i}>
              <line
                x1={marginLeft}
                y1={tick.y}
                x2={width - marginRight}
                y2={tick.y}
                className="stroke-line"
                strokeWidth="1"
              />
              <text
                x={marginLeft - 8}
                y={tick.y}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-muted"
                fontSize={tickFontSize}
              >
                {Math.round(tick.value)}
              </text>
            </g>
          ))}

          {/* X-axis labels */}
          {xTicks.map(slot => (
            <text
              key={slot}
              x={now && slot === lastSlot ? width : xOf(slot)}
              y={height - marginBottom + 16}
              textAnchor={now && slot === lastSlot ? 'end' : 'middle'}
              className="fill-muted"
              fontSize={tickFontSize}
            >
              {now && slot === lastSlot ? 'Now' : slot + 1}
            </text>
          ))}

          <line
            x1={active.x}
            y1={marginTop}
            x2={active.x}
            y2={height - marginBottom}
            className="stroke-muted"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {lines.map(({ name, line, points }) => (
            <path
              key={name}
              d={pathOf(points)}
              fill="none"
              className={line === 0 ? 'stroke-fg' : 'stroke-muted'}
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {points.map((point, i) => (showDots || lines.find(l => l.line === point.line)!.points.length === 1) && (
            <circle key={i} cx={point.x} cy={point.y} r={pointRadius} className={point.line === 0 ? 'fill-fg' : 'fill-muted'} />
          ))}

          {/* Each line's name, at its end, clear of the other's and of what the line did just before. */}
          {lines.length > 1 && lines.map(({ name, line, points }) => {
            const { x, elo } = points.at(-1)!
            const text = `${capital(as(line))} ${Math.round(elo)}`
            const near = points.filter(p => Math.abs(p.x - x) < text.length * tickFontSize * 0.6).map(p => p.y)
            return (
              <text
                key={name}
                x={x}
                y={line === highest.line ? Math.min(...near) - 12 : Math.max(...near) + 22}
                textAnchor={x > marginLeft + chartWidth - 50 ? 'end' : x < marginLeft + 50 ? 'start' : 'middle'}
                className={`stroke-page ${line === 0 ? 'fill-fg' : 'fill-muted'}`}
                strokeWidth="4"
                paintOrder="stroke"
                fontSize={tickFontSize}
                fontWeight="600"
              >
                {text}
              </text>
            )
          })}

          {/* The match being read out. */}
          <circle cx={active.x} cy={active.y} r="6" className="fill-accent stroke-page" strokeWidth="2" />

          <text
            x={marginLeft + chartWidth / 2}
            y={height - 4}
            textAnchor="middle"
            className="fill-muted"
            fontSize={tickFontSize}
          >
            Match number
          </text>
        </svg>
      </div>
    </section>
  )
}
