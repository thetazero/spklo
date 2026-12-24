export type Point = [x: number, y: number]

/** Where two lines share a plot: all the ratings in it, and which match each of these was, out of how many. */
export interface Shared {
  elos: number[]
  at: number[]
  matches: number
}

/** A rating at each match, spaced by match, in a plot 312 wide. */
export function ratingPoints(elos: number[], shared?: Shared): Point[] {
  const all = shared?.elos ?? elos
  const low = Math.min(...all)
  // A rating that hardly moved is drawn nearly flat.
  const span = Math.max(Math.max(...all) - low, 25)
  const last = Math.max((shared?.matches ?? elos.length) - 1, 1)
  return elos.map((elo, i) => [6 + ((shared?.at[i] ?? i) / last) * 300, 138 - ((elo - low) / span) * 106])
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
