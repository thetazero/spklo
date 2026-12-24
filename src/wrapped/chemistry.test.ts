import { describe, expect, it } from 'vitest'
import { chemistryOf, goodPairs, matching, type Pair } from './chemistry'
import type { MyGame, Period } from './year'

const sum = (pairs: Pair[]) => pairs.reduce((total, pair) => total + pair.weight, 0)
const pair = (a: string, b: string, weight: number): Pair => ({ names: [a, b], weight })

/** Every choice of pairs, the slow and obvious way. */
function bruteForce(pairs: Pair[]): number {
  let best = 0
  for (let set = 0; set < 2 ** pairs.length; set++) {
    const chosen = pairs.filter((_, i) => set & (1 << i))
    const names = chosen.flatMap((one) => one.names)
    if (new Set(names).size === names.length) best = Math.max(best, sum(chosen))
  }
  return best
}

describe('matching', () => {
  it('is as good as trying every choice', () => {
    let seed = 1
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let round = 0; round < 200; round++) {
      const names = [...'ABCDEFGH'].slice(0, 3 + Math.floor(random() * 6))
      const pairs = names.flatMap((a, i) => names.slice(i + 1).map((b) => pair(a, b, random())))
        .filter(() => random() < 0.5).slice(0, 12)
      const found = matching(pairs)
      const people = found.flatMap((one) => one.names)
      expect(new Set(people).size).toBe(people.length)
      expect(sum(found)).toBeCloseTo(bruteForce(pairs), 10)
    }
  })

  it('gives up the strongest pair when two others are worth more', () => {
    const found = matching([pair('A', 'B', 2), pair('B', 'C', 3), pair('C', 'D', 2)])
    expect(found.map(({ names }) => names.join(''))).toEqual(['AB', 'CD'])
  })

  it('does not depend on the order of the pairs, unless they are equal', () => {
    const pairs = [pair('A', 'B', 0.4), pair('B', 'C', 0.5), pair('C', 'D', 0.3), pair('A', 'D', 0.1)]
    expect(matching([...pairs].reverse())).toEqual(matching(pairs))
  })
})

describe('who counts as a pair', () => {
  const games = (partner: string, won: number, of: number, chance: number) =>
    Array.from({ length: of }, (_, i) => ({ partner, won: i < won, chance }) as MyGame)
  const period = (all: Record<string, MyGame[]>) => ({ people: Object.entries(all).map(([name, mine]) => ({ name, games: mine })) }) as unknown as Period

  it('is five games together, and more wins than expected', () => {
    const names = (won: number, of: number) => goodPairs(period({ A: games('B', won, of, 0.5), B: games('A', won, of, 0.5) })).length
    expect([names(4, 4), names(3, 5), names(2, 5), names(3, 6)]).toEqual([0, 1, 0, 0])
  })

  it('tells both the same, and nothing to who is left over', () => {
    const league = period({
      A: [...games('B', 5, 5, 0.5), ...games('C', 3, 5, 0.5)],
      B: games('A', 5, 5, 0.5),
      C: games('A', 3, 5, 0.5),
    })
    expect(chemistryOf('A', league)).toMatchObject({ partner: 'B', won: 5, expected: 2.5 })
    expect(chemistryOf('B', league)).toMatchObject({ partner: 'A', won: 5, expected: 2.5 })
    expect(chemistryOf('C', league)).toBeNull()
  })
})
