import type { CSSProperties, ReactNode } from 'react'
import { inRows, type Bar } from './bars'
import type { Ending } from './headline'

/** About how wide the number is, in ems. */
const ems = (text: string) => [...text].reduce((sum, c) => sum + (c === ' ' ? 0.27 : c === '%' || c === '→' ? 0.98 : 0.6), 0)

/** The last card, made to be screenshotted: one number, and the year's matches under it. */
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
        <p className={`end-big ${detail.length ? 'end-names' : ''}`} style={{ '--ems': ems(big) } as CSSProperties}><span>{big}</span></p>
        {words && <p className="text-2xl font-bold">{words}</p>}
        {detail.length > 0 && (
          <p className="mt-0.5 text-lg max-[22rem]:text-base">
            {detail.map((part) => <span key={part} className="mr-[0.25em] inline-block">{part}</span>)}
          </p>
        )}
      </div>
      <Year bars={bars} />
      <p className="wrapped-in mt-3 [@media(max-height:43rem)]:mt-2 text-base text-balance text-muted">{line}</p>
      <div className="wrapped-in mt-4 [@media(max-height:43rem)]:mt-3">{children}</div>
    </>
  )
}

const WIDTH = 350

/** The least likely results have the longest bars, and the likeliest are still a good third of that. */
const length = ({ surprise }: Bar) => 0.36 + 0.64 * Math.min(1, surprise / 0.8)

/** A bar for each match: up for a win and down for a loss, and longer the less the ratings expected it. */
function Year({ bars }: { bars: Bar[] }) {
  const lines = inRows(bars)
  const rows = lines.length
  const width = Math.min(12, (WIDTH / Math.max(...lines.map((line) => line.length))) * 0.64)
  // The wins are drawn larger than the losses.
  const [up, down] = rows === 1 ? [72, 44] : rows === 2 ? [46, 26] : [28, 15]
  const row = up + down + 6
  const height = rows * row - 6
  const wins = bars.filter((bar) => bar.won).length
  return (
    <svg viewBox={`0 0 ${WIDTH} ${height}`} preserveAspectRatio="none" className="end-year mt-5 [@media(max-height:43rem)]:mt-3" style={{ '--height': height } as CSSProperties} role="img"
      aria-label={`${bars.length} games shown in the order played, ${wins} of them won`}>
      {lines.flatMap((line, r) => line.map((bar, i) => {
        const at = bars.indexOf(bar)
        // Each row fills the width.
        const pitch = line.length > 1 ? (WIDTH - width) / (line.length - 1) : 0
        const size = Math.max(width, (bar.won ? up : down) * length(bar))
        const zero = r * row + up
        return (
          <rect key={at} x={i * pitch} y={bar.won ? zero - size : zero + 2} width={width} height={size} rx={width / 2}
            className={`end-bar ${bar.won ? 'end-won' : 'end-lost'} ${bar.lit ? 'end-lit' : ''}`} style={{ '--at': at / bars.length } as CSSProperties} />
        )
      }))}
    </svg>
  )
}
