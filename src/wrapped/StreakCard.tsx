import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PlayedMatch } from '../data/load'
import type { PlayerName } from '../engine/types'
import { count } from './count'
import { Card } from './parts'

const ROWS = 5
/** Half a second between the first wins, and less each time: 14 take about 4 seconds. */
const FIRST_MS = 500
const FASTER = 0.91
/** The first win waits for the card to come in. */
const ENTER_MS = 300

const wins = (n: number) => count(n, 'win', 'wins')

/** The streak played back: each win slides in under the one before while the number counts up, and the last few stay. */
export function StreakCard({ label, name, streak }: { label: string; name: PlayerName; streak: PlayedMatch[] }) {
  const total = streak.length
  const [shown, setShown] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? total : 1)
  useEffect(() => {
    if (shown >= total) return
    const timer = setTimeout(() => setShown(shown + 1), FIRST_MS * FASTER ** (shown - 1) + (shown === 1 ? ENTER_MS : 0))
    return () => clearTimeout(timer)
  }, [shown, total])

  // Each win is one line; where a name is too long for that all of them are two, and then smaller.
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const fit = () => {
      const { classList } = box.current!
      classList.remove('streak-tall', 'streak-small')
      for (const size of ['streak-tall', 'streak-small'])
        if (box.current!.scrollWidth > box.current!.clientWidth) classList.add(size)
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  const gone = Math.max(0, shown - ROWS)
  return (
    // Read out as the finished card: only the hidden number changes.
    <Card label={label} text={wins(total)} big={<><span aria-hidden="true" className="tabular-nums">{wins(shown)}</span><span className="sr-only">{wins(total)}</span></>}>
      <div ref={box} className="streak" style={{ height: `calc(${Math.min(total, ROWS)} * var(--row))` }}>
        <ol style={{ transform: `translateY(calc(${-gone} * var(--row)))` }}>
          {streak.map((match, i) => (
            <li key={i} className={i >= shown ? 'streak-next' : i < gone ? 'streak-gone' : undefined}>
              <span className="text-muted">with {[...match.winTeam].filter((one) => one !== name).join()}</span>{' '}
              <span>beat {[...match.loseTeam].join(' + ')}</span>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  )
}
