/** The sentence of a card or poster, in the order it is read: `big` is the one thing in large type. */
export interface Say {
  before?: string
  big: string
  after?: string
  /** A sentence of its own, on a new line. */
  end?: string
}

export const spoken = ({ before, big, after, end }: Say) => [before, big, after, end].filter(Boolean).join(' ')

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
