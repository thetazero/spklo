import type { ComponentProps } from 'react'

/** `primary` is for the one thing a screen is there to do. */
export function Button({ primary = false, className = '', ...props }: ComponentProps<'button'> & { primary?: boolean }) {
  return (
    <button
      {...props}
      className={`min-h-11 rounded-lg px-4 font-medium disabled:cursor-not-allowed disabled:text-muted disabled:opacity-60 ${primary ? 'bg-accent text-on-accent' : 'bg-fill text-accent'} ${className}`}
    />
  )
}
