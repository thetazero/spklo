import { describe, expect, it } from 'vitest'
import { DEFAULT_ELO_CONFIG, DEFAULT_WHR_CONFIG, History, changeIn, eloIn, playedIn, rate, type Match } from './main'
import { realGames } from './realGames'

/** The same made-up league for the same seed. People join as it goes on. */
function league(seed: number, games: number): Match[] {
  let state = seed
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647
  return Array.from({ length: games }, (_, i) => {
    const people = Array.from({ length: 5 + Math.floor(i / 4) }, (_, n) => `P${n}`)
    const four = Array.from({ length: 4 }, () => people.splice(Math.floor(random() * people.length), 1)[0])
    return { winner: new Set(four.slice(0, 2)), loser: new Set(four.slice(2)) }
  })
}

describe.each([['WHR', DEFAULT_WHR_CONFIG], ['Elo', DEFAULT_ELO_CONFIG]])('%s: the table', (_, config) => {
  it.each([
    ['the real games', realGames, [1, 2, 30, 137, 300, 413]],
    ['a small league', league(1, 40), [0, 1, 7, 20, 39]],
    ['another', league(2, 40), [3, 11, 28]],
    ['a third', league(3, 25), [5, 24]],
  ])('never changes a row for what came later: %s', (_, games, cutoffs) => {
    const all = rate(games, config).history.rows
    expect(all).toHaveLength(games.length)
    // Not "about the same": these are the same numbers.
    for (const n of cutoffs) expect(rate(games.slice(0, n), config).history.rows).toEqual(all.slice(0, n))
  }, 30_000)

  it('starts each row where the one above ended, and the last one is what the pages call now', () => {
    const { rows } = rate(league(4, 30), config).history
    rows.forEach((row, i) => { if (i > 0) expect(row.before).toBe(rows[i - 1].after) })
    const history = new History(rows)
    for (const player of history.getPlayers()) {
      expect(history.getElo(player)).toBe(rows.at(-1)!.after.elo[player])
      const total = rows.reduce((sum, row) => sum + changeIn(row, player), 0)
      expect(total).toBeCloseTo(history.getElo(player) - 500, 6)
      expect(history.getMatchCount(player)).toBe(rows.filter((row) => playedIn(row, player)).length)
    }
  })

  it('gives the winners the chance worked out from the row above', () => {
    const games = league(5, 20)
    const { rows } = rate(games, config).history
    for (const n of [0, 1, 12, 19]) {
      expect(rate(games.slice(0, n), config).chance(games[n].winner, games[n].loser)).toBe(rows[n].expectedWinProbability)
    }
  })
})

it('knows how things stood at the end of a day', () => {
  const days = [null, '2025-12-30', '2025-12-31', '2025-12-31', '2026-01-02']
  const games = league(6, 5).map((game, i) => ({ ...game, played: days[i] }))
  const { history } = rate(games)
  expect(history.until('2025-12-31').rows).toEqual(history.rows.slice(0, 4))
  expect(history.until('2025-12-31').getElo('P0')).toBe(eloIn(history.rows[3].after, 'P0'))
  expect(history.until('2026-01-01').rows).toHaveLength(4)
  expect(history.until('2026-01-02')).toBe(history)
  expect(history.until('2025-01-01').rows).toHaveLength(1)
})
