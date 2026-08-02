import { useState, useMemo, useRef, useEffect } from 'react'
import type { PlayerName } from '../engine/types'
import type { MatchAnalysis } from '../engine/main'

interface EloGraphProps {
  allMatches: MatchAnalysis[]
  selectedPlayers: PlayerName[]
}

interface TooltipData {
  x: number
  y: number
  matchNumber: number
  elo: number
}

export function EloGraph({ allMatches, selectedPlayers }: EloGraphProps) {
  const [tooltip, setTooltip] = useState<TooltipData | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(800)

  const eloHistory = useMemo(() => {
    if (selectedPlayers.length === 0 || allMatches.length === 0) {
      return []
    }

    if (selectedPlayers.length === 1) {
      // Single player ELO history
      const player = selectedPlayers[0]
      const history: number[] = []

      // Filter matches for this player
      const playerMatches = allMatches.filter(match =>
        match.winTeam.has(player) || match.loseTeam.has(player)
      )

      for (const match of playerMatches) {
        history.push(match.beforeElos[player] || 500)
      }

      // Add final data point showing elo after the last match
      if (playerMatches.length > 0) {
        const lastMatch = playerMatches[playerMatches.length - 1]
        const lastBeforeElo = lastMatch.beforeElos[player] || 500
        const lastEloChange = lastMatch.eloChanges.get(player) || 0
        history.push(lastBeforeElo + lastEloChange)
      }

      return history
    }

    // Team ELO history (sum of individual ELOs)
    const [player1, player2] = selectedPlayers
    const history: number[] = []

    // Filter matches for this team
    const teamMatches = allMatches.filter(match =>
      (match.winTeam.has(player1) && match.winTeam.has(player2)) ||
      (match.loseTeam.has(player1) && match.loseTeam.has(player2))
    )

    for (const match of teamMatches) {
      const elo1 = match.beforeElos[player1] || 500
      const elo2 = match.beforeElos[player2] || 500
      history.push(elo1 + elo2)
    }

    // Add final data point showing elo after the last match
    if (teamMatches.length > 0) {
      const lastMatch = teamMatches[teamMatches.length - 1]
      const lastElo1 = lastMatch.beforeElos[player1] || 500
      const lastElo2 = lastMatch.beforeElos[player2] || 500
      const eloChange1 = lastMatch.eloChanges.get(player1) || 0
      const eloChange2 = lastMatch.eloChanges.get(player2) || 0

      history.push((lastElo1 + eloChange1) + (lastElo2 + eloChange2))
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
  const padding = range * 0.1 || 50 // 10% padding or at least 50 points

  const chartMin = minElo - padding
  const chartMax = maxElo + padding
  const chartRange = chartMax - chartMin

  // SVG dimensions
  const isNarrow = width < 500
  const height = isNarrow ? 220 : 300
  const marginRight = isNarrow ? 10 : 20
  const marginTop = 20
  const marginBottom = isNarrow ? 36 : 40

  const tickFontSize = isNarrow ? 10 : 12
  const labelFontSize = isNarrow ? 11 : 14
  const pointRadius = isNarrow ? 3.5 : 5

  // Reserve enough room on the left for the rotated axis label plus the widest
  // tick label, so they never overlap on a narrow screen.
  const axisLabelX = isNarrow ? 11 : 15
  const yTickChars = Math.max(
    String(Math.round(chartMin)).length,
    String(Math.round(chartMax)).length
  )
  const marginLeft = Math.round(axisLabelX + 9 + 8 + yTickChars * tickFontSize * 0.62)

  const chartWidth = width - marginLeft - marginRight
  const chartHeight = height - marginTop - marginBottom

  // Calculate points for the line
  const points = eloHistory.map((elo, index) => {
    const x = marginLeft + (index / (eloHistory.length - 1)) * chartWidth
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
  const xTicks = points.filter((_, i) => i % xTickInterval === 0 || i === eloHistory.length - 1)

  return (
    <div className="bg-gray-800 rounded-lg shadow-md p-4 sm:p-6 mb-6 sm:mb-8">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg sm:text-2xl font-bold text-gray-100 break-words">
          ELO Over Time For {selectedPlayers.join(', ')}
        </h2>
      </div>
      <div ref={containerRef} className="w-full">
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="text-gray-100 max-w-full touch-manipulation"
        >
          {/* Tapping the background dismisses the tooltip on touch devices */}
          <rect
            x={0}
            y={0}
            width={width}
            height={height}
            fill="transparent"
            onClick={() => setTooltip(null)}
          />

          {/* Y-axis */}
          <line
            x1={marginLeft}
            y1={marginTop}
            x2={marginLeft}
            y2={height - marginBottom}
            stroke="currentColor"
            strokeWidth="2"
          />

          {/* X-axis */}
          <line
            x1={marginLeft}
            y1={height - marginBottom}
            x2={width - marginRight}
            y2={height - marginBottom}
            stroke="currentColor"
            strokeWidth="2"
          />

          {/* Y-axis ticks and labels */}
          {yTicks.map((tick, i) => (
            <g key={i}>
              <line
                x1={marginLeft - 5}
                y1={tick.y}
                x2={marginLeft}
                y2={tick.y}
                stroke="currentColor"
                strokeWidth="1"
              />
              <line
                x1={marginLeft}
                y1={tick.y}
                x2={width - marginRight}
                y2={tick.y}
                stroke="currentColor"
                strokeWidth="0.5"
                opacity="0.2"
              />
              <text
                x={marginLeft - 8}
                y={tick.y}
                textAnchor="end"
                alignmentBaseline="middle"
                fill="currentColor"
                fontSize={tickFontSize}
              >
                {Math.round(tick.value)}
              </text>
            </g>
          ))}

          {/* X-axis ticks and labels */}
          {xTicks.map((point, i) => (
            <g key={i}>
              <line
                x1={point.x}
                y1={height - marginBottom}
                x2={point.x}
                y2={height - marginBottom + 5}
                stroke="currentColor"
                strokeWidth="1"
              />
              <text
                x={point.x}
                y={height - marginBottom + 18}
                textAnchor="middle"
                fill="currentColor"
                fontSize={tickFontSize}
              >
                {point.matchIndex + 1}
              </text>
            </g>
          ))}

          {/* ELO line */}
          <path
            d={pathData}
            fill="none"
            stroke="#60a5fa"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Data points. The transparent circle is an enlarged touch target. */}
          {points.map((point, i) => {
            const showTooltip = () => setTooltip({
              x: point.x,
              y: point.y,
              matchNumber: point.matchIndex + 1,
              elo: point.elo
            })

            return (
              <g key={i}>
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={isNarrow ? 12 : 10}
                  fill="transparent"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={showTooltip}
                  onMouseLeave={() => setTooltip(null)}
                  onClick={showTooltip}
                />
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={pointRadius}
                  fill="#60a5fa"
                  stroke="#1e3a8a"
                  strokeWidth="1"
                  pointerEvents="none"
                />
              </g>
            )
          })}

          {/* Tooltip */}
          {tooltip && (() => {
            // Position tooltip to the left if too close to right edge
            const tooltipWidth = 120
            const tooltipHeight = 44
            const showOnLeft = tooltip.x + tooltipWidth + 10 > width - marginRight
            const rawX = showOnLeft ? tooltip.x - tooltipWidth - 10 : tooltip.x + 10
            const tooltipX = Math.max(2, Math.min(rawX, width - tooltipWidth - 2))

            // Position tooltip above if too close to bottom
            const showAbove = tooltip.y + tooltipHeight > height - marginBottom
            const rawY = showAbove ? tooltip.y - tooltipHeight - 10 : tooltip.y - 40
            const tooltipY = Math.max(2, Math.min(rawY, height - tooltipHeight - 2))

            return (
              <g pointerEvents="none">
                {/* Tooltip background */}
                <rect
                  x={tooltipX}
                  y={tooltipY}
                  width={tooltipWidth}
                  height={tooltipHeight}
                  fill="#1f2937"
                  stroke="#60a5fa"
                  strokeWidth="1"
                  rx="4"
                />
                {/* Tooltip text */}
                <text
                  x={tooltipX + 6}
                  y={tooltipY + 17}
                  fill="#e5e7eb"
                  fontSize="12"
                  fontWeight="bold"
                >
                  Match #{tooltip.matchNumber}
                </text>
                <text
                  x={tooltipX + 6}
                  y={tooltipY + 33}
                  fill="#e5e7eb"
                  fontSize="12"
                >
                  ELO: {Math.round(tooltip.elo)}
                </text>
              </g>
            )
          })()}

          {/* Axis labels */}
          <text
            x={marginLeft + chartWidth / 2}
            y={height - 4}
            textAnchor="middle"
            fill="currentColor"
            fontSize={labelFontSize}
            fontWeight="bold"
          >
            Match Number
          </text>
          <text
            textAnchor="middle"
            fill="currentColor"
            fontSize={labelFontSize}
            fontWeight="bold"
            transform={`translate(${axisLabelX}, ${marginTop + chartHeight / 2}) rotate(-90)`}
          >
            ELO Rating
          </text>
        </svg>
      </div>
    </div>
  )
}
