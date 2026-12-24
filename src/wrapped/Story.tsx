import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import './wrapped.css'

export interface StoryCard {
  id: string
  /** The last one can start the story over. */
  content: ReactNode | ((replay: () => void) => ReactNode)
}

/** Cards that fill the screen, one at a time: tap to go on, or the left edge to go back. */
export function Story({ label, cards }: { label: string; cards: StoryCard[] }) {
  const [at, setAt] = useState(0)
  const navigate = useNavigate()
  const ref = useRef<HTMLDivElement>(null)
  const last = cards.length - 1
  const { id, content } = cards[at]

  useEffect(() => {
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow }
  }, [])

  // The button that was pressed may have gone with its card.
  useEffect(() => {
    const focused = document.activeElement
    if (!ref.current?.contains(focused) || focused?.matches(':disabled')) ref.current?.focus()
  }, [at])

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
    const { left, width } = e.currentTarget.querySelector('.story-card')!.getBoundingClientRect()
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
      <Step to="Previous" disabled={at === 0} onClick={() => setAt(at - 1)} />
      {/* The whole screen of a phone; on anything wider, a card about that shape. */}
      <div className="story-card flex w-full max-w-md flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:h-[min(46rem,calc(100dvh-3rem))] md:rounded-2xl md:border md:border-line md:bg-page md:px-3 md:pt-2 md:pb-3 md:shadow-xl">
        <div className="flex items-center pl-5">
          <div className="flex flex-1 gap-1" role="img" aria-label={`Card ${at + 1} of ${cards.length}`}>
            {cards.map((card, i) => (
              <span key={card.id} className={`h-1 flex-1 rounded-full ${i <= at ? 'bg-fg' : 'bg-line'}`} />
            ))}
          </div>
          <button aria-label="Close" className="flex size-11 items-center justify-center text-muted" onClick={() => navigate('/')}>
            <svg viewBox="0 0 16 16" className="size-4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
          </button>
        </div>
        {/* The key plays each card in afresh. */}
        {typeof content === 'function'
          ? <div key={id} className="min-h-0 flex-1" aria-live="polite">{content(() => setAt(0))}</div>
          : (
            <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-5">
              <div key={id} className="my-auto pt-2 pb-8" aria-live="polite">{content}</div>
            </div>
          )}
      </div>
      <Step to="Next" disabled={at === last} onClick={() => setAt(at + 1)} />
    </div>
  )
}

/** Beside the card on a wide screen. On a phone, where one taps, it is there for a keyboard or a screen reader. */
function Step({ to, disabled, onClick }: { to: 'Previous' | 'Next'; disabled: boolean; onClick: () => void }) {
  return (
    <button aria-label={to} disabled={disabled} onClick={onClick} className={`story-step ${to === 'Next' ? 'story-next' : 'story-previous'}`}>
      <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={to === 'Next' ? 'M6 3l5 5-5 5' : 'M10 3L5 8l5 5'} />
      </svg>
    </button>
  )
}
