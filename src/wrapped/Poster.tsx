import type { CSSProperties, Ref } from 'react'
import { Bars } from './bars'
import { Chart } from './Chart'
import type { Line, Podium as Steps } from './drawings'
import { POSTER_HEIGHT as HEIGHT, POSTER_WIDTH as WIDTH } from './picture'
import type { Poster as Told } from './story'
import { FONT, fit, posterLines, wrap } from './text'

const MARGIN = 64
const ROOM = WIDTH - 2 * MARGIN
/** The second column of facts. */
const COLUMN = 580
/** Where the block with the facts begins. The drawing stands on it, and what goes down is cut into it. */
const GROUND = 1130
const CUT = 170

const INK = 'var(--color-fg)', PAPER = 'var(--color-fill)'

export interface PosterProps {
  name: string
  year: number
  poster: Told
}

/**
 * One picture, on the screen as it is sent. Everything it looks like is in its own attributes, but for the colours, which
 * `picture.ts` fills in. The classes are only for how it comes in.
 */
export function Poster({ ref, name, year, poster: { say, art, small } }: PosterProps & { ref?: Ref<SVGSVGElement> }) {
  const big = posterLines(say.big)
  const size = Math.min(...big.map((line) => fit(line, say.end ? 400 : 450, ROOM, 800)))
  const bigAt = (i: number) => 190 + size * (0.72 + i * 1.04)
  const base = bigAt(big.length - 1)
  const after = say.after ? wrap(say.after, 72, ROOM, 700) : { lines: [], size: 0 }
  const end = say.end ? wrap(say.end, 46, ROOM, 400) : { lines: [], size: 0 }
  const afterAt = (i: number) => base + 88 + i * 80
  const under = after.lines.length ? afterAt(after.lines.length - 1) : base
  const endAt = (i: number) => under + (after.lines.length ? 68 : 84) + i * 56
  const bottom = end.lines.length ? endAt(end.lines.length - 1) : under
  const height = GROUND - bottom - 56
  const said = [[say.big, say.after].filter(Boolean).join(' '), say.end, ...small.map((fact) => `${fact.label}: ${fact.value}`)]

  return (
    <svg ref={ref} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="poster" role="img"
      aria-label={`${name}, spikeball ${year}: ${said.filter(Boolean).join('. ')}.`}
      fontFamily={FONT} style={{ fontVariantNumeric: 'normal' }} fill={INK}>
      <rect width={WIDTH} height={HEIGHT} fill={PAPER} />
      <rect y={GROUND} width={WIDTH} height={HEIGHT - GROUND} shapeRendering="crispEdges" />
      {art.kind === 'line' && <Area line={art} height={height} />}
      {/* On a line of its own, with room for the labels above the block. */}
      {art.kind === 'chart' && <Chart bars={art.bars} from={MARGIN} width={ROOM} base={GROUND - 92} up={height - 140} font={40} />}
      {art.kind === 'podium' && <Podium steps={art.steps} height={height} />}
      {art.kind === 'bars'
        && <Bars bars={art.bars} width={WIDTH} ground={GROUND} up={height} down={CUT} gap={6} cut />}

      <text x={MARGIN} y="116" fontSize={fit(name, 56, 520, 700)} fontWeight="700">{name}</text>
      <text x={WIDTH - MARGIN} y="116" fontSize="56" fontWeight="700" textAnchor="end">
        <tspan fontSize="36" fontWeight="400" fillOpacity="0.7">spikeball</tspan> {year}
      </text>
      <g className="poster-land">
        {/* Set tight, but for a dash, which would touch the numbers. */}
        {big.map((line, i) => (
          <text key={i} x={MARGIN - size * 0.03} y={bigAt(i)} fontSize={size} fontWeight="800" letterSpacing={line.includes('-') ? 0 : -0.04 * size}>{line}</text>
        ))}
        {after.lines.map((line, i) => <text key={i} x={MARGIN} y={afterAt(i)} fontSize={after.size} fontWeight="700">{line}</text>)}
        {end.lines.map((line, i) => <text key={i} x={MARGIN} y={endAt(i)} fontSize={end.size}>{line}</text>)}
      </g>

      <g fill={PAPER}>
        {small.map(({ label, value }, i) => {
          const x = i % 2 ? COLUMN : MARGIN
          const room = i % 2 ? WIDTH - MARGIN - COLUMN : COLUMN - MARGIN - 70
          const y = (small.length > 2 ? 1368 : 1430) + Math.floor(i / 2) * 134
          return (
            <g key={label}>
              <text x={x} y={y} fontSize={fit(label, 34, room, 400)} fillOpacity="0.75">{label}</text>
              <text x={x} y={y + 60} fontSize={fit(value, 56, room, 700)} fontWeight="700">{value}</text>
            </g>
          )
        })}
      </g>
    </svg>
  )
}

/** The rating at each game as a filled shape, from edge to edge. */
function Area({ line: { points: all }, height }: { line: Line; height: number }) {
  const ratings = all.map((point) => point.rating)
  const low = Math.min(...ratings)
  // A rating that hardly moved is drawn nearly flat.
  const span = Math.max(Math.max(...ratings) - low, 25)
  const points = ratings.map((rating, i) =>
    `${((i / (ratings.length - 1)) * WIDTH).toFixed(1)} ${(GROUND - height * (0.2 + 0.8 * ((rating - low) / span))).toFixed(1)}`)
  return <path d={`M0 ${GROUND}L${points.join('L')}L${WIDTH} ${GROUND}Z`} fill="var(--color-accent)" className="bar bar-up bar-area" />
}

/** In the order they stand on it, from the left, and how high. */
const STEPS = [{ place: 2, high: 0.66 }, { place: 1, high: 1 }, { place: 3, high: 0.4 }]

/** The first three on their steps, from edge to edge and with no gaps, so that it is one podium. */
function Podium({ steps, height }: { steps: Steps['steps']; height: number }) {
  const width = WIDTH / 3
  // Room for the name on the highest.
  const most = height - 76
  // All names in one size, clear of the edges.
  const font = Math.min(...steps.map(({ label }) => fit(label, 46, width - 90, 700)))
  return STEPS.map(({ place, high }, i) => {
    const step = steps[place - 1]
    if (!step) return null
    const x = i * width, middle = x + width / 2, y = GROUND - high * most
    const size = Math.min(210, high * most * 0.8)
    return (
      <g key={place} textAnchor="middle">
        <rect x={x} y={y} width={width} height={high * most} fill={step.lit ? 'var(--color-accent)' : INK} shapeRendering="crispEdges"
          className="bar bar-up" style={{ '--at': (3 - place) / 3 } as CSSProperties} />
        <g className="poster-land">
          <text x={middle} y={y - 24} fontSize={font} fontWeight="700">{step.label}</text>
          <text x={middle} y={y + 24 + size * 0.73} fontSize={size} fontWeight="800" fill={PAPER}>{place}</text>
        </g>
      </g>
    )
  })
}
