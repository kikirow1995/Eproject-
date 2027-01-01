// Pulling from the project into a certificate that already has things on it.
// Blank boxes are filled. Where a box holds something different from the
// project, that is listed for the user to choose — nothing typed by hand is
// ever replaced without being shown first. A certificate keeps what it was
// last given, so a box that has changed in the project since can be told from
// one that was typed over on the certificate.

import { today } from '../model/ops'
import type { Certificate, ID, Project, Settings } from '../model/types'
import { autofill, boxesAbout, circuitSays, circuitValues, DAY_READINGS, fieldIds, gave, selfOf, tableSeeds, withoutReadings, wording } from './autofill'
import { movedOn, readingsMark, takesCircuits } from './covers'
import { joinWork, splitWork } from './cuts'
import { minorWorksValues, MW_BOX, projectObservations } from './gives'
import { testedWith, visitEnds } from './patRows'
import { BOARD_FIELDS, BOARD_RESULTS, blank, boards, CIRCUIT_COLS, expectedIn, isExpectedIn, keepCode, markExpected, NA_BOARD, NA_COLS, notHere, observations, RESULT_COLS, rows, rowsOf, str, tblKey, type BoardSched, type FormDef, type ObsRow, type Row } from './schema'
import { isSpareLine, withoutTaken } from './spare'
import { isAboutTester } from './testers'

type ObsPart = 'code' | 'text' | 'where' | 'circuit' | 'item'

export type Place =
  | { kind: 'field'; id: string }
  | { kind: 'board'; board: string; id: string }
  | { kind: 'cell'; board: string; row: number; col: string }
  /** A box in one of the other tables. */
  | { kind: 'line'; table: string; row: number; col: string }
  | { kind: 'obs'; oid: string; id: ObsPart }

export interface Change {
  at: Place
  /** What the box is, in words: "Kitchen sockets — Zs". */
  label: string
  from: string
  /** Empty: there is nothing there in the project any more. */
  to: string
  /** The box is as the project last left it, so it is ticked to start with. */
  on?: boolean
}

export interface PullPlan {
  /** Blank boxes the project can fill. */
  fills: Change[]
  /** Boxes that hold something different from the project. */
  diffs: Change[]
  /** Readings that were already in the project when a certificate was started afresh, and are still the same. */
  before: Change[]
  /** Circuits and boards in the project that are not on the certificate. */
  newRows: { board: string; boardName: string; row: Row }[]
  newBoards: BoardSched[]
  /** Rows filled from a circuit that has gone, or is on another board now. */
  gone: { board: string; row: number; label: string }[]
  /** Equipment, alarms and luminaires in the project that are not listed yet. */
  tables: { key: string; title: string; rows: Row[]; more: boolean }[]
  /** Open observations in the project that are not on the certificate. */
  newObs: ObsRow[]
  /** Observations on the certificate that have been put right or deleted in the project. */
  goneObs: { oid: string; label: string }[]
  /** Lines of its lists that the job gave it for something that has been deleted since. `found`: it has a result, or something that was written here. */
  goneThings: { table: string; row: number; label: string; found: boolean }[]
}

export interface PullOpts {
  /** The circuits to fill it for, where they are being changed at the same time. */
  covers?: ID[]
  /** What a form that is not for circuits is about, where another is picked at the same time: a circuit (safe isolation), or a piece of equipment (EV, fire alarm). */
  of?: ID
  /** List the description of the work wherever it differs, even where it was written by hand: what the certificate is for has just been changed. */
  worded?: boolean
}

/** Boxes whose starting text is written from the choice of circuits, not read from the project. */
const WORDED = ['workType', 'extent'] as const
/** What somebody wrote was done, with the circuits that `to` names after it in place of the ones it was on, where those are still as the app put them there (`from`). */
function moved(says: string, to: unknown, ...from: unknown[]): string {
  const { done, which } = splitWork(says)
  return done && which && from.some((x) => splitWork(x).which === which) ? joinWork(done, to) : says
}

const show = (v: unknown) => (v === true ? 'Yes' : v === false ? 'No' : str(v)).trim()
const same = (a: unknown, b: unknown) => show(a) === show(b)
const none = (v: unknown) => v === false || blank(v)

/** Observations in the project that a certificate does not have yet. One reworded on the certificate is still the same one. */
export function newObservations(p: Project, data: Record<string, unknown>): ObsRow[] {
  const have = observations(data)
  return projectObservations(p).filter((x) => !have.some((o) => (o.oid ? o.oid === x.oid : o.text.trim() === x.text.trim())))
}

/** Put observations of the job on a certificate, and against the items they stand for. */
export function bringIn(data: Record<string, unknown>, list: readonly ObsRow[]): void {
  data.obs = [...observations(data), ...list.map((o) => ({ ...o }))]
  for (const o of list) keepCode(data, o.item)
}

/** What a line of a table is about, and where it is, in whichever columns it has for them. */
const lineSays = (r: Row) => [r.desc ?? r.type ?? r.what ?? r.item, r.location ?? r.where].map((v) => (v ?? '').trim())

/** The line of a table that stands for the same thing: by what it was filled from, or for one typed by hand by how it reads. */
function lineFor(list: readonly Row[], x: Row, taken: ReadonlySet<number>): number {
  const byId = list.findIndex((r) => !!r.rid && r.rid === x.rid)
  if (byId >= 0) return byId
  const says = lineSays(x)
  // two that say nothing are not the same thing for that
  const alike = (r: Row) => (x.tag ? r.tag?.trim() === x.tag : says.some(Boolean) && lineSays(r).join('|') === says.join('|'))
  return list.findIndex((r, i) => !r.rid && !taken.has(i) && alike(r))
}

/** The lists that have a line for each thing that is drawn or on the register, known by its own. */
const OF_THINGS: ReadonlySet<string> = new Set(['items', 'alarms', 'extinguishers', 'luminaires', 'fittings', 'devices'])
/** Which lines of a list the job gave it for something that has been deleted since. One that somebody wrote is theirs. */
function linesGone(p: Project, id: string, data: Record<string, unknown>, got: Record<string, unknown> | undefined): number[] {
  if (!OF_THINGS.has(id)) return []
  const [was, there] = [new Set(rows(got ?? {}, id).map((r) => r.rid)), new Set([...p.assets, ...p.points].map((x) => x.id))]
  return rows(data, id).flatMap((r, i) => (r.rid && was.has(r.rid) && !there.has(r.rid) ? [i] : []))
}

/** The lines of one list that the job has something new for since it was last filled from it. */
export interface NewOnList {
  /** The part of the form that the list is. */
  id: string
  title: string
  /** What there is on the job that was not there then, and is not on the list. */
  more: Row[]
  /** What has been tested since, or could not be. */
  came: Row[]
  /** What something else has been said of since: its make, or another name for the room that it is in. */
  now: Row[]
  /** What is on the list still, and was deleted from the job. */
  gone: Row[]
}
/**
 * What has come on the job for the lists of a certificate since it was last filled from it: an alarm that was drawn, or an appliance that
 * was tested. It goes by what the job gave then, so that a line somebody took off since is not said to be new, nor one that they wrote
 * themselves. A job sheet is for its own day, and what is used on the next is no news to it. Nor is what was added since to an amendment,
 * which is of what was there when it went out, and once its visit is a while ago nothing is.
 */
export function newOnLists(form: FormDef, cert: Certificate, p: Project): NewOnList[] {
  const got = cert.pulled?.got
  const lists = form.sections.filter((s) => s.kind === 'table' && Array.isArray(got?.[tblKey(s.id)]))
  if (!lists.length || takesCircuits(form.id) || form.id === 'handover' || (cert.rev && today() > visitEnds(cert))) return []
  const seeds = tableSeeds(form, p, selfOf(cert))
  return lists.flatMap((s): NewOnList[] => {
    if (s.kind !== 'table') return []
    const [was, mine] = [new Map(rows(got!, s.id).map((r) => [r.rid, r])), rows(cert.data, s.id)]
    const [filled, typed] = [new Map(mine.filter((r) => r.rid).map((r) => [r.rid, r])), mine.filter((r) => !r.rid)]
    const lineOf = (x: Row): Row | undefined => filled.get(x.rid) ?? typed[lineFor(typed, x, new Set())]
    /** Where something is there now that was not, or has gone, and this does not say so yet. */
    const news = (x: Row, had: Row, on: Row) => s.columns.flatMap(({ id }) => (id !== 'ref' && !same(x[id], had[id]) && !same(x[id], on[id]) && (!blank(x[id]) || same(on[id], had[id])) ? [id] : []))
    const out: NewOnList = { id: s.id, title: s.title, more: [], came: [], now: [], gone: cert.rev ? [] : linesGone(p, s.id, cert.data, got).map((i) => mine[i]) }
    for (const x of rows(seeds, s.id)) {
      const [had, on] = [was.get(x.rid), lineOf(x)]
      const where = had && on ? news(x, had, on) : []
      if (!had && !on) {
        if (!cert.rev) out.more.push(x)
      } else if (where.length) (!blank(x.result) && (where.includes('result') || where.includes('date')) ? out.came : out.now).push(x)
    }
    return out.more.length + out.came.length + out.now.length + out.gone.length ? [out] : []
  })
}

/**
 * A box that says how many there are of something on the job, where it still says what the job gave it and there are more of them now, or
 * fewer. On a form with a list of them it is the list that says so. An amendment says how many there were when it went out.
 */
export function newCounts(form: FormDef, cert: Certificate, p: Project): { id: string; was: string; now: string }[] {
  const got = cert.pulled?.got
  const ids = ['devices', 'elCount'].filter((id) => !blank(got?.[id]) && same(got![id], cert.data[id]))
  if (cert.rev || !ids.length || form.sections.some((s) => s.kind === 'table' && Array.isArray(got![tblKey(s.id)]))) return []
  const seeds = tableSeeds(form, p, selfOf(cert))
  return ids.flatMap((id) => (blank(seeds[id]) || same(seeds[id], got![id]) ? [] : [{ id, was: str(got![id]), now: str(seeds[id]) }]))
}

export function planPull(form: FormDef, cert: Certificate, p: Project, s: Settings, opts: PullOpts = {}): PullPlan {
  const plan: PullPlan = { fills: [], diffs: [], before: [], newRows: [], newBoards: [], gone: [], tables: [], newObs: [], goneObs: [], goneThings: [] }
  const data = cert.data
  const covers = opts.covers ?? cert.covers
  const other = !!opts.of && opts.of !== cert.data.of
  const switched = other || (!!opts.covers && opts.covers.join() !== (cert.covers ?? []).join())
  const fresh = autofill(form, p, s, covers, { ...selfOf(cert), ...(opts.of ? { of: opts.of } : {}) })
  const got = cert.pulled?.got
  const labels = new Map<string, string>()
  for (const sec of form.sections) if (sec.kind === 'fields') for (const f of sec.fields) if (!labels.has(f.id)) labels.set(f.id, f.label)

  /** The tester on here is only the one that it was begun with, and the records of the round name another. */
  const theirs = form.id === 'pat' && !cert.rev && !same(data.instMft, fresh.instMft) && ['instMft', 'instMake', 'instCal'].every((k) => same(data[k], got?.[k])) && testedWith(p, rows(fresh, 'items')).length > 0

  /** Put a difference where it belongs. `had` is what the project gave last time; `na`: the box is N/A where there is nothing of the kind. */
  const weigh = (at: Place, label: string, cur: string, nv: string, had: string | undefined, o: { na?: boolean; reading?: boolean; moved?: boolean } = {}) => {
    if (cur.trim() === nv.trim()) return
    const mine = got !== undefined && !blank(had) && had!.trim() === cur.trim()
    if (blank(cur)) {
      const list = cert.pulled?.afresh && o.reading && (had ?? '').trim() === nv.trim() ? plan.before : plan.fills
      list.push({ at, label, from: cur, to: nv })
    } else if (!blank(nv)) plan.diffs.push({ at, label, from: cur, to: nv, on: mine || o.moved })
    else if (mine || o.moved) plan.diffs.push({ at, label, from: cur, to: '', on: true })
    // it did not apply when this was filled in, and it does now
    else if (o.na && cur.trim() === 'N/A') plan.diffs.push({ at, label, from: cur, to: '', on: got === undefined || had?.trim() === 'N/A' })
  }

  // ── boxes ──
  const ofCircuit = new Set(switched ? (other ? boxesAbout(form, p, opts.of!) : Object.keys(minorWorksValues(p, covers?.[0] ?? ''))) : [])
  ofCircuit.delete('ze')
  for (const id of fieldIds(form)) {
    if ((WORDED as readonly string[]).includes(id)) continue
    const nv = fresh[id]
    const cur = data[id]
    const label = labels.get(id) ?? id
    if (none(nv) && none(cur)) continue
    // it is not asked for as the certificate stands, and says so again if it is
    if (none(cur) && cert.putBy?.[id] !== undefined) continue
    // which tester was used is for whoever used it to say, and what is known of one is not put beside the number of another
    if (id.startsWith('inst') && !theirs && (!none(cur) || (isAboutTester(id) && !none(data.instMft) && !same(data.instMft, fresh.instMft)))) continue
    // a tick taken off by hand stays off
    if (cur === false && nv === true) continue
    // a tick the project had, and has no longer
    if (cur === true && none(nv) && got?.[id] !== true) continue
    weigh({ kind: 'field', id }, label, none(cur) ? '' : show(cur), none(nv) ? '' : show(nv), got?.[id] === undefined ? undefined : show(got[id]), { reading: DAY_READINGS.has(id), moved: ofCircuit.has(id) })
  }

  // ── the description of the work, which follows from the circuits ──
  const was = wording(form, p, cert.covers)
  for (const id of WORDED) {
    const nv = str(fresh[id])
    const cur = str(data[id])
    // what was done stays as it was written, and which circuits that was on goes by what it covers now
    const goesOn = moved(cur, nv, was[id], got?.[id])
    if (!labels.has(id) || !nv || same(cur, nv) || (splitWork(cur).which && splitWork(cur).done && same(cur, moved(cur, nv, cur)))) continue
    const at: Place = { kind: 'field', id }
    // whether the work is new or an addition is for the person to say
    if (blank(cur)) {
      if (id === 'extent') plan.fills.push({ at, label: labels.get(id)!, from: '', to: nv })
    } else if (same(cur, was[id]) || same(cur, got?.[id])) plan.diffs.push({ at, label: labels.get(id)!, from: cur, to: nv, on: true })
    else if (goesOn !== cur) plan.diffs.push({ at, label: labels.get(id)!, from: cur, to: goesOn, on: true })
    else if (opts.worded || switched) plan.diffs.push({ at, label: labels.get(id)!, from: cur, to: nv })
  }

  // ── schedules ──
  if (form.sections.some((x) => x.kind === 'boards')) {
    const mine = boards(data)
    const theirs = (fresh.boards as BoardSched[] | undefined) ?? []
    const gotBoards = (got?.boards as BoardSched[] | undefined) ?? []
    for (const nb of theirs) {
      const ob = mine.find((b) => b.id === nb.id)
      if (!ob) {
        plan.newBoards.push(cert.pulled?.afresh ? withoutReadings([nb])[0] : nb)
        continue
      }
      const gb = gotBoards.find((b) => b.id === nb.id)
      const bname = ob.f.name || nb.f.name || 'Board'
      for (const f of BOARD_FIELDS) weigh({ kind: 'board', board: ob.id, id: f.id }, `${bname} — ${f.label}`, ob.f[f.id] ?? '', nb.f[f.id] ?? '', gb?.f[f.id], { na: NA_BOARD.has(f.id), reading: BOARD_RESULTS.has(f.id) })
      for (const nr of nb.circuits) {
        const ri = ob.circuits.findIndex((r) => (r.cid ? r.cid === nr.cid : !isSpareLine(r) && (r.no ?? '').trim() === nr.no))
        if (ri < 0) {
          plan.newRows.push({ board: ob.id, boardName: bname, row: nr })
          continue
        }
        const or = ob.circuits[ri]
        const gr = gb?.circuits.find((r) => r.cid === nr.cid)
        for (const col of CIRCUIT_COLS)
          weigh({ kind: 'cell', board: ob.id, row: ri, col: col.id }, `${bname}, circuit ${or.no || nr.no} ${or.desc || nr.desc} — ${col.label}`, or[col.id] ?? '', nr[col.id] ?? '', gr?.[col.id], { na: NA_COLS.has(col.id), reading: RESULT_COLS.has(col.id) })
      }
    }
    for (const ob of mine)
      ob.circuits.forEach((r, ri) => {
        if (!r.cid) return
        const c = p.circuits.find((x) => x.id === r.cid)
        if (c && c.boardId === ob.id) return
        const to = c && p.boards.find((b) => b.id === c.boardId)
        plan.gone.push({ board: ob.id, row: ri, label: `${ob.f.name || 'Board'}, circuit ${r.no} ${r.desc}`.trim() + (to ? ` (now on ${to.name})` : '') })
      })
  }

  // ── tables: what is not listed yet, and what has been found since about what is ──
  for (const sec of form.sections) {
    if (sec.kind !== 'table') continue
    const key = tblKey(sec.id)
    const now = rows(data, sec.id)
    const offer = (fresh[key] as Row[] | undefined) ?? []
    const taken = new Set<number>()
    const more: Row[] = []
    for (const x of offer) {
      const i = lineFor(now, x, taken)
      if (i < 0) {
        more.push(x)
        continue
      }
      taken.add(i)
      const had = rows(got ?? {}, sec.id).find((r) => r.rid === x.rid)
      // it was put down here as not tested, and has been since: what came of that stands, and not why it could not be done
      const tested = now[i].result === 'Not tested' && (x.result === 'Pass' || x.result === 'Fail')
      for (const col of sec.columns) {
        // the place in the list is this certificate's own
        if (col.id === 'ref') continue
        const at: Place = { kind: 'line', table: key, row: i, col: col.id }
        const label = `${now[i].tag || now[i].ref || now[i].desc || now[i].location || `Line ${i + 1}`} — ${col.label}`
        // a blank in the project says nothing about a table filled in by hand
        const settled = tested && (col.id === 'result' || col.id === 'action')
        if (settled || !blank(x[col.id]) || !blank(had?.[col.id])) weigh(at, label, now[i][col.id] ?? '', x[col.id] ?? '', had?.[col.id], { moved: settled })
      }
    }
    if (more.length) plan.tables.push({ key, title: sec.title, rows: more, more: now.length > 0 })
    for (const i of linesGone(p, sec.id, data, got)) {
      const [r, had] = [now[i], rows(got ?? {}, sec.id).find((x) => x.rid === now[i].rid)]
      const label = [[r.tag, r.desc ?? r.type].filter(Boolean).join(' '), r.location].filter(Boolean).join(', ')
      plan.goneThings.push({ table: key, row: i, label, found: !blank(r.result) || sec.columns.some(({ id }) => id !== 'ref' && !blank(r[id]) && !same(r[id], had?.[id])) })
    }
  }

  // ── observations ──
  if (form.sections.some((x) => x.kind === 'observations' && !x.own)) {
    plan.newObs = newObservations(p, data)
    const theirs = (fresh.obs as ObsRow[] | undefined) ?? []
    const last = observations(got ?? {})
    observations(data).forEach((o, i) => {
      const nv = theirs.find((x) => (o.oid ? x.oid === o.oid : x.text.trim() === o.text.trim()))
      if (!nv?.oid) {
        if (o.oid) plan.goneObs.push({ oid: o.oid, label: o.text || `Observation ${i + 1}` })
        return
      }
      const had = last.find((x) => x.oid === nv.oid)
      const parts: [ObsPart, string][] = [
        ['code', 'code'],
        ['text', 'wording'],
        ['where', 'location'],
        ['circuit', 'circuit'],
        ['item', 'item of the schedule'],
      ]
      for (const [id, word] of parts) if (!blank(nv[id])) weigh({ kind: 'obs', oid: nv.oid, id }, `Observation “${o.text.length > 50 ? `${o.text.slice(0, 48).trimEnd()}…` : o.text}” — ${word}`, o[id] ?? '', nv[id] ?? '', had?.[id])
    })
  }
  return plan
}

export const planSize = (plan: PullPlan): number => plan.fills.length + plan.diffs.length + plan.newRows.length + plan.newBoards.length + plan.gone.length + plan.tables.length + plan.newObs.length + plan.goneObs.length + plan.goneThings.length

/** Is there anything in a plan worth opening it for? */
export const leftToSay = (plan: PullPlan): boolean => planSize(plan) + plan.before.length > 0

/** The differences ticked to start with. */
export const startTicked = (plan: PullPlan): Set<number> => new Set(plan.diffs.flatMap((d, i) => (d.on ? [i] : [])))

export interface Take {
  /** Which of the differing boxes to overwrite, by their place in `plan.diffs`. */
  diffs: ReadonlySet<number>
  /** Add the circuits and boards that are not on the certificate. */
  added: boolean
  /** Take off the rows whose circuit has gone from the project, or from that board. */
  gone: boolean
  tables: boolean
  obs: boolean
  /** Take off the observations that have been put right or deleted. */
  goneObs?: boolean
  /** Take off the lines of what was deleted: those with nothing found on them, and those that have something. */
  goneThings?: boolean
  goneFound?: boolean
  /** Bring over the readings from before a certificate was started afresh. */
  before?: boolean
}

function put(data: Record<string, unknown>, at: Place, to: string, raw?: unknown) {
  if (at.kind === 'field') {
    data[at.id] = raw ?? (to === '' && typeof data[at.id] === 'boolean' ? false : to)
    return
  }
  if (at.kind === 'line') {
    const r = (data[at.table] as Row[] | undefined)?.[at.row]
    if (r) r[at.col] = to
    return
  }
  if (at.kind === 'obs') {
    const o = observations(data).find((x) => x.oid === at.oid)
    if (!o) return
    const was = o.item
    o[at.id] = to
    if (at.id === 'code' || at.id === 'item') for (const item of new Set([was, o.item])) keepCode(data, item)
    return
  }
  const b = boards(data).find((x) => x.id === at.board)
  if (!b) return
  if (at.kind === 'board') b.f[at.id] = to
  else if (b.circuits[at.row]) b.circuits[at.row][at.col] = to
}

/** Carry a plan out on a certificate (inside a store change): the blanks, and whatever else was chosen. */
export function applyPull(cert: Certificate, form: FormDef, plan: PullPlan, take: Take, p: Project, s: Settings, opts: PullOpts = {}): void {
  if (opts.covers) cert.covers = [...opts.covers]
  const data = cert.data
  if (opts.of) data.of = opts.of
  const fresh = autofill(form, p, s, cert.covers, selfOf(cert))
  // observations matched by how they read are tied to the project from here on
  for (const o of observations(data)) {
    const oid = o.oid ? undefined : projectObservations(p).find((x) => x.text.trim() === o.text.trim())?.oid
    if (oid) o.oid = oid
  }
  // ticks keep their own kind (true, not "Yes")
  const raw = (at: Place) => (at.kind === 'field' && typeof fresh[at.id] === 'boolean' ? fresh[at.id] : undefined)
  for (const ch of plan.fills) put(data, ch.at, ch.to, raw(ch.at))
  if (take.before) for (const ch of plan.before) put(data, ch.at, ch.to, raw(ch.at))
  plan.diffs.forEach((ch, i) => {
    if (take.diffs.has(i)) put(data, ch.at, ch.to, raw(ch.at))
  })
  // an expected figure is marked as one wherever it is put, and one measured since is not
  const filled = new Set([...plan.fills, ...plan.diffs.filter((_, i) => take.diffs.has(i))].map((ch) => JSON.stringify(ch.at)))
  const mark = (to: Record<string, unknown>, from: Record<string, unknown>, id: string, at: Place) => {
    // nothing there is nothing expected either
    if (blank(to[id])) return markExpected(to, id, false)
    if (!same(to[id], from[id])) return
    if (!isExpectedIn(from, id)) markExpected(to, id, false)
    else if (filled.has(JSON.stringify(at))) markExpected(to, id, true)
  }
  for (const nb of (fresh.boards as BoardSched[] | undefined) ?? [])
    for (const nr of nb.circuits) {
      const b = boards(data).find((x) => x.id === nb.id)
      const row = b?.circuits.findIndex((x) => (x.cid ? x.cid === nr.cid : (x.no ?? '').trim() === nr.no)) ?? -1
      if (b && row >= 0) for (const col of RESULT_COLS) mark(b.circuits[row], nr, col, { kind: 'cell', board: b.id, row, col })
    }
  if (form.id === 'meiwc') for (const id of Object.values(MW_BOX)) mark(data, fresh as Record<string, unknown>, id, { kind: 'field', id })
  // a row's readings are dated by the project's, once they are the project's
  for (const nb of (fresh.boards as BoardSched[] | undefined) ?? [])
    for (const nr of nb.circuits) {
      const r = boards(data)
        .find((b) => b.id === nb.id)
        ?.circuits.find((x) => x.cid === nr.cid)
      if (r && nr.tested && CIRCUIT_COLS.every((c) => !RESULT_COLS.has(c.id) || same(r[c.id], nr[c.id]))) r.tested = nr.tested
    }
  const off = new Map<string, Row>()
  if (take.gone && plan.gone.length) {
    const drop = new Map<string, Set<number>>()
    for (const g of plan.gone) drop.set(g.board, (drop.get(g.board) ?? new Set<number>()).add(g.row))
    for (const b of boards(data)) {
      const rowsOff = drop.get(b.id)
      if (!rowsOff) continue
      b.circuits.forEach((r, i) => rowsOff.has(i) && r.cid && off.set(r.cid, { ...r }))
      b.circuits = b.circuits.filter((_, i) => !rowsOff.has(i))
    }
    // a board with nothing left on it, and no longer in the project, goes too
    data.boards = boards(data).filter((b) => b.circuits.length || !drop.has(b.id) || p.boards.some((x) => x.id === b.id))
  }
  // circuits that have changed ways are listed in the order they are in now; rows typed by hand stay where they are
  const renumbered = new Set(plan.diffs.flatMap((ch, i) => (take.diffs.has(i) && ch.at.kind === 'cell' && ch.at.col === 'no' ? [ch.at.board] : [])))
  for (const b of boards(data)) {
    if (!renumbered.has(b.id)) continue
    const on = new Map(p.circuits.filter((c) => c.boardId === b.id).map((c) => [c.id, c]))
    const at = b.circuits.flatMap((r, i) => (r.cid && on.has(r.cid) ? [i] : []))
    const list = at.map((i) => b.circuits[i]).sort((x, y) => on.get(x.cid)!.way - on.get(y.cid)!.way || on.get(x.cid)!.phase.localeCompare(on.get(y.cid)!.phase))
    at.forEach((i, n) => (b.circuits[i] = list[n]))
  }
  if (take.added) {
    const list = boards(data)
    /** A circuit moved from another board keeps the readings that were typed against it here. */
    const moved = (r: Row): Row => {
      const old = r.cid ? off.get(r.cid) : undefined
      const base = cert.pulled?.afresh && !old ? withoutReadings([{ id: '', f: {}, circuits: [r] }])[0].circuits[0] : { ...r }
      if (old)
        for (const c of RESULT_COLS)
          if (blank(base[c]) && !blank(old[c])) {
            base[c] = old[c]
            if (isExpectedIn(old, c)) markExpected(base, c, true)
          }
      return base
    }
    for (const n of plan.newRows) {
      const b = list.find((x) => x.id === n.board)
      if (!b) continue
      // in among the others by circuit number, where the numbers say where
      const mine = parseFloat(n.row.no)
      const at = b.circuits.findIndex((r) => parseFloat(r.no) > mine)
      if (isFinite(mine) && at >= 0) b.circuits.splice(at, 0, moved(n.row))
      else b.circuits.push(moved(n.row))
    }
    if (plan.newBoards.length) data.boards = [...list, ...plan.newBoards.map((b) => ({ ...b, circuits: b.circuits.map(moved) }))]
  }
  // a way that was spare has something on it now
  for (const b of boards(data)) b.circuits = withoutTaken(b.circuits)
  const deleted = plan.goneThings.filter((x) => (x.found ? take.goneFound : take.goneThings))
  for (const key of new Set(deleted.map((x) => x.table))) {
    const at = new Set(deleted.flatMap((x) => (x.table === key ? [x.row] : [])))
    data[key] = ((data[key] as Row[] | undefined) ?? []).filter((_, i) => !at.has(i))
  }
  if (take.tables)
    for (const t of plan.tables) {
      const sec = form.sections.find((x) => x.kind === 'table' && tblKey(x.id) === t.key)
      if (sec?.kind !== 'table') continue
      const now = rowsOf(sec, data)
      // numbers carry on from the last one listed
      let top = now.reduce((n, r) => Math.max(n, Number(/^EL(\d+)$/.exec(r.ref ?? '')?.[1] ?? 0)), 0)
      const more = t.rows.map((r) => (r.ref && now.length ? { ...r, ref: `EL${++top}` } : { ...r }))
      // lines that are there with nothing in them are used first
      const used = now.map((r) => (more.length && sec.columns.every((c) => c.id === sec.numbered || blank(r[c.id])) ? more.shift()! : r))
      data[t.key] = [...used, ...more]
    }
  if (take.goneObs && plan.goneObs.length) {
    const drop = new Set(plan.goneObs.map((o) => o.oid))
    const items = observations(data).flatMap((o) => (o.oid && drop.has(o.oid) ? [o.item] : []))
    data.obs = observations(data).filter((o) => !o.oid || !drop.has(o.oid))
    for (const item of items) keepCode(data, item)
  }
  if (take.obs && plan.newObs.length) bringIn(data, plan.newObs)
  cert.pulled = { at: new Date().toISOString(), mark: takesCircuits(form.id) ? readingsMark(p, cert.covers, form.id) : '', got: gave(fresh), ...(cert.pulled?.afresh && !take.before ? { afresh: true } : {}) }
}

/**
 * Bring it up to date in one go: what is empty is filled, what still says what the job said takes what it says now, and
 * anything written by hand is left, as is a line of a list that somebody took off. The line of something that was deleted goes, unless it
 * says what was found: a toaster that failed and was thrown away is on it still. An amendment does not take on what has been added to the
 * job since it went out. Gives back how many boxes were left saying something else.
 */
export function catchUp(plan: PullPlan, cert: Certificate, form: FormDef, p: Project, s: Settings): number {
  const diffs = startTicked(plan)
  const tables = plan.tables.map((t) => {
    const given = new Set(((cert.pulled?.got?.[t.key] as Row[] | undefined) ?? []).map((r) => r.rid))
    return { ...t, rows: t.rows.filter((r) => !r.rid || !given.has(r.rid)) }
  })
  applyPull(cert, form, { ...plan, tables }, { diffs, added: !cert.rev, gone: true, tables: !cert.rev, obs: !cert.rev, goneThings: !cert.rev }, p, s)
  return plan.diffs.length - diffs.size
}

/**
 * Change what a certificate is for. Circuits taken out come off its schedules,
 * with any board left empty by that, and the app's own description of the work
 * is written again. One written by hand is left: the pull that follows lists it.
 */
export function rescope(cert: Certificate, form: FormDef, p: Project, s: Settings, covers: ID[] | undefined): void {
  const was = wording(form, p, cert.covers)
  const now = wording(form, p, covers)
  const got = cert.pulled?.got
  for (const id of WORDED) {
    const cur = cert.data[id]
    if (!blank(cur) && ((was[id] && same(cur, was[id])) || same(cur, got?.[id]))) cert.data[id] = now[id] ?? ''
    else if (!blank(cur)) cert.data[id] = moved(str(cur), now[id], was[id], got?.[id])
  }
  if (covers) cert.covers = [...covers]
  else delete cert.covers
  if (covers && cert.data.boards) {
    const only = new Set(covers)
    cert.data.boards = boards(cert.data)
      .map((b) => ({ ...b, was: b.circuits.length, circuits: b.circuits.filter((r) => !r.cid || only.has(r.cid)) }))
      .filter((b) => b.circuits.length || !b.was)
      .map(({ was: _was, ...b }) => b)
  }
  // with nothing left to bring over it is up to date for what it covers now
  if (cert.pulled && !leftToSay(planPull(form, cert, p, s))) cert.pulled = { ...cert.pulled, mark: readingsMark(p, cert.covers, form.id) }
}

/** Which of the job's circuits a form for one of them is for: the one that was picked for it, or the one that reads as what stands in its boxes. */
export function pickedCircuit(cert: Pick<Certificate, 'data' | 'covers'>, form: FormDef, p: Project): ID | undefined {
  const of = takesCircuits(form.id) ? cert.covers?.[0] : str(cert.data.of)
  if (of && p.circuits.some((c) => c.id === of)) return of
  if (blank(cert.data.circuitRef)) return undefined
  return p.circuits.find((c) => {
    const v = circuitSays(form, p, c.id)
    return ['circuitRef', 'circuitNo', 'dbRef'].every((k) => blank(v[k]) || same(v[k], cert.data[k]))
  })?.id
}

/**
 * One of the job's circuits is pressed on the way through, or, with no `id`, the one that is there is taken off again. What the
 * job gave for the one before goes with it, readings and all, so that nothing of one circuit is left standing under the name of
 * another. What was typed by hand stays, and so does everything that is not about a circuit.
 */
export function pickCircuit(cert: Certificate, form: FormDef, p: Project, id?: ID): void {
  const { data } = cert
  const own = takesCircuits(form.id)
  const was = pickedCircuit(cert, form, p)
  const upToDate = own && !!cert.pulled && !movedOn(p, cert)
  const [before, now] = [was, id].map((x): Record<string, unknown> => (x ? circuitValues(form, p, x) : {}))
  // which of them nobody has measured goes with the figures
  const expected = own && id ? expectedIn(minorWorksValues(p, id)) : []
  const got = { ...cert.pulled?.got }
  for (const k of new Set([...Object.keys(before), ...Object.keys(now)])) {
    // what it is called and its number are what was pressed, whatever stood there
    const named = !!id && (k === 'circuitRef' || k === 'circuitNo')
    if (!named && !blank(data[k]) && !same(data[k], before[k]) && !same(data[k], got[k])) continue
    data[k] = now[k] ?? ''
    markExpected(data, k, expected.includes(k) && !blank(data[k]))
    if (blank(now[k])) delete got[k]
    else got[k] = now[k]
  }
  if (own) {
    const [from, to] = [was, id].map((x) => str(x ? wording(form, p, [x]).extent : ''))
    const says = str(data.extent)
    if (blank(says) || same(says, from) || same(says, got.extent)) data.extent = to
    else data.extent = moved(says, to, from, got.extent)
    if (to) got.extent = to
    else delete got.extent
    if (id) cert.covers = [id]
    else delete cert.covers
  } else if (blank(data.of) || data.of === was) {
    if (id) data.of = id
    else delete data.of
  }
  if (cert.pulled) cert.pulled = { ...cert.pulled, got, ...(upToDate ? { mark: readingsMark(p, cert.covers, form.id) } : {}) }
}

/** Take the readings off a certificate to test again. The project keeps them; from here on only readings changed there are offered. */
export function startAfresh(cert: Certificate, form: FormDef, p: Project, s: Settings): void {
  cert.data.boards = withoutReadings(boards(cert.data))
  for (const id of DAY_READINGS) if (cert.data[id] !== undefined && !notHere(cert.data[id])) delete cert.data[id]
  cert.pulled = { at: new Date().toISOString(), mark: takesCircuits(form.id) ? readingsMark(p, cert.covers, form.id) : '', got: gave(autofill(form, p, s, cert.covers, selfOf(cert))), afresh: true }
}
