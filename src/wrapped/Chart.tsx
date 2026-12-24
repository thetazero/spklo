import type { CSSProperties } from 'react'
import type { Chart as Told } from './drawings'
import { ems, wrap } from './text'

/**
 * Separate bars on a line, with what they are written by them, so that nobody takes them for games. `base` is where they
 * stand if what is under them takes one line; with two they are that much shorter.
 */
export function Chart({ bars, from, width, base: usual, up: most, font }: Pick<Told, 'bars'> & {
  from: number; width: number; base: number; up: number; font: number
}) {
  const pitch = width / bars.length
  const thick = Math.min(pitch * 0.65, width * 0.2)
  const names = bars.map(({ under }) => (under ? wrap(under, font, pitch - font / 2, 700) : { lines: [], size: font }))
  // All in one size.
  const size = Math.min(...names.map((name) => name.size))
  const more = (Math.max(1, ...names.map(({ lines }) => lines.length)) - 1) * size * 1.2
  const base = usual - more, up = most - more
  return bars.map((bar, i) => {
    const left = from + i * pitch + (pitch - thick) / 2, middle = left + thick / 2
    // A number wider than the room of its bar begins at the bar, and stands over the lower ones after it.
    const long = ems(bar.over ?? '', 700) * font > pitch
    return (
      <g key={i} textAnchor="middle" fontSize={font} fontWeight={bar.lit ? 700 : 400} fill={bar.lit ? 'var(--color-accent)' : 'var(--color-fg)'}>
        <rect x={left} width={thick} y={base - bar.size * up} height={bar.size * up} className="bar bar-up" style={{ '--at': i / bars.length } as CSSProperties} />
        {bar.over && <text x={long ? left : middle} y={base - bar.size * up - font * 0.4} textAnchor={long ? 'start' : 'middle'}>{bar.over}</text>}
        {names[i].lines.map((line, j) => <text key={j} x={middle} y={base + font * 1.3 + j * size * 1.2} fontSize={size}>{line}</text>)}
      </g>
    )
  })
}

const WIDTH = 312, UP = 120, FONT = 14

/** On a card. */
export function CardChart({ bars }: Pick<Told, 'bars'>) {
  return (
    <svg viewBox={`0 0 ${WIDTH} ${UP + FONT * 3}`} className="w-full" aria-hidden="true">
      <Chart bars={bars} from={0} width={WIDTH} base={UP + FONT * 1.4} up={UP} font={FONT} />
    </svg>
  )
}
