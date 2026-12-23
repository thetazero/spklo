import { useState, useEffect } from 'react'
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigationType } from 'react-router-dom'
import { fetchGames, toMatch, type PlayedMatch } from './data/load'
import { createEngine, type Engine } from './engine/main'
import { Nav } from './components/Nav'
import { Page } from './components/Page'
import { MatchesPage } from './pages/Matches'
import { PlayersPage } from './pages/Players'
import { StatsPage } from './pages/Stats'
import { DetailsPage } from './pages/Details'
import { BalancedTeamPage } from './pages/BalancedTeam'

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
  const [data, setData] = useState<{ engine: Engine; matches: PlayedMatch[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadData = async () => {
      try {
        const games = await fetchGames()
        const { engine, analyzedMatches } = createEngine(games.map(toMatch))
        const matches = analyzedMatches.map((match, i) => ({ ...match, played: games[i].played }))
        setData({ engine, matches })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load matches')
      }
    }
    loadData()
  }, [])

  if (error) {
    return (
      <Page title="spklo">
        <div className="p-4 md:px-0" role="alert">
          <p className="mb-4 font-bold text-down">Error: {error}</p>
          <button onClick={() => window.location.reload()} className="min-h-11 rounded-full bg-ink px-6 font-bold text-white hover:bg-soft">
            Try again
          </button>
        </div>
      </Page>
    )
  }
  if (!data) {
    return (
      <Page title="spklo">
        <p className="p-4 font-medium md:px-0" role="status">Loading matches...</p>
      </Page>
    )
  }

  const { engine, matches } = data
  return (
    <HashRouter>
      <ScrollToTop />
      <div className="min-h-dvh pb-bar md:pb-8">
        <Nav />
        <Routes>
          <Route path="details" element={<DetailsPage engine={engine} matches={matches} />} />
          <Route path="players" element={<PlayersPage engine={engine} />} />
          <Route path="matches" element={<MatchesPage matches={matches} />} />
          <Route path="balanced" element={<BalancedTeamPage engine={engine} />} />
          <Route path="stats" element={<StatsPage matches={matches} />} />
          {/* Also #/teams, which was the first page until 2026-12-23. */}
          <Route path="*" element={<Navigate to="/players" replace />} />
        </Routes>
      </div>
    </HashRouter>
  )
}

export default App
