import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { formatDay } from '../data/day'
import type { PlayerName } from '../engine/types'
import { Change } from './Change'
import { ShareButton } from './ShareButton'
import type { DaySummary } from './summary'
import './day.css'

const OPENING_MS = 900
const both = (names: Iterable<PlayerName>) => [...names].join(' + ')
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** About nine seconds of matches: a short day isn't dragged out, and a long one stays readable. */
const matchMs = (matches: number) => Math.min(1300, Math.max(500, 9000 / matches))

interface DayCardProps {
  day: string
  summary: DaySummary
  /** Show how it ended straight away, with nothing moving. */
  still: boolean
}

/** A day played back match by match, ending on its table and what stood out. */
export function DayCard({ day, summary, still }: DayCardProps) {
  const { matches, standings } = summary
  // How many matches have been played back; one more is the end.
  const end = matches.length + 1
  const [step, setStep] = useState(still ? end : 0)
  const over = step === end
  const pace = matchMs(matches.length)

  useEffect(() => {
    if (over) return
    const timer = setTimeout(() => setStep(step + 1), step === 0 ? OPENING_MS : step === end - 1 ? pace + 400 : pace)
    return () => clearTimeout(timer)
  }, [step, over, end, pace])

  const table = standings[Math.min(step, matches.length)]
  const last = standings[matches.length]
  const match = over || step === 0 ? null : matches[step - 1]
  const move = still ? 0 : Math.min(450, pace * 0.6)
  const rowHeight = last.length > 9 ? 32 : 44

  return (
    <article
      className="day mx-auto max-w-md rounded-xl px-4 pt-4 pb-2"
      style={{ '--day-move': `${move}ms`, '--day-row': `${rowHeight}px` } as CSSProperties}
    >
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold"><time dateTime={day}>{formatDay(day)}</time></h2>
        <p className="shrink-0 text-sm text-(--day-soft)">{count(matches.length, 'match', 'matches')}</p>
      </header>

      {/* What stood out is laid out from the start, unseen, so the table never moves. */}
      <div className="mt-3 grid min-h-24 items-center">
        <div className="col-start-1 row-start-1" aria-hidden={over}>
          {step === 0 && <p className="day-in">{table.map((row) => row.name).join(', ')}</p>}
          {match && (
            <div key={step} className="day-in">
              <p className="text-xs text-(--day-soft)">Match {step} of {matches.length}</p>
              <div className="mt-1 grid grid-cols-2 gap-3">
                <Team label="Won" names={match.winTeam} won />
                <Team label="Lost" names={match.loseTeam} />
              </div>
            </div>
          )}
        </div>
        <Highlights summary={summary} shown={over} still={still} />
      </div>

      <div className="mt-3 flex items-baseline border-b border-(--day-line) pb-1 text-xs text-(--day-soft)">
        <span className="flex-1">Player</span>
        <span className="w-14 text-right">Won-lost</span>
        <span className="w-18 text-right">Rating +/-</span>
      </div>
      <ol className="relative overflow-hidden" style={{ height: last.length * rowHeight }}>
        {/* In the order they end up, whatever the order on screen, so each row stays the same element. */}
        {last.map(({ name }) => {
          const rank = table.findIndex((row) => row.name === name)
          const row = table[rank]
          const out = match !== null && !match.winTeam.has(name) && !match.loseTeam.has(name)
          return (
            <li
              key={name}
              className="day-row flex items-center border-b border-(--day-line)"
              style={{ '--rank': rank, zIndex: match?.winTeam.has(name) ? 1 : 0 } as CSSProperties}
              data-out={out || undefined}
            >
              <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
              <span className="w-14 text-right">{row.wins}-{row.losses}</span>
              <span className="w-18 text-right"><Change value={row.change} ms={move} /></span>
            </li>
          )
        })}
      </ol>

      <footer className="mt-1 flex justify-between">
        {over
          ? still ? <span /> : <button className="min-h-11 pr-4 font-medium" onClick={() => setStep(0)}>Replay</button>
          : <button className="min-h-11 pr-4 font-medium" onClick={() => setStep(end)}>Skip to the end</button>}
        <ShareButton day={day} />
      </footer>
    </article>
  )
}

function Team({ label, names, won = false }: { label: string; names: Set<PlayerName>; won?: boolean }) {
  return (
    <div className={won ? 'min-w-0 font-semibold' : 'min-w-0 text-(--day-soft)'}>
      <p className="text-xs font-normal text-(--day-soft)">{label}</p>
      {[...names].map((name) => <p key={name} className="text-lg leading-6 break-words">{name}</p>)}
    </div>
  )
}

function Highlights({ summary, shown, still }: { summary: DaySummary; shown: boolean; still: boolean }) {
  const { upset, climber, pair, streak } = summary
  const lines: [string, ReactNode][] = []
  if (upset) lines.push(['Upset', `${both(upset.match.winTeam)} beat ${both(upset.match.loseTeam)} with a ${Math.round(upset.chance * 100)}% chance`])
  if (climber) lines.push(['Biggest climb', `${climber.name}, up ${Math.round(climber.change)}`])
  if (pair) lines.push(['Best pair', <>{both(pair.names)}, <span className="whitespace-nowrap">{pair.wins}-{pair.losses}</span></>])
  if (streak) lines.push(['Streak', `${streak.name} won ${streak.wins} in a row`])

  return (
    <dl className="col-start-1 row-start-1 grid gap-1.5 text-sm" style={{ visibility: shown ? 'visible' : 'hidden' }}>
      {lines.map(([label, text], i) => (
        <div
          key={label}
          className={shown && !still ? 'day-in grid grid-cols-[6.5rem_1fr]' : 'grid grid-cols-[6.5rem_1fr]'}
          style={{ animationDelay: `${i * 120}ms` }}
        >
          <dt className="text-(--day-soft)">{label}</dt>
          <dd className="font-medium">{text}</dd>
        </div>
      ))}
    </dl>
  )
}
