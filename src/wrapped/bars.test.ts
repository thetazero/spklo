import { expect, it } from 'vitest'
import type { PlayedMatch } from '../data/load'
import { barsOf, company } from './bars'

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
