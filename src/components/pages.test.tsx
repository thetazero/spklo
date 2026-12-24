// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { emptyTable } from '../engine/history'
import { rate, type Match, type Row } from '../engine/main'
import { makeVariants, VariantsContext } from '../data/variants'
import { DayPage } from '../day/DayPage'
import { CalibrationCard } from './CalibrationCard'
import { PlayerCalibrationCard } from './PlayerCalibrationCard'
import { BalancedTeamPage } from '../pages/BalancedTeam'
import { DetailsPage } from '../pages/Details'
import { MatchesPage } from '../pages/Matches'
import { PlayersPage } from '../pages/Players'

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
  const { history } = rate(matches)
  show(<MemoryRouter><DetailsPage history={history} /></MemoryRouter>)
  return history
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

it('Details: the graph is the rating after each match they played, and ends at the rating on the players page', () => {
  const matches = [...times(3, ['Ann', 'Bob'], ['Cat', 'Dan']), ...times(2, ['Cat', 'Eve'], ['Bob', 'Dan'])]
  const history = details(matches)
  click('button', 'Ann')
  const slider = page.querySelector('[role=slider]')!
  const press = (key: string) => act(() => { slider.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) })
  const read = () => slider.getAttribute('aria-valuetext')
  const at = (row: number) => Math.round(history.rows[row].after.elo.Ann)
  // Two matches without Ann since: they moved the rating too, which is now what the players page says.
  expect(read()).toBe(`Now, ELO ${at(4)}`)
  expect(at(4)).toBe(Math.round(history.getElo('Ann')))
  expect(at(4)).not.toBe(at(2))
  press('ArrowLeft')
  expect(read()).toBe(`Match 3, ELO ${at(2)}`)
  press('Home')
  expect(read()).toBe(`Match 1, ELO ${at(0)}`)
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
  const { history } = rate(times(2, ['Ann', 'Bob'], ['Cat', 'Dan']))
  const matches = history.rows.map((match, i) => ({ ...match, played: '2026-12-23', expectedWinProbability: i ? 0.999 : 0.001 }))
  show(<MemoryRouter><MatchesPage matches={matches} /></MemoryRouter>)
  const rows = [...page.querySelectorAll('ol > li')].map(teams)
  expect(rows.map(([left]) => left!.split('Ann')[0])).toEqual(['Won, 99% chance', 'Won, 1% chance'])
  expect(page.querySelector('a')!.getAttribute('href')).toBe('/day/2026-12-23')
})

/** Matches with the chance the winners were given. */
const analyzed = (win: string, lose: string, chance: number, n: number): Row[] =>
  times(n, [win, 'x'], [lose, 'y']).map(match => ({
    played: null, expectedWinProbability: chance, winTeam: match.winner, loseTeam: match.loser, before: emptyTable, after: emptyTable,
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

const variants = makeVariants([
  { name: 'AnnLeft', of: 'Ann', as: 'left-handed' },
  { name: 'CrippleBob', of: 'Bob', as: 'injured' },
])
/** Ann plays both ways, and so does Bob. */
const both = [
  ...times(3, ['Ann', 'Bob'], ['Cat', 'Dan']),
  ...times(2, ['AnnLeft', 'Cat'], ['Bob', 'Dan']),
  ...times(1, ['CrippleBob', 'Eve'], ['Ann', 'Dan']),
]
const withVariants = (page: 'players' | 'matches' | 'details' | 'balanced' | 'day', path = '/') => {
  const { history, chance } = rate(both.map(match => ({ ...match, played: '2026-12-23' })))
  show(
    <VariantsContext value={variants}>
      <MemoryRouter initialEntries={[path]}>
        {page === 'players' && <PlayersPage history={history} />}
        {page === 'matches' && <MatchesPage matches={history.rows} />}
        {page === 'details' && <DetailsPage history={history} />}
        {page === 'balanced' && <BalancedTeamPage history={history} chance={chance} />}
        {page === 'day' && <DayPage matches={history.rows} />}
      </MemoryRouter>
    </VariantsContext>,
  )
}

it('Variants: a name leads to the person, and says how they play', () => {
  expect(['AnnLeft', 'Ann', 'Cat'].map(variants.person)).toEqual(['Ann', 'Ann', 'Cat'])
  expect(['AnnLeft', 'Ann'].map(variants.label)).toEqual(['Ann (left-handed)', 'Ann'])
  expect(variants.selves('AnnLeft')).toEqual(['Ann', 'AnnLeft'])
  // Only the list says so: nothing is made of how a name is spelled.
  expect([makeVariants([]).label('AnnLeft'), makeVariants([]).person('AnnLeft')]).toEqual(['AnnLeft', 'AnnLeft'])
})

it('Variants: every page shows the person and how they play, never the stored name', () => {
  for (const name of ['players', 'matches', 'balanced', 'day', 'details'] as const) {
    withVariants(name)
    expect(page.textContent).toContain('left-handed')
    expect(page.textContent).toContain('injured')
    expect(page.textContent).not.toMatch(/AnnLeft|CrippleBob/)
  }
})

it('Players: a variant has its own row, and its link is what it was', () => {
  withVariants('players')
  const links = [...page.querySelectorAll('tbody a')].map(a => [a.textContent, a.getAttribute('href')])
  expect(links).toHaveLength(7)
  expect(links).toContainEqual(['Ann (left-handed)', '/details?p=AnnLeft'])
  expect(links).toContainEqual(['Ann', '/details?p=Ann'])
})

it('Details: someone who plays both ways can be switched, on one graph', () => {
  withVariants('details', '/details?p=AnnLeft')
  const now = () => page.querySelector('nav [aria-current]')!.textContent
  expect([page.querySelector('h1')!.textContent, now()]).toEqual(['Ann (left-handed)', 'Left-handed'])
  expect(page.querySelectorAll('main ol > li')).toHaveLength(2)
  const slider = () => page.querySelector('[role=slider]')!
  expect(slider().getAttribute('aria-valuetext')).toMatch(/^Now, left-handed, ELO/)
  // Three as usual, two left-handed, then one as usual, and what the left-handed rating is after that one.
  expect(slider().getAttribute('aria-valuemax')).toBe('7')
  expect(slider().textContent).toMatch(/Left-handed \d+/)
  click('nav a', 'Usual')
  expect([page.querySelector('h1')!.textContent, now()]).toEqual(['Ann', 'Usual'])
  expect(page.querySelectorAll('main ol > li')).toHaveLength(4)
  expect(slider().getAttribute('aria-valuetext')).toMatch(/^Match 6, usual, ELO/)

  // They cannot be their own teammate: picking the other way they play swaps it in.
  click('button', 'Add a teammate')
  expect(page.querySelector('nav')).not.toBeNull()
  click('button', 'Ann (left-handed)')
  expect(page.querySelector('h1')!.textContent).toBe('Ann (left-handed)')
  click('button', 'Add a teammate')
  click('button', 'Cat')
  expect(page.querySelector('h1')!.textContent).toBe('Ann (left-handed) + Cat')
  expect(page.querySelector('nav')).toBeNull()
})

it('Details: someone who plays one way has no switch', () => {
  withVariants('details', '/details?p=Cat')
  expect(page.querySelector('nav')).toBeNull()
  expect(page.querySelector('[role=slider]')!.getAttribute('aria-valuetext')).toMatch(/^Now, ELO/)
})

it('Balanced: someone picked both ways plays only one of them', () => {
  withVariants('balanced')
  const status = () => page.querySelector('[role=status]')!.textContent
  for (const name of ['AnnLeft', 'Ann', 'Cat', 'Dan']) act(() => page.querySelector<HTMLElement>(`[data-player=${name}]`)!.click())
  expect(status()).toBe('3 people picked1 more needed')
  expect(page.textContent).not.toContain('Most balanced')
  act(() => page.querySelector<HTMLElement>('[data-player=Bob]')!.click())
  expect(status()).toBe('4 people picked')
  // Three ways to split four people, for each way Ann plays.
  const matchups = [...page.querySelectorAll('ol > li')].map(li => li.textContent!)
  expect(matchups).toHaveLength(6)
  expect(matchups.filter(text => text.includes('left-handed'))).toHaveLength(3)
  for (const text of matchups) expect(text.match(/Ann/g)).toHaveLength(1)
})
