/** Written out, since the poster is also a picture on its own, away from the page's styles. */
export const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

let canvas: CanvasRenderingContext2D | null | undefined

/** How wide a text is, in ems. Devices differ in their fonts, so it is measured; where that is not possible it is a guess on the wide side. */
export function ems(text: string, weight: number): number {
  if (canvas === undefined) canvas = document.createElement('canvas').getContext('2d')
  if (!canvas) return text.length * 0.65
  canvas.font = `${weight} 100px ${FONT}`
  return canvas.measureText(text).width / 100
}

/** The size at which a text is as large as fits in `width`, up to `max`. */
export const fit = (text: string, max: number, width: number, weight: number) => Math.min(max, width / ems(text, weight))

/** The lines of a headline that has a card to itself: each word on its own, but a number stays with what it counts. */
export const headline = (text: string) => (/\d/.test(text) ? [text] : text.split(' '))

/** The most letters on a line of a poster's headline. */
const LINE = 13

/** The lines of a poster's headline. One of words fills a line before it goes on to the next: "Biggest upset / of 2026". */
export const posterLines = (text: string): string[] => text.split(' ').reduce<string[]>((lines, word) => {
  const longer = `${lines.at(-1) ?? ''} ${word}`.trim()
  return lines.length && longer.length <= LINE ? [...lines.slice(0, -1), longer] : [...lines, word]
}, [])

/** The text on one line, or on two of about the same width if it has no room at the size `max`; and the size at which they fit. */
export function wrap(text: string, max: number, width: number, weight: number): { lines: string[]; size: number } {
  if (ems(text, weight) * max <= width) return { lines: [text], size: max }
  const words = text.split(' ')
  const widest = (lines: string[]) => Math.max(...lines.map((line) => ems(line, weight)))
  const lines = words.slice(1)
    // A number stays with what it counts.
    .flatMap((_, i) => (/\d%?$/.test(words[i]) ? [] : [[words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]]))
    .reduce((a, b) => (widest(b) < widest(a) ? b : a), [text])
  return { lines, size: Math.min(max, width / widest(lines)) }
}
