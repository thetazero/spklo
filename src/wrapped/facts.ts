import type { PlayedMatch } from '../data/load'
import { mostWith, partnersOf } from './bars'
import { count, ordinal } from './count'
import { PLACE_MAX, type Ending, type Rank } from './headline'
import type { PlayerWrapped } from './wrapped'

export interface Fact {
  label: string
  value: string
}

/** Fewer wins in a row than this are not worth a line. */
const STREAK_MIN = 3

/**
 * Four facts, or two, for under the headline, and none that the headline has already said. Like the headline they never say
 * that a rating fell, or a place far down. With `ever`, few games this year, they are of all the matches instead.
 */
export function factsOf(
  { kind }: Ending, wrapped: PlayerWrapped, matches: PlayedMatch[], all: PlayedMatch[], rank: Rank | null, ever?: PlayerWrapped,
): Fact[] {
  const { name, matches: games, ratings, toughest, opponent, streak, upset, days } = ever ?? wrapped
  const label = (text: string) => (ever ? `${text}, all-time` : text)
  const partners = mostWith(partnersOf(matches, all, name))
  const elo = rank?.elo ?? ratings.at(-1)?.elo
  const place = rank && rank.place <= PLACE_MAX && kind !== 'place' ? `, ${ordinal(rank.place)}` : ''

  const facts: (Fact | false | null | undefined)[] = [
    kind !== 'games' && { label: label('Games'), value: `${games}` },
    partners.length > 0 && { label: label('Most with'), value: partners.join(' + ') },
    toughest ? { label: label('Toughest opponent'), value: toughest.name } : opponent && { label: label('Faced most'), value: opponent.name },
    kind !== 'climb' && kind !== 'rise' && elo !== undefined && { label: 'Rating', value: `${Math.round(elo)}${place}` },
    kind !== 'streak' && streak.length >= STREAK_MIN && { label: label('Longest streak'), value: count(streak.length, 'win', 'wins') },
    kind !== 'upset' && upset && { label: label('Biggest upset'), value: `${Math.max(1, Math.round(upset.chance * 100))}% chance` },
    days > 1 && { label: label('Days'), value: `${days}` },
  ]
  const known = facts.filter((fact) => !!fact)
  return known.slice(0, known.length < 4 ? known.length - (known.length % 2) : 4)
}
