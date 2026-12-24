import type { PlayedMatch } from '../data/load'
import type { PlayerName } from '../engine/types'
import { ordinal } from './count'
import type { StreakRecord } from './record'
import type { PlayerWrapped } from './wrapped'

/** Among the first this many, the place is the headline. */
const TOP = 3
/** The last place that anything in a wrapped mentions. */
const PLACE_MAX = 10
/** A rating up this much comes before a streak or an upset. */
const CLIMB = 30
const STREAK = 5

/** Where someone is among all players today. */
export interface Rank {
  place: number
  elo: number
}

/** The place as "5th", if it is one of the first ten. Not known for an earlier year. */
export const topPlace = (rank: Rank | null) => (rank && rank.place <= PLACE_MAX ? ordinal(rank.place) : null)

export interface Ending {
  kind: 'place' | 'climb' | 'streak' | 'upset' | 'rise' | 'games'
  /** A number, as large as fits. */
  big: string
  /** What the number is of. */
  words: string | null
  /** Broken between its parts, if at all. */
  detail: string[]
  /** The matches the number is about, if not the year as a whole. */
  lit?: PlayedMatch[]
}

const others = (team: Set<PlayerName>, name: PlayerName) => [...team].filter((one) => one !== name).join()

/**
 * The best thing about the year, for the last card. Never that a rating fell, or a place far down. `label` is how a name in
 * the games is written, and `record` what there is to say about the streak.
 */
export function ending(
  { name, matches, ratings, streak, upset }: PlayerWrapped, rank: Rank | null,
  { label = (one) => one, record = null }: { label?: (name: PlayerName) => string; record?: StreakRecord | null } = {},
): Ending {
  const from = Math.round(ratings[0]?.elo ?? 0), to = Math.round(ratings.at(-1)?.elo ?? 0)
  const place = topPlace(rank)
  const climb = { big: `${from} → ${to}`, words: place && `${place} overall`, detail: [] }

  if (rank && rank.place <= TOP) return { kind: 'place', big: ordinal(rank.place), words: 'overall', detail: [] }
  if (to - from >= CLIMB) return { kind: 'climb', ...climb }
  if (streak.length >= STREAK) return { kind: 'streak', big: `${streak.length}`, words: 'wins in a row', detail: record ? [record.poster] : [], lit: streak }
  if (upset) return {
    kind: 'upset',
    big: `${Math.max(1, Math.round(upset.chance * 100))}%`,
    words: 'chance of winning',
    detail: [`${name} and ${label(others(upset.match.winTeam, name))}`, `beat ${[...upset.match.loseTeam].map(label).join(' and ')}`],
    lit: [upset.match],
  }
  if (to > from) return { kind: 'rise', ...climb }
  return { kind: 'games', big: `${matches}`, words: matches === 1 ? 'game' : 'games', detail: [] }
}
