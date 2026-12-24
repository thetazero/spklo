import type { Variants } from '../data/variants'
import { eloIn } from '../engine/history'
import type { History } from '../engine/history'
import type { PlayerName } from '../engine/types'

/*
 * The only file that knows about dates, variants and the table of ratings. It turns the rows of that into what each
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
  /** What `as` was rated right before the game and right after it; after their last of the year, at the end of the year. */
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
  /** How uncertain that is, as the players page has it: ±45. */
  uncertain: number
  /** Whether the line of the rating ends lower than it starts, as shown. */
  fell: boolean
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
  history: History
  variants: Variants
  year: number
}

export const MIN_GAMES = 10
const LOWEST_PLACE = 10

const yearOf = (day: string | null) => (day === null ? null : Number(day.slice(0, 4)))

export function makeYear({ history, variants, year }: YearInput): Year {
  const known = history.until(`${year}-12-31`)
  const { rows } = known
  // Which game was the last of each name.
  const last = new Map(rows.flatMap(({ winTeam, loseTeam }, i) => [...winTeam, ...loseTeam].map((name) => [name, i])))
  const played = new Map<string, MyGame[]>()
  rows.forEach((row, id) => {
    const winChance = row.expectedWinProbability
    const [winners, losers] = [[...row.winTeam], [...row.loseTeam]]
    for (const won of [true, false]) {
      const [team, others] = won ? [winners, losers] : [losers, winners]
      team.forEach((as, seat) => {
        const partner = team[1 - seat]
        const name = variants.person(as)
        if (!played.has(name)) played.set(name, [])
        played.get(name)!.push({
          id,
          day: row.played,
          won,
          as,
          how: variants.how(as),
          partner: variants.person(partner),
          against: others.map(variants.person),
          labels: { me: variants.label(as), partner: variants.label(partner), against: others.map(variants.label) },
          chance: won ? winChance : 1 - winChance,
          before: eloIn(row.before, as),
          rating: last.get(as) === id ? known.getElo(as) : eloIn(row.after, as),
        })
      })
    }
  })

  // A place counts names, as the players page does. With few players, only the upper half is a place to be proud of.
  const table = known.getPlayers().map((name): [PlayerName, number] => [name, known.getElo(name)]).sort((a, b) => b[1] - a[1])
  const places = table
    .map(([as], i): Place => ({ as, label: variants.label(as), how: variants.how(as), place: i + 1 }))
    .slice(0, Math.min(LOWEST_PLACE, Math.floor(table.length / 2)))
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
        uncertain: Math.round(known.getEloStdev(name)),
        fell: usual.length > 0 && Math.round(usual.at(-1)!.rating) < Math.round(usual[0].before),
        climb: allTime || firstYear(name) === year ? null : climbOf(usual),
        newcomer: firstYear(name) === year,
      }
    })

  const inYear = (game: { day: string | null }) => yearOf(game.day) === year
  const start = yearOf(rows.find((row) => row.played !== null)?.played ?? null)
  const undated = rows.some((row) => row.played === null)
  const periods = [false, true].map((allTime): Period => {
    const when = allTime ? (undated ? 'in all these years' : `since ${start}`) : `in ${year}`
    return {
      year,
      allTime,
      when,
      open: (sentence) => (allTime ? `${when[0].toUpperCase()}${when.slice(1)}, ${sentence[0].toLowerCase()}${sentence.slice(1)}` : sentence),
      ids: rows.flatMap((row, id) => (allTime || yearOf(row.played) === year ? [id] : [])),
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

/** Who gets a story, and whether it is the short one that tells of all their years. */
export function storyKind(year: Year, name: string): 'full' | 'short' | null {
  const count = (allTime: boolean) => year.period(allTime).people.find((person) => person.name === name)?.games.length ?? 0
  const now = count(false)
  if (now >= MIN_GAMES) return 'full'
  return now > 0 && count(true) >= 30 ? 'short' : null
}
