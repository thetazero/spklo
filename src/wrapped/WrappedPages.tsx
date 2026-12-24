import type { ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Page } from '../components/Page'
import { ShareButton } from '../components/ShareButton'
import { formatDay } from '../data/day'
import type { PlayedMatch } from '../data/load'
import type { Engine } from '../engine/main'
import type { PlayerName } from '../engine/types'
import { everyoneLink, playerLink, wrappedLink } from './links'
import { Card, NamedCard, OverCard, RatingCard, SummaryCard, TopCard, UpsetCard } from './parts'
import { Story, type StoryCard } from './Story'
import {
  ALL_TIME_MIN, YEAR_MIN, latestWrappedYear, over, personOf, wrapGroup, wrapPlayer, wrappedPeople,
  type GroupWrapped, type Named, type PlayerWrapped,
} from './wrapped'

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const signed = (n: number) => {
  const size = Math.abs(n).toFixed(1)
  return size === '0.0' ? size : `${n < 0 ? '−' : '+'}${size}`
}
const ordinal = (n: number) => {
  const end = n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'
  return `${n}${end}`
}
/** Until the year is over its numbers still move. */
const soFar = (year: string) => (year === String(new Date().getFullYear()) ? `${year} so far` : year)

/** The cards there is something to put on. */
const cards = (all: (StoryCard | null)[]) => all.filter((card) => card !== null)
const card = (id: string, content: ReactNode): StoryCard => ({ id, content })

export function WrappedPage({ matches }: { matches: PlayedMatch[] }) {
  const { year = '' } = useParams()
  const people = wrappedPeople(matches, year)
  if (people.length === 0) return <Nothing year={year} />
  return (
    <Page title={`${year} wrapped`} intro={soFar(year) === year ? undefined : 'So far: it changes with every match until the year ends.'}>
      <ul className="border-t border-line">
        <Row to={everyoneLink(year)} name="Everyone" note="The whole group" />
        {people.map(({ name, matches }) => (
          <Row key={name} to={playerLink(year, name)} name={name} note={count(matches, 'match', 'matches')} />
        ))}
      </ul>
      <p className="px-4 py-4 text-sm text-muted md:px-0">
        For anyone with {YEAR_MIN} matches in {year}, or with {ALL_TIME_MIN} all-time and at least one in {year}.
      </p>
    </Page>
  )
}

function Row({ to, name, note }: { to: string; name: string; note: string }) {
  return (
    <li className="border-b border-line">
      <Link to={to} className="flex min-h-12 items-center justify-between gap-4 px-4 md:px-0">
        <span className="font-medium">{name}</span>
        <span className="text-sm text-muted">{note}</span>
      </Link>
    </li>
  )
}

function Nothing({ year }: { year: string }) {
  return (
    <Page title="Wrapped">
      <p className="px-4 text-muted md:px-0">There is no wrapped here for {year}.</p>
    </Page>
  )
}

export function WrappedEveryonePage({ matches }: { matches: PlayedMatch[] }) {
  const { year = '' } = useParams()
  const group = wrapGroup(matches, year)
  if (!group || wrappedPeople(matches, year).length === 0) return <Nothing year={year} />
  return <Story label={`${year} wrapped`} closeTo={wrappedLink(year)} cards={groupCards(group, year)} />
}

const top = (all: Named[]) => all.map((who) => ({ name: who.names.join(' + '), value: signed(over(who)) }))

function groupCards(group: GroupWrapped, year: string): StoryCard[] {
  const { mostOver, pairs, mostPlayed, upset, streak, biggestDay } = group
  return cards([
    card('start', (
      <Card label={`Spikeball, ${soFar(year)}`} big={count(group.matches, 'match', 'matches')}>
        <p>{count(group.players, 'player', 'players')} over {count(group.days, 'day', 'days')}.</p>
      </Card>
    )),
    mostOver.length > 0 ? card('over', (
      <TopCard label="Most wins above expected" rows={top(mostOver)}
        note={`What the ratings expected allows for who was on each side. From ${YEAR_MIN} matches.`} />
    )) : null,
    pairs.length > 0 ? card('pairs', (
      <TopCard label="Best pairs" rows={top(pairs)} note="By wins above expected, from 5 matches together." />
    )) : null,
    upset && card('upset', <UpsetCard label="Upset of the year" upset={upset} />),
    streak && card('streak', <Card label="Longest winning streak" big={`${streak.wins} in a row`}><p>{streak.name}</p></Card>),
    card('day', (
      <Card label="Biggest day" big={count(biggestDay.matches, 'match', 'matches')}>
        <p>{formatDay(biggestDay.day)}</p>
        <Link to={`/day/${biggestDay.day}`} className="mt-2 inline-flex min-h-11 items-center font-medium text-accent">See its recap</Link>
      </Card>
    )),
    card('played', <TopCard label="Most matches" rows={mostPlayed.map((who) => ({ name: who.name, value: String(who.matches) }))} />),
    card('end', (
      <SummaryCard title="Everyone" year={soFar(year)} rows={[
        ['Matches', group.matches],
        ['Players', group.players],
        ...(mostOver[0] ? [['Most above expected', `${mostOver[0].names[0]}, ${signed(over(mostOver[0]))}`] as [string, string]] : []),
        ...(pairs[0] ? [['Best pair', pairs[0].names.join(' + ')] as [string, string]] : []),
        ...(streak ? [['Longest streak', `${streak.name}, ${streak.wins}`] as [string, string]] : []),
        ['Most matches', mostPlayed[0].name],
      ]}>
        <ShareButton path={everyoneLink(year)} title={`Spikeball ${year} wrapped`} />
      </SummaryCard>
    )),
  ])
}

export function WrappedPlayerPage({ engine, matches }: { engine: Engine; matches: PlayedMatch[] }) {
  const { year = '', name = '' } = useParams()
  const who = personOf(matches, name)
  if (who !== name) return <Navigate to={playerLink(year, who)} replace />
  const entry = wrappedPeople(matches, year).find((one) => one.name === name)
  const wrapped = entry && wrapPlayer(matches, name, year)
  if (!wrapped) return <Nothing year={year} />

  // The rank is today's, so an earlier year goes without it.
  const rank = latestWrappedYear(matches) === year && engine.getPlayers().includes(name)
    ? { place: 1 + engine.getPlayers().filter((other) => engine.getElo(other) > engine.getElo(name)).length, elo: engine.getElo(name) }
    : null
  const everything = matches.filter((match) => !match.played || match.played < `${year}-99`)
  return (
    <Story
      key={name}
      label={`${name}, ${year}`}
      closeTo={wrappedLink(year)}
      cards={entry.short
        ? shortCards(wrapped, wrapPlayer(everything, name)!, year, rank)
        : playerCards(wrapped, year, rank)}
    />
  )
}

type Rank = { place: number; elo: number } | null

const start = ({ name, matches, days, left }: PlayerWrapped, year: string) => card('start', (
  <Card label={`Spikeball, ${soFar(year)}`} big={name}>
    <p>{count(matches, 'match', 'matches')} over {count(days, 'day', 'days')}.</p>
    {left && <p className="mt-2 text-base text-muted">Left-handed for {left.matches} of the matches.</p>}
  </Card>
))

const share = (name: PlayerName, year: string) => (
  <ShareButton path={playerLink(year, name)} title={`${name}'s ${year} in spikeball`} />
)

const rankRow = (rank: Rank): [string, string][] => rank ? [['Rating now', `${Math.round(rank.elo)}, ${ordinal(rank.place)}`]] : []

function playerCards(wrapped: PlayerWrapped, year: string, rank: Rank): StoryCard[] {
  const { name, tally, ratings, partner, rival, upset, streak, left } = wrapped
  return cards([
    start(wrapped, year),
    tally.matches > 0 ? card('over', <OverCard tally={tally} />) : null,
    ratings.length > 1 ? card('rating', <RatingCard ratings={ratings} year={year} />) : null,
    partner && card('partner', <NamedCard label="Best partner" how="together" who={partner} />),
    rival && card('rival', <NamedCard label="Toughest opponent" how="against them" who={rival} />),
    upset && card('upset', <UpsetCard label="Biggest upset" upset={upset} />),
    streak >= 3 ? card('streak', <Card label="Longest winning streak" big={`${streak} in a row`} />) : null,
    left && card('left', (
      <Card label="Left-handed" big={`Won ${left.wins} of ${left.matches}`}><p>The ratings expected {left.expected.toFixed(1)}.</p></Card>
    )),
    card('end', (
      <SummaryCard title={name} year={soFar(year)} rows={[
        ['Matches', wrapped.matches],
        ['Against expected', `${signed(over(tally))} wins`],
        ...rankRow(rank),
        ...(partner ? [['Best partner', partner.names[0]] as [string, string]] : []),
        ...(rival ? [['Toughest opponent', rival.names[0]] as [string, string]] : []),
        ...(streak >= 3 ? [['Longest streak', `${streak} wins`] as [string, string]] : []),
      ]}>{share(name, year)}</SummaryCard>
    )),
  ])
}

/** Too few matches to say much about the year, so it is those, and then everything before them. */
function shortCards(wrapped: PlayerWrapped, ever: PlayerWrapped, year: string, rank: Rank): StoryCard[] {
  const { name, played } = wrapped
  return cards([
    start(wrapped, year),
    played.length > 0 ? card('matches', (
      <>
        <p className="wrapped-in text-lg text-muted">In {year}</p>
        <ul className="wrapped-in mt-3 border-t border-line">
          {played.map((match, i) => {
            const won = match.winTeam.has(name)
            const [team, others] = won ? [match.winTeam, match.loseTeam] : [match.loseTeam, match.winTeam]
            return (
              <li key={i} className="border-b border-line py-2.5">
                <span className="font-semibold">{won ? 'Won' : 'Lost'}</span> with {[...team].filter((n) => n !== name).join()}
                <span className="block text-base text-muted">against {[...others].join(' + ')}</span>
              </li>
            )
          })}
        </ul>
      </>
    )) : null,
    rank && card('rank', <Card label="Rank now" big={ordinal(rank.place)}><p>Rated {Math.round(rank.elo)}.</p></Card>),
    card('ever', (
      <Card label="All-time" big={count(ever.matches, 'match', 'matches')}>
        <p>Won {ever.tally.wins} of {ever.tally.matches}, with {ever.tally.expected.toFixed(1)} expected.</p>
      </Card>
    )),
    ever.partner && card('partner', <NamedCard label="Best partner, all-time" how="together" who={ever.partner} />),
    ever.streak >= 3 ? card('streak', <Card label="Longest winning streak, all-time" big={`${ever.streak} in a row`} />) : null,
    card('end', (
      <SummaryCard title={name} year={soFar(year)} rows={[
        ['Matches', wrapped.matches],
        ...rankRow(rank),
        ['All-time matches', ever.matches],
        ...(ever.partner ? [['Best partner, all-time', ever.partner.names[0]] as [string, string]] : []),
        ...(ever.streak >= 3 ? [['Longest streak, all-time', `${ever.streak} wins`] as [string, string]] : []),
      ]}>{share(name, year)}</SummaryCard>
    )),
  ])
}
