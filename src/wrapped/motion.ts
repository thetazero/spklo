import { useEffect, useState } from 'react'

/** For someone who asked their device for less motion, everything is there from the start. */
const still = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** A line waits for its card to come in. */
const ENTER_MS = 350
const DRAW_MS = 1400

/** Slow at both ends. */
const eased = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2)

/** How much of a line is drawn, from 0 to 1. All the lines of a card, the number and the labels go by it. */
export function useDrawn(): number {
  const [drawn, setDrawn] = useState<number>(() => (still() ? 1 : 0))
  const done = drawn === 1
  useEffect(() => {
    if (done) return
    let start: number | undefined
    const step = (now: number) => {
      start ??= now + ENTER_MS
      const next = eased(Math.min(1, Math.max(0, (now - start) / DRAW_MS)))
      setDrawn(next)
      if (next < 1) frame = requestAnimationFrame(step)
    }
    let frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [done])
  return drawn
}

/** The second of a list waits for the card to come in, the next a quarter of a second, and each one less than the one before. */
const FIRST_MS = 500
const NEXT_MS = 260
const FASTER = 0.88

/** Counts from 1 up to `total`: 14 take 2.2 seconds. */
export function useCounted(total: number): number {
  const [shown, setShown] = useState(() => (still() ? total : 1))
  useEffect(() => {
    if (shown >= total) return
    const timer = setTimeout(() => setShown(shown + 1), shown === 1 ? FIRST_MS : NEXT_MS * FASTER ** (shown - 2))
    return () => clearTimeout(timer)
  }, [shown, total])
  return shown
}
