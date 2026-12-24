import type { PlayerName } from '../engine/types'

/** The Details page with one player, or two as a team, already picked. */
export function detailsLink(...players: PlayerName[]): string {
  return `/details?${new URLSearchParams(players.map((player) => ['p', player]))}`
}
