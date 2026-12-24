import type { PlayedMatch } from '../data/load'
import type { PlayerName } from '../engine/types'

/** Enough matches this year for a wrapped of the year. */
export const YEAR_MIN = 10
/** Or enough up to the end of it, with at least one this year, for a shorter one. */
export const ALL_TIME_MIN = 30
/** Matches with a partner or against an opponent before they can be anyone's best or toughest. */
const PERSONAL_MIN = 3
/** And this far from what was expected, in wins: less is nothing to speak of. */
const PERSONAL_GAP = 0.5
/** A win this likely or more is no upset. */
const UPSET_CHANCE = 0.45
/** The same for the best pair of everyone. */
const PAIR_MIN = 5

/** `expected` is the wins the model gave them, adding up its chance before each match. */
export interface Tally {
  matches: number
  wins: number
  expected: number
}
export type Named = Tally & { names: PlayerName[] }

export interface Upset {
  match: PlayedMatch
  chance: number
}

export interface PlayerWrapped {
  name: PlayerName
  /** All their matches of the year, left-handed ones too. */
  matches: number
  days: number
  /** Right-handed only, as is everything below but `left`. */
  tally: Tally
  /** The year's matches, in the order played. */
  played: PlayedMatch[]
  /** Their rating at each of those matches, as judged now. */
  ratings: { day: string; elo: number }[]
  partner: Named | null
  rival: Named | null
  upset: Upset | null
  streak: number
  left: Tally | null
}

export interface GroupWrapped {
  matches: number
  days: number
  players: number
  mostOver: Named[]
  pairs: Named[]
  mostPlayed: { name: PlayerName; matches: number }[]
  upset: Upset | null
  streak: { name: PlayerName; wins: number } | null
  biggestDay: { day: string; matches: number }
}

export const over = (tally: Tally) => tally.wins - tally.expected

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
  private readonly byKey = new Map<string, Named>()

  add(names: PlayerName[], won: boolean, chance: number) {
    const key = names.join('\n')
    const tally = this.byKey.get(key) ?? { names, matches: 0, wins: 0, expected: 0 }
    tally.matches += 1
    tally.wins += won ? 1 : 0
    tally.expected += chance
    this.byKey.set(key, tally)
  }

  /** Those with enough matches, most wins above expected first. */
  ranked(min: number): Named[] {
    return [...this.byKey.values()]
      .filter((tally) => tally.matches >= min)
      .sort((a, b) => over(b) - over(a) || b.matches - a.matches || a.names.join().localeCompare(b.names.join()))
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
  const own = new Tallies(), partners = new Tallies(), rivals = new Tallies(), left = new Tallies()
  const played: PlayedMatch[] = [], wins: PlayedMatch[] = []
  const ratings: PlayerWrapped['ratings'] = []
  const days = new Set<string>()
  let run = 0, streak = 0

  for (const match of matches) {
    for (const { team, others, won, chance } of teams(match)) {
      for (const player of team) {
        if (person(player, known) !== name) continue
        if (match.played) days.add(match.played)
        if (player !== name) {
          left.add([name], won, chance)
          continue
        }
        own.add([name], won, chance)
        for (const partner of team) if (partner !== name) partners.add([partner], won, chance)
        for (const rival of others) rivals.add([rival], won, chance)
        played.push(match)
        if (won) wins.push(match)
        run = won ? run + 1 : 0
        streak = Math.max(streak, run)
        ratings.push({ day: match.played ?? '', elo: match.smoothedElos?.[name] ?? match.beforeElos[name] })
      }
    }
  }

  const [tally = { matches: 0, wins: 0, expected: 0 }] = own.ranked(1)
  const [lefty = null] = left.ranked(1)
  if (tally.matches === 0 && !lefty) return null
  const partner = partners.ranked(PERSONAL_MIN)[0]
  const rival = rivals.ranked(PERSONAL_MIN).at(-1)
  return {
    name,
    matches: tally.matches + (lefty?.matches ?? 0),
    days: days.size,
    tally,
    played,
    ratings,
    partner: partner && over(partner) >= PERSONAL_GAP ? partner : null,
    rival: rival && over(rival) <= -PERSONAL_GAP ? rival : null,
    upset: biggestUpset(wins),
    streak,
    left: lefty,
  }
}

/** Everyone's year. It only names people for something good. */
export function wrapGroup(all: PlayedMatch[], year: string): GroupWrapped | null {
  const matches = inYear(all, year)
  if (matches.length === 0) return null
  const known = everyone(all)
  const own = new Tallies(), pairs = new Tallies()
  const running = new Map<PlayerName, number>(), days = new Map<string, number>()
  let streak: GroupWrapped['streak'] = null

  for (const match of matches) {
    days.set(match.played!, (days.get(match.played!) ?? 0) + 1)
    for (const { team, won, chance } of teams(match)) {
      pairs.add([...team].sort(), won, chance)
      for (const name of team) {
        own.add([name], won, chance)
        const wins = won ? (running.get(name) ?? 0) + 1 : 0
        running.set(name, wins)
        if (wins >= 3 && wins > (streak?.wins ?? 0)) streak = { name, wins }
      }
    }
  }

  const people = [...countPeople(matches, known)].map(([name, count]) => ({ name, matches: count }))
  const [day, count] = [...days].reduce((a, b) => (b[1] > a[1] ? b : a))
  const best = (tallies: Named[]) => tallies.filter((tally) => over(tally) > 0).slice(0, 3)
  return {
    matches: matches.length,
    days: days.size,
    players: people.length,
    mostOver: best(own.ranked(YEAR_MIN).filter(({ names: [name] }) => person(name, known) === name)),
    pairs: best(pairs.ranked(PAIR_MIN)),
    mostPlayed: people.sort((a, b) => b.matches - a.matches || a.name.localeCompare(b.name)).slice(0, 3),
    upset: biggestUpset(matches),
    streak,
    biggestDay: { day, matches: count },
  }
}
