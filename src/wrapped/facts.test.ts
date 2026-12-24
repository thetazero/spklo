import { expect, it } from 'vitest'
import type { PlayedMatch } from '../data/load'
import { makeVariants } from '../data/variants'
import { factsOf } from './facts'
import { ending, type Rank } from './headline'
import type { Named, PlayerWrapped } from './wrapped'

const match = (win: string[], lose: string[]): PlayedMatch => ({
  played: '2026-01-01', winTeam: new Set(win), loseTeam: new Set(lose), expectedWinProbability: 0.5, beforeElos: {}, eloChanges: new Map(),
})
const named = (name: string): Named => ({ name, matches: 6, wins: 3, expected: 4 })
const games = Array.from({ length: 6 }, () => match(['Ann', 'Bob'], ['Cat', 'Dan']))
const upset = { match: games[0], chance: 0.184 }
const year = (from: number, to: number, more: Partial<PlayerWrapped> = {}) => ({
  name: 'Ann', matches: 12, wins: 6, days: 3, played: games, left: 0, partner: named('Bob'), toughest: named('Cat'), opponent: named('Dan'),
  upset, underdogWins: 2, streak: games, ratings: [{ day: '2026-01-01', elo: from }, { day: '2026-01-02', elo: to }], ...more,
}) as PlayerWrapped
const said = (wrapped: PlayerWrapped, rank: Rank | null, ever?: PlayerWrapped, matches = games) =>
  factsOf(ending(wrapped, rank), wrapped, matches, makeVariants([]), rank, ever).map(({ label, value }) => `${label}: ${value}`)

it('has four, and leaves out what the headline says', () => {
  const [, ...rest] = ['Games: 12', 'Most with: Bob', 'Toughest opponent: Cat']
  // A streak.
  expect(said(year(600, 600), { place: 5, elo: 600 })).toEqual(['Games: 12', ...rest, 'Rating: 600, 5th'])
  // A place, and then only the rating.
  expect(said(year(600, 600), { place: 2, elo: 700.4 })).toEqual(['Games: 12', ...rest, 'Rating: 700'])
  // A climb says both.
  expect(said(year(600, 650), { place: 5, elo: 650 })).toEqual(['Games: 12', ...rest, 'Longest streak: 6 wins'])
  expect(said(year(600, 650, { streak: games.slice(0, 2) }), null)).toEqual(['Games: 12', ...rest, 'Days: 3'])
  // A chance says nothing without its story, but wins as the underdog do, for someone without a place.
  const often = { streak: games.slice(0, 2), underdogWins: 3 }
  expect(said(year(600, 600, often), { place: 11, elo: 600 })).toEqual(['Games: 12', ...rest, 'Underdog wins: 3'])
  expect(said(year(600, 600, often), { place: 10, elo: 600 }).join()).not.toContain('Underdog')
  // The games.
  expect(said(year(600, 600, { upset: null, streak: games.slice(0, 4) }), null)).toEqual([...rest, 'Longest streak: 4 wins', 'Days: 3'])
})

it('says who they faced most when nobody was tough', () => {
  expect(said(year(600, 600, { toughest: null }), null)).toContain('Faced most: Dan')
})

it('names two they played with as often, and stays even without', () => {
  const tied = [...games, ...Array.from({ length: 6 }, () => match(['Cat', 'Dan'], ['Ann', 'Eve']))]
  expect(said(year(600, 600), null, undefined, tied)).toContain('Most with: Bob + Eve')
  const few = year(600, 650, { toughest: null, opponent: null, upset: null, streak: [], days: 1 })
  expect(said(few, null)).toEqual(['Games: 12', 'Most with: Bob'])
  expect(said({ ...few, days: 2 }, null, undefined, games.slice(0, 1))).toEqual(['Games: 12', 'Days: 2'])
})

it('never says that a rating fell, or a rating or a place past 10th, and still has four', () => {
  for (const place of [4, 10, 11, 19]) {
    const all = said(year(564, 499), { place, elo: 499 })
    expect(all.join()).not.toMatch(/564|→|1[1-9]th/)
    expect(all.includes(`Rating: 499, ${place}th`)).toBe(place <= 10)
    expect(all.some((fact) => fact.includes('499'))).toBe(place <= 10)
    expect(all).toHaveLength(4)
  }
})

it('leaves out an opponent they never beat, and says something else', () => {
  const against = (wins: number) => ({ ...named('Cat'), wins })
  const tied = [...games, match(['Ann', 'Eve'], ['Cat', 'Dan'])]
  const quiet = { streak: games.slice(0, 2), upset: null }
  const never = said(year(600, 600, { ...quiet, toughest: against(0) }), { place: 19, elo: 499 }, undefined, tied)
  // The headline is the games.
  expect(never).toEqual(['Most with: Bob', 'Days: 3'])
  expect(said(year(600, 600, { toughest: against(0), upset, streak: games.slice(0, 2) }), { place: 19, elo: 499 }, undefined, tied))
    .toEqual(['Games: 12', 'Most with: Bob', 'Days: 3', 'Teammates: 2'])
  expect(said(year(600, 600, { toughest: null, opponent: against(0) }), null).join()).not.toContain('Cat')
  expect(said(year(600, 600, { toughest: against(1) }), null)).toContain('Toughest opponent: Cat')
  expect(said(year(600, 600, { toughest: null, opponent: against(1) }), null)).toContain('Faced most: Cat')
})

it('is of all their games for someone with few this year', () => {
  const ever = year(500, 600, { matches: 184, toughest: named('Eve') })
  expect(said(year(600, 600, { matches: 3 }), { place: 1, elo: 830 }, ever))
    .toEqual(['Games, all-time: 184', 'Most with, all-time: Bob', 'Toughest opponent, all-time: Eve', 'Rating: 830'])
})
