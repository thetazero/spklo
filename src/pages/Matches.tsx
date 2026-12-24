import { MatchTable } from '../components/MatchTable'
import type { PlayedMatch } from '../data/load'
import { LatestDayLink } from '../day/LatestDayLink'

interface MatchesPageProps {
  matches: PlayedMatch[]
}

export function MatchesPage({ matches }: MatchesPageProps) {
  return (
    <div className="bg-gray-800 rounded-lg shadow-md p-6">
      <LatestDayLink matches={matches} />
      <MatchTable matches={matches} />
    </div>
  )
}
