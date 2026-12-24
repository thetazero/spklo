import { count } from './count'
import { Card } from './parts'
import { RatingLine } from './RatingLine'
import { useDrawn } from './useDrawn'
import type { AllTime } from './wrapped'

/** `2021-05-07` as "May 2021". */
const monthOf = (day: string) =>
  new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

/** Every game of someone who has played for years, with this year's part of the line in blue. */
export function AllTimeCard({ ever: { since, matches, wins, ratings }, year }: { ever: AllTime; year: string }) {
  const drawn = useDrawn()
  return (
    <Card label={`Since ${since}`} big={count(matches, 'game', 'games')}>
      <p>{count(wins, 'win', 'wins')}</p>
      <RatingLine ratings={ratings} drawn={drawn} dayText={monthOf} lit={year} />
    </Card>
  )
}
