import type { CSSProperties, ReactNode } from 'react'
import { DotsDrawing, ListDrawing } from './art'
import { CardBars } from './bars'
import { CardChart } from './Chart'
import type { Art, Line, List } from './drawings'
import { useCounted, useDrawn } from './motion'
import { RatingLine } from './RatingLine'
import { ems, headline } from './text'
import { reached, traces, valueAt } from './trace'
import { spoken, type Say } from './words'

/** One card: its sentence, and the drawing under it if it has one. */
export function Card({ say, art }: { say: Say; art?: Art }) {
  switch (art?.kind) {
    case 'line': return <LineCard say={say} line={art} />
    case 'list': return <ListCard say={say} list={art} />
    case 'dots': return <Sentence say={say} quiet><DotsDrawing {...art} /></Sentence>
    case 'bars': return <Sentence say={say} there={BARS_MS}><CardBars bars={art.bars} /></Sentence>
    case 'chart': return <Sentence say={say} there={BARS_MS}><CardChart bars={art.bars} /></Sentence>
    default: return <Sentence say={say} />
  }
}

/** The big number goes along with the line, and what is said last comes in once all of it is there. */
function LineCard({ say, line }: { say: Say; line: Line }) {
  const drawn = useDrawn()
  const { values, points } = traces(line).first
  const now = valueAt(values, reached(points), drawn)
  // It may dip on the way, and a gain does not go below nothing.
  const written = (rating: number) => (line.counts === 'gain' ? `+${Math.max(0, Math.round(rating) - Math.round(values[0]))}` : `${Math.round(rating)}`)
  return (
    <Sentence say={say} there={drawn === 1} moving={line.counts && { big: written(now), widest: written(Math.max(...values)) }}>
      <RatingLine line={line} drawn={drawn} />
    </Sentence>
  )
}

/** The big number counts along with the list. */
function ListCard({ say, list: { wins } }: { say: Say; list: List }) {
  const shown = useCounted(wins.length)
  return (
    <Sentence say={say} there={shown === wins.length} moving={{ big: wins[shown - 1].so, widest: say.big }}>
      <ListDrawing wins={wins} shown={shown} />
    </Sentence>
  )
}

/** When a card's words are in, and when its bars are. */
const WORDS_MS = 560, BARS_MS = 1600
/** What is said last waits a beat after that. */
const BEAT_MS = 800

/**
 * The sentence down the card, with its big part as large as fits: on one line above a drawing, and over
 * more lines where it has the card to itself and is a name. A screen reader gets it as one heading, without what moves. `there`: when the rest of
 * the card is, for what is said last: after so long, or for a card that moves, whether it is by now. `quiet`: the end in
 * small print.
 */
function Sentence({ say, moving, there = WORDS_MS, quiet = false, children }: {
  say: Say; moving?: { big: string; widest: string }; there?: number | boolean; quiet?: boolean; children?: ReactNode
}) {
  const { before, big, after, end, late, punchline } = say
  const lines = children ? [big] : headline(big)
  const width = Math.max(...(moving ? [moving.widest] : lines).map((line) => ems(line, 700)))
  const wait = typeof there === 'number' ? there + BEAT_MS : BEAT_MS
  const last = [late, punchline].filter(Boolean).join(' ')
  return (
    <>
      {before && <p aria-hidden="true" className="card-in text-lg text-muted">{before}</p>}
      <div aria-hidden="true" className={`card-in card-big ${children ? '' : 'card-words'}`} style={{ '--ems': width } as CSSProperties}>
        <p>{moving ? <span className="tabular-nums">{moving.big}</span> : lines.map((line, i) => <span key={i} className="block">{line}</span>)}</p>
      </div>
      {(after || end) && (
        <div aria-hidden="true" className="card-in mt-4 text-xl text-balance">
          {after && <p>{after}</p>}
          {end && <p className={quiet ? 'text-base text-muted' : 'mt-3'}>{end}</p>}
        </div>
      )}
      {children && <div className="card-in mt-4">{children}</div>}
      {last && (
        // Its room is there from the start, so that nothing jumps when it comes in.
        <p aria-hidden="true" className={`mt-3 text-xl font-semibold text-balance ${there === false ? 'card-wait' : 'card-last'}`} style={{ animationDelay: `${wait}ms` }}>
          {last}
        </p>
      )}
      <h1 className="sr-only">{spoken(say)}</h1>
    </>
  )
}
