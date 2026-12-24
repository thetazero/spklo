import { expectedWins, groupBy } from './facts'
import type { MyGame, Period } from './year'

/*
 * Who goes with whom. Everyone is in at most one pair, so that two people get the same card about each other. It is
 * the pairing that is best for the group as a whole, so nobody's card may say that this is their best partner.
 */

export interface Pair {
  names: [string, string]
  weight: number
}

const MIN_TOGETHER = 5

const together = (games: MyGame[]) => ({ won: games.filter((game) => game.won).length, expected: expectedWins(games) })

/**
 * Every two who won more together than the ratings expected. The square root is only for the pairing: a sum would go to
 * whoever played most, and an average to a lucky few games.
 */
export function goodPairs(period: Period): Pair[] {
  return period.people.flatMap(({ name, games }) =>
    groupBy(games, (game) => [game.partner]).flatMap(([partner, mine]): Pair[] => {
      const { won, expected } = together(mine)
      const counts = name < partner && mine.length >= MIN_TOGETHER && won > expected
      return counts ? [{ names: [name, partner], weight: (won - expected) / Math.sqrt(mine.length) }] : []
    }))
}

/** The pairs with the highest sum of weights in which nobody is twice. Tries everything, once for each set of people left. */
export function matching(pairs: Pair[]): Pair[] {
  const total = (some: Pair[]) => some.reduce((sum, pair) => sum + pair.weight, 0)
  const known = new Map<string, Pair[]>()
  const best = (people: string[]): Pair[] => {
    const [first, ...rest] = people
    if (!first) return []
    const key = people.join('\n')
    const found = known.get(key) ?? pairs
      .filter(({ names }) => names.includes(first) && names.every((name) => people.includes(name)))
      .map((pair) => [pair, ...best(rest.filter((name) => !pair.names.includes(name)))])
      .reduce((a, b) => (total(b) > total(a) ? b : a), best(rest))
    known.set(key, found)
    return found
  }
  return best([...new Set(pairs.flatMap(({ names }) => names))].sort())
}

/** The person they are paired with, and the games the two played together. */
export function chemistryOf(name: string, period: Period): { partner: string; games: MyGame[]; won: number; expected: number } | null {
  const pair = matching(goodPairs(period)).find(({ names }) => names.includes(name))
  if (!pair) return null
  const partner = pair.names.find((other) => other !== name)!
  const games = period.people.find((person) => person.name === name)!.games.filter((game) => game.partner === partner)
  return { partner, games, ...together(games) }
}
