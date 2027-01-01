// A draft that was started before its form was laid out anew: what comes over to the newest layout and what does not, worked
// out on a copy before anything is moved, so that what is said of it is so.

import type { Certificate } from '../model/types'
import { formOf, layoutOf, onNewest } from './forms'
import { LAID } from './names'
import { askKey, blank, chkKey, manyOf, remKey, saidRows, str, type FormDef, type SectionDef } from './schema'

export interface Moves {
  /** Answers of its lists that have an item of the same words there. */
  over: number
  /** Answers that have none, so they are to be given again. */
  again: number
  /** Boxes and tables with something in them that the newest one has no place for: what they are called. */
  off: string[]
  /** What is chosen there because a list that waits for it was gone through: the answers, and the box they are in. */
  chosen: [answers: string[], box: string][]
}

const lists = (form: FormDef) => form.sections.filter((s): s is Extract<SectionDef, { kind: 'checklist' }> => s.kind === 'checklist')

/** Undefined: it is on the newest already, or it is not one that can be moved. */
export function moves(cert: Certificate): Moves | undefined {
  if (cert.status === 'issued' || cert.from || cert.file || layoutOf(cert) === LAID) return undefined
  const to: Certificate = { ...cert, data: structuredClone(cert.data) }
  const again = onNewest(to)
  const [old, now] = [formOf(cert), formOf(to)]
  if (!old || !now || layoutOf(to) !== LAID) return undefined
  const given = lists(old)
    .filter((s) => !now.sections.some((x) => x.id === s.id))
    .reduce((n, s) => n + s.items.filter((x) => !x.head && str(cert.data[chkKey(s.id, x.no)])).length, 0)
  const has = new Set(now.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.map((f) => f.id) : [s.id])))
  const off = old.sections.flatMap((s) =>
    s.kind === 'fields' ? s.fields.filter((f) => !f.auto && !has.has(f.id) && !blank(cert.data[f.id]) && cert.data[f.id] !== false).map((f) => f.label) : s.kind === 'table' && !has.has(s.id) && saidRows(s, cert.data).length ? [s.title] : [],
  )
  // what was written beside an answer that has no place there goes with it, so it is said what that was
  const kept = new Set(Object.values(to.data).filter((v) => typeof v === 'string'))
  for (const s of lists(old)) if (!now.sections.some((x) => x.id === s.id)) for (const x of s.items) for (const k of [remKey, askKey]) if (!blank(cert.data[k(s.id, x.no)]) && !kept.has(str(cert.data[k(s.id, x.no)]))) off.push(`“${str(cert.data[k(s.id, x.no)]).trim()}”`)
  const chosen = now.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.filter((f) => str(to.data[f.id]) !== str(cert.data[f.id])).map((f): [string[], string] => [manyOf(to.data[f.id]).filter((v) => !manyOf(cert.data[f.id]).includes(v)), f.label]) : []))
  return { over: given - again, again, off, chosen }
}

/** The same in words: what comes over, what has to be gone through again, and what is not on it. */
export function movesSay({ over, again, off, chosen }: Moves): string {
  const all = over + again
  return [
    'What is filled in comes over.',
    again ? `${over ? `${over} of the ${all} answers in its lists ${over === 1 ? 'does' : 'do'} too. The other${again === 1 ? '' : ` ${again}`}` : `The ${again === 1 ? 'answer' : `${again} answers`} in its lists`} ${again === 1 ? 'has' : 'have'} no item of the same words there, so go through the lists again.` : '',
    ...chosen.map(([answers, box]) => `${answers.map((x) => `“${x}”`).join(' and ')} ${answers.length === 1 ? 'is' : 'are'} chosen under “${box}”, as that was gone through.`),
    off.length ? `Not on it any more: ${off.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ')
}
