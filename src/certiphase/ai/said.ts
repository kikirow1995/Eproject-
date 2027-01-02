// What Claude asks for comes as it wrote it: an amount can be in words, a list can be the one thing by itself, and a day can be no day at
// all. This is where it is read. What cannot be made out is never guessed at: it is told why, and puts it right or asks.

import type { Day } from '../model/types'
import { dateOf, dayOf, isDay } from '../model/when'

/** It cannot be done as it was asked for, and why. For Claude, who can ask again. */
export class No extends Error {}
export function no(why: string): never {
  throw new No(why)
}

export type Bag = Record<string, unknown>
export const bagOf = (x: unknown): Bag => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Bag) : {})
/** It was mentioned, if only to be emptied. */
export const named = (x: Bag, k: string): boolean => x[k] !== undefined && x[k] !== null
/** What was written. Nothing, where there is nothing in it. */
export const text = (v: unknown): string | undefined => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '') || undefined
/** The same for a box that can be emptied: what goes in it, or nothing at all where it was not mentioned. */
export const box = (x: Bag, k: string): string | undefined => (named(x, k) ? (text(x[k]) ?? '') : undefined)
export const yes = (v: unknown): boolean | undefined => (v === true || /^(true|yes)$/i.test(String(v)) ? true : v === false || /^(false|no)$/i.test(String(v)) ? false : undefined)
export function listOf(v: unknown): unknown[] {
  if (Array.isArray(v)) return v
  if (typeof v === 'string' && /^\s*\[/.test(v))
    try {
      const got: unknown = JSON.parse(v)
      if (Array.isArray(got)) return got
    } catch {
      // it only began like one
    }
  return v === undefined || v === null || v === '' ? [] : [v]
}
export const textsOf = (v: unknown): string[] => listOf(v).flatMap((x) => text(x) ?? [])

export function number(v: unknown, what: string): number | undefined {
  if (v === undefined || v === null || v === '') return undefined
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[£,\s]/g, '').replace(/[−–]/, '-'))
  return Number.isFinite(n) ? n : no(`${what} is to be a number, and "${String(v)}" is not one.`)
}
/** Pounds, as pence. */
export function pence(v: unknown, what: string): number | undefined {
  const n = number(v, what)
  if (n !== undefined && Math.abs(n) > 10_000_000) no(`${what} cannot be as much as that.`)
  return n === undefined ? undefined : Math.round(Number((n * 100).toFixed(4)))
}
export function day(v: unknown, what: string): Day | undefined {
  const s = text(v)
  if (!s) return undefined
  const d = s.slice(0, 10)
  return isDay(d) && dayOf(dateOf(d)) === d ? d : no(`${what} is to be a day, as 2027-03-14, and "${s}" is not one.`)
}
/** 8, 8:30, 0830 and 08.30 are all times. */
export function time(v: unknown, what: string): string | undefined {
  const s = text(v)
  if (!s) return undefined
  const m = /^(\d{1,2})(?:[:.]?(\d{2}))?(?::\d{2})?$/.exec(s)
  const [h, min] = [Number(m?.[1]), Number(m?.[2] ?? 0)]
  return m && h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : no(`${what} is to be a time on the 24-hour clock, as 08:30, and "${s}" is not one.`)
}
/** One of a few words. Whatever else was said is turned down, with what there is to choose from. */
export function oneOf<T extends string>(v: unknown, some: readonly T[], what: string): T | undefined {
  const s = text(v)?.toLowerCase().replace(/[\s-]+/g, '_')
  if (!s) return undefined
  return some.find((x) => x.replace(/ /g, '_') === s) ?? no(`${what} is one of: ${some.join(', ')}.`)
}
export const need = <T>(v: T | undefined, why: string): T => v ?? no(why)
