// Where jobs are kept: in folders, pinned to the top, or in the archive once they are done with. It is how
// whoever is using the app likes to keep things, and no part of any job: moving one does not count as working
// on it, and nothing here goes to a client or to another engineer.

import { nowIso, uid } from './basics'
import type { Filed, Filing, Folder, ID, Settings } from './types'

type Kept = Pick<Settings, 'filing'>

const NONE: Filing = { folders: {}, jobs: {} }
export const filingOf = (s: Kept): Filing => s.filing ?? NONE
const own = (s: Kept): Filing => (s.filing ??= { folders: {}, jobs: {} })

/** What two names are the same by. */
const same = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()
/** Names in the order they would be looked for, with 10 after 9. One made once: to ask for it by its options for every two that are compared takes a hundred times as long. */
export const byName = new Intl.Collator('en-GB', { numeric: true, sensitivity: 'base' }).compare

/** The folder this one is in. One whose folder has gone is in the one that was in; two that ended up in each other, moved on two devices at once, come out at the top. */
export function parentOf(f: Filing, id: ID): ID | undefined {
  const up = (x: ID): ID | undefined => {
    let at = f.folders[x]?.in
    for (let n = 0; at && f.folders[at]?.gone && n < 50; n++) at = f.folders[at].in
    return at && f.folders[at] && !f.folders[at].gone ? at : undefined
  }
  const to = up(id)
  const seen = [id]
  for (let at = to; at; at = up(at)) {
    if (at === id) return [...seen].sort()[0] === id ? undefined : to
    if (seen.includes(at)) break
    seen.push(at)
  }
  return to
}

/** The folders from the outside in, this one last. */
export function pathOf(f: Filing, id: ID | undefined): ID[] {
  const out: ID[] = []
  for (let at = id && f.folders[id] && !f.folders[id].gone ? id : undefined; at && !out.includes(at); at = parentOf(f, at)) out.unshift(at)
  return out
}
export const pathName = (f: Filing, id: ID | undefined): string => pathOf(f, id).map((x) => f.folders[x].name).join(' › ')

/** The folder a job is in. */
export function folderOf(f: Filing, job: ID): ID | undefined {
  let at = f.jobs[job]?.in
  for (let n = 0; at && f.folders[at]?.gone && n < 50; n++) at = f.folders[at].in
  return at && f.folders[at] && !f.folders[at].gone ? at : undefined
}
export const isPinned = (f: Filing, job: ID) => !!f.jobs[job]?.pin
export const isAway = (f: Filing, job: ID) => !!f.jobs[job]?.away

/** Those straight inside this one, or at the top: A to Z. */
export const foldersIn = (f: Filing, id: ID | undefined): ID[] =>
  Object.keys(f.folders)
    .filter((x) => !f.folders[x].gone && parentOf(f, x) === id)
    .sort((a, b) => byName(f.folders[a].name, f.folders[b].name))

/** Every folder, each followed by those inside it. */
export function folderTree(f: Filing): { id: ID; name: string; deep: number }[] {
  const out: { id: ID; name: string; deep: number }[] = []
  const go = (at: ID | undefined, deep: number) => {
    for (const id of foldersIn(f, at)) {
      out.push({ id, name: f.folders[id].name, deep })
      go(id, deep + 1)
    }
  }
  go(undefined, 0)
  return out
}

/** Is a job in this folder, or in one inside it? */
export const isWithin = (f: Filing, job: ID, folder: ID): boolean => pathOf(f, folderOf(f, job)).includes(folder)

// ───────────────────────── changing it ─────────────────────────

/** Make a folder, or give back the one of that name that is there already. */
export function makeFolder(s: Kept, name: string, into?: ID): ID {
  const f = own(s)
  const words = name.trim().replace(/\s+/g, ' ')
  const have = foldersIn(f, into).find((x) => same(f.folders[x].name) === same(words))
  if (have) return have
  const id = uid()
  f.folders[id] = { name: words, ...(into ? { in: into } : {}), at: nowIso() }
  return id
}

export function renameFolder(s: Kept, id: ID, name: string) {
  const x = own(s).folders[id]
  if (!x || !name.trim()) return
  x.name = name.trim().replace(/\s+/g, ' ')
  x.at = nowIso()
}

/** Can this folder go in that one? Not in itself, nor in one of its own. */
export const canMove = (f: Filing, id: ID, into: ID | undefined): boolean => !into || !pathOf(f, into).includes(id)

export function moveFolder(s: Kept, id: ID, into?: ID) {
  const f = own(s)
  const x = f.folders[id]
  if (!x || !canMove(f, id, into)) return
  if (into) x.in = into
  else delete x.in
  x.at = nowIso()
}

const line = (f: Filing, job: ID): Filed => (f.jobs[job] ??= { at: nowIso() })

/** Put jobs in a folder, or take them out of any. */
export function fileJobs(s: Kept, jobs: readonly ID[], into?: ID) {
  const f = own(s)
  for (const id of jobs) {
    if (folderOf(f, id) === into) continue
    const x = line(f, id)
    if (into) x.in = into
    else delete x.in
    x.at = nowIso()
  }
}

/** Take a folder away. Nothing in it goes with it: what was in it is left where it was. */
export function dropFolder(s: Kept, id: ID) {
  const f = own(s)
  const x = f.folders[id]
  if (!x) return
  const up = parentOf(f, id)
  for (const k of foldersIn(f, id)) moveFolder(s, k, up)
  fileJobs(
    s,
    Object.keys(f.jobs).filter((j) => folderOf(f, j) === id),
    up,
  )
  x.gone = true
  x.at = nowIso()
}

const mark = (s: Kept, jobs: readonly ID[], what: 'pin' | 'away', on: boolean) => {
  const f = own(s)
  for (const id of jobs) {
    if (!!f.jobs[id]?.[what] === on) continue
    const x = line(f, id)
    if (on) x[what] = true
    else delete x[what]
    x.at = nowIso()
  }
}
export const pinJobs = (s: Kept, jobs: readonly ID[], on: boolean) => mark(s, jobs, 'pin', on)
/** Into the archive, or back out of it. One put away is not pinned to the top any more. */
export function archiveJobs(s: Kept, jobs: readonly ID[], on: boolean) {
  mark(s, jobs, 'away', on)
  if (on) mark(s, jobs, 'pin', false)
}

/** A job that goes by another number from now on is still where it was. */
export function carryFiling(s: Kept, from: ID, to: ID) {
  const x = s.filing?.jobs[from]
  if (x) s.filing!.jobs[to] = { ...x }
}

/**
 * How it was kept, put back by Undo (`back`), after it had been changed to `now`. Another device may have heard of the
 * change already, and goes by whichever was last: so each thing put back says that it was changed just now, and a
 * folder that was only made by what has been undone is one that has been taken away.
 */
export function putBackFiling(now: Filing | undefined, back: Filing | undefined): Filing | undefined {
  if (!now) return back
  const at = nowIso()
  const same = (a: object | undefined, b: object | undefined) => JSON.stringify(a) === JSON.stringify(b)
  const out: Filing = { folders: {}, jobs: {} }
  for (const id of new Set([...Object.keys(now.folders), ...Object.keys(back?.folders ?? {})])) {
    const [a, b] = [now.folders[id], back?.folders[id]]
    out.folders[id] = !b ? { ...a, gone: true, at } : same(a, b) ? b : { ...b, at }
  }
  for (const id of new Set([...Object.keys(now.jobs), ...Object.keys(back?.jobs ?? {})])) {
    const [a, b] = [now.jobs[id], back?.jobs[id]]
    out.jobs[id] = !b ? { at } : same(a, b) ? b : { ...b, at }
  }
  return out
}

/** How it is kept here put together with how it is kept on another device: whatever was changed last, folder by folder and job by job. */
export function joinFiling(mine: Filing | undefined, theirs: Filing | undefined): Filing | undefined {
  if (!mine || !theirs) return mine ?? theirs
  const later = <T extends Folder | Filed>(a: Record<ID, T>, b: Record<ID, T>): Record<ID, T> => {
    const out = { ...a }
    for (const [k, v] of Object.entries(b ?? {})) if (!out[k] || (v?.at ?? '') > (out[k].at ?? '')) out[k] = v
    return out
  }
  return { folders: later(mine.folders ?? {}, theirs.folders), jobs: later(mine.jobs ?? {}, theirs.jobs) }
}
