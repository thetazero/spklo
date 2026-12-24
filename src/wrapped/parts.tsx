import type { CSSProperties, ReactNode } from 'react'
import { count } from './count'
import { ems } from './text'
import type { Named, Upset } from './wrapped'

/**
 * What a card is about, the one big thing on it, and the detail under that. The big thing is as large as fits: on one line
 * where there is a picture under it, and with `words`, where it has the card to itself, each word on its own.
 */
export function Card({ label, big, text = `${big}`, words = false, children }: {
  label: string; big: ReactNode; text?: string; words?: boolean; children?: ReactNode
}) {
  const lines = words ? text.split(' ') : [text]
  const width = Math.max(...lines.map((line) => ems(line, 700)))
  return (
    <>
      <p className="wrapped-in text-lg text-muted">{label}</p>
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
      <p>You won {wins || 'none'} of {matches}.</p>
      {/* Always above the wins: the toughest is at least half a win short, and a half rounds up. */}
      <p className="text-balance">Going by the ratings, it should have been {Math.round(expected)}.</p>
    </Card>
  )
}

/** A name that is not broken over two lines. */
const whole = (name: string) => name.replaceAll(' ', '\u00a0')

/** One sentence down the card, and then how it went. */
export function UpsetCard({ name, upset: { match, chance } }: { name: string; upset: Upset }) {
  const percent = Math.max(1, Math.round(chance * 100))
  const partner = [...match.winTeam].filter((one) => one !== name).map(whole).join()
  return (
    <Card words label={`You and ${partner} had ${/^(8\d?|11|18)$/.test(`${percent}`) ? 'an' : 'a'}`} big={`${percent}% chance`}>
      <p>of beating {[...match.loseTeam].map(whole).join(' and ')}.</p>
      <p className="upset-won mt-3 font-semibold">You won.</p>
    </Card>
  )
}

/** The group's games in the order played, one dot each, with the player's own lit. */
export function GroupCard({ games, year }: { games: boolean[]; year: string }) {
  const own = games.filter(Boolean).length
  // No taller than two thirds of its width, however many games there are, so that the card never scrolls.
  const perRow = Math.max(15, Math.ceil(Math.sqrt(games.length * 1.5)))
  return (
    <Card label={`In ${year} the group played`} big={count(games.length, 'game', 'games')}>
      <p>You were in {own === games.length ? 'every one' : own}</p>
      <svg viewBox={`0 0 ${perRow * 20} ${Math.ceil(games.length / perRow) * 20}`} className="mt-5 w-full" aria-hidden="true">
        {games.map((mine, i) => (
          <circle key={i} cx={(i % perRow) * 20 + 10} cy={Math.floor(i / perRow) * 20 + 10} r="6.5"
            fill={mine ? 'var(--color-fg)' : 'var(--color-line)'} />
        ))}
      </svg>
    </Card>
  )
}
