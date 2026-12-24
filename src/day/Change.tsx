import { useLayoutEffect, useRef } from 'react'

const format = (value: number) => {
  const points = Math.round(value)
  return points > 0 ? `+${points}` : `${points || 0}`
}

/** Rating won or lost, counting from what it was to what it is. */
export function Change({ value, ms }: { value: number; ms: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const shown = useRef(value)

  useLayoutEffect(() => {
    const from = shown.current
    if (ms === 0 || from === value) {
      shown.current = value
      return
    }
    const start = performance.now()
    const show = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / ms)
      shown.current = t === 1 ? value : from + (value - from) * (1 - (1 - t) ** 3)
      ref.current!.textContent = format(shown.current)
      if (t < 1) frame = requestAnimationFrame(show)
    }
    let frame = 0
    show(start)
    return () => cancelAnimationFrame(frame)
  }, [value, ms])

  const color = Math.round(value) > 0 ? 'var(--day-up)' : Math.round(value) < 0 ? 'var(--day-down)' : 'var(--day-soft)'
  return <span ref={ref} style={{ color }}>{format(value)}</span>
}
