import { useState } from 'react'
import { Button } from './Button'

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // No clipboard without https, nor in some apps' own browsers. This older way still works there.
    const box = document.createElement('textarea')
    box.value = text
    box.readOnly = true
    box.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px'
    const focused = document.activeElement as HTMLElement | null
    document.body.append(box)
    box.select()
    const copied = document.execCommand('copy')
    box.remove()
    focused?.focus()
    return copied
  }
}

/** Shares a page of the site: `path` is its address after the #. A `primary` one starts a line, and stays put when it answers. */
export function ShareButton({ path, title, primary }: { path: string; title: string; primary?: boolean }) {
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
    setSaid(await copy(url) ? 'Link copied' : 'Could not copy the link')
  }

  return (
    <span className={`flex items-center ${primary ? 'flex-row-reverse justify-end' : ''}`}>
      <span role="status" className={`text-sm text-muted ${!said ? '' : primary ? 'ml-3' : 'mr-3'}`}>{said}</span>
      <Button primary={primary} onClick={share}>Share</Button>
    </span>
  )
}
