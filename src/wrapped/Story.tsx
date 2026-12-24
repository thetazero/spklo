import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import './wrapped.css'

export interface StoryCard {
  id: string
  content: ReactNode
}

/** Cards that fill the screen, one at a time: tap to go on, or the left edge to go back. */
export function Story({ label, cards }: { label: string; cards: StoryCard[] }) {
  const [at, setAt] = useState(0)
  const navigate = useNavigate()
  const ref = useRef<HTMLDivElement>(null)
  const last = cards.length - 1

  useEffect(() => {
    ref.current?.focus()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowRight') setAt((i) => Math.min(last, i + 1))
      else if (e.key === 'ArrowLeft') setAt((i) => Math.max(0, i - 1))
      else if (e.key === 'Escape') navigate('/')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [last, navigate])

  const tap = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('a, button')) return
    // Beside the card counts too, where the screen is wider than it.
    const { left, width } = e.currentTarget.firstElementChild!.getBoundingClientRect()
    const back = e.clientX - left < width / 3
    setAt((i) => Math.max(0, Math.min(last, i + (back ? -1 : 1))))
  }

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onClick={tap}
      className="fixed inset-0 z-30 flex cursor-pointer justify-center select-none bg-page outline-none md:items-center md:bg-fill"
    >
      {/* The whole screen of a phone; on anything wider, a card about that shape. */}
      <div className="flex w-full max-w-md flex-col px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:h-[min(42rem,calc(100dvh-3rem))] md:max-w-lg md:rounded-2xl md:border md:border-line md:bg-page md:px-10 md:pt-8 md:pb-8 md:shadow-xl">
        <div className="flex gap-1" aria-hidden="true">
          {cards.map((card, i) => (
            <span key={card.id} className={`h-1 flex-1 rounded-full ${i <= at ? 'bg-fg' : 'bg-line'}`} />
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between">
          <p className="text-sm text-muted">{label}</p>
          <button className="-mr-2 min-h-11 px-2 font-medium text-accent" onClick={() => navigate('/')}>Close</button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {/* The key plays each card in afresh. */}
          <div key={cards[at].id} className="my-auto py-4" aria-live="polite">{cards[at].content}</div>
        </div>
        <div className="flex items-center justify-between pt-3">
          <Button disabled={at === 0} onClick={() => setAt(at - 1)}>Back</Button>
          <span className="text-sm text-muted">{at + 1} of {cards.length}</span>
          {at < last
            ? <Button primary onClick={() => setAt(at + 1)}>Next</Button>
            : <button className="-mr-2 min-h-11 px-2 font-medium text-accent" onClick={() => setAt(0)}>Replay</button>}
        </div>
      </div>
    </div>
  )
}
