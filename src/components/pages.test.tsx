// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createEngine, type Match, type MatchAnalysis } from '../engine/main'
import { CalibrationCard } from './CalibrationCard'
import { PlayerCalibrationCard } from './PlayerCalibrationCard'
import { DetailsPage } from '../pages/Details'
import { MatchesPage } from '../pages/Matches'

let root: Root
let page: HTMLElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('scrollTo', () => {})
  Element.prototype.scrollIntoView = () => {}
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  page = document.body.appendChild(document.createElement('div'))
  root = createRoot(page)
})
afterEach(() => {
  act(() => root.unmount())
  page.remove()
  vi.unstubAllGlobals()
})

const show = (node: ReactNode) => act(() => root.render(node))
const click = (tag: string, text: string) => {
  const found = [...page.querySelectorAll<HTMLElement>(tag)].find(el => el.textContent!.startsWith(text))
  if (!found) throw new Error(`no ${tag} says ${text}`)
  act(() => found.click())
}
const column = (n: number) => [...page.querySelectorAll(`tbody td:nth-child(${n})`)].map(td => td.textContent)
const times = (n: number, win: string[], lose: string[]): Match[] =>
  Array.from({ length: n }, () => ({ winner: new Set(win), loser: new Set(lose) }))

const details = (matches: Match[]) => {
  const { engine, analyzedMatches } = createEngine(matches)
  const played = analyzedMatches.map(match => ({ ...match, played: null }))
  show(<MemoryRouter><DetailsPage engine={engine} matches={played} /></MemoryRouter>)
}

it('Details: another selection starts on its first page', () => {
  details([...times(50, ['Ann', 'Bob'], ['Cat', 'Dan']), ...times(3, ['Ann', 'Cat'], ['Bob', 'Dan'])])
  click('button', 'Ann')
  click('button', 'Next')
  click('button', 'Next')
  expect(page.textContent).toContain('Page 3 of 3')
  click('button', 'Add a teammate')
  click('button', 'Cat')
  expect(page.textContent).toContain('Page 1 of 1')
  expect(page.querySelectorAll('main ol > li')).toHaveLength(3)
})

it('Details: with two players picked, one tap or shift+click shows only another', () => {
  const title = () => page.querySelector('h1')!.textContent
  details(times(3, ['Ann', 'Bob'], ['Cat', 'Dan']))
  click('button', 'Ann')
  click('button', 'Add a teammate')
  click('button', 'Bob')
  expect(title()).toBe('Ann + Bob')
  click('button', 'Change players')
  click('button', 'Cat')
  expect(title()).toBe('Cat')

  click('button', 'Add a teammate')
  click('button', 'Dan')
  click('button', 'Change players')
  const dan = [...page.querySelectorAll('button')].find(el => el.textContent === 'Dan')!
  act(() => { dan.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true })) })
  expect(title()).toBe('Dan')
})

it('Details: the graph of a rating that hardly moved has an axis that can be read', () => {
  details(times(3, ['Ann', 'Bob'], ['Cat', 'Dan']))
  click('button', 'Ann')
  const ticks = [...page.querySelectorAll('svg text[text-anchor=end]')].map(tick => tick.textContent)
  expect(ticks.length).toBeGreaterThan(1)
  expect(new Set(ticks).size).toBe(ticks.length)
})

const teams = (row: Element) => [...row.querySelectorAll('ul')].map(ul => ul.parentElement!.textContent)

it('Details: the selected player is on the left, won or lost', () => {
  details([...times(1, ['Ann', 'Bob'], ['Cat', 'Dan']), ...times(1, ['Cat', 'Ann'], ['Bob', 'Dan'])])
  click('button', 'Bob')
  const [newest, oldest] = [...page.querySelectorAll('main ol > li')].map(teams)
  expect(newest[0]).toMatch(/^LostBob\d+-\d+\.\dDan\d+-\d+\.\d$/)
  expect(newest[1]).toMatch(/^Won, \d+% chanceCat\d+\+\d+\.\dAnn\d+\+\d+\.\d$/)
  expect(oldest[0]).toMatch(/^Won, 50% chanceAnn\d+\+\d+\.\dBob\d+\+\d+\.\d$/)
  expect(oldest[1]).toMatch(/^Lost/)
})

it('Matches: the winners are on the left with a chance that is never 0% or 100%, and a day has its recap', () => {
  const { analyzedMatches } = createEngine(times(2, ['Ann', 'Bob'], ['Cat', 'Dan']))
  const matches = analyzedMatches.map((match, i) => ({ ...match, played: '2026-12-23', expectedWinProbability: i ? 0.999 : 0.001 }))
  show(<MemoryRouter><MatchesPage matches={matches} /></MemoryRouter>)
  const rows = [...page.querySelectorAll('ol > li')].map(teams)
  expect(rows.map(([left]) => left!.split('Ann')[0])).toEqual(['Won, 99% chance', 'Won, 1% chance'])
  expect(page.querySelector('a')!.getAttribute('href')).toBe('/day/2026-12-23')
})

/** Matches with the chance the winners were given. */
const analyzed = (win: string, lose: string, chance: number, n: number): MatchAnalysis[] =>
  times(n, [win, 'x'], [lose, 'y']).map(match => ({
    eloChanges: new Map(), expectedWinProbability: chance, winTeam: match.winner, loseTeam: match.loser, beforeElos: {},
  }))

it('Stats: a player with no wins does not break sorting by difference', () => {
  const matches = [
    ...analyzed('Ann', 'Bea', 0.9, 10),
    ...analyzed('Bob', 'Cat', 0.6, 10),
    ...analyzed('Cat', 'Bob', 0.3, 10),
    ...analyzed('Dan', 'Ann', 0.8, 10),
  ]
  show(<PlayerCalibrationCard matches={matches} />)
  for (const direction of [-1, 1]) {
    click('th button', 'Difference')
    const shown = column(4)
    // Bea, and y, who is on every losing side.
    expect(shown.slice(-2)).toEqual(['—', '—'])
    const numbers = shown.slice(0, -2).map(text => parseFloat(text!))
    expect(numbers).toEqual([...numbers].sort((a, b) => direction * (a - b)))
  }
})

it('Stats: a range where the favourite never won has no difference, not Infinity', () => {
  show(<CalibrationCard matches={analyzed('Ann', 'Bob', 0.25, 2)} numBuckets={5} />)
  expect(column(4)).toEqual(['—'])
})
