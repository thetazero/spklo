/** `2026-12-23` as "Wed, Dec 23, 2026". Built from its parts, since `new Date('2026-12-23')` is the day before in California. */
export function formatDay(played: string): string {
  const [year, month, day] = played.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}
