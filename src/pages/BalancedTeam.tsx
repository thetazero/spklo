import { useRef, useState } from 'react'
import type { History, PlayerName } from '../engine/history'
import { Button } from '../components/Button'
import { Matchup, type MatchupSide } from '../components/Matchup'
import { Page } from '../components/Page'
import { PlayerLabel } from '../components/PlayerLabel'
import { PlayerSelector } from '../components/PlayerSelector'
import { useBalanced, type Side } from '../data/balanced'
import { useVariants } from '../data/variants'

const MIN_PLAYERS = 4
const MAX_PLAYERS = 20

function toSide(label: string, { players, elo, chance, together }: Side): MatchupSide {
  return {
    label,
    players: players.map(({ name, elo, games }) => ({ name, elo, matchCount: games })),
    totalElo: elo,
    winProbability: chance,
    note: `${together} ${together === 1 ? 'match' : 'matches'} together`,
  }
}

export function BalancedTeamPage({ history }: { history: History }) {
  const [selectedPlayers, setSelectedPlayers] = useState<PlayerName[]>([])
  const resultRef = useRef<HTMLElement>(null)

  const { any, person } = useVariants()
  const people = new Set(selectedPlayers.map(person)).size

  const missing = MIN_PLAYERS - people
  const { matchups, loading, error, retry } = useBalanced(selectedPlayers, missing <= 0)

  const handlePlayerSelect = (player: PlayerName, shiftKey: boolean) => {
    if (shiftKey) {
      setSelectedPlayers([player])
    } else {
      if (selectedPlayers.includes(player)) {
        setSelectedPlayers(selectedPlayers.filter(p => p !== player))
      } else {
        setSelectedPlayers([...selectedPlayers, player])
      }
    }
  }

  const mostBalanced = matchups[0]

  return (
    <Page title="Balanced" intro={`Pick four or more players to get the fairest teams.${any ? ' Pick someone both ways and the teams use whichever is fairer.' : ''}`}>
      <div className="px-4 pb-4 md:px-0">
        <PlayerSelector
          history={history}
          selectedPlayers={selectedPlayers}
          onPlayerSelect={handlePlayerSelect}
          maxPlayers={MAX_PLAYERS}
        />
      </div>

      {/* Stays in view while picking, so the teams are always one tap away. */}
      {selectedPlayers.length > 0 && (
        <div className="sticky bottom-bar z-10 flex items-center gap-2 border-y border-line bg-page px-4 py-2 md:bottom-0 md:px-0">
          <p className="mr-auto leading-tight font-medium" role="status">
            {people < selectedPlayers.length ? `${people} people` : people} picked
            {missing > 0 && <span className="block text-sm font-normal text-muted">{missing} more needed</span>}
          </p>
          <Button onClick={() => setSelectedPlayers([])}>Clear</Button>
          {mostBalanced && (
            <Button primary onClick={() => resultRef.current?.scrollIntoView()}>See teams</Button>
          )}
        </div>
      )}

      {error && (
        <div className="px-4 pt-6 md:px-0" role="alert">
          <p className="mb-4 text-down">Error: {error}</p>
          <Button onClick={retry}>Try again</Button>
        </div>
      )}
      {loading && !mostBalanced && <p className="px-4 pt-6 text-muted md:px-0" role="status">Loading teams...</p>}

      {mostBalanced && (
        <section ref={resultRef} aria-busy={loading} className="pt-6 aria-busy:opacity-50 md:scroll-mt-14">
          <h2 className="px-4 text-lg font-semibold md:px-0">Most balanced matchup</h2>
          <p className="px-4 pb-3 text-sm text-muted md:px-0">
            ELO difference <span className="font-medium text-fg">{mostBalanced.difference.toFixed(1)}</span>
          </p>
          <div className="px-4 md:px-0">
            <Matchup
              left={toSide('Team 1', mostBalanced.teams[0])}
              right={toSide('Team 2', mostBalanced.teams[1])}
            />
          </div>
        </section>
      )}

      {matchups.length > 1 && (
        <section aria-busy={loading} className="pt-8 pb-4 aria-busy:opacity-50">
          <h2 className="px-4 pb-2 text-lg font-semibold md:px-0">Top {matchups.length} matchups</h2>
          <ol className="mx-4 border-t border-line md:mx-0">
            {matchups.map((matchup, index) => (
              <li key={index} className="border-b border-line py-3 last:border-0">
                <div className="flex justify-between gap-2 text-sm text-muted">
                  <span>#{index + 1}</span>
                  <span>
                    ELO diff <span className="font-medium text-fg">{matchup.difference.toFixed(1)}</span>
                    {' · '}
                    Win <span className="font-medium text-fg">
                      {(Math.max(...matchup.teams.map(({ chance }) => chance)) * 100).toFixed(0)}%
                    </span>
                  </span>
                </div>
                <div className="mt-1 grid grid-cols-2 gap-4 leading-tight">
                  {matchup.teams.map((team, i) => <MatchupTeam key={i} team={team} />)}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </Page>
  )
}

function MatchupTeam({ team: { players, elo } }: { team: Side }) {
  return (
    <div className="min-w-0">
      {players.map(({ name }) => <div key={name}><PlayerLabel name={name} /></div>)}
      <div className="mt-1 text-sm text-muted">{Math.round(elo)}</div>
    </div>
  )
}
