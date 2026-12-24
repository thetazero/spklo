import { useState } from 'react'
import { Button } from '../components/Button'
import { formatDay } from '../data/day'

export function ShareButton({ day }: { day: string }) {
  const [said, setSaid] = useState('')

  const share = async () => {
    const url = `${location.origin}${location.pathname}#/day/${day}`
    if (navigator.share) {
      try {
        return await navigator.share({ title: `Spikeball, ${formatDay(day)}`, url })
      } catch (err) {
        // They closed the sheet.
        if (err instanceof DOMException && err.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setSaid('Link copied')
    } catch {
      setSaid('Could not copy the link')
    }
  }

  return (
    <span className="flex items-center gap-3">
      <span role="status" className="text-sm text-muted">{said}</span>
      <Button onClick={share}>Share</Button>
    </span>
  )
}
