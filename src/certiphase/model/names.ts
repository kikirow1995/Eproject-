// What people are called where there is only room for a first name.

const words = (name: string): string[] => name.trim().split(/\s+/)
const letter = (name: string): string => (words(name).slice(1).at(-1) ?? '').slice(0, 1).toUpperCase()

/** Their first name. Where one of the others has it too, with the letter their surname starts with, and where that is the same as well, all of their name. */
export function calledFor(name: string, others: string[] = []): string {
  const first = words(name)[0]
  const same = others.filter((x) => words(x)[0].toLowerCase() === first.toLowerCase())
  if (!same.length || !letter(name)) return first
  return same.some((x) => letter(x) === letter(name)) ? words(name).join(' ') : `${first} ${letter(name)}`
}
