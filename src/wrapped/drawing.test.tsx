// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { Bars } from './bars'
import { Chart } from './Chart'
import { headline, posterLines, wrap } from './text'
import { boxesOf, place, reached, traces, valueAt } from './trace'

beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) })

it('goes by the length of the line, not by how far across it is', () => {
  // Up a steep 5, then a flat 5: halfway along the line is not halfway across.
  const at = reached([[0, 0], [3, 4], [8, 4]])
  expect(at).toEqual([0, 0.5, 1])
  expect([0, 0.25, 0.5, 0.75, 1].map((drawn) => valueAt([100, 140, 120], at, drawn))).toEqual([100, 120, 140, 130, 120])
})

it('has two lines on one scale, and the first goes on to the last game', () => {
  const point = (at: number, rating: number) => ({ at, rating, day: null })
  const { first, second } = traces({ kind: 'line', games: 3, points: [point(0, 520), point(1, 540)], second: { how: 'injured', points: [point(2, 400), point(3, 410)] } })
  expect(first.values).toEqual([520, 540, 540])
  expect(first.points.at(-1)).toEqual([306, 32])
  expect(second!.points[0]).toEqual([206, 138])
})

it('writes a number at the nearest place that no line runs through', () => {
  const line = boxesOf([[0, 100], [50, 50], [100, 100]])
  expect(place(line, 100, 0, 20, true)!.y).toBe(121)
  expect(place(line, 50, 40, 60, true)!.y).toBe(38)
  expect(place([...line, { left: 0, right: 100, top: 20, bottom: 40 }], 50, 40, 60, true)!.y).toBeGreaterThan(70)
  expect(place([{ left: 0, right: 100, top: 0, bottom: 200 }], 100, 0, 20, true)).toBeNull()
})

it('cuts neighbouring losses out as one piece, to the very edge', () => {
  const bars = [...'v^vvv^vv'].map((way) => ({ size: 0.5, up: way === '^', lit: false }))
  const html = renderToStaticMarkup(<svg><Bars bars={bars} width={80} ground={100} up={50} down={20} gap={2} cut /></svg>)
  const cuts = [...html.matchAll(/<path d="([^"]*)"/g)].map((found) => found[1])
  expect(html.match(/<rect/g)).toHaveLength(2)
  expect(cuts).toEqual(['M0.0 98V110.0H9.0V98Z', 'M21.0 98V110.0H30.0V110.0H40.0V110.0H49.0V98Z', 'M61.0 98V110.0H70.0V110.0H80.0V98Z'])
})

it('keeps a number with what it counts, and breaks a name between its words', () => {
  expect(['5 games', '18% chance', '125 games'].map(headline)).toEqual([['5 games'], ['18% chance'], ['125 games']])
  expect(headline('Sophia and Alejandro')).toEqual(['Sophia', 'and', 'Alejandro'])
})

it('writes the number and the day by each bar, or only by the record where there is no room', () => {
  const said = (n: number) => {
    const days = Array.from({ length: n }, (_, i) => ({ under: `May ${i + 1}`, over: i === 1 ? '18' : '6', size: i === 1 ? 1 : 1 / 3, lit: i === 1 }))
    const html = renderToStaticMarkup(<svg><Chart bars={days} from={0} width={300} base={100} up={90} font={13} /></svg>)
    expect(html.match(/<rect/g)).toHaveLength(n)
    expect(html).toContain('height="90"')
    expect(html).toContain('height="30"')
    return [...html.matchAll(/<text[^>]*>([^<]*)</g)].map((found) => found[1])
  }
  expect(said(3)).toEqual(['6', 'May 1', '18', 'May 2', '6', 'May 3'])
  expect(said(14)).toEqual(['18', 'May 2'])
})

it('breaks the headline of a poster only where it is long', () => {
  expect(posterLines('Biggest upset of 2026')).toEqual(['Biggest upset', 'of 2026'])
  expect(posterLines('Biggest upset ever')).toEqual(['Biggest upset', 'ever'])
  expect(posterLines('Tied for the biggest upset ever')).toEqual(['Tied for the', 'biggest upset', 'ever'])
  for (const one of ['2nd and 3rd', '532 → 701', '14-0', '22%']) expect(posterLines(one)).toEqual([one])
})

it('puts a text that has no room on two lines of about the same width', () => {
  // Without a canvas, a letter is 0.65 em.
  expect(wrap('one two', 10, 100, 400)).toEqual({ lines: ['one two'], size: 10 })
  expect(wrap('one two three four', 10, 100, 400)).toEqual({ lines: ['one two', 'three four'], size: 10 })
  expect(wrap('one two three four', 10, 32.5, 400)).toEqual({ lines: ['one two', 'three four'], size: 5 })
  expect(wrap('they had an 18% chance', 10, 100, 400).lines).toEqual(['they had an', '18% chance'])
  expect(wrap('Supercalifragilistic', 10, 65, 400)).toEqual({ lines: ['Supercalifragilistic'], size: 5 })
})
