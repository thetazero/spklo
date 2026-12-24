// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RatingCard } from './RatingCard'
import { reached, valueAt } from './trace'

const card = (...elos: number[]) =>
  <RatingCard year="2026" place="5th" ratings={elos.map((elo, i) => ({ day: `2026-01-0${i + 1}`, elo }))} />

it('has a kind word for a rating that fell by 10 or more, as shown', () => {
  const html = (from: number, to: number) => renderToStaticMarkup(card(from, to))
  // 510 to 500: fell by 10 as shown, though not quite.
  expect(html(509.6, 500.4)).toContain('You&#x27;ll get them in 2027.')
  expect(html(509.4, 500)).not.toContain('get them')
  expect(html(500, 520)).not.toContain('get them')
})

it('leads with the gain without a place, from 5 up', () => {
  const said = (place: string | null, ...elos: number[]) => {
    const html = renderToStaticMarkup(<RatingCard year="2026" place={place} ratings={elos.map((elo) => ({ day: '2026-01-01', elo }))} />)
    return [...html.matchAll(/(?:tabular-nums|sr-only)">([^<]*)</g)].map((found) => found[1])
  }
  expect(said(null, 274.4, 278.6)).toEqual(['+0', '+5'])
  expect(said(null, 274, 278)).toEqual(['274', '278'])
  expect(said(null, 274, 288, 279)).toEqual(['+0', '+5'])
  expect(said('10th', 274, 288)).toEqual(['274', '288'])
  expect(said(null, 288, 274)).toEqual(['288', '274'])
})

it('goes by the length of the line, not by how far across it is', () => {
  // Up a steep 5, then a flat 5: halfway along the line is not halfway across.
  const at = reached([[0, 0], [3, 4], [8, 4]])
  expect(at).toEqual([0, 0.5, 1])
  expect([0, 0.25, 0.5, 0.75, 1].map((drawn) => valueAt([100, 140, 120], at, drawn))).toEqual([100, 120, 140, 130, 120])
})

let root: Root
let page: HTMLElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  page = document.body.appendChild(document.createElement('div'))
  root = createRoot(page)
})
afterEach(() => {
  page.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const number = () => Number(page.querySelector('[aria-hidden]')!.textContent)
const hidden = () => [...page.querySelectorAll('.rating-hidden')].map((part) => part.textContent)

it('has the number follow the line, and each label come in once the line has passed', () => {
  act(() => root.render(card(520, 540, 580, 560, 510)))
  expect(number()).toBe(520)
  expect(hidden()).toEqual(['580 Jan 3', '510', "You'll get them in 2027."])
  const line = page.querySelector('path')!
  const seen: number[] = []
  for (let i = 0; i < 200 && vi.getTimerCount(); i++) {
    act(() => { vi.advanceTimersToNextFrame() })
    seen.push(number())
    // The highest is there from when the number has been at it.
    const passed = seen.some((n) => n >= 579)
    if (hidden().includes('580 Jan 3')) expect(Math.max(...seen)).toBeLessThanOrEqual(580)
    else expect(passed).toBe(true)
    if (Number(line.getAttribute('stroke-dashoffset')) > 0) expect(hidden()).toContain('510')
  }
  expect(Math.max(...seen)).toBeGreaterThanOrEqual(579)
  expect(number()).toBe(510)
  expect(hidden()).toEqual([])
  expect(line.getAttribute('stroke-dashoffset')).toBe('0')
  expect(vi.getTimerCount()).toBe(0)
  act(() => root.unmount())
})

it('counts the gain from 0 along with the line, and not below it', () => {
  act(() => root.render(<RatingCard year="2026" place={null} ratings={[274, 270, 288].map((elo) => ({ day: '2026-01-01', elo }))} />))
  const seen: string[] = []
  const said = () => page.querySelector('[aria-hidden]')!.textContent!
  seen.push(said())
  for (let i = 0; i < 200 && vi.getTimerCount(); i++) {
    act(() => { vi.advanceTimersToNextFrame() })
    seen.push(said())
  }
  expect(seen[0]).toBe('+0')
  expect(seen.at(-1)).toBe('+14')
  expect(seen.every((one) => /^\+\d+$/.test(one))).toBe(true)
  expect(new Set(seen).size).toBeGreaterThan(8)
  act(() => root.unmount())
})

it('stops when it is left halfway', () => {
  act(() => root.render(card(520, 540)))
  act(() => { vi.advanceTimersByTime(800) })
  expect(vi.getTimerCount()).toBe(1)
  act(() => root.unmount())
  expect(vi.getTimerCount()).toBe(0)
})

it('is finished from the start with reduced motion', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  act(() => root.render(card(520, 580, 510)))
  expect(number()).toBe(510)
  expect(page.querySelector('.sr-only')!.textContent).toBe('510')
  expect(hidden()).toEqual([])
  expect(vi.getTimerCount()).toBe(0)
  act(() => root.unmount())
})

const lefty = {
  name: 'AnnLeft', how: 'left' as const, place: '8th', ratings: [400, 410].map((elo) => ({ day: '2026-01-02', elo })), at: [2, 3], usualAt: [0, 1],
}
const folded = <RatingCard year="2026" place="5th" ratings={[520, 540].map((elo) => ({ day: '2026-01-01', elo }))} variant={lefty} />

it('draws the left-handed line once the usual one is there, and the number stays with the usual one', () => {
  act(() => root.render(folded))
  const lines = () => [...page.querySelectorAll('path')].map((line) => Number(line.getAttribute('stroke-dashoffset')))
  let both = 0
  for (let i = 0; i < 400 && vi.getTimerCount(); i++) {
    act(() => { vi.advanceTimersToNextFrame() })
    if (lines().length < 2) continue
    both += 1
    expect(lines()[0]).toBe(0)
    expect(number()).toBe(540)
    if (lines()[1] > 0) expect(hidden()).toEqual(['410 left-handed', "Left-handed, you're 8th overall."])
  }
  expect(both).toBeGreaterThan(20)
  expect(lines()).toEqual([0, 0])
  expect(hidden()).toEqual([])
  // The usual line holds to the last match, which was left-handed.
  const [usual, left] = [...page.querySelectorAll('path')].map((line) => line.getAttribute('d')!)
  expect(usual).toMatch(/L306\.00 32\.00$/)
  expect(usual.split('L')).toHaveLength(3)
  expect(left).toMatch(/^M206\.00 138\.00L306\.00/)
  act(() => root.unmount())
})

it('has both lines from the start with reduced motion', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  act(() => root.render(folded))
  expect(page.querySelectorAll('path')).toHaveLength(2)
  expect(hidden()).toEqual([])
  expect(vi.getTimerCount()).toBe(0)
  act(() => root.unmount())
})
