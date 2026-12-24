import { count } from './words'
import type { MyGame, Period, Person, Place } from './year'

/*
 * What a drawing shows, as data. art.tsx draws each kind on a card and Poster.tsx the ones a poster can have, and
 * neither needs to know whose story it is.
 */
export type Art = Dots | Bars | Chart | Line | List
/** What a poster can have, from edge to edge above its facts. */
export type PosterArt = Bars | Chart | Line | Podium

/** One dot for each game of the group. */
export interface Dots {
  kind: 'dots'
  lit: boolean[]
  note: string
}

/** Side by side on one ground, one for each game. Bars without labels are always games. */
export interface Bars {
  kind: 'bars'
  bars: Bar[]
}
export interface Bar {
  /** From 0 to 1: the less the result was expected. */
  size: number
  /** For a win, or else down into the ground. */
  up: boolean
  lit: boolean
}

/** Bars that are not games, so they have labels: over a bar what it comes to, and under it what it is. */
export interface Chart {
  kind: 'chart'
  /** `size` is from 0 to 1, in proportion. */
  bars: { size: number; lit: boolean; over?: string; under?: string }[]
}

/** A rating from game to game, each as it was at the time. */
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
  /** How many of the games were played by then. */
  at: number
  rating: number
  day: string | null
}

/** The first three places, the best first. */
export interface Podium {
  kind: 'podium'
  steps: { label: string; lit: boolean }[]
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

/** Places in the first three are steps of the podium. A lower one is shown among everyone's ratings, with the number on their own bar only. */
export function placeArt(period: Period, places: Place[]): Podium | Chart {
  const mine = (i: number) => places.find(({ place }) => place === i + 1)
  if (places.some(({ place }) => place <= period.podium.length))
    return { kind: 'podium', steps: period.podium.map((label, i) => ({ label, lit: !!mine(i) })) }
  return {
    kind: 'chart',
    bars: period.ratings.map((rating, i) => ({ size: Math.max(0, rating / period.ratings[0]), lit: !!mine(i), over: mine(i) && `${Math.round(rating)}` })),
  }
}

/** The three people with the most of something, theirs lit. Among equals they come first, and then whoever played more. */
export function topThree(person: Person, period: Period, most: (other: Person) => number): Chart {
  const top = period.people.map((other) => ({ other, value: most(other), lit: other === person }))
    .sort((a, b) => b.value - a.value || Number(b.lit) - Number(a.lit)
      || b.other.games.length - a.other.games.length || a.other.name.localeCompare(b.other.name))
    .slice(0, 3)
  return { kind: 'chart', bars: top.map(({ other, value, lit }) => ({ size: value / top[0].value, lit, over: `${value}`, under: other.name })) }
}

export function listOf(games: MyGame[]): List {
  return { kind: 'list', wins: games.map(({ labels }, i) => ({ partner: labels.partner, beat: labels.against, so: count(i + 1, 'game') })) }
}

/** From before the first of `games` to after each of them, where `all` are the games of the whole drawing. */
const pointsOf = (all: MyGame[], games: MyGame[]): LinePoint[] => {
  const at = new Map(all.map((game, i) => [game.id, i]))
  const [first] = games
  return [
    { at: at.get(first.id)!, rating: first.before, day: null },
    ...games.map(({ id, rating, day }) => ({ at: at.get(id)! + 1, rating, day })),
  ]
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
  const second = otherWays(person).find((games) => games.length >= SECOND_LINE)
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
