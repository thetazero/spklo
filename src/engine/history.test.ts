import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { readHistory, type HistoryAnswer } from '../data/load'
import { changeIn, eloIn, playedIn } from './history'
import { historyOf, rowsOf } from './testRows'

const answer = JSON.parse(readFileSync('src/wrapped/history.json', 'utf8')) as HistoryAnswer

it('reads the table of the server: each row starts where the one above ended, and the last is what the pages call now', () => {
  const { table } = answer
  const { history, variants, behind } = readHistory(answer)
  expect([history.rows.length, variants, behind]).toEqual([414, table.variants, false])
  expect(history.getPlayers()).toEqual(table.players)
  history.rows.forEach((row, i) => {
    if (i > 0) expect(row.before).toBe(history.rows[i - 1].after)
    expect([[...row.winTeam], [...row.loseTeam], row.played]).toEqual([table.games[i].win, table.games[i].lose, table.games[i].played])
    expect(row.expectedWinProbability).toBe(table.chances[i])
    // Only those who had played by then, each with their own.
    expect(Object.entries(row.after.elo)).toEqual(table.elos[i].map((elo, k) => [table.players[k], elo]))
    expect(Object.values(row.after.stdev)).toEqual(table.stdevs[i])
  })
  for (const player of history.getPlayers()) {
    expect(history.getElo(player)).toBe(history.rows.at(-1)!.after.elo[player])
    const total = history.rows.reduce((sum, row) => sum + changeIn(row, player), 0)
    expect(total).toBeCloseTo(history.getElo(player) - table.newcomer, 6)
    expect(history.getMatchCount(player)).toBe(history.rows.filter((row) => playedIn(row, player)).length)
  }
})

it('says when the server could not rate the latest games, and reads an empty table', () => {
  expect(readHistory({ ...answer, failed: 855 }).behind).toBe(true)
  const { history } = readHistory({ failed: null, table: { ...answer.table, games: [], players: [], chances: [], elos: [], stdevs: [] } })
  expect([history.rows, history.getPlayers(), history.getElo('Losha')]).toEqual([[], [], 500])
})

it('knows how things stood at the end of a day', () => {
  const days = [null, '2025-12-30', '2025-12-31', '2025-12-31', '2026-01-02']
  const history = historyOf(rowsOf(days.map((played) => ({ played, win: ['A', 'B'], lose: ['C', 'D'] }))))
  expect(history.until('2025-12-31').rows).toEqual(history.rows.slice(0, 4))
  expect(history.until('2025-12-31').getElo('A')).toBe(eloIn(history.rows[3].after, 'A'))
  expect(history.until('2026-01-01').rows).toHaveLength(4)
  expect(history.until('2026-01-02')).toBe(history)
  expect(history.until('2025-01-01').rows).toHaveLength(1)
})
