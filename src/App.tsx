import { useState, useEffect } from 'react'
import { HashRouter, Routes, Route, Link, Navigate } from 'react-router-dom'
import { fetchGames, toMatch } from './data/load'
import { createEngine, type EngineAndMatches } from './engine/main'
import { TeamsPage } from './pages/Teams'
import { MatchesPage } from './pages/Matches'
import { PlayersPage } from './pages/Players'
import { StatsPage } from './pages/Stats'
import { DetailsPage } from './pages/Details'
import { BalancedTeamPage } from './pages/BalancedTeam'

function App() {
  const [engineData, setEngineData] = useState<EngineAndMatches | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadData = async () => {
      try {
        const games = await fetchGames()
        const data = createEngine(games.map(toMatch))
        setEngineData(data)
        setLoading(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load matches')
        setLoading(false)
      }
    }
    loadData()
  }, [])

  if (loading) return <div className="min-h-screen bg-gray-900 text-gray-100 p-8">Loading matches...</div>
  if (error) return <div className="min-h-screen bg-gray-900 text-red-400 p-8">Error: {error}</div>
  if (!engineData) return <div className="min-h-screen bg-gray-900 text-gray-100 p-8">No data</div>

  return (
    <HashRouter>
      <div className="min-h-screen bg-gray-900 text-gray-100">
        <div className="container mx-auto px-4 py-8">
          <nav className="mb-8">
            <ul className="flex flex-wrap gap-2 sm:gap-4 justify-center">
              <li>
                <Link to="teams" className="inline-block px-3 py-2 sm:px-4 bg-gray-800 hover:bg-gray-700 rounded text-gray-100 text-sm sm:text-base">
                  Teams
                </Link>
              </li>
              <li>
                <Link to="players" className="inline-block px-3 py-2 sm:px-4 bg-gray-800 hover:bg-gray-700 rounded text-gray-100 text-sm sm:text-base">
                  Players
                </Link>
              </li>
              <li>
                <Link to="matches" className="inline-block px-3 py-2 sm:px-4 bg-gray-800 hover:bg-gray-700 rounded text-gray-100 text-sm sm:text-base">
                  Matches
                </Link>
              </li>
              <li>
                <Link to="details" className="inline-block px-3 py-2 sm:px-4 bg-gray-800 hover:bg-gray-700 rounded text-gray-100 text-sm sm:text-base">
                  Details
                </Link>
              </li>
              <li>
                <Link to="balanced" className="inline-block px-3 py-2 sm:px-4 bg-gray-800 hover:bg-gray-700 rounded text-gray-100 text-sm sm:text-base">
                  Balanced
                </Link>
              </li>
              <li>
                <Link to="stats" className="inline-block px-3 py-2 sm:px-4 bg-gray-800 hover:bg-gray-700 rounded text-gray-100 text-sm sm:text-base">
                  Stats
                </Link>
              </li>
            </ul>
          </nav>

          <Routes>
            <Route path="" element={<Navigate to="teams" replace />} />
            <Route path="details" element={<DetailsPage engine={engineData.engine} matches={engineData.analyzedMatches} />} />
            <Route path="players" element={<PlayersPage engine={engineData.engine} />} />
            <Route path="teams" element={<TeamsPage engine={engineData.engine} />} />
            <Route path="matches" element={<MatchesPage matches={engineData.analyzedMatches} />} />
            <Route path="balanced" element={<BalancedTeamPage engine={engineData.engine} />} />
            <Route path="stats" element={<StatsPage matches={engineData.analyzedMatches} />} />
          </Routes>
        </div>
      </div>
    </HashRouter>
  )
}

export default App
