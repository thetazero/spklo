interface PlayerCardProps {
  elo: number
  matchCount: number
  wins: number
  losses: number
  /** 1-sigma posterior uncertainty, if the model has one (WHR does, Elo doesn't). */
  eloStdev?: number
}

export function PlayerCard({ elo, matchCount, wins, losses, eloStdev = 0 }: PlayerCardProps) {
  return (
    <dl className="mt-4 flex gap-8">
      <div>
        <dt className="text-sm font-bold">ELO</dt>
        <dd className="whitespace-nowrap">
          <span className="text-3xl font-extrabold">{Math.round(elo)}</span>
          {eloStdev > 0 && <span className="font-medium"> ±{Math.round(eloStdev)}</span>}
        </dd>
      </div>
      <div>
        <dt className="text-sm font-bold">Matches</dt>
        <dd>
          <span className="text-3xl font-extrabold">{matchCount}</span>{' '}
          <span className="font-medium whitespace-nowrap">{wins}W · {losses}L</span>
        </dd>
      </div>
    </dl>
  )
}
