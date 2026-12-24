import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { pictureOf, sendPicture } from './picture'
import { Poster, type PosterProps } from './Poster'

/** The last card: the poster, and under it what can be done with it. */
export function EndCard({ onReplay, ...poster }: PosterProps & { onReplay: () => void }) {
  const svg = useRef<SVGSVGElement>(null)
  // Made before it is asked for: a phone opens its share sheet only right after a tap.
  const made = useRef<{ file?: File; coming: Promise<File> }>(null)
  const [said, setSaid] = useState('')
  const fileName = `${poster.name}-spikeball-${poster.year}.png`.toLowerCase().replaceAll(' ', '-')

  useEffect(() => {
    const make = () => {
      const one: { file?: File; coming: Promise<File> } = { coming: pictureOf(svg.current!, fileName) }
      one.coming.then((file) => { one.file = file }, () => {})
      made.current = one
    }
    make()
    // The picture has the colours on the screen.
    const scheme = window.matchMedia?.('(prefers-color-scheme: dark)')
    scheme?.addEventListener?.('change', make)
    return () => scheme?.removeEventListener?.('change', make)
  }, [fileName])

  const share = async () => {
    setSaid('')
    try {
      const { file, coming } = made.current!
      setSaid(await sendPicture(file ?? await coming) === 'downloaded' ? 'Picture downloaded' : '')
    } catch {
      setSaid('Could not make the picture')
    }
  }

  return (
    <div className="end">
      <div className="end-poster"><Poster ref={svg} {...poster} /></div>
      <div className="end-controls">
        <Button primary className="px-8" onClick={share}>Share</Button>
        <span role="status" className="text-sm text-muted">{said}</span>
        <button className="ml-auto min-h-11 px-2 font-medium text-accent" onClick={onReplay}>Replay</button>
      </div>
    </div>
  )
}
