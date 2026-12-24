import { readFileSync } from 'node:fs'
import { readHistory } from '../data/load'
import { makeVariants, type Variant } from '../data/variants'
import type { History } from '../engine/history'
import { makeYear, type Year } from './year'

/**
 * For the tests: the matches of the site as they were on 2026-12-23 and the ratings after each, as the server gives them, kept so
 * that the stories can be checked. A test of the server fails when it would work out other ratings from these matches.
 */
export const savedHistory = () => readHistory(JSON.parse(readFileSync('src/wrapped/history.json', 'utf8')))

export function yearOf(history: History, variants: Variant[], year: number): Year {
  return makeYear({ history, variants: makeVariants(variants), year })
}
