import { topPlace, type Rank } from './headline'
import { rival, type AllTime, type PlayerWrapped } from './wrapped'

export type CardId =
  | 'start' | 'games' | 'partner' | 'rival' | 'underdog' | 'streak' | 'upset' | 'rating' | 'place' | 'since' | 'ever' | 'end'

/** Wins as the underdog before they are worth telling, and wins in a row. */
const UNDERDOG_MIN = 3
const STREAK_MIN = 3

/** Whether they won often as the underdog: for those without a place, as the others are expected to win, or if it was every win. */
export const wasUnderdog = ({ wins, underdogWins }: PlayerWrapped, rank: Rank | null) =>
  !!rank && underdogWins >= UNDERDOG_MIN && (!topPlace(rank) || underdogWins === wins)

/**
 * Which cards someone gets, in order. A chapter has two at most, so nobody has more than eight, and there is no card without
 * something to say. `ever`, everything they have played, is for someone with few games this year: theirs are of all of it.
 *
 * |              | A year of games                              | Few games this year          |
 * | Your year    | games, among the group's                     | the same, and what they were |
 * | Your people  | partner; toughest opponent, or most faced    | partner                      |
 * | Your moments | wins as the underdog, or a streak; the upset | streak                       |
 * | Your rating  | over the year; since the first year          | place; since the first year  |
 * | The poster   |                                              |                              |
 */
export function chosenCards(
  { wrapped, ever, rank, since }: { wrapped: PlayerWrapped; ever?: PlayerWrapped; rank: Rank | null; since: AllTime | null },
): CardId[] {
  const { partner, streak } = ever ?? wrapped
  const chapters: (CardId | false | null)[][] = ever
    ? [
      ['start', wrapped.played.length > 0 && 'games'],
      [partner && 'partner'],
      [streak.length >= STREAK_MIN && 'streak'],
      [topPlace(rank) !== null && 'place', since ? 'since' : 'ever'],
    ]
    : [
      ['start'],
      [partner && 'partner', rival(wrapped) && 'rival'],
      [wasUnderdog(wrapped, rank) ? 'underdog' : streak.length >= STREAK_MIN && 'streak', wrapped.upset && 'upset'],
      [wrapped.ratings.length > 1 && 'rating', since && 'since'],
    ]
  return [...chapters.flat().filter((id) => !!id), 'end']
}
