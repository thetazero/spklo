import { useMemo, useRef, useState } from 'react'
import type { Engine } from '../engine/main'
import type { PlayerName } from '../engine/types'
import { Court, type CourtSide } from '../components/Court'
import { Page } from '../components/Page'
import { PlayerSelector } from '../components/PlayerSelector'

interface BalancedTeamPageProps {
  engine: Engine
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

function calculateWinProbability(teamElo: number, opponentElo: number): number {
  return 1 / (1 + Math.pow(10, (opponentElo - teamElo) / 400))
}

function findAllMatchups(players: PlayerName[], engine: Engine): MatchupResult[] {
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
      // Skip if teams share a player
      if (team1.some(p => team2.includes(p))) continue

      const team1Elo = engine.getCombinedElo(new Set(team1))
      const team2Elo = engine.getCombinedElo(new Set(team2))
      matchups.push({
        team1,
        team2,
        team1Elo,
        team2Elo,
        eloDifference: Math.abs(team1Elo - team2Elo),
        team1WinProbability: calculateWinProbability(team1Elo, team2Elo)
      })
    }
  }

  return matchups.sort((a, b) => a.eloDifference - b.eloDifference)
}

function toSide(label: string, team: [PlayerName, PlayerName], winProbability: number, engine: Engine): CourtSide {
  const together = engine.getPairMatchCount(...team)
  return {
    label,
    players: team.map(name => ({ name, elo: engine.getElo(name), matchCount: engine.getMatchCount(name) })),
    totalElo: engine.getCombinedElo(new Set(team)),
    winProbability,
    note: `${together} ${together === 1 ? 'match' : 'matches'} together`,
  }
}

export function BalancedTeamPage({ engine }: BalancedTeamPageProps) {
  const [selectedPlayers, setSelectedPlayers] = useState<PlayerName[]>([])
  const resultRef = useRef<HTMLElement>(null)

  const matchups = useMemo(() => {
    if (selectedPlayers.length < MIN_PLAYERS) return []
    return findAllMatchups(selectedPlayers, engine)
  }, [selectedPlayers, engine])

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
  const missing = MIN_PLAYERS - selectedPlayers.length

  return (
    <Page title="Balanced" intro="Pick everyone who is here, four or more, and get the fairest teams.">
      <div className="p-4 md:px-0 md:pt-0">
        <PlayerSelector
          engine={engine}
          selectedPlayers={selectedPlayers}
          onPlayerSelect={handlePlayerSelect}
          maxPlayers={MAX_PLAYERS}
        />
      </div>

      {/* Stays in view while picking, so the teams are always one tap away. */}
      {selectedPlayers.length > 0 && (
        <div className="sticky bottom-bar z-10 flex items-center gap-2 border-y-2 border-ink bg-white px-4 py-2 md:bottom-4 md:rounded-full md:border-2">
          <p className="mr-auto leading-tight font-bold" role="status">
            {selectedPlayers.length} picked
            {missing > 0 && <span className="block text-sm font-medium">{missing} more needed</span>}
          </p>
          <button
            onClick={() => setSelectedPlayers([])}
            className="min-h-11 rounded-full border-2 border-ink px-4 font-bold hover:bg-grass"
          >
            Clear
          </button>
          {mostBalanced && (
            <button
              onClick={() => resultRef.current?.scrollIntoView()}
              className="min-h-11 rounded-full bg-ink px-4 font-bold text-white hover:bg-soft"
            >
              See teams
            </button>
          )}
        </div>
      )}

      {mostBalanced && (
        <section ref={resultRef} className="pt-6 md:scroll-mt-14">
          <h2 className="px-4 text-xl font-extrabold md:px-0">Most balanced matchup</h2>
          <p className="px-4 pb-2 md:px-0">
            ELO difference <span className="font-bold">{mostBalanced.eloDifference.toFixed(1)}</span>
          </p>
          <Court
            left={toSide('Team 1', mostBalanced.team1, mostBalanced.team1WinProbability, engine)}
            right={toSide('Team 2', mostBalanced.team2, 1 - mostBalanced.team1WinProbability, engine)}
          />
        </section>
      )}

      {topMatchups.length > 1 && (
        <section className="pt-6 pb-4">
          <h2 className="px-4 pb-2 text-xl font-extrabold md:px-0">Top {topMatchups.length} matchups</h2>
          <ol className="divide-y divide-line bg-white md:overflow-hidden md:rounded-2xl">
            {topMatchups.map((matchup, index) => (
              <li key={index} className="px-4 py-3">
                <div className="flex justify-between gap-2 text-sm">
                  <span className="font-bold">#{index + 1}</span>
                  <span>
                    ELO diff <span className="font-bold">{matchup.eloDifference.toFixed(1)}</span>
                    {' · '}
                    Win <span className="font-bold">
                      {(Math.max(matchup.team1WinProbability, 1 - matchup.team1WinProbability) * 100).toFixed(0)}%
                    </span>
                  </span>
                </div>
                <div className="mt-1 grid grid-cols-2 gap-6 leading-tight">
                  <MatchupTeam team={matchup.team1} elo={matchup.team1Elo} />
                  <MatchupTeam team={matchup.team2} elo={matchup.team2Elo} right />
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </Page>
  )
}

function MatchupTeam({ team, elo, right }: { team: [PlayerName, PlayerName]; elo: number; right?: boolean }) {
  return (
    <div className={`min-w-0 ${right ? 'text-right' : ''}`}>
      <div className="text-xl font-extrabold">{Math.round(elo)}</div>
      {team.map(name => <div key={name} className="font-semibold">{name}</div>)}
    </div>
  )
}
