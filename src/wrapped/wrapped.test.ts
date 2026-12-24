import { expect, it } from 'vitest'
import type { PlayedMatch } from '../data/load'
import { makeVariants } from '../data/variants'
import { allTime, groupGames, latestWrappedYear, mainVariant, placeByGames, wrapPlayer, wrappedPeople } from './wrapped'

const match = (played: string | null, win: string[], lose: string[], chance = 0.5): PlayedMatch => ({
  played,
  winTeam: new Set(win),
  loseTeam: new Set(lose),
  expectedWinProbability: chance,
  beforeElos: Object.fromEntries([...win, ...lose].map((name) => [name, 500])),
  eloChanges: new Map(),
})
const who = makeVariants([
  ...['Ann', 'Bob', 'Dan'].map((of) => ({ name: `${of}Left`, of, as: 'left-handed' })),
  ...['Ann', 'Cat'].map((of) => ({ name: `Cripple${of}`, of, as: 'injured' })),
])
const times = <T,>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i))

it('is for 10 matches in the year, or 30 all-time and one in the year', () => {
  const matches = [
    ...times(29, () => match(null, ['Old', 'Gone'], ['x1', 'x2'])),
    match('2025-05-01', ['Gone', 'y1'], ['y2', 'y3']),
    match('2026-05-01', ['Old', 'Ten'], ['Nine', 'z1']),
    ...times(8, () => match('2026-05-02', ['Ten', 'Nine'], ['z2', 'z3'])),
    match('2026-05-03', ['Ten', 'z4'], ['z5', 'z6']),
  ]
  expect(wrappedPeople(matches, who, '2026')).toEqual([
    { name: 'Ten', matches: 10, short: false },
    { name: 'Old', matches: 1, short: true },
  ])
  // What came after a year does not count towards it.
  expect(wrappedPeople(matches, who, '2025')).toEqual([{ name: 'Gone', matches: 1, short: true }])
  expect(latestWrappedYear([...matches, match('2027-01-01', ['Old', 'a'], ['b', 'c'])], who)).toBe('2026')
})

it('counts left-handed matches as the same person, and keeps them out of the ratings and streak', () => {
  const matches = [
    ...times(6, () => match('2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan'])),
    ...times(4, () => match('2026-01-02', ['Cat', 'Dan'], ['AnnLeft', 'Bob'], 0.75)),
    match('2026-01-03', ['TooLeft', 'Eve'], ['Cat', 'Dan']),
  ]
  expect(wrappedPeople(matches, who, '2026').find((who) => who.name === 'Ann')).toEqual({ name: 'Ann', matches: 10, short: false })
  const ann = wrapPlayer(matches, who, 'Ann', '2026')!
  expect(ann).toMatchObject({ matches: 10, days: 2, left: 4 })
  expect(ann.streak).toHaveLength(6)
  expect(ann.played).toHaveLength(6)
  expect(groupGames(matches, who, 'Ann', '2026')).toEqual([...times(10, () => true), false])
})

it('counts someone as one person to those they played, and leaves the names in a match as they were', () => {
  const matches = [
    ...times(2, () => match('2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan'])),
    ...times(3, () => match('2026-01-02', ['Ann', 'Eve'], ['CrippleCat', 'Fay'], 0.4)),
    ...times(2, () => match('2026-01-03', ['CrippleCat', 'Gus'], ['AnnLeft', 'BobLeft'], 0.2)),
    match('2026-01-04', ['CrippleHal', 'Ivy'], ['Jon', 'Kim']),
  ]
  const ann = wrapPlayer(matches, who, 'Ann', '2026')!
  // 2 with Bob and 2 left-handed with BobLeft, against 3 with Eve.
  expect(ann.partner).toMatchObject({ name: 'Bob', matches: 4, wins: 2 })
  expect(ann.opponent).toMatchObject({ name: 'Cat', matches: 7, wins: 5 })
  expect(ann.opponent!.expected).toBeCloseTo(2 * 0.5 + 3 * 0.4 + 2 * 0.8)
  expect([...ann.upset!.match.loseTeam]).toEqual(['CrippleCat', 'Fay'])
  // Won as CrippleCat, which is no streak of Cat's, and not left-handed either.
  expect(wrapPlayer(matches, who, 'Cat', '2026')).toMatchObject({ matches: 7, days: 3, left: 0, streak: [], upset: null })
  expect(wrapPlayer(matches, who, 'Cat', '2026')!.ratings).toHaveLength(2)
  expect(groupGames(matches, who, 'Cat', '2026')).toEqual([...times(7, () => true), false])
})

it('says how someone did left-handed or injured, from 5 matches in the year', () => {
  const matches = [
    match('2025-01-01', ['AnnLeft', 'Bob'], ['CrippleCat', 'Dan']),
    ...times(4, () => match('2026-01-01', ['AnnLeft', 'Bob'], ['CrippleCat', 'Dan'])),
    match('2026-01-02', ['CrippleCat', 'Ann'], ['Bob', 'Dan']),
    match('2026-01-02', ['Cat', 'Ann'], ['Bob', 'Dan']),
  ]
  expect(mainVariant(matches, who, 'Ann', '2026')).toBeNull()
  expect(mainVariant(matches, who, 'Cat', '2026')).toMatchObject({ name: 'CrippleCat', how: 'injured', at: [0, 1, 2, 3, 4], usualAt: [5] })
  const more = [...matches, match('2026-01-03', ['Bob', 'Dan'], ['AnnLeft', 'Cat'])]
  const left = mainVariant(more, who, 'Ann', '2026')!
  expect(left).toMatchObject({ name: 'AnnLeft', how: 'left-handed', at: [0, 1, 2, 3, 6], usualAt: [4, 5] })
  expect(left.ratings.map(({ day }) => day)).toEqual([...times(4, () => '2026-01-01'), '2026-01-03'])
})

it('names who they played with most, and the opponent who beat the odds', () => {
  const matches = [
    ...times(5, () => match('2026-01-01', ['Ann', 'Bob'], ['Eve', 'Fay'], 0.95)),
    ...times(2, () => match('2026-01-02', ['Ann', 'Cat'], ['Gus', 'Hal'], 0.1)),
    // Beat Ann more often than anyone, and were meant to.
    ...times(4, (i) => match('2026-01-03', ['Ivy', `i${i}`], ['Ann', 'Cat'], 0.95)),
    ...times(3, (i) => match('2026-01-04', ['Kim', `k${i}`], ['Ann', 'Max'], 0.4)),
    // Twice is not enough to be the toughest.
    ...times(2, (i) => match('2026-01-05', ['Lee', `l${i}`], ['Ann', 'Max'], 0.05)),
  ]
  const ann = wrapPlayer(matches, who, 'Ann', '2026')!
  expect(ann.partner).toMatchObject({ name: 'Cat', matches: 6 })
  expect(ann.toughest).toMatchObject({ name: 'Kim', matches: 3, wins: 0 })
  expect(ann.toughest!.expected).toBeCloseTo(1.8)
  expect(ann.opponent).toMatchObject({ name: 'Eve', matches: 5, wins: 5 })
  expect(ann.upset!.chance).toBe(0.1)
  expect(ann.streak).toHaveLength(7)
})

it('keeps the wins of the longest streak in order, the latest of equal ones', () => {
  const win = (i: number, by = 'Ann') => match('2026-01-01', [by, 'Bob'], ['Cat', `d${i}`])
  const loss = match('2026-01-01', ['Cat', 'Dan'], ['Ann', 'Bob'])
  const [a, b, c, d, e, f] = times(6, (i) => win(i))
  // A left-handed match neither counts nor ends a streak.
  const matches = [a, b, loss, c, win(7, 'AnnLeft'), d, loss, e, loss, f]
  expect(wrapPlayer(matches, who, 'Ann', '2026')!.streak).toEqual([c, d])
})

it('leaves out what there is nothing to say about', () => {
  // Two of four as an even match is as expected, and a 49% win is no upset.
  const even = [
    ...times(2, () => match('2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan'], 0.49)),
    ...times(2, () => match('2026-01-01', ['Cat', 'Dan'], ['Ann', 'Bob'], 0.51)),
  ]
  expect(wrapPlayer(even, who, 'Ann', '2026')).toMatchObject({ toughest: null, upset: null, left: 0 })
  expect(wrapPlayer(even, who, 'Nobody', '2026')).toBeNull()
})

it('has everything since the first game for those who began two calendar years before, in the latest year only', () => {
  const matches = [
    ...times(10, () => match('2024-12-31', ['Ann', 'Bob'], ['Cat', 'Dan'])),
    ...times(3, () => match('2025-01-01', ['Eve', 'Cat'], ['AnnLeft', 'Dan'])),
    ...times(8, () => match('2026-01-01', ['Eve', 'Ann'], ['Cat', 'Dan'])),
    ...times(2, () => match('2026-01-02', ['CrippleAnn', 'Eve'], ['Cat', 'Dan'])),
  ]
  // Every way of playing counts, and the ratings are the usual one's.
  const ann = allTime(matches, who, 'Ann', '2026')!
  expect(ann).toMatchObject({ since: '2024', matches: 23, wins: 20 })
  expect(ann.ratings).toHaveLength(18)
  expect(allTime(matches, who, 'Eve', '2026')).toBeNull()
  expect(allTime(matches, who, 'Ann', '2024')).toBeNull()
  // A game of the year after changes nothing.
  expect(allTime([...matches, match('2027-01-01', ['Ann', 'Bob'], ['Cat', 'Dan'])], who, 'Ann', '2026')).toEqual(ann)
})

it('ranks people by games in the year, however they were playing', () => {
  const matches = [
    ...times(3, () => match('2025-01-01', ['Eve', 'Bob'], ['Cat', 'Dan'])),
    ...times(2, () => match('2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan'])),
    match('2026-01-02', ['AnnLeft', 'Bob'], ['Eve', 'Dan']),
    match('2026-01-03', ['Ann', 'Cat'], ['Eve', 'Fay']),
  ]
  // Ann 4, Bob, Cat and Dan 3 each, Eve 2, Fay 1.
  expect(['Ann', 'Bob', 'Cat', 'Dan', 'Eve', 'Fay'].map((name) => placeByGames(matches, who, name, '2026'))).toEqual([1, 2, 2, 2, 5, 6])
})

it('counts the wins of the less likely side', () => {
  const matches = [
    match('2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan'], 0.49),
    match('2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan'], 0.5),
    match('2026-01-01', ['Cat', 'Dan'], ['Ann', 'Bob'], 0.3),
    match('2026-01-01', ['AnnLeft', 'Bob'], ['Cat', 'Dan'], 0.2),
  ]
  expect(wrapPlayer(matches, who, 'Ann', '2026')!.underdogWins).toBe(1)
  expect(wrapPlayer(matches, who, 'Cat', '2026')!.underdogWins).toBe(1)
})

it('adds up the chances of the wins as the underdog', () => {
  const chances = [0.2, 0.4, 0.49, 0.5, 0.8]
  const matches = chances.map((chance) => match('2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan'], chance))
  const ann = wrapPlayer([...matches, match('2026-01-02', ['Cat', 'Dan'], ['Ann', 'Bob'], 0.7)], who, 'Ann', '2026')!
  expect(ann.underdogWins).toBe(3)
  expect(ann.underdogExpected).toBeCloseTo(1.09)
})
