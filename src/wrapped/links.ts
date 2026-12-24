import type { PlayerName } from '../engine/types'

export const wrappedLink = (year: string) => `/wrapped/${year}`
export const playerLink = (year: string, name: PlayerName) => `/wrapped/${year}/player/${encodeURIComponent(name)}`
