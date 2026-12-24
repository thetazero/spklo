import { gameBars, listOf, placeArt, ratingLine, topThree } from './drawings'
import type { Fact } from './pick'
import { and, article, capital, count, dayName, nth, percent, type Say } from './words'
import type { MyGame, Period, Person } from './year'

/*
 * What can be remarkable about someone's year. To add one, answer three questions: what is the number (more is
 * cooler), which games prove it, and how is it said. The rank, ties, records and repeats are worked out in pick.ts.
 * Facts that equally many people could say are told in the order of this list. docs/wrapped.md has an example.
 */

export const usualPlace = (person: Person) => person.places.find((place) => place.how === null)

/** A rating up this much leads with that, for someone without a place to tell. */
const GAIN = 5

/**
 * The card of the rating: its number, which goes along with the line, and what there is to say about it under that. The
 * number is the rating, or the gain for someone outside the top 10. Under ten games there is no line, only a place.
 */
export function ratingSay(person: Person, period: Period, under: Pick<Say, 'after' | 'late' | 'punchline'> = {}): Say {
  const { climb: rise, places, rating } = person
  if (rating === null) return { before: `You finished ${period.year}`, big: and(places.map(({ place }) => nth(place))), after: 'in the ratings.' }
  return {
    before: `Your rating ${period.allTime ? period.when : `over ${period.year}`}`,
    big: leadsWithGain(person) ? `+${rise!.gain}` : String(rating),
    ...under,
  }
}

export const leadsWithGain = (person: Person) => !usualPlace(person) && !!person.climb && person.climb.gain >= GAIN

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
        card: ratingSay(person, period, { after: `${nth(usual.place)} overall`, late: `${capital(other.how!)}, you’re ${nth(other.place)} overall.` }),
        poster: { big, after: 'in the ratings' },
        posterArt: placeArt(period, both),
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
          card: { before: period.open('You won'), big: count(games.length, 'game'), after: 'in a row.', punchline: best ? `That is ${best}.` : undefined },
          poster: { big: String(games.length), after: 'wins in a row', end: best ? capital(best) : undefined },
          art: listOf(games),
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
        // Theirs are all above the ground.
        art: gameBars(person, games),
      }),
    }
  },
}

const climb: Fact = {
  id: 'climb',
  home: 'rating',
  says: ['rating'],
  measure: (person, period) => {
    const { climb: rise } = person
    if (!rise || rise.gain < GAIN) return null
    return {
      value: rise.gain,
      games: [],
      tell: ({ place, rank }) => {
        // Within what the rating is uncertain by, it may be no climb at all. It still stops anyone else from claiming the biggest.
        if (rise.gain <= person.uncertain) return null
        const top = usualPlace(person)
        // For those in the top 10 the place is the story, unless nobody climbed more.
        if (place > 1 && top) return null
        const best = place === 1 ? rank('biggest climb') : null
        return {
          card: ratingSay(person, period, { after: top ? `${nth(top.place)} overall` : undefined, punchline: best ? capital(best) : undefined }),
          // A rating outside the top 10 is not for others to see.
          poster: { big: best && top ? `${rise.from} → ${rise.to}` : `+${rise.gain}`, after: best ? capital(best) : `rating ${period.when}` },
          posterArt: ratingLine(person, period),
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
      tell: ({ place, rank }) => {
        const best = place === 1 ? rank('biggest upset') : null
        const pair = `${me} and ${partner}`
        return {
          card: {
            before: period.open(`${game.how ? `Playing ${game.how}, you` : 'You'} and ${partner} had ${article(chance)}`),
            big: `${chance} chance`,
            after: `of beating ${and(against)}.`,
            late: 'You won.',
            punchline: best ? `That is ${best}.` : undefined,
          },
          poster: best
            ? {
                big: capital(best.replace(/^the /, '').replace('of anyone in', 'of')),
                end: `${pair} had ${article(chance)} ${chance} chance against ${and(against)}`,
              }
            : { big: chance, after: 'chance of winning', end: `${pair} beat ${and(against)}` },
        }
      },
    }
  },
}

const firstYear: Fact = {
  id: 'first year',
  home: 'rating',
  says: ['rating'],
  measure: (person, period) => {
    const top = usualPlace(person)
    if (!top || !person.newcomer || period.allTime || person.rating === null) return null
    return {
      value: -top.place,
      games: [],
      tell: () => ({
        card: ratingSay(person, period, { after: `${nth(top.place)} overall, in your first year` }),
        poster: { big: nth(top.place), after: 'in the ratings', end: `First year: ${period.year}` },
        posterArt: placeArt(period, [top]),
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
        card: ratingSay(person, period, { after: `${nth(top.place)} overall` }),
        poster: { big: nth(top.place), after: 'in the ratings' },
        posterArt: placeArt(period, [top]),
      }),
    }
  },
}

/** Their days, the one with the most games first. */
const daysOf = (person: Person) => groupBy(person.games, (game) => (game.day ? [game.day] : []))

const busiestDay: Fact = {
  id: 'busiest day',
  home: 'moment',
  atBest: 3,
  says: [],
  measure: (person, period) => {
    const [day, games] = daysOf(person)[0] ?? []
    if (!day || !games || games.length < 8) return null
    return {
      value: games.length,
      games,
      tell: ({ place, rank }) => {
        // Some days of 2021 are guesses. They still count against anyone else's record.
        if (place > 1 || day.startsWith('2021')) return null
        const art = topThree(person, period, (other) => daysOf(other)[0]?.[1].length ?? 0)
        return {
          card: {
            before: 'You played',
            big: count(games.length, 'game'),
            after: `on ${dayName(day, 'long')}${period.allTime ? `, ${day.slice(0, 4)}` : ''}.`,
            punchline: `That is ${rank('most games in one day')}.`,
          },
          poster: { big: String(games.length), after: 'games in one day', end: capital(rank('most')!) },
          art,
          posterArt: art,
        }
      },
    }
  },
}

export const FACTS: Fact[] = [twoPlaces, streak, neverLost, climb, upset, firstYear, busiestDay, underdog, place]
