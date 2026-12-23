import type { ReactNode } from 'react'
import { Net } from './Net'

interface PageProps {
  title: string
  /** What the page shows, for someone who has not seen it before. */
  intro?: string
  /** Goes in the yellow band, under the title. */
  lead?: ReactNode
  children?: ReactNode
}

export function Page({ title, intro, lead, children }: PageProps) {
  return (
    <>
      <header className="overflow-hidden bg-ball">
        <div className="relative mx-auto max-w-5xl px-4 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-5 md:py-8">
          <Net className="absolute -right-7 -bottom-3 w-44 md:right-4 md:-bottom-6 md:w-64" />
          <div className="relative">
            <h1 className="text-4xl leading-none font-black tracking-tight text-balance md:text-5xl">{title}</h1>
            {intro && <p className="mt-2 max-w-56 text-sm leading-snug font-medium sm:max-w-xl md:text-base">{intro}</p>}
            {lead}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl md:px-4 md:py-6">{children}</main>
    </>
  )
}
