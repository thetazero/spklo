import { MatchTable } from '../components/MatchTable'
import { Page } from '../components/Page'
import type { PlayedMatch } from '../data/load'

interface MatchesPageProps {
  matches: PlayedMatch[]
}

export function MatchesPage({ matches }: MatchesPageProps) {
  return (
    <Page title="Matches" intro="Winners on the left. Tap a match for its ratings.">
      <MatchTable matches={matches} />
    </Page>
  )
}
