import { MatchTable } from '../components/MatchTable'
import { Page } from '../components/Page'
import type { PlayedMatch } from '../data/load'

interface MatchesPageProps {
  matches: PlayedMatch[]
}

export function MatchesPage({ matches }: MatchesPageProps) {
  return (
    <Page title="Matches">
      <MatchTable matches={matches} />
    </Page>
  )
}
