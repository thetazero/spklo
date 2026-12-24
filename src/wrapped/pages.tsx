import { useMemo } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Page } from '../components/Page'
import type { Game } from '../data/load'
import { useVariants } from '../data/variants'
import type { MatchAnalysis } from '../engine/types'
import { Card } from './Card'
import { EndCard } from './EndCard'
import { Deck } from './Deck'
import { makeStory, storyNames } from './story'
import { count } from './words'
import { makeYear, type Year } from './year'

interface Played {
  games: Game[]
  /** Of the same games, in the same order. */
  analyses: MatchAnalysis[]
}

const link = (year: number, name: string) => `/wrapped/${year}/player/${encodeURIComponent(name)}`

/** The year in the address. */
function useYear({ games, analyses }: Played): Year {
  const year = Number(useParams().year)
  const variants = useVariants()
  return useMemo(() => makeYear({ games, analyses, variants, year }), [games, analyses, variants, year])
}

/** Everyone who has a story of the year. */
export function WrappedPage(played: Played) {
  const year = useYear(played)
  const names = storyNames(year)
  if (names.length === 0) return <Nothing />
  const { people } = year.period(false)
  return (
    <Page title={`${year.year} wrapped`} intro={year.over ? undefined : 'So far: it changes with every game until the year ends.'}>
      <ul className="border-t border-line">
        {names.map((name) => (
          <li key={name} className="border-b border-line">
            <Link to={link(year.year, name)} className="flex min-h-12 items-center justify-between gap-4 px-4 md:px-0">
              <span className="font-medium">{name}</span>
              <span className="text-sm text-muted">{count(people.find((person) => person.name === name)!.games.length, 'game')}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  )
}

export function WrappedPlayerPage(played: Played) {
  const { name = '' } = useParams()
  const year = useYear(played)
  const story = useMemo(() => makeStory(year, name), [year, name])
  if (!story) return <Nothing />
  // A variant's link leads to the person's.
  if (story.name !== name) return <Navigate to={link(year.year, story.name)} replace />
  return (
    <Deck
      key={name}
      label={`${name}, ${year.year}`}
      cards={story.cards.map((card) => <Card key={card.id} say={card.say} art={card.art} />)}
      last={(replay) => <EndCard name={name} year={story.year} poster={story.poster} onReplay={replay} />}
    />
  )
}

function Nothing() {
  const { year } = useParams()
  return (
    <Page title="Wrapped">
      <p className="px-4 text-muted md:px-0">There is no wrapped here for {year}.</p>
    </Page>
  )
}
