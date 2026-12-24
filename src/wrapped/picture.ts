export const POSTER_WIDTH = 1080
export const POSTER_HEIGHT = 1620

/** An SVG as it can stand on its own: with its size, and the page's colours of the moment. */
export function standalone(svg: SVGSVGElement): string {
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.setAttribute('width', `${POSTER_WIDTH}`)
  copy.setAttribute('height', `${POSTER_HEIGHT}`)
  const styles = getComputedStyle(document.documentElement)
  return new XMLSerializer().serializeToString(copy)
    .replace(/var\((--[\w-]+)\)/g, (_, name: string) => styles.getPropertyValue(name).trim())
}

/** The SVG as a PNG file. */
export async function pictureOf(svg: SVGSVGElement, name: string): Promise<File> {
  const image = new Image()
  // Not a blob's address: a canvas with one of those drawn on it could not be read in older Safaris.
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(standalone(svg))}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = POSTER_WIDTH
  canvas.height = POSTER_HEIGHT
  canvas.getContext('2d')!.drawImage(image, 0, 0, POSTER_WIDTH, POSTER_HEIGHT)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  if (!blob) throw new Error('No picture came out')
  return new File([blob], name, { type: 'image/png' })
}

function download(file: File) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  // Some browsers only start on it after the click.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

/** Hands the file to the phone's share sheet, or downloads it where there is none. What was done, if they need telling. */
export async function sendPicture(file: File): Promise<'downloaded' | null> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return null
    } catch (err) {
      // They closed the sheet.
      if (err instanceof DOMException && err.name === 'AbortError') return null
    }
  }
  download(file)
  return 'downloaded'
}
