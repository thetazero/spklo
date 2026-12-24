import type { Story } from './story'
import type { Say } from './words'

const line = ({ before, big, after, end, late, punchline }: Say) => [before, `**${big}**`, after, end, late, punchline].filter(Boolean).join(' / ')

/** A story as text, to be read by whoever approves it. */
export function printStory(story: Story): string {
  const { poster, ranking } = story
  return [
    `## ${story.name}${story.short ? ' (short)' : ''}`,
    ...story.cards.map((card) => `${card.id}: ${line(card.say)}`),
    `poster: ${line(poster.say)}`,
    `  ${poster.small.map((fact) => `${fact.label}: ${fact.value}`).join(' | ')}`,
    `how many could say it: ${ranking.map((m) => `${m.fact.id} ${m.could}`).join(', ') || 'nothing remarkable'}`,
  ].join('\n')
}
