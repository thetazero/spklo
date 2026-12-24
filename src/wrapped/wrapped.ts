import type { PlayedMatch } from '../data/load'
import type { Variants } from '../data/variants'
import type { PlayerName } from '../engine/types'

/** Enough matches this year for a wrapped of the year. */
export const YEAR_MIN = 10
/** Or enough up to the end of it, with at least one this year, for a shorter one. */
export const ALL_TIME_MIN = 30
/** Matches left-handed or injured in a year before their rating is worth a line. */
const VARIANT_MIN = 5
/** Years since their first before there is a card about all of them. */
const ALL_TIME_YEARS = 2
/** Matches against an opponent, and wins short of what was expected, before they are the toughest. */
const RIVAL_MIN = 3
const RIVAL_GAP = 0.5
/** A win this likely or more is no upset. */
const UPSET_CHANCE = 0.45

/** `expected` is the wins the ratings gave them, adding up the chance before each match. */
export interface Tally {
  matches: number
  wins: number
  expected: number
}
export type Named = Tally & { name: PlayerName }

export interface Upset {
  match: PlayedMatch
  chance: number
}

export interface PlayerWrapped {
  name: PlayerName
  /** All their matches of the year, however they were playing. So are the people they played with and against. */
  matches: number
  wins: number
  days: number
  /** The matches played as `name` itself, in order: the ratings, the upset and the streak are of these alone. */
  played: PlayedMatch[]
  /** Their rating at each of those matches, as judged now. */
  ratings: { day: string; elo: number }[]
  /** Who they teamed up with most. */
  partner: Named | null
  /** Who most often beat them when the ratings said otherwise. */
  toughest: Named | null
  /** Who they faced most. */
  opponent: Named | null
  upset: Upset | null
  /** Wins in which they were the less likely side. */
  underdogWins: number
  /** How many of those the ratings expected, adding up the chance before each. */
  underdogExpected: number
  /** Their longest run of wins, the latest if there are several. */
  streak: PlayedMatch[]
  /** Matches played left-handed. */
  left: number
}

/** All the matches of someone who has played for years. The ratings are of `name` itself. */
export type AllTime = Pick<PlayerWrapped, 'matches' | 'wins' | 'ratings'> & { since: string }

/** Someone's year left-handed or injured, which has a rating of its own. */
export interface Variant {
  name: PlayerName
  /** Such as `left-handed`. */
  how: string
  ratings: PlayerWrapped['ratings']
  /** Which of all their matches of the year each of these was, and each of those the usual way: the first is 0. */
  at: number[]
  usualAt: number[]
}

const over = (tally: Tally) => tally.wins - tally.expected

const LEFT = 'left-handed'

export const inYear = (matches: PlayedMatch[], year: string) =>
  matches.filter((match) => match.played?.startsWith(`${year}-`))

/** Every match up to the end of the year. */
export const upTo = (matches: PlayedMatch[], year: string) =>
  matches.filter((match) => !match.played || match.played < `${year}-99`)

/** Matches of each person, however they were playing. */
function countPeople(matches: PlayedMatch[], { person }: Variants): Map<PlayerName, number> {
  const counts = new Map<PlayerName, number>()
  for (const match of matches) {
    for (const name of [...match.winTeam, ...match.loseTeam]) {
      const who = person(name)
      counts.set(who, (counts.get(who) ?? 0) + 1)
    }
  }
  return counts
}

/** Who gets a wrapped, most matches of the year first. `short`: there on their all-time matches alone. */
export function wrappedPeople(all: PlayedMatch[], variants: Variants, year: string): { name: PlayerName; matches: number; short: boolean }[] {
  const ever = countPeople(upTo(all, year), variants)
  return [...countPeople(inYear(all, year), variants)]
    .filter(([name, matches]) => matches >= YEAR_MIN || ever.get(name)! >= ALL_TIME_MIN)
    .map(([name, matches]) => ({ name, matches, short: matches < YEAR_MIN }))
    .sort((a, b) => b.matches - a.matches || a.name.localeCompare(b.name))
}

/** The last year someone played enough of, so a new year's first match does not take the old one's place. */
export function latestWrappedYear(all: PlayedMatch[], variants: Variants): string | null {
  const years = [...new Set(all.flatMap((match) => match.played?.slice(0, 4) ?? []))].sort().reverse()
  return years.find((year) => wrappedPeople(all, variants, year).some((who) => !who.short)) ?? null
}

class Tallies {
  private readonly byName = new Map<PlayerName, Named>()

  add(name: PlayerName, won: boolean, chance: number) {
    const tally = this.byName.get(name) ?? { name, matches: 0, wins: 0, expected: 0 }
    tally.matches += 1
    tally.wins += won ? 1 : 0
    tally.expected += chance
    this.byName.set(name, tally)
  }

  /** The first by `order`, then by most matches, then by name. */
  first(order: (tally: Named) => number, min = 1): Named | null {
    return [...this.byName.values()]
      .filter((tally) => tally.matches >= min)
      .sort((a, b) => order(a) - order(b) || b.matches - a.matches || a.name.localeCompare(b.name))[0] ?? null
  }
}

const ratingIn = (match: PlayedMatch, name: PlayerName) =>
  ({ day: match.played ?? '', elo: match.smoothedElos?.[name] ?? match.beforeElos[name] })

const teams = (match: PlayedMatch) => [
  { team: match.winTeam, others: match.loseTeam, won: true, chance: match.expectedWinProbability },
  { team: match.loseTeam, others: match.winTeam, won: false, chance: 1 - match.expectedWinProbability },
]

/** The win that was least likely, if any was by the underdogs. */
function biggestUpset(wins: PlayedMatch[]): Upset | null {
  const least = wins.reduce<PlayedMatch | null>(
    (a, b) => (a && a.expectedWinProbability <= b.expectedWinProbability ? a : b), null)
  return least && least.expectedWinProbability < UPSET_CHANCE ? { match: least, chance: least.expectedWinProbability } : null
}

/** One player's year, or all of their matches when no year is given. Null if they have none. */
export function wrapPlayer(all: PlayedMatch[], { person, how }: Variants, name: PlayerName, year?: string): PlayerWrapped | null {
  const matches = year ? inYear(all, year) : all
  const partners = new Tallies(), opponents = new Tallies()
  const played: PlayedMatch[] = [], wins: PlayedMatch[] = []
  const ratings: PlayerWrapped['ratings'] = []
  const days = new Set<string>()
  let run: PlayedMatch[] = [], streak: PlayedMatch[] = [], count = 0, winCount = 0, left = 0

  for (const match of matches) {
    for (const { team, others, won, chance } of teams(match)) {
      for (const player of team) {
        if (person(player) !== name) continue
        count += 1
        if (won) winCount += 1
        if (match.played) days.add(match.played)
        for (const partner of team) if (partner !== player) partners.add(person(partner), won, chance)
        for (const opponent of others) opponents.add(person(opponent), won, chance)
        if (player !== name) {
          if (how(player) === LEFT) left += 1
          continue
        }
        played.push(match)
        if (won) wins.push(match)
        run = won ? [...run, match] : []
        if (run.length >= streak.length) streak = run
        ratings.push(ratingIn(match, name))
      }
    }
  }

  if (count === 0) return null
  const toughest = opponents.first(over, RIVAL_MIN)
  const underdog = wins.filter((match) => match.expectedWinProbability < 0.5)
  return {
    name,
    matches: count,
    wins: winCount,
    days: days.size,
    played,
    ratings,
    partner: partners.first((tally) => -tally.matches),
    toughest: toughest && over(toughest) <= -RIVAL_GAP ? toughest : null,
    opponent: opponents.first((tally) => -tally.matches),
    upset: biggestUpset(wins),
    underdogWins: underdog.length,
    underdogExpected: underdog.reduce((sum, match) => sum + match.expectedWinProbability, 0),
    streak,
    left,
  }
}

/** The opponent worth a mention: the toughest, or else who they faced most. Nobody when they never beat them. */
export function rival({ toughest, opponent }: PlayerWrapped): { who: Named; tough: boolean } | null {
  const who = toughest ?? opponent
  return who && who.wins > 0 ? { who, tough: who === toughest } : null
}

/** A rating down this much over the year makes it a rough one. */
const FELL_MIN = 10

/** Whether the rating fell over these matches, by the numbers as shown. */
export const fell = (ratings: PlayerWrapped['ratings']) =>
  ratings.length > 0 && Math.round(ratings[0].elo) - Math.round(ratings.at(-1)!.elo) >= FELL_MIN

/** Everything up to the end of the year, for someone who first played at least two years before it. Only in the latest year. */
export function allTime(all: PlayedMatch[], variants: Variants, name: PlayerName, year: string): AllTime | null {
  if (latestWrappedYear(all, variants) !== year) return null
  const mine = upTo(all, year).filter((match) => [...match.winTeam, ...match.loseTeam].some((player) => variants.person(player) === name))
  const since = mine.flatMap((match) => match.played?.slice(0, 4) ?? []).sort()[0]
  if (!since || Number(year) - Number(since) < ALL_TIME_YEARS) return null
  const { matches, wins, ratings } = wrapPlayer(mine, variants, name)!
  return ratings.length > 1 ? { since, matches, wins, ratings } : null
}

/** Where someone is by matches played in the year, however they were playing. */
export function placeByGames(all: PlayedMatch[], variants: Variants, name: PlayerName, year: string): number {
  const counts = countPeople(inYear(all, year), variants)
  return 1 + [...counts.values()].filter((matches) => matches > (counts.get(name) ?? 0)).length
}

/** The other way they played most in the year, if that was often enough to say how good they are at it. */
export function mainVariant(all: PlayedMatch[], { person, how, selves }: Variants, name: PlayerName, year: string): Variant | null {
  const played = inYear(all, year).map((match) => ({ match, as: [...match.winTeam, ...match.loseTeam] }))
    .filter(({ as }) => as.some((player) => person(player) === name))
  const numbersAs = (one: PlayerName) => played.flatMap(({ as }, i) => (as.includes(one) ? i : []))
  return selves(name)
    .filter((other) => other !== name)
    .map((other): Variant => {
      const at = numbersAs(other)
      return {
        name: other,
        how: how(other)!,
        ratings: at.map((i) => ratingIn(played[i].match, other)),
        at,
        usualAt: numbersAs(name),
      }
    })
    .filter((variant) => variant.at.length >= VARIANT_MIN)
    .sort((a, b) => b.at.length - a.at.length)[0] ?? null
}

/** Every game of the group's year, in the order played: whether this person was in it. */
export function groupGames(all: PlayedMatch[], { person }: Variants, name: PlayerName, year: string): boolean[] {
  return inYear(all, year).map((match) =>
    [...match.winTeam, ...match.loseTeam].some((player) => person(player) === name))
}
