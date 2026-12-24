import { describe, expect, it } from 'vitest'
import type { PlayedMatch } from '../data/load'
import { summarizeDay } from './summary'

function match(played: string | null, win: string[], lose: string[], chance = 0.6, points = 10): PlayedMatch {
  return {
    played,
    winTeam: new Set(win),
    loseTeam: new Set(lose),
    expectedWinProbability: chance,
    beforeElos: {},
    eloChanges: new Map([...win.map((n) => [n, points] as const), ...lose.map((n) => [n, -points] as const)]),
  }
}
const DAY = '2026-12-23'

describe('summarizeDay', () => {
  it('counts only that day, match by match', () => {
    const day = summarizeDay([
      match(null, ['A', 'B'], ['C', 'D']),
      match('2026-12-22', ['A', 'B'], ['C', 'D']),
      match(DAY, ['C', 'D'], ['A', 'B']),
      match(DAY, ['C', 'E'], ['D', 'A']),
    ], DAY)!
    expect(day.matches).toHaveLength(2)
    expect(day.standings.map((t) => t.reduce((n, row) => n + row.wins, 0))).toEqual([0, 2, 4])
    expect(day.standings[2]).toEqual([
      { name: 'C', wins: 2, losses: 0, change: 20 },
      { name: 'E', wins: 1, losses: 0, change: 10 },
      { name: 'D', wins: 1, losses: 1, change: 0 },
      { name: 'B', wins: 0, losses: 1, change: -10 },
      { name: 'A', wins: 0, losses: 2, change: -20 },
    ])
    expect(summarizeDay([match(null, ['A', 'B'], ['C', 'D'])], DAY)).toBeNull()
  })

  it('picks the highlights', () => {
    const day = summarizeDay([
      match(DAY, ['A', 'B'], ['C', 'D'], 0.7),
      match(DAY, ['D', 'C'], ['A', 'B'], 0.2, 30),
      match(DAY, ['B', 'A'], ['C', 'D'], 0.45),
      match(DAY, ['B', 'E'], ['C', 'D']),
      match(DAY, ['B', 'E'], ['A', 'D']),
      match(DAY, ['B', 'A'], ['E', 'D']),
    ], DAY)!
    expect(day.upset).toEqual({ match: day.matches[1], chance: 0.2 })
    expect(day.climber).toEqual({ name: 'B', change: 20 })
    expect(day.pair).toEqual({ names: ['A', 'B'], wins: 3, losses: 1 })
    expect(day.streak).toEqual({ name: 'B', wins: 4 })
  })

  it('claims no highlight that did not happen', () => {
    const day = summarizeDay([match(DAY, ['A', 'B'], ['C', 'D'], 0.5, 0)], DAY)!
    expect([day.upset, day.climber, day.pair, day.streak]).toEqual([null, null, null, null])
  })
})
