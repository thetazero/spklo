// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { toMatch } from '../data/load'
import { makeVariants, VariantsContext } from '../data/variants'
import { createEngine } from '../engine/main'
import { WrappedPage, WrappedPlayerPage } from './pages'
import { savedGames } from './saved'

const { games, variants } = savedGames()
const played = { games, analyses: createEngine(games.map(toMatch)).analyzedMatches }
const who = makeVariants(variants)

let root: Root
let page: HTMLElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // Those of the page only, and not React's own.
  vi.useFakeTimers({ now: new Date('2027-01-01T20:00:00Z'), toFake: ['Date', 'setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  page = document.body.appendChild(document.createElement('div'))
  root = createRoot(page)
})
afterEach(() => {
  act(() => root.unmount())
  page.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const open = (path: string) => act(() => root.render(
  <VariantsContext value={who}><MemoryRouter key={path} initialEntries={[path]}>
    <Routes>
      <Route path="/" element={<p>Home</p>} />
      <Route path="wrapped/:year" element={<WrappedPage {...played} />} />
      <Route path="wrapped/:year/player/:name" element={<WrappedPlayerPage {...played} />} />
    </Routes>
  </MemoryRouter></VariantsContext>,
))
const press = (key: string) => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key })) })
const heading = () => page.querySelector('h1')?.textContent
const segments = () => page.querySelector('[role=dialog] [role=img]')!.getAttribute('aria-label')
const button = (name: string) => [...page.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)!
const goTo = (text: string) => { for (let i = 0; i < 9 && !heading()?.includes(text); i++) press('ArrowRight') }
/** The big number as it is now, which screen readers do not get. */
const number = () => page.querySelector('.card-big')!.textContent
const reduced = () => vi.stubGlobal('matchMedia', () => ({ matches: true }))

it('lists who has a story of the year', () => {
  open('/wrapped/2026')
  const links = [...page.querySelectorAll('a')].map((a) => a.getAttribute('href'))
  expect(links).toHaveLength(16)
  expect(links.slice(0, 4)).toEqual(['Losha', 'Katie', 'Yonah', 'Thomas%20Damiani'].map((name) => `/wrapped/2026/player/${name}`))
})

it('is a plain page for a name or a year without one', () => {
  for (const path of ['2026/player/Nobody', '2026/player/Polina', '2024/player/Losha', '2024', 'soon', 'soon/player/Losha']) {
    open(`/wrapped/${path}`)
    expect(page.textContent).toContain('There is no wrapped here for')
  }
})

it('goes on and back by key, tap and button, and never past either end', () => {
  open('/wrapped/2026/player/LoshaLeft')
  expect(segments()).toBe('Card 1 of 8')
  expect(heading()).toBe('Losha, your 2026 125 games The most of anyone in 2026 Over 14 days')
  press('ArrowLeft')
  expect(segments()).toBe('Card 1 of 8')
  expect(button('Previous').disabled).toBe(true)
  act(() => button('Next').click())
  expect(heading()).toBe('You teamed up most with Katie 37 games together.')

  const story = page.querySelector<HTMLElement>('[role=dialog]')!
  story.querySelector('.story-card')!.getBoundingClientRect = () => ({ left: 300, width: 300 }) as DOMRect
  const tap = (clientX: number) => act(() => { story.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX })) })
  tap(800)
  expect(segments()).toBe('Card 3 of 8')
  tap(310)
  tap(100)
  expect(segments()).toBe('Card 1 of 8')

  for (let i = 0; i < 12; i++) press('ArrowRight')
  expect(segments()).toBe('Card 8 of 8')
  expect(button('Next').disabled).toBe(true)
  button('Replay').focus()
  act(() => button('Replay').click())
  expect(segments()).toBe('Card 1 of 8')
  // The button is gone with its card, so the story has the focus.
  expect(document.activeElement).toBe(story)
})

it('closes to the first page', () => {
  open('/wrapped/2026/player/Kenji')
  press('Escape')
  expect(page.textContent).toBe('Home')
  open('/wrapped/2026/player/Katie')
  act(() => button('Close').click())
  expect(page.textContent).toBe('Home')
})

it('has the number follow the line, and says the rest once the line is there', () => {
  open('/wrapped/2026/player/Losha')
  goTo('Your rating')
  const hidden = () => [...page.querySelectorAll('.line-hidden')].map((part) => part.textContent)
  const lines = () => [...page.querySelectorAll('svg[role=img] path')].map((line) => Number(line.getAttribute('stroke-dashoffset')))
  expect(number()).toBe('727')
  expect(hidden()).toEqual(['751 Sep 7', '747', '609 left-handed', 'Left-handed, you’re 8th overall.'])
  const seen: number[] = []
  while (vi.getTimerCount()) {
    act(() => { vi.advanceTimersToNextFrame() })
    seen.push(Number(number()))
    if (!hidden().includes('751 Sep 7')) expect(Math.max(...seen)).toBeGreaterThanOrEqual(750)
    if (lines()[0] > 0) expect(hidden()).toContain('747')
    if (lines().length < 2 || lines()[1] > 0) expect(hidden()).toContain('Left-handed, you’re 8th overall.')
  }
  expect(new Set(seen).size).toBeGreaterThan(15)
  expect(number()).toBe('747')
  expect(lines()).toEqual([0, 0])
  expect(hidden()).toEqual([])
})

it('counts a gain from nothing, and has the finished sentence for a screen reader all along', () => {
  open('/wrapped/2026/player/Katie')
  goTo('Your rating')
  expect(number()).toBe('+0')
  expect(heading()).toBe('Your rating over 2026 +14')
  while (vi.getTimerCount()) {
    act(() => { vi.advanceTimersToNextFrame() })
    expect(number()).toMatch(/^\+\d+$/)
  }
  expect(number()).toBe('+14')
})

it('counts a streak up and ends on its last five wins', () => {
  open('/wrapped/2026/player/Losha')
  goTo('in a row')
  const rows = () => [...page.querySelectorAll('.list li')].map((row) => row.className)
  expect(number()).toBe('1 game')
  expect(rows()).toEqual(['', ...Array(13).fill('list-next')])
  for (let i = 0; i < 13; i++) act(() => { vi.runOnlyPendingTimers() })
  expect(number()).toBe('14 games')
  expect(rows()).toEqual([...Array(9).fill('list-gone'), ...Array(5).fill('')])
  expect(vi.getTimerCount()).toBe(0)
})

it('stops what moves when the card is left halfway', () => {
  open('/wrapped/2026/player/Losha')
  for (const card of ['in a row', 'Your rating']) {
    goTo(card)
    expect(vi.getTimerCount()).toBe(1)
    press('ArrowRight')
    if (card === 'in a row') expect(vi.getTimerCount()).toBe(0)
  }
})

it('is finished from the start with reduced motion', () => {
  reduced()
  open('/wrapped/2026/player/Losha')
  goTo('in a row')
  expect(number()).toBe('14 games')
  goTo('Your rating')
  expect(number()).toBe('747')
  expect(page.querySelectorAll('.line-hidden')).toHaveLength(0)
  expect(vi.getTimerCount()).toBe(0)
})

it('has the win come in a beat after the rest, and at once with reduced motion', () => {
  open('/wrapped/2026/player/August')
  goTo('22% chance')
  expect(page.querySelector('.card-late')!.textContent).toBe('You won.')
  const [moving, still] = readFileSync('src/wrapped/wrapped.css', 'utf8').split('@media (prefers-reduced-motion: reduce)')
  expect(moving).toMatch(/\.card-late \{ animation: card-in 380ms 1360ms .* backwards; \}/)
  expect(still.slice(0, still.indexOf('animation: none'))).toContain('.card-late,')
})

it('has a story for everyone of every year, with each card’s sentence as its one heading', () => {
  reduced()
  for (const [year, people] of [[2021, 6], [2025, 8], [2026, 16]]) {
    open(`/wrapped/${year}`)
    const links = [...page.querySelectorAll('a')].map((a) => a.getAttribute('href')!)
    expect(links).toHaveLength(people)
    for (const link of links) {
      open(link)
      const of = Number(segments()!.split(' ').at(-1))
      for (let i = 1; i < of; i++) {
        expect(page.querySelectorAll('h1')).toHaveLength(1)
        expect(page.innerHTML).not.toMatch(/NaN|undefined|Infinity/)
        press('ArrowRight')
      }
      expect(page.querySelector('.poster')!.outerHTML).not.toMatch(/NaN|undefined|Infinity/)
    }
  }
}, 30_000)
