import { chemistryOf } from './chemistry'
import { dotsOf, fewAs, gameBars, ratingLine, type Art, type PosterArt } from './drawings'
import { expectedWins, FACTS, groupBy, leadsWithGain, longestStreak, ratingSay, underdogWins } from './facts'
import { different, moments, ranking, shared, type Fact, type Moment, type SmallId } from './pick'
import { and, capital, count, nth, percent, type Say } from './words'
import { storyKind, type MyGame, type Period, type Person, type Year } from './year'

/*
 * The cards of one person's story, as data. There are eight places for a card, and one with nothing to say is left
 * out: the year, partner or chemistry, opponent, two moments, the rating, all the years, and the poster. If there is
 * room, partner and chemistry are both told.
 */

export interface Card {
  id: 'year' | 'partner' | 'opponent' | 'partner and opponent' | 'chemistry' | 'moment' | 'rating' | 'since'
  say: Say
  /** None: words only. */
  art?: Art
  /** Which fact a moment or the rating tells, and how many people could say it. */
  fact?: { id: string; could: number }
}

export interface SmallFact {
  id: SmallId
  label: string
  value: string
}

export interface Poster {
  say: Say
  art: PosterArt
  small: SmallFact[]
}

export interface Story {
  name: string
  year: number
  /** Few games this year, so all but the first card are about all their years. */
  short: boolean
  cards: Card[]
  poster: Poster
  /** Everything that was remarkable, the coolest first, told or not. For the printed stories. */
  ranking: Moment[]
}

/** A fall this big gets a kind word and no number. */
const FALL = -10

/** The names that get a story, those with the most games first. */
export const storyNames = (year: Year): string[] =>
  [...year.period(false).people]
    .sort((a, b) => b.games.length - a.games.length)
    .map((person) => person.name)
    .filter((name) => storyKind(year, name))

/** Null for someone who gets none. A variant's name gives the person's. */
export function makeStory(year: Year, anyName: string, facts: Fact[] = FACTS): Story | null {
  const name = year.variants.person(anyName)
  const kind = storyKind(year, name)
  if (!kind) return null
  const short = kind === 'short'
  const period = year.period(short)
  const person = period.people.find((other) => other.name === name)!

  const all = moments(facts, person, period, year)
  const chemistry = chemistryOf(name, period)
  // "Together and never lost" with the same person would be the same card again. A streak is another story.
  const again = ({ fact, games }: Moment) => fact.says.includes('partner') && shared(games, chemistry?.games ?? []) === 1
  const told = different(all.filter((moment) => moment.fact.home === 'moment' && !again(moment)), 2)
  const rival = opponentOf(person)

  const cards = [
    yearCard(year, name),
    ...peopleCards(person, period, rival, told, chemistry),
    ...told.map((moment): Card => ({ id: 'moment', say: moment.card, art: moment.art, fact: idOf(moment) })),
    ratingCard(person, period, all),
    short ? null : sinceCard(person, year),
  ].filter((card) => card !== null)

  return {
    name,
    year: year.year,
    short,
    // The poster is the eighth.
    cards: cards.length > 7 ? cards.filter((card) => card.id !== 'partner') : cards,
    poster: makePoster(person, period, rival, all),
    ranking: all,
  }
}

const idOf = ({ fact, could }: Moment) => ({ id: fact.id, could })
const daysOf = (games: MyGame[]) => new Set(games.flatMap((game) => game.day ?? [])).size

function yearCard(year: Year, name: string): Card {
  const period = year.period(false)
  const person = period.people.find((other) => other.name === name)!
  const { games } = person
  const others = period.people.filter((other) => other !== person).map((other) => other.games.length)
  const place = others.filter((n) => n > games.length).length + 1
  const rank = ranking(period, place, others.includes(games.length), false, 5)('most')
  const days = daysOf(games)
  const few = fewAs(person).map((as) => `You played ${as.length} of them ${as[0].how}.`)
  return {
    id: 'year',
    say: {
      before: `${name}, your ${year.year}`,
      big: count(games.length, 'game'),
      after: games.length === 1 ? undefined : days > 1 ? `Over ${days} days` : 'All in one day',
      end: few.join(' ') || undefined,
      punchline: rank ? capital(rank) : undefined,
    },
    art: dotsOf(period, games),
  }
}

interface Rival {
  names: string[]
  games: MyGame[]
  toughest: boolean
}

/**
 * Who they did worse against than the ratings expected, else who they faced most. Never someone they never beat, and for
 * who they faced most, no one they beat in less than a third of the games: the card would only say how often they lost.
 */
function opponentOf(person: Person): Rival | null {
  const faced = groupBy(person.games, (game) => game.against)
  const short = (games: MyGame[]) => expectedWins(games) - winsOf(games)
  const [toughest] = faced.filter(([, games]) => games.length >= 5 && short(games) >= 1).sort((a, b) => short(b[1]) - short(a[1]))
  if (toughest) return winsOf(toughest[1]) > 0 ? { names: [toughest[0]], games: toughest[1], toughest: true } : null
  const most = biggest(faced)
  const beaten = most?.names.every((name) => {
    const games = person.games.filter((game) => game.against.includes(name))
    return winsOf(games) > 0 && winsOf(games) >= games.length / 3
  })
  return most && beaten ? { ...most, toughest: false } : null
}

const winsOf = (games: MyGame[]) => games.filter((game) => game.won).length

/** The biggest group, or two that are equally big. From three games, and three equals are nothing to tell. */
function biggest(groups: [string, MyGame[]][]): { names: string[]; games: MyGame[] } | null {
  const top = groups.filter(([, games]) => games.length === groups[0][1].length)
  if (top.length > 2 || groups[0][1].length < 3) return null
  return { names: top.map(([name]) => name), games: top[0][1] }
}

function peopleCards(person: Person, period: Period, rival: Rival | null, told: Moment[], chemistry: ReturnType<typeof chemistryOf>): Card[] {
  const partner = biggest(groupBy(person.games, (game) => [game.partner]))
  const cards: Card[] = []
  // The one they played most with may be the one they are paired with, and "14 games with Losha" is no news beside
  // "14 games with Losha and never lost" either.
  const paired = chemistry !== null && !!partner?.names.includes(chemistry.partner)
  const known = paired || told.some(({ fact, games }) => fact.says.includes('partner') && shared(games, partner?.games ?? []) === 1)
  const both = !paired && rival !== null && partner?.names.length === 1 && partner.names[0] === and(rival.names)
  if (partner && both) {
    const [together, against] = [partner.games.length, rival!.games.length]
    cards.push({
      id: 'partner and opponent',
      say: {
        before: period.open(`You and ${partner.names[0]} played`),
        big: count(together + against, 'game'),
        after: `${together} on the same team, ${against} against each other.`,
      },
    })
  } else if (partner && !known) {
    const together = partner.games.length
    cards.push({
      id: 'partner',
      say: {
        before: period.open('You teamed up most with'),
        big: and(partner.names),
        after: `${count(together, 'game')} ${partner.names.length > 1 ? 'with each' : 'together'}.`,
      },
    })
  }
  if (chemistry) {
    const { games, won, expected } = chemistry
    cards.push({
      id: 'chemistry',
      say: {
        before: period.open(`You and ${chemistry.partner} won`),
        big: percent(won / games.length),
        after: `of your ${games.length} games together.`,
        end: `Going by the ratings, it should have been ${percent(expected / games.length)}.`,
      },
    })
  }
  if (rival && !both) {
    const [won, against] = [winsOf(rival.games), rival.games.length]
    const record = `You won ${won} of ${against}.`
    cards.push({
      id: 'opponent',
      say: {
        before: period.open(rival.toughest ? 'Your toughest opponent' : 'You faced most'),
        big: and(rival.names),
        after: !rival.toughest && rival.names.length > 1 ? `${count(against, 'game')} against each.` : record,
        end: rival.toughest ? `Going by the ratings, it should have been ${Math.round(expectedWins(rival.games))}.` : undefined,
      },
    })
  }
  return cards
}

function ratingCard(person: Person, period: Period, all: Moment[]): Card | null {
  const { climb, rating } = person
  const best = all.find((moment) => moment.fact.home === 'rating')
  // Under ten games there is no line, but there may be a place.
  if (rating === null) return best ? { id: 'rating', say: best.card, fact: idOf(best) } : null
  const fell = !!climb && climb.gain <= FALL
  return {
    id: 'rating',
    say: best?.card ?? ratingSay(person, period, fell ? { late: `You’ll get them in ${period.year + 1}.` } : {}),
    art: ratingLine(person, period, leadsWithGain(person) ? 'gain' : 'rating'),
    fact: best && idOf(best),
  }
}

function sinceCard(person: Person, year: Year): Card | null {
  const first = year.firstYear(person.name)
  if (first === null || year.year - first < 2 || (person.climb && person.climb.gain <= FALL)) return null
  const period = year.period(true)
  const always = period.people.find((other) => other.name === person.name)!
  return {
    id: 'since',
    say: { before: `Since ${first}`, big: count(always.games.length, 'game'), after: count(winsOf(always.games), 'win') },
    art: always.usual.length > 1 ? ratingLine(always, period) : undefined,
  }
}

function makePoster(person: Person, period: Period, rival: Rival | null, all: Moment[]): Poster {
  const { games, usual } = person
  const [coolest] = all
  const partner = biggest(groupBy(games, (game) => [game.partner]))
  const top = person.places.find((place) => place.how === null)
  const run = longestStreak(usual).length
  const days = daysOf(games)
  const teammates = new Set(games.map((game) => game.partner)).size
  const small: (SmallFact | false | null)[] = [
    { id: 'games', label: period.allTime ? `Games ${period.when}` : 'Games', value: String(games.length) },
    partner && { id: 'partner', label: 'Most with', value: and(partner.names) },
    rival && and(rival.names) !== and(partner?.names ?? []) && { id: 'opponent', label: rival.toughest ? 'Toughest opponent' : 'Faced most', value: and(rival.names) },
    top !== undefined && { id: 'rating', label: 'Rating', value: `${Math.round(usual.at(-1)!.rating)}, ${nth(top.place)}` },
    all.some((moment) => moment.fact.id === 'underdog') && { id: 'underdog', label: 'Underdog wins', value: String(underdogWins(games).length) },
    run >= 3 && { id: 'streak', label: 'Longest streak', value: count(run, 'win') },
    days > 1 && { id: 'days', label: 'Days', value: String(days) },
    teammates > 1 && { id: 'teammates', label: 'Teammates', value: String(teammates) },
  ]
  const said: SmallId[] = coolest ? coolest.fact.says : ['games']
  const told = small.filter((fact) => fact !== false && fact !== null).filter((fact) => !said.includes(fact.id))
  return {
    say: coolest?.poster ?? { big: String(games.length), after: `games ${period.when}` },
    art: coolest?.posterArt ?? gameBars(person, coolest?.games ?? games.filter((game) => game.won)),
    // In two columns, so four or two.
    small: told.slice(0, told.length < 4 ? 2 : 4),
  }
}
