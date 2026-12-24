import { useEffect, useState } from 'react'
import type { PlayerName } from '../engine/types'

/** Two people as a team, as `GET /api/balanced` gives them. */
export interface Side {
  players: { name: PlayerName; elo: number; games: number }[]
  /** Their ratings added up. */
  elo: number
  chance: number
  /** How many matches they have played as a team. */
  together: number
}

export interface BalancedMatchup {
  difference: number
  teams: [Side, Side]
}

type Answer = { matchups: BalancedMatchup[] } | { error: string }

const keyOf = (players: PlayerName[]) => new URLSearchParams(players.map((name) => ['players', name])).toString()

/**
 * The fairest matchups of these people, the fairest first. While they are on their way, `matchups` are still those of the
 * people before, and `loading` says so.
 */
export function useBalanced(players: PlayerName[], enough: boolean) {
  const key = enough ? keyOf(players) : null
  const [attempt, setAttempt] = useState(0)
  const [last, setLast] = useState<{ key: string; answer: Answer } | null>(null)

  useEffect(() => {
    if (key === null) return
    const stop = new AbortController()
    const load = async (): Promise<Answer> => {
      const response = await fetch(`/api/balanced?${key}`, { signal: stop.signal })
      if (!response.ok) throw new Error(`Could not load the teams: ${response.status}`)
      return response.json()
    }
    load()
      .catch((err): Answer => ({ error: err instanceof Error ? err.message : 'Could not load the teams' }))
      .then((answer) => { if (!stop.signal.aborted) setLast({ key, answer }) })
    return () => stop.abort()
  }, [key, attempt])

  const answer = key === null ? null : last?.answer
  return {
    loading: key !== null && last?.key !== key,
    matchups: answer && 'matchups' in answer ? answer.matchups : [],
    error: answer && 'error' in answer && last?.key === key ? answer.error : null,
    retry: () => { setLast(null); setAttempt(attempt + 1) },
  }
}
