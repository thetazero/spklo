import type { PlayerName } from '../engine/types'

export const wrappedLink = (year: string) => `/wrapped/${year}`
export const everyoneLink = (year: string) => `/wrapped/${year}/everyone`
export const playerLink = (year: string, name: PlayerName) => `/wrapped/${year}/player/${encodeURIComponent(name)}`
