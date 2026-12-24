import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { RatingCard } from './parts'

it('has a kind word for a rating that fell by 10 or more, as shown', () => {
  const card = (from: number, to: number) => renderToStaticMarkup(
    <RatingCard year="2026" place={null} ratings={[{ day: '2026-01-01', elo: from }, { day: '2026-02-01', elo: to }]} />)
  // 510 to 500: fell by 10 as shown, though not quite.
  expect(card(509.6, 500.4)).toContain('You&#x27;ll get them in 2027.')
  expect(card(509.4, 500)).not.toContain('get them')
  expect(card(500, 520)).not.toContain('get them')
})
