import type { CSSProperties } from 'react'
import type { Bar } from './drawings'

interface Shape {
  /** As wide as the picture. */
  width: number
  /** Where the bars stand, and how far they go up and down from there at most. */
  ground: number
  up: number
  down: number
  gap: number
  /** What goes down is cut out of the ground, or else a lighter colour. */
  cut?: boolean
}

/** Bars side by side, from edge to edge. Neighbours that go down are one piece, with no strips of the ground between them. */
export function Bars({ bars, width, ground, up, down, gap: usual, cut = false }: Shape & { bars: Bar[] }) {
  const pitch = width / bars.length
  // Many of them run together into one shape.
  const gap = bars.length > 60 ? 0 : usual
  // Nothing is left standing at the edges of a cut.
  const from = (i: number) => (i === 0 ? 0 : i * pitch + gap / 2).toFixed(1)
  const to = (i: number) => (i === bars.length ? width : i * pitch - gap / 2).toFixed(1)
  // A cut begins a little above the ground, or a line of that would show.
  const top = cut ? ground - usual : ground
  const low = (i: number) => (ground + bars[i].size * down).toFixed(1)
  return (
    <g shapeRendering="crispEdges">
      {bars.map((bar, i) => {
        const at = { '--at': i / bars.length } as CSSProperties
        if (bar.up) return (
          <rect key={i} x={i * pitch + gap / 2} width={pitch - gap} y={ground - bar.size * up} height={bar.size * up}
            fill={bar.lit ? 'var(--color-accent)' : 'var(--color-fg)'} className={`bar bar-up ${bar.lit ? 'bar-lit' : ''}`} style={at} />
        )
        if (i > 0 && !bars[i - 1].up) return null
        const after = bars.findIndex((other, j) => j > i && other.up)
        const end = after < 0 ? bars.length : after
        const steps = bars.slice(i, end).map((_, k) => `V${low(i + k)}H${i + k + 1 === end ? to(end) : ((i + k + 1) * pitch).toFixed(1)}`)
        return (
          <path key={i} d={`M${from(i)} ${top}${steps.join('')}V${top}Z`}
            fill={cut ? 'var(--color-fill)' : 'var(--color-line)'} className="bar bar-down" style={at} />
        )
      })}
    </g>
  )
}

const WIDTH = 312, UP = 130, DOWN = 40
/** With more bars than this, only the lit ones have room for their label. */
const LABELS = 6

/** On a card, with the labels under the bars. */
export function CardBars({ bars }: { bars: Bar[] }) {
  const down = bars.some((bar) => !bar.up) ? DOWN : 0
  const labels = bars.map((bar, i) => ({ ...bar, i })).filter((bar) => bar.label && (bar.lit || bars.length <= LABELS))
  const pitch = WIDTH / bars.length
  return (
    <svg viewBox={`0 0 ${WIDTH} ${UP + down + (labels.length ? 24 : 0)}`} className="w-full overflow-visible" aria-hidden="true">
      <Bars bars={bars} width={WIDTH} ground={UP} up={UP} down={down} gap={2} />
      {labels.map(({ i, lit, label }) => {
        const x = (i + 0.5) * pitch
        return (
          <text key={i} x={x < 30 ? 0 : x > WIDTH - 30 ? WIDTH : x} y={UP + 19} fontSize="13" textAnchor={x < 30 ? 'start' : x > WIDTH - 30 ? 'end' : 'middle'}
            fill={lit ? 'var(--color-accent)' : 'var(--color-muted)'} fontWeight={lit ? 600 : 400}>{label}</text>
        )
      })}
    </svg>
  )
}
