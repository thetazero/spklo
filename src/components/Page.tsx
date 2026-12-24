import type { ReactNode } from 'react'

interface PageProps {
  title: ReactNode
  /** What is not obvious from the page itself. */
  intro?: string
  children?: ReactNode
}

export function Page({ title, intro, children }: PageProps) {
  return (
    <main className="mx-auto max-w-4xl pt-[calc(1rem+env(safe-area-inset-top))] md:px-4 md:pt-8">
      <header className="px-4 pb-3 md:px-0">
        <h1 className="text-2xl leading-tight font-bold">{title}</h1>
        {intro && <p className="mt-1 text-sm text-muted">{intro}</p>}
      </header>
      {children}
    </main>
  )
}
