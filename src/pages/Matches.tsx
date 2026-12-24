import { MatchTable } from '../components/MatchTable'
import { Page } from '../components/Page'
import type { Row } from '../engine/types'

interface MatchesPageProps {
  matches: readonly Row[]
}

export function MatchesPage({ matches }: MatchesPageProps) {
  return (
    <Page title="Matches">
      <MatchTable matches={matches} />
    </Page>
  )
}
