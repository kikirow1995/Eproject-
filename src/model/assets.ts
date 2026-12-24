// The asset register: what is due, what needs seeing to, and what a test does
// to the record. No screen code, so that the register, the panel on the plan
// and the tests all go by the same rules.

import { addMonths } from '../certs/due'
import { ASSET_CATEGORY } from './catalog'
import { today } from './ops'
import { addDays } from './quote'
import { ASSET_TYPE, buildingCode, isAutoCode, nextAssetCode } from './site'
import type { Asset, PatRecord, Project } from './types'

export type Due = 'overdue' | 'soon' | 'ok' | 'none'

/** Overdue, due within 30 days, or neither. */
export function dueState(a: Pick<Asset, 'nextDue'>, now = today()): Due {
  if (!a.nextDue) return 'none'
  if (a.nextDue < now) return 'overdue'
  return a.nextDue <= addDays(now, 30) ? 'soon' : 'ok'
}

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

/** Where an asset is, given as a list from the room outwards. The room is worked out by the caller. */
export function assetWhere(p: Project, a: Asset, room: string): string {
  const b = p.buildings.find((x) => x.id === a.buildingId)
  if (b?.grounds) return b.name
  const l = b?.levels.find((x) => x.id === a.levelId)
  return [room, l?.name, p.buildings.length > 1 ? b?.name : ''].filter((x, i, arr) => x && arr.indexOf(x) === i).join(' · ')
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
      return [a.tag, a.name, buildingCode(p, b), b?.name ?? '', typeName(a), ASSET_CATEGORY[a.category].label, a.make, a.model, a.serial, assetWhere(p, a, roomOf(a)), a.condition, a.installed, a.lastService, a.nextDue, c?.name ?? '', a.pat[0]?.result ?? '', a.notes]
    }),
  ]
}
