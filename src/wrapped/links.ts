import type { PlayerName } from '../engine/types'

export const playerLink = (year: string, name: PlayerName) => `/wrapped/${year}/player/${encodeURIComponent(name)}`
