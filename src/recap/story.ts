import { expectedWins, FACTS, groupBy, longestStreak, underdogWins } from './facts'
import { different, moments, ranking, shared, type Art, type Fact, type Moment, type SmallId } from './pick'
import { and, count, nth, type Say } from './words'
import { storyKind, type MyGame, type Period, type Person, type Year } from './year'

/*
 * The cards of one person's story, as data. There are eight places for a card, and one with nothing to say is left
 * out: the year, partner, opponent, two moments, the rating, all the years, and the poster.
 */

export interface Card {
  id: 'year' | 'partner' | 'opponent' | 'partner and opponent' | 'moment' | 'rating' | 'since'
  say: Say
  /** Null: words only. */
  art: Art | null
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
  art: Art
  small: SmallFact[]
}

export interface Story {
  name: string
  year: number
  /** False until the year has ended: the cards then say "so far". */
  over: boolean
  /** Few games this year, so all but the first card are about all their years. */
  short: boolean
  /** The group's games in the period, in the order played: what 'dots' lights up. */
  games: number[]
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
  const told = different(all.filter((moment) => moment.fact.home === 'moment'), 2)
  const rival = opponentOf(person)

  const cards = [
    yearCard(year, name),
    ...peopleCards(person, period, rival, told),
    ...told.map((moment): Card => ({ id: 'moment', say: moment.card, art: moment.art, fact: idOf(moment) })),
    ratingCard(person, period, year, all),
    short ? null : sinceCard(person, year),
  ].filter((card) => card !== null)

  return {
    name,
    year: year.year,
    over: year.over,
    short,
    games: period.ids,
    cards,
    poster: makePoster(person, period, rival, all),
    ranking: all,
  }
}

const idOf = ({ fact, could }: Moment) => ({ id: fact.id, could })
const daysOf = (games: MyGame[]) => new Set(games.flatMap((game) => game.day ?? [])).size

function yearCard(year: Year, name: string): Card {
  const period = year.period(false)
  const { games } = period.people.find((person) => person.name === name)!
  const others = period.people.filter((person) => person.name !== name).map((person) => person.games.length)
  const place = others.filter((n) => n > games.length).length + 1
  const rank = ranking(period, place, others.includes(games.length), false, 5)('most')
  const days = `on ${count(daysOf(games), 'day')}`
  return {
    id: 'year',
    say: {
      before: 'You played',
      big: count(games.length, 'game'),
      after: rank ? `${days}.` : `${days} ${period.when}.`,
      end: rank ? `That is ${rank}.` : undefined,
    },
    art: { kind: 'dots', lit: games.map((game) => game.id) },
  }
}

interface Rival {
  names: string[]
  games: MyGame[]
  toughest: boolean
}

/** Who they did worse against than the ratings expected, else who they faced most. Never someone they never beat. */
function opponentOf(person: Person): Rival | null {
  const faced = groupBy(person.games, (game) => game.against)
  const short = (games: MyGame[]) => expectedWins(games) - winsOf(games)
  const [toughest] = faced.filter(([, games]) => games.length >= 5 && short(games) >= 1).sort((a, b) => short(b[1]) - short(a[1]))
  if (toughest) return winsOf(toughest[1]) > 0 ? { names: [toughest[0]], games: toughest[1], toughest: true } : null
  const most = biggest(faced)
  return most && winsOf(most.games) > 0 ? { ...most, toughest: false } : null
}

const winsOf = (games: MyGame[]) => games.filter((game) => game.won).length

/** The biggest group, or two that are equally big. From three games, and three equals are nothing to tell. */
function biggest(groups: [string, MyGame[]][]): { names: string[]; games: MyGame[] } | null {
  const top = groups.filter(([, games]) => games.length === groups[0][1].length)
  if (top.length > 2 || groups[0][1].length < 3) return null
  return { names: top.map(([name]) => name), games: top[0][1] }
}

function peopleCards(person: Person, period: Period, rival: Rival | null, told: Moment[]): Card[] {
  const partner = biggest(groupBy(person.games, (game) => [game.partner]))
  const cards: Card[] = []
  if (partner && rival && and(partner.names) === and(rival.names) && partner.names.length === 1) {
    const [together, against] = [partner.games.length, rival.games.length]
    return [{
      id: 'partner and opponent',
      say: {
        before: period.open(`You and ${partner.names[0]} played`),
        big: count(together + against, 'game'),
        after: `${together} on the same team, ${against} against each other.`,
      },
      art: { kind: 'people', names: partner.names, together, against },
    }]
  }
  // "14 games with Losha" is no news beside "14 games with Losha and never lost".
  if (partner && !told.some(({ fact, games }) => fact.says.includes('partner') && shared(games, partner.games) === 1)) {
    const together = partner.games.length
    cards.push({
      id: 'partner',
      say: {
        before: period.open('You played most with'),
        big: and(partner.names),
        after: `${count(together, 'game')} ${partner.names.length > 1 ? 'with each' : 'together'}.`,
      },
      art: { kind: 'people', names: partner.names, together, against: 0 },
    })
  }
  if (rival) {
    const [won, against] = [winsOf(rival.games), rival.games.length]
    const record = `You won ${won} of ${against}.`
    cards.push({
      id: 'opponent',
      say: {
        before: period.open(rival.toughest ? 'Your toughest opponent' : 'You faced most'),
        big: and(rival.names),
        after: rival.toughest
          ? `${record} Going by the ratings, it should have been ${Math.round(expectedWins(rival.games))}.`
          : rival.names.length > 1 ? `${count(against, 'game')} against each.` : record,
      },
      art: { kind: 'people', names: rival.names, together: 0, against },
    })
  }
  return cards
}

function ratingCard(person: Person, period: Period, year: Year, all: Moment[]): Card | null {
  const { climb, usual } = person
  const best = all.find((moment) => moment.fact.home === 'rating')
  // Under ten games there is no line, but there may be a place.
  if (!climb) return best ? { id: 'rating', say: best.card, art: best.art, fact: idOf(best) } : null

  const points = (games: MyGame[]) => games.map(({ id, rating }) => ({ id, rating }))
  const variants = year.variants.selves(person.name).slice(1).map((as) => person.games.filter((game) => game.as === as))
  const art: Art = {
    kind: 'line',
    from: climb.from,
    to: climb.to,
    points: points(usual),
    variants: variants.filter((games) => games.length > 1).map((games) => ({ label: games[0].labels.me, points: points(games) })),
  }
  if (best) return { id: 'rating', say: best.card, art, fact: idOf(best) }
  if (climb.gain <= FALL && period.over) return { id: 'rating', say: { big: `You’ll get them in ${year.year + 1}.` }, art }
  return { id: 'rating', say: { before: period.over ? `You finished ${year.year} with a rating of` : 'Your rating is', big: String(climb.to) }, art }
}

function sinceCard(person: Person, year: Year): Card | null {
  const first = year.firstYear(person.name)
  if (first === null || year.year - first < 2 || (person.climb && person.climb.gain <= FALL)) return null
  const { games } = year.period(true).people.find((other) => other.name === person.name)!
  const people = new Set(games.flatMap((game) => [game.partner, ...game.against])).size
  return {
    id: 'since',
    say: { before: `Since ${first} you have played`, big: count(games.length, 'game'), after: `with and against ${count(people, 'person', 'people')}.` },
    art: null,
  }
}

function makePoster(person: Person, period: Period, rival: Rival | null, all: Moment[]): Poster {
  const { games, usual } = person
  const [coolest] = all
  const partner = biggest(groupBy(games, (game) => [game.partner]))
  const top = person.places.find((place) => place.how === null)
  const run = longestStreak(usual).length
  const small: (SmallFact | false | null)[] = [
    { id: 'games', label: period.allTime ? `Games ${period.when}` : 'Games', value: String(games.length) },
    partner && { id: 'partner', label: 'Most games with', value: and(partner.names) },
    rival && and(rival.names) !== and(partner?.names ?? []) && { id: 'opponent', label: rival.toughest ? 'Toughest opponent' : 'Most games against', value: and(rival.names) },
    top !== undefined && { id: 'rating', label: 'Rating', value: `${Math.round(usual.at(-1)!.rating)}, ${nth(top.place)}` },
    all.some((moment) => moment.fact.id === 'underdog') && { id: 'underdog', label: 'Wins as the underdog', value: String(underdogWins(games).length) },
    run >= 3 && { id: 'streak', label: 'Longest winning streak', value: String(run) },
    { id: 'days', label: 'Days', value: String(daysOf(games)) },
    { id: 'teammates', label: 'Teammates', value: String(new Set(games.map((game) => game.partner)).size) },
  ]
  const said: SmallId[] = coolest ? coolest.fact.says : ['games']
  return {
    say: coolest?.poster ?? { big: String(games.length), after: `games ${period.when}` },
    art: coolest?.art ?? { kind: 'dots', lit: games.map((game) => game.id) },
    small: small.filter((fact) => fact !== false && fact !== null).filter((fact) => !said.includes(fact.id)).slice(0, 4),
  }
}
