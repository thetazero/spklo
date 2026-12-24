import { toMatch, type Game } from '../data/load'
import type { Variants } from '../data/variants'
import { createEngine, DEFAULT_WHR_CONFIG } from '../engine/main'
import type { MatchAnalysis, PlayerName } from '../engine/types'

/*
 * The only file that knows about dates, variants and the rating engine. It turns the list of games into what each
 * person did in a year. A year sees no game after its December 31, so its stories stay the same in later years.
 */

/** A game from one person's side. */
export interface MyGame {
  id: number
  day: string | null
  won: boolean
  /** The name on the sheet, which may be a variant. */
  as: PlayerName
  /** "left-handed", or null for the usual self. */
  how: string | null
  /** The people, whichever way they played. */
  partner: string
  against: string[]
  /** The names to show: "Losha (left-handed)" where the variant played. */
  labels: { me: string; partner: string; against: string[] }
  /** Their own chance before the game. */
  chance: number
  /** What `as` was rated right before the game and right after it, without anything that came later. */
  before: number
  rating: number
}

export interface Place {
  as: PlayerName
  /** "Losha (left-handed)" */
  label: string
  /** "left-handed", or null for the usual self. */
  how: string | null
  place: number
}

/** One person, their variants included. */
export interface Person {
  name: string
  games: MyGame[]
  /** Without variants: for the rating and streaks. */
  usual: MyGame[]
  /** Best first, and only the ones worth telling, so that no rule can tell anyone a low place. */
  places: Place[]
  /** At the end of the year, as shown. Null under 10 games. */
  rating: number | null
  /**
   * From before the first game of the year to the end. Null without a rating, and for a line that begins with their very
   * first game: that shows how the ratings got to know them, and not how they changed.
   */
  climb: { from: number; to: number; gain: number } | null
  /** Their very first game was this year. */
  newcomer: boolean
}

export interface Period {
  year: number
  /** All years up to this one: for people with a long past and few games this year. */
  allTime: boolean
  /** "in 2026", "since 2021". */
  when: string
  /** Puts "Since 2021, " before a sentence that is about more than the year. */
  open: (sentence: string) => string
  /** Every game of the group in the period, in the order played. */
  ids: number[]
  /** The first three in the ratings at the end, the best first, as shown: "Neel (injured)". */
  podium: string[]
  /** Every name's rating at the end, the best first. Without the names, so that nothing can tell who is last. */
  ratings: number[]
  people: Person[]
}

/** Always told as a finished one. The links go out on January 1. */
export interface Year {
  year: number
  variants: Variants
  period: (allTime: boolean) => Period
  /** Everyone as they stood before the year, to know what is a record. */
  before: Person[]
  /** The year of the person's first game, null if it has no date. */
  firstYear: (name: string) => number | null
}

export interface YearInput {
  games: Game[]
  /** What the site worked out for the same games, in the same order. */
  analyses: MatchAnalysis[]
  variants: Variants
  year: number
}

export const MIN_GAMES = 10
const LOWEST_PLACE = 10

const yearOf = (day: string | null) => (day === null ? null : Number(day.slice(0, 4)))

export function makeYear({ games, analyses, variants, year }: YearInput): Year {
  // The server sorts by day, undated first, so this is a stretch from the start.
  const known = games.filter((game) => game.played === null || yearOf(game.played)! <= year)
  const { before, after } = ratingsOf(known, analyses, games.length)

  const last = new Map<PlayerName, number>()
  const played = new Map<string, MyGame[]>()
  known.forEach((game, i) => {
    const winChance = analyses[i].expectedWinProbability
    for (const won of [true, false]) {
      const [team, others] = won ? [game.win, game.lose] : [game.lose, game.win]
      team.forEach((as, seat) => {
        const partner = team[1 - seat]
        const name = variants.person(as)
        last.set(as, after[i][as])
        if (!played.has(name)) played.set(name, [])
        played.get(name)!.push({
          id: game.id,
          day: game.played,
          won,
          as,
          how: variants.how(as),
          partner: variants.person(partner),
          against: others.map(variants.person),
          labels: { me: variants.label(as), partner: variants.label(partner), against: others.map(variants.label) },
          chance: won ? winChance : 1 - winChance,
          before: before[i][as],
          rating: after[i][as],
        })
      })
    }
  })

  // A place counts names, as the players page does. With few players, only the upper half is a place to be proud of.
  const table = [...last].sort((a, b) => b[1] - a[1])
  const places = table
    .map(([as], i): Place => ({ as, label: variants.label(as), how: variants.how(as), place: i + 1 }))
    .slice(0, Math.min(LOWEST_PLACE, Math.floor(last.size / 2)))
  const firstYear = (name: string) => {
    const mine = played.get(name)
    return mine && mine.every((game) => game.day !== null) ? yearOf(mine[0].day) : null
  }

  const people = (counts: (game: { day: string | null }) => boolean, allTime = false): Person[] =>
    [...played].flatMap(([name, all]) => {
      const mine = all.filter(counts)
      if (mine.length === 0) return []
      const usual = mine.filter((game) => game.as === name)
      return {
        name,
        games: mine,
        usual,
        places: places.filter((p) => variants.person(p.as) === name && mine.some((game) => game.as === p.as)),
        rating: usual.length < MIN_GAMES ? null : Math.round(usual.at(-1)!.rating),
        climb: allTime || firstYear(name) === year ? null : climbOf(usual),
        newcomer: firstYear(name) === year,
      }
    })

  const inYear = (game: { day: string | null }) => yearOf(game.day) === year
  const start = yearOf(known.find((game) => game.played !== null)?.played ?? null)
  const undated = known.some((game) => game.played === null)
  const periods = [false, true].map((allTime): Period => {
    const when = allTime ? (undated ? 'in all these years' : `since ${start}`) : `in ${year}`
    return {
      year,
      allTime,
      when,
      open: (sentence) => (allTime ? `${when[0].toUpperCase()}${when.slice(1)}, ${sentence[0].toLowerCase()}${sentence.slice(1)}` : sentence),
      ids: known.filter((game) => allTime || yearOf(game.played) === year).map((game) => game.id),
      ratings: table.map(([, rating]) => rating),
      podium: table.slice(0, 3).map(([as]) => variants.label(as)),
      people: people((game) => allTime || inYear(game), allTime),
    }
  })

  return {
    year,
    variants,
    period: (allTime) => periods[Number(allTime)],
    before: people((game) => !inYear(game)),
    firstYear,
  }
}

function climbOf(usual: MyGame[]): Person['climb'] {
  if (usual.length < MIN_GAMES) return null
  const from = Math.round(usual[0].before)
  const to = Math.round(usual.at(-1)!.rating)
  return { from, to, gain: to - from }
}

/**
 * What the players of each game were rated right before and right after it. No later game counts, as the engine worked
 * these out game by game. Only the last of each name is their rating at the end of the year, from all the games up to
 * then, which is also what the players page would have shown on that day.
 */
function ratingsOf(known: Game[], analyses: MatchAnalysis[], total: number) {
  // Once a later year has begun, the end of this one is fitted again: all at once, not game by game, which is some ten
  // times faster and ends in the same place.
  const fitted = known.length === total
    ? analyses
    : createEngine(known.map(toMatch), { ...DEFAULT_WHR_CONFIG, incrementalSweeps: 0, finalSweeps: 2000 }).analyzedMatches
  const end = (i: number, name: PlayerName) => fitted[i].smoothedElos?.[name] ?? analyses[i].beforeElos[name]
  const right = (i: number, name: PlayerName) => analyses[i].beforeElos[name] + (analyses[i].eloChanges.get(name) ?? 0)

  // Later newcomers move the whole scale. After the last game the two are the same but for that.
  const final = known.length - 1
  const names = final < 0 ? [] : [...known[final].win, ...known[final].lose]
  const shift = names.reduce((sum, name) => sum + end(final, name) - right(final, name), 0) / (names.length || 1)

  const last = new Map(known.flatMap((game, i) => [...game.win, ...game.lose].map((name) => [name, i])))
  const each = (of: (i: number, name: PlayerName) => number) =>
    known.map((game, i): Record<PlayerName, number> => Object.fromEntries([...game.win, ...game.lose].map((name) => [name, of(i, name)])))
  return {
    before: each((i, name) => analyses[i].beforeElos[name] + shift),
    after: each((i, name) => (last.get(name) === i ? end(i, name) : right(i, name) + shift)),
  }
}

/** Who gets a story, and whether it is the short one that tells of all their years. */
export function storyKind(year: Year, name: string): 'full' | 'short' | null {
  const count = (allTime: boolean) => year.period(allTime).people.find((person) => person.name === name)?.games.length ?? 0
  const now = count(false)
  if (now >= MIN_GAMES) return 'full'
  return now > 0 && count(true) >= 30 ? 'short' : null
}
