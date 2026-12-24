import { expect, it } from 'vitest'
import type { PlayedMatch } from '../data/load'
import { makeVariants } from '../data/variants'
import { streakRecord } from './record'
import { wrapPlayer } from './wrapped'

const who = makeVariants([{ name: 'AnnLeft', of: 'Ann', as: 'left-handed' }])
let n = 0
/** So many wins in a row over people who are never heard of again, and then a loss. */
const run = (day: string, name: string, wins: number): PlayedMatch[] => {
  const make = (win: string[], lose: string[]): PlayedMatch => ({
    played: day, winTeam: new Set(win), loseTeam: new Set(lose), expectedWinProbability: 0.5, beforeElos: {}, eloChanges: new Map(),
  })
  return [...Array.from({ length: wins }, () => make([name, `x${n++}`], [`x${n++}`, `x${n++}`])), make([`x${n++}`, `x${n++}`], [name, `x${n++}`])]
}
const card = (all: PlayedMatch[], name: string, year = '2026', ever = false) => streakRecord(all, who, name, year, ever)?.card

it('gives those with as long a streak the same place, and none past the 3rd', () => {
  const all = [...run('2025-01-01', 'Eve', 14), ...run('2026-01-01', 'Ann', 8), ...run('2026-01-02', 'Bob', 7), ...run('2026-01-03', 'Cat', 7),
    ...run('2026-01-04', 'Dan', 6)]
  expect(['Ann', 'Bob', 'Cat', 'Dan'].map((name) => card(all, name))).toEqual([
    'The longest of anyone in 2026', 'The 2nd longest of anyone in 2026', 'The 2nd longest of anyone in 2026', undefined,
  ])
  expect(streakRecord(all, who, 'Ann', '2026')!.poster).toBe('The longest of 2026')
  expect(streakRecord(all, who, 'Bob', '2026')!.poster).toBe('2nd longest of 2026')
  // Without one of the two, Dan is the 3rd.
  expect(card(all.filter((match) => !match.winTeam.has('Cat')), 'Dan')).toBe('The 3rd longest of anyone in 2026')
  expect(card(all, 'Nobody')).toBeUndefined()
})

it('is the longest ever only when nobody had one as long up to the end of the year', () => {
  const year = [...run('2026-01-01', 'Ann', 8), ...run('2027-01-01', 'Bob', 9)]
  const ever = 'The longest anyone has ever had'
  expect(card([...run('2021-01-01', 'Eve', 7), ...year], 'Ann')).toBe(ever)
  expect(card([...run('2021-01-01', 'Eve', 8), ...year], 'Ann')).toBe('The longest of anyone in 2026')
  // Not next to a longer one of their own either.
  expect(card([...run('2021-01-01', 'Ann', 9), ...year], 'Ann')).toBe('The longest of anyone in 2026')
  expect(card(year, 'Bob', '2027')).toBe(ever)
})

it('compares streaks of all time for someone with few games this year', () => {
  const all = [...run('2021-01-01', 'Eve', 8), ...run('2026-01-01', 'Ann', 14), ...run('2026-01-01', 'Bob', 8), ...run('2026-01-01', 'Cat', 7)]
  expect(card(all, 'Eve', '2026', true)).toBe('The 2nd longest anyone has ever had')
  expect(card(all, 'Cat', '2026', true)).toBeUndefined()
  expect(card([...all, ...run('2026-02-01', 'Dan', 14)], 'Ann', '2026', true)).toBe('Nobody has ever had a longer one')
})

it('leaves out matches played another way, as the streak itself does', () => {
  const all = [...run('2026-01-01', 'AnnLeft', 9), ...run('2026-01-02', 'Bob', 5)]
  const [first, ...rest] = run('2026-01-03', 'Ann', 4)
  all.push(first, ...run('2026-01-03', 'AnnLeft', 0), ...rest)
  expect(wrapPlayer(all, who, 'Ann', '2026')!.streak).toHaveLength(4)
  expect(card(all, 'Bob')).toBe('The longest anyone has ever had')
  expect(card(all, 'Ann')).toBe('The 2nd longest of anyone in 2026')
})
