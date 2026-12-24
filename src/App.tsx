import { useState, useEffect } from 'react'
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigationType } from 'react-router-dom'
import { fetchData, toMatch, type Game, type PlayedMatch } from './data/load'
import { makeVariants, VariantsContext, type Variants } from './data/variants'
import { DayPage } from './day/DayPage'
import { createEngine, type Engine } from './engine/main'
import { Button } from './components/Button'
import { Nav } from './components/Nav'
import { Page } from './components/Page'
import { MatchesPage } from './pages/Matches'
import { PlayersPage } from './pages/Players'
import { StatsPage } from './pages/Stats'
import { DetailsPage } from './pages/Details'
import { BalancedTeamPage } from './pages/BalancedTeam'
import { WrappedPage, WrappedPlayerPage } from './wrapped/pages'

/** A page opened from a link starts at its top; going back is left to the browser. */
function ScrollToTop() {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()

  useEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0)
  }, [pathname, navigationType])

  return null
}

function App() {
  const [data, setData] = useState<{ engine: Engine; games: Game[]; matches: PlayedMatch[]; variants: Variants } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadData = async () => {
      try {
        const { games, variants } = await fetchData()
        const { engine, analyzedMatches } = createEngine(games.map(toMatch))
        const matches = analyzedMatches.map((match, i) => ({ ...match, played: games[i].played }))
        setData({ engine, games, matches, variants: makeVariants(variants) })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load matches')
      }
    }
    loadData()
  }, [])

  if (error) {
    return (
      <Page title="spklo">
        <div className="px-4 md:px-0" role="alert">
          <p className="mb-4 text-down">Error: {error}</p>
          <Button onClick={() => window.location.reload()}>Try again</Button>
        </div>
      </Page>
    )
  }
  if (!data) {
    return (
      <Page title="spklo">
        <p className="px-4 text-muted md:px-0" role="status">Loading matches...</p>
      </Page>
    )
  }

  const { engine, games, matches, variants } = data
  return (
    <VariantsContext value={variants}>
      <HashRouter>
        <ScrollToTop />
        <div className="min-h-dvh pb-bar md:pb-8">
          <Nav />
          <Routes>
            <Route path="details" element={<DetailsPage engine={engine} matches={matches} />} />
            <Route path="players" element={<PlayersPage engine={engine} matches={matches} />} />
            <Route path="matches" element={<MatchesPage matches={matches} />} />
            <Route path="day/:day?" element={<DayPage matches={matches} />} />
            {/* Not linked from any page: it goes out as a link when the year is over. */}
            <Route path="wrapped/:year" element={<WrappedPage games={games} analyses={matches} />} />
            <Route path="wrapped/:year/player/:name" element={<WrappedPlayerPage games={games} analyses={matches} />} />
            <Route path="balanced" element={<BalancedTeamPage engine={engine} />} />
            <Route path="stats" element={<StatsPage matches={matches} />} />
            {/* Also #/teams, which was the first page until 2026-12-23. */}
            <Route path="*" element={<Navigate to="/players" replace />} />
          </Routes>
        </div>
      </HashRouter>
    </VariantsContext>
  )
}

export default App
