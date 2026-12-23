import { MatchTable } from '../components/MatchTable'
import { Page } from '../components/Page'
import type { PlayedMatch } from '../data/load'

interface MatchesPageProps {
  matches: PlayedMatch[]
}

export function MatchesPage({ matches }: MatchesPageProps) {
  return (
    <Page title="Matches" intro="Ratings going into each match, and what it did to them.">
      <MatchTable matches={matches} />
    </Page>
  )
}
