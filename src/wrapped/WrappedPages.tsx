import type { ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Page } from '../components/Page'
import type { PlayedMatch } from '../data/load'
import type { Engine } from '../engine/main'
import type { PlayerName } from '../engine/types'
import { AllTimeCard } from './AllTimeCard'
import { barsOf } from './bars'
import { count } from './count'
import { EndCard } from './EndCard'
import { factsOf } from './facts'
import { ending, topPlace, type Rank } from './headline'
import { playerLink } from './links'
import { Card, GroupCard, ToughestCard, UpsetCard } from './parts'
import { RatingCard } from './RatingCard'
import { StreakCard } from './StreakCard'
import { VariantCard } from './VariantCard'
import { Story, type StoryCard } from './Story'
import {
  ALL_TIME_MIN, YEAR_MIN, allTime, fell, groupGames, inYear, latestWrappedYear, mainVariant, personOf, rival, wrapPlayer, wrappedPeople, type AllTime,
  type PlayerWrapped, type Variant,
} from './wrapped'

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
  const rankOf = (player: PlayerName): Rank | null => latestWrappedYear(matches) === year && engine.getPlayers().includes(player)
    ? { place: 1 + engine.getPlayers().filter((other) => engine.getElo(other) > engine.getElo(player)).length, elo: engine.getElo(player) }
    : null
  const rank = rankOf(name)
  const variant = mainVariant(matches, name, year)
  const variantRank = variant && rankOf(variant.name)
  const group = groupGames(matches, year, name)
  const everything = matches.filter((match) => !match.played || match.played < `${year}-99`)
  // After a rough year, its line would only show the same fall again.
  const since = fell(wrapped.ratings) ? null : allTime(matches, name, year)
  return (
    <Story
      key={name}
      label={`${name}, ${year}`}
      cards={entry.short
        ? shortCards(wrapped, wrapPlayer(everything, name)!, everything, group, year, rank, since)
        : playerCards(wrapped, everything, group, year, rank, variantRank && { ...variant, place: topPlace(variantRank) }, since)}
    />
  )
}

const games = (n: number) => count(n, 'game', 'games')

/** `leftCard`: there is a card about their left-handed games, so this one need not mention them. */
const start = ({ name, matches, days, left }: PlayerWrapped, year: string, leftCard = false) => card('start', (
  <Card words label={`${name}, your ${soFar(year)}`} big={games(matches)}>
    {days > 1 ? <p>Over {days} days</p> : matches > 1 ? <p>All in one day</p> : null}
    {left > 0 && !leftCard && <p className="mt-2 text-base text-muted">You played {left} of the games left-handed.</p>}
  </Card>
))

/** With `ever`, few games this year: then the poster is of all their games. */
const end = (wrapped: PlayerWrapped, all: PlayedMatch[], year: string, rank: Rank | null, ever?: PlayerWrapped): StoryCard => {
  const { name, ratings } = wrapped
  const best = ending(wrapped, rank)
  const matches = ever ? all : inYear(all, year)
  return {
    id: 'end',
    content: (replay) => (
      <EndCard name={name} year={year} ending={best} bars={barsOf(matches, name, best.lit)} elos={ratings.map((r) => r.elo)}
        facts={factsOf(best, wrapped, matches, all, rank, ever)} onReplay={replay} />
    ),
  }
}

const allTimeCard = (since: AllTime, year: string) => card('since', <AllTimeCard ever={since} year={year} />)

function playerCards(
  wrapped: PlayerWrapped, all: PlayedMatch[], group: boolean[], year: string, rank: Rank | null,
  variant: (Variant & { place: string | null }) | null, since: AllTime | null,
): StoryCard[] {
  const { name, ratings, partner, upset, streak } = wrapped
  const faced = rival(wrapped)
  const compared = ratings.length > 0 ? variant : null
  return cards([
    start(wrapped, year, compared?.how === 'left'),
    partner && card('partner', <Card words label="You teamed up most with" big={partner.name}><p>{games(partner.matches)}</p></Card>),
    faced && card('against', faced.tough ? <ToughestCard who={faced.who} /> : (
      <Card words label="You faced most" big={faced.who.name}><p>You won {faced.who.wins} of {faced.who.matches}</p></Card>
    )),
    upset && card('upset', <UpsetCard name={name} upset={upset} />),
    streak.length >= 3 ? card('streak', <StreakCard label="Your longest winning streak" name={name} streak={streak} />) : null,
    ratings.length > 1 ? card('rating', <RatingCard ratings={ratings} year={year} place={topPlace(rank)} />) : null,
    since && allTimeCard(since, year),
    compared && card('variant', <VariantCard usual={ratings} variant={compared} place={compared.place} />),
    card('group', <GroupCard games={group} year={year} />),
    end(wrapped, all, year, rank),
  ])
}

/** Too few games to say much about the year, so it is those, and then everything before them. */
function shortCards(
  wrapped: PlayerWrapped, ever: PlayerWrapped, all: PlayedMatch[], group: boolean[], year: string, rank: Rank | null, since: AllTime | null,
): StoryCard[] {
  const { name, played } = wrapped
  const place = topPlace(rank)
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
    since ? allTimeCard(since, year) : card('ever', <Card words label="All-time" big={games(ever.matches)} />),
    ever.partner && card('partner', (
      <Card words label="All-time, you teamed up most with" big={ever.partner.name}><p>{games(ever.partner.matches)}</p></Card>
    )),
    ever.streak.length >= 3 ? card('streak', <StreakCard label="Your all-time longest winning streak" name={name} streak={ever.streak} />) : null,
    place && rank ? card('rank', <Card words label="Your rank now" big={place}>{!since && <p>Rated {Math.round(rank.elo)}.</p>}</Card>) : null,
    card('group', <GroupCard games={group} year={year} />),
    end(wrapped, all, year, rank, ever),
  ])
}
