import { Link, Navigate, useParams } from 'react-router-dom'
import { Page } from '../components/Page'
import { PlayerLabel, TeamLabel } from '../components/PlayerLabel'
import type { PlayedMatch } from '../data/load'
import { useVariants, type Variants } from '../data/variants'
import type { Engine } from '../engine/main'
import type { PlayerName } from '../engine/types'
import { AllTimeCard } from './AllTimeCard'
import { barsOf } from './bars'
import { chosenCards, type CardId } from './chapters'
import { count } from './count'
import { EndCard } from './EndCard'
import { factsOf } from './facts'
import { ending, topPlace, type Rank } from './headline'
import { playerLink } from './links'
import { Card, StartCard, ToughestCard, UnderdogCard, UpsetCard } from './parts'
import { RatingCard } from './RatingCard'
import { streakRecord, type StreakRecord } from './record'
import { StreakCard } from './StreakCard'
import { Story, type StoryCard } from './Story'
import {
  ALL_TIME_MIN, YEAR_MIN, allTime, fell, groupGames, inYear, latestWrappedYear, mainVariant, placeByGames, rival, upTo, wrapPlayer, wrappedPeople, type AllTime,
  type PlayerWrapped, type Variant,
} from './wrapped'

/** Until the year is over its numbers still move. */
const soFar = (year: string) => (year === String(new Date().getFullYear()) ? `${year} so far` : year)

export function WrappedPage({ matches }: { matches: PlayedMatch[] }) {
  const { year = '' } = useParams()
  const people = wrappedPeople(matches, useVariants(), year)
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
  const variants = useVariants()
  const who = variants.person(name)
  if (who !== name) return <Navigate to={playerLink(year, who)} replace />
  const entry = wrappedPeople(matches, variants, year).find((one) => one.name === name)
  const wrapped = entry && wrapPlayer(matches, variants, name, year)
  if (!wrapped) return <Nothing year={year} />

  // The rank is today's, so an earlier year goes without it.
  const rankOf = (player: PlayerName): Rank | null => latestWrappedYear(matches, variants) === year && engine.getPlayers().includes(player)
    ? { place: 1 + engine.getPlayers().filter((other) => engine.getElo(other) > engine.getElo(player)).length, elo: engine.getElo(player) }
    : null
  const everything = upTo(matches, year)
  const variant = mainVariant(matches, variants, name, year)
  return (
    <Story
      key={name}
      label={`${name}, ${year}`}
      cards={cardsOf({
        year,
        wrapped,
        all: everything,
        // Too few games to say much about the year, so it is of everything before them too.
        ever: entry.short ? wrapPlayer(everything, variants, name)! : undefined,
        group: groupGames(matches, variants, name, year),
        most: placeByGames(matches, variants, name, year),
        rank: rankOf(name),
        variant: variant && { ...variant, place: topPlace(rankOf(variant.name)) },
        // After a rough year, its line would only show the same fall again.
        since: fell(wrapped.ratings) ? null : allTime(matches, variants, name, year),
        variants,
        record: streakRecord(matches, variants, name, year, entry.short),
      })}
    />
  )
}

const games = (n: number) => count(n, 'game', 'games')

interface Told {
  year: string
  wrapped: PlayerWrapped
  /** Every match up to the end of the year. */
  all: PlayedMatch[]
  ever?: PlayerWrapped
  group: boolean[]
  most: number
  rank: Rank | null
  variant: (Variant & { place: string | null }) | null
  since: AllTime | null
  variants: Variants
  /** Of the streak on their card. */
  record: StreakRecord | null
}

/** What is on each card. Which of them there are is up to `chosenCards`. */
function cardsOf(told: Told): StoryCard[] {
  const { year, wrapped, all, ever, group, most, rank, variant, since, variants, record } = told
  const { name, days, ratings, played } = wrapped
  const { partner, streak } = ever ?? wrapped
  const ids = chosenCards(told)
  const folded = ids.includes('rating') ? variant : null

  const content: Record<CardId, () => StoryCard['content']> = {
    start: () => (
      <StartCard label={`${name}, your ${soFar(year)}`} group={group} place={most} days={days} left={folded?.how === 'left-handed' ? 0 : wrapped.left} />
    ),
    games: () => <GamesCard label={`Your ${year}`} name={name} played={played} />,
    partner: () => (
      <Card words label={ever ? 'All-time, you teamed up most with' : 'You teamed up most with'} big={partner!.name}><p>{games(partner!.matches)}</p></Card>
    ),
    rival: () => {
      const { who, tough } = rival(wrapped)!
      return tough ? <ToughestCard who={who} />
        : <Card words label="You faced most" big={who.name}><p>You won {who.wins} of {who.matches}</p></Card>
    },
    underdog: () => <UnderdogCard wins={wrapped.underdogWins} expected={wrapped.underdogExpected} all={wrapped.underdogWins === wrapped.wins} />,
    streak: () => <StreakCard label={`Your ${ever ? 'all-time ' : ''}longest winning streak`} name={name} streak={streak} record={record?.card} />,
    upset: () => <UpsetCard name={name} upset={wrapped.upset!} />,
    rating: () => <RatingCard ratings={ratings} year={year} place={topPlace(rank)} variant={folded} />,
    place: () => <Card words label="Your rank now" big={topPlace(rank)!}>{!since && <p>Rated {Math.round(rank!.elo)}.</p>}</Card>,
    since: () => <AllTimeCard ever={since!} year={year} />,
    ever: () => <Card words label="All-time" big={games(ever!.matches)} />,
    end: () => {
      const best = ending(wrapped, rank, { label: variants.label, record: ever ? null : record })
      const matches = ever ? all : inYear(all, year)
      return (replay) => (
        <EndCard name={name} year={year} ending={best} bars={barsOf(matches, name, best.lit)} elos={ratings.map((r) => r.elo)}
          facts={factsOf(best, wrapped, matches, variants, rank, ever)} onReplay={replay} />
      )
    },
  }
  return ids.map((id) => ({ id, content: content[id]() }))
}

/** Each game, for someone with only a few. */
function GamesCard({ label, name, played }: { label: string; name: PlayerName; played: PlayedMatch[] }) {
  return (
    <>
      <p className="wrapped-in text-lg text-muted">{label}</p>
      <ul className="wrapped-in mt-3 border-t border-line">
        {played.map((match, i) => {
          const won = match.winTeam.has(name)
          const [team, others] = won ? [match.winTeam, match.loseTeam] : [match.loseTeam, match.winTeam]
          return (
            <li key={i} className="border-b border-line py-2.5">
              <span className="font-semibold">{won ? 'Won' : 'Lost'}</span> with <PlayerLabel name={[...team].filter((n) => n !== name)[0]} />
              <span className="block text-base text-muted">against <TeamLabel names={others} between=" and " /></span>
            </li>
          )
        })}
      </ul>
    </>
  )
}
