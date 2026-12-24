import { useEffect, useState } from 'react'

/** For someone who asked their device for less motion, everything is there from the start. */
const still = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** A line waits for its card to come in. */
const ENTER_MS = 350
const DRAW_MS = 1600
/** A second line waits a moment after the first. */
const PAUSE_MS = 350
const SECOND_MS = 900

/** Slow at both ends. */
const eased = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2)
const share = (ms: number, of: number) => eased(Math.min(1, Math.max(0, ms / of)))

/** How much of the line is drawn, from 0 to 1, and then of a second one, up to 2. The lines, the number and the labels all go by it. */
export function useDrawn(lines: 1 | 2): number {
  const [drawn, setDrawn] = useState<number>(() => (still() ? lines : 0))
  const done = drawn === lines
  useEffect(() => {
    if (done) return
    let start: number | undefined
    const step = (now: number) => {
      start ??= now + ENTER_MS
      const ms = now - start
      const next = share(ms, DRAW_MS) + (lines === 2 ? share(ms - DRAW_MS - PAUSE_MS, SECOND_MS) : 0)
      setDrawn(next)
      if (next < lines) frame = requestAnimationFrame(step)
    }
    let frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [done, lines])
  return drawn
}

/** The first of a list waits for the card to come in, the next for half a second, and each one less than the one before. */
const FIRST_MS = 800
const NEXT_MS = 455
const FASTER = 0.91

/** Counts from 1 up to `total`: 14 take about 4 seconds. */
export function useCounted(total: number): number {
  const [shown, setShown] = useState(() => (still() ? total : 1))
  useEffect(() => {
    if (shown >= total) return
    const timer = setTimeout(() => setShown(shown + 1), shown === 1 ? FIRST_MS : NEXT_MS * FASTER ** (shown - 2))
    return () => clearTimeout(timer)
  }, [shown, total])
  return shown
}
