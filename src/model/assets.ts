// The asset register: what is due, what needs seeing to, and what a test does
// to the record. No screen code, so that the register, the panel on the plan
// and the tests all go by the same rules.

import { addMonths, dueState as dueBy, type DueState } from '../certs/due'
import { dist, interiorPoint, roomForItem, spotsIn, v } from '../geom/geom'
import { ASSET_CATEGORY } from './catalog'
import { openWords } from './notes'
import { addAsset, severalBuildings, today } from './ops'
import { ASSET_TYPE, buildingCode, isAutoCode, nextAssetCode, typeCode } from './site'
import type { Asset, ID, PatRecord, Project, Vec2 } from './types'

export type Due = DueState

/** Overdue, due within two months, or neither: as the front page and the certificates have it. */
export const dueState = (a: Pick<Asset, 'nextDue'>, now = today()): Due => dueBy(a.nextDue || undefined, now)

/** Whether an asset wants something doing: its service or test is due, or it is in a poor way. */
export const needsAttention = (a: Pick<Asset, 'nextDue' | 'condition'>, now = today()): boolean =>
  a.condition === 'defective' || a.condition === 'poor' || dueState(a, now) === 'overdue' || dueState(a, now) === 'soon'

/** What an asset is, in a word or two. */
export const typeName = (a: Pick<Asset, 'kind' | 'category'>): string => (a.kind && ASSET_TYPE[a.kind]?.label) || ASSET_CATEGORY[a.category].label

/**
 * Change what an asset is. A name the app gave it follows, and so does a code
 * the app made; what was typed in by hand is left alone. `p` is the job as it
 * was before the change, for the codes already taken.
 */
export function setAssetType(p: Project, a: Asset, typeId: string) {
  const t = ASSET_TYPE[typeId]
  if (!t) return
  const named = !a.kind || a.name === ASSET_TYPE[a.kind]?.label || /^New .* asset$/.test(a.name)
  a.kind = t.id
  a.category = t.category
  if (named) a.name = t.label
  if (isAutoCode(a.tag)) a.tag = nextAssetCode(p, a.buildingId, t.code, a.id)
}

/**
 * Put a test on the record. The latest heads the list whatever order they were
 * typed in, and of two on one day the one entered last is the later: a repair
 * and a re-test often come the same afternoon. Only the latest says how the
 * asset stands now. `months` is how long until the next, where a date is wanted.
 */
export function addTest(a: Asset, rec: PatRecord, months = 0) {
  const at = a.pat.findIndex((r) => r.date <= rec.date)
  const r = { ...rec }
  if (at !== 0 && a.pat.length) {
    // one from before: history, which changes nothing about today
    a.pat.splice(at < 0 ? a.pat.length : at, 0, r)
    return
  }
  const before = a.pat[0]
  r.before = { last: a.lastService, next: a.nextDue }
  delete r.months
  if (r.result === 'fail') {
    if (a.condition !== 'defective') r.was = a.condition
    else if (before?.result === 'fail' && before.was) r.was = before.was
    a.condition = 'defective'
  } else {
    // it failed, was put right and has now passed
    if (a.condition === 'defective' && before?.result === 'fail') a.condition = before.was ?? 'good'
    if (months && r.date >= a.lastService) {
      a.nextDue = addMonths(r.date, months)
      r.months = months
    }
  }
  a.pat.unshift(r)
  // a service noted since then still stands
  if (r.date > a.lastService) a.lastService = r.date
}

/** Take a test off the record. Taking off the latest puts the asset back to how it was before it: the condition a failure gave it, and the dates it set, unless they have been changed since. */
export function removeTest(a: Asset, i: number) {
  const gave = monthsOf(a, i)
  const [r] = a.pat.splice(i, 1)
  if (i !== 0 || !r) return
  if (r.result === 'fail' && a.condition === 'defective' && r.was) a.condition = r.was
  if (a.lastService === r.date) a.lastService = r.before ? r.before.last : (a.pat[0]?.date ?? a.lastService)
  if (gave && r.before) a.nextDue = r.before.next
}

/** How long the latest test gave until the next, months: none where it set no date, or where the date has been changed by hand since. */
export function monthsOf(a: Asset, i: number): number {
  const r = a.pat[i]
  if (i !== 0 || !r || r.result !== 'pass' || !a.nextDue) return 0
  // one put down before this was kept is known by the date it gave
  return (r.months ? [r.months] : r.before ? [] : [3, 6, 12, 24, 48]).find((m) => addMonths(r.date, m) === a.nextDue) ?? 0
}

/** Put one right: off the record as it was, and back on it as it should have been, with the dates that go by it. */
export function correctTest(a: Asset, i: number, rec: PatRecord, months = 0) {
  const old = a.pat[i]
  if (!old) return addTest(a, rec, months)
  const set = i === 0 && !old.before && a.lastService === old.date
  removeTest(a, i)
  if (set && a.lastService === old.date) a.lastService = ''
  addTest(a, rec, months)
}

// ───────────────────────── The same again ─────────────────────────

/** The last one on the job of the same sort that has something to tell: one of the same name before any other. */
function lastLike(p: Project, a: Asset, tells: (x: Asset) => boolean, name = false): Asset | undefined {
  const same = (x: Asset) => x.name.trim().toLowerCase() === a.name.trim().toLowerCase()
  const of = p.assets.filter((x) => x.id !== a.id && tells(x) && (a.kind ? x.kind === a.kind : x.category === a.category))
  return of.filter(same).at(-1) ?? (name ? undefined : of.at(-1))
}

/** One whose make and model may be this one's too, while this one says nothing of either. A kettle is only like another kettle, whoever made the toaster. */
export const makerOf = (p: Project, a: Asset): Asset | undefined => (a.make || a.model ? undefined : lastLike(p, a, (x) => !!(x.make || x.model), a.category === 'appliance' || a.kind === 'other' || a.kind === 'machine'))

/** Whether it has been tested on this visit, near enough: an old pass is not a pass today. */
export const testedLately = (a: Pick<Asset, 'pat'>, now = today()): boolean => a.pat.some((r) => r.date >= addMonths(now, -1))

/**
 * A new test, as far as it can be filled in before it is done: today, who is here, and the class, the fuse and the time
 * to the next that this one had before, or the last one like it. What was read is never carried over. `after` is the
 * test that has just been saved, where one follows another.
 */
export function startTest(p: Project, a: Asset, by = '', after?: Pick<PatRecord, 'date' | 'by'>): { rec: PatRecord; months: number } {
  const like = lastLike(p, a, (x) => x.pat.length > 0)?.pat[0]
  const last = a.pat[0] ?? like
  const fuse = a.pat[0]?.fuse ?? like?.fuse
  return {
    rec: { date: after?.date || today(), cls: last?.cls ?? 'I', visual: true, result: 'pass', by: after?.by || by || last?.by || '', note: '', ...(fuse && a.category === 'appliance' ? { fuse } : {}) },
    months: last?.months || 12,
  }
}

/** The next to test after this one, going down the list and round to its beginning again: one of the same sort, not done on this visit. */
export function nextToTest(list: readonly Asset[], a: Asset, date = today()): Asset | undefined {
  const at = list.findIndex((x) => x.id === a.id)
  const same = (x: Asset) => x.id !== a.id && (a.category === 'appliance' || !a.kind ? x.category === a.category : x.kind === a.kind)
  return [...list.slice(at + 1), ...list.slice(0, Math.max(0, at))].find((x) => same(x) && !testedLately(x, date))
}

/** Somewhere in a room with no other asset on it already, as near as there is to `near`. */
function clearOf(p: Project, levelId: ID, poly: Vec2[], near: Vec2, but?: ID): Vec2 {
  const there = p.assets.filter((x) => x.levelId === levelId && x.id !== but)
  const free = [near, ...spotsIn(poly, 12)].filter((q) => there.every((x) => dist(x, q) >= 0.45))
  return free.sort((a, b) => dist(a, near) - dist(b, near))[0] ?? near
}

/** Stand an asset in a room, clear of the others there. In another building it takes that building's code, unless its own was typed in. */
export function putInRoom(p: Project, id: ID, levelId: ID, roomId: ID) {
  const a = p.assets.find((x) => x.id === id)
  const b = p.buildings.find((x) => x.levels.some((l) => l.id === levelId))
  const r = b?.levels.find((l) => l.id === levelId)?.rooms.find((x) => x.id === roomId)
  if (!a || !b || !r) return
  const q = clearOf(p, levelId, r.poly, interiorPoint(r.poly), id)
  const moved = a.buildingId !== b.id
  Object.assign(a, { buildingId: b.id, levelId, x: q.x, y: q.y })
  if (moved && isAutoCode(a.tag)) a.tag = nextAssetCode(p, b.id, typeCode(a), a.id)
}

/** One more in the same room, of the same type, still to be called what it is. */
export function addBeside(p: Project, id: ID): ID | undefined {
  const a = p.assets.find((x) => x.id === id)
  if (!a) return undefined
  const l = p.buildings.find((x) => x.id === a.buildingId)?.levels.find((x) => x.id === a.levelId)
  const room = roomForItem(l, a)
  const at = room ? clearOf(p, a.levelId, room.poly, v(a.x, a.y)) : v(a.x + 0.6, a.y)
  const { buildingId, levelId, h, angle, w, d, ht, category } = a
  const kind = a.kind ?? (category === 'appliance' ? category : undefined)
  const n = addAsset(p, { buildingId, levelId, x: at.x, y: at.y, h, angle }, (kind && ASSET_TYPE[kind]?.label) || ASSET_CATEGORY[category].label, category, { kind, w, d, ht })
  n.tag = nextAssetCode(p, buildingId, typeCode(n), n.id)
  return n.id
}

/** Where an asset is, given as a list from the room outwards. The room is worked out by the caller. */
export function assetWhere(p: Project, a: Asset, room: string): string {
  const b = p.buildings.find((x) => x.id === a.buildingId)
  if (b?.grounds) return b.name
  const l = b?.levels.find((x) => x.id === a.levelId)
  return [room, l?.name, severalBuildings(p) ? b?.name : ''].filter((x, i, arr) => x && arr.indexOf(x) === i).join(' · ')
}

/** The register, a row for each asset, building by building. */
export function assetRows(p: Project, roomOf: (a: Asset) => string): string[][] {
  const order = new Map(p.buildings.map((b, i) => [b.id, i]))
  const list = [...p.assets].sort((a, b) => (order.get(a.buildingId) ?? 99) - (order.get(b.buildingId) ?? 99) || a.tag.localeCompare(b.tag, undefined, { numeric: true }))
  return [
    ['Asset code', 'Name', 'Building code', 'Building', 'Type', 'Category', 'Make', 'Model', 'Serial', 'Location', 'Condition', 'Installed', 'Last inspected', 'Next due', 'Supplied by', 'Last test result', 'Notes'],
    ...list.map((a) => {
      const b = p.buildings.find((x) => x.id === a.buildingId)
      const c = p.circuits.find((x) => x.id === a.circuitId)
      return [a.tag, a.name, buildingCode(p, b), b?.name ?? '', typeName(a), ASSET_CATEGORY[a.category].label, a.make, a.model, a.serial, assetWhere(p, a, roomOf(a)), a.condition, a.installed, a.lastService, a.nextDue, c?.name ?? '', a.pat[0]?.result ?? '', openWords(p, { t: 'asset', id: a.id })]
    }),
  ]
}
