import type { ReactNode } from 'react'
import { formatDay } from '../data/day'
import { count } from './count'
import type { Named, Upset } from './wrapped'


/** What a card is about, the one big thing on it, and the detail under that. */
export function Card({ label, big, children }: { label: string; big: ReactNode; children?: ReactNode }) {
  return (
    <>
      <p className="wrapped-in text-lg text-muted">{label}</p>
      <p className="wrapped-in mt-1 text-5xl leading-tight font-bold break-words md:text-6xl">{big}</p>
      {children && <div className="wrapped-in mt-4 text-lg md:text-xl">{children}</div>}
    </>
  )
}

export function ToughestCard({ who: { name, matches, wins, expected } }: { who: Named }) {
  return (
    <Card label="Your toughest opponent" big={name}>
      <p>Beat you {matches - wins === matches ? `all ${matches} times` : `${count(matches - wins, 'time', 'times')} out of ${matches}`}.</p>
      <p>Going by the ratings, you should have won {Math.round(expected)}.</p>
    </Card>
  )
}

export function UpsetCard({ name, upset: { match, chance } }: { name: string; upset: Upset }) {
  const partner = [...match.winTeam].filter((one) => one !== name).join()
  return (
    <Card label="Your biggest upset" big={`${Math.round(chance * 100)}% chance`}>
      <p>And you and {partner} still beat {[...match.loseTeam].join(' and ')}.</p>
      {match.played && <p className="mt-2 text-base text-muted">{formatDay(match.played)}</p>}
    </Card>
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

export function RatingCard({ ratings, year, place }: { ratings: { day: string; elo: number }[]; year: string; place: string | null }) {
  const elos = ratings.map((r) => r.elo)
  const low = Math.min(...elos), high = Math.max(...elos)
  const span = Math.max(high - low, 40)
  const x = (i: number) => (ratings.length > 1 ? (i / (ratings.length - 1)) * 300 : 0) + 6
  const y = (elo: number) => 134 - ((elo - low) / span) * 120
  const top = ratings[elos.indexOf(high)]
  return (
    <Card label={`Your rating over ${year}`} big={Math.round(elos.at(-1)!)}>
      <svg viewBox="0 0 312 144" className="w-full" role="img" aria-label={`From ${Math.round(elos[0])} to ${Math.round(elos.at(-1)!)}`}>
        <path
          className="wrapped-line"
          pathLength={1}
          d={elos.map((elo, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(elo).toFixed(1)}`).join('')}
          fill="none" stroke="var(--color-fg)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
        />
        <circle cx={x(elos.length - 1)} cy={y(elos.at(-1)!)} r="5" fill="var(--color-accent)" />
      </svg>
      {place && <p className="mt-3">{place} overall.</p>}
      <p className="mt-2 text-base text-muted">You started the year at {Math.round(elos[0])}. Your highest was {Math.round(high)}, on {formatDay(top.day)}.</p>
    </Card>
  )
}
