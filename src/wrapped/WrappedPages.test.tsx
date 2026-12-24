// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createEngine } from '../engine/main'
import { LatestWrapped, PlayerWrappedLink } from './WrappedLink'
import { WrappedEveryonePage, WrappedPage, WrappedPlayerPage } from './WrappedPages'

const games: [string, string[], string[]][] = [
  ...Array.from({ length: 30 }, (): [string, string[], string[]] => ['2025-06-01', ['Old', 'Ann'], ['Cat', 'Dan']]),
  ...Array.from({ length: 6 }, (): [string, string[], string[]] => ['2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan']]),
  ...Array.from({ length: 5 }, (): [string, string[], string[]] => ['2026-01-02', ['Cat', 'Dan'], ['AnnLeft', 'Bob']]),
  ['2026-01-03', ['Old', 'Eve'], ['Cat', 'Dan']],
]
const { engine, analyzedMatches } = createEngine(games.map(([, w, l]) => ({ winner: new Set(w), loser: new Set(l) })))
const matches = analyzedMatches.map((match, i) => ({ ...match, played: games[i][0] }))

let root: Root
let page: HTMLElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  page = document.body.appendChild(document.createElement('div'))
  root = createRoot(page)
})
afterEach(() => {
  act(() => root.unmount())
  page.remove()
  vi.unstubAllGlobals()
})

const open = (path: string) => act(() => root.render(
  <MemoryRouter initialEntries={[path]}>
    <LatestWrapped matches={matches} />
    <PlayerWrappedLink matches={matches} name="AnnLeft" />
    <PlayerWrappedLink matches={matches} name="Eve" />
    <main>
      <Routes>
        <Route path="wrapped/:year" element={<WrappedPage matches={matches} />} />
        <Route path="wrapped/:year/everyone" element={<WrappedEveryonePage matches={matches} />} />
        <Route path="wrapped/:year/player/:name" element={<WrappedPlayerPage engine={engine} matches={matches} />} />
      </Routes>
    </main>
  </MemoryRouter>,
))
const text = () => page.querySelector('main')!.textContent!
const press = (key: string) => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key })) })
const through = () => {
  const seen = [text()]
  for (;;) {
    press('ArrowRight')
    if (text() === seen.at(-1)) return seen
    seen.push(text())
  }
}

it('lists who has one, and is linked from the first page and from theirs', () => {
  open('/wrapped/2026')
  const links = [...page.querySelectorAll('a')].map((a) => a.getAttribute('href'))
  expect(links).toEqual([
    '/wrapped/2026', '/wrapped/2026/player/Ann',
    '/wrapped/2026/everyone', ...['Cat', 'Dan', 'Ann', 'Bob', 'Old'].map((n) => `/wrapped/2026/player/${n}`),
  ])
})

it('goes through a year, and left-handed leads to the same one', () => {
  open('/wrapped/2026/player/AnnLeft')
  const seen = through()
  expect(seen[0]).toContain('11 matches over 2 days.Left-handed for 5 of the matches')
  expect(seen.some((t) => t.includes('Best partnerBob'))).toBe(true)
  expect(seen.some((t) => t.includes('Left-handedWon 0 of 5'))).toBe(true)
  expect(seen.at(-1)).toContain('Share')
  press('ArrowLeft')
  expect(text()).toBe(seen.at(-2))
  press('Escape')
  expect(text()).toContain('2026 wrapped')
})

it('is shorter for someone there on their all-time matches', () => {
  open('/wrapped/2026/player/Old')
  const seen = through()
  expect(seen.some((t) => t.includes('Won with Eveagainst Cat + Dan'))).toBe(true)
  expect(seen.some((t) => t.includes('All-time31 matches'))).toBe(true)
  expect(seen.some((t) => t.includes('expected.Toughest'))).toBe(false)
})

it('has the group, and says when there is nothing', () => {
  open('/wrapped/2026/everyone')
  expect(through()[0]).toContain('12 matches6 players over 3 days')
  act(() => root.unmount())
  root = createRoot(page)
  open('/wrapped/2026/player/Eve')
  expect(text()).toContain('no wrapped here')
})
