import { expect, it } from 'vitest'
import type { PlayedMatch } from '../data/load'
import { chosenCards } from './chapters'
import type { Rank } from './headline'
import type { AllTime, Named, PlayerWrapped } from './wrapped'

const match: PlayedMatch = {
  played: '2026-01-01', winTeam: new Set(['Ann', 'Bob']), loseTeam: new Set(['Cat', 'Dan']), expectedWinProbability: 0.4, beforeElos: {},
  eloChanges: new Map(),
}
const wins = (n: number) => Array.from({ length: n }, () => match)
const named = (name: string, won = 3): Named => ({ name, matches: 6, wins: won, expected: 4 })
const since: AllTime = { since: '2021', matches: 90, wins: 40, ratings: [] }
const full: PlayerWrapped = {
  name: 'Ann', matches: 12, wins: 9, days: 3, played: wins(6), left: 0, partner: named('Bob'), toughest: named('Cat'), opponent: named('Dan'),
  upset: { match, chance: 0.2 }, underdogWins: 6, underdogExpected: 2, streak: wins(6), ratings: [600, 620].map((elo) => ({ day: '2026-01-01', elo })),
}
const rank = (place: number): Rank => ({ place, elo: 600 })
const cards = (more: Partial<PlayerWrapped> = {}, place: Rank | null = rank(11), all: AllTime | null = since, ever?: PlayerWrapped) =>
  chosenCards({ wrapped: { ...full, ...more }, rank: place, since: all, ever })

it('goes by chapters, and is eight cards with all there can be', () => {
  expect(cards()).toEqual(['start', 'partner', 'rival', 'underdog', 'upset', 'rating', 'since', 'end'])
  expect(cards({}, rank(5))).toEqual(['start', 'partner', 'rival', 'streak', 'upset', 'rating', 'since', 'end'])
})

it('has the underdog instead of a streak from 3 wins, and only for someone without a place', () => {
  const moment = (...given: Parameters<typeof cards>) => cards(...given)[3]
  expect(moment({ underdogWins: 3 })).toBe('underdog')
  expect(moment({ underdogWins: 2 })).toBe('streak')
  expect(moment({}, rank(10))).toBe('streak')
  // Or every win was one.
  expect(moment({ wins: 6 }, rank(10))).toBe('underdog')
  expect(moment({ wins: 2, underdogWins: 2 }, rank(10))).toBe('streak')
  // Where they stood in an earlier year is not known.
  expect(moment({}, null)).toBe('streak')
  expect(cards({ underdogWins: 2, streak: wins(3) })).toContain('streak')
  expect(cards({ underdogWins: 2, streak: wins(2) })).toEqual(['start', 'partner', 'rival', 'upset', 'rating', 'since', 'end'])
})

it('has no card without something to say', () => {
  expect(cards({ partner: null, toughest: named('Cat', 0), upset: null, underdogWins: 0, streak: [], ratings: full.ratings.slice(1) }, null, null))
    .toEqual(['start', 'end'])
})

it('keeps to the order for someone with few games this year', () => {
  const few = { matches: 3, played: wins(3), streak: wins(1) }
  expect(cards(few, rank(1), since, full)).toEqual(['start', 'games', 'partner', 'streak', 'place', 'since', 'end'])
  expect(cards(few, rank(11), null, full)).toEqual(['start', 'games', 'partner', 'streak', 'ever', 'end'])
  expect(cards({ ...few, played: [] }, null, null, { ...full, streak: wins(2) })).toEqual(['start', 'partner', 'ever', 'end'])
})
