import { Page } from '../components/Page'
import { PlayerRankings } from '../components/PlayerRankings'
import { LatestDay } from '../day/RecapLink'
import type { History } from '../engine/history'

interface PlayersPageProps {
  history: History
}

export function PlayersPage({ history }: PlayersPageProps) {
  return (
    <Page title="Players" intro="± is how uncertain the rating is. Tap a player for their history.">
      <LatestDay matches={history.rows} />
      <PlayerRankings history={history} />
    </Page>
  )
}
