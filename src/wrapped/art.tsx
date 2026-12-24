import { useLayoutEffect, useRef } from 'react'
import type { Dots, List } from './drawings'

/** One dot for each game, in the order played. */
export function DotsDrawing({ lit, note }: Dots) {
  // No taller than two thirds of its width, however many there are, so that the card never scrolls.
  const perRow = Math.max(15, Math.ceil(Math.sqrt(lit.length * 1.5)))
  return (
    <>
      <svg viewBox={`0 0 ${perRow * 20} ${Math.ceil(lit.length / perRow) * 20}`} className="w-full" aria-hidden="true">
        {lit.map((mine, i) => (
          <circle key={i} cx={(i % perRow) * 20 + 10} cy={Math.floor(i / perRow) * 20 + 10} r="6.5" fill={mine ? 'var(--color-fg)' : 'var(--color-line)'} />
        ))}
      </svg>
      <p className="mt-2 text-muted">{note}</p>
    </>
  )
}

/** A longer list has the first five, and says how many more there are. Up to six, that would take as much room as the last. */
const ALL = 6, FIRST = 5

/** `shown` of the wins so far, from the first: each slides in under the one before. */
export function ListDrawing({ wins, shown }: Pick<List, 'wins'> & { shown: number }) {
  // Each win is one line; where a name is too long for that all of them are two, and then smaller.
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const fit = () => {
      const { classList } = box.current!
      classList.remove('list-tall', 'list-small')
      for (const size of ['list-tall', 'list-small'])
        if (box.current!.scrollWidth > box.current!.clientWidth) classList.add(size)
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  const rows = wins.length > ALL ? wins.slice(0, FIRST) : wins
  const more = shown - rows.length
  return (
    <div ref={box} className="list">
      <ol>
        {rows.map(({ partner, beat }, i) => (
          <li key={i} className={i >= shown ? 'list-next' : undefined}>
            <span className="text-muted">with {partner}</span>{' '}
            <span>beat {beat.join(' + ')}</span>
          </li>
        ))}
      </ol>
      {wins.length > rows.length && <p className={`mt-1 text-muted ${more > 1 ? '' : 'list-wait'}`}>and {more} more</p>}
    </div>
  )
}
