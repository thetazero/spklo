// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { makeVariants, VariantsContext } from '../data/variants'
import { WrappedPage, WrappedPlayerPage } from './pages'
import { savedHistory } from './saved'

const { history, variants } = savedHistory()
const who = makeVariants(variants)

let root: Root
let page: HTMLElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // Those of the page only, and not React's own.
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] })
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
      <Route path="wrapped/:year" element={<WrappedPage history={history} />} />
      <Route path="wrapped/:year/player/:name" element={<WrappedPlayerPage history={history} />} />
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

it('leads from a name that was spelled wrong to the right one', () => {
  open('/wrapped/2026/player/Mathew%20Short')
  expect(heading()).toContain('Matthew Short, your 2026')
  expect(page.querySelector('[role=dialog]')!.getAttribute('aria-label')).toBe('Matthew Short, 2026')
})

it('goes on and back by key, tap and button, and never past either end', () => {
  open('/wrapped/2026/player/LoshaLeft')
  expect(segments()).toBe('Card 1 of 8')
  expect(heading()).toBe('Losha, your 2026 125 games Over 14 days The most of anyone in 2026')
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
  const hidden = () => [...page.querySelectorAll('.line-hidden, .card-wait')].map((part) => part.textContent)
  const lines = () => [...page.querySelectorAll('svg[role=img] path')].map((line) => Number(line.getAttribute('stroke-dashoffset')))
  // Its name says from the start that a second line is coming.
  expect(page.querySelector('svg[role=img]')!.textContent).toContain('left-handed')
  expect(number()).toBe('646')
  expect(hidden()).toEqual(['792 Nov 29', '747', '', '609', 'Left-handed, you’re 8th overall.'])
  const seen: number[] = []
  while (vi.getTimerCount()) {
    act(() => { vi.advanceTimersToNextFrame() })
    seen.push(Number(number()))
    if (!hidden().includes('792 Nov 29')) expect(Math.max(...seen)).toBeGreaterThanOrEqual(785)
    if (lines()[0] > 0) expect(hidden()).toContain('747')
    expect(lines()[1]).toBe(lines()[0])
    if (lines()[1] > 0) expect(hidden()).toContain('Left-handed, you’re 8th overall.')
  }
  expect(new Set(seen).size).toBeGreaterThan(15)
  expect(number()).toBe('747')
  expect(lines()).toEqual([0, 0])
  expect(hidden()).toEqual([])
})

it('counts a gain from nothing, and has the finished sentence for a screen reader all along', () => {
  open('/wrapped/2026/player/August')
  goTo('Your rating')
  expect(number()).toBe('+0')
  expect(heading()).toBe('Your rating over 2026 +84')
  while (vi.getTimerCount()) {
    act(() => { vi.advanceTimersToNextFrame() })
    expect(number()).toMatch(/^\+\d+$/)
  }
  expect(number()).toBe('+84')
})

it('counts a streak up and then says how rare it is', () => {
  open('/wrapped/2026/player/Losha')
  goTo('in a row')
  const rows = () => [...page.querySelectorAll('.list li')].map((row) => row.className)
  expect(number()).toBe('1 game')
  const more = () => page.querySelector('.list > p:not(.list-wait)')?.textContent
  const last = () => page.querySelector('.card-last')?.textContent
  expect(rows()).toEqual(['', ...Array(4).fill('list-next')])
  expect([more(), last()]).toEqual([undefined, undefined])
  // Its room is there.
  expect(page.querySelector('.card-wait')!.textContent).toBe('That is the longest streak ever.')
  for (let i = 0; i < 12; i++) act(() => { vi.runOnlyPendingTimers() })
  expect(last()).toBeUndefined()
  act(() => { vi.runOnlyPendingTimers() })
  expect(number()).toBe('14 games')
  expect(rows()).toEqual(Array(5).fill(''))
  expect(page.querySelector('.list li')!.textContent).toBe('with Neel beat Katie + Gaurav')
  expect([more(), last()]).toEqual(['and 9 more', 'That is the longest streak ever.'])
  expect(vi.getTimerCount()).toBe(0)
})

it('lists up to six wins, and of more the first five', () => {
  reduced()
  const list = (name: string) => {
    open(`/wrapped/2026/player/${name}`)
    goTo('in a row')
    return [page.querySelectorAll('.list li').length, page.querySelector('.list > p')?.textContent]
  }
  expect(list('Madeleine')).toEqual([5, undefined])
  expect(list('Thomas%20Damiani')).toEqual([6, undefined])
  expect(list('Yonah')).toEqual([5, 'and 2 more'])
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
  expect(page.querySelectorAll('.line-hidden, .card-wait')).toHaveLength(0)
  expect(vi.getTimerCount()).toBe(0)
})

it('has the punchline come in after everything else, and at once with reduced motion', () => {
  const last = () => [...page.querySelectorAll<HTMLElement>('.card-last')].map((p) => [p.textContent, p.style.animationDelay])
  open('/wrapped/2026/player/Losha')
  expect(last()).toEqual([['The most of anyone in 2026', '1360ms']])
  goTo('18% chance')
  expect(last()).toEqual([['You won. That is the biggest upset of anyone in 2026.', '1360ms']])
  open('/wrapped/2026/player/Sophia')
  goTo('January 25')
  expect(last()).toEqual([['That is the most games in one day of anyone in 2026.', '2400ms']])
  const [moving, still] = readFileSync('src/wrapped/wrapped.css', 'utf8').split('@media (prefers-reduced-motion: reduce)')
  // Out of sight until its turn, but with its room.
  expect(moving).toMatch(/\.card-last \{ animation: card-in 380ms .* backwards; \}/)
  expect(still.slice(0, still.indexOf('animation: none'))).toContain('.card-last,')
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
