import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { useVariants } from '../data/variants'
import { count, ordinal } from './count'
import { ems } from './text'
import type { Named, Upset } from './wrapped'

/**
 * What a card is about, the one big thing on it, and the detail under that. The big thing is as large as fits: on one line
 * where there is a picture under it, and with `words`, where it has the card to itself, each word on its own.
 */
export function Card({ label, big, text = `${big}`, words = false, children }: {
  label?: string; big: ReactNode; text?: string; words?: boolean; children?: ReactNode
}) {
  const lines = words ? text.split(' ') : [text]
  const width = Math.max(...lines.map((line) => ems(line, 700)))
  return (
    <>
      {label && <p className="wrapped-in text-lg text-muted">{label}</p>}
      <div className={`wrapped-in wrapped-big ${words ? 'wrapped-words' : ''}`} style={{ '--ems': width } as CSSProperties}>
        <p>{words ? lines.map((line, i) => <span key={i} className="block">{i > 0 && ' '}{line}</span>) : big}</p>
      </div>
      {children && <div className="wrapped-in mt-4 text-xl">{children}</div>}
    </>
  )
}

export function ToughestCard({ who: { name, matches, wins, expected } }: { who: Named }) {
  return (
    <Card words label="Your toughest opponent" big={name}>
      <p>You won {wins} of {matches}.</p>
      {/* Always above the wins: the toughest is at least half a win short, and a half rounds up. */}
      <p className="text-balance">Going by the ratings, it should have been {Math.round(expected)}.</p>
    </Card>
  )
}

/** A name that is not broken over two lines. */
const whole = (name: string) => name.replaceAll(' ', '\u00a0')

/** One sentence down the card, and then how it went. */
export function UpsetCard({ name, upset: { match, chance } }: { name: string; upset: Upset }) {
  const { label } = useVariants()
  const percent = Math.max(1, Math.round(chance * 100))
  const partner = [...match.winTeam].filter((one) => one !== name).map(label).map(whole).join()
  return (
    <Card words label={`You and ${partner} had ${/^(8\d?|11|18)$/.test(`${percent}`) ? 'an' : 'a'}`} big={`${percent}% chance`}>
      <p>
        of beating {[...match.loseTeam].map((one, i) => <Fragment key={one}>{i > 0 && ' and '}<span className="whitespace-nowrap">{label(one)}</span></Fragment>)}.
      </p>
      <p className="upset-won mt-3 font-semibold">You won.</p>
    </Card>
  )
}

/** The most games of anyone, down to this place, is worth saying. */
const MOST = 5

/** Their games of the year, among all of the group's in the order played: one dot each, with theirs lit. */
export function StartCard({ label, group, place, days, left }: {
  label: string; group: boolean[]; place: number; days: number; left: number
}) {
  const own = group.filter(Boolean).length
  // No taller than two thirds of its width, however many games there are, so that the card never scrolls.
  const perRow = Math.max(15, Math.ceil(Math.sqrt(group.length * 1.5)))
  return (
    <Card label={label} big={count(own, 'game', 'games')}>
      {place <= MOST && <p>The {place > 1 && `${ordinal(place)} `}most of anyone</p>}
      {own > 1 && <p className={place <= MOST ? 'text-base text-muted' : ''}>{days > 1 ? `Over ${days} days` : 'All in one day'}</p>}
      {left > 0 && <p className="text-base text-muted">You played {left} of them left-handed.</p>}
      <svg viewBox={`0 0 ${perRow * 20} ${Math.ceil(group.length / perRow) * 20}`} className="mt-5 w-full" aria-hidden="true">
        {group.map((mine, i) => (
          <circle key={i} cx={(i % perRow) * 20 + 10} cy={Math.floor(i / perRow) * 20 + 10} r="6.5"
            fill={mine ? 'var(--color-fg)' : 'var(--color-line)'} />
        ))}
      </svg>
      <p className="mt-2 text-base text-muted">The group played {group.length}</p>
    </Card>
  )
}

/** Wins that the ratings gave to the other side, and how many of them they would have given. `all`: they had no others. */
export function UnderdogCard({ wins, expected, all }: { wins: number; expected: number; all: boolean }) {
  return (
    <Card words label={`You were the underdog in${all ? ' all' : ''}`} big={count(wins, 'game', 'games')}>
      <p>that you won.</p>
      <p className="mt-3 text-balance">Going by the ratings, you should have won {Math.round(expected) || 'none'} of them.</p>
    </Card>
  )
}
