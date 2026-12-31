// The quick way through a certificate, worked out: which steps there are for this one as it stands now, what is asked in each
// of them and what is left. It goes by what a form can be made of and never by which form it is, so that whatever can be
// written as a form can be gone through this way. No screen code, so that it can be tested.

import type { Certificate, Project, Settings } from '../model/types'
import { toneOf } from './answers'
import { unsaid, wholeBoard } from './boardAsks'
import { WHOSE } from './both'
import { checkCertificate, type CheckRow } from './check'
import { issuer } from './life'
import { asksLeft, chosen, isCrossed, itemsOf, leftIn, type List } from './lists'
import { MINOR } from './looks'
import { isSheet } from './names'
import { MAY_BE_EMPTY } from './parts'
import { gapsIn } from './quick'
import { askedFor, blank, boards, chkKey, CIRCUIT_COLS, FIRST_RESULT, hasSigned, isCode, isSpare, mayBeUnsigned, notHere, observations, partsOn, rolesOn, rowsOf, saidRows, str, type BoardSched, type ColumnDef, type FieldDef, type FormDef, type Row, type SectionDef } from './schema'
import { boxesOf, isResult, onceDone, tableOn, type Table } from './tables'
import { VERDICT } from './usualIn'

export { fillUsual, putUsual, stillUsual, takeOutUsual } from './usualIn'

type Data = Record<string, unknown>
type Part = SectionDef

export type StepKind = 'who' | 'boxes' | 'circuits' | 'readings' | 'list' | 'table' | 'found' | 'result' | 'look' | 'sign'

/** A box of the form, as it is gone through. */
export interface Asked {
  /** The part of the form it is in. */
  sec: string
  f: FieldDef
  /** It is on the screen without being looked for: there was nothing in it when this was opened, or what is in it is different every time. */
  asked: boolean
  empty: boolean
  /** Often left empty on purpose, so that nothing waits for it. */
  free: boolean
}
export interface Step {
  /** Stays the same while the certificate is filled in, so that the page stays where it is. */
  id: string
  kind: StepKind
  title: string
  /** The parts of the form that are gone through here. */
  parts: string[]
  /** Every box of it, in the order of the form. */
  boxes: Asked[]
  /** Tables that say "none" by being empty, and so have no step of their own. */
  tables: string[]
  left: number
  /** How it stands, in a word or two. */
  says: string
  done: boolean
  /** Nothing is missing, but there is an answer in it for somebody to see before it goes out: it is stopped at once. */
  look: boolean
}

/** The boxes about the customer and the place, wherever on the form they are. What the job is called is not one of them. */
const WHO: ReadonlySet<string> = new Set([...WHOSE].filter((id) => id !== 'jobRef'))
/** The question that a box for what "Other" is goes with. */
const otherOf = (f: FieldDef): string => /^(\w+)=Other$/.exec(f.when ?? '')?.[1] ?? ''
/** Different every time, so it is asked, whatever there is in it. Nobody chooses "Other" but to say what. */
const always = (f: FieldDef): boolean => !!f.ask || !!otherOf(f)
/** Where the supply number is asked for it goes with the address: whose network it is follows from it. */
const isWho = (f: FieldDef) => WHO.has(f.id) || WHO.has(otherOf(f)) || (f.id === 'mpan' && !f.quiet)
/** When the next one is due, and why then: said at the end, with what this one came to. */
const isNext = (f: FieldDef) => /^next[A-Z]/.test(f.id)
export const TESTERS: readonly string[] = ['instMft', 'instContinuity', 'instInsulation', 'instLoop', 'instRcd', 'instElectrode']
/** What is only known once the work is over. It has a step of its own, for whoever comes back to it then to find. */
export const AFTER: ReadonlySet<string> = new Set(['isoRestoredTime', 'isoTested'])
/** How many boxes are on the screen together, where they are of parts that could each be by themselves. */
const MOST = 6

/** A plain tick has no "not answered yet": nothing ticked is an answer. */
export const isPlain = (f: FieldDef): boolean => f.type === 'check' && !f.na
const on = (v: unknown) => v === true || v === 'Yes'

/** Two boxes of which one is read and not the other: R1+R2 of a circuit, or its R2 alone. */
const EITHER: Record<string, string> = { r1r2: 'r2', r2: 'r1r2' }
/** The readings of one circuit in the order they are taken, as on a schedule: what is worked out comes after what it is worked out from. */
const TURN = new Map(CIRCUIT_COLS.slice(FIRST_RESULT).flatMap((c, i) => (MINOR[c.id] ? [[MINOR[c.id], i] as const] : [])))
function inTurn(boxes: Asked[]): Asked[] {
  const mine = boxes.filter((b) => TURN.has(b.f.id)).sort((a, b) => TURN.get(a.f.id)! - TURN.get(b.f.id)!)
  let k = 0
  return boxes.map((b) => (TURN.has(b.f.id) ? mine[k++] : b))
}

/** The boxes of a part. `was`: the ones that have been asked since this was opened, which stay on the screen once they are filled in. */
function boxesIn(s: Extract<Part, { kind: 'fields' }>, data: Data, was?: ReadonlySet<string>): Asked[] {
  const here = askedFor(s.fields, data)
  /** What it waits for has not been answered yet, so that nobody knows whether it is wanted. */
  const waits = (f: FieldDef) => {
    const on = /^([^!=]+)!=/.exec(f.when ?? '')?.[1]
    return !!on && blank(data[f.id]) && blank(data[on]) && here.some((x) => x.id === on)
  }
  const ticked = here.some((f) => isPlain(f) && on(data[f.id]) && !was?.has(f.id))
  const tester = TESTERS.some((id) => !blank(data[id]))
  // what is bonded is ticked, or written beside them. The ones that are not are said by having no tick, so that nothing waits for them
  const bonded = (!blank(data.bondOther) && !notHere(data.bondOther)) || here.some((f) => f.type === 'check' && f.na && on(data[f.id]))
  const boxes = here.map((f) => {
    const empty = isPlain(f) ? !on(data[f.id]) : blank(data[f.id])
    const other = EITHER[f.id] && here.some((x) => x.id === EITHER[f.id]) ? EITHER[f.id] : ''
    // R2 alone is for whoever says that it is what was read
    const instead = !!other && empty && (f.id === 'r2' || !blank(data[other]))
    const seen = !!was?.has(f.id) || (f.id === 'r2' && !empty && !!was?.has(other))
    return {
      sec: s.id,
      f,
      asked: !f.auto && (!f.quiet || always(f)) && !waits(f) && (seen || (!instead && (always(f) || VERDICT.has(f.id) || (isPlain(f) ? !ticked : empty)))),
      empty,
      free: isPlain(f) || instead || (f.type === 'check' && bonded) || (!f.need && !AFTER.has(f.id) && (MAY_BE_EMPTY.has(f.id) || (tester && TESTERS.includes(f.id)))),
    }
  })
  return inTurn(boxes)
}
const isAsked = (b: Asked) => b.asked
const waiting = (b: Asked) => b.asked && b.empty && !b.free
/** One that comes up under its question is not counted: the rest would go to another step while somebody is answering them. */
const askedIn = (list: readonly Asked[]) => list.filter((b) => isAsked(b) && !otherOf(b.f)).length

/** The answer of a column where there is nothing to be said against what was looked at: a tick, or a Pass where it has one. */
export function goodIn(c: ColumnDef): string | undefined {
  if (c.type === 'tick') return '✓'
  if (c.type !== 'select' || !isResult(c)) return undefined
  return c.usual ?? c.options?.find((o) => !!o && toneOf(o) === '')
}
/** It is on the list, and that is all: it was in use, or could not be found. */
export const leftOut = (r: Row): boolean => r.result === 'Not tested'
const READ_ON_IT = new Set(['earth', 'irV', 'ir', 'leak', 'rcdMs'])
/** What there is not on a thing like this one: an item that is not earthed has no earth to measure, only a lead can have its ends the wrong way round, and one that was not tested has nothing that was found on it. Nobody is asked for it, and nothing is put down for it with the rest. */
export const notFor = (t: Table, c: ColumnDef, r: Row): boolean => blank(r[c.id]) && ((c.id === 'earth' && /^II/.test(r.cls ?? '')) || (c.id === 'polarity' && r.sort !== 'Lead' && t.columns.some((x) => x.id === 'sort')) || (leftOut(r) && (c.type === 'tick' || READ_ON_IT.has(c.id))) || onceDone(t, c, r))
/** What a line of a table waits for: what the form says it needs, and what it came to. */
const waitsFor = (c: ColumnDef): boolean => !!c.need || !!goodIn(c)
/** The columns a line is still to be given something in. Where the lines are always the same ones it is all of them, but for what there is to say about it. */
export const gapsOn = (t: Table, r: Row): ColumnDef[] => boxesOf(t).filter((c) => blank(r[c.id]) && (t.fixed ? c.id !== 'notes' && c.id !== 'remarks' : waitsFor(c) && !notFor(t, c, r)))
/** A table that says "none" by being empty, with nothing to be read or found in it. */
const saysNone = (t: Table) => !!t.none && !t.fixed && !boxesOf(t).some((c) => !!goodIn(c))

/** What was read on a board itself that is still to be written down, and, where all that a board is goes on the form, what nobody has said of it. */
export const boardGaps = (b: BoardSched, whole = true): string[] =>
  b.circuits.length ? [...(whole ? unsaid(b) : []), 'zdb', 'ipf', 'polarity', ...(b.f.phases === '3' ? ['phaseSeq'] : []), ...(!blank(b.f.spdType) && !notHere(b.f.spdType) ? ['spdStatus'] : [])].filter((k) => blank(b.f[k])) : []
/** What a circuit is, as far as the certificate needs it: what protects it, and the sizes of its conductors. */
export const detailGaps = (r: Row): string[] => (isSpare(r) ? [] : ['desc', 'bs', 'rating', 'live', 'cpc'].filter((k) => blank(r[k])))

const several = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
/** The heading of a part without the letter it has on the paper. */
export const plainTitle = (t: string): string => t.replace(/^[A-Z]\.\s+/, '')
/** What the longest headings of the model forms are called where there is little room, by the words they have in them. */
const SHORT: [has: RegExp, short: string][] = [
  [/^inspection schedule /i, 'Inspection schedule'],
  [/earthing and bonding arrangements$/i, 'Earthing and bonding'],
  [/^particulars of /i, 'Earthing, bonding, main switch'],
  [/^supply characteristics/i, 'The supply'],
  [/^type of premises, system/i, 'The system'],
  [/^departures, completion/i, 'Departures and completion'],
  [/^design, departures/i, 'Design and departures'],
  [/^design — /i, 'Design'],
  [/\bbath or shower\b/i, 'Bath or shower room'],
  [/ vented batteries$/i, 'Vented batteries'],
  [/ installation \(mechanical\)$/i, 'Mechanical installation'],
  [/ installation \(electrical\)$/i, 'Electrical installation'],
  [/ overvoltage and /i, 'Overvoltage and electric shock'],
  [/ compliance checklist$/i, 'Compliance checklist'],
  [/ notices at the consumer unit$/i, 'Notices at the consumer unit'],
  [/ repair of faults /i, 'Repair of faults'],
  [/ change of servicing /i, 'Change of servicing firm'],
  [/^over a 12-month period: items inspected$/i, 'Inspected over 12 months'],
  [/^over a 12-month period: items tested$/i, 'Tested over 12 months'],
  [/^variations, related documents/i, 'Variations and documents'],
  [/^products installed/i, 'Products installed'],
  [/ embedded generation /i, 'Generation at the site'],
  [/^recommendation for next inspection$/i, 'Next inspection'],
  [/^verification of an existing /i, 'An existing installation'],
  [/^luminaire schedule /i, 'Luminaires and their tests'],
]
const ROOM = 32
/** A heading with little room for it: "Extent and limitations of inspection and testing" is "Extent and limitations". */
export function shortTitle(x: Pick<Part, 'title'>): string {
  const t = plainTitle(x.title)
  if (t.length <= ROOM) return t
  const known = SHORT.find(([has]) => has.test(t))
  if (known) return known[1]
  const less = t.replace(/^Details of (the )?/, '')
  const cut = less.replace(/^(.{10,}?)( — | for | of | referred to | which ).*$/, '$1')
  return cut[0].toUpperCase() + cut.slice(1)
}

/** What a box is called where the heading it stands under on the form is not there to be read: whose telephone it is, and which address. */
export function nameOn(form: Pick<FormDef, 'sections'>, f: Pick<FieldDef, 'id' | 'label'>): string {
  if (f.label === 'Which is by') return 'The next one is due by'
  if (f.id === 'siteAddress' && f.label === 'Address') return 'Installation address'
  const whose = /^(client|owner)[A-Z]/.exec(f.id)?.[1]
  if (!whose || !/^(name|address|telephone|mobile|email)$/i.test(f.label)) return f.label
  const name = form.sections.flatMap((x) => (x.kind === 'fields' ? x.fields.filter((y) => y.id === `${whose}Name`) : []))[0]?.label ?? ''
  const who = /^(client|customer|owner)$/i.test(name) ? name : name === 'Name' ? 'Client' : 'Their'
  return f.label === 'Name' ? who : `${who} ${f.label.toLowerCase()}`
}

type Begun = Partial<Step> & Pick<Step, 'id' | 'kind' | 'title' | 'parts'>

export interface HowFar {
  /** The boxes that were empty when this was opened, and every one that has come up since. */
  was?: ReadonlySet<string>
  /** What the check found, where that is known already. */
  found?: readonly CheckRow[]
}

export function quickSteps(form: FormDef, cert: Certificate, p: Project, s: Settings, o: HowFar = {}): Step[] {
  const { data } = cert
  const parts = partsOn(form, data)
  // an extra sheet is there for what is put on it: with nothing on it, it is not done
  const more = isSheet(form.id)
  const step = (x: Begun): Step => {
    const bare = more ? parts.filter((y) => y.kind === 'table' && x.tables?.includes(y.id) && !saidRows(y, data).length).length : 0
    const left = x.left ?? (x.boxes ?? []).filter(waiting).length + bare
    // what is only for the few that need it
    const none = !!x.boxes?.length && !x.tables?.length && x.boxes.every((b) => b.empty)
    return { boxes: [], tables: [], look: false, ...x, left, done: x.done ?? !left, says: x.says ?? (bare && left === bare ? 'Nothing on it yet' : left ? several(left, 'box', 'boxes') : none ? 'Can be left empty' : 'Filled in') }
  }

  // ── the boxes, put where they are asked: who and where first, what it came to last, and the rest where they are ──
  const [who, result, rest] = [new Map<string, Asked[]>(), new Map<string, Asked[]>(), new Map<string, Asked[]>()]
  // how many lights there are is known once they are on the list, and is one press then
  const listed = parts.some((x) => x.kind === 'table' && x.id === 'luminaires')
  const isLate = (f: FieldDef) => isNext(f) || (listed && f.id === 'elCount')
  for (const x of parts) {
    if (x.kind !== 'fields') continue
    const all = boxesIn(x, data, o.was)
    if (x.fields.some((f) => VERDICT.has(f.id))) {
      result.set(x.id, all)
      continue
    }
    // a part that is mostly about the next one is kept together
    const whole = x.fields.filter(isNext).length * 2 >= x.fields.length
    const late = (b: Asked) => whole || isNext(b.f) || (b.asked && isLate(b.f))
    const [next, mine, others] = [all.filter(late), all.filter((b) => !late(b) && isWho(b.f)), all.filter((b) => !late(b) && !isWho(b.f))]
    if (next.length) result.set(x.id, next)
    if (mine.length) who.set(x.id, mine)
    if (others.length) rest.set(x.id, others)
  }
  const beside = [...who.keys()].flatMap((id) => rest.get(id) ?? [])
  // what else those parts ask is asked with them, where that is not too much at once
  if (askedIn([...who.values()].flat()) + askedIn(beside) <= MOST)
    for (const id of who.keys()) {
      const all = parts.find((x) => x.id === id) as Extract<Part, { kind: 'fields' }>
      const here = new Set([...who.get(id)!, ...(rest.get(id) ?? [])])
      who.set(id, all.fields.flatMap((f) => [...here].filter((b) => b.f.id === f.id)))
      rest.delete(id)
    }

  const whose = [...who.values()].flat()
  const co = issuer(cert, p, s)
  const missing = [!!cert.rev && blank(cert.reason), blank(co.name) || blank(co.address)].filter(Boolean).length
  const whoLeft = whose.filter(waiting).length
  const first = step({ id: 'who', kind: 'who', title: 'Who and where', parts: [...who.keys()], boxes: whose, left: whoLeft + missing, look: whose.some((b) => stays(b, o.was)), ...(missing && !whoLeft ? { says: cert.rev && blank(cert.reason) ? 'Why it is changed' : 'Your company' } : {}) })

  // ── the rest, in the order of the form. What was found comes after everything it is found by ──
  const order = [...parts]
  const found = order.findIndex((x) => x.kind === 'observations')
  const last = order.reduce((at, x, i) => (x.kind === 'checklist' || x.kind === 'boards' || (x.kind === 'table' && !saysNone(x)) ? i : at), -1)
  if (found >= 0 && last > found) order.splice(last, 0, ...order.splice(found, 1))

  const steps: Step[] = [first]
  let open: Step | undefined
  /** Parts with nothing to ask, waiting for one next to them to go with. */
  let held: { x: Part; boxes: Asked[] }[] = []
  const put = (to: Step, x: Part, boxes: Asked[]): Step => {
    const all = [...to.boxes, ...boxes]
    return step({
      ...to,
      parts: [...to.parts, x.id],
      boxes: all,
      tables: x.kind === 'table' ? [...to.tables, x.id] : to.tables,
      look: to.look || boxes.some((b) => stays(b, o.was)) || (x.kind === 'table' && !saidRows(x, data).length),
      left: undefined,
      says: undefined,
      done: undefined,
    })
  }
  const begin = (x: Part): Step => ({ id: `b:${x.id}`, kind: 'boxes', title: shortTitle(x), parts: [], boxes: [], tables: [], left: 0, says: '', done: true, look: false })
  const settle = () => {
    // a list of what there is none of goes under the list or the table before it, where there are no boxes for it to go with
    const before = steps[steps.length - 1]
    if (!open && held.length && held.every(({ x }) => x.kind === 'table') && (before.kind === 'table' || before.kind === 'list')) {
      const none = held.filter(({ x }) => !saidRows(x as Table, data).length).length
      steps[steps.length - 1] = { ...before, parts: [...before.parts, ...held.map(({ x }) => x.id)], tables: held.map(({ x }) => x.id), look: before.look || none > 0 }
      held = []
      return
    }
    // nothing but parts with nothing to ask: they are there to be looked at, and passed over
    const real = held.filter(({ x, boxes }) => x.kind === 'table' || boxes.some((b) => !b.f.auto))
    if (real.length) open = real.reduce((to, { x, boxes }) => put(to, x, boxes), begin(real[0].x))
    held = []
    if (open) steps.push(open)
    open = undefined
  }
  for (const x of order) {
    if (x.kind === 'text' || x.kind === 'signatures') continue
    if (x.kind === 'fields' || (x.kind === 'table' && saysNone(x))) {
      const boxes = x.kind === 'fields' ? rest.get(x.id) : []
      if (!boxes) continue
      const n = askedIn(boxes)
      // a part with nothing to ask makes the one before it no longer
      if (open && (!n || askedIn(open.boxes) + n <= MOST) && !boxes.some((b) => AFTER.has(b.f.id))) open = put(open, x, boxes)
      else if (!n) held.push({ x, boxes })
      else {
        if (open) steps.push(open)
        open = put(held.reduce((to, h) => put(to, h.x, h.boxes), begin(x)), x, boxes)
        held = []
      }
      continue
    }
    settle()
    steps.push(...stepsFor(x, data))
  }
  settle()

  // ── how it came out, what the check has to say, and who signs ──
  const out = [...result.values()].flat()
  if (out.some((b) => !b.f.auto)) {
    const judged = out.some((b) => VERDICT.has(b.f.id))
    // one that asks for more than when the next one is due goes by its own name
    const asks = !judged && out.some((b) => !isLate(b.f)) && parts.find((x) => x.id === [...result.keys()][0])
    steps.push(step({ id: 'result', kind: 'result', title: judged ? 'How it came out' : asks ? shortTitle(asks) : 'When it is next due', parts: [...result.keys()], boxes: out, look: out.some((b) => stays(b, o.was)) }))
  }
  const signs = parts.filter((x): x is Extract<Part, { kind: 'signatures' }> => x.kind === 'signatures')
  const points = (o.found ?? checkCertificate(form, cert, p, undefined, s.company)).filter((r) => !signs.some((x) => x.id === r.section))
  steps.push(step({ id: 'look', kind: 'look', title: 'Does it look right?', parts: [], left: points.length, says: points.length ? several(points.length, 'thing to look at', 'things to look at') : 'Nothing to look at' }))
  const unsigned = signs.flatMap((x) => rolesOn(x, data)).filter((r) => !mayBeUnsigned(r) && !hasSigned(r, data)).length
  steps.push(step({ id: 'sign', kind: 'sign', title: 'Sign and issue', parts: signs.map((x) => x.id), left: unsigned, done: false, says: unsigned ? several(unsigned, 'signature') : 'Ready' }))
  return steps

  function stepsFor(x: Part, d: Data): Step[] {
    const at = { title: shortTitle(x), parts: [x.id] }
    switch (x.kind) {
      case 'boards':
        return circuitSteps(x.id, d, wholeBoard(form)).map(step)
      case 'checklist':
        return [step({ ...at, ...listStands(x, d), id: `l:${x.id}`, kind: 'list' })]
      case 'table':
        return [step({ ...at, ...tableStands(tableOn(x, d), d), id: `t:${x.id}`, kind: 'table' })]
      case 'observations': {
        const list = observations(d)
        const bare = list.filter((r) => blank(r.text)).length
        return [step({ ...at, id: `o:${x.id}`, kind: 'found', title: 'What was found', left: more && !list.length ? 1 : bare, look: !list.length, says: bare ? `${several(bare, 'one', 'some')} to describe` : list.length ? several(list.length, 'observation') : more ? 'Nothing on it yet' : 'Nothing' })]
      }
      default:
        return []
    }
  }
}

/** Something in it already that is different every time, and nobody has been asked about yet. */
const stays = (b: Asked, was?: ReadonlySet<string>) => b.asked && !b.empty && !was?.has(b.f.id)

function circuitSteps(id: string, data: Data, whole: boolean): Begun[] {
  const list = boards(data)
  const rows = list.flatMap((b) => b.circuits.filter((r) => !isSpare(r)))
  const bare = list.filter((b) => !b.circuits.length).length
  const [thin, open, over] = [rows.filter((r) => detailGaps(r).length).length, rows.filter((r) => gapsIn(r) > 0).length, list.filter((b) => boardGaps(b, whole).length).length]
  const none = !list.length || bare === list.length
  const what: Begun = { id: `c:${id}`, kind: 'circuits', title: 'The circuits', parts: [id], left: none ? 1 : bare + thin, says: none ? 'Nothing on it yet' : [several(rows.length, 'circuit'), thin ? `${thin} not finished` : ''].filter(Boolean).join(', ') }
  // there is nothing to be read until there is something to read it on
  if (!rows.length) return [what]
  return [what, { id: `r:${id}`, kind: 'readings', title: 'The readings', parts: [id], left: open + over, says: open ? `${open} of ${several(rows.length, 'circuit')} to finish` : over ? `${over === 1 ? 'The board' : several(over, 'board')} to finish` : 'All filled in' }]
}

/** How far a list has got: what has no answer, and what an answer is still to have written beside it. */
function listStands(s: List, data: Data): Pick<Step, 'left' | 'says'> {
  if (s.pick) {
    const n = chosen(s, data).length
    return { left: (n ? 0 : 1) + asksLeft(s, data).length, says: n ? `${n} ticked` : 'Nothing ticked yet' }
  }
  const items = itemsOf(s, data)
  const [open, bare] = [leftIn(s, data, items).length, asksLeft(s, data).length]
  const wrong = items.filter((it) => isCode(data[chkKey(s.id, it.no)]) || isCrossed(data[chkKey(s.id, it.no)])).length
  return { left: open + bare, says: open === items.length ? several(open, 'item') : open ? `${open} of ${items.length} left` : bare ? `${bare} to write in` : wrong ? `${wrong} not right` : 'All looked at' }
}

function tableStands(t: Table, data: Data): Pick<Step, 'left' | 'says'> {
  const lines = t.fixed ? rowsOf(t, data) : saidRows(t, data)
  const open = lines.filter((r) => gapsOn(t, r).length).length
  return { left: lines.length ? open : t.none ? 0 : 1, says: !lines.length ? (t.none ? t.none.replace(/\.$/, '') : 'Nothing on it yet') : open ? `${open} of ${several(lines.length, 'line')} to finish` : several(lines.length, 'line') }
}

/** The step that goes by a name, or the one that has taken over that part of the form. */
const takenBy = (steps: readonly Step[], id: string): Step | undefined => steps.find((x) => x.id === id) ?? steps.find((x) => x.parts.includes(id.replace(/^\w:/, '')))
/** Where the page is to be. */
export const stepAt = (steps: readonly Step[], id: string): number => {
  const to = takenBy(steps, id)
  return to ? steps.indexOf(to) : 0
}
/** The steps that somebody has been to, by the names they have now: once it is filled in, what was a step of its own goes in with another. */
export const beenTo = (steps: readonly Step[], ids: readonly string[]): Set<string> => new Set(ids.map((id) => takenBy(steps, id)?.id ?? id))
/** What more can always be put on. With one appliance of ten on it a list has everything that it asks for, and is not done with. */
const grows = (x: Step): boolean => x.kind === 'table' || x.kind === 'circuits' || x.kind === 'found'
/** Where it opens for somebody who has been in it before: where they were, unless there is nothing left to do there. What they had gone past with something left in it is said at the end. Once everybody has signed, what is only known afterwards is what they come back for. */
export function backTo(steps: readonly Step[], left?: { at: string; seen: readonly string[] }): Step {
  const open = steps.filter((x) => !x.done)
  const signed = steps.some((x) => x.id === left?.at && x.kind === 'sign' && !x.left)
  const later = signed ? open.find((x) => x.boxes.some((b) => AFTER.has(b.f.id))) : undefined
  return later ?? steps.find((x) => x.id === left?.at && (!x.done || grows(x))) ?? open.find((x) => !left?.seen.includes(x.id)) ?? open[0] ?? steps[steps.length - 1]
}
/** The first with something in it to do, going on from `from`. The last of all is where it is signed. */
export function nextStep(steps: readonly Step[], from: number, seen: ReadonlySet<string> = new Set()): number {
  const i = steps.findIndex((x, k) => k > from && (!x.done || (x.look && !seen.has(x.id))))
  return i < 0 ? steps.length - 1 : i
}
/** What a step has in it, said beside its name on the way to it: a heading as it stands in the middle of a sentence. */
export const inWords = (t: string): string => (/^[A-Z][a-z’]/.test(t) || /^A /.test(t) ? t[0].toLowerCase() + t.slice(1) : t)
export const valueOf = (data: Data, f: FieldDef): string => str(data[f.id]).trim()
