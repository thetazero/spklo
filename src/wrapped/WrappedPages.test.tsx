// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PlayedMatch } from '../data/load'
import { makeVariants, VariantsContext } from '../data/variants'
import { createEngine } from '../engine/main'
import { StartCard, UnderdogCard, UpsetCard } from './parts'
import { Poster } from './Poster'
import { WrappedPage, WrappedPlayerPage } from './WrappedPages'

const games: [string, string[], string[]][] = [
  ...Array.from({ length: 30 }, (): [string, string[], string[]] => ['2025-06-01', ['Old', 'Ann'], ['Cat', 'Dan']]),
  ...Array.from({ length: 6 }, (): [string, string[], string[]] => ['2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan']]),
  ...Array.from({ length: 5 }, (): [string, string[], string[]] => ['2026-01-02', ['Cat', 'Dan'], ['AnnLeft', 'Bob']]),
  ['2026-01-03', ['Old', 'Eve'], ['Cat', 'Dan']],
]
const { engine, analyzedMatches } = createEngine(games.map(([, w, l]) => ({ winner: new Set(w), loser: new Set(l) })))
const matches = analyzedMatches.map((match, i) => ({ ...match, played: games[i][0] }))
const who = makeVariants([
  ...['Ann', 'Bob', 'Dan'].map((of) => ({ name: `${of}Left`, of, as: 'left-handed' })),
  { name: 'CrippleAnn', of: 'Ann', as: 'injured' },
])

let root: Root
let page: HTMLElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  page = document.body.appendChild(document.createElement('div'))
  root = createRoot(page)
})
afterEach(() => {
  act(() => root.unmount())
  page.remove()
  vi.unstubAllGlobals()
})

const open = (path: string, rated = engine, played: PlayedMatch[] = matches) => act(() => root.render(
  <VariantsContext value={who}><MemoryRouter key={path} initialEntries={[path]}>
    <main>
      <Routes>
        <Route path="/" element={<p>Home</p>} />
        <Route path="wrapped/:year" element={<WrappedPage matches={played} />} />
        <Route path="wrapped/:year/player/:name" element={<WrappedPlayerPage engine={rated} matches={played} />} />
      </Routes>
    </main>
  </MemoryRouter></VariantsContext>,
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

it('lists who has one', () => {
  open('/wrapped/2026')
  const links = [...page.querySelectorAll('a')].map((a) => a.getAttribute('href'))
  expect(links).toEqual([
    ...['Cat', 'Dan', 'Ann', 'Bob', 'Old'].map((n) => `/wrapped/2026/player/${n}`),
  ])
})

it('goes through a year, and left-handed leads to the same one', () => {
  open('/wrapped/2026/player/AnnLeft')
  const seen = through()
  // 5 left-handed games are on the rating's card, so the first says nothing of them.
  expect(seen[0]).toMatch(/11 gamesThe 3rd most of anyoneOver 2 daysThe group played 12$/)
  expect(seen.at(-2)).toMatch(/Your rating over 2026.*\d+ left-handedLeft-handed, you're \dth overall\.$/)
  expect(seen[1]).toContain('You teamed up most withBob11 games')
  expect(seen.some((t) => t.includes('Your toughest opponentCatYou won 6 of 11.Going by the ratings, it should have been '))).toBe(true)
  expect(seen.at(-1)).toContain('Share')
  // Beside the card: to its left goes back, to its right goes on.
  const story = page.querySelector<HTMLElement>('[role=dialog]')!
  story.querySelector('.story-card')!.getBoundingClientRect = () => ({ left: 300, width: 300 }) as DOMRect
  const click = (clientX: number) => act(() => { story.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX })) })
  click(100)
  expect(text()).toBe(seen.at(-2))
  click(800)
  expect(text()).toBe(seen.at(-1))
  press('ArrowLeft')
  expect(text()).toBe(seen.at(-2))
  press('Escape')
  expect(text()).toBe('Home')
})

it('counts a winning streak up, and ends on its last five wins', () => {
  // Its own timers: the rating card after it goes by frames.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    open('/wrapped/2026/player/Ann')
    while (!page.querySelector('.streak')) press('ArrowRight')
    const number = () => page.querySelector('[role=dialog] .wrapped-big [aria-hidden]')!.textContent
    const rows = () => [...page.querySelectorAll('.streak li')].map((row) => row.className)
    expect(number()).toBe('1 win')
    expect(page.querySelector('.sr-only')!.textContent).toBe('6 wins')
    expect(rows()).toEqual(['', ...Array(5).fill('streak-next')])
    for (let i = 0; i < 6; i++) act(() => { vi.runOnlyPendingTimers() })
    expect(number()).toBe('6 wins')
    expect(rows()).toEqual(['streak-gone', ...Array(5).fill('')])
    expect(page.querySelector('.streak li')!.textContent).toBe('with Bob beat Cat + Dan')
    // Leaving halfway stops it, and coming back starts it over.
    press('ArrowRight')
    expect(vi.getTimerCount()).toBe(0)
    press('ArrowLeft')
    expect(number()).toBe('1 win')
    press('ArrowRight')
    expect(vi.getTimerCount()).toBe(0)

    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    press('ArrowLeft')
    expect(number()).toBe('6 wins')
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

it('is shorter for someone there on their all-time matches', () => {
  open('/wrapped/2026/player/Old')
  const seen = through()
  expect(seen[0]).not.toContain('day')
  expect(seen.some((t) => t.includes('Won with Eveagainst Cat and Dan'))).toBe(true)
  expect(seen.some((t) => t.includes('All-time31 games'))).toBe(true)
  expect(seen.some((t) => t.includes('toughest'))).toBe(false)
})

const variantGames: [string, string[], string[]][] = [
  ...Array.from({ length: 5 }, (): [string, string[], string[]] => ['2026-01-01', ['Ann', 'Bob'], ['Cat', 'Dan']]),
  ...Array.from({ length: 5 }, (): [string, string[], string[]] => ['2026-01-02', ['Cat', 'Dan'], ['CrippleAnn', 'BobLeft']]),
  ['2026-01-03', ['Cat', 'DanLeft'], ['Ann', 'Bob']],
]
const one = createEngine(variantGames.map(([, w, l]) => ({ winner: new Set(w), loser: new Set(l) })))
const played = one.analyzedMatches.map((match, i) => ({ ...match, played: variantGames[i][0] }))

it('compares someone injured for a day', () => {
  open('/wrapped/2026/player/CrippleAnn', one.engine, played)
  const ann = through()
  expect(ann.join()).not.toContain('Cripple')
  expect(ann[0]).not.toContain('left-handed')
  while (!text().includes("Injured, you're")) press('ArrowLeft')
  const plot = page.querySelector('[role=dialog] svg[role=img]')!
  expect(plot.getAttribute('aria-label')).toMatch(/, now \d+, and \d+ injured$/)
})

it('mentions a few left-handed games only on the first card', () => {
  open('/wrapped/2026/player/Dan', one.engine, played)
  const dan = through()
  expect(dan[0]).toContain('You played 1 of them left-handed.')
  expect(dan.slice(1).join()).not.toContain('them left-handed')
})

it('says so when it was all in one day, and who they faced most when nobody was tough', () => {
  const day = createEngine(Array.from({ length: 10 }, () => ({ winner: new Set(['Ann', 'Bob']), loser: new Set(['Cat', 'Dan']) })))
  open('/wrapped/2026/player/Ann', day.engine, day.analyzedMatches.map((match) => ({ ...match, played: '2026-01-01' })))
  const seen = through()
  expect(seen[0]).toContain('10 gamesThe most of anyoneAll in one day')
  expect(seen.some((t) => t.includes('You faced mostCatYou won 10 of 10'))).toBe(true)
})

it('says when someone has none', () => {
  open('/wrapped/2026/player/Eve')
  expect(text()).toContain('no wrapped here')
})

const upsetCard = (chance: number) => {
  const match = { ...matches[30], winTeam: new Set(['Ann', 'Bob']), loseTeam: new Set(['Cat Short', 'Dan']), expectedWinProbability: chance }
  act(() => root.render(<UpsetCard name="Ann" upset={{ match, chance }} />))
  return [...page.querySelectorAll('p')].map((p) => p.textContent)
}

it('says an upset as a sentence, in order, with the win last', () => {
  expect(upsetCard(0.184)).toEqual(['You and Bob had an', '18% chance', 'of beating Cat Short and Dan.', 'You won.'])
  // A name stays in one piece.
  expect([...page.querySelectorAll('.whitespace-nowrap')].map((name) => name.textContent)).toEqual(['Cat Short', 'Dan'])
  const strong = Array.from({ length: 10 }, () => ({ winner: new Set(['Cat', 'Dan']), loser: new Set(['Ann', 'Bob']) }))
  const upset = createEngine([...strong, { winner: new Set(['Ann', 'Bob']), loser: new Set(['Cat', 'Dan']) }])
  open('/wrapped/2026/player/Ann', upset.engine, upset.analyzedMatches.map((match) => ({ ...match, played: '2026-01-01' })))
  expect(through().find((t) => t.includes('You won.'))).toMatch(/You and Bob had an?\d+% chanceof beating Cat and Dan\.You won\.$/)
})

it('reads the poster of an upset out as sentences', () => {
  const ending = { kind: 'upset' as const, big: '18%', words: 'chance of winning', detail: ['Ann and Bob', 'beat Cat and Dan'] }
  act(() => root.render(<Poster name="Ann" year="2026" ending={ending} bars={[]} elos={[]} facts={[{ label: 'Games', value: '12' }]} />))
  expect(page.querySelector('.poster')!.getAttribute('aria-label'))
    .toBe('Ann, spikeball 2026: 18% chance of winning. Ann and Bob beat Cat and Dan. Games: 12.')
})

it('says where someone is by games down to the 5th, among the dots of the group', () => {
  const said = (place: number) => {
    act(() => root.render(<StartCard label="Ann, your 2026" group={[true, false, true]} place={place} days={2} left={0} />))
    return [...page.querySelectorAll('p')].map((p) => p.textContent).slice(2)
  }
  expect(said(1)).toEqual(['The most of anyone', 'Over 2 days', 'The group played 3'])
  expect(said(5)[0]).toBe('The 5th most of anyone')
  expect(said(6)).toEqual(['Over 2 days', 'The group played 3'])
  expect([...page.querySelectorAll('circle')].map((dot) => dot.getAttribute('fill') === 'var(--color-fg)')).toEqual([true, false, true])
})

it('says how many of their wins as the underdog were expected, and when those are all they had', () => {
  const said = (expected: number, all = false) => {
    act(() => root.render(<UnderdogCard wins={4} expected={expected} all={all} />))
    return page.textContent
  }
  expect(said(1.2)).toBe('You were the underdog in4 gamesthat you won.Going by the ratings, you should have won 1 of them.')
  expect(said(0.5)).toContain('should have won 1 of them')
  expect(said(0.49)).toContain('should have won none of them')
  expect(said(1.3, true)).toContain('You were the underdog in all4 gamesthat you won.')
})

it('writes a name that is someone playing another way as who it is, and says how good a streak was', () => {
  open('/wrapped/2026/player/Cat')
  const cat = through()
  expect(cat.join()).not.toMatch(/AnnLeft/)
  expect(cat.find((t) => t.includes('longest winning streak'))).toMatch(/The 3rd longest of anyone in 2026.*beat Ann \(left-handed\) \+ Bob/)
  open('/wrapped/2026/player/Old')
  const old = through()
  expect(old.find((t) => t.includes('all-time longest winning streak'))).toContain('The 2nd longest anyone has ever had')
})

it('says "an" before a number that is read with a vowel', () => {
  const an = Array.from({ length: 44 }, (_, i) => i + 1).filter((n) => upsetCard(n / 100)[0]!.endsWith(' an'))
  expect(an).toEqual([8, 11, 18])
  expect(upsetCard(0.001).slice(0, 2)).toEqual(['You and Bob had a', '1% chance'])
})

it('has the win come in after the rest, and at once with reduced motion', () => {
  upsetCard(0.18)
  expect(page.querySelector('.upset-won')!.textContent).toBe('You won.')
  const [moving, reduced] = readFileSync('src/wrapped/wrapped.css', 'utf8').split('@media (prefers-reduced-motion: reduce)')
  // Out of sight until its turn, but with its room.
  expect(moving).toMatch(/\.upset-won \{ animation: wrapped-in 380ms 1360ms .* backwards; \}/)
  expect(reduced.slice(0, reduced.indexOf('animation: none'))).toContain('.upset-won,')
})

it('has a card since the first year after the rating, and in place of the all-time count of the shorter one', () => {
  const earlier = matches.map((match) => ({ ...match, played: match.played.replace('2025', '2021') }))
  open('/wrapped/2026/player/Ann', engine, earlier)
  const ann = through()
  expect(ann[ann.findIndex((t) => t.includes('Your rating over 2026')) + 1]).toContain('Since 202141 games36 wins')
  open('/wrapped/2026/player/Old', engine, earlier)
  const old = through()
  expect(old.filter((t) => t.includes('Since 202131 games31 wins'))).toHaveLength(1)
  expect(old.some((t) => t.includes('All-time31 games') || t.includes('Rated'))).toBe(false)
  expect(old[0]).toContain('Old, your 2026')
  expect(old[0]).toContain('The group played 12')
  open('/wrapped/2021/player/Ann', engine, earlier)
  const first = through()
  expect(first.some((t) => t.includes('Since'))).toBe(false)
  expect(first[0]).toContain('The group played 30')
})

it('has nothing but Close on a card, and labelled buttons to go on and back', () => {
  open('/wrapped/2026/player/Ann')
  const buttons = () => [...page.querySelectorAll<HTMLButtonElement>('[role=dialog] button')]
  const named = (name: string) => buttons().find((b) => b.getAttribute('aria-label') === name)!
  expect(buttons().map((b) => b.textContent || b.getAttribute('aria-label'))).toEqual(['Previous', 'Close', 'Next'])
  const cards = through()
  expect(named('Next').disabled).toBe(true)
  // Whose it is, on the first card and on the last.
  expect(cards.map((t) => /^Ann/.test(t)).filter(Boolean)).toHaveLength(2)
  const replay = buttons().find((b) => b.textContent === 'Replay')!
  replay.focus()
  act(() => replay.click())
  expect(text()).toBe(cards[0])
  expect(document.activeElement).toBe(page.querySelector('[role=dialog]'))
  expect(named('Previous').disabled).toBe(true)
  act(() => named('Next').click())
  expect(text()).toBe(cards[1])
  act(() => named('Previous').click())
  expect(text()).toBe(cards[0])
  act(() => named('Close').click())
  expect(text()).toBe('Home')
})

it('leaves out the card since the first year when the rating fell by 10 or more, and nobody else loses theirs', () => {
  const played = matches.map((match) => ({ ...match, played: match.played.replace('2025', '2021') }))
  const year = played.filter((match) => match.played.startsWith('2026') && (match.winTeam.has('Ann') || match.loseTeam.has('Ann')))
  const falling = (by: number) => played.map((match) => match === year.at(-1)
    ? { ...match, smoothedElos: { ...match.smoothedElos, Ann: Math.round(year[0].smoothedElos!.Ann) - by } } : match)
  open('/wrapped/2026/player/Ann', engine, falling(10))
  const rough = through()
  expect(rough.some((t) => t.includes("You'll get them in 2027."))).toBe(true)
  expect(rough.some((t) => t.includes('Since 2021'))).toBe(false)
  open('/') // The same page again would stay on its last card.
  open('/wrapped/2026/player/Ann', engine, falling(9))
  const fine = through()
  expect(fine.some((t) => t.includes("You'll get them in 2027."))).toBe(false)
  expect(fine.some((t) => t.includes('Since 2021'))).toBe(true)
})

it('shows a place in the first ten only, on every card', () => {
  // Players who only ever beat Ann's side, so that she is as far down as there are of them.
  const ranked = (above: number) => {
    const by = Object.fromEntries([...Array.from({ length: above }, (_, i) => [`P${i}`, 2000 - i]), ['Ann', 500], ['AnnLeft', 400], ['Old', 500]])
    return { getPlayers: () => Object.keys(by), getElo: (name: string) => by[name] } as unknown as typeof engine
  }
  const all = (name: string, above: number) => {
    open('/')
    open(`/wrapped/2026/player/${name}`, ranked(above))
    return through().join('|')
  }
  expect(all('Ann', 9)).toContain('10th overall')
  const eleventh = all('Ann', 10)
  expect(eleventh).toContain('Your rating over 2026')
  expect(eleventh).not.toMatch(/overall|1\dth/)
  // Her left-handed place is two behind, with Old between them.
  expect(all('Ann', 7)).toContain("Left-handed, you're 10th overall.")
  expect(all('Ann', 8)).toMatch(/\d+ left-handed(?!Left-handed, you're)/)
  expect(all('Old', 9)).toContain('Your rank now10th')
  expect(all('Old', 10)).not.toContain('Your rank now')
})

it('has no card about an opponent they never beat', () => {
  const said = (wins: number) => {
    const lost = createEngine([
      ...Array.from({ length: 10 }, () => ({ winner: new Set(['Cat', 'Dan']), loser: new Set(['Ann', 'Bob']) })),
      ...Array.from({ length: wins }, () => ({ winner: new Set(['Ann', 'Bob']), loser: new Set(['Cat', 'Dan']) })),
    ])
    open('/')
    open('/wrapped/2026/player/Ann', lost.engine, lost.analyzedMatches.map((match) => ({ ...match, played: '2026-01-01' })))
    return through().join('|')
  }
  expect(said(0)).not.toMatch(/oughest|aced most|Cat/)
  expect(said(1)).toMatch(/(Your toughest opponent|You faced most)Cat ?You won 1 of 11/)
})
