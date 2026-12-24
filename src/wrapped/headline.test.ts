import { expect, it } from 'vitest'
import { ending } from './headline'
import type { PlayerWrapped, Upset } from './wrapped'

const upset = (chance: number): Upset => ({
  chance,
  match: {
    played: '2026-01-01',
    winTeam: new Set(['Ann', 'Bob']),
    loseTeam: new Set(['Cat', 'Dan']),
    expectedWinProbability: chance,
    beforeElos: {},
    eloChanges: new Map(),
  },
})
const wins = (n: number) => Array.from({ length: n }, () => upset(0.5).match)
const year = (from: number, to: number, more: Partial<PlayerWrapped> = {}) => ({
  name: 'Ann', matches: 12, days: 2, played: [], left: 0, toughest: null, opponent: null, upset: null, streak: wins(2),
  partner: { name: 'Bob', matches: 6, wins: 3, expected: 3 },
  ratings: [{ day: '2026-01-01', elo: from }, { day: '2026-01-02', elo: to }],
  ...more,
}) as PlayerWrapped
const at = (place: number, elo = 600) => ({ place, elo })
const everything = { upset: upset(0.18), streak: wins(6) }

it('leads with a place in the top 3, then a climb, a streak, an upset, any rise, and the games', () => {
  expect(ending(year(500, 560, everything), at(3))).toEqual({ kind: 'place', big: '3rd', words: 'overall', detail: [] })
  expect(ending(year(500, 530, everything), at(4))).toEqual({ kind: 'climb', big: '500 → 530', words: '4th overall', detail: [] })
  expect(ending(year(500, 529, everything), at(4))).toEqual({
    kind: 'streak', big: '6', words: 'wins in a row', detail: [], lit: everything.streak,
  })
  const least = upset(0.24)
  expect(ending(year(500, 529, { upset: least, streak: wins(4) }), at(4))).toEqual({
    kind: 'upset', big: '24%', words: 'chance of winning', detail: ['Ann and Bob', 'beat Cat and Dan'], lit: [least.match],
  })
  expect(ending(year(500, 501), at(4))).toMatchObject({ kind: 'rise', big: '500 → 501', words: '4th overall' })
  expect(ending(year(500.1, 500.4), at(4))).toEqual({ kind: 'games', big: '12', words: 'games', detail: [] })
})

it('never says that a rating fell, or a place past 10th', () => {
  const said = (wrapped: PlayerWrapped, place: number) => {
    const { big, words, detail } = ending(wrapped, at(place, 499))
    return [big, words, detail].join()
  }
  for (const more of [{}, everything, { upset: upset(0.3) }, { streak: wins(4) }, { partner: null }]) {
    expect(said(year(564, 499, more), 19)).not.toMatch(/564|499|→|overall/)
    expect(said(year(564, 499, more), 4)).not.toMatch(/564|499|→/)
    expect(said(year(400, 499, more), 11)).not.toContain('overall')
  }
  expect(ending(year(400, 499), at(10)).words).toBe('10th overall')
  // An earlier year has no place of its own.
  expect(ending(year(400, 499), null)).toMatchObject({ kind: 'climb', words: null })
})

it('writes names as told, and says how good a streak was', () => {
  const label = (name: string) => `${name}!`
  expect(ending(year(500, 500, { upset: upset(0.2) }), at(12), { label }).detail).toEqual(['Ann and Bob!', 'beat Cat! and Dan!'])
  const record = { card: 'long', poster: 'The longest ever' }
  expect(ending(year(500, 500, everything), at(12), { record }).detail).toEqual(['The longest ever'])
  expect(ending(year(500, 500, { upset: upset(0.2) }), at(12), { record }).detail.join()).not.toContain('longest')
})
