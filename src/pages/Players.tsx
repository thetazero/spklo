import { Page } from '../components/Page'
import { PlayerRankings } from '../components/PlayerRankings'
import type { Engine } from '../engine/main'

interface PlayersPageProps {
  engine: Engine
}

export function PlayersPage({ engine }: PlayersPageProps) {
  return (
    <Page title="Players" intro="± is how unsure a rating still is. Tap a player to see their history.">
      <PlayerRankings engine={engine} />
    </Page>
  )
}
