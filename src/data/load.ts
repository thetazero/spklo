import type { Match, MatchAnalysis, PlayerName } from "../engine/types.js";
import type { Variant } from "./variants.js";

type Team = [PlayerName, PlayerName];

/** A game as the server (`server/`) gives it. */
export interface Game {
  id: number;
  /** `old`: the letters-only file of 2021. `new`: everything since. */
  era: "old" | "new";
  /** The day it was played, like 2026-12-23; null for the games from before days were kept. */
  played: string | null;
  win: Team;
  lose: Team;
}

export function toMatch(game: Game): Match {
  return { winner: new Set(game.win), loser: new Set(game.lose) };
}

/** A game as the pages show it: what the ratings made of it, and the day it was played. */
export type PlayedMatch = MatchAnalysis & Pick<Game, "played">;

/** Every game, in the order played, and which names are someone playing another way. */
export async function fetchData(origin: string = ""): Promise<{ games: Game[]; variants: Variant[] }> {
  const response = await fetch(`${origin}/api/games`);
  if (!response.ok) throw new Error(`Could not load the games: ${response.status}`);
  const { games, variants = [] } = await response.json();
  return { games, variants };
}

export const fetchGames = async (origin?: string) => (await fetchData(origin)).games;
