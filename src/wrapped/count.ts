export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export const ordinal = (n: number) => {
  const end = n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'
  return `${n}${end}`
}
