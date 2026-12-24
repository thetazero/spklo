import type { CSSProperties, Ref } from 'react'
import type { Bar } from './bars'
import type { Fact } from './facts'
import type { Ending } from './headline'
import { POSTER_HEIGHT as HEIGHT, POSTER_WIDTH as WIDTH } from './picture'
import { FONT, fit } from './text'

const MARGIN = 64
/** The second column of facts. */
const COLUMN = 580
/** Where the block with the facts begins: the wins stand on it, and the losses are cut into it. */
const GROUND = 1130
const CUT = 170

const INK = 'var(--color-fg)', PAPER = 'var(--color-fill)', BLUE = 'var(--color-accent)'

export interface PosterProps {
  name: string
  year: string
  ending: Ending
  bars: Bar[]
  /** The year's ratings: the picture where the headline is about them. */
  elos: number[]
  facts: Fact[]
}

/**
 * The last card: one picture, on the screen as it is sent. Everything it looks like is in its own attributes, but for the
 * colours, which `picture.ts` fills in. The classes are only for how it comes in.
 */
export function Poster({ ref, name, year, ending: { kind, big, words, detail }, bars, elos, facts }: PosterProps & { ref?: Ref<SVGSVGElement> }) {
  const rated = kind === 'climb' || kind === 'rise'
  const size = fit(big, detail.length ? 400 : 450, WIDTH - 2 * MARGIN, 800)
  const base = 190 + size * 0.72
  const detailSize = Math.min(...detail.map((line) => fit(line, 46, WIDTH - 2 * MARGIN, 400)))
  const lines = detail.map((line, i) => ({ line, y: base + 156 + i * 56 }))
  const bottom = lines.at(-1)?.y ?? (words ? base + 88 : base)
  const height = GROUND - bottom - 56
  const said = [[big, words], detail].map((parts) => parts.filter((part) => part).join(' ')).filter((part) => part).join('. ')

  return (
    <svg ref={ref} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="poster" role="img"
      aria-label={`${name}, spikeball ${year}: ${said}. ${facts.map((fact) => `${fact.label}: ${fact.value}`).join('. ')}.`}
      fontFamily={FONT} style={{ fontVariantNumeric: 'normal' }} fill={INK}>
      <rect width={WIDTH} height={HEIGHT} fill={PAPER} />
      <rect y={GROUND} width={WIDTH} height={HEIGHT - GROUND} shapeRendering="crispEdges" />
      {rated ? <Climb elos={elos} height={height} /> : <Skyline bars={bars} height={height} />}

      <text x={MARGIN} y="116" fontSize={fit(name, 56, 520)} fontWeight="700">{name}</text>
      <text x={WIDTH - MARGIN} y="116" fontSize="56" fontWeight="700" textAnchor="end">
        <tspan fontSize="36" fontWeight="400" fillOpacity="0.7">spikeball</tspan> {year}
      </text>
      <g className="poster-land">
        <text x={MARGIN - size * 0.03} y={base} fontSize={size} fontWeight="800" letterSpacing={-0.04 * size}>{big}</text>
        {words && <text x={MARGIN} y={base + 88} fontSize="72" fontWeight="700">{words}</text>}
        {lines.map(({ line, y }) => <text key={y} x={MARGIN} y={y} fontSize={detailSize}>{line}</text>)}
      </g>

      <g fill={PAPER}>
        {facts.map(({ label, value }, i) => {
          const x = i % 2 ? COLUMN : MARGIN
          const room = i % 2 ? WIDTH - MARGIN - COLUMN : COLUMN - MARGIN - 70
          const y = (facts.length > 2 ? 1368 : 1430) + Math.floor(i / 2) * 134
          return (
            <g key={label}>
              <text x={x} y={y} fontSize={fit(label, 34, room, 400)} fillOpacity="0.75">{label}</text>
              <text x={x} y={y + 60} fontSize={fit(value, 56, room)} fontWeight="700">{value}</text>
            </g>
          )
        })}
      </g>
    </svg>
  )
}

/** The least expected result has the longest bar, and the likeliest still a good third of that. */
const lengths = (bars: Bar[]) => {
  const most = Math.max(...bars.map((bar) => bar.surprise), 0.01)
  return new Map(bars.map((bar) => [bar, 0.36 + 0.64 * (bar.surprise / most)]))
}

/** A bar for each match, from edge to edge: up for a win, and cut into the ground for a loss. */
function Skyline({ bars, height }: { bars: Bar[]; height: number }) {
  const up = lengths(bars.filter((bar) => bar.won)), down = lengths(bars.filter((bar) => !bar.won))
  const pitch = WIDTH / bars.length
  // Many of them run together into one shape.
  const gap = bars.length > 60 ? 0 : 6
  return (
    // A cut begins a little above the ground, or a line of that would show.
    <g shapeRendering="crispEdges">
      {bars.map((bar, i) => {
        const size = bar.won ? up.get(bar)! * height : down.get(bar)! * CUT
        return (
          <rect key={i} x={i * pitch + gap / 2} width={pitch - gap} y={bar.won ? GROUND - size : GROUND - 6} height={bar.won ? size : size + 6}
            fill={!bar.won ? PAPER : bar.lit ? BLUE : INK}
            className={`poster-bar ${bar.won ? 'poster-won' : 'poster-lost'} ${bar.won && bar.lit ? 'poster-lit' : ''}`}
            style={{ '--at': i / bars.length } as CSSProperties} />
        )
      })}
    </g>
  )
}

/** The rating at each match, from edge to edge. */
function Climb({ elos, height }: { elos: number[]; height: number }) {
  const low = Math.min(...elos)
  // A rating that hardly moved is drawn nearly flat.
  const span = Math.max(Math.max(...elos) - low, 25)
  const points = elos.map((elo, i) =>
    `${((i / (elos.length - 1)) * WIDTH).toFixed(1)} ${(GROUND - height * (0.2 + 0.8 * ((elo - low) / span))).toFixed(1)}`)
  return <path d={`M0 ${GROUND}L${points.join('L')}L${WIDTH} ${GROUND}Z`} fill={BLUE} className="poster-bar poster-won poster-climb" />
}
