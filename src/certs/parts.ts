// A certificate as somebody works down it, part by part: what is in one, in a few words, for its heading when it is folded
// away; whether there is anything left to do in it; and, going through what the check found, where they have got to.

import type { CheckRow } from './check'
import { dayInFull } from './front'
import { allItems, blank, boards, chkKey, isCode, isSpare, observations, rows, sectionProgress, sigKey, str, type FieldDef, type SectionDef } from './schema'

type Data = Record<string, unknown>

/** Boxes that are often left empty on purpose, so that nothing is waiting for them. */
const MAY_BE_EMPTY = new Set(['clientPhone', 'clientEmail', 'clientAddress', 'occupier', 'supplyType', 'bondOther', 'alterationsAge', 'outstanding', 'variations', 'deviations', 'defects', 'isoNotes', 'jobFurther'])

const several = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/**
 * Whether a part is finished: everything in it filled in, and nothing in it that the check would ask about. What is added to
 * as the work goes on, observations and lists, is never taken to be.
 */
export function isFinished(s: SectionDef, data: Data, check: readonly CheckRow[]): boolean {
  if (s.kind === 'text') return true
  if (s.kind === 'observations' || s.kind === 'table') return false
  if (check.some((r) => r.section === s.id && !r.pull)) return false
  if (s.kind === 'fields') return s.fields.every((f) => f.auto || f.quiet || f.type === 'check' || MAY_BE_EMPTY.has(f.id) || !blank(data[f.id]))
  const { done, total } = sectionProgress(s, data)
  return done >= total
}

const short = (v: string) => (v.length > 46 ? `${v.slice(0, 44).trimEnd()}…` : v)
/** An answer that says nothing without its question. */
const bare = (v: string) => /^(yes|no|n\/a|ac|none|✓|✗)$/i.test(v)

function inWords(f: FieldDef, data: Data): string {
  const v = str(data[f.id]).split('\n').map((x) => x.trim().replace(/,+$/, '')).filter(Boolean).join(', ')
  if (!v || f.type === 'check' || f.type === 'choice' || bare(v)) return ''
  return short(f.type === 'date' ? dayInFull(v) : `${v}${f.unit ? ` ${f.unit}` : ''}`)
}

/** What is in a part, in a few words. */
export function gist(s: SectionDef, data: Data): string {
  switch (s.kind) {
    case 'fields': {
      // one tester that does every test is said once
      const said = [...new Set(s.fields.map((f) => inWords(f, data)).filter(Boolean))]
      return said.slice(0, 4).join(' · ')
    }
    case 'checklist': {
      const { done, total } = sectionProgress(s, data)
      const coded = allItems(s, data).filter((i) => !i.head && isCode(data[chkKey(s.id, i.no)])).length
      return [done >= total ? `${several(total, 'item')}, all looked at` : `${done} of ${several(total, 'item')} done`, coded ? `${coded} coded` : ''].filter(Boolean).join(' · ')
    }
    case 'observations': {
      const n = observations(data).length
      return n ? several(n, 'observation') : 'None yet'
    }
    case 'boards': {
      const list = boards(data)
      return list.length ? `${several(list.length, 'board')} · ${several(list.reduce((n, b) => n + b.circuits.filter((r) => !isSpare(r)).length, 0), 'circuit')}` : 'Nothing on it yet'
    }
    case 'table': {
      const n = rows(data, s.id).length
      return n ? `${several(n, 'line')} filled in` : 'Nothing on it yet'
    }
    case 'signatures': {
      const names = s.roles.flatMap((r) => {
        const name = str(data[sigKey(r.id, 'name')]).trim()
        return name ? [{ name, signed: !!data[sigKey(r.id, 'signature')] }] : []
      })
      const signed = [...new Set(names.filter((x) => x.signed).map((x) => x.name))]
      return signed.length ? `Signed by ${signed.join(' and ')}` : names.length ? `${[...new Set(names.map((x) => x.name))].join(' and ')}, not signed yet` : 'Not signed yet'
    }
    case 'text':
      return ''
  }
}

// ───────── Going through what the check found ─────────

/** The line of a schedule, or the box, that a point is about. One about a whole list points at the first item left in it. */
const placeOf = (r: CheckRow) => (r.field?.startsWith('chk:') ? '' : (/^(b\d+:r\d+|t-\w+:r\d+|b\d+):/.exec(r.field ?? '')?.[1] ?? r.field ?? ''))
const plain = (t: string) => t.replace(/\d+/g, '').trim()

/** The same point as before: one that is partly put right says something else, and may point at the next box along. */
const same = (a: CheckRow, b: CheckRow) => a.section === b.section && (placeOf(a) || placeOf(b) ? placeOf(a) === placeOf(b) : plain(a.text) === plain(b.text))

/** The point somebody was last taken to, and where in the list it was. */
export interface At {
  row: CheckRow
  i: number
}

/** Where the point somebody was taken to is in the list now. -1: it is there no longer. */
export function whereNow(list: readonly CheckRow[], at: At): number {
  const still = list.findIndex((r) => r.text === at.row.text && r.section === at.row.section)
  return still >= 0 ? still : list.findIndex((r) => same(r, at.row))
}

/** The next one to go to: after the last comes the first, and where this one has been put right, whichever has taken its place. */
export function nextOf(list: readonly CheckRow[], at: At): At | undefined {
  if (!list.length) return undefined
  const now = whereNow(list, at)
  const i = now < 0 ? (at.i < list.length ? at.i : 0) : (now + 1) % list.length
  return { row: list[i], i }
}
