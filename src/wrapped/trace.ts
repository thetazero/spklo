import type { Line } from './drawings'

export type Point = [x: number, y: number]

/** The ratings of a line and where they are in the plot, which is 312 wide. */
export interface Trace {
  values: number[]
  points: Point[]
}

/** Spaced by game, and both lines on one scale. */
export function traces({ points, second, games }: Line): { first: Trace; second?: Trace } {
  // The usual rating holds after the last game with it, so its line goes on to the end.
  const last = points.at(-1)!
  const held = last.at < games ? [...points, { ...last, at: games }] : points
  const all = [...held, ...second?.points ?? []].map((point) => point.rating)
  const low = Math.min(...all)
  // A rating that hardly moved is drawn nearly flat.
  const span = Math.max(Math.max(...all) - low, 25)
  const trace = (line: Line['points']): Trace => ({
    values: line.map((point) => point.rating),
    points: line.map(({ at, rating }) => [6 + (at / Math.max(games, 1)) * 300, 138 - ((rating - low) / span) * 106]),
  })
  return { first: trace(held), second: second && trace(second.points) }
}

/** How much of the line through `points` is drawn when it reaches each of them, from 0 to 1. */
export function reached(points: Point[]): number[] {
  let length = 0
  const at = points.map(([x, y], i) => (length += i ? Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) : 0))
  return at.map((sum) => (length ? sum / length : 1))
}

/** The value at the tip of a line of which `drawn` is there, where the line reaches `values` at `at`. */
export function valueAt(values: number[], at: number[], drawn: number): number {
  const next = at.findIndex((share) => share >= drawn)
  if (next < 0) return values.at(-1)!
  if (next === 0) return values[0]
  return values[next - 1] + ((drawn - at[next - 1]) / (at[next] - at[next - 1])) * (values[next] - values[next - 1])
}

/** What is taken up in a plot: from `left` to `right`, and from `top` down to `bottom`. */
export interface Box { left: number; right: number; top: number; bottom: number }

/** How far a number stands from its point, and how much room it needs around it. */
const ABOVE = 12, UNDER = 21, CLEAR = 3
/** The height of a digit, and how far to look for a free place. */
const DIGIT = 10, FARTHEST = 60

/** A line as boxes of one unit each. */
export const boxesOf = (points: Point[]): Box[] => points.slice(1).flatMap(([x, y], i) => {
  const [x0, y0] = points[i]
  const steps = Math.max(1, Math.ceil(x - x0))
  return Array.from({ length: steps }, (_, step) => {
    const [a, b] = [step, step + 1].map((s) => y0 + ((y - y0) * s) / steps)
    return { left: x0 + ((x - x0) * step) / steps, right: x0 + ((x - x0) * (step + 1)) / steps, top: Math.min(a, b), bottom: Math.max(a, b) }
  })
})

/**
 * Where a label from `left` to `right` goes that belongs to a point at the height `y`: the nearest place above or under it
 * that nothing in `taken` runs through, `above` first. Null if there is none near.
 */
export function place(taken: Box[], y: number, left: number, right: number, above: boolean, farthest = FARTHEST, sides = [above, !above]): (Box & { y: number }) | null {
  const near = taken.filter((box) => box.right > left - CLEAR && box.left < right + CLEAR)
  for (let away = 0; away < farthest; away += 2) {
    for (const up of sides) {
      const base = up ? y - ABOVE - away : y + UNDER + away
      const box = { left, right, top: base - DIGIT, bottom: base }
      if (near.every((other) => other.bottom < box.top - CLEAR || other.top > box.bottom + CLEAR)) return { ...box, y: base }
    }
  }
  return null
}
