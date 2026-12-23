import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import type { Match } from '../engine/types'
import { fetchGames, toMatch, type Game } from '../data/load'

const here = dirname(fileURLToPath(import.meta.url))
// Reproducible snapshot of the live games, so tuning is deterministic across
// runs. Gitignored; refresh with `npm run eval:refresh`.
const CACHE = join(here, '..', 'data', '.games-cache.json')
const ORIGIN = process.env.SPIKE_URL ?? 'https://spike.losha.dev'

export type EvalDataset = 'old' | 'both'

/**
 * The games the app shows, but deterministically: cached on the first fetch so
 * repeated tuning runs see identical data. Pass `refresh` to fetch them again;
 * if that fails, the cache is used, and the source says so.
 */
export async function loadEvalMatches(
  dataset: EvalDataset = 'both',
  refresh = false,
): Promise<{ matches: Match[]; source: string }> {
  let games: Game[]
  let source = `cache (${CACHE})`
  if (!refresh && existsSync(CACHE)) {
    games = JSON.parse(readFileSync(CACHE, 'utf8'))
  } else {
    try {
      games = await fetchGames(ORIGIN)
      writeFileSync(CACHE, JSON.stringify(games))
      source = `${ORIGIN} (fetched, cached)`
    } catch (err) {
      if (!existsSync(CACHE)) throw err
      games = JSON.parse(readFileSync(CACHE, 'utf8'))
      source = `cache — refresh failed (${(err as Error).message})`
    }
  }
  if (dataset === 'old') games = games.filter(g => g.era === 'old')
  return { matches: games.map(toMatch), source }
}
