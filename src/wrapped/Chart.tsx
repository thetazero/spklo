import type { CSSProperties } from 'react'
import type { Chart as Told } from './drawings'
import { ems } from './text'

/** Separate bars on a line, with what they are written by them, so that nobody takes them for games. */
export function Chart({ bars, from, width, base, up, font }: Pick<Told, 'bars'> & {
  from: number; width: number; base: number; up: number; font: number
}) {
  const pitch = width / bars.length
  const thick = Math.min(pitch * 0.65, width * 0.2)
  const wide = (text = '') => ems(text, 700) * font
  // Where not every bar has room for its label, only the lit ones have one.
  const room = bars.every(({ under }) => wide(under) <= pitch - font / 2)
  /** Over its bar, and over the number of a bar to the right that it would run into. */
  const height = (i: number): number => {
    const next = bars.flatMap(({ lit, over }, j) => (lit && over && j > i && (j - i) * pitch < wide(bars[i].over) + font / 3 ? [height(j) - font] : []))
    return Math.min(base - bars[i].size * up - font * 0.4, ...next)
  }
  return bars.map(({ size, over, under, lit }, i) => {
    const left = from + i * pitch + (pitch - thick) / 2, middle = left + thick / 2
    const half = wide(under) / 2
    // A number wider than the room of its bar begins at the bar, and stands over the lower ones after it.
    const long = wide(over) > pitch
    return (
      <g key={i} textAnchor="middle" fontSize={font} fontWeight={lit ? 700 : 400} fill={lit ? 'var(--color-accent)' : 'var(--color-fg)'}>
        <rect x={left} width={thick} y={base - size * up} height={size * up} className="bar bar-up" style={{ '--at': i / bars.length } as CSSProperties} />
        {(lit || room) && over && <text x={long ? left : middle} y={height(i)} textAnchor={long ? 'start' : 'middle'}>{over}</text>}
        {(lit || room) && under && <text x={Math.min(from + width - half, Math.max(from + half, middle))} y={base + font * 1.3}>{under}</text>}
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
