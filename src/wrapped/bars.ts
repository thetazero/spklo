import type { PlayedMatch } from '../data/load'
import type { PlayerName } from '../engine/types'
import { personOf } from './wrapped'

/** One of a person's matches. */
export interface Bar {
  match: PlayedMatch
  won: boolean
  /** How little the ratings expected the result, from 0 to 1: the bar is as long as that. */
  surprise: number
  lit: boolean
}

/**
 * A person's usual matches in the order played, without those left-handed or injured: a streak leaves them out, so
 * they would break it up. Those in `lit` are marked, or every win where there are none.
 */
export function barsOf(matches: PlayedMatch[], name: PlayerName, lit: PlayedMatch[] = []): Bar[] {
  const marked = new Set(lit)
  return matches.filter((match) => match.winTeam.has(name) || match.loseTeam.has(name)).map((match) => {
    const won = match.winTeam.has(name)
    return { match, won, surprise: 1 - match.expectedWinProbability, lit: marked.size ? marked.has(match) : won }
  })
}

/** Who a person played each of their matches with, however either was playing. */
export function partnersOf(matches: PlayedMatch[], all: PlayedMatch[], name: PlayerName): PlayerName[] {
  const people = new Map([...new Set(all.flatMap((match) => [...match.winTeam, ...match.loseTeam]))]
    .map((player) => [player, personOf(all, player)]))
  return matches.flatMap((match) => [match.winTeam, match.loseTeam].flatMap((team) => {
    const players = [...team].map((player) => people.get(player)!)
    return players.includes(name) ? players.filter((player) => player !== name) : []
  }))
}

/** More bars than this in a row run together on a phone. */
const PER_ROW = 75

/** The bars in rows of about the same length, with a lit run kept in one of them where it fits. */
export function inRows<T extends { lit: boolean }>(bars: T[]): T[][] {
  const count = Math.ceil(bars.length / PER_ROW)
  const starts = Array.from({ length: count }, (_, i) => i * Math.ceil(bars.length / count))
  const lit = bars.flatMap((bar, i) => (bar.lit ? [i] : []))
  const first = lit[0] ?? 0, end = 1 + (lit.at(-1) ?? 0)
  const cut = starts.findIndex((start) => start > first && start < end)
  if (cut > 0 && end - first <= PER_ROW) {
    const before = starts[cut - 1], after = starts[cut + 1] ?? bars.length
    const moved = [first, end]
      .filter((at) => at > before && at < after && at - before <= PER_ROW && after - at <= PER_ROW)
      .sort((a, b) => Math.abs(a - starts[cut]) - Math.abs(b - starts[cut]))
    starts[cut] = moved[0] ?? starts[cut]
  }
  return starts.map((start, i) => bars.slice(start, starts[i + 1]))
}

/** Who they played with, as it can truly be said: "mostly" is half the matches or more, and a tie of two names both. */
export function company(partners: PlayerName[]): string | null {
  const counts = new Map<PlayerName, number>()
  for (const partner of partners) counts.set(partner, (counts.get(partner) ?? 0) + 1)
  const most = Math.max(...counts.values())
  const names = [...counts].filter(([, n]) => n === most).map(([name]) => name)
  if (most < 2 || names.length > 2) return null
  return names.length === 1 && most * 2 >= partners.length ? `mostly with ${names[0]}` : `most often with ${names.join(' and ')}`
}
