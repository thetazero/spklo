import type { PlayerName } from '../engine/types'
import { count, ordinal } from './count'
import type { PlayerWrapped, Upset } from './wrapped'

/** Among the first this many, the place is the headline. */
const TOP = 3
/** The last place worth mentioning. */
const PLACE_MAX = 10
/** A rating up this much comes before a streak or an upset. */
const CLIMB = 30
const STREAK_HEADLINE = 5
const STREAK_STAT = 3

/** Where someone is among all players today. */
export interface Rank {
  place: number
  elo: number
}

export interface Ending {
  kind: 'place' | 'climb' | 'streak' | 'upset' | 'rise' | 'games'
  headline: string
  under: string | null
  stats: string[]
}

const chanceOf = (upset: Upset) => {
  const percent = Math.max(1, Math.round(upset.chance * 100))
  return `${percent === 8 || percent === 11 || percent === 18 ? 'an' : 'a'} ${percent}% chance`
}
const others = (team: Set<PlayerName>, name: PlayerName) => [...team].filter((one) => one !== name).join(' + ')

/**
 * What the last card says: the best thing about the year, and up to three more. Never that a rating
 * fell, or a place far down. `ever` is given for someone with too few matches this year to say much about.
 */
export function ending(wrapped: PlayerWrapped, rank: Rank | null, ever?: PlayerWrapped): Ending {
  const { name, matches, ratings, partner, upset } = wrapped
  const streak = wrapped.streak.length
  const games = count(matches, 'game', 'games')
  const from = Math.round(ratings[0]?.elo ?? 0), to = Math.round(ratings.at(-1)?.elo ?? 0)
  const place = rank && rank.place <= PLACE_MAX ? `${ordinal(rank.place)} overall` : null
  const climb = { headline: `${from} → ${to}`, under: place }

  const top: Omit<Ending, 'stats'> =
    rank && rank.place <= TOP ? { kind: 'place', headline: `${ordinal(rank.place)} overall`, under: `Rated ${Math.round(rank.elo)}` }
    : to - from >= CLIMB ? { kind: 'climb', ...climb }
    : streak >= STREAK_HEADLINE ? { kind: 'streak', headline: `${streak} wins in a row`, under: null }
    : upset ? {
      kind: 'upset',
      headline: `Beat ${others(upset.match.loseTeam, name)}`,
      under: `with ${others(upset.match.winTeam, name)}, on ${chanceOf(upset)}`,
    }
    : to > from ? { kind: 'rise', ...climb }
    : { kind: 'games', headline: games, under: null }

  const stats = ever
    ? [
      top.kind === 'games' ? `${ever.matches} all-time` : `${games}, ${ever.matches} all-time`,
      ever.partner && `Teamed up most with ${ever.partner.name}, all-time`,
      ever.streak.length >= STREAK_STAT && `Won ${ever.streak.length} in a row, all-time`,
    ]
    : [
      top.kind !== 'games' && games,
      partner && `Teamed up most with ${partner.name}`,
      top.kind !== 'streak' && streak >= STREAK_STAT && `Won ${streak} in a row`,
      top.kind !== 'upset' && upset && `Beat ${chanceOf(upset)}`,
    ]
  return { ...top, stats: stats.filter((stat) => typeof stat === 'string').slice(0, 3) }
}
