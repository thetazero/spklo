// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { Bars } from './bars'
import { wrap } from './text'
import { reached, traces, valueAt } from './trace'

beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) })

it('goes by the length of the line, not by how far across it is', () => {
  // Up a steep 5, then a flat 5: halfway along the line is not halfway across.
  const at = reached([[0, 0], [3, 4], [8, 4]])
  expect(at).toEqual([0, 0.5, 1])
  expect([0, 0.25, 0.5, 0.75, 1].map((drawn) => valueAt([100, 140, 120], at, drawn))).toEqual([100, 120, 140, 130, 120])
})

it('has two lines on one scale, and the first goes on to the last game', () => {
  const point = (at: number, rating: number) => ({ at, rating, day: null })
  const { first, second } = traces({ kind: 'line', games: 4, points: [point(0, 520), point(1, 540)], second: { how: 'injured', points: [point(2, 400), point(3, 410)] } })
  expect(first.values).toEqual([520, 540, 540])
  expect(first.points.at(-1)).toEqual([306, 32])
  expect(second!.points[0]).toEqual([206, 138])
})

it('cuts neighbouring losses out as one piece, to the very edge', () => {
  const bars = [...'v^vvv^vv'].map((way) => ({ size: 0.5, up: way === '^', lit: false }))
  const html = renderToStaticMarkup(<svg><Bars bars={bars} width={80} ground={100} up={50} down={20} gap={2} cut /></svg>)
  const cuts = [...html.matchAll(/<path d="([^"]*)"/g)].map((found) => found[1])
  expect(html.match(/<rect/g)).toHaveLength(2)
  expect(cuts).toEqual(['M0.0 98V110.0H9.0V98Z', 'M21.0 98V110.0H30.0V110.0H40.0V110.0H49.0V98Z', 'M61.0 98V110.0H70.0V110.0H80.0V98Z'])
})

it('puts a text that has no room on two lines of about the same width', () => {
  // Without a canvas, a letter is 0.65 em.
  expect(wrap('one two', 10, 100, 400)).toEqual({ lines: ['one two'], size: 10 })
  expect(wrap('one two three four', 10, 100, 400)).toEqual({ lines: ['one two', 'three four'], size: 10 })
  expect(wrap('one two three four', 10, 32.5, 400)).toEqual({ lines: ['one two', 'three four'], size: 5 })
  expect(wrap('Supercalifragilistic', 10, 65, 400)).toEqual({ lines: ['Supercalifragilistic'], size: 5 })
})
