import { expect, it } from 'vitest'
import type { PlayedMatch } from '../data/load'
import { barsOf, company, inRows } from './bars'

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

it('has a bar for each of their matches in order, left-handed ones too', () => {
  const bars = barsOf(all, all, 'Ann')
  expect(bars.map((bar) => bar.match)).toEqual([all[0], all[1], all[3]])
  expect(bars.map((bar) => bar.won)).toEqual([true, false, true])
  expect(bars.map((bar) => bar.partner)).toEqual(['Bob', 'Eve', 'Bob'])
  expect(bars.map((bar) => bar.surprise.toFixed(1))).toEqual(['0.8', '0.1', '0.5'])
})

it('lights the matches it is given, or else every win', () => {
  const lit = (matches?: PlayedMatch[]) => barsOf(all, all, 'Ann', matches).map((bar) => bar.lit)
  expect(lit([all[3]])).toEqual([false, false, true])
  expect(lit()).toEqual([true, false, true])
})

it('says who they mostly played with only when that is true', () => {
  const said = (partners: string) => company([...partners].map((partner) => ({ ...barsOf(all, all, 'Ann')[0], partner })))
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
