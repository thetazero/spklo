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
    <dl className="flex gap-8">
      <div>
        <dt className="text-sm text-muted">ELO</dt>
        <dd className="whitespace-nowrap">
          <span className="text-2xl font-semibold">{Math.round(elo)}</span>
          {eloStdev > 0 && <span className="text-muted"> ±{Math.round(eloStdev)}</span>}
        </dd>
      </div>
      <div>
        <dt className="text-sm text-muted">Matches</dt>
        <dd>
          <span className="text-2xl font-semibold">{matchCount}</span>{' '}
          <span className="text-sm whitespace-nowrap text-muted">{wins}W · {losses}L</span>
        </dd>
      </div>
    </dl>
  )
}
