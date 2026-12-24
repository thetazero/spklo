import { expect, it } from 'vitest'
import type { PlayedMatch } from '../data/load'
import { makeVariants } from '../data/variants'
import { barsOf, mostWith, partnersOf } from './bars'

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
  expect(partnersOf(all, makeVariants([{ name: 'AnnLeft', of: 'Ann', as: 'left-handed' }, { name: 'BobLeft', of: 'Bob', as: 'left-handed' }]), 'Ann')).toEqual(['Bob', 'Eve', 'Bob'])
})

it('says who they played with most, both of two and none of more', () => {
  const said = (partners: string) => mostWith([...partners]).join('')
  expect(said('BBCD')).toBe('B')
  expect(said('BBCCD')).toBe('BC')
  expect(said('BBCCDD')).toBe('')
  expect(said('BCD')).toBe('')
  expect(said('')).toBe('')
})
