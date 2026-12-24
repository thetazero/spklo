import type { CSSProperties, ReactNode } from 'react'
import { DotsDrawing, ListDrawing } from './art'
import { CardBars } from './bars'
import type { Art, Line, List } from './drawings'
import { useCounted, useDrawn } from './motion'
import { RatingLine } from './RatingLine'
import { ems } from './text'
import { reached, traces, valueAt } from './trace'
import { spoken, type Say } from './words'

/** One card: its sentence, and the drawing under it if it has one. */
export function Card({ say, art }: { say: Say; art?: Art }) {
  switch (art?.kind) {
    case 'line': return <LineCard say={say} line={art} />
    case 'list': return <ListCard say={say} list={art} />
    case 'dots': return <Sentence say={say} quiet><DotsDrawing {...art} /></Sentence>
    case 'bars': return <Sentence say={say}><CardBars bars={art.bars} /></Sentence>
    default: return <Sentence say={say} />
  }
}

/** The big number goes along with the line, and what is said late comes in once all of it is there. */
function LineCard({ say, line }: { say: Say; line: Line }) {
  const lines = line.second ? 2 : 1
  const both = useDrawn(lines)
  const { values, points } = traces(line).first
  const now = valueAt(values, reached(points), Math.min(1, both))
  // It may dip on the way, and a gain does not go below nothing.
  const written = (rating: number) => (line.counts === 'gain' ? `+${Math.max(0, Math.round(rating) - Math.round(values[0]))}` : `${Math.round(rating)}`)
  return (
    <Sentence say={say} late={both === lines} moving={line.counts && { big: written(now), widest: written(Math.max(...values)) }}>
      <RatingLine line={line} drawn={both} />
    </Sentence>
  )
}

/** The big number counts along with the list. */
function ListCard({ say, list: { wins } }: { say: Say; list: List }) {
  const shown = useCounted(wins.length)
  return <Sentence say={say} moving={{ big: wins[shown - 1].so, widest: say.big }}><ListDrawing wins={wins} shown={shown} /></Sentence>
}

/**
 * The sentence down the card, with its big part as large as fits: on one line above a drawing, and each word on its own
 * where it has the card to itself. A screen reader gets it as one heading, without what moves. `late`: whether the late
 * part is there yet, for a card that knows; otherwise it comes in a beat after the rest. `quiet`: the end in small print.
 */
function Sentence({ say, moving, late, quiet = false, children }: {
  say: Say; moving?: { big: string; widest: string }; late?: boolean; quiet?: boolean; children?: ReactNode
}) {
  const { before, big, after, end } = say
  const lines = children ? [big] : big.split(' ')
  const width = Math.max(...(moving ? [moving.widest] : lines).map((line) => ems(line, 700)))
  return (
    <>
      {before && <p aria-hidden="true" className="card-in text-lg text-muted">{before}</p>}
      <div aria-hidden="true" className={`card-in card-big ${children ? '' : 'card-words'}`} style={{ '--ems': width } as CSSProperties}>
        <p>{moving ? <span className="tabular-nums">{moving.big}</span> : lines.map((line, i) => <span key={i} className="block">{line}</span>)}</p>
      </div>
      {(after || end) && (
        <div aria-hidden="true" className="card-in mt-4 text-xl text-balance">
          {after && <p>{after}</p>}
          {end && <p className={quiet ? 'mt-1 text-base text-muted' : children ? '' : 'mt-3'}>{end}</p>}
        </div>
      )}
      {children && <div className="card-in mt-4">{children}</div>}
      {say.late && (late === undefined
        ? <p aria-hidden="true" className="card-late mt-3 text-xl font-semibold text-balance">{say.late}</p>
        : <p aria-hidden="true" className={`mt-4 line-late ${late ? '' : 'line-hidden'}`}>{say.late}</p>)}
      <h1 className="sr-only">{spoken(say)}</h1>
    </>
  )
}
