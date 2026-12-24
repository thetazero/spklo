# Wrapped: how it works

The code is in `src/wrapped/`. Every story it tells, for every person and year, is in [`src/wrapped/stories.txt`](../src/wrapped/stories.txt).

## The idea

**A remarkable fact is a measurement taken of everyone.** Measure Losha's longest streak and you have a number. Measure everyone's and you also know whether "the longest" is true, whether it is tied, and how many people could say as much. So the ranking and the superlatives are worked out in one place, and whoever adds a fact cannot get them wrong.

**A story is data before it is pixels.** Everything up to the finished sentences is plain functions with no React, so we can print every story for every person and read them all before sending links.

**A year sees only games up to its December 31.** The 2026 story is the same in 2030, and "place at the end of the year" stops being unknown: it is the ratings fitted to those games.

## The pieces

```
games ─▶ year.ts ─▶ facts.ts ─▶ pick.ts ─▶ story.ts ─▶ Deck.tsx, Card.tsx   (screen)
        who, when,   measure     rank, drop  at most     └▶ EndCard.tsx, Poster.tsx (screen and PNG)
        ratings      everyone    repeats     8 cards
```

| File | Knows | Must not know |
|---|---|---|
| `year.ts` | dates, variants, the rating engine, who gets a story | what is remarkable |
| `facts.ts` | the list of facts: how to measure each, how to say it | other people's results, its own rank, the other facts |
| `drawings.ts` | what a drawing shows, as data: from games to dots, bars, a line, a list | how it looks |
| `pick.ts` | how many could say it, ties, overlaps | wording, what any fact is about |
| `chemistry.ts` | who is paired with whom | how it is said |
| `story.ts` | the order of cards, the kindness rules | how things are drawn |
| `pages.tsx` | the addresses, and who gets a plain page | anything about a card |
| `Deck.tsx` | taps, keys, segments, focus | spikeball |
| `Card.tsx` | a sentence with its drawing, and what moves along with it | whose story it is |
| `art.tsx`, `bars.tsx`, `Chart.tsx`, `RatingLine.tsx` | the dots and the list, games as bars, bars with labels, the rating line | whose story it is |
| `Poster.tsx`, `picture.ts` | the layout of one SVG, and turning it into a PNG | how the headline was chosen |
| `motion.ts`, `trace.ts`, `text.ts` | the clock, where a line goes, text that fits | everything else |

```ts
interface Person {            // one per human, variants folded in
  name: string
  games: MyGame[]             // everything they played in the period
  usual: MyGame[]             // without variants: for ratings and streaks
  places: Place[]             // only the top 10, so nothing can tell anyone a low place
  climb: { from: number; to: number; gain: number } | null   // null under 10 games
}
interface Say {               // the sentence of a card, from top to bottom
  before?: string
  big: string                 // the one thing in large type
  after?: string
  end?: string                // a sentence of its own, on a new line
  late?: string               // comes a moment after the rest: "You won."
  punchline?: string          // how rare it is: always last, in one step with `late`
}

interface Fact {
  id: string
  home: 'moment' | 'rating'   // which part of the story tells it
  atBest?: number             // see "Coolness"
  asPair?: boolean            // partners did it together, so that both can say it is no tie
  says: SmallId[]             // small facts the poster then leaves out
  measure: (person: Person, period: Period) => {       // null: nothing to tell
    value: number             // more is cooler
    games: MyGame[]           // which games prove it
    tell: (standing: Standing) => {
      card: Say; poster: Say
      art?: Art               // under the words of the card; none: words only
      posterArt?: PosterArt   // none: the person's games, with the ones that prove it lit
    } | null
  } | null
}
```

`standing.rank('longest streak')` gives "tied for the 2nd longest streak of anyone in 2026", "the longest streak ever", or null below 3rd.

`MyGame` is what prevents the usual mistakes: no code asks "which team was I on" or "is this name a variant".

**Speed.** The chance before each game never changes with later games, so the site's own numbers are reused. Only the ratings are fitted again, and only once there are games after the year: 0.07 s for 414 games.

## Adding a fact

One entry in the list in `facts.ts`. A made-up one, complete:

```ts
const manyPartners: Fact = {
  id: 'many partners',
  home: 'moment',
  atBest: 3,
  says: ['teammates'],
  measure: (person, period) => {
    const games = groupBy(person.games, (game) => [game.partner]).map(([, together]) => together[0])
    if (games.length < 8) return null
    return {
      value: games.length,
      games,
      tell: ({ place, rank }) => place > 1 ? null : {
        card: { before: period.open('You teamed up with'), big: `${games.length} people`, punchline: `That is ${rank('most')}.` },
        poster: { big: String(games.length), after: 'teammates', end: capital(rank('most')!) },
        art: gameBars(person, games),
      },
    }
  },
}
```

The author writes no rank, no overlap rule and no drawing of their own: `art` is one from `drawings.ts`, and the poster shows all the person's games with the ones that prove it in blue. They answer three questions:

1. **What is the number?** Bigger is cooler. For an upset it is minus the chance.
2. **Which games prove it?** Here the first game with each partner, not every game. This is the one easy mistake, because overlaps are judged on it.
3. **How should it be said?**

Then `npm run wrapped` writes `stories.txt` anew, and its diff shows what the fact did to everyone.

**A new kind of drawing** is a new member of `Art` in `drawings.ts`, and the compiler then asks for it in `Card.tsx`. Look first whether the bars can say it, one for each game.

## Coolness

**Coolness is the number of people who could say it, counting you.** Fewer is cooler. Losha's 14 in a row: 1. An 18% win: 2, because partners share it. 10th place in a first year: 3.

- **Ties** go to a fact that is also an all-time record, then to the order of the list: *two places, streak, never lost, climb, upset, first year, busiest day, underdog, place*. That order is the only matter of taste. Argue with it there.
- **`atBest: 3`** means a fact never counts as rarer than 3. It is for what comes with playing many games more than with playing well: the busiest day and wins as the underdog. Without it, Katie's headline would be 15 underdog wins, not the 18% win.
- **What is worth telling at all:** 5 wins in a row; 10 games together without a loss; a win with a chance under 40%; 3 wins as the underdog; the most games in a day, from 8 up; a gain of 5 points; a place in the top 10.
- **Underdog wins** are not told to people in the top 10, unless every game they won was one. The expected number adds up the chances in the games won, so it always flatters. That is wanted.
- **Overlap.** Two moments are the same story if they share at least a third of the games of the bigger one. Losha's streak and 14-0 share 7 of 14, so only the streak is told. For Thomas the two share 1 of 14, and both are told. An upset inside a long streak is 1 of 14, so both can be told. A third rather than a half, because Losha's case is exactly a half and one corrected game would undo it.
- **Place and climb** are told by the rating card, never as moments, so they cannot be told twice. They still compete for the poster. In the top 10 the place is told rather than the climb, unless nobody climbed more.

**Chemistry** is not a fact with a rank but a pairing. Every two people with at least 5 games together and more wins than the ratings expected have a weight, their extra wins divided by the square root of their games: a plain sum would go to whoever played most, and an average to a few lucky games. Of these, `chemistry.ts` takes the pairs with the highest total in which nobody is twice, by trying them all. Both get the same card with the two plain percentages, and never the weight. Someone can do better with another person, so the card does not say "best". Whoever is left over gets no card. It never leads a poster.

**Eight cards**: the story has a slot for the year, partner, chemistry, opponent, two moments, rating, since and the poster. An empty slot is left out. That is one too many for someone who fills them all, and then the partner card goes, since the poster says "Most with" anyway. The poster repeats the coolest card on purpose, since other people see only that.

Under the headline are **four small facts**: the first four of games, most with, toughest opponent or faced most, rating and place (top 10 only), underdog wins, longest streak, days, teammates (the last two only if more than one). If there are not four, two. What the headline already says is left out, and so is an opponent who is also the partner.

## What a card shows

| Card | Under the words |
|---|---|
| Year | the group's games as dots, theirs lit |
| Partner, chemistry, opponent, upset, underdog | nothing: the words fill the card |
| Streak | the wins one after another, the number counting along. Up to six are all there; of more, the first five and then "and 9 more" |
| Never lost together | all their games as bars, up for a win and down for a loss: the ones together are blue, and all go up |
| Busiest day | a chart of the days, with the number of games and the date by each bar |
| Rating | the line. The big number goes along with it, and is the rating, or the gain for someone outside the top 10. Under it "5th overall", and after the line "Left-handed, you’re 8th overall." |
| Since | the line since the first game, this year's part in blue. Playing left-handed or injured is a thin grey line of its own |

**On a poster** the drawing stands on the block with the facts: every game, the longest bars for the least expected results, with the ones the headline is about in blue. Losses are cut out of the block, and neighbours are one cut. A climb is told by the line, filled. One of the first three places is told by a podium, with the person's own steps in blue. A lower place is told by everyone's ratings, best to worst, where only the person's own bar has its number.

**Bars without labels are always games; a bar that is something else says so with labels.** The busiest day has the number and the date by its bars, or where not all of them have room, by the record. These bars stand clear of the block, and a poster has no captions that explain them. Someone who has seen one poster takes the bars on the next for games: with ratings as bars, all going up, it looked as if Neel never lost.

**The punchline comes last.** How rare something is ("That is the longest streak ever.") is a field of its own in `Say`, and every card shows it under everything else and 0.8 seconds after everything else has finished. Its room is there from the start. No card takes more than about 3.5 seconds. Two lines on one card are drawn at the same time, each over its whole length, and the second one's name is there from the start, so that nobody goes on before it.

## Edge cases

| Case | What happens |
|---|---|
| Tied for a record | `standing.rank` says so: "tied for the 2nd longest". Partners in the same upset are no tie. |
| Tied for most frequent partner or most faced | Two are both named. Three or more: no card. |
| Most frequent partner is also the opponent | One card: "You and Losha played / 27 games / 8 on the same team, 19 against each other." |
| 14 games with a partner, then "never lost" in the same 14 | The partner card is dropped. |
| Paired with the most frequent partner | Only the chemistry card, which has the number of games too. If that person is also the opponent, the opponent has a card of their own. |
| Paired with someone and never lost together | Only the chemistry card. The poster may still say "14-0". |
| Toughest opponent | The one they fell furthest short of the ratings against: at least 5 games and one win short. Nobody like that: the most faced. If they never beat that person, no opponent card at all. |
| Won less than a third against the most faced | No "You faced most" card, and not on the poster: it would only say how often they lost. The toughest opponent stays, since the ratings expected more there. |
| No moments (Kenji) | No moment cards. The poster uses the climb, else the number of games. |
| First year, or all the years together | No climb and no fall, on no card and no poster: the line begins with their very first game, so it shows how the ratings got to know them. |
| Fewer than 10 games as the usual self | No rating line or climb. A place in the top 10 is still told. |
| Few players (6 in 2021) | A place is told only in the top 10 *and* the top half, so nobody is "6th" of 6. |
| Fell 10 or more | The rating, then "You’ll get them in 2027." after the line, and no "since" card. In the top 10 the place is told instead. |
| Climb of someone outside the top 10 | The poster gives the gain and not the two ratings. |
| Year not over | Told as a finished one all the same. The links go out on January 1. |
| Missing date | In no year, but counted in all-time facts. That person gets no "first year". |
| Days of 2021 | Some are guesses, so nobody is told a busiest day in 2021. Those days still stop anyone else from claiming "ever". |
| Old game corrected after links went out | The story is worked out again and can change. Pictures already shared do not. |
| Few games this year, 30 or more in all | The first card is about the year. The rest is about all their years and starts with "Since 2021,". |
| Fewer than 5 games as a variant | No second line. The first card says "You played 3 of them left-handed." |
| Link to a variant | Leads to the person's own. Someone without a story, or an unknown year, gets a plain page. |
| Renamed player | **Not handled:** the link with the old name finds nobody. |
| New facts in later years | **Not handled:** they would also change the stories of earlier years. |

**A rating line has no hindsight.** Each point is the rating as it was right after that game, and later games do not change it. Only the last point is the rating at the end of the year, from all the games up to then, so it agrees with the big number, the place and the players page.

**Screen.** Each card has its finished sentence as a heading for screen readers, which read it out when the card changes; the words on the screen, and the number that moves, are hidden from them. The focus stays on the button that was pressed, and goes to the story if that button is gone. Reduced motion shows the end state. Nothing advances by itself. **PNG:** the poster is one SVG using system fonts, drawn to a canvas, so there is no dependency. It is made when the poster appears, since phones allow sharing only straight after a tap. Where files cannot be shared, the button downloads it.

## Testing, and keeping insults out

1. **By construction.** Places beyond the 10th never reach the facts, ranks come only from `Standing`, and no card is about a loss.
2. **Every sentence, checked.** For all years of a saved copy of the real games (`games.json`) and a hundred made-up leagues: at most 8 cards, no "lost" but "never lost", no place beyond the 10th, no rating on the poster of anyone outside the top 10, no "1 games", the year named in every rank, no two moments that share a third.
   And on the screen, every card of everyone is opened once (`pages.test.tsx`).
3. **Every sentence, read.** `stories.txt` is checked in, and CI fails when it is not what the code says. `npm run wrapped:live` writes `stories.live.txt` from the games now on the site. **Read that one before the links go out on January 1.**

## Rejected

- **Hand-given coolness scores.** Every new fact restarts the argument, and a score cannot tell a record streak from a common one.
- **Saving finished stories on January 1.** Wrong games would be kept forever. If that is ever wanted, the log only grows, so storing the event number at which a year was frozen would do.
