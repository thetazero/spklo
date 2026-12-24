import type { ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Page } from '../components/Page'
import { ShareButton } from '../components/ShareButton'
import type { PlayedMatch } from '../data/load'
import type { Engine } from '../engine/main'
import type { PlayerName } from '../engine/types'
import { count } from './count'
import { playerLink, wrappedLink } from './links'
import { Card, RatingCard, SummaryCard, ToughestCard, UpsetCard } from './parts'
import { Story, type StoryCard } from './Story'
import {
  ALL_TIME_MIN, YEAR_MIN, groupYear, latestWrappedYear, personOf, wrapPlayer, wrappedPeople, type PlayerWrapped,
} from './wrapped'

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
    <Page title={`${year} wrapped`} intro={soFar(year) === year ? undefined : 'So far: it changes with every game until the year ends.'}>
      <ul className="border-t border-line">
        {people.map(({ name, matches }) => (
          <PersonRow key={name} to={playerLink(year, name)} name={name} note={count(matches, 'game', 'games')} />
        ))}
      </ul>
      <p className="px-4 py-4 text-sm text-muted md:px-0">
        For anyone with {YEAR_MIN} games in {year}, or with {ALL_TIME_MIN} all-time and at least one in {year}.
      </p>
    </Page>
  )
}

function PersonRow({ to, name, note }: { to: string; name: string; note: string }) {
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
  const group = groupYear(matches, year)
  const everything = matches.filter((match) => !match.played || match.played < `${year}-99`)
  return (
    <Story
      key={name}
      label={`${name}, ${year}`}
      closeTo={wrappedLink(year)}
      cards={entry.short
        ? shortCards(wrapped, wrapPlayer(everything, name)!, group, year, rank)
        : playerCards(wrapped, group, year, rank)}
    />
  )
}

type Rank = { place: number; elo: number } | null
type Group = ReturnType<typeof groupYear>
type Row = [string, ReactNode]

const games = (n: number) => count(n, 'game', 'games')

const start = ({ name, matches, days, left }: PlayerWrapped, year: string) => card('start', (
  <Card label={`${name}, your ${soFar(year)}`} big={games(matches)}>
    <p>Over {count(days, 'day', 'days')} of spikeball.</p>
    {left > 0 && <p className="mt-2 text-base text-muted">You played {left} of the games left-handed.</p>}
  </Card>
))

const allOfUs = (group: Group, matches: number) => card('group', (
  <Card label="All of us" big={games(group.matches)}>
    <p>{group.people} people over {count(group.days, 'day', 'days')}.</p>
    <p>You played in {matches} of the games.</p>
  </Card>
))

const share = (name: PlayerName, year: string) => (
  <ShareButton path={playerLink(year, name)} title={`${name}'s ${year} in spikeball`} />
)

const rankRow = (rank: Rank): Row[] => rank ? [['Rating now', `${Math.round(rank.elo)}, ${ordinal(rank.place)}`]] : []

function playerCards(wrapped: PlayerWrapped, group: Group, year: string, rank: Rank): StoryCard[] {
  const { name, matches, ratings, partner, toughest, opponent, upset, streak } = wrapped
  const against: Row[] = toughest ? [['Toughest opponent', toughest.name]] : opponent ? [['Faced most', opponent.name]] : []
  return cards([
    start(wrapped, year),
    partner && card('partner', <Card label="You teamed up most with" big={partner.name}><p>{games(partner.matches)} together.</p></Card>),
    toughest ? card('against', <ToughestCard who={toughest} />)
      : opponent && card('against', (
        <Card label="You faced most" big={opponent.name}><p>{games(opponent.matches)}, and you won {opponent.wins}.</p></Card>
      )),
    upset && card('upset', <UpsetCard name={name} upset={upset} />),
    streak >= 3 ? card('streak', <Card label="Your best run" big={`${streak} wins`}><p>In a row.</p></Card>) : null,
    ratings.length > 1 ? card('rating', <RatingCard ratings={ratings} year={year} place={rank && ordinal(rank.place)} />) : null,
    allOfUs(group, matches),
    card('end', (
      <SummaryCard title={name} year={soFar(year)} rows={[
        ['Games', matches],
        ...(partner ? [['Teamed up most with', partner.name] as Row] : []),
        ...against,
        ...(upset ? [['Biggest upset', `${Math.round(upset.chance * 100)}% chance`] as Row] : []),
        ...(streak >= 3 ? [['Best run', `${streak} wins`] as Row] : []),
        ...rankRow(rank),
      ]}>{share(name, year)}</SummaryCard>
    )),
  ])
}

/** Too few games to say much about the year, so it is those, and then everything before them. */
function shortCards(wrapped: PlayerWrapped, ever: PlayerWrapped, group: Group, year: string, rank: Rank): StoryCard[] {
  const { name, matches, played } = wrapped
  return cards([
    start(wrapped, year),
    played.length > 0 ? card('games', (
      <>
        <p className="wrapped-in text-lg text-muted">Your {year}</p>
        <ul className="wrapped-in mt-3 border-t border-line">
          {played.map((match, i) => {
            const won = match.winTeam.has(name)
            const [team, others] = won ? [match.winTeam, match.loseTeam] : [match.loseTeam, match.winTeam]
            return (
              <li key={i} className="border-b border-line py-2.5">
                <span className="font-semibold">{won ? 'Won' : 'Lost'}</span> with {[...team].filter((n) => n !== name).join()}
                <span className="block text-base text-muted">against {[...others].join(' and ')}</span>
              </li>
            )
          })}
        </ul>
      </>
    )) : null,
    card('ever', <Card label="All-time" big={games(ever.matches)} />),
    ever.partner && card('partner', (
      <Card label="All-time, you teamed up most with" big={ever.partner.name}><p>{games(ever.partner.matches)} together.</p></Card>
    )),
    ever.streak >= 3 ? card('streak', <Card label="Your best run, all-time" big={`${ever.streak} wins`}><p>In a row.</p></Card>) : null,
    rank && card('rank', <Card label="Your rank now" big={ordinal(rank.place)}><p>Rated {Math.round(rank.elo)}.</p></Card>),
    allOfUs(group, matches),
    card('end', (
      <SummaryCard title={name} year={soFar(year)} rows={[
        ['Games', matches],
        ['All-time games', ever.matches],
        ...(ever.partner ? [['All-time, teamed up most with', ever.partner.name] as Row] : []),
        ...(ever.streak >= 3 ? [['All-time best run', `${ever.streak} wins`] as Row] : []),
        ...rankRow(rank),
      ]}>{share(name, year)}</SummaryCard>
    )),
  ])
}
