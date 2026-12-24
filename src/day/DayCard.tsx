import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Button } from '../components/Button'
import { ShareButton } from '../components/ShareButton'
import { formatDay } from '../data/day'
import { PlayerLabel, TeamLabel } from '../components/PlayerLabel'
import { useVariants } from '../data/variants'
import type { PlayerName } from '../engine/types'
import { Change } from './Change'
import type { DaySummary } from './summary'
import './day.css'

const OPENING_MS = 900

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
  const { person, how, label } = useVariants()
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
      className="max-w-md px-4 md:px-0"
      style={{ '--day-move': `${move}ms`, '--day-row': `${rowHeight}px` } as CSSProperties}
    >
      {/* What stood out is laid out from the start, unseen, so the table never moves. */}
      <div className="grid min-h-24 items-center">
        <div className="col-start-1 row-start-1" aria-hidden={over}>
          {step === 0 && <p className="day-in">{table.map((row) => label(row.name)).join(', ')}</p>}
          {match && (
            <div key={step} className="day-in">
              <p className="text-xs text-muted">Match {step} of {matches.length}</p>
              <div className="mt-1 grid grid-cols-2 gap-3">
                <Team label="Won" names={match.winTeam} won />
                <Team label="Lost" names={match.loseTeam} />
              </div>
            </div>
          )}
        </div>
        <Highlights summary={summary} shown={over} still={still} />
      </div>

      <div className="mt-3 flex items-baseline border-b border-line pb-1 text-xs text-muted">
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
              className="day-row flex items-center border-b border-line"
              style={{ '--rank': rank, zIndex: match?.winTeam.has(name) ? 1 : 0 } as CSSProperties}
              data-out={out || undefined}
            >
              {/* On two lines where there is no room for one. */}
              <span className={`flex min-w-0 flex-1 items-baseline gap-x-1 ${how(name) ? 'flex-wrap leading-tight' : ''}`}>
                <span className="truncate font-medium">{person(name)}</span>
                {how(name) && <span className="shrink-0 text-xs leading-tight text-muted">({how(name)})</span>}
              </span>
              <span className="w-14 text-right">{row.wins}-{row.losses}</span>
              <span className="w-18 text-right"><Change value={row.change} ms={move} /></span>
            </li>
          )
        })}
      </ol>

      <footer className="mt-3 flex justify-between">
        {over
          ? still ? <span /> : <Button onClick={() => setStep(0)}>Replay</Button>
          : <Button onClick={() => setStep(end)}>Skip to the end</Button>}
        <ShareButton path={`/day/${day}`} title={`Spikeball, ${formatDay(day)}`} />
      </footer>
    </article>
  )
}

function Team({ label, names, won = false }: { label: string; names: ReadonlySet<PlayerName>; won?: boolean }) {
  return (
    <div className={won ? 'min-w-0 font-semibold' : 'min-w-0 text-muted'}>
      <p className="text-xs font-normal text-muted">{label}</p>
      {[...names].map((name) => <p key={name} className="text-lg leading-6 break-words"><PlayerLabel name={name} /></p>)}
    </div>
  )
}

function Highlights({ summary, shown, still }: { summary: DaySummary; shown: boolean; still: boolean }) {
  const { upset, climber, pair, streak } = summary
  const lines: [string, ReactNode][] = []
  if (upset) lines.push(['Upset', <><TeamLabel names={upset.match.winTeam} /> beat <TeamLabel names={upset.match.loseTeam} /> with a {Math.round(upset.chance * 100)}% chance</>])
  if (climber) lines.push(['Biggest climb', <><PlayerLabel name={climber.name} />, up {Math.round(climber.change)}</>])
  if (pair) lines.push(['Best pair', <><TeamLabel names={pair.names} />, <span className="whitespace-nowrap">{pair.wins}-{pair.losses}</span></>])
  if (streak) lines.push(['Streak', <><PlayerLabel name={streak.name} /> won {streak.wins} in a row</>])

  return (
    <dl className="col-start-1 row-start-1 grid gap-1.5 text-sm" style={{ visibility: shown ? 'visible' : 'hidden' }}>
      {lines.map(([label, text], i) => (
        <div
          key={label}
          className={shown && !still ? 'day-in grid grid-cols-[6.5rem_1fr]' : 'grid grid-cols-[6.5rem_1fr]'}
          style={{ animationDelay: `${i * 120}ms` }}
        >
          <dt className="text-muted">{label}</dt>
          <dd className="font-medium">{text}</dd>
        </div>
      ))}
    </dl>
  )
}
