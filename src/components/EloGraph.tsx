import { useState, useMemo, useRef, useEffect } from 'react'
import { capital, useVariants } from '../data/variants'
import type { PlayerName } from '../engine/types'
import type { MatchAnalysis } from '../engine/main'

interface EloGraphProps {
  allMatches: MatchAnalysis[]
  selectedPlayers: PlayerName[]
  /** Who else the one selected player plays as. Each gets a line, on one count of all their matches. */
  otherSelves?: PlayerName[]
}

const NOBODY: PlayerName[] = []

export function EloGraph({ allMatches, selectedPlayers, otherSelves = NOBODY }: EloGraphProps) {
  const { how, label } = useVariants()
  /** Which match is read out; the latest one until someone points at another. */
  const [picked, setPicked] = useState<number | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(800)

  /** Each match's rating, and whose line it is on: the selected players' is 0. */
  const history = useMemo(() => {
    if (selectedPlayers.length === 0 || allMatches.length === 0) {
      return []
    }

    // WHR fills in `smoothedElos`: the rating each player is judged to have had
    // at that moment once the *whole* history is known. That is the curve worth
    // plotting. Elo has no such thing, so fall back to the rating it went into
    // the match with, plus a trailing point for the last update it applied.
    const smoothed = allMatches.some(match => match.smoothedElos)
    const eloAt = (match: MatchAnalysis, player: PlayerName): number =>
      match.smoothedElos?.[player] ?? match.beforeElos[player] ?? 500
    const eloAfter = (match: MatchAnalysis, player: PlayerName): number =>
      eloAt(match, player) + (match.eloChanges.get(player) || 0)

    const players = selectedPlayers.slice(0, 2)
    // One player: every match they played. Two: only the ones they played
    // together, charted as the team's combined rating.
    const lines = [players, ...otherSelves.map(p => [p])]
    const relevant = allMatches.flatMap(match => {
      const line = lines.findIndex(line => line.every(p => match.winTeam.has(p)) || line.every(p => match.loseTeam.has(p)))
      return line < 0 ? [] : [{ match, line }]
    })
    if (relevant.length === 0) return []

    const history = relevant.map(({ match, line }) => ({ line, elo: lines[line].reduce((sum, p) => sum + eloAt(match, p), 0) }))
    if (!smoothed) {
      const { match, line } = relevant[relevant.length - 1]
      history.push({ line, elo: lines[line].reduce((sum, p) => sum + eloAfter(match, p), 0) })
    }
    return history
  }, [selectedPlayers, otherSelves, allMatches])
  const eloHistory = history.map(({ elo }) => elo)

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
  const points = history.map(({ elo, line }, index) => {
    // A single-match history has no span to spread over; pin it to the left edge.
    const x = marginLeft + (eloHistory.length > 1 ? index / (eloHistory.length - 1) : 0) * chartWidth
    const y = marginTop + chartHeight - ((elo - chartMin) / chartRange) * chartHeight
    return { x, y, elo, line, matchIndex: index }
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
  const xTickInterval = Math.max(1, Math.floor(eloHistory.length / xTickTarget))
  // The last match always gets its label, so one just before it would sit on top of it.
  const xTicks = points.filter((_, i) =>
    i === eloHistory.length - 1 || (i % xTickInterval === 0 && eloHistory.length - 1 - i >= xTickInterval / 2)
  )

  // Hundreds of matches on a phone would run the dots together into a rope, so
  // they are only drawn when there is room between them.
  const showDots = eloHistory.length === 1 || chartWidth / (eloHistory.length - 1) >= pointRadius * 3

  const lastIndex = points.length - 1
  // Until someone points at a match, the latest on the selected players' own line.
  const activeIndex = Math.min(picked ?? history.map(({ line }) => line).lastIndexOf(0), lastIndex)
  const active = points[activeIndex]
  const as = (line: number) => how(lines.find(l => l.line === line)!.name) ?? 'usual'
  const activeAs = lines.length > 1 ? `, ${as(active.line)}` : ''

  // Pick by the nearest match, so a finger can slide along the line.
  const pickNearest = (e: React.PointerEvent<SVGSVGElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left
    const index = Math.round(((x - marginLeft) / chartWidth) * lastIndex)
    setPicked(Math.max(0, Math.min(lastIndex, index)))
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const target = {
      ArrowLeft: activeIndex - 1,
      ArrowRight: activeIndex + 1,
      Home: 0,
      End: lastIndex,
    }[e.key]
    if (target === undefined) return
    e.preventDefault()
    setPicked(Math.max(0, Math.min(lastIndex, target)))
  }

  return (
    <section className="px-4 pt-2 pb-3 md:px-0">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-lg font-semibold">ELO over time</h2>
        <p className="text-sm text-muted">
          Match #{activeIndex + 1}{activeAs}: <span className="text-base font-semibold text-fg">{Math.round(active.elo)}</span>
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
          aria-valuemax={points.length}
          aria-valuenow={activeIndex + 1}
          aria-valuetext={`Match ${activeIndex + 1}${activeAs}, ELO ${Math.round(active.elo)}`}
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
          {xTicks.map((point, i) => (
            <text
              key={i}
              x={point.x}
              y={height - marginBottom + 16}
              textAnchor="middle"
              className="fill-muted"
              fontSize={tickFontSize}
            >
              {point.matchIndex + 1}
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

          {/* Each line's name, at its end and clear of the other's. */}
          {lines.length > 1 && lines.map(({ name, line, points }) => {
            const { x, y } = points.at(-1)!
            return (
              <text
                key={name}
                x={x}
                y={line === highest.line ? y - 12 : y + 22}
                textAnchor={x > marginLeft + chartWidth - 50 ? 'end' : x < marginLeft + 50 ? 'start' : 'middle'}
                className={`stroke-page ${line === 0 ? 'fill-fg' : 'fill-muted'}`}
                strokeWidth="4"
                paintOrder="stroke"
                fontSize={tickFontSize}
                fontWeight="600"
              >
                {capital(as(line))} {Math.round(points.at(-1)!.elo)}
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
