import { useState } from 'react'
import { Button } from './Button'

/** Shares a page of the site: `path` is its address after the #. */
export function ShareButton({ path, title }: { path: string; title: string }) {
  const [said, setSaid] = useState('')

  const share = async () => {
    const url = `${location.origin}${location.pathname}#${path}`
    if (navigator.share) {
      try {
        return await navigator.share({ title, url })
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
    <span className="flex items-center">
      <span role="status" className={`text-sm text-muted ${said ? 'mr-3' : ''}`}>{said}</span>
      <Button onClick={share}>Share</Button>
    </span>
  )
}
