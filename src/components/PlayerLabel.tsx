import { useVariants } from '../data/variants'
import type { PlayerName } from '../engine/types'

/** A player's name, with how they were playing in small print after it. */
export function PlayerLabel({ name }: { name: PlayerName }) {
  const { person, how } = useVariants()
  const as = how(name)
  if (!as) return name
  return <>{person(name)} <span className="text-[0.8em] font-normal whitespace-nowrap opacity-75">({as})</span></>
}
