import { Page } from '../components/Page'
import { PlayerRankings } from '../components/PlayerRankings'
import type { PlayedMatch } from '../data/load'
import { LatestDay } from '../day/RecapLink'
import { LatestWrapped } from '../wrapped/WrappedLink'
import type { Engine } from '../engine/main'

interface PlayersPageProps {
  engine: Engine
  matches: PlayedMatch[]
}

export function PlayersPage({ engine, matches }: PlayersPageProps) {
  return (
    <Page title="Players" intro="± is how uncertain the rating is. Tap a player for their history.">
      <LatestDay matches={matches} />
      <LatestWrapped matches={matches} />
      <PlayerRankings engine={engine} />
    </Page>
  )
}
