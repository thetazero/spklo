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
  /** The rating of `as` at this game, knowing everything up to the end of the year. */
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
  /** From the first rating of the period to the last, as shown. Null under 10 games. */
  climb: { from: number; to: number; gain: number } | null
  /** Their very first game was this year. */
  newcomer: boolean
}

export interface Period {
  year: number
  /** Whether the year has ended. */
  over: boolean
  /** All years up to this one: for people with a long past and few games this year. */
  allTime: boolean
  /** "in 2026", "in 2026 so far", "since 2021". */
  when: string
  /** Puts "Since 2021, " before a sentence that is about more than the year. */
  open: (sentence: string) => string
  /** Every game of the group in the period, in the order played. */
  ids: number[]
  /** Every name's rating at the end, the best first. Without the names, so that no rule can tell anyone a low place. */
  ratings: number[]
  people: Person[]
}

export interface Year {
  year: number
  over: boolean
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
  /** Like 2026-12-23, in California. */
  today?: string
}

export const MIN_GAMES = 10
const LOWEST_PLACE = 10

export const pacificToday = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })

const yearOf = (day: string | null) => (day === null ? null : Number(day.slice(0, 4)))

export function makeYear({ games, analyses, variants, year, today = pacificToday() }: YearInput): Year {
  const over = today > `${year}-12-31`
  // The server sorts by day, undated first, so this is a stretch from the start.
  const known = games.filter((game) => game.played === null || yearOf(game.played)! <= year)
  const ratings = ratingsAt(known, analyses, games.length)

  const last = new Map<PlayerName, number>()
  const played = new Map<string, MyGame[]>()
  known.forEach((game, i) => {
    const winChance = analyses[i].expectedWinProbability
    for (const won of [true, false]) {
      const [team, others] = won ? [game.win, game.lose] : [game.lose, game.win]
      team.forEach((as, seat) => {
        const partner = team[1 - seat]
        const name = variants.person(as)
        last.set(as, ratings[i][as])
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
          rating: ratings[i][as],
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

  const people = (counts: (game: { day: string | null }) => boolean): Person[] =>
    [...played].flatMap(([name, all]) => {
      const mine = all.filter(counts)
      if (mine.length === 0) return []
      const usual = mine.filter((game) => game.as === name)
      return {
        name,
        games: mine,
        usual,
        places: places.filter((p) => variants.person(p.as) === name && mine.some((game) => game.as === p.as)),
        climb: climbOf(usual),
        newcomer: firstYear(name) === year,
      }
    })

  const inYear = (game: { day: string | null }) => yearOf(game.day) === year
  const start = yearOf(known.find((game) => game.played !== null)?.played ?? null)
  const undated = known.some((game) => game.played === null)
  const periods = [false, true].map((allTime): Period => {
    const when = allTime ? (undated ? 'in all these years' : `since ${start}`) : `in ${year}${over ? '' : ' so far'}`
    return {
      year,
      over,
      allTime,
      when,
      open: (sentence) => (allTime ? `${when[0].toUpperCase()}${when.slice(1)}, ${sentence[0].toLowerCase()}${sentence.slice(1)}` : sentence),
      ids: known.filter((game) => allTime || yearOf(game.played) === year).map((game) => game.id),
      ratings: table.map(([, rating]) => rating),
      people: people((game) => allTime || inYear(game)),
    }
  })

  return {
    year,
    over,
    variants,
    period: (allTime) => periods[Number(allTime)],
    before: people((game) => !inYear(game)),
    firstYear,
  }
}

function climbOf(usual: MyGame[]): Person['climb'] {
  if (usual.length < MIN_GAMES) return null
  const from = Math.round(usual[0].rating)
  const to = Math.round(usual.at(-1)!.rating)
  return { from, to, gain: to - from }
}

/**
 * Everyone's rating at each game, knowing no more than these games. The chances before a game never depend on later
 * ones, but ratings do, so once a later year has begun they are fitted again. All at once, not game by game, which is
 * some ten times faster and ends in the same place.
 */
function ratingsAt(known: Game[], analyses: MatchAnalysis[], total: number): Record<PlayerName, number>[] {
  const fitted = known.length === total
    ? analyses
    : createEngine(known.map(toMatch), { ...DEFAULT_WHR_CONFIG, incrementalSweeps: 0, finalSweeps: 2000 }).analyzedMatches
  return fitted.map((analysis) => analysis.smoothedElos ?? analysis.beforeElos)
}

/** Who gets a story, and whether it is the short one that tells of all their years. */
export function storyKind(year: Year, name: string): 'full' | 'short' | null {
  const count = (allTime: boolean) => year.period(allTime).people.find((person) => person.name === name)?.games.length ?? 0
  const now = count(false)
  if (now >= MIN_GAMES) return 'full'
  return now > 0 && count(true) >= 30 ? 'short' : null
}
