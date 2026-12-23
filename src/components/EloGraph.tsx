import { useState, useMemo, useRef, useEffect } from 'react'
import type { PlayerName } from '../engine/types'
import type { MatchAnalysis } from '../engine/main'

interface EloGraphProps {
  allMatches: MatchAnalysis[]
  selectedPlayers: PlayerName[]
}

export function EloGraph({ allMatches, selectedPlayers }: EloGraphProps) {
  /** Which match is read out; the latest one until someone points at another. */
  const [picked, setPicked] = useState<number | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(800)

  const eloHistory = useMemo(() => {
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
    const relevant = allMatches.filter(match =>
      players.every(p => match.winTeam.has(p)) || players.every(p => match.loseTeam.has(p))
    )
    if (relevant.length === 0) return []

    const history = relevant.map(match =>
      players.reduce((sum, p) => sum + eloAt(match, p), 0)
    )
    if (!smoothed) {
      const last = relevant[relevant.length - 1]
      history.push(players.reduce((sum, p) => sum + eloAfter(last, p), 0))
    }
    return history
  }, [selectedPlayers, allMatches])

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
  const pointRadius = 3

  // Reserve enough room on the left for the widest tick label.
  const yTickChars = Math.max(
    String(Math.round(chartMin)).length,
    String(Math.round(chartMax)).length
  )
  const marginLeft = Math.round(8 + yTickChars * tickFontSize * 0.62)

  const chartWidth = width - marginLeft - marginRight
  const chartHeight = height - marginTop - marginBottom

  // Calculate points for the line
  const points = eloHistory.map((elo, index) => {
    // A single-match history has no span to spread over; pin it to the left edge.
    const x = marginLeft + (eloHistory.length > 1 ? index / (eloHistory.length - 1) : 0) * chartWidth
    const y = marginTop + chartHeight - ((elo - chartMin) / chartRange) * chartHeight
    return { x, y, elo, matchIndex: index }
  })

  // Create path for the line
  const pathData = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')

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
  const activeIndex = Math.min(picked ?? lastIndex, lastIndex)
  const active = points[activeIndex]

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
    <section className="bg-white px-4 pt-4 pb-3 md:rounded-2xl">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-xl font-extrabold">ELO over time</h2>
        <p>
          Match #{activeIndex + 1}: <span className="font-extrabold">{Math.round(active.elo)}</span>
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
          aria-label={`ELO over time for ${selectedPlayers.join(' and ')}, by match`}
          aria-valuemin={1}
          aria-valuemax={points.length}
          aria-valuenow={activeIndex + 1}
          aria-valuetext={`Match ${activeIndex + 1}, ELO ${Math.round(active.elo)}`}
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
                className="fill-ink"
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
              className="fill-ink"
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
            className="stroke-soft"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          <path
            d={pathData}
            fill="none"
            className="stroke-ink"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {showDots && points.map((point, i) => (
            <circle key={i} cx={point.x} cy={point.y} r={pointRadius} className="fill-ink" />
          ))}

          {/* The ball is on the match being read out. */}
          <circle cx={active.x} cy={active.y} r="8" className="fill-ball stroke-ink" strokeWidth="2.5" />

          <text
            x={marginLeft + chartWidth / 2}
            y={height - 4}
            textAnchor="middle"
            className="fill-ink"
            fontSize={tickFontSize}
            fontWeight="bold"
          >
            Match number
          </text>
        </svg>
      </div>
    </section>
  )
}
