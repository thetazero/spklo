import type { ReactNode } from 'react'
import { formatDay } from '../data/day'
import { count } from './count'
import type { Ending } from './headline'
import type { Named, PlayerWrapped, Upset } from './wrapped'

type Ratings = PlayerWrapped['ratings']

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

/** The last card, made to be screenshotted. A headline too long for a line breaks before "in a row" or "+ name". */
export function EndCard({ title, ending: { kind, headline, under, stats }, ratings, children }: {
  title: string
  ending: Ending
  ratings: Ratings
  children: ReactNode
}) {
  return (
    <>
      <p className="wrapped-in text-lg text-muted">{title}</p>
      <p className={`wrapped-in mt-1 leading-tight font-bold break-words ${kind === 'upset' ? 'text-4xl md:text-5xl' : 'text-5xl md:text-6xl'}`}>
        {headline.replace('+ ', '+\u00a0').replace('in a row', 'in\u00a0a\u00a0row')}
      </p>
      <div className="wrapped-in mt-2 text-lg md:text-xl">
        {under && <p>{under}</p>}
        {kind === 'climb' && <RatingLine ratings={ratings} bare />}
      </div>
      <ul className="wrapped-in mt-6 space-y-1 text-lg text-muted md:text-xl">
        {stats.map((stat) => <li key={stat}>{stat}</li>)}
      </ul>
      <div className="wrapped-in mt-6">{children}</div>
    </>
  )
}

/** The group's games in the order played, one dot each, with the player's own lit. */
export function GroupCard({ games }: { games: boolean[] }) {
  const own = games.filter(Boolean).length
  const perRow = 15
  return (
    <Card label="The group played" big={count(games.length, 'game', 'games')}>
      <p>You were in {own === games.length ? 'every one' : own}</p>
      <svg viewBox={`0 0 ${perRow * 20} ${Math.ceil(games.length / perRow) * 20}`} className="mt-5 w-full" aria-hidden="true">
        {games.map((mine, i) => (
          <circle key={i} cx={(i % perRow) * 20 + 10} cy={Math.floor(i / perRow) * 20 + 10} r="6.5"
            fill={mine ? 'var(--color-fg)' : 'var(--color-line)'} />
        ))}
      </svg>
    </Card>
  )
}

/** `2026-09-07` as "Sep 7". */
const shortDay = (day: string) =>
  new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)))
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export function RatingCard({ ratings, year, place }: { ratings: Ratings; year: string; place: string | null }) {
  return (
    <Card label={`Your rating over ${year}`} big={Math.round(ratings.at(-1)!.elo)}>
      {place && <p>{place} overall</p>}
      <RatingLine ratings={ratings} />
    </Card>
  )
}

/** `bare`: only the line, and flatter, where its numbers are written beside it. */
function RatingLine({ ratings, bare = false }: { ratings: Ratings; bare?: boolean }) {
  const elos = ratings.map((r) => r.elo)
  const last = elos.length - 1
  const low = Math.min(...elos), high = Math.max(...elos)
  const top = elos.indexOf(high)
  // A year that hardly moved is drawn nearly flat.
  const span = Math.max(high - low, 25)
  const x = (i: number) => 6 + (i / Math.max(last, 1)) * 300
  const y = (elo: number) => 138 - ((elo - low) / span) * (bare ? 58 : 106)

  // The first rating is written on the side the line leaves free, and not where it would run into the highest.
  const early = elos.slice(0, 1 + Math.ceil(last / 3))
  const startAbove = early.reduce((sum, elo) => sum + elo, 0) / early.length < elos[0]
  // The last rating is the big number. A highest that is about the first or the last says nothing new.
  const showTop = !bare && high - elos[0] >= 2 && high - elos[last] >= 2
  const showStart = !bare && (!showTop || !startAbove || x(top) > 110)
  // Room for the numbers above and below the line, and no more.
  const from = y(high) - (bare ? 8 : 30), to = y(low) + (bare ? 8 : 26)
  const topAnchor = x(top) < 50 ? 'start' : x(top) > 262 ? 'end' : 'middle'

  return (
    <svg viewBox={`0 ${from} 312 ${to - from}`} className="mt-4 w-full overflow-visible" role="img"
      aria-label={`Started at ${Math.round(elos[0])}, highest ${Math.round(high)} on ${shortDay(ratings[top].day)}, now ${Math.round(elos[last])}`}>
      <path
        className="wrapped-line"
        pathLength={1}
        d={elos.map((elo, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(elo).toFixed(1)}`).join('')}
        fill="none" stroke="var(--color-fg)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      />
      <g fill="var(--color-muted)" fontSize="13">
        {showStart && <text x="2" y={y(elos[0]) + (startAbove ? -12 : 21)}>{Math.round(elos[0])}</text>}
        {showTop && (
          <>
            <circle cx={x(top)} cy={y(high)} r="3.5" fill="var(--color-fg)" />
            <text x={x(top)} y={y(high) - 12} textAnchor={topAnchor}>
              <tspan fill="var(--color-fg)" fontWeight="600">{Math.round(high)}</tspan> {shortDay(ratings[top].day)}
            </text>
          </>
        )}
      </g>
      <circle cx={x(last)} cy={y(elos[last])} r="5" fill="var(--color-accent)" />
    </svg>
  )
}
