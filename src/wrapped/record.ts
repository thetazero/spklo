import type { PlayedMatch } from '../data/load'
import type { Variants } from '../data/variants'
import type { PlayerName } from '../engine/types'
import { ordinal } from './count'
import { inYear, upTo } from './wrapped'

/** A streak is worth comparing down to this place. */
const PLACE_MAX = 3

/** What there is to say about how long a streak is next to everybody's: on its card, and shorter on the poster. */
export interface StreakRecord {
  card: string
  poster: string
}

/** Everyone's longest run of wins. As in a wrapped, only of the matches they played as they usually do. */
function longestStreaks(matches: PlayedMatch[], { how }: Variants): Map<PlayerName, number> {
  const runs = new Map<PlayerName, number>(), longest = new Map<PlayerName, number>()
  for (const match of matches) {
    for (const name of match.loseTeam) runs.set(name, 0)
    for (const name of match.winTeam) {
      if (how(name)) continue
      const run = (runs.get(name) ?? 0) + 1
      runs.set(name, run)
      longest.set(name, Math.max(run, longest.get(name) ?? 0))
    }
  }
  return longest
}

/** People with as long a streak share a place. */
const placeOf = (streaks: Map<PlayerName, number>, wins: number) => 1 + [...streaks.values()].filter((other) => other > wins).length

/** For the longest streak of someone's year, or with `ever` of all their matches up to its end. */
export function streakRecord(all: PlayedMatch[], variants: Variants, name: PlayerName, year: string, ever = false): StreakRecord | null {
  const always = longestStreaks(upTo(all, year), variants)
  const streaks = ever ? always : longestStreaks(inYear(all, year), variants)
  const wins = streaks.get(name)
  if (!wins) return null
  const others = [...always].filter(([other]) => other !== name).map(([, theirs]) => theirs)
  if (always.get(name) === wins && others.every((theirs) => theirs < wins))
    return { card: 'The longest anyone has ever had', poster: 'The longest ever' }
  const place = placeOf(streaks, wins)
  if (place > PLACE_MAX) return null
  const longest = place === 1 ? 'longest' : `${ordinal(place)} longest`
  if (!ever) return { card: `The ${longest} of anyone in ${year}`, poster: place === 1 ? `The longest of ${year}` : `${longest} of ${year}` }
  // Someone else has had one as long.
  return place === 1 ? { card: 'Nobody has ever had a longer one', poster: 'Nobody had a longer one' }
    : { card: `The ${longest} anyone has ever had`, poster: `${longest} ever` }
}
