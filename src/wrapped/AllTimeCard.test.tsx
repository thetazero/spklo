// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AllTimeCard } from './AllTimeCard'

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => vi.unstubAllGlobals())

const render = (...ratings: [string, number][]) => {
  const page = document.createElement('div')
  page.innerHTML = renderToStaticMarkup(
    <AllTimeCard year="2026" ever={{ since: '2021', matches: 7, wins: 4, ratings: ratings.map(([day, elo]) => ({ day, elo })) }} />)
  return page
}
const lines = (page: HTMLElement) =>
  [...page.querySelectorAll('path')].map((path) => [path.getAttribute('stroke'), path.getAttribute('d')!.match(/[ML]/g)!.length])

it('has the year in blue, from its first game on', () => {
  const page = render(['2021-02-01', 500], ['2021-02-02', 540], ['2025-12-14', 520], ['2026-01-01', 510], ['2026-01-02', 505])
  // The two meet at the first game of 2026.
  expect(lines(page)).toEqual([['var(--color-fg)', 4], ['var(--color-accent)', 2]])
  expect([...page.querySelectorAll('p')].slice(0, 2).map((p) => p.textContent)).toEqual(['Since 2021', '7 games'])
  expect(page.textContent).toContain('4 wins')
  expect(page.textContent).not.toMatch(/los/i)
  expect([...page.querySelectorAll('text')].map((t) => t.textContent)).toEqual(['500', '540 Feb 2021', '2021', '2026', '505'])
})

it('is all in the main colour without a usual game this year', () => {
  expect(lines(render(['2021-02-01', 500], ['2021-02-02', 540]))).toEqual([['var(--color-fg)', 2]])
})
