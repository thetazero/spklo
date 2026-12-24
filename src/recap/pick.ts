import { nth, type Say } from './words'
import type { MyGame, Period, Person, Year } from './year'

/*
 * How remarkable a fact is. Every fact is measured for everyone, so this file can count how many people could say it.
 * It knows nothing about wording or what any fact is about.
 */

/** What to draw. Games are given by id; a card's drawing decides how. */
export type Art =
  | { kind: 'dots'; lit: number[] }
  | { kind: 'people'; names: string[]; together: number; against: number }
  | { kind: 'line'; from: number; to: number; points: LinePoint[]; variants: { label: string; points: LinePoint[] }[] }
  | { kind: 'run'; wins: number }
  | { kind: 'odds'; chance: number }
  /** Games won, and how many of them the ratings expected. */
  | { kind: 'tally'; won: number; expected: number }
  | { kind: 'places'; places: { place: number; label: string }[] }

export interface LinePoint {
  /** The game. */
  id: number
  rating: number
}

/** The small facts under the poster's headline. */
export type SmallId = 'games' | 'partner' | 'opponent' | 'rating' | 'underdog' | 'streak' | 'days' | 'teammates'

export interface Standing {
  /** 1 is the best of anyone in the period. */
  place: number
  /** "tied for the 2nd longest streak of anyone in 2026", "the longest streak ever"; null below 3rd. */
  rank: (superlative: string) => string | null
}

export interface Told {
  card: Say
  poster: Say
  art: Art
}

export interface Measured {
  /** More is cooler. */
  value: number
  /** The games you would point at to prove it. Two moments that share many are the same story. */
  games: MyGame[]
  /** Null: true, but only worth telling with a better standing. */
  tell: (standing: Standing) => Told | null
}

export interface Fact {
  id: string
  /** The part of the story that tells it. */
  home: 'moment' | 'rating'
  /** Never counts as rarer than this. For what comes with playing many games rather than with playing well. */
  atBest?: number
  /** Partners did it together, so that both can say it is no tie. */
  asPair?: boolean
  /** The small facts the poster leaves out when this is its headline. */
  says: SmallId[]
  /** Null: nothing to tell. */
  measure: (person: Person, period: Period) => Measured | null
}

export interface Moment extends Told {
  fact: Fact
  games: MyGame[]
  /** How many people could say it, this one included. Fewer is cooler. */
  could: number
  ever: boolean
}

/** Two moments that share this much of the bigger one's games are the same story. */
const SAME_STORY = 1 / 3

export function shared(a: MyGame[], b: MyGame[]): number {
  const ids = new Set(a.map((game) => game.id))
  const both = b.filter((game) => ids.has(game.id)).length
  return both === 0 ? 0 : both / Math.max(a.length, b.length)
}

/** All that is remarkable about a person, the coolest first. Equals go to an all-time record, then by the order of the facts. */
export function moments(facts: Fact[], person: Person, period: Period, year: Year): Moment[] {
  return facts.flatMap((fact) => {
    const mine = fact.measure(person, period)
    if (!mine) return []
    const others = period.people.flatMap((other) => (other === person ? [] : fact.measure(other, period) ?? []))
    const equal = others.filter((other) => other.value === mine.value)
    const place = others.filter((other) => other.value > mine.value).length + 1
    const tied = equal.some((other) => !(fact.asPair && shared(other.games, mine.games) === 1))
    const past = place === 1 && fact.home === 'moment' ? bestBefore(fact, mine, person, period, year) : Infinity
    const ever = past <= mine.value
    const told = mine.tell({ place, rank: ranking(period, place, tied || past === mine.value, ever) })
    return told ? [{ ...told, fact, games: mine.games, could: Math.max(fact.atBest ?? 1, place + equal.length), ever }] : []
  }).sort((a, b) => a.could - b.could || Number(b.ever) - Number(a.ever))
}

/** The best anyone did outside this year, or in a run that began before it. */
function bestBefore(fact: Fact, mine: Measured, person: Person, period: Period, year: Year): number {
  if (period.allTime) return -Infinity
  const everyone = year.period(true)
  const others = everyone.people.filter((other) => other.name !== person.name)
  const self = year.before.filter((other) => other.name === person.name)
  const values = [...others, ...self].flatMap((other) => {
    const found = fact.measure(other, everyone)
    return found && !(fact.asPair && shared(found.games, mine.games) === 1) ? found.value : []
  })
  return Math.max(-Infinity, ...values)
}

/** Used for the number of games too, so that every rank reads the same. */
export function ranking(period: Period, place: number, tied: boolean, ever = false, lowest = 3): Standing['rank'] {
  return (superlative) => {
    if (place > lowest) return null
    const which = place === 1 ? superlative : `${nth(place)} ${superlative}`
    return `${tied ? 'tied for ' : ''}the ${which} ${ever || period.allTime ? 'ever' : `of anyone ${period.when}`}`
  }
}

/** The coolest few that are different stories. */
export function different(all: Moment[], most: number): Moment[] {
  const told: Moment[] = []
  for (const moment of all) {
    if (told.length < most && told.every((other) => shared(other.games, moment.games) < SAME_STORY)) told.push(moment)
  }
  return told
}
