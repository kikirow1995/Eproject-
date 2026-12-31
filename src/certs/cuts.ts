// From one cut of a form to another that has a list of items of its own in place of the first one's, as the condition reports
// have: a home has the short one and a bigger place the long one. An item that is on both was looked at whichever it is, so
// what it came to goes with it. The rest of them are left to be gone through. And from a form with one circuit in boxes of its
// own to one with a schedule, and back: what was said of the circuit goes with it.

import { uid } from '../model/ops'
import { MW_BOX } from './gives'
import { blank, boards, chkKey, CIRCUIT_COLS, codedSchedule, extraItems, isAdded, isExpectedIn, isSpare, ITEM_KEYS, markExpected, NA_COLS, newBoard, notHere, observations, rows, str, tblKey, type FormDef, type Row, type SectionDef } from './schema'

type Data = Record<string, unknown>
type List = Extract<SectionDef, { kind: 'checklist' }>

/** A list that the first form has and the other has not. */
const apart = (a: FormDef, b: FormDef): List | undefined => a.sections.find((s): s is List => s.kind === 'checklist' && !b.sections.some((x) => x.id === s.id))
const plain = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
/** The number and the words, as neither will do by itself: 4.9 is one thing on one list and another on the other, and "Security of fixing" is asked of a board and again of what is fixed to a wall. */
const itemsIn = (list: List | undefined): Map<string, string> => new Map((list?.items ?? []).flatMap((x) => (x.head ? [] : [[x.no, plain(x.text)] as const])))
const alike = (a: List | undefined, b: List | undefined): string[] => {
  const there = itemsIn(b)
  return [...itemsIn(a)].filter(([no, says]) => there.get(no) === says).map(([no]) => no)
}

/**
 * What was said of the items of `was` that `form` has as well, where it is another list there. An observation keeps its words
 * wherever it goes, and lets go of its item where that number is another item there or is none: which one is asked for again.
 */
export function itemsAcross(from: Readonly<Data>, was: FormDef, form: FormDef, onto: Data): void {
  const same = was.id === form.id
  const [old, now] = same ? [apart(was, form), apart(form, was)] : []
  if (old && now) {
    const added = extraItems(from, old.id)
    if (added.length && !extraItems(onto, now.id).length) onto[`extra:${now.id}`] = added.map((x) => ({ ...x }))
    for (const no of [...alike(old, now), ...added.map((x) => x.no)]) {
      const v = str(from[chkKey(old.id, no)])
      if (v && !now.outcomes.includes(v)) continue
      for (const k of ITEM_KEYS) if (str(from[`${k}:${old.id}:${no}`])) onto[`${k}:${now.id}:${no}`] ??= from[`${k}:${old.id}:${no}`]
    }
  }
  const [had, has] = [codedSchedule(was), codedSchedule(form)]
  // the one list on both has the same numbers, and a sheet with no list goes with a report on paper that has one
  if ((same && had?.id === has?.id) || !form.sections.some((s) => s.kind === 'checklist')) return
  if (!observations(onto).some((o) => o.item)) return
  const stands = new Set(alike(had, has))
  onto.obs = observations(onto).map((o) => (!o.item || stands.has(o.item) || (same && isAdded(o.item)) ? o : { ...o, item: '' }))
}

/** What a Minor Works has in a box of its own, by the column a schedule has it in: what the circuit is, and then what was read on it. */
export const inBoxes = (): [col: string, box: string][] =>
  Object.entries({
    no: 'circuitNo', desc: 'circuitRef', wiring: 'wiringType', method: 'refMethod', live: 'liveCsa', cpc: 'cpcCsa', bs: 'devBs', type: 'devType', rating: 'devRating', ka: 'devKa', maxZs: 'maxZs',
    rcdBs: 'rcdBs', rcdType: 'rcdType', rcdIdn: 'rcdIdn', rcdRating: 'rcdRating', ...MW_BOX,
  })
const isCrossed = (v: string) => v === '✗' || v === 'No'
const TICKS = new Set(CIRCUIT_COLS.filter((c) => c.type === 'tick').map((c) => c.id))
const RING = ['r1', 'rn', 'r2']
const asks = (f: FormDef, id: string) => f.sections.some((s) => s.kind === 'fields' && s.fields.some((x) => x.id === id))
const hasSchedule = (f: FormDef) => f.sections.some((s) => s.kind === 'boards')
/** Its one circuit has a box for each thing a line of a schedule has. A charge point says its device and its cable in words, and its number with its name, so that nothing of it goes in a column of figures. */
const hasOne = (f: FormDef) => !hasSchedule(f) && asks(f, 'circuitNo') && asks(f, 'liveCsa')
/** The one circuit of a Minor Works and the lines of a schedule: what `circuitAcross` takes from the one to the other. */
export const crosses = (was: FormDef, form: FormDef): boolean => (hasOne(was) && hasSchedule(form)) || (hasSchedule(was) && hasOne(form))
/** On a Minor Works this box is for the impedance at the board. On every other form it is for the one at the origin. */
export const sameZe = (a: string, b: string): boolean => a.startsWith('meiwc') === b.startsWith('meiwc')

/**
 * What was said of the one circuit of a Minor Works goes on its line of a schedule, readings and all, and the other way about.
 * `id`: which of the job's circuits it is, if it is one. A schedule with several on it, and none of them that one, says nothing
 * of the circuit of a Minor Works.
 */
export function circuitAcross(from: Readonly<Data>, was: FormDef, form: FormDef, onto: Data, id?: string): void {
  if (hasOne(was) && hasSchedule(form)) {
    const said = inBoxes().filter(([, box]) => !blank(from[box]))
    if (!said.length) return
    const list = boards(onto).map((b) => ({ ...b, f: { ...b.f }, circuits: b.circuits.map((r) => ({ ...r })) }))
    const name = str(from.dbRef).trim()
    let b = list.find((x) => id && x.circuits.some((r) => r.cid === id))
    let row = b?.circuits.find((r) => r.cid === id)
    if (!row) {
      row = Object.fromEntries(CIRCUIT_COLS.map((c) => [c.id, ''])) as Row
      // what it has none of is said on a schedule, where a Minor Works leaves out the boxes
      const none = [...(from.ring === 'No' ? RING : []), ...(notHere(from.rcdType) ? ['rcdBs', 'rcdIdn', 'rcdRating', 'rcdMs', 'rcdBtn'] : []), ...(from.afddFitted === 'No' ? ['afdd'] : [])]
      for (const k of none) row[k] = 'N/A'
      b = list.find((x) => str(x.f.name).trim() === name)
      if (!b) {
        b = newBoard({ ...from, ...onto }, uid(), name || undefined)
        b.f.location = str(from.dbWhere)
        list.push(b)
      }
      b.circuits.push(row)
    }
    for (const [col, box] of said) {
      const v = str(from[box]).trim()
      row[col] = TICKS.has(col) && !notHere(v) ? (isCrossed(v) ? '✗' : '✓') : col === 'wiring' ? v.replace(/ \(.*\)$/, '') : v
      markExpected(row, col, isExpectedIn(from, box))
    }
    if (b && !sameZe(was.id, form.id) && !blank(from.ze)) b.f.zdb = str(from.ze)
    onto.boards = list
  }
  if (hasSchedule(was) && hasOne(form)) {
    const lines = boards(from).flatMap((b) => b.circuits.filter((r) => !isSpare(r)).map((r) => ({ b, r })))
    const x = lines.find((l) => id && l.r.cid === id) ?? (lines.length === 1 ? lines[0] : undefined)
    if (!x) return
    const put = (box: string, v: unknown) => asks(form, box) && !blank(v) && void (onto[box] = str(v))
    put('dbRef', x.b.f.name)
    if (blank(onto.dbWhere)) put('dbWhere', x.b.f.location)
    if (!sameZe(was.id, form.id)) put('ze', x.b.f.zdb)
    for (const [col, box] of inBoxes()) {
      const v = str(x.r[col]).trim()
      if (!v || !asks(form, box)) continue
      // the box of what there is none of is not there to be filled in, but for the one that says there is no RCD
      const none = notHere(v) && NA_COLS.has(col) && col !== 'rcdType'
      onto[box] = none ? '' : TICKS.has(col) && !notHere(v) ? (isCrossed(v) ? 'No' : 'Yes') : col === 'wiring' && str(onto[box]).startsWith(`${v} `) ? onto[box] : v
      markExpected(onto, box, !none && isExpectedIn(x.r, col))
    }
    for (const [box, cols] of [['ring', RING], ['afddFitted', ['afdd']]] as const) {
      const has = cols.map((k) => x.r[k]).filter((v) => !blank(v))
      if (has.length) put(box, has.every(notHere) ? 'No' : 'Yes')
    }
  }
}

/** What the app itself writes for what the work was, before which circuits it was on. */
const LEADS = new Set(['Work on', 'New circuits', 'New installation', 'Limited to'])
/**
 * What somebody wrote of the work, and apart from it the app's own words after that for which circuits it was on: those are of
 * one job, and are written anew on another. Nothing is `done` where the app wrote all of it.
 */
export function splitWork(v: unknown): { done: string; which: string } {
  const says = str(v).trim()
  const m = / — ([^—:\n]+: circuit [^\n]+ \(\d+(?:\.\d+)? A\)\.|[^—:\n]+ \(\d+ circuits?\)[^\n]*\.)$/.exec(says)
  const done = m ? says.slice(0, m.index).trim() : says
  return { done: m && LEADS.has(done) ? '' : done, which: m?.[1] ?? '' }
}
/** What was done, with the circuits after it that a certificate names. How many there are in all goes with nothing but a whole installation. */
export const joinWork = (done: string, now: unknown): string => {
  const { which } = splitWork(now)
  return which.includes(': circuit ') ? `${done} — ${which}` : done
}
const listsWork = (f: FormDef) => f.sections.some((s) => s.kind === 'table' && s.id === 'works' && s.columns.some((c) => c.id === 'what'))

/**
 * What was done is one box on most forms, and a line for each piece of work on a Minor Works for several. `own`: what the other
 * form begins with, which stands where nobody had written anything more than the app did.
 */
export function workAcross(from: Readonly<Data>, was: FormDef, form: FormDef, onto: Data, own: unknown): void {
  const { done, which } = splitWork(from.extent)
  if (asks(was, 'extent') && asks(form, 'extent') && which && !blank(own)) onto.extent = done ? joinWork(done, own) : own
  if (asks(was, 'extent') && listsWork(form) && done) {
    const list = rows(onto, 'works')
    const [first, ...rest] = list.length ? list : [{ rid: uid(), what: '', where: '', circuit: [from.circuitNo, from.circuitRef].map((x) => str(x).trim()).filter(Boolean).join('. ') } as Row]
    if (blank(first.what)) onto[tblKey('works')] = [{ ...first, what: done }, ...rest]
  }
  if (listsWork(was) && asks(form, 'extent')) {
    const lines = rows(from, 'works').map((r) => [r.what, r.where].map((x) => str(x).trim()).filter(Boolean).join(', ')).filter(Boolean)
    if (lines.length) onto.extent = joinWork(lines.join('; '), own)
  }
}
