import type { CSSProperties, ReactNode } from 'react'
import type { Bar } from './bars'
import type { Ending } from './headline'

/** About how wide the number is, in ems. */
const ems = (text: string) => [...text].reduce((sum, c) => sum + (c === ' ' ? 0.27 : c === '%' || c === '→' ? 0.98 : 0.6), 0)

/** The last card, made to be screenshotted: one number, and every match of the year under it. */
export function EndCard({ title, ending: { big, words, detail }, bars, line, children }: {
  title: string
  ending: Ending
  bars: Bar[]
  line: string
  children: ReactNode
}) {
  return (
    <>
      <p className="wrapped-in text-lg text-muted">{title}</p>
      <div className="end-land">
        <p className="end-big" style={{ '--ems': ems(big) } as CSSProperties}><span>{big}</span></p>
        {words && <p className="text-2xl font-bold">{words}</p>}
        {detail && <p className="mt-0.5 text-lg">{detail}</p>}
      </div>
      <Year bars={bars} />
      <p className="wrapped-in mt-4 text-base text-muted md:text-lg">{line}</p>
      <div className="wrapped-in mt-5">{children}</div>
    </>
  )
}

const WIDTH = 350
/** More bars than this in a row run together on a phone. */
const PER_ROW = 75

/** The least likely results have the longest bars, and the likeliest are still a good third of that. */
const length = ({ surprise }: Bar) => 0.36 + 0.64 * Math.min(1, surprise / 0.8)

/** A bar for each match: up for a win and down for a loss, and longer the less the ratings expected it. */
function Year({ bars }: { bars: Bar[] }) {
  const rows = Math.ceil(bars.length / PER_ROW)
  const perRow = Math.ceil(bars.length / rows)
  const width = Math.min(12, (WIDTH / perRow) * 0.64)
  const pitch = perRow > 1 ? (WIDTH - width) / (perRow - 1) : 0
  // The wins are drawn larger than the losses.
  const [up, down] = rows === 1 ? [72, 44] : rows === 2 ? [46, 26] : [32, 18]
  const row = up + down + 6
  const wins = bars.filter((bar) => bar.won).length
  return (
    <svg viewBox={`0 0 ${WIDTH} ${rows * row - 6}`} className="mt-6 w-full" role="img"
      aria-label={`${bars.length} games in the order played, ${wins} of them won`}>
      {bars.map((bar, i) => {
        const height = Math.max(width, (bar.won ? up : down) * length(bar))
        const zero = Math.floor(i / perRow) * row + up
        return (
          <rect key={i} x={(i % perRow) * pitch} y={bar.won ? zero - height : zero + 2} width={width} height={height} rx={width / 2}
            className={`end-bar ${bar.won ? 'end-won' : 'end-lost'} ${bar.lit ? 'end-lit' : ''}`} style={{ '--at': i / bars.length } as CSSProperties} />
        )
      })}
    </svg>
  )
}
