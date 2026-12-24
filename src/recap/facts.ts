import type { Fact } from './pick'
import { and, article, capital, count, nth, percent } from './words'
import type { MyGame, Period, Person } from './year'

/*
 * What can be remarkable about someone's year. To add one, answer three questions: what is the number (more is
 * cooler), which games prove it, and how is it said. The rank, ties, records and repeats are worked out in pick.ts.
 * Facts that equally many people could say are told in the order of this list. docs/wrapped.md has an example.
 */

const usualPlace = (person: Person) => person.places.find((place) => place.how === null)
const finished = (period: Period) => (period.over ? `You finished ${period.year}` : 'You are')

export function longestStreak(games: MyGame[]): MyGame[] {
  let run: MyGame[] = []
  let longest = run
  for (const game of games) {
    run = game.won ? [...run, game] : []
    if (run.length > longest.length) longest = run
  }
  return longest
}

/** The biggest group first. */
export function groupBy(games: MyGame[], keys: (game: MyGame) => string[]): [string, MyGame[]][] {
  const groups = new Map<string, MyGame[]>()
  for (const game of games) {
    for (const key of keys(game)) groups.set(key, [...(groups.get(key) ?? []), game])
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length)
}

export const underdogWins = (games: MyGame[]) => games.filter((game) => game.won && game.chance < 0.5)
export const expectedWins = (games: MyGame[]) => games.reduce((sum, game) => sum + game.chance, 0)

const twoPlaces: Fact = {
  id: 'two places',
  home: 'rating',
  says: ['rating'],
  measure: (person, period) => {
    const usual = usualPlace(person)
    const other = person.places.find((place) => place !== usual)
    if (!usual || !other) return null
    const both = [usual, other].sort((a, b) => a.place - b.place)
    const big = and(both.map(({ place }) => nth(place)))
    return {
      value: -(usual.place + other.place),
      games: [],
      tell: () => ({
        card: { before: finished(period), big, after: 'in the ratings.', end: `${nth(other.place)} is you playing ${other.how}.` },
        poster: { big, after: 'in the ratings', end: `${nth(other.place)} is ${other.label}` },
        art: { kind: 'places', places: both.map(({ place, label }) => ({ place, label })) },
      }),
    }
  },
}

const streak: Fact = {
  id: 'streak',
  home: 'moment',
  says: ['streak'],
  measure: (person, period) => {
    const games = longestStreak(person.usual)
    if (games.length < 5) return null
    return {
      value: games.length,
      games,
      tell: ({ rank }) => {
        const best = rank('longest streak')
        return {
          card: { before: period.open('You won'), big: count(games.length, 'game'), after: 'in a row.', end: best ? `That is ${best}.` : undefined },
          poster: { big: String(games.length), after: 'wins in a row', end: best ? capital(best) : undefined },
          art: { kind: 'run', wins: games.length },
        }
      },
    }
  },
}

const neverLost: Fact = {
  id: 'never lost',
  home: 'moment',
  says: ['partner'],
  measure: (person, period) => {
    const [partner, games] = groupBy(person.games, (game) => [game.partner])
      .find(([, together]) => together.length >= 10 && together.every((game) => game.won)) ?? []
    if (!partner || !games) return null
    return {
      value: games.length,
      games,
      tell: () => ({
        card: { before: period.open(`You and ${partner} played`), big: count(games.length, 'game'), after: 'together and never lost.' },
        poster: { big: `${games.length}-0`, after: `with ${partner}` },
        art: { kind: 'run', wins: games.length },
      }),
    }
  },
}

const climb: Fact = {
  id: 'climb',
  home: 'rating',
  says: ['rating'],
  measure: (person, period) => {
    const { climb: rise, usual } = person
    if (!rise || rise.gain < 5) return null
    return {
      value: rise.gain,
      games: [],
      tell: ({ place, rank }) => {
        const top = usualPlace(person)
        // For those in the top 10 the place is the story, unless nobody climbed more.
        if (place > 1 && top) return null
        const best = place === 1 ? rank('biggest climb') : null
        return {
          card: {
            before: period.open('Your rating rose'),
            big: `+${rise.gain}`,
            after: best ? `That is ${best}.` : undefined,
            end: top ? `${finished(period)} in ${nth(top.place)} place.` : undefined,
          },
          // A rating outside the top 10 is not for others to see.
          poster: { big: best && top ? `${rise.from} → ${rise.to}` : `+${rise.gain}`, after: best ? capital(best) : `rating ${period.when}` },
          art: { kind: 'line', from: rise.from, to: rise.to, points: usual.map(({ id, rating }) => ({ id, rating })), variants: [] },
        }
      },
    }
  },
}

const upset: Fact = {
  id: 'upset',
  home: 'moment',
  asPair: true,
  says: [],
  measure: (person, period) => {
    const wins = person.games.filter((game) => game.won && game.chance < 0.4)
    if (wins.length === 0) return null
    const game = wins.reduce((a, b) => (b.chance < a.chance ? b : a))
    const { me, partner, against } = game.labels
    const chance = percent(game.chance)
    return {
      value: -game.chance,
      games: [game],
      tell: ({ place, rank }) => ({
        card: {
          before: period.open(`${game.how ? `Playing ${game.how}, you` : 'You'} and ${partner} had ${article(chance)}`),
          big: `${chance} chance`,
          after: `of beating ${and(against)}.`,
          end: place === 1 ? `You won. That is ${rank('biggest upset')}.` : 'You won.',
        },
        poster: { big: chance, after: 'chance of winning', end: `${me} and ${partner} beat ${and(against)}` },
        art: { kind: 'odds', chance: game.chance },
      }),
    }
  },
}

const firstYear: Fact = {
  id: 'first year',
  home: 'rating',
  says: ['rating'],
  measure: (person, period) => {
    const top = usualPlace(person)
    if (!top || !person.newcomer || period.allTime || !person.climb) return null
    return {
      value: -top.place,
      games: [],
      tell: () => ({
        card: { before: period.over ? 'You finished your first year' : 'In your first year, you are', big: nth(top.place), after: 'in the ratings.' },
        poster: { big: nth(top.place), after: 'in the ratings', end: `First year: ${period.year}` },
        art: { kind: 'places', places: [{ place: top.place, label: person.name }] },
      }),
    }
  },
}

const underdog: Fact = {
  id: 'underdog',
  home: 'moment',
  atBest: 3,
  says: ['underdog'],
  measure: (person, period) => {
    const games = underdogWins(person.games)
    const all = games.length === person.games.filter((game) => game.won).length
    // Near the top of the ratings, being the underdog now and then is not the story.
    if (games.length < 3 || (usualPlace(person) && !all)) return null
    const expected = Math.round(expectedWins(games))
    return {
      value: games.length,
      games,
      tell: () => ({
        card: {
          before: period.open(`You were the underdog in${all ? ' all' : ''}`),
          big: count(games.length, 'game'),
          after: 'that you won.',
          end: `Going by the ratings, you should have won ${expected || 'none'} of them.`,
        },
        poster: {
          big: String(games.length),
          after: all ? 'wins, all as the underdog' : 'wins as the underdog',
          end: `Going by the ratings, it should have been ${expected}`,
        },
        art: { kind: 'tally', won: games.length, expected },
      }),
    }
  },
}

const place: Fact = {
  id: 'place',
  home: 'rating',
  says: ['rating'],
  measure: (person, period) => {
    const top = usualPlace(person)
    if (!top) return null
    return {
      value: -top.place,
      games: [],
      tell: () => ({
        card: { before: finished(period), big: nth(top.place), after: 'in the ratings.' },
        poster: { big: nth(top.place), after: 'in the ratings' },
        art: { kind: 'places', places: [{ place: top.place, label: person.name }] },
      }),
    }
  },
}

const busiestDay: Fact = {
  id: 'busiest day',
  home: 'moment',
  atBest: 3,
  says: [],
  measure: (person, period) => {
    const [day, games] = groupBy(person.games, (game) => (game.day ? [game.day] : []))[0] ?? []
    if (!day || !games || games.length < 8) return null
    return {
      value: games.length,
      games,
      tell: ({ place, rank }) => {
        // Some days of 2021 are guesses. They still count against anyone else's record.
        if (place > 1 || day.startsWith('2021')) return null
        const [year, month, date] = day.split('-').map(Number)
        const on = new Date(year, month - 1, date).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
        return {
          card: {
            before: 'You played',
            big: count(games.length, 'game'),
            after: `on ${on}${period.allTime ? `, ${year}` : ''}.`,
            end: `That is ${rank('most games in one day')}.`,
          },
          poster: { big: String(games.length), after: 'games in one day', end: capital(rank('most')!) },
          art: { kind: 'dots', lit: games.map((game) => game.id) },
        }
      },
    }
  },
}

export const FACTS: Fact[] = [twoPlaces, streak, neverLost, climb, upset, firstYear, busiestDay, underdog, place]
