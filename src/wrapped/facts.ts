import type { PlayedMatch } from '../data/load'
import type { Variants } from '../data/variants'
import { mostWith, partnersOf } from './bars'
import { wasUnderdog } from './chapters'
import { count } from './count'
import { topPlace, type Ending, type Rank } from './headline'
import { rival, type PlayerWrapped } from './wrapped'

export interface Fact {
  label: string
  value: string
}

/** Fewer wins in a row than this are not worth a line. */
const STREAK_MIN = 3

/**
 * Four facts, or two, for under the headline, and none that the headline has already said. Like the headline they never say
 * that a rating fell, or a rating or a place far down. With `ever`, few games this year, they are of all the matches instead.
 */
export function factsOf(
  { kind }: Ending, wrapped: PlayerWrapped, matches: PlayedMatch[], variants: Variants, rank: Rank | null, ever?: PlayerWrapped,
): Fact[] {
  const { name, matches: games, streak, days } = ever ?? wrapped
  const label = (text: string) => (ever ? `${text}, all-time` : text)
  const teammates = partnersOf(matches, variants, name)
  const partners = mostWith(teammates)
  const faced = rival(ever ?? wrapped)
  const place = topPlace(rank)

  const facts: (Fact | '' | false | null | undefined)[] = [
    kind !== 'games' && { label: label('Games'), value: `${games}` },
    partners.length > 0 && { label: label('Most with'), value: partners.join(' + ') },
    faced && { label: label(faced.tough ? 'Toughest opponent' : 'Faced most'), value: faced.who.name },
    kind !== 'climb' && kind !== 'rise' && rank && place && { label: 'Rating', value: `${Math.round(rank.elo)}${kind === 'place' ? '' : `, ${place}`}` },
    kind !== 'streak' && streak.length >= STREAK_MIN && { label: label('Longest streak'), value: count(streak.length, 'win', 'wins') },
    !ever && wasUnderdog(wrapped, rank) && { label: 'Underdog wins', value: `${wrapped.underdogWins}` },
    days > 1 && { label: label('Days'), value: `${days}` },
    new Set(teammates).size > 1 && { label: label('Teammates'), value: `${new Set(teammates).size}` },
  ]
  const known = facts.filter((fact) => !!fact)
  return known.slice(0, known.length < 4 ? known.length - (known.length % 2) : 4)
}
