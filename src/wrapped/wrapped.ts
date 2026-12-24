import type { PlayedMatch } from '../data/load'
import type { PlayerName } from '../engine/types'

/** Enough matches this year for a wrapped of the year. */
export const YEAR_MIN = 10
/** Or enough up to the end of it, with at least one this year, for a shorter one. */
export const ALL_TIME_MIN = 30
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
  /** All their matches of the year, left-handed ones too. */
  matches: number
  days: number
  /** The matches in the order played: right-handed only, as is everything below but `left`. */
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
  /** Their longest run of wins, the latest if there are several. */
  streak: PlayedMatch[]
  /** Matches played left-handed. */
  left: number
}

const over = (tally: Tally) => tally.wins - tally.expected

const everyone = (matches: PlayedMatch[]) =>
  new Set(matches.flatMap((match) => [...match.winTeam, ...match.loseTeam]))

/** `LoshaLeft` is Losha playing left-handed: a player of their own to the ratings, but the same person. */
const person = (name: PlayerName, known: Set<PlayerName>): PlayerName =>
  name.endsWith('Left') && known.has(name.slice(0, -4)) ? name.slice(0, -4) : name

export const personOf = (matches: PlayedMatch[], name: PlayerName) => person(name, everyone(matches))

export const inYear = (matches: PlayedMatch[], year: string) =>
  matches.filter((match) => match.played?.startsWith(`${year}-`))

/** Matches of each person, however they were playing. */
function countPeople(matches: PlayedMatch[], known: Set<PlayerName>): Map<PlayerName, number> {
  const counts = new Map<PlayerName, number>()
  for (const match of matches) {
    for (const name of [...match.winTeam, ...match.loseTeam]) {
      const who = person(name, known)
      counts.set(who, (counts.get(who) ?? 0) + 1)
    }
  }
  return counts
}

/** Who gets a wrapped, most matches of the year first. `short`: there on their all-time matches alone. */
export function wrappedPeople(all: PlayedMatch[], year: string): { name: PlayerName; matches: number; short: boolean }[] {
  const known = everyone(all)
  const ever = countPeople(all.filter((match) => !match.played || match.played < `${year}-99`), known)
  return [...countPeople(inYear(all, year), known)]
    .filter(([name, matches]) => matches >= YEAR_MIN || ever.get(name)! >= ALL_TIME_MIN)
    .map(([name, matches]) => ({ name, matches, short: matches < YEAR_MIN }))
    .sort((a, b) => b.matches - a.matches || a.name.localeCompare(b.name))
}

/** The last year someone played enough of, so a new year's first match does not take the old one's place. */
export function latestWrappedYear(all: PlayedMatch[]): string | null {
  const years = [...new Set(all.flatMap((match) => match.played?.slice(0, 4) ?? []))].sort().reverse()
  return years.find((year) => wrappedPeople(all, year).some((who) => !who.short)) ?? null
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
export function wrapPlayer(all: PlayedMatch[], name: PlayerName, year?: string): PlayerWrapped | null {
  const known = everyone(all)
  const matches = year ? inYear(all, year) : all
  const partners = new Tallies(), opponents = new Tallies()
  const played: PlayedMatch[] = [], wins: PlayedMatch[] = []
  const ratings: PlayerWrapped['ratings'] = []
  const days = new Set<string>()
  let run: PlayedMatch[] = [], streak: PlayedMatch[] = [], left = 0

  for (const match of matches) {
    for (const { team, others, won, chance } of teams(match)) {
      for (const player of team) {
        if (person(player, known) !== name) continue
        if (match.played) days.add(match.played)
        if (player !== name) {
          left += 1
          continue
        }
        for (const partner of team) if (partner !== name) partners.add(partner, won, chance)
        for (const opponent of others) opponents.add(opponent, won, chance)
        played.push(match)
        if (won) wins.push(match)
        run = won ? [...run, match] : []
        if (run.length >= streak.length) streak = run
        ratings.push({ day: match.played ?? '', elo: match.smoothedElos?.[name] ?? match.beforeElos[name] })
      }
    }
  }

  if (played.length + left === 0) return null
  const toughest = opponents.first(over, RIVAL_MIN)
  return {
    name,
    matches: played.length + left,
    days: days.size,
    played,
    ratings,
    partner: partners.first((tally) => -tally.matches),
    toughest: toughest && over(toughest) <= -RIVAL_GAP ? toughest : null,
    opponent: opponents.first((tally) => -tally.matches),
    upset: biggestUpset(wins),
    streak,
    left,
  }
}

/** Every game of the group's year, in the order played: whether this person was in it. */
export function groupGames(all: PlayedMatch[], year: string, name: PlayerName): boolean[] {
  const known = everyone(all)
  return inYear(all, year).map((match) =>
    [...match.winTeam, ...match.loseTeam].some((player) => person(player, known) === name))
}
