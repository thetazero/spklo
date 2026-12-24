import type { PlayedMatch } from '../data/load'
import { useVariants } from '../data/variants'

/** A whole percent, but never a sure thing: a match was still played. */
const percent = (chance: number) => Math.min(99, Math.max(1, Math.round(chance * 100)))

function Team({ match, won }: { match: PlayedMatch; won: boolean }) {
  const { person, how } = useVariants()
  const players = Array.from(won ? match.winTeam : match.loseTeam).map((name) => {
    const change = match.eloChanges.get(name)
    if (change === undefined) throw new Error(`No rating change for ${name}`)
    return { name, elo: match.beforeElos[name] || 500, change }
  })
  const wide = players.some(({ change }) => Math.abs(change) >= 99.95)

  return (
    <div className="min-w-0">
      <div className={`text-xs ${won ? 'font-semibold' : 'text-muted'}`}>
        {won ? 'Won' : 'Lost'}
        {won && <span className="font-normal text-muted">, {percent(match.expectedWinProbability)}% chance</span>}
      </div>
      {/* As wide as the longest line, so the numbers line up. They go under a name that leaves them no room. */}
      <ul className="mt-1 w-fit max-w-full space-y-0.5">
        {players.map(({ name, elo, change }) => (
          <li key={name} className="flex flex-wrap items-baseline gap-x-1.5 md:gap-x-2">
            <span className={`min-w-0 grow break-words ${won ? 'font-semibold' : ''}`}>{person(name)}</span>
            <span className="flex gap-1 text-right text-sm text-muted md:gap-1.5">
              <span className="min-w-[3ch]">{Math.round(elo)}</span>
              <span className={`${wide ? 'min-w-[5.5ch]' : 'min-w-[4.5ch]'} ${change >= 0 ? 'text-up' : 'text-down'}`}>
                {change >= 0 ? '+' : ''}{change.toFixed(1)}
              </span>
            </span>
            {/* On its own line, and asking for no width, so it never pushes the numbers off theirs. */}
            {how(name) && <span className="w-0 min-w-full text-xs whitespace-nowrap text-muted">{how(name)}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Who won and who lost, with each rating before the match and what it did to it. */
export function MatchResult({ match, losersFirst }: { match: PlayedMatch; losersFirst: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Team match={match} won={!losersFirst} />
      <Team match={match} won={losersFirst} />
    </div>
  )
}
