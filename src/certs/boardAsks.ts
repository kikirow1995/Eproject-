// What there is to say of a board before anything is read at it: what feeds it and where it is, the device that supplies it, an
// RCD for the whole of it, and a surge device. A job that is drawn says all of that. Where nothing is drawn it is asked, and a
// board at the origin has the supply device and the main switch that the certificate has already, so that nothing is asked
// twice. No screen code, so that it can be tested.

import { isSheet } from './names'
import { workedStill } from './quick'
import { blank, boards, notHere, str, type BoardSched, type FormDef, type Row } from './schema'

type Data = Record<string, unknown>

/** What a board says that is fed straight from the supply: the same word as on one from a job that is drawn. */
export const ORIGIN = 'Origin'
/** The device that supplies it, and the RCD for the whole of it. */
const [FED, RCD] = [['ocpdBs', 'ocpdType', 'ocpdRating'], ['rcdBs', 'rcdType', 'rcdRating', 'rcdIdn']]
export const boardName = (b: Pick<BoardSched, 'f'>): string => b.f.name?.trim() || 'Distribution board'

/** What a board at the origin has, by what has been said of the supply and of its main switch. `others`: only one of them can be where the main switch is. */
export function atOrigin(data: Data, others: readonly BoardSched[] = []): Row {
  const of = (id: string) => str(data[id]).trim()
  const kind = of('mainRcdType')
  const rcd: Row = notHere(kind) ? Object.fromEntries(RCD.map((k) => [k, 'N/A'])) : kind ? { rcdBs: of('mainBs'), rcdType: kind, rcdRating: of('mainRating'), rcdIdn: of('mainIdn') } : {}
  return { suppliedFrom: ORIGIN, location: others.some((x) => str(x.f.location).trim() === of('mainLocation')) ? '' : of('mainLocation'), ocpdBs: of('supplyBs'), ocpdType: of('supplyType'), ocpdRating: of('supplyRating'), ...rcd, zdb: of('ze'), ipf: of('ipf'), polarity: of('polaritySupply') === 'Yes' ? 'Yes' : '' }
}
/** What a board has that is fed by a circuit of another one, in the words of one from a job that is drawn. */
export const byCircuit = (from: BoardSched, r: Row): Row => ({ suppliedFrom: `${boardName(from)} circuit ${r.no}`, ocpdBs: r.bs ?? '', ocpdType: blank(r.type) ? 'N/A' : r.type, ocpdRating: r.rating ?? '' })

/** What follows from where it says that it is fed from. */
export function follows(b: BoardSched, list: readonly BoardSched[], data: Data): Row {
  const from = str(b.f.suppliedFrom).trim()
  if (from === ORIGIN) return atOrigin(data)
  const others = from ? list.filter((x) => x.id !== b.id && from.startsWith(boardName(x))) : []
  return others.flatMap((x) => x.circuits.map((r) => byCircuit(x, r))).find((x) => x.suppliedFrom === from) ?? {}
}
/** A board that is fed from there, with what follows from it in the boxes that have nothing in them. What followed from where it was fed from before goes with that. */
export function fedFrom(b: BoardSched, to: Row, was: Row = {}): BoardSched {
  const f: Row = { ...b.f, suppliedFrom: to.suppliedFrom }
  for (const [k, v] of Object.entries(was)) if (k !== 'suppliedFrom' && v && f[k] === v) f[k] = ''
  for (const [k, v] of Object.entries({ ...to, ...(b.f.phases === '3' || blank(to.suppliedFrom) ? {} : { phaseSeq: 'N/A' }) })) if (blank(f[k])) f[k] = v
  return { ...b, f }
}

/**
 * The device that feeds a board and the RCD for the whole of it stay the same as where they are said already, unless somebody has
 * written another. So do Zdb and Ipf at the origin, where they came from Ze and Ipf: one from the job has readings of its own, that
 * nobody would see change from here.
 */
export function keepBoards(was: Data, d: Data): void {
  const [before, now] = [boards(was), boards(d)]
  let any = false
  const next = now.map((b) => {
    const old = before.find((x) => x.id === b.id)
    const [a, z] = [old ? follows(old, before, was) : {}, follows(b, now, d)]
    const put = [...FED, ...RCD, ...(b.circuits.some((r) => r.cid) ? [] : ['zdb', 'ipf'])].flatMap((k) => ((z[k] ?? '') !== (a[k] ?? '') && (blank(b.f[k]) || b.f[k] === a[k]) && (b.f[k] ?? '') !== (z[k] ?? '') ? [[k, z[k] ?? '']] : []))
    if (!put.length) return b
    any = true
    return { ...b, f: { ...b.f, ...Object.fromEntries(put) } }
  })
  if (any) d.boards = next
}

/** The figures on its circuits that were worked out stay the same as what they were worked out from. */
export function keepWorked(was: Data, d: Data): void {
  const before = boards(was)
  let any = false
  const next = boards(d).map((b) => {
    const old = before.find((x) => x.id === b.id)
    if (!old || old === b) return b
    // a line that has moved up or down is another circuit, and nothing was written on it
    const circuits = b.circuits.map((r, i) => (old.circuits[i]?.no === r.no && old.circuits[i]?.desc === r.desc ? workedStill(r, old.circuits[i], b.f, old.f) : r))
    if (circuits.every((r, i) => r === b.circuits[i])) return b
    any = true
    return { ...b, circuits }
  })
  if (any) d.boards = next
}

/** Whether all of that goes on a form: one for an installation has it, and the sheet that goes with one. Small work says which board it was at, and what was read there. */
export const wholeBoard = (form: Pick<FormDef, 'id' | 'sections'>): boolean => isSheet(form.id) || form.sections.some((x) => x.kind === 'fields' && x.fields.some((f) => f.id === 'mainBs'))
/** What nobody has said of it yet, in the order it is asked. */
export function unsaid(b: BoardSched): string[] {
  const empty = (k: string) => blank(b.f[k])
  const rcd = notHere(b.f.rcdBs) || notHere(b.f.rcdType) ? [] : empty('rcdBs') && empty('rcdType') ? ['rcdType'] : RCD
  return ['suppliedFrom', 'location', 'ocpdBs', 'ocpdRating', ...rcd, 'spdType'].filter(empty)
}
/** The boxes to ask about now: nobody is asked for a device or an RCD before they have said what feeds the board, as both mostly follow from that. */
export function askNow(b: BoardSched): string[] {
  const list = unsaid(b).filter((k) => !blank(b.f.suppliedFrom) || !(FED.includes(k) || RCD.includes(k)))
  // a fuse of the oldest kind has no type, so that nothing waits for one
  return blank(b.f.ocpdType) && list.includes('ocpdBs') ? list.flatMap((k) => (k === 'ocpdBs' ? [k, 'ocpdType'] : [k])) : list
}

/** What sort of RCD there is for the whole of a board, or that there is none: then it has none of the figures of one either. */
export function withRcd(b: BoardSched, v: string): BoardSched {
  const f = { ...b.f }
  for (const k of RCD) if (v === 'N/A') f[k] = v
    else if (notHere(f[k])) f[k] = ''
  return { ...b, f: { ...f, rcdType: v } }
}
/** The surge devices there are, by what is on the front of one: the common ones first. */
export const SPDS = ['T2', 'T1+2', 'T1', 'T3']
/** Which surge device it has. One that is not there shows nothing. */
export const withSpd = (b: BoardSched, v: string): BoardSched => ({ ...b, f: { ...b.f, spdType: v, spdStatus: notHere(v) ? 'N/A' : notHere(b.f.spdStatus) ? '' : (b.f.spdStatus ?? '') } })
