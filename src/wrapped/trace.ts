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
  const held = last.at < games - 1 ? [...points, { ...last, at: games - 1 }] : points
  const all = [...held, ...second?.points ?? []].map((point) => point.rating)
  const low = Math.min(...all)
  // A rating that hardly moved is drawn nearly flat.
  const span = Math.max(Math.max(...all) - low, 25)
  const trace = (line: Line['points']): Trace => ({
    values: line.map((point) => point.rating),
    points: line.map(({ at, rating }) => [6 + (at / Math.max(games - 1, 1)) * 300, 138 - ((rating - low) / span) * 106]),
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
