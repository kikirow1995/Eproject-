// The answers a box can be given on the screen: which of them are pressed and which are picked from a list, what colour one is
// shown in once it is chosen, and choosing more than one. No screen code, so that the whole form and the quick way through do
// the same thing.

import { manyOf, type FieldDef } from './schema'

/** What stands for nothing to be said, so it is neither good nor bad. */
const NEITHER = /^(n\/a|n\/v|lim|none|not applicable|not apparent|not known|not seen|not verified|unknown)$/i
const GOOD = /^(✓|yes|pass|ok|satisfactory)$/i
const BAD = /^(✗|no|fail|unsatisfactory|c1|c2|urgent attention required|does not comply with the standard)$/i
const SOME = /^(c3|fi|improvement required|further investigation needed)$/i

/** The class of an answer once it is chosen, to go with `.outcomes button.on`: green, red, amber, grey, or the colour of the app where one answer is as good as another. `fact`: its No is not a failing. */
export const toneOf = (o: string, fact?: boolean): string => (NEITHER.test(o) ? 'na' : fact ? 'cx-any' : GOOD.test(o) ? '' : BAD.test(o) ? 'c2' : SOME.test(o) ? 'c3' : 'cx-any')
/** Whether a No in a box is only a fact. The certificates say the same in the same colours. */
export const isFact = (f: Pick<FieldDef, 'fact' | 'label'>): boolean => !!f.fact || /fitted|attached/i.test(f.label)

/** The answers of a box, without the empty one that a list begins with. */
export const answersOf = (f: Pick<FieldDef, 'options'>): string[] => (f.options ?? []).filter(Boolean)
/** A few short answers are all seen at once and pressed. More than that, or long ones, are picked from a list. */
export function isPressed(f: Pick<FieldDef, 'type' | 'options' | 'na'>): boolean {
  if (f.type === 'choice') return true
  if (f.type === 'check') return !!f.na
  const list = answersOf(f)
  return f.type === 'select' && list.length > 1 && list.length < 5 && list.every((o) => o.length <= 20) && list.join('').length <= 46
}
/** As many letters as a list shows in half the width of a phone. */
const HALF = 15
/** Whether they need the whole width where two boxes stand side by side on a phone: a row of them to press, or a list with one that would be cut short. */
export const needsRow = (f: Pick<FieldDef, 'type' | 'options' | 'na'>): boolean =>
  isPressed(f) ? answersOf(f).reduce((w, o) => w + Math.max(44, o.length * 7.5 + 24) + 6, -6) > 156 : f.type === 'select' && answersOf(f).some((o) => o.length > HALF)

/** An answer that is none of the others. */
const ALONE = /^(none|n\/a|not applicable|not known|unknown)$/i
/** Put one more answer in a box that takes several, or take it out again. They are kept in the order the form has them, then whatever else was there. */
export function pickMany(v: unknown, o: string, options: readonly string[]): string {
  const had = manyOf(v)
  const now = had.includes(o) ? had.filter((x) => x !== o) : ALONE.test(o) ? [o] : [...had.filter((x) => !ALONE.test(x)), o]
  return [...options.filter((x) => now.includes(x)), ...now.filter((x) => !options.includes(x))].join('; ')
}

/** It has been written with a unit of its own already: "60 kVA", "16 mm²", "3500 kWh/year". The paper goes by the same. */
const unitOn = (v: string): boolean => /\d\s*(?:[a-zµ%Ω]+[²2]?(?:\s?\/\s?[a-z]+)?)$/i.test(v.trim())
/** The unit as it goes after a figure: one year, and two years. */
export const unitFor = (v: string, unit: string): string => (v.trim() === '1' && /^(year|month|week|day|hour|minute)s$/.test(unit) ? unit.slice(0, -1) : unit)
/** What is in a box with the unit it is in: not after a word, as in "N/A", nor where it was written with one. */
export const withUnit = (v: string, unit?: string): string => (unit && /\d/.test(v) && !unitOn(v) ? `${v} ${unitFor(v, unit)}` : v)

/** What was written on several lines, for a box that has only one: left to itself a box runs the last word of a line into the first of the next. */
export const onOneLine = (v: string): string => (/[\r\n]/.test(v) ? v.split(/\s*[\r\n]+\s*/).filter(Boolean).join(' ') : v)

/** Dates that are never the day somebody is filling it in. */
const NOT_TODAY = /\b(next|last|previous|expir\w*|replac\w*|made|manufactur\w*|built|original|due|by)\b/i
export const mayBeToday = (f: Pick<FieldDef, 'id' | 'label'>): boolean => !NOT_TODAY.test(f.label) && !/^(last|next|report)/.test(f.id)
