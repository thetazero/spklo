import { useMemo, useRef, useState } from 'react'
import type { Chance, History } from '../engine/main'
import type { PlayerName } from '../engine/types'
import { Button } from '../components/Button'
import { Matchup, type MatchupSide } from '../components/Matchup'
import { Page } from '../components/Page'
import { PlayerLabel } from '../components/PlayerLabel'
import { PlayerSelector } from '../components/PlayerSelector'
import { useVariants, type Variants } from '../data/variants'

interface BalancedTeamPageProps {
  history: History
  chance: Chance
}

const MIN_PLAYERS = 4
const MAX_PLAYERS = 20

interface MatchupResult {
  team1: [PlayerName, PlayerName]
  team2: [PlayerName, PlayerName]
  team1Elo: number
  team2Elo: number
  eloDifference: number
  team1WinProbability: number
}

const combinedElo = (history: History, [a, b]: [PlayerName, PlayerName]) => history.getElo(a) + history.getElo(b)

function findAllMatchups(players: PlayerName[], history: History, chance: Chance, person: Variants['person']): MatchupResult[] {
  const matchups: MatchupResult[] = []

  // Generate all possible pairs
  const pairs: [PlayerName, PlayerName][] = []
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      pairs.push([players[i], players[j]])
    }
  }

  // Generate all matchups (each pair of non-overlapping pairs)
  for (let i = 0; i < pairs.length; i++) {
    for (let j = i + 1; j < pairs.length; j++) {
      const team1 = pairs[i]
      const team2 = pairs[j]
      // Skip if anyone is in it twice, themselves or playing left-handed
      if (new Set([...team1, ...team2].map(person)).size < 4) continue

      const team1Elo = combinedElo(history, team1)
      const team2Elo = combinedElo(history, team2)
      matchups.push({
        team1,
        team2,
        team1Elo,
        team2Elo,
        eloDifference: Math.abs(team1Elo - team2Elo),
        team1WinProbability: chance(new Set(team1), new Set(team2))
      })
    }
  }

  return matchups.sort((a, b) => a.eloDifference - b.eloDifference)
}

function toSide(label: string, team: [PlayerName, PlayerName], winProbability: number, history: History): MatchupSide {
  const together = history.getPairMatchCount(...team)
  return {
    label,
    players: team.map(name => ({ name, elo: history.getElo(name), matchCount: history.getMatchCount(name) })),
    totalElo: combinedElo(history, team),
    winProbability,
    note: `${together} ${together === 1 ? 'match' : 'matches'} together`,
  }
}

export function BalancedTeamPage({ history, chance }: BalancedTeamPageProps) {
  const [selectedPlayers, setSelectedPlayers] = useState<PlayerName[]>([])
  const resultRef = useRef<HTMLElement>(null)

  const { any, person } = useVariants()
  const people = new Set(selectedPlayers.map(person)).size

  const matchups = useMemo(() => {
    if (selectedPlayers.length < MIN_PLAYERS) return []
    return findAllMatchups(selectedPlayers, history, chance, person)
  }, [selectedPlayers, history, chance, person])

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
  const topMatchups = matchups.slice(0, 10)
  const missing = MIN_PLAYERS - people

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

      {mostBalanced && (
        <section ref={resultRef} className="pt-6 md:scroll-mt-14">
          <h2 className="px-4 text-lg font-semibold md:px-0">Most balanced matchup</h2>
          <p className="px-4 pb-3 text-sm text-muted md:px-0">
            ELO difference <span className="font-medium text-fg">{mostBalanced.eloDifference.toFixed(1)}</span>
          </p>
          <div className="px-4 md:px-0">
            <Matchup
              left={toSide('Team 1', mostBalanced.team1, mostBalanced.team1WinProbability, history)}
              right={toSide('Team 2', mostBalanced.team2, 1 - mostBalanced.team1WinProbability, history)}
            />
          </div>
        </section>
      )}

      {topMatchups.length > 1 && (
        <section className="pt-8 pb-4">
          <h2 className="px-4 pb-2 text-lg font-semibold md:px-0">Top {topMatchups.length} matchups</h2>
          <ol className="mx-4 border-t border-line md:mx-0">
            {topMatchups.map((matchup, index) => (
              <li key={index} className="border-b border-line py-3 last:border-0">
                <div className="flex justify-between gap-2 text-sm text-muted">
                  <span>#{index + 1}</span>
                  <span>
                    ELO diff <span className="font-medium text-fg">{matchup.eloDifference.toFixed(1)}</span>
                    {' · '}
                    Win <span className="font-medium text-fg">
                      {(Math.max(matchup.team1WinProbability, 1 - matchup.team1WinProbability) * 100).toFixed(0)}%
                    </span>
                  </span>
                </div>
                <div className="mt-1 grid grid-cols-2 gap-4 leading-tight">
                  <MatchupTeam team={matchup.team1} elo={matchup.team1Elo} />
                  <MatchupTeam team={matchup.team2} elo={matchup.team2Elo} />
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </Page>
  )
}

function MatchupTeam({ team, elo }: { team: [PlayerName, PlayerName]; elo: number }) {
  return (
    <div className="min-w-0">
      {team.map(name => <div key={name}><PlayerLabel name={name} /></div>)}
      <div className="mt-1 text-sm text-muted">{Math.round(elo)}</div>
    </div>
  )
}
