import { count } from './words'
import type { MyGame, Period, Person } from './year'

/*
 * What a drawing shows, as data. art.tsx draws each kind on a card and Poster.tsx the ones a poster can have, and
 * neither needs to know whose story it is.
 */
export type Art = Dots | Bars | Line | List
/** What a poster can have, from edge to edge above its facts. */
export type PosterArt = Bars | Line

/** One dot for each game of the group. */
export interface Dots {
  kind: 'dots'
  lit: boolean[]
  note: string
}

/** Side by side on one ground. */
export interface Bars {
  kind: 'bars'
  bars: Bar[]
}
export interface Bar {
  /** From 0 to 1. */
  size: number
  /** Or down into the ground. */
  up: boolean
  lit: boolean
  /** Under the bar, on a card. */
  label?: string
}

/** A rating from game to game. */
export interface Line {
  kind: 'line'
  points: LinePoint[]
  /** How many games it goes over. The points may be fewer, and hold after the last. */
  games: number
  /** A second line on the same scale: "left-handed". */
  second?: { how: string; points: LinePoint[] }
  /** Over several years. This one's part is lit. */
  year?: number
  /** The big number of the card goes along with the line: as the rating, or as what it gained. */
  counts?: 'rating' | 'gain'
}
export interface LinePoint {
  /** Which of the games, from 0. */
  at: number
  rating: number
  day: string | null
}

/** Games won, one after another. */
export interface List {
  kind: 'list'
  /** `so`: how far the count is with this one, as the big number says it. */
  wins: { partner: string; beat: string[]; so: string }[]
}

/** Too few games playing another way for a line of their own. */
const SECOND_LINE = 5

/** All the group's games of the year, with one person's lit. */
export function dotsOf(period: Period, mine: MyGame[]): Dots {
  const ids = new Set(mine.map((game) => game.id))
  return { kind: 'dots', lit: period.ids.map((id) => ids.has(id)), note: `The group played ${period.ids.length}` }
}

/**
 * Each of a person's games: up for a win, down for a loss, and longer the less it was expected. Those as a variant
 * would break up a streak, so they are left out unless they are what is lit.
 */
export function gameBars(person: Person, lit: MyGame[]): Bars {
  const ids = new Set(lit.map((game) => game.id))
  const games = lit.some((game) => game.how) ? person.games : person.usual
  const surprise = (game: MyGame) => (game.won ? 1 - game.chance : game.chance)
  const most = (won: boolean) => Math.max(0.01, ...games.filter((game) => game.won === won).map(surprise))
  const [wins, losses] = [most(true), most(false)]
  return {
    kind: 'bars',
    // The likeliest result still has a good third of the longest bar.
    bars: games.map((game) => ({ size: 0.36 + 0.64 * (surprise(game) / (game.won ? wins : losses)), up: game.won, lit: ids.has(game.id) })),
  }
}

/** The days, each as high as its number of games, with one of them lit. */
export function dayBars(days: [day: string, games: MyGame[]][], lit: string, label: (day: string) => string): Bars {
  const most = Math.max(...days.map(([, games]) => games.length))
  return {
    kind: 'bars',
    bars: [...days].sort(([a], [b]) => a.localeCompare(b))
      .map(([day, games]) => ({ size: games.length / most, up: true, lit: day === lit, label: label(day) })),
  }
}

/** Everyone's rating, the best first and without names, with some places lit. */
export function placeBars(ratings: number[], places: number[]): Bars {
  const low = ratings.at(-1)!
  const span = Math.max(ratings[0] - low, 1)
  return { kind: 'bars', bars: ratings.map((rating, i) => ({ size: 0.1 + 0.9 * ((rating - low) / span), up: true, lit: places.includes(i + 1) })) }
}

export function listOf(games: MyGame[]): List {
  return { kind: 'list', wins: games.map(({ labels }, i) => ({ partner: labels.partner, beat: labels.against, so: count(i + 1, 'game') })) }
}

const pointsOf = (all: MyGame[], games: MyGame[]): LinePoint[] => {
  const at = new Map(all.map((game, i) => [game.id, i]))
  return games.map(({ id, rating, day }) => ({ at: at.get(id)!, rating, day }))
}

/** The games of each way they played besides the usual one, the most played first. */
const otherWays = (person: Person): MyGame[][] =>
  [...new Set(person.games.flatMap((game) => (game.how ? [game.as] : [])))]
    .map((as) => person.games.filter((game) => game.as === as))
    .sort((a, b) => b.length - a.length)

/** Those too few to be told by the line. */
export const fewAs = (person: Person) => otherWays(person).filter((games) => games.length < SECOND_LINE)

/** The rating of a person's usual self, and with it that of the way they played most besides. */
export function ratingLine(person: Person, period: Period, counts?: Line['counts']): Line {
  // Over all the years, the line is about those and not about how they played.
  const second = period.allTime ? undefined : otherWays(person).find((games) => games.length >= SECOND_LINE)
  const games = second ? person.games : person.usual
  return {
    kind: 'line',
    points: pointsOf(games, person.usual),
    games: games.length,
    second: second && { how: second[0].how!, points: pointsOf(games, second) },
    year: period.allTime ? period.year : undefined,
    counts,
  }
}
