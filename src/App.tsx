import { useCallback, useEffect, useState } from 'react'
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigationType } from 'react-router-dom'
import { fetchHistory, type Data } from './data/load'
import { makeVariants, VariantsContext, type Variants } from './data/variants'
import { DayPage } from './day/DayPage'
import type { History } from './engine/history'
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
  const [data, setData] = useState<{ history: History; variants: Variants; behind: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const show = ({ history, variants, behind }: Data) => setData({ history, variants: makeVariants(variants), behind })
  // If it fails, what is on the page is still right for its moment.
  const loadAgain = useCallback(() => { fetchHistory().then(show, () => {}) }, [])

  useEffect(() => {
    fetchHistory().then(show, (err) => setError(err instanceof Error ? err.message : 'Failed to load matches'))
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

  const { history, variants, behind } = data
  return (
    <VariantsContext value={variants}>
      <HashRouter>
        <ScrollToTop />
        <div className="min-h-dvh pb-bar md:pb-8">
          <Nav />
          {behind && (
            <p className="mx-auto max-w-4xl px-4 py-2 text-down" role="alert">Something went wrong with the ratings: the latest changes are not here yet.</p>
          )}
          <Routes>
            <Route path="details" element={<DetailsPage history={history} />} />
            <Route path="players" element={<PlayersPage history={history} />} />
            <Route path="matches" element={<MatchesPage matches={history.rows} />} />
            <Route path="day/:day?" element={<DayPage matches={history.rows} />} />
            {/* Not linked from any page: it goes out as a link when the year is over. */}
            <Route path="wrapped/:year" element={<WrappedPage history={history} />} />
            <Route path="wrapped/:year/player/:name" element={<WrappedPlayerPage history={history} />} />
            <Route path="balanced" element={<BalancedTeamPage history={history} onNewer={loadAgain} />} />
            <Route path="stats" element={<StatsPage matches={history.rows} />} />
            {/* Also #/teams, which was the first page until 2026-12-23. */}
            <Route path="*" element={<Navigate to="/players" replace />} />
          </Routes>
        </div>
      </HashRouter>
    </VariantsContext>
  )
}

export default App
