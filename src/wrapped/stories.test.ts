import { expect, it } from 'vitest'
import { fetchData } from '../data/load'
import { printStory } from './print'
import { savedGames, yearOfGames } from './saved'
import { makeStory, storyNames } from './story'

/*
 * Every story of every year, in stories.txt, to be read by a person. A change to a rule shows there as a change of
 * sentences. `npm run wrapped` writes the file anew; `npm run wrapped:live` writes stories.live.txt from the games
 * now on the site, to read before the links go out.
 */
const LIVE = process.env.WRAPPED_LIVE === '1'

it('tells what the file says', async () => {
  const { games, variants } = LIVE ? await fetchData('https://spike.losha.dev') : savedGames()
  const years = [...new Set(games.flatMap(({ played }) => (played ? Number(played.slice(0, 4)) : [])))].sort((a, b) => b - a)
  const parts = years.map((number) => {
    const year = yearOfGames(games, variants, number)
    return [`# ${number}`, ...storyNames(year).map((name) => printStory(makeStory(year, name)!))].join('\n\n')
  })
  await expect(`${parts.join('\n\n')}\n`).toMatchFileSnapshot(LIVE ? './stories.live.txt' : './stories.txt')
}, 30_000)
