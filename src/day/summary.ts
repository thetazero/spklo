import { eloIn, type PlayerName, type Row } from '../engine/history'

export interface Standing {
  name: PlayerName
  wins: number
  losses: number
  /** What the day so far did to their rating, in Elo. That moves a little in matches they sit out too. */
  change: number
}

export interface DaySummary {
  matches: readonly Row[]
  /** The table before the first match, after it, and so on: one more than there are matches. */
  standings: Standing[][]
  /** The win the model thought least likely, if any winner was the underdog. */
  upset: { match: Row; chance: number } | null
  climber: { name: PlayerName; change: number } | null
  /** The pair that won most above what it lost, from two wins up. */
  pair: { names: PlayerName[]; wins: number; losses: number } | null
  /** Most wins in a row among the matches a player was in, from three up. */
  streak: { name: PlayerName; wins: number } | null
}

const rank = (a: Standing, b: Standing) =>
  b.wins - b.losses - (a.wins - a.losses) || b.change - a.change || a.name.localeCompare(b.name)

/** The days that have matches, oldest first. */
export function playedDays(matches: readonly Row[]): string[] {
  return [...new Set(matches.flatMap((match) => match.played ?? []))].sort()
}

/** The day's matches, in the order played; null if there were none. */
export function summarizeDay(all: readonly Row[], day: string): DaySummary | null {
  const matches = all.filter((match) => match.played === day)
  if (matches.length === 0) return null

  const names = new Set(matches.flatMap((match) => [...match.winTeam, ...match.loseTeam]))
  let table: Standing[] = [...names].map((name) => ({ name, wins: 0, losses: 0, change: 0 })).sort(rank)
  const standings = [table]
  const pairs = new Map<string, { names: PlayerName[]; wins: number; losses: number }>()
  const running = new Map<PlayerName, number>()
  let streak: DaySummary['streak'] = null

  for (const match of matches) {
    table = table
      .map((row) => {
        const won = match.winTeam.has(row.name)
        const lost = match.loseTeam.has(row.name)
        return {
          name: row.name,
          wins: row.wins + (won ? 1 : 0),
          losses: row.losses + (lost ? 1 : 0),
          change: eloIn(match.after, row.name) - eloIn(matches[0].before, row.name),
        }
      })
      .sort(rank)
    standings.push(table)

    for (const [team, won] of [[match.winTeam, true], [match.loseTeam, false]] as const) {
      const players = [...team].sort()
      const key = players.join('\n')
      const pair = pairs.get(key) ?? { names: players, wins: 0, losses: 0 }
      pair[won ? 'wins' : 'losses'] += 1
      pairs.set(key, pair)
      for (const name of players) {
        const wins = won ? (running.get(name) ?? 0) + 1 : 0
        running.set(name, wins)
        if (wins >= 3 && wins > (streak?.wins ?? 0)) streak = { name, wins }
      }
    }
  }

  const least = matches.reduce((a, b) => (b.expectedWinProbability < a.expectedWinProbability ? b : a))
  const climber = table.reduce((a, b) => (b.change > a.change ? b : a))
  const pair = [...pairs.values()]
    .filter((p) => p.wins >= 2 && p.wins > p.losses)
    .sort((a, b) => b.wins - b.losses - (a.wins - a.losses) || b.wins - a.wins)[0]

  return {
    matches,
    standings,
    upset: least.expectedWinProbability < 0.5 ? { match: least, chance: least.expectedWinProbability } : null,
    climber: climber.change > 0 ? { name: climber.name, change: climber.change } : null,
    pair: pair ?? null,
    streak,
  }
}
