import { useEffect, useState } from 'react'

/** The line waits for the card to come in. */
const ENTER_MS = 350
const DRAW_MS = 1600

/** How much of the line is drawn, from 0 to 1: slow at both ends. The line, the number and the labels all go by it. */
export function useDrawn(): number {
  const [drawn, setDrawn] = useState(() => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 1 : 0))
  const done = drawn === 1
  useEffect(() => {
    if (done) return
    let start: number | undefined
    const step = (now: number) => {
      start ??= now + ENTER_MS
      const t = Math.min(1, Math.max(0, (now - start) / DRAW_MS))
      setDrawn(t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    let frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [done])
  return drawn
}
