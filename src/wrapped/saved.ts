import { readFileSync } from 'node:fs'
import { toMatch, type Game } from '../data/load'
import { makeVariants, type Variant } from '../data/variants'
import { createEngine } from '../engine/main'
import { makeYear, type Year } from './year'

/** For the tests: the games of the site as they were on 2026-12-23, kept so that the stories can be checked. */
export function savedGames(): { games: Game[]; variants: Variant[] } {
  const file = JSON.parse(readFileSync('src/wrapped/games.json', 'utf8')) as {
    variants: Variant[]
    games: [number, string | null, string, string, string, string][]
  }
  return {
    variants: file.variants,
    games: file.games.map(([id, played, a, b, c, d]) => ({ id, era: played?.startsWith('2021') ? 'old' : 'new', played, win: [a, b], lose: [c, d] })),
  }
}

/** As if opened on January 1 of the next year, unless `today` says otherwise. */
export function yearOfGames(games: Game[], variants: Variant[], year: number, today = `${year + 1}-01-01`): Year {
  return makeYear({ games, analyses: createEngine(games.map(toMatch)).analyzedMatches, variants: makeVariants(variants), year, today })
}
