// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { historyOf, rowsOf, type Played } from '../engine/testRows'
import type { BalancedMatchup, Side } from '../data/balanced'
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
const times = (n: number, win: string[], lose: string[], chance?: number): Played[] =>
  Array.from({ length: n }, () => ({ played: null, win, lose, chance }))

const details = (matches: Played[], others = 0) => {
  const history = historyOf(rowsOf(matches, others))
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
  const history = details(matches, 3)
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
  expect(oldest[0]).toMatch(/^Won, 60% chanceAnn\d+\+\d+\.\dBob\d+\+\d+\.\d$/)
  expect(oldest[1]).toMatch(/^Lost/)
})

it('Matches: the winners are on the left with a chance that is never 0% or 100%, and a day has its recap', () => {
  const matches = rowsOf([0.001, 0.999].flatMap(chance => times(1, ['Ann', 'Bob'], ['Cat', 'Dan'], chance)))
    .map(match => ({ ...match, played: '2026-12-23' }))
  show(<MemoryRouter><MatchesPage matches={matches} /></MemoryRouter>)
  const rows = [...page.querySelectorAll('ol > li')].map(teams)
  expect(rows.map(([left]) => left!.split('Ann')[0])).toEqual(['Won, 99% chance', 'Won, 1% chance'])
  expect(page.querySelector('a')!.getAttribute('href')).toBe('/day/2026-12-23')
})

/** Matches with the chance the winners were given. */
const analyzed = (win: string, lose: string, chance: number, n: number) => rowsOf(times(n, [win, 'x'], [lose, 'y'], chance))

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
const newer = vi.fn()
const withVariants = (page: 'players' | 'matches' | 'details' | 'balanced' | 'day', path = '/', matches = both) => {
  const history = historyOf(rowsOf(matches.map(match => ({ ...match, played: '2026-12-23' }))))
  show(
    <VariantsContext value={variants}>
      <MemoryRouter initialEntries={[path]}>
        {page === 'players' && <PlayersPage history={history} />}
        {page === 'matches' && <MatchesPage matches={history.rows} />}
        {page === 'details' && <DetailsPage history={history} />}
        {page === 'balanced' && <BalancedTeamPage history={history} onNewer={newer} />}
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

const side = (a: string, b: string, chance: number, together = 3): Side => (
  { players: [{ name: a, elo: 510.4, games: 6 }, { name: b, elo: 490, games: 1 }], elo: 1000.4, chance, together })
const answers: BalancedMatchup[] = [
  { difference: 12.34, teams: [side('AnnLeft', 'Bob', 0.52), side('Cat', 'Dan', 0.48, 1)] },
  { difference: 40, teams: [side('Ann', 'Cat', 0.4), side('Bob', 'Dan', 0.6)] },
]
/** A server that answers when told to. */
const server = () => {
  const asked: { url: string; answer: (status: number, body: unknown) => Promise<void> }[] = []
  vi.stubGlobal('fetch', (url: string) => new Promise((resolve) => {
    asked.push({ url, answer: (status, body) => act(async () => resolve(new Response(JSON.stringify(body), { status }))) })
  }))
  return asked
}
const pick = (...names: string[]) => { for (const name of names) act(() => page.querySelector<HTMLElement>(`[data-player=${name}]`)!.click()) }
const status = () => page.querySelector('[role=status]')!.textContent

it('Balanced: asks for the teams of four people, a person both ways being one, and shows them', async () => {
  const asked = server()
  withVariants('balanced')
  pick('AnnLeft', 'Ann', 'Cat', 'Dan')
  expect(status()).toBe('3 people picked1 more needed')
  expect(asked).toEqual([])
  pick('Bob')
  expect(status()).toBe('4 people picked')
  expect(page.textContent).toContain('Loading teams...')
  // In the order picked, which decides between equal ones.
  expect(asked.map(({ url }) => url)).toEqual(['/api/balanced?players=AnnLeft&players=Ann&players=Cat&players=Dan&players=Bob'])
  await asked[0].answer(200, { version: 1, matchups: answers })
  expect(page.textContent).not.toContain('Loading')
  expect(page.textContent).toContain('ELO difference 12.3')
  expect(page.textContent).toContain('3 matches together')
  expect(page.textContent).toContain('1 match together')
  expect([...page.querySelectorAll('ol > li')].map(li => li.textContent)).toEqual([
    '#1ELO diff 12.3 · Win 52%Ann (left-handed)Bob1000CatDan1000',
    '#2ELO diff 40.0 · Win 60%AnnCat1000BobDan1000',
  ])
})

it('Balanced: the teams of a former pick are marked as old, and never replace those of a later one', async () => {
  const asked = server()
  withVariants('balanced')
  pick('Ann', 'Bob', 'Cat', 'Dan')
  await asked[0].answer(200, { version: 1, matchups: answers.slice(1) })
  const old = () => page.querySelector('section[aria-busy]')!.getAttribute('aria-busy')
  expect(old()).toBe('false')
  pick('Eve')
  expect(old()).toBe('true')
  // Without Ann, there is nothing left of them: no team of someone who is not picked.
  pick('Ann')
  expect(page.textContent).not.toContain('Most balanced')
  expect(page.textContent).toContain('Loading teams...')
  pick('Ann')
  expect(old()).toBe('true')
  pick('AnnLeft')
  await asked[4].answer(200, { version: 1, matchups: answers })
  await asked[1].answer(200, { version: 1, matchups: [] })
  expect(old()).toBe('false')
  expect(page.textContent).toContain('ELO difference 12.3')
  // Someone starting over sees nothing of them.
  click('button', 'Clear')
  pick('Ann', 'Bob', 'Cat', 'Eve')
  expect(page.textContent).not.toContain('Most balanced')
  expect(page.textContent).toContain('Loading teams...')
  await asked[5].answer(200, { version: 1, matchups: [] })
  expect(page.textContent).toContain('No two teams can be made of them.')
})

it('Balanced: has the history loaded again when the server is ahead of it, and drops a name that is gone', async () => {
  const asked = server()
  newer.mockClear()
  withVariants('balanced')
  pick('Ann', 'Bob', 'Cat', 'Dan')
  await asked[0].answer(200, { version: 1, matchups: answers })
  expect(newer).not.toHaveBeenCalled()
  pick('Eve')
  await asked[1].answer(200, { version: 2, matchups: answers })
  expect(newer).toHaveBeenCalledTimes(1)
  withVariants('balanced', '/', both.slice(0, 5))
  expect(status()).toBe('4 picked')
  expect(asked.at(-1)!.url).toBe('/api/balanced?players=Ann&players=Bob&players=Cat&players=Dan')
})

it('Balanced: says when the teams could not be loaded, and tries again', async () => {
  const asked = server()
  withVariants('balanced')
  pick('Ann', 'Bob', 'Cat', 'Dan')
  await asked[0].answer(502, 'not from the server')
  expect(page.querySelector('[role=alert]')!.textContent).toContain('Could not load the teams: 502')
  click('button', 'Try again')
  newer.mockClear()
  await asked[1].answer(400, { error: '"Ann" has not played a game' })
  expect(page.querySelector('[role=alert]')!.textContent).toContain('Error: "Ann" has not played a game')
  expect(newer).toHaveBeenCalledTimes(1)
  click('button', 'Try again')
  await asked[2].answer(200, { version: 1, matchups: answers })
  expect(page.querySelector('[role=alert]')).toBeNull()
  expect(page.textContent).toContain('ELO difference 40.0')
})
