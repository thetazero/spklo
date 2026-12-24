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
  expect(ending(year(500, 560, everything), at(3, 560))).toEqual({
    kind: 'place', headline: '3rd overall', under: 'Rated 560',
    stats: ['12 games', 'Teamed up most with Bob', 'Won 6 in a row'],
  })
  expect(ending(year(500, 530, everything), at(4))).toEqual({
    kind: 'climb', headline: '500 → 530', under: '4th overall',
    stats: ['12 games', 'Teamed up most with Bob', 'Won 6 in a row'],
  })
  expect(ending(year(500, 529, everything), at(4))).toEqual({
    kind: 'streak', headline: '6 wins in a row', under: null,
    stats: ['12 games', 'Teamed up most with Bob', 'Beat an 18% chance'],
  })
  expect(ending(year(500, 529, { upset: upset(0.24), streak: wins(4) }), at(4))).toEqual({
    kind: 'upset', headline: 'Beat Cat + Dan', under: 'with Bob, on a 24% chance',
    stats: ['12 games', 'Teamed up most with Bob', 'Won 4 in a row'],
  })
  expect(ending(year(500, 501), at(4))).toMatchObject({ kind: 'rise', headline: '500 → 501', under: '4th overall' })
  expect(ending(year(500.1, 500.4), at(4))).toEqual({
    kind: 'games', headline: '12 games', under: null, stats: ['Teamed up most with Bob'],
  })
})

it('never says that a rating fell, or a place past 10th', () => {
  const said = (wrapped: PlayerWrapped, place: number) => JSON.stringify(ending(wrapped, at(place, 499)))
  for (const more of [{}, everything, { upset: upset(0.3) }, { streak: wins(4) }, { partner: null }]) {
    expect(said(year(564, 499, more), 19)).not.toMatch(/564|499|→|overall/)
    expect(said(year(564, 499, more), 4)).not.toMatch(/564|499|→/)
    expect(said(year(400, 499, more), 11)).not.toContain('overall')
  }
  expect(ending(year(400, 499), at(10)).under).toBe('10th overall')
  // An earlier year has no place of its own.
  expect(ending(year(400, 499), null)).toMatchObject({ kind: 'climb', under: null })
})

it('says which numbers are all-time for someone with few games this year', () => {
  const ever = year(0, 0, { matches: 184, streak: wins(9) })
  expect(ending(year(830, 830, { matches: 1, streak: wins(1) }), at(1, 830), ever)).toMatchObject({
    headline: '1st overall', under: 'Rated 830',
    stats: ['1 game, 184 all-time', 'Teamed up most with Bob, all-time', 'Won 9 in a row, all-time'],
  })
  expect(ending(year(830, 820, { matches: 3 }), at(12, 820), ever)).toMatchObject({ headline: '3 games', stats: ['184 all-time', expect.anything(), expect.anything()] })
})
