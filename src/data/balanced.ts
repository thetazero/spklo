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

type Answer = { version: number; matchups: BalancedMatchup[] }

/**
 * The fairest matchups of these people, the fairest first. While they are on their way, `loading` says so, and `matchups` are
 * those of the answer before that these people can still play: never one with somebody else. `version`: that of the history on
 * the page. If the server has gone on since, `onNewer` is told, so that the page does not show ratings from two moments.
 */
export function useBalanced(players: PlayerName[], version: number, onNewer: () => void) {
  const [attempt, setAttempt] = useState(0)
  const [last, setLast] = useState<{ asked: string; answer?: Answer; error?: string } | null>(null)
  const query = new URLSearchParams(players.map((name) => ['players', name])).toString()
  const asked = `${query} ${version} ${attempt}`

  useEffect(() => {
    const stop = new AbortController()
    const load = async () => {
      const response = await fetch(`/api/balanced?${query}`, { signal: stop.signal })
      if (!response.ok) {
        // It refuses only what a newer history would not have asked for, such as a name that has been corrected.
        if (response.status === 400 && !stop.signal.aborted) onNewer()
        const why = await response.json().then(({ error }) => error, () => null)
        throw new Error(why ?? `Could not load the teams: ${response.status}`)
      }
      const answer: Answer = await response.json()
      if (stop.signal.aborted) return
      setLast({ asked, answer })
      if (answer.version > version) onNewer()
    }
    load().catch((err) => {
      if (!stop.signal.aborted) setLast({ asked, error: err instanceof Error ? err.message : 'Could not load the teams' })
    })
    return () => stop.abort()
  }, [query, version, asked, onNewer])

  return {
    loading: last?.asked !== asked,
    matchups: (last?.answer?.matchups ?? [])
      .filter(({ teams }) => teams.every((team) => team.players.every(({ name }) => players.includes(name)))),
    error: last?.asked === asked ? last.error : undefined,
    retry: () => {
      onNewer()
      setAttempt(attempt + 1)
    },
  }
}
