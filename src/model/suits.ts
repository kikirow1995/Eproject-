// Days that would suit somebody, each with the half of it that would: what a customer asks for, and what an electrician
// offers in answer. They go to the account as they are here, the best one first.

import { dayWord } from './dates'
import { addDays } from './basics'

/** The morning, the afternoon, or either. */
export type Half = '' | 'am' | 'pm'
export interface Suit {
  day: string
  half: Half
}
export const HALF: Record<Half, string> = { '': 'Any time', am: 'Morning', pm: 'Afternoon' }

/** What came back from the account, as far as it can be read: nothing, where it has not been brought up to date yet. */
export const readSuits = (x: unknown): Suit[] =>
  Array.isArray(x) ? x.flatMap((s) => (s && typeof s === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(s.day) ? [{ day: s.day as string, half: s.half === 'am' || s.half === 'pm' ? (s.half as Half) : '' }] : [])) : []

export const sameSuit = (a: Suit, b: Suit): boolean => a.day === b.day && a.half === b.half
/** Those that have not gone by. */
export const stillToCome = (list: readonly Suit[], today: string): Suit[] => list.filter((s) => s.day >= today)

/** One as it is said: Thu 14 Jan, in the morning. */
export const suitWord = (s: Suit, today: string): string => dayWord(s.day, today) + (s.half ? `, in the ${s.half === 'am' ? 'morning' : 'afternoon'}` : '')
/** The same on a button, or at the start of a line. */
export const suitTitle = (s: Suit, today: string): string => (dayWord(s.day, today) + (s.half ? `, ${s.half === 'am' ? 'morning' : 'afternoon'}` : '')).replace(/^./, (c) => c.toUpperCase())
export const suitsWord = (list: readonly Suit[], today: string): string => list.map((s) => suitWord(s, today)).join(' or ')

/** The weeks of a month from Monday to Sunday, with the days before and after it that are needed to fill them. */
export function weeksOf(month: string): string[][] {
  const first = `${month}-01`
  const lead = (new Date(`${first}T12:00:00`).getDay() + 6) % 7
  const weeks: string[][] = []
  for (let d = addDays(first, -lead); d.slice(0, 7) <= month; d = addDays(d, 7)) weeks.push([0, 1, 2, 3, 4, 5, 6].map((i) => addDays(d, i)))
  return weeks
}
/** The month so many after another. */
export function monthsOn(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const at = y * 12 + (m - 1) + n
  return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, '0')}`
}
