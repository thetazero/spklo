import { describe, expect, it } from 'vitest'
import { makeVariants, type Variant } from '../data/variants'
import { historyOf, rowsOf, type Played } from '../engine/testRows'
import { different, moments, shared, type Fact, type Moment } from './pick'
import { savedHistory, yearOf as makeYearOf } from './saved'
import { makeStory, storyNames, type Story } from './story'
import { article, nth, percent, spoken } from './words'
import { posterLines } from './text'
import { makeYear, type MyGame, type Period, type Person, type Year } from './year'

const saved = savedHistory()
const yearOf = (() => {
  const years = new Map<number, Year>()
  return (year: number) => {
    if (!years.has(year)) years.set(year, makeYearOf(saved.history, saved.variants, year))
    return years.get(year)!
  }
})()
const story = (name: string, year = 2026) => makeStory(yearOf(year), name)!
const facts = (s: Story) => s.cards.flatMap((card) => (card.id === 'moment' ? card.fact!.id : []))
const said = (s: Story, id: string) => s.cards.filter((card) => card.id === id).map((card) => spoken(card.say))

/** A game of A and B against C and D and so on, with made-up ratings. */
const game = (played: string | null, win: string, lose: string): Played => ({ played, win: win.split(' '), lose: lose.split(' ') })
const repeat = (n: number, make: (i: number) => Played) => Array.from({ length: n }, (_, i) => make(i))

describe('the real games', () => {
  it('tells 14 in a row and 14-0 once to Losha, who won 7 of them with Thomas, and not to Thomas', () => {
    const losha = story('Losha')
    const [streak, pair] = ['streak', 'never lost'].map((id) => losha.ranking.find((m) => m.fact.id === id)!)
    expect(shared(streak.games, pair.games)).toBe(0.5)
    expect(facts(losha)).toEqual(['streak', 'upset'])
    expect(facts(story('Thomas Damiani'))).toEqual(['never lost', 'streak'])
  })

  it('gives Katie the 18% win and the 15 wins as the underdog', () => {
    const katie = story('Katie')
    expect(said(katie, 'moment')).toEqual([
      'You and Losha had an 18% chance of beating Neel and Grace. You won. That is the biggest upset of anyone in 2026.',
      'You were the underdog in 15 games that you won. Going by the ratings, you should have won 5 of them.',
    ])
    expect(spoken(katie.poster.say)).toBe('Biggest upset of 2026 Katie and Losha had an 18% chance against Neel and Grace')
    expect(said(katie, 'rating')).toEqual(['Your rating over 2026 288 You’ll get them in 2027.'])
  })

  it('gives Neel both places', () => {
    expect(story('Neel').poster.say).toEqual({ big: '2nd and 3rd', after: 'in the ratings' })
    expect(facts(story('Neel'))).not.toContain('underdog')
  })

  it('says it when every win was one as the underdog, even in the top 10', () => {
    expect(said(story('Rajun'), 'moment')).toContain(
      'You were the underdog in all 4 games that you won. Going by the ratings, you should have won 1 of them.')
  })

  it('leads the biggest climb with the two ends of the line', () => {
    const { poster, cards } = story('Gaurav')
    expect(poster.say).toEqual({ big: '460 → 701', after: 'The biggest climb of anyone in 2026' })
    expect(cards.find((card) => card.id === 'rating')!.say)
      .toEqual({ before: 'Your rating over 2026', big: '701', after: '7th overall', punchline: 'The biggest climb of anyone in 2026' })
  })

  it('has a kind line under every rating line that ends lower, but for the top 10', () => {
    for (const number of [2021, 2025, 2026]) {
      for (const name of storyNames(yearOf(number))) {
        const { cards } = story(name, number)
        const { say, art } = cards.find((card) => card.id === 'rating')!
        if (art?.kind !== 'line') throw new Error(`${name} has no line`)
        const [first, last] = [art.points[0], art.points.at(-1)!].map((point) => Math.round(point.rating))
        const top = yearOf(number).period(false).people.find((person) => person.name === name)!.places.some((place) => place.how === null)
        expect(say.late === `You’ll get them in ${number + 1}.`, `${name} ${number}`).toBe(last < first && !top)
      }
    }
    for (const name of ['Katie', 'Kenji', 'Alejandro']) expect(said(story(name), 'rating')[0]).toMatch(/You’ll get them in 2027\.$/)
  })

  it('leads a poster only with a climb that is bigger than what the rating is uncertain by', () => {
    const { people } = yearOf(2026).period(false)
    const climbers = people.filter(({ climb }) => climb && climb.gain > 0)
    expect(climbers.length).toBeGreaterThan(4)
    for (const { name, climb, uncertain } of climbers) {
      expect(story(name).ranking.some((m) => m.fact.id === 'climb') && climb!.gain <= uncertain, name).toBe(false)
    }
    // The same climb with a rating that is less, and then more certain.
    const year = (stdev: number) => {
      const history = historyOf(saved.history.rows)
      history.getEloStdev = () => stdev
      history.until = () => history
      return makeStory(makeYear({ history, variants: makeVariants(saved.variants), year: 2026 }), 'Gaurav')!
    }
    expect(year(240).poster.say.big).toBe('460 → 701')
    expect(year(241).poster.say.big).not.toContain('→')
    expect(spoken(year(241).cards.find((card) => card.id === 'rating')!.say)).not.toContain('climb')
  })

  it('counts no first year as a climb', () => {
    expect(yearOf(2026).period(false).people.filter((person) => person.newcomer && person.climb)).toEqual([])
    expect(yearOf(2026).period(true).people.filter((person) => person.climb)).toEqual([])
  })

  it('opens a variant’s link as the person’s, and gives nothing to someone with too few games', () => {
    expect(story('LoshaLeft').name).toBe('Losha')
    expect(makeStory(yearOf(2026), 'Polina')).toBeNull()
    expect(makeStory(yearOf(2026), 'Nobody')).toBeNull()
    expect(makeStory(yearOf(2024), 'Losha')).toBeNull()
  })

  it('has no hindsight: a game changes no rating from before it', () => {
    const usual = (rows: typeof saved.history.rows) => makeYearOf(historyOf(rows), saved.variants, 2026).period(true).people.find((person) => person.name === 'Losha')!.usual
    const [then, now] = [usual(saved.history.rows.slice(0, -60)), usual(saved.history.rows)]
    expect(then.length).toBeGreaterThan(250)
    // The last one is the rating with everything known by then.
    expect(now.slice(0, then.length - 1)).toEqual(then.slice(0, -1))
  })

  it('ends on the rating of the players page', () => {
    for (const { name, rating } of yearOf(2026).period(false).people) {
      if (rating !== null) expect(rating, name).toBe(Math.round(saved.history.getElo(name)))
    }
  })

  it('stays the same when later years are played', () => {
    const later = repeat(12, () => game('2027-02-01', 'Kenji Grace', 'Losha Neel'))
    const after = makeYearOf(historyOf([...saved.history.rows, ...rowsOf(later)]), saved.variants, 2026)
    for (const name of storyNames(yearOf(2026))) {
      const [a, b] = [story(name), makeStory(after, name)!]
      expect(b.cards.map((card) => card.say)).toEqual(a.cards.map((card) => card.say))
      expect(b.poster.say).toEqual(a.poster.say)
      expect(b.poster.small).toEqual(a.poster.small)
    }
  })
})

describe('the drawings', () => {
  const art = (name: string, id: string, year = 2026) => story(name, year).cards.find((card) => card.id === id || card.fact?.id === id)!.art!

  it('puts the big number of the rating card at the end of its line, for everyone', () => {
    for (const number of [2021, 2025, 2026]) {
      for (const name of storyNames(yearOf(number))) {
        const { say, art } = story(name, number).cards.find((card) => card.id === 'rating')!
        if (art?.kind !== 'line') throw new Error(`${name} has no line`)
        const [first, last] = [art.points[0], art.points.at(-1)!].map((point) => Math.round(point.rating))
        expect(say.big, name).toBe(art.counts === 'gain' ? `+${last - first}` : `${last}`)
      }
    }
  })

  it('shows 14 games won together as 14 bars that all go up', () => {
    const together = art('Thomas Damiani', 'never lost')
    expect(together).toEqual(story('Thomas Damiani').poster.art)
    expect(together.kind === 'bars' && together.bars.filter((bar) => bar.lit).map((bar) => bar.up)).toEqual(Array(14).fill(true))
  })

  it('shows the busiest day beside those of the other two in the top three', () => {
    const { art: top } = story('Sophia').poster
    expect(art('Sophia', 'busiest day')).toEqual(top)
    // Neel's 16 include the games played injured.
    expect(top).toEqual({ kind: 'chart', bars: [
      { size: 1, lit: true, over: '18', under: 'Sophia' },
      { size: 17 / 18, lit: false, over: '17', under: 'Losha' },
      { size: 16 / 18, lit: false, over: '16', under: 'Neel' },
    ] })
  })

  it('puts the person first among those tied for the busiest day', () => {
    const names = ['Losha', 'Yonah', 'Sophia', 'Katie']
    for (const name of names) {
      const top = art(name, 'busiest day', 2025)
      if (top?.kind !== 'chart') throw new Error('no chart')
      expect(top.bars.map(({ over, lit }) => [over, lit])).toEqual([['11', true], ['11', false], ['11', false]])
      expect(top.bars[0].under).toBe(name)
      expect(names).toEqual(expect.arrayContaining(top.bars.map((bar) => bar.under)))
    }
  })

  it('has a podium for the first three places, and everyone’s ratings, with a number on their own, for a lower one', () => {
    const steps = (name: string, year?: number) => {
      const { art } = story(name, year).poster
      return art.kind === 'podium' ? art.steps.map(({ label, lit }) => (lit ? `[${label}]` : label)) : null
    }
    expect(steps('Neel')).toEqual(['Axel', '[Neel]', '[Neel (injured)]'])
    expect(steps('Axel')).toEqual(['[Axel]', 'Neel', 'Neel (injured)'])
    expect(steps('Axel', 2021)?.[0]).toBe('[Axel]')
    const nate = story('Nate').poster.art
    if (nate.kind !== 'chart') throw new Error('no chart')
    expect(nate.bars.length).toBeGreaterThan(30)
    expect(nate.bars.flatMap(({ over }, i) => (over ? [[i, over]] : []))).toEqual([[3, expect.stringMatching(/^7\d\d$/)]])
    expect(nate.bars.filter((bar) => bar.lit)).toHaveLength(1)
  })

  it('has this year’s part of the line since the first game', () => {
    expect(art('Losha', 'since')).toMatchObject({ kind: 'line', year: 2026, games: 353, second: { how: 'left-handed', points: { length: 21 } }, counts: undefined })
    expect(art('Neel', 'since')).toMatchObject({ games: 210, second: { how: 'injured', points: { length: 10 } } })
    expect(art('Simon', 'since')).toMatchObject({ second: undefined })
    expect(said(story('Losha'), 'since')).toEqual(['Since 2021 353 games 209 wins'])
  })
})

describe('ranking', () => {
  const mine = (...ids: number[]) => ids.map((id) => ({ id }) as MyGame)
  const people = ['A', 'B', 'C', 'D'].map((name) => ({ name, games: [], usual: [], places: [], rating: null, uncertain: 0, fell: false, climb: null, newcomer: false }) as Person)
  const period = { year: 2026, allTime: false, when: 'in 2026', people } as unknown as Period
  const year = { before: [], period: () => ({ ...period, allTime: true }) } as unknown as Year
  const fact = (id: string, values: Record<string, [number, MyGame[]]>, more: Partial<Fact> = {}): Fact => ({
    id, home: 'moment', says: [], ...more,
    measure: ({ name }) => values[name] && {
      value: values[name][0],
      games: values[name][1],
      tell: ({ rank }) => ({ card: { big: rank('longest') ?? 'none' }, poster: { big: id } }),
    },
  })
  const of = (list: Fact[], name = 'A') => moments(list, people.find((p) => p.name === name)!, period, year)

  it('counts who could say it, ties included, and words the tie', () => {
    const f = fact('x', { A: [5, mine(1)], B: [5, mine(2)], C: [9, mine(3)], D: [1, mine(4)] })
    expect(of([f])[0]).toMatchObject({ could: 3, ever: false, card: { big: 'tied for the 2nd longest of anyone in 2026' } })
    expect(of([f], 'C')[0]).toMatchObject({ could: 1, ever: true, card: { big: 'the longest ever' } })
    expect(of([f], 'D')[0].card.big).toBe('none')
  })

  it('takes partners in the same games for a tie only where they did not do it together', () => {
    const both: Record<string, [number, MyGame[]]> = { A: [5, mine(1)], B: [5, mine(1)] }
    expect(of([fact('x', both, { asPair: true })])[0]).toMatchObject({ could: 2, card: { big: 'the longest ever' } })
    expect(of([fact('x', both)])[0].card.big).toBe('tied for the longest ever')
  })

  it('puts the rarer first, then a record, then the order of the list', () => {
    const common = fact('common', { A: [1, mine(1)], B: [1, mine(2)] })
    const first = fact('first', { A: [1, []] }, { home: 'rating' })
    const second = fact('second', { A: [1, []] }, { home: 'rating' })
    const record = fact('record', { A: [1, mine(4)] })
    const dull = fact('dull', { A: [1, mine(5)] }, { atBest: 3 })
    expect(of([dull, common, first, second, record]).map((m) => m.fact.id)).toEqual(['record', 'first', 'second', 'common', 'dull'])
  })

  it('takes a shared third of the bigger one for the same story', () => {
    const moment = (...ids: number[]) => ({ games: mine(...ids) }) as Moment
    const [streak, third, less, none] = [moment(1, 2, 3, 4, 5, 6), moment(1, 2), moment(6), moment()]
    expect(different([streak, third, less], 2)).toEqual([streak, less])
    expect(different([none, streak, third, none], 3)).toEqual([none, streak, none])
  })
})

describe('made-up cases', () => {
  const at = (games: Played[], name = 'A', year = 2026, variants: Variant[] = []) => makeStory(makeYearOf(historyOf(rowsOf(games)), variants, year), name)

  it('has no opponent card about someone never beaten', () => {
    const s = at(repeat(12, (i) => game(`2026-05-0${1 + (i % 3)}`, 'C D', i % 2 ? 'A B' : 'A E')))!
    expect(s.cards.map((card) => card.id)).not.toContain('opponent')
    expect(s.poster.say).toEqual({ big: '12', after: 'games in 2026' })
  })

  it('names who they faced most only from a third of the games won', () => {
    // C is on the other side in all ten, each time with someone else, and going by the ratings A wins 3 or 4.
    const against = (wins: number) => repeat(10, (i) => {
      const [mine, theirs] = [`A ${'BE'[i % 2]}`, `C ${'DFGH'[i % 4]}`]
      return i >= 10 - wins ? { ...game('2026-05-01', mine, theirs), chance: 0.35 } : { ...game('2026-05-01', theirs, mine), chance: 0.65 }
    })
    const told = (wins: number) => {
      const s = at(against(wins))!
      return [said(s, 'opponent').join(), s.poster.small.find((fact) => fact.id === 'opponent')?.value]
    }
    expect(told(3)).toEqual(['', undefined])
    expect(told(4)).toEqual(['You faced most C You won 4 of 10.', 'C'])
    const rajun = story('Rajun')
    expect(rajun.cards.map((card) => card.id)).not.toContain('opponent')
    expect(rajun.poster.small.map((fact) => fact.id)).not.toContain('opponent')
    // The toughest opponent has the ratings' word for it, and stays.
    expect(said(story('Losha'), 'opponent')).toEqual(['Your toughest opponent Gaurav You won 6 of 19. Going by the ratings, it should have been 11.'])
    expect(said(story('Simon'), 'opponent')[0]).toContain('You won 2 of 7.')
  })

  it('names two equal partners and drops three', () => {
    const with2 = repeat(10, (i) => game('2026-05-01', `A ${'BE'[i % 2]}`, 'C D'))
    expect(said(at(with2)!, 'partner')).toEqual(['You teamed up most with B and E 5 games with each.'])
    const with3 = repeat(12, (i) => game('2026-05-01', `A ${'BEF'[i % 3]}`, 'C D'))
    expect(said(at(with3)!, 'partner')).toEqual([])
  })

  it('does not repeat the partner beside never having lost with them', () => {
    const s = at(repeat(15, (i) => (i % 3 ? game('2026-05-01', 'A B', 'C D') : game('2026-05-01', 'C D', 'A E'))))!
    expect(s.cards.map((card) => card.id)).not.toContain('partner')
    expect(said(s, 'moment')).toContain('You and B played 10 games together and never lost.')
  })

  it('counts games without a date for all the years but for no year, nor a first one', () => {
    const undated = repeat(20, () => game(null, 'A B', 'C D'))
    const dated = repeat(10, (i) => game('2026-05-01', i % 2 ? 'A B' : 'C D', i % 2 ? 'C D' : 'A B'))
    const s = at([...undated, ...dated])!
    expect(said(s, 'year')[0]).toContain('10 games')
    expect(s.cards.map((card) => card.id)).not.toContain('since')
    expect(s.ranking.map((m) => m.fact.id)).not.toContain('first year')
    const short = at([...undated, ...undated, ...dated.slice(0, 3)])!
    expect(short.short).toBe(true)
    expect(said(short, 'moment')[0]).toMatch(/^In all these years, you /)
  })

  it('leaves a variant out of the rating and the streak, and counts it for the rest', () => {
    const games = repeat(20, (i) => game('2026-05-01', i % 2 ? 'A B' : 'Aleft B', i % 4 < 2 ? 'C D' : 'E F'))
    const s = at(games, 'A', 2026, [{ name: 'Aleft', of: 'A', as: 'left-handed' }])!
    expect(said(s, 'year')[0]).toContain('20 games')
    expect(s.ranking.find((m) => m.fact.id === 'streak')!.games).toHaveLength(10)
    expect(s.cards.find((card) => card.id === 'rating')!.art).toMatchObject({ games: 20, second: { how: 'left-handed', points: { length: 11 } } })
  })

  it('counts in words', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 111].map(nth)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '111th'])
    expect(['8%', '11%', '18%', '21%', '1%'].map(article)).toEqual(['an', 'an', 'an', 'a', 'a'])
    expect(percent(0.001)).toBe('1%')
  })
})

/** What no story may say, whoever it is about. */
function check(s: Story, year: Year) {
  const cards = s.cards.map((card) => spoken(card.say))
  // How rare it is, and nothing else, is the punchline.
  for (const { say } of s.cards) {
    expect(spoken({ ...say, punchline: undefined })).not.toMatch(/of anyone|\bever\b/)
    if (say.punchline) expect(say.punchline).toMatch(/of anyone|\bever\b/)
  }
  // A record that the card of the headline tells is on the poster as well.
  if (s.ranking[0]?.card.punchline) expect(spoken(s.poster.say)).toMatch(/\b(most|longest|[Bb]iggest)\b.*(\bin \d|\bof \d|ever)/)
  const all = [...cards, spoken(s.poster.say), ...s.poster.small.map((fact) => `${fact.label} ${fact.value}`)]
  const where = `${s.name} ${s.year}: ${all.join(' | ')}`
  expect(s.cards.length, where).toBeLessThanOrEqual(7)
  expect(new Set(cards).size, where).toBe(cards.length)
  for (const text of all) {
    expect(text, where).not.toMatch(/NaN|undefined|null|Infinity|worst|\s\s|\.\.|(^|\s)-\d|\+-/)
    expect(text.replaceAll('never lost', ''), where).not.toMatch(/\blos[et]/i)
    expect(text, where).not.toMatch(/\b1 (games|days|people|wins)\b/)
    // No place below the 10th.
    expect(text, where).not.toMatch(/\b(1[1-9]|[2-9]\d|\d{3,})(st|nd|rd|th)\b/)
    if (/of anyone/.test(text)) expect(text, where).toContain(`of anyone in ${s.year}`)
  }
  const person = year.period(s.short).people.find((other) => other.name === s.name)!
  const top = person.places.some((place) => place.how === null)
  if (!top) expect([spoken(s.poster.say), ...s.poster.small.map((fact) => fact.label)].join(), where).not.toMatch(/Rating|→/)
  expect(s.poster.small.length, where).toBeGreaterThanOrEqual(2)
  expect(s.poster.small.length, where).toBeLessThanOrEqual(4)
  // On one line, or for a record in words on up to three.
  if (posterLines(s.poster.say.big).length > 1) expect(s.poster.say.big, where).toMatch(/^(Biggest upset|Tied for the biggest upset) (of \d{4}|ever)$/)
  const [a, b] = s.ranking.filter((m) => s.cards.some((card) => card.id === 'moment' && card.say === m.card))
  if (a && b) expect(shared(a.games, b.games), where).toBeLessThan(1 / 3)
}

describe('every sentence', () => {
  it('is fit to send, for all years of the real games', () => {
    for (const number of [2021, 2025, 2026]) {
      const year = yearOf(number)
      const names = storyNames(year)
      expect(names.length).toBeGreaterThan(4)
      for (const name of names) check(makeStory(year, name)!, year)
    }
  })

  it('is fit to send, for a hundred made-up leagues', () => {
    let seed = 1
    // Mulberry32: the same leagues every time.
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    let stories = 0
    for (let league = 0; league < 100; league++) {
      const people = Array.from({ length: 4 + Math.floor(random() * 12) }, (_, i) => ({ name: `P${i}`, skill: random() * 6 * random() }))
      const variants: Variant[] = [{ name: 'P0left', of: 'P0', as: 'left-handed' }]
      const start = 2020 + Math.floor(random() * 7)
      const total = 15 + Math.floor(random() * 90)
      const games = Array.from({ length: total }, (_, i): Played => {
        const [a, b, c, d] = people.map((p) => ({ p, at: random() / (1 + people.indexOf(p) / 4) })).sort((x, y) => y.at - x.at).map(({ p }) => p)
        const chance = 1 / (1 + Math.exp(c.skill + d.skill - a.skill - b.skill))
        const wins = random() < chance
        const label = ({ name }: { name: string }) => (name === 'P0' && random() < 0.3 ? 'P0left' : name)
        const [one, two] = [[label(a), label(b)], [label(c), label(d)]]
        const year = start + Math.floor((i / total) * (2027 - start))
        const day = `${year}-${String(1 + Math.floor((i / total) * 12)).padStart(2, '0')}-0${1 + Math.floor(random() * 2)}`
        const expected = wins ? chance : 1 - chance
        return { played: league % 5 === 0 && i < total / 4 ? null : day, win: wins ? one : two, lose: wins ? two : one, chance: expected, points: 40 * (1 - expected) }
      })
      // As the server has them: undated first, then by day.
      games.sort((a, b) => (a.played ?? '').localeCompare(b.played ?? ''))
      const history = historyOf(rowsOf(games))
      for (const number of [2025, 2026]) {
        const year = makeYear({ history, variants: makeVariants(variants), year: number })
        for (const name of storyNames(year)) {
          check(makeStory(year, name)!, year)
          stories++
        }
      }
    }
    expect(stories).toBeGreaterThan(500)
  }, 60_000)
})
