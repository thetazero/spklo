/** The yellow ball. */
export function Ball({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="8" cy="8" r="7" className="fill-ball stroke-ink" strokeWidth="1.5" />
    </svg>
  )
}
