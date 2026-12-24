import type { ReactNode } from 'react'
import { formatDay } from '../data/day'
import type { PlayerName } from '../engine/types'
import { over, type Named, type Tally, type Upset } from './wrapped'

const both = (names: Iterable<PlayerName>) => [...names].join(' + ')
const record = ({ wins, matches }: Tally) => `Won ${wins} of ${matches}`

/** What a card is about, the one big thing on it, and the detail under that. */
export function Card({ label, big, children }: { label: string; big: ReactNode; children?: ReactNode }) {
  return (
    <>
      <p className="wrapped-in text-lg text-muted">{label}</p>
      <p className="wrapped-in mt-1 text-5xl leading-tight font-bold break-words">{big}</p>
      {children && <div className="wrapped-in mt-4 text-lg">{children}</div>}
    </>
  )
}

export function OverCard({ tally }: { tally: Tally }) {
  const gap = Math.abs(over(tally)).toFixed(1)
  const label = gap === '0.0' ? 'Wins, as many as expected' : over(tally) < 0 ? 'Wins below expected' : 'Wins above expected'
  return (
    <Card label={label} big={gap === '0.0' ? tally.wins : gap}>
      <p>{record(tally)}. The ratings expected {tally.expected.toFixed(1)}.</p>
      <p className="mt-2 text-base text-muted">That is the chance they gave before each match, added up, so it allows for who was on each side.</p>
    </Card>
  )
}

export function NamedCard({ label, who, how }: { label: string; who: Named; how: 'together' | 'against them' }) {
  return (
    <Card label={label} big={both(who.names)}>
      <p>{record(who)} {how}, with {who.expected.toFixed(1)} expected.</p>
    </Card>
  )
}

export function UpsetCard({ label, upset: { match, chance } }: { label: string; upset: Upset }) {
  return (
    <Card label={label} big={`${Math.round(chance * 100)}% chance`}>
      <p><span className="font-semibold">{both(match.winTeam)}</span> beat {both(match.loseTeam)}.</p>
      {match.played && <p className="mt-2 text-base text-muted">{formatDay(match.played)}</p>}
    </Card>
  )
}

/** First, second and third, with first the largest. */
export function TopCard({ label, note, rows }: { label: string; note?: string; rows: { name: string; value: string }[] }) {
  return (
    <>
      <p className="wrapped-in text-lg text-muted">{label}</p>
      {rows.map(({ name, value }, i) => (
        <div key={name} className="wrapped-in mt-3 flex items-baseline justify-between gap-4">
          <span className={`min-w-0 break-words ${i === 0 ? 'text-4xl font-bold' : 'text-xl'}`}>{name}</span>
          <span className={`shrink-0 ${i === 0 ? 'text-3xl font-bold' : 'text-xl'}`}>{value}</span>
        </div>
      ))}
      {note && <p className="wrapped-in mt-5 text-base text-muted">{note}</p>}
    </>
  )
}

/** The last card, made to be screenshotted. */
export function SummaryCard({ title, year, rows, children }: { title: string; year: string; rows: [string, ReactNode][]; children?: ReactNode }) {
  return (
    <>
      <p className="wrapped-in text-lg text-muted">Spikeball {year}</p>
      <p className="wrapped-in mt-1 text-4xl leading-tight font-bold break-words">{title}</p>
      <dl className="wrapped-in mt-5 border-t border-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
            <dt className="shrink-0 text-muted">{label}</dt>
            <dd className="min-w-0 text-right font-semibold break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {children && <div className="wrapped-in mt-4">{children}</div>}
    </>
  )
}

export function RatingCard({ ratings, year }: { ratings: { day: string; elo: number }[]; year: string }) {
  const elos = ratings.map((r) => r.elo)
  const low = Math.min(...elos), high = Math.max(...elos)
  const span = Math.max(high - low, 40)
  const x = (i: number) => (ratings.length > 1 ? (i / (ratings.length - 1)) * 300 : 0) + 6
  const y = (elo: number) => 134 - ((elo - low) / span) * 120
  const top = ratings[elos.indexOf(high)]
  return (
    <Card label={`Rating over ${year}`} big={Math.round(elos.at(-1)!)}>
      <svg viewBox="0 0 312 144" className="w-full" role="img" aria-label={`From ${Math.round(elos[0])} to ${Math.round(elos.at(-1)!)}`}>
        <path
          className="wrapped-line"
          pathLength={1}
          d={elos.map((elo, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(elo).toFixed(1)}`).join('')}
          fill="none" stroke="var(--color-fg)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
        />
        <circle cx={x(elos.length - 1)} cy={y(elos.at(-1)!)} r="5" fill="var(--color-accent)" />
      </svg>
      <p className="mt-3">Started at {Math.round(elos[0])}. Highest: {Math.round(high)}, on {formatDay(top.day)}.</p>
    </Card>
  )
}
