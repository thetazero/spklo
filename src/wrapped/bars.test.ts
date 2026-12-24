import { expect, it } from 'vitest'
import type { PlayedMatch } from '../data/load'
import { barsOf, company, inRows, partnersOf } from './bars'

const match = (win: string[], lose: string[], chance = 0.5): PlayedMatch => ({
  played: '2026-01-01', winTeam: new Set(win), loseTeam: new Set(lose),
  expectedWinProbability: chance, beforeElos: {}, eloChanges: new Map(),
})
const all = [
  match(['Ann', 'Bob'], ['Cat', 'Dan'], 0.2),
  match(['Cat', 'Dan'], ['Eve', 'Ann'], 0.9),
  match(['Cat', 'Dan'], ['Eve', 'Bob']),
  match(['BobLeft', 'AnnLeft'], ['Cat', 'Dan']),
]

it('has a bar for each of their usual matches in order', () => {
  const bars = barsOf(all, 'Ann')
  expect(bars.map((bar) => bar.match)).toEqual([all[0], all[1]])
  expect(bars.map((bar) => bar.won)).toEqual([true, false])
  expect(bars.map((bar) => bar.surprise.toFixed(1))).toEqual(['0.8', '0.1'])
})

it('lights the matches it is given, or else every win', () => {
  const lit = (matches?: PlayedMatch[]) => barsOf(all, 'Cat', matches).map((bar) => bar.lit)
  expect(lit([all[2]])).toEqual([false, false, true, false])
  expect(lit()).toEqual([false, true, true, false])
})

it('shows a streak unbroken by a left-handed match in it', () => {
  const [usual, left] = [() => match(['Ann', 'Bob'], ['Cat', 'Dan']), match(['AnnLeft', 'Bob'], ['Cat', 'Dan'])]
  const lost = match(['Cat', 'Dan'], ['Ann', 'Bob'])
  const streak = [usual(), usual(), usual()]
  const bars = barsOf([lost, streak[0], left, streak[1], streak[2], { ...lost }], 'Ann', streak)
  expect(bars.map((bar) => bar.lit)).toEqual([false, true, true, true, false])
})

it('counts who they played with left-handed too', () => {
  expect(partnersOf(all, all, 'Ann')).toEqual(['Bob', 'Eve', 'Bob'])
})

it('says who they mostly played with only when that is true', () => {
  const said = (partners: string) => company([...partners])
  expect(said('BBCD')).toBe('mostly with B')
  expect(said('BBCDE')).toBe('most often with B')
  expect(said('BBCCD')).toBe('most often with B and C')
  expect(said('BBCCDD')).toBe(null)
  expect(said('BCD')).toBe(null)
})

it('keeps a lit run in one row, where one can hold it', () => {
  const rows = (n: number, from = -1, to = -1) => {
    const bars = Array.from({ length: n }, (_, i) => ({ i, lit: i >= from && i < to }))
    const made = inRows(bars)
    expect(made.flat()).toEqual(bars)
    return made.map((row) => row.length)
  }
  expect(rows(75)).toEqual([75])
  expect(rows(125)).toEqual([63, 62])
  expect(rows(125, 57, 71)).toEqual([57, 68])
  expect(rows(125, 50, 65)).toEqual([65, 60])
  expect(rows(184, 58, 66)).toEqual([58, 66, 60])
  // Too long for a row, and no room to move the break.
  expect(rows(125, 10, 120)).toEqual([63, 62])
  expect(rows(150, 70, 80)).toEqual([75, 75])
})
