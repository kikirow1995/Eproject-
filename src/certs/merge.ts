// Pulling from the project into a certificate that already has things on it.
// Blank boxes are filled. Where a box holds something different from the
// project, that is listed for the user to choose — nothing typed by hand is
// ever replaced without being shown first.

import type { Certificate, Project, Settings } from '../model/types'
import { autofill, fieldIds } from './autofill'
import { readingsMark } from './covers'
import { BOARD_FIELDS, blank, boards, CIRCUIT_COLS, observations, str, tblKey, type BoardSched, type FormDef, type ObsRow, type Row } from './schema'

export type Place = { kind: 'field'; id: string } | { kind: 'board'; board: string; id: string } | { kind: 'cell'; board: string; row: number; col: string }

export interface Change {
  at: Place
  /** What the box is, in words: "Kitchen sockets — Zs". */
  label: string
  from: string
  to: string
}

export interface PullPlan {
  /** Blank boxes the project can fill. */
  fills: Change[]
  /** Boxes that hold something different from the project. */
  diffs: Change[]
  /** Circuits and boards in the project that are not on the certificate. */
  newRows: { board: string; boardName: string; row: Row }[]
  newBoards: BoardSched[]
  /** Rows filled from a circuit that is no longer in the project. */
  gone: { board: string; row: number; label: string }[]
  /** Tables (equipment, alarms, luminaires) that are empty and can be listed from the project. */
  tables: { key: string; title: string; rows: Row[] }[]
  /** Open observations in the project that are not on the certificate. */
  newObs: ObsRow[]
}

/** Boxes whose starting text is written from the choice of circuits, not read from the project: never offered as a change. */
const WORDED = new Set(['workType', 'extent', 'schedTests', 'schedInspections'])

const show = (v: unknown) => (v === true ? 'Yes' : v === false ? 'No' : str(v))

export function planPull(form: FormDef, cert: Certificate, p: Project, s: Settings): PullPlan {
  const plan: PullPlan = { fills: [], diffs: [], newRows: [], newBoards: [], gone: [], tables: [], newObs: [] }
  const data = cert.data
  const fresh = autofill(form, p, s, cert.covers)
  const labels = new Map<string, string>()
  for (const sec of form.sections) if (sec.kind === 'fields') for (const f of sec.fields) if (!labels.has(f.id)) labels.set(f.id, f.label)

  // ── boxes ──
  for (const id of fieldIds(form)) {
    const nv = fresh[id]
    if (nv === undefined || nv === '' || nv === false) continue
    const cur = data[id]
    const label = labels.get(id) ?? id
    if (cur === undefined || cur === false || blank(cur)) {
      // a tick taken off by hand stays off; and whether the work is new or an addition is for the person to say
      if (!(cur === false && nv === true) && id !== 'workType') plan.fills.push({ at: { kind: 'field', id }, label, from: '', to: show(nv) })
    } else if (show(cur).trim() !== show(nv).trim() && !WORDED.has(id)) plan.diffs.push({ at: { kind: 'field', id }, label, from: show(cur), to: show(nv) })
  }

  // ── schedules ──
  if (form.sections.some((x) => x.kind === 'boards')) {
    const mine = boards(data)
    const theirs = (fresh.boards as BoardSched[] | undefined) ?? []
    for (const nb of theirs) {
      const ob = mine.find((b) => b.id === nb.id)
      if (!ob) {
        plan.newBoards.push(nb)
        continue
      }
      const bname = ob.f.name || nb.f.name || 'Board'
      for (const f of BOARD_FIELDS) {
        const nv = nb.f[f.id] ?? ''
        const cur = ob.f[f.id] ?? ''
        if (blank(nv) || cur.trim() === nv.trim()) continue
        const ch: Change = { at: { kind: 'board', board: ob.id, id: f.id }, label: `${bname} — ${f.label}`, from: cur, to: nv }
        if (blank(cur)) plan.fills.push(ch)
        else plan.diffs.push(ch)
      }
      for (const nr of nb.circuits) {
        const ri = ob.circuits.findIndex((r) => (r.cid ? r.cid === nr.cid : (r.no ?? '').trim() === nr.no))
        if (ri < 0) {
          plan.newRows.push({ board: ob.id, boardName: bname, row: nr })
          continue
        }
        const or = ob.circuits[ri]
        for (const col of CIRCUIT_COLS) {
          const nv = nr[col.id] ?? ''
          const cur = or[col.id] ?? ''
          if (blank(nv) || cur.trim() === nv.trim()) continue
          const ch: Change = { at: { kind: 'cell', board: ob.id, row: ri, col: col.id }, label: `${bname}, circuit ${or.no || nr.no} ${or.desc || nr.desc} — ${col.label}`, from: cur, to: nv }
          if (blank(cur)) plan.fills.push(ch)
          else plan.diffs.push(ch)
        }
      }
    }
    mine.forEach((ob) => {
      ob.circuits.forEach((r, ri) => {
        if (r.cid && !p.circuits.some((c) => c.id === r.cid)) plan.gone.push({ board: ob.id, row: ri, label: `${ob.f.name || 'Board'}, circuit ${r.no} ${r.desc}`.trim() })
      })
    })
  }

  // ── tables that are still empty ──
  for (const sec of form.sections) {
    if (sec.kind !== 'table') continue
    const key = tblKey(sec.id)
    const rowsNow = (data[key] as Row[] | undefined) ?? []
    const offer = (fresh[key] as Row[] | undefined) ?? []
    if (!rowsNow.length && offer.length) plan.tables.push({ key, title: sec.title, rows: offer })
  }

  // ── observations ──
  if (form.sections.some((x) => x.kind === 'observations')) {
    const cur = observations(data)
    plan.newObs = ((fresh.obs as ObsRow[] | undefined) ?? []).filter((x) => !cur.some((y) => y.text === x.text))
  }
  return plan
}

export const planSize = (plan: PullPlan): number => plan.fills.length + plan.diffs.length + plan.newRows.length + plan.newBoards.length + plan.gone.length + plan.tables.length + plan.newObs.length

export interface Take {
  /** Which of the differing boxes to overwrite, by their place in `plan.diffs`. */
  diffs: ReadonlySet<number>
  /** Add the circuits and boards that are not on the certificate. */
  added: boolean
  /** Take off the rows whose circuit has gone from the project. */
  gone: boolean
  tables: boolean
  obs: boolean
}

function put(data: Record<string, unknown>, at: Place, to: string, raw?: unknown) {
  if (at.kind === 'field') {
    data[at.id] = raw ?? to
    return
  }
  const list = boards(data)
  const b = list.find((x) => x.id === at.board)
  if (!b) return
  if (at.kind === 'board') b.f[at.id] = to
  else if (b.circuits[at.row]) b.circuits[at.row][at.col] = to
}

/** Carry a plan out on a certificate (inside a store change): the blanks, and whatever else was chosen. */
export function applyPull(cert: Certificate, form: FormDef, plan: PullPlan, take: Take, p: Project, s: Settings): void {
  const data = cert.data
  const fresh = autofill(form, p, s, cert.covers)
  // ticks keep their own kind (true, not "Yes")
  const raw = (at: Place) => (at.kind === 'field' && typeof fresh[at.id] === 'boolean' ? fresh[at.id] : undefined)
  for (const ch of plan.fills) put(data, ch.at, ch.to, raw(ch.at))
  plan.diffs.forEach((ch, i) => {
    if (take.diffs.has(i)) put(data, ch.at, ch.to, raw(ch.at))
  })
  if (take.gone && plan.gone.length) {
    const drop = new Map<string, Set<number>>()
    for (const g of plan.gone) drop.set(g.board, (drop.get(g.board) ?? new Set<number>()).add(g.row))
    for (const b of boards(data)) if (drop.has(b.id)) b.circuits = b.circuits.filter((_, i) => !drop.get(b.id)!.has(i))
  }
  if (take.added) {
    const list = boards(data)
    for (const n of plan.newRows) {
      const b = list.find((x) => x.id === n.board)
      if (!b) continue
      // in among the others by circuit number, where the numbers say where
      const mine = parseFloat(n.row.no)
      const at = b.circuits.findIndex((r) => parseFloat(r.no) > mine)
      if (isFinite(mine) && at >= 0) b.circuits.splice(at, 0, n.row)
      else b.circuits.push(n.row)
    }
    if (plan.newBoards.length) data.boards = [...list, ...plan.newBoards]
  }
  if (take.tables) for (const t of plan.tables) data[t.key] = t.rows
  if (take.obs && plan.newObs.length) data.obs = [...observations(data), ...plan.newObs]
  cert.pulled = { at: new Date().toISOString(), mark: readingsMark(p, cert.covers) }
}
