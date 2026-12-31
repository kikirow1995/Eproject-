// What the app pointed out, and somebody has looked at and says is right as it is. Unlike what has been put away it stays in
// sight, with who looked, when and why; and it is asked about again if the thing itself is no longer as it was then. A job
// keeps its own, and so does a certificate for what is only on that. None of it is ever shown to a customer, or printed.

import type { Basis, Checked } from './types'

type On = { checked?: Record<string, Checked> }
/** Something the app points out. `key`: the rule and the ids it is about, so that a new name, or a move, brings nothing back. */
export interface Pointed {
  key: string
  title: string
  text: string
  mark?: Basis
}

const UNIT = /(\d+(?:\.\d+)?)\s?(?=(?:Ω|MΩ|%|°|kW|kA|mA|mm²|mm|ms|m²|m|A|V|s)(?![A-Za-z²]))/g
/** The figures in what it says: only the ones with a unit after them, so that "Bed 2" and "Table 54.7" are not among them. */
export const figures = (text: string): number[] => [...text.matchAll(UNIT)].map((x) => Number(x[1]))

/** What it goes by: what the rule says itself, or else the figures in its words. */
export const markOf = (x: { text: string; mark?: Basis }): Basis => x.mark ?? { n: figures(x.text) }

// a tenth either way, or what the last figure of a reading could be, is the same thing looked at again
const close = (a: number, b: number) => a === b || Math.abs(a - b) <= Math.max(0.05, Math.abs(a) * 0.1) + 1e-9

/** Whether what was looked at then is still what is there now: no figure of it has moved far, and nothing new has joined it. */
export function holds(was: Basis | undefined, now: Basis): boolean {
  if (was?.of && now.of?.some((x) => !was.of!.includes(x))) return false
  const [a, b] = [was?.n ?? [], now.n ?? []]
  return a.length === b.length && b.every((x, i) => close(a[i], x))
}

/** It is right as it is. `by` is left out where nobody has said whose phone this is. */
export function tickOff(d: On, w: Pointed, by?: string, why?: string) {
  const [who, said] = [by?.trim(), why?.trim()]
  ;(d.checked ??= {})[w.key] = { ...(who ? { by: who } : {}), at: new Date().toISOString(), ...(said ? { why: said } : {}), title: w.title, text: w.text, mark: markOf(w) }
}

/** To be looked at again. */
export function untick(d: On, key: string) {
  if (!d.checked) return
  delete d.checked[key]
  if (!Object.keys(d.checked).length) delete d.checked
}

/** What was looked at on a circuit goes with the circuit: for when a job is opened, as by then there is no having it back. */
export function settleTicks(d: On & { circuits: readonly { id: string }[] }) {
  const there = new Set(d.circuits.map((c) => c.id))
  for (const key of Object.keys(d.checked ?? {})) if (/^t:/.test(key) && !there.has(key.split(':')[1])) untick(d, key)
}

/** How it stands: nobody has looked at it, somebody has and it is still as it was, or it has changed since. */
export function standing(p: On, w: Pick<Pointed, 'key' | 'text' | 'mark'>): 'open' | 'checked' | 'changed' {
  const was = p.checked?.[w.key]
  return !was ? 'open' : holds(was.mark, markOf(w)) ? 'checked' : 'changed'
}

/** Everything that has been ticked, the latest first: what has since been put right, or taken out, is still among them. */
export const checkedList = (p: On): (Checked & { key: string })[] => Object.entries(p.checked ?? {}).map(([key, x]) => ({ key, ...x })).sort((a, b) => b.at.localeCompare(a.at))
