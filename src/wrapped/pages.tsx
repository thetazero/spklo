import { useMemo } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Page } from '../components/Page'
import { useVariants } from '../data/variants'
import type { History } from '../engine/history'
import { Card } from './Card'
import { EndCard } from './EndCard'
import { Deck } from './Deck'
import { makeStory, storyNames } from './story'
import { count } from './words'
import { makeYear, type Year } from './year'

const link = (year: number, name: string) => `/wrapped/${year}/player/${encodeURIComponent(name)}`

/** Names spelled wrong when the links of 2026 went out, and what they became. */
const RENAMED: Record<string, string> = { 'Mathew Short': 'Matthew Short' }

/** The year in the address. */
function useYear(history: History): Year {
  const year = Number(useParams().year)
  const variants = useVariants()
  return useMemo(() => makeYear({ history, variants, year }), [history, variants, year])
}

/** Everyone who has a story of the year. */
export function WrappedPage({ history }: { history: History }) {
  const year = useYear(history)
  const names = storyNames(year)
  if (names.length === 0) return <Nothing />
  const { people } = year.period(false)
  return (
    <Page title={`${year.year} wrapped`}>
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

export function WrappedPlayerPage({ history }: { history: History }) {
  const { name = '' } = useParams()
  const year = useYear(history)
  // The old name first, so that its link also works until the games are renamed.
  const story = useMemo(() => makeStory(year, name) ?? makeStory(year, RENAMED[name] ?? name), [year, name])
  if (!story) return <Nothing />
  // A variant's link leads to the person's, and an old name's to the new one.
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
