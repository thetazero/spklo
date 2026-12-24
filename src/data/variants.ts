import { createContext, useContext } from 'react'
import type { PlayerName } from '../engine/types'

/** `name` is `of` playing another way: the same person, with a rating of its own. As the server gives it. */
export interface Variant {
  name: PlayerName
  of: PlayerName
  /** Such as `left-handed`. */
  as: string
}

/** Who is who. The names in the games stay the key to everything, and what addresses use. */
export interface Variants {
  any: boolean
  /** The person behind a name. */
  person: (name: PlayerName) => PlayerName
  /** How that name plays, or null for someone playing as they usually do. */
  how: (name: PlayerName) => string | null
  /** The name to show in plain text: "Losha (left-handed)". */
  label: (name: PlayerName) => string
  /** Every name the person behind this one plays under, the usual one first. */
  selves: (name: PlayerName) => PlayerName[]
}

export function makeVariants(list: Variant[]): Variants {
  const byName = new Map(list.map((variant) => [variant.name, variant]))
  const person = (name: PlayerName) => byName.get(name)?.of ?? name
  return {
    any: list.length > 0,
    person,
    how: (name) => byName.get(name)?.as ?? null,
    label: (name) => {
      const variant = byName.get(name)
      return variant ? `${variant.of} (${variant.as})` : name
    },
    selves: (name) => [person(name), ...list.filter((variant) => variant.of === person(name)).map((variant) => variant.name)],
  }
}

export const VariantsContext = createContext(makeVariants([]))
export const useVariants = () => useContext(VariantsContext)

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
