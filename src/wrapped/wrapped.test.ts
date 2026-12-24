import { expect, it } from 'vitest'
import type { PlayedMatch } from '../data/load'
import { latestWrappedYear, over, personOf, wrapGroup, wrapPlayer, wrappedPeople } from './wrapped'

const match = (played: string | null, win: string[], lose: string[], chance = 0.5): PlayedMatch => ({
  played,
  winTeam: new Set(win),
  loseTeam: new Set(lose),
  expectedWinProbability: chance,
  beforeElos: Object.fromEntries([...win, ...lose].map((name) => [name, 500])),
  eloChanges: new Map(),
})
const times = <T,>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i))

it('is for 10 matches in the year, or 30 all-time and one in the year', () => {
  const matches = [
    ...times(29, () => match(null, ['Old', 'Gone'], ['x1', 'x2'])),
    match('2025-05-01', ['Gone', 'y1'], ['y2', 'y3']),
    match('2026-05-01', ['Old', 'Ten'], ['Nine', 'z1']),
    ...times(8, () => match('2026-05-02', ['Ten', 'Nine'], ['z2', 'z3'])),
    match('2026-05-03', ['Ten', 'z4'], ['z5', 'z6']),
  ]
  expect(wrappedPeople(matches, '2026')).toEqual([
    { name: 'Ten', matches: 10, short: false },
    { name: 'Old', matches: 1, short: true },
  ])
  // What came after a year does not count towards it.
  expect(wrappedPeople(matches, '2025')).toEqual([{ name: 'Gone', matches: 1, short: true }])
  expect(latestWrappedYear([...matches, match('2027-01-01', ['Old', 'a'], ['b', 'c'])])).toBe('2026')
})

it('counts left-handed matches as the same person, and keeps them out of the rest', () => {
  const matches = [
    ...times(6, () => match('2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan'])),
    ...times(4, () => match('2026-01-02', ['Cat', 'Dan'], ['AnnLeft', 'Bob'], 0.75)),
    match('2026-01-03', ['TooLeft', 'Eve'], ['Cat', 'Dan']),
  ]
  expect(personOf(matches, 'AnnLeft')).toBe('Ann')
  expect(personOf(matches, 'TooLeft')).toBe('TooLeft')
  expect(wrappedPeople(matches, '2026').find((who) => who.name === 'Ann')).toEqual({ name: 'Ann', matches: 10, short: false })
  const ann = wrapPlayer(matches, 'Ann', '2026')!
  expect(ann).toMatchObject({ matches: 10, days: 2, streak: 6 })
  expect(ann.tally).toEqual({ names: ['Ann'], matches: 6, wins: 6, expected: 3 })
  expect(ann.left).toEqual({ names: ['Ann'], matches: 4, wins: 0, expected: 1 })
})

it('goes by wins above expected, not wins', () => {
  const matches = [
    // Won all four with Bob, and was meant to; won two of four with Cat, and was not.
    ...times(4, () => match('2026-01-01', ['Ann', 'Bob'], ['Eve', 'Fay'], 0.95)),
    ...times(2, () => match('2026-01-02', ['Ann', 'Cat'], ['Gus', 'Hal'], 0.1)),
    ...times(2, () => match('2026-01-02', ['Gus', 'Hal'], ['Ann', 'Cat'], 0.9)),
    // Two losses are not enough to be the toughest.
    ...times(2, () => match('2026-01-03', ['Ivy', 'Jo'], ['Ann', 'Bob'], 0.05)),
    ...times(3, (i) => match('2026-01-04', ['Kim', `k${i}`], ['Ann', 'Max'], 0.4)),
  ]
  const ann = wrapPlayer(matches, 'Ann', '2026')!
  expect(ann.partner!.names).toEqual(['Cat'])
  expect(over(ann.partner!)).toBeCloseTo(1.6)
  expect(ann.rival!.names).toEqual(['Kim'])
  expect(over(ann.rival!)).toBeCloseTo(-1.8)
  expect(ann.upset!.chance).toBe(0.1)
  expect(ann.streak).toBe(6)
  expect(ann.tally.expected).toBeCloseTo(4 * 0.95 + 4 * 0.1 + 2 * 0.95 + 3 * 0.6)
})

it('leaves out what there is nothing good to say about', () => {
  const lost = times(10, () => match('2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan'], 0.7))
  expect(wrapPlayer(lost, 'Cat', '2026')).toMatchObject({ partner: null, upset: null, streak: 0, left: null })
  // Two of four as an even match is as expected, and a 49% win is no upset.
  const even = [
    ...times(2, () => match('2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan'], 0.49)),
    ...times(2, () => match('2026-01-01', ['Cat', 'Dan'], ['Ann', 'Bob'], 0.51)),
  ]
  expect(wrapPlayer(even, 'Ann', '2026')).toMatchObject({ partner: null, rival: null, upset: null })
  expect(wrapPlayer(lost, 'Nobody', '2026')).toBeNull()
  expect(wrapGroup(lost, '2025')).toBeNull()
  const group = wrapGroup(lost, '2026')!
  expect(group.mostOver.map((who) => who.names)).toEqual([['Ann'], ['Bob']])
  expect(group.pairs.map((who) => who.names)).toEqual([['Ann', 'Bob']])
  expect(group).toMatchObject({
    matches: 10, days: 1, players: 4, upset: null,
    streak: { name: 'Ann', wins: 10 }, biggestDay: { day: '2026-01-01', matches: 10 },
  })
})
