import { Fragment, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../components/Button'
import { EloGraph } from '../components/EloGraph'
import { MatchTable } from '../components/MatchTable'
import { Page } from '../components/Page'
import { PlayerCard } from '../components/PlayerCard'
import { TeamLabel } from '../components/PlayerLabel'
import { PlayerSelector } from '../components/PlayerSelector'
import { TeamCard } from '../components/TeamCard'
import { detailsLink } from '../data/detailsLink'
import { capital, useVariants } from '../data/variants'
import type { History } from '../engine/history'
import type { PlayerName } from '../engine/types'

interface DetailsPageProps {
  history: History
}

const MAX_PLAYERS = 2

export function DetailsPage({ history }: DetailsPageProps) {
  // Who is selected lives in the address (`?p=Neel&p=Losha`), so that the
  // rankings can link to a player, and a history can be sent to someone.
  const [searchParams, setSearchParams] = useSearchParams()
  const { person, how, label, selves } = useVariants()
  const selectedPlayers = useMemo(() => {
    const known = new Set(history.getPlayers())
    return [...new Set(searchParams.getAll('p'))].filter(p => known.has(p)).slice(0, MAX_PLAYERS)
  }, [searchParams, history])

  // Once someone is picked the list of everyone folds away: what you came for
  // is their history, not another screen and a half of names.
  const [isPicking, setIsPicking] = useState(false)
  const changeRef = useRef<HTMLButtonElement>(null)
  const showPicker = isPicking || selectedPlayers.length === 0

  const select = (players: PlayerName[]) =>
    setSearchParams(players.map((p): [string, string] => ['p', p]), { replace: true })

  // One player: all their matches. Two: the ones they played as a team.
  const filteredMatches = useMemo(() => {
    if (selectedPlayers.length === 0) return []
    return history.rows.filter(match =>
      selectedPlayers.every(p => match.winTeam.has(p)) || selectedPlayers.every(p => match.loseTeam.has(p))
    )
  }, [selectedPlayers, history])

  const wins = filteredMatches.filter(match => selectedPlayers.every(p => match.winTeam.has(p))).length
  const losses = filteredMatches.length - wins

  const handlePlayerSelect = (player: PlayerName, shiftKey: boolean) => {
    if (!shiftKey && selectedPlayers.includes(player)) {
      select(selectedPlayers.filter(p => p !== player))
      return
    }
    // Nobody is their own teammate: another of someone's selves takes the place of the one picked.
    const others = selectedPlayers.filter(p => person(p) !== person(player))
    // Shift+click, or a third player: exactly this one
    const isFull = others.length >= MAX_PLAYERS
    select(shiftKey || isFull ? [player] : [...others, player])
    setIsPicking(false)
    window.scrollTo(0, 0)
    // The button that was pressed goes away with the list.
    setTimeout(() => changeRef.current?.focus({ preventScroll: true }))
  }

  const [player1, player2] = selectedPlayers
  const known = history.getPlayers()
  // Everyone the one player on show also plays as.
  const played = player1 && !player2 ? selves(player1).filter(p => known.includes(p)) : []

  const summary = player1 && (
    <div className="px-4 pb-4 md:px-0">
      {played.length > 1 && (
        <nav aria-label="How they play" className="mb-4 flex flex-wrap gap-2">
          {played.map(name => (
            <Link
              key={name}
              to={detailsLink(name)}
              replace
              aria-current={name === player1 ? 'page' : undefined}
              className="flex min-h-11 items-center rounded-lg bg-fill px-3.5 aria-[current]:bg-accent aria-[current]:text-on-accent"
            >
              {capital(how(name) ?? 'usual')}
            </Link>
          ))}
        </nav>
      )}
      {player2 ? (
        <TeamCard
          players={selectedPlayers.map(name => ({
            name,
            elo: history.getElo(name),
            matchCount: history.getMatchCount(name),
          }))}
          pairMatchCount={history.getPairMatchCount(player1, player2)}
          wins={wins}
          losses={losses}
          totalElo={history.getElo(player1) + history.getElo(player2)}
        />
      ) : (
        <PlayerCard
          elo={history.getElo(player1)}
          matchCount={history.getMatchCount(player1)}
          wins={wins}
          losses={losses}
          eloStdev={history.getEloStdev(player1)}
        />
      )}
      <div className="mt-4 flex gap-2">
        <Button
          ref={changeRef}
          aria-expanded={isPicking}
          onClick={() => setIsPicking(!isPicking)}
        >
          {isPicking ? 'Done' : player2 ? 'Change players' : 'Add a teammate'}
        </Button>
        <Button
          onClick={() => { select([]); setIsPicking(false) }}
        >
          Clear
        </Button>
      </div>
    </div>
  )

  return (
    <Page
      title={player1 ? <TeamLabel names={selectedPlayers} /> : 'Details'}
      intro={player1 ? undefined : 'Pick one player, or two to see them as a team.'}
    >
      {summary}

      {showPicker && (
        <div className="px-4 pb-4 md:px-0">
          {player1 && (
            <p className="mb-4 text-sm text-muted">
              {player2 ? 'Tap someone else to see only them.' : `Tap who to see with ${label(player1)}.`}
            </p>
          )}
          <PlayerSelector
            history={history}
            selectedPlayers={selectedPlayers}
            onPlayerSelect={handlePlayerSelect}
          />
        </div>
      )}

      {filteredMatches.length > 0 && (
        // The key starts a new selection on its latest match and first page.
        <Fragment key={selectedPlayers.join()}>
          <EloGraph history={history} selectedPlayers={selectedPlayers} otherSelves={played.filter(p => p !== player1)} />
          <h2 className="px-4 pt-6 text-lg font-semibold md:px-0">
            Match history ({filteredMatches.length} matches)
          </h2>
          <MatchTable matches={filteredMatches} selectedPlayers={selectedPlayers} />
        </Fragment>
      )}

      {player2 && filteredMatches.length === 0 && (
        <p className="px-4 text-muted md:px-0">They have not played a match together yet.</p>
      )}
    </Page>
  )
}
