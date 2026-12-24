/** The sentence of a card or poster, in the order it is read: `big` is the one thing in large type. */
export interface Say {
  before?: string
  big: string
  after?: string
  /** A sentence of its own, on a new line. */
  end?: string
  /** What comes a moment after the rest, under the drawing: "You won." */
  late?: string
  /** How rare it is: "That is the longest streak ever." The last thing to read, and to appear, together with `late`. */
  punchline?: string
}

export const spoken = ({ before, big, after, end, late, punchline }: Say) => [before, big, after, end, late, punchline].filter(Boolean).join(' ')

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function nth(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return n + ((!teen && ['th', 'st', 'nd', 'rd'][n % 10]) || 'th')
}

export const and = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

/** Never 0%: it did happen. */
export const percent = (chance: number) => `${Math.max(1, Math.round(chance * 100))}%`

/** "a 21% chance", "an 18% chance". */
export const article = (text: string) => (/^(8|11%|18%)/.test(text) ? 'an' : 'a')

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** A day as "Sep 7", or "September 7". */
export const dayName = (day: string, month: 'short' | 'long') => dateOf(day).toLocaleDateString('en-US', { month, day: 'numeric' })

/** "Feb 2021" */
export const monthName = (day: string) => dateOf(day).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

/** In the reader's own time zone, so that it is that day wherever they are. */
function dateOf(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date)
}
