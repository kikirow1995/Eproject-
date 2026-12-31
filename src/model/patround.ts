// A round of the appliances with a tester: what there is to test, room by room on the way round, and how far it has got. Nothing is
// kept of the round itself. What has been tested on this visit has a test of these few weeks on its record, so a round that was left
// half way is there to go on with, on whichever phone it is opened.

import { addMonths } from '../certs/due'
import { readingText } from '../elec/bs7671'
import { centroid, dist } from '../geom/geom'
import { addTest, byRoom, correctTest, dueState, readOff, startTest, type InRoom } from './assets'
import { onRegister } from './library'
import { today } from './ops'
import type { Asset, Elec, ID, PatRecord, Project } from './types'

/** What a round is of: whatever plugs in. */
export const toTest = (a: Pick<Asset, 'category' | 'plain'>): boolean => a.category === 'appliance' && onRegister(a)

/** Why something was not tested: in the words that the certificate has for it. */
export const WHY_NOT = ['Not found', 'In use', 'No access', 'Taken out of use'] as const
/** What was put right on one there and then, before it passed, and what became of one that failed: in the same way. */
export const PUT_RIGHT = ['Fuse changed', 'Plug changed', 'Lead changed', 'Repaired and passed'] as const
export const FAILED_SO = ['Taken out of use', 'Sent for repair', 'Replaced', 'Scrapped', 'Client told'] as const

/** How one of them stands on this visit. */
export type Tested = 'todo' | 'pass' | 'fail' | 'missed'
export function testedNow(a: Pick<Asset, 'pat' | 'missed'>, now = today()): Tested {
  const since = addMonths(now, -1)
  const last = a.pat[0]
  if (last && last.date >= since) return last.result
  return a.missed && a.missed.on >= since ? 'missed' : 'todo'
}

/** Whether it wants testing: it is due, or nobody has ever tested it. One that has a date a long way off can wait. */
export const wantsTest = (a: Pick<Asset, 'pat' | 'nextDue'>, now = today()): boolean => (a.nextDue ? dueState(a, now) !== 'ok' : !a.pat.length || dueState({ nextDue: addMonths(a.pat[0].date, 12) }, now) !== 'ok')

export interface Round {
  rooms: InRoom[]
  /** All of them in the order that they are come to. */
  list: Asset[]
  /** How many have been seen to on this visit, and how many of those failed or could not be tested. */
  done: number
  failed: number
  missed: number
}

/** Where a round of a storey begins, if there is anything to test there. */
const WAY_IN = new Set(['hall', 'landing', 'corridor'])
/** The rooms of a storey in an order to walk them in: from the hall to the nearest, and from there to the nearest that is left. */
function onTheWay(p: Project, rooms: InRoom[]): InRoom[] {
  const at = new Map(p.buildings.flatMap((b) => b.levels.flatMap((l) => l.rooms.map((r) => [r.id, { q: centroid(r.poly), way: WAY_IN.has(r.type) }] as const))))
  const far = (a: InRoom, b: InRoom) => {
    const [q, r] = [at.get(a.id), at.get(b.id)]
    return q && r ? dist(q.q, r.q) : Infinity
  }
  const left = [...rooms]
  const out = left.splice(Math.max(0, left.findIndex((r) => at.get(r.id)?.way)), 1)
  while (left.length) {
    const from = out[out.length - 1]
    const near = left.reduce((best, r, i) => (far(from, r) < far(from, left[best]) ? i : best), 0)
    out.push(...left.splice(near, 1))
  }
  return out
}

/** The round: every one of them, or with `due` those that want testing and those that have been seen to already. In each room what is due first comes first. */
export function patRound(p: Project, { due = false, now = today() }: { due?: boolean; now?: string } = {}): Round {
  const of = p.assets.filter((a) => toTest(a) && (!due || wantsTest(a, now) || testedNow(a, now) !== 'todo'))
  const when = (a: Asset) => (testedNow(a, now) === 'todo' ? '' : 'z') + (a.nextDue || (a.pat.length ? '9' : ''))
  const by = byRoom(p, of)
  const rooms: InRoom[] = []
  // one storey at a time
  for (let i = 0; i < by.length; ) {
    let j = i + 1
    while (j < by.length && by[j].where === by[i].where && by[j].buildingId === by[i].buildingId) j++
    rooms.push(...onTheWay(p, by.slice(i, j)))
    i = j
  }
  for (const r of rooms) r.items = r.items.map((a) => ({ a, w: when(a) })).sort((x, y) => (x.w < y.w ? -1 : x.w > y.w ? 1 : 0)).map((x) => x.a)
  const list = rooms.flatMap((r) => r.items)
  const how = list.map((a) => testedNow(a, now))
  return { rooms, list, done: how.filter((x) => x !== 'todo').length, failed: how.filter((x) => x === 'fail').length, missed: how.filter((x) => x === 'missed').length }
}

/** The next one round from this that nobody has been to yet: in the same room before any other, and round to the beginning again at the end. */
export function nextRound(r: Pick<Round, 'rooms' | 'list'>, id: ID | undefined, now = today()): Asset | undefined {
  const room = r.rooms.find((x) => x.items.some((a) => a.id === id))
  const at = r.list.findIndex((a) => a.id === id)
  const left = (a: Asset) => a.id !== id && testedNow(a, now) === 'todo'
  return room?.items.find(left) ?? [...r.list.slice(at + 1), ...r.list.slice(0, Math.max(0, at))].find(left)
}

/** It could not be tested, and why. */
export const missTest = (a: Asset, why: string, on = today()): void => void (a.missed = { on, why })

// ───────────────────────── One test ─────────────────────────

/** A test while it is being done: nobody has said yet whether the look over it was in order. `usual`: what it starts with because that is usual for such a thing, and not because anybody has seen it on this one. */
export type PatDraft = Omit<PatRecord, 'visual'> & { visual?: boolean; usual?: { cls: boolean; fuse: boolean } }

/** What the tester is set to unless it is told otherwise, volts. */
const VOLTS = 500

/** A test of one as far as it can be filled in before it is done. `after`: the one done just before it, with the same tester by the same person. */
export function startPat(p: Project, a: Asset, by = '', tester = '', after?: Pick<PatRecord, 'date' | 'by' | 'with' | 'irV'>): { rec: PatDraft; months: number } {
  const { rec, months } = startTest(p, a, by, after)
  const { visual: _, ...rest } = rec
  const used = after ? after.with : tester
  const own = a.pat[0]
  const usual = { cls: !own && !a.elec?.read?.cls, fuse: !!rec.fuse && rec.fuse !== 'N/A' && !own?.fuse }
  return { rec: { ...rest, irV: after?.irV ?? VOLTS, ...(used ? { with: used } : {}), usual }, months }
}

/** What goes on the record: what was said and read, and nothing that was not. Whoever passes one, or fails it for a reading, has looked it over: anything wrong that they saw has been said. */
export function patRecord(a: Asset, d: PatDraft, result: PatRecord['result']): PatRecord {
  const { visual, usual: _, ...x } = d
  const r: PatRecord = { ...x, result, visual: visual !== false && x.plug !== false && x.lead !== false, note: x.note.trim(), by: x.by.trim() }
  // one that has no earth has no reading of it, and the volts are of a reading that was taken
  if (r.cls !== 'I' && toTest(a)) delete r.earthOhm
  if (r.irMOhm === undefined) delete r.irV
  for (const k of ['fuse', 'label', 'did', 'with'] as const) if (!r[k]?.trim()) delete r[k]
  for (const k of ['earthOhm', 'irMOhm', 'leakMa', 'plug', 'lead', 'polarity', 'works'] as const) if (r[k] === undefined) delete r[k]
  return r
}

/** Put a test on its record, in place of the one at `fix` where it puts that right. `plate`: what is known of it now. Whoever tested it as one class has seen that it is. */
export function keepTest(p: Pick<Project, 'assets'>, id: ID, r: PatRecord, months: number, plate: Elec | undefined, fix?: number): void {
  const a = p.assets.find((x) => x.id === id)
  if (!a) return
  // one from before says how it was then
  if (toTest(a) && !fix) a.elec = readOff(plate, { cls: r.cls })
  if (fix === undefined) addTest(a, r, months)
  else correctTest(a, fix, r, months)
}

/** What was seen and read, on one line: "Looks right · earth 0.08 Ω · insulation >999 MΩ". */
export function testWords(r: PatRecord): string {
  const wrong = [r.plug === false && 'plug', r.lead === false && 'lead'].filter(Boolean).join(' and ')
  return [
    r.visual ? 'Looks right' : wrong ? `Wrong: its ${wrong}` : 'Does not look right',
    r.earthOhm !== undefined && `earth ${readingText('ohm', r.earthOhm)} Ω`,
    r.irMOhm !== undefined && `insulation ${readingText('ir', r.irMOhm)} MΩ${r.irV && r.irV !== VOLTS ? ` at ${r.irV} V` : ''}`,
    r.leakMa !== undefined && `leakage ${r.leakMa} mA`,
    r.polarity !== undefined && `polarity ${r.polarity ? 'right' : 'wrong'}`,
    r.works !== undefined && (r.works ? 'works' : 'does not work'),
    r.fuse && (r.fuse === 'N/A' ? 'no fuse' : `${r.fuse} A fuse`),
    r.did && r.did.toLowerCase(),
    r.label && `label ${r.label}`,
    r.note,
  ]
    .filter(Boolean)
    .join(' · ')
}
