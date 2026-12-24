// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PlayedMatch } from '../data/load'
import { MatchesPage } from '../pages/Matches'
import { DayPage } from './DayPage'
import { LatestDay } from './RecapLink'

const DAY = '2026-12-23'
const match = (played: string | null, win: string[], lose: string[], chance = 0.6): PlayedMatch => ({
  played,
  winTeam: new Set(win),
  loseTeam: new Set(lose),
  expectedWinProbability: chance,
  beforeElos: {},
  eloChanges: new Map([...win.map((n) => [n, 10] as const), ...lose.map((n) => [n, -10] as const)]),
})
const matches = [
  match(null, ['Ann', 'Bob'], ['Cat', 'Dan']),
  match('2026-12-20', ['Ann', 'Bob'], ['Cat', 'Dan']),
  match(DAY, ['Cat', 'Dan'], ['Ann', 'Bob'], 0.3),
  match(DAY, ['Cat', 'Ann'], ['Dan', 'Bob']),
  match(DAY, ['Cat', 'Dan'], ['Ann', 'Bob']),
]
const FINAL = ['Cat3-0+30', 'Dan2-1+10', 'Ann1-2-10', 'Bob0-3-30']

let root: Root
let page: HTMLElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  page = document.body.appendChild(document.createElement('div'))
  root = createRoot(page)
})
afterEach(() => {
  act(() => root.unmount())
  page.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const open = (path: string) => act(() => root.render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="day/:day?" element={<DayPage matches={matches} />} /></Routes>
  </MemoryRouter>,
))
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const button = (text: string) => [...page.querySelectorAll('button')].find((b) => b.textContent === text)
const table = () => [...page.querySelectorAll('li')]
  .sort((a, b) => Number(a.style.getPropertyValue('--rank')) - Number(b.style.getPropertyValue('--rank')))
  .map((row) => row.textContent)
const highlights = () => page.querySelector('dl')!.style.visibility === 'visible' ? page.querySelector('dl')!.textContent : null

it('plays the day through to its table and highlights', () => {
  open(`/day/${DAY}`)
  expect(table()).toEqual(['Ann0-00', 'Bob0-00', 'Cat0-00', 'Dan0-00'])
  wait(900)
  expect(page.textContent).toContain('Match 1 of 3')
  wait(600)
  expect(table()).toEqual(['Cat1-0+10', 'Dan1-0+10', 'Ann0-1-10', 'Bob0-1-10'])
  expect(highlights()).toBeNull()
  for (let i = 0; i < 4; i++) wait(2000)
  expect(table()).toEqual(FINAL)
  expect(highlights()).toBe(
    'UpsetCat + Dan beat Ann + Bob with a 30% chance' + 'Biggest climbCat, up 30' + 'Best pairCat + Dan, 2-0' + 'StreakCat won 3 in a row',
  )
  act(() => button('Replay')!.click())
  wait(600)
  expect(table()).toEqual(['Ann0-00', 'Bob0-00', 'Cat0-00', 'Dan0-00'])
})

it('skips to the end', () => {
  open('/day')
  act(() => button('Skip to the end')!.click())
  wait(600)
  expect(table()).toEqual(FINAL)
  expect(highlights()).not.toBeNull()
})

it('shows the end at once to someone who wants no motion', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  open(`/day/${DAY}`)
  expect(table()).toEqual(FINAL)
  expect(highlights()).not.toBeNull()
  expect(button('Replay') ?? button('Skip to the end')).toBeUndefined()
})

it('says when a day has no matches', () => {
  open('/day/2026-12-21')
  expect(page.textContent).toContain('No matches recorded for that day.')
  expect([...page.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/day/2026-12-20', '/day/2026-12-23'])
})

it('is reached from the first page and from every day in Matches', () => {
  const links = () => [...page.querySelectorAll('a')].map((a) => a.getAttribute('href'))
  act(() => root.render(<MemoryRouter><LatestDay matches={matches} /></MemoryRouter>))
  expect(links()).toEqual([`/day/${DAY}`])
  expect(page.textContent).toContain('3 matches')
  act(() => root.render(<MemoryRouter><MatchesPage matches={matches} /></MemoryRouter>))
  expect(links()).toEqual([`/day/${DAY}`, '/day/2026-12-20'])
})
