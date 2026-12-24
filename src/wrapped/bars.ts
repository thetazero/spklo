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

/** Who they played with most: two names if they tie, and none where more do or it was a single time. */
export function mostWith(partners: PlayerName[]): PlayerName[] {
  const counts = new Map<PlayerName, number>()
  for (const partner of partners) counts.set(partner, (counts.get(partner) ?? 0) + 1)
  const most = Math.max(...counts.values())
  const names = [...counts].filter(([, n]) => n === most).map(([name]) => name)
  return most < 2 || names.length > 2 ? [] : names
}
