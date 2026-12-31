// The asset register: what is due, what needs seeing to, and what a test does
// to the record. No screen code, so that the register, the panel on the plan
// and the tests all go by the same rules.

import { addMonths, dueState as dueBy, type DueState } from '../certs/due'
import { dist, interiorPoint, roomForItem, spotsIn, v } from '../geom/geom'
import { ASSET_CATEGORY } from './catalog'
import { libOf, onRegister } from './library'
import { openWords } from './notes'
import { addAsset, plural, severalBuildings, today } from './ops'
import { ASSET_TYPE, answersTo, buildingCode, codeParts, codeWhereItIs, nextAssetCode, numberTyped, typeCode } from './site'
import type { Asset, Elec, ID, PatRecord, Project, Vec2 } from './types'

export type Due = DueState

/** Overdue, due within two months, or neither: as the front page and the certificates have it. */
export const dueState = (a: Pick<Asset, 'nextDue'>, now = today()): Due => dueBy(a.nextDue || undefined, now)

/** Whether an asset wants something doing: its service or test is due, or it is in a poor way. Nothing is ever due on a chair. */
export const needsAttention = (a: Pick<Asset, 'nextDue' | 'condition' | 'plain'>, now = today()): boolean =>
  onRegister(a) && (a.condition === 'defective' || a.condition === 'poor' || dueState(a, now) === 'overdue' || dueState(a, now) === 'soon')

/** What is filed under furniture is called, and the quiet colour it goes by: it is no category of equipment. */
const FURNITURE = { label: 'Furniture and fittings', color: '#8391a1' }
/** What an asset is filed under. */
export const catOf = (a: Pick<Asset, 'category' | 'plain'>): { label: string; color: string } => (a.plain ? FURNITURE : (ASSET_CATEGORY[a.category] ?? ASSET_CATEGORY.other))

/** What an asset goes by for its picture: which type it is or, for one that was never given a type, its category. */
export const iconOf = (a: Pick<Asset, 'kind' | 'category' | 'plain'>): string => (a.plain ? 'furniture' : a.kind && ASSET_TYPE[a.kind] ? a.kind : a.category)

/** What an asset is, in a word or two: what it is called in the library, where it is out of one. `p`: the job, which may have the thing with it. */
export const typeName = (a: Pick<Asset, 'kind' | 'category' | 'lib' | 'plain'>, p?: Pick<Project, 'lib'>): string => libOf(p, a.lib)?.name ?? (a.plain ? 'Furniture' : (a.kind && ASSET_TYPE[a.kind]?.label) || catOf(a).label)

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
  // it has been got at after all
  delete a.missed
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

/** Whether all sorts of things go under the type that it is, so that only one of the same name is like it. */
const unlike = (a: Asset): boolean => a.category === 'appliance' || a.kind === 'other' || a.kind === 'machine'

/** One whose make and model may be this one's too, while this one says nothing of either. A kettle is only like another kettle, whoever made the toaster. */
export const makerOf = (p: Project, a: Asset): Asset | undefined => (a.make || a.model ? undefined : lastLike(p, a, (x) => !!(x.make || x.model), unlike(a)))

/** Whether it has been tested on this visit, near enough: an old pass is not a pass today. */
export const testedLately = (a: Pick<Asset, 'pat'>, now = today()): boolean => a.pat.some((r) => r.date >= addMonths(now, -1))

const PLATE = ['cls', 'fuse', 'watts', 'lead'] as const
/** What is known of something that plugs in, with what somebody has now read off its plate or measured. */
export const readOff = (e: Elec | undefined, x: Partial<Pick<Elec, (typeof PLATE)[number]>>): Elec => ({ cls: 'I', ...e, ...x, read: { ...e?.read, ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v !== undefined])) } })
/** The same of another one like it, whose plate nobody has looked at. */
export const unread = (e: Elec): Elec => {
  const { read: _, ...usual } = e
  return usual
}

/**
 * What is known of one before it is tested. What was read off its own plate comes first and, for the rest, what was read off that of
 * another just like it on the job comes before what the library says of its kind: of twelve lamps the first is looked up, and not all twelve.
 */
export function plateOf(p: Pick<Project, 'assets'>, a: Asset): Elec | undefined {
  const same = (x: Asset) => (a.lib || x.lib ? x.lib === a.lib : x.name.trim().toLowerCase() === a.name.trim().toLowerCase()) && (['make', 'model'] as const).every((k) => !x[k] || !a[k] || x[k] === a[k])
  const like = p.assets.filter((x) => x.id !== a.id && x.elec?.read && same(x)).at(-1)?.elec
  if (!like) return a.elec
  const own = a.elec?.read
  return { ...unread(like), ...a.elec, ...Object.fromEntries(PLATE.filter((k) => like.read?.[k] && !own?.[k]).map((k) => [k, like[k]])), read: own }
}

/**
 * A new test, as far as it can be filled in before it is done: today, who is here, and the time to the next that this one had
 * before, or the last one like it. Its class is what its plate says or, where nobody has read that, what it was the last time, and
 * its fuse the one that was in it then: or else what is usual for one of its kind. What was read is never carried over. `after` is
 * the test that has just been saved, where one follows another.
 */
export function startTest(p: Project, a: Asset, by = '', after?: Pick<PatRecord, 'date' | 'by'>): { rec: PatRecord; months: number } {
  const [own, e] = [a.pat[0], plateOf(p, a)]
  const last = own ?? lastLike(p, a, (x) => x.pat.length > 0)?.pat[0]
  // a toaster says nothing of what a lamp is
  const like = lastLike(p, a, (x) => x.pat.length > 0, unlike(a))?.pat[0]
  const fuse = own?.fuse ?? (e?.plug === false ? 'N/A' : e?.fuse ? String(e.fuse) : like?.fuse)
  return {
    rec: { date: after?.date || today(), cls: (e?.read?.cls ? e.cls : own?.cls) ?? e?.cls ?? like?.cls ?? 'I', visual: true, result: 'pass', by: after?.by || by || last?.by || '', note: '', ...(fuse && a.category === 'appliance' ? { fuse } : {}) },
    months: last?.months || 12,
  }
}

/** The next to test after this one, going down the list and round to its beginning again: one of the same sort, not done on this visit. */
export function nextToTest(list: readonly Asset[], a: Asset, date = today()): Asset | undefined {
  const at = list.findIndex((x) => x.id === a.id)
  const same = (x: Asset) => x.id !== a.id && onRegister(x) && (a.category === 'appliance' || !a.kind ? x.category === a.category : x.kind === a.kind)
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
  if (moved) codeWhereItIs(p, a)
}

/** One more in the same room, of the same type, still to be called what it is. */
export function addBeside(p: Project, id: ID): ID | undefined {
  const a = p.assets.find((x) => x.id === id)
  if (!a) return undefined
  const l = p.buildings.find((x) => x.id === a.buildingId)?.levels.find((x) => x.id === a.levelId)
  const room = roomForItem(l, a)
  const at = room ? clearOf(p, a.levelId, room.poly, v(a.x, a.y)) : v(a.x + 0.6, a.y)
  const { buildingId, levelId, h, angle, front, w, d, ht, category, lib, plain, tints, elec } = a
  const kind = a.kind ?? (category === 'appliance' ? category : undefined)
  const name = lib ? (libOf(p, lib)?.name ?? a.name) : (kind && ASSET_TYPE[kind]?.label) || ASSET_CATEGORY[category].label
  const n = addAsset(p, { buildingId, levelId, x: at.x, y: at.y, h, angle }, name, category, { kind, w, d, ht, ...(front && { front }), ...(lib && { lib }), ...(plain && { plain }), ...(tints && { tints }), ...(elec && { elec: unread(elec) }) })
  n.tag = nextAssetCode(p, buildingId, typeCode(a, p), n.id)
  return n.id
}

/** Where an asset is, given as a list from the room outwards. The room is worked out by the caller. */
export function assetWhere(p: Project, a: Asset, room: string): string {
  const b = p.buildings.find((x) => x.id === a.buildingId)
  if (b?.grounds) return b.name
  const l = b?.levels.find((x) => x.id === a.levelId)
  return [room, l?.name, severalBuildings(p) ? b?.name : ''].filter((x, i, arr) => x && arr.indexOf(x) === i).join(' · ')
}

/** Codes in the order of the numbers in them. One made once: to ask for it by its options each time two are compared takes a hundred times as long, which on a big register is felt at every letter typed. */
export const byCode = new Intl.Collator(undefined, { numeric: true }).compare

/** What is on the register and what is only furniture, in the order that they are on the job. */
export const equipmentOf = (p: Pick<Project, 'assets'>): Asset[] => p.assets.filter(onRegister)
export const furnitureOf = (p: Pick<Project, 'assets'>): Asset[] => p.assets.filter((a) => !onRegister(a))

/** How much of each there is among some of them, for a line that says what is in a room or goes with a floor: "2 assets", "14 pieces of furniture". */
export function inThings(list: readonly Asset[]): string[] {
  const n = list.filter((a) => a.plain).length
  return [list.length - n && plural(list.length - n, 'asset'), n && plural(n, 'piece of furniture', 'pieces of furniture')].filter((x): x is string => !!x)
}

/** Those of a list that were asked for. A number with its letters is the one thing that has it, however it was written; anything else is looked for word by word, and a number among the words is one by itself and never a part of another. `said`: what is told of each, besides its number. */
export function whichAre(list: readonly Asset[], q: string, said: (a: Asset) => string): Asset[] {
  const number = numberTyped(q)
  const one = number?.letters ? list.filter((a) => answersTo(a.tag, number) > 1) : []
  if (one.length) return one
  // "no. 3" is a 3
  const words = (number && !number.letters ? String(number.n) : q.toLowerCase()).split(/\s+/).filter(Boolean).map((w) => ({ w, number: numberTyped(w), bare: /^\d{1,3}$/.test(w) && new RegExp(`(^|\\D)0*${Number(w)}(\\D|$)`) }))
  return words.length
    ? list.filter((a) => {
        const [text, tag] = [said(a).toLowerCase(), a.tag.toLowerCase()]
        return words.every(({ w, number: n, bare }) => (n && answersTo(tag, n) > 0) || (bare ? bare.test(text) : text.includes(w) || tag.includes(w)))
      })
    : [...list]
}

/** Several of the same thing, as one line of a list. */
export interface Lot {
  key: string
  name: string
  items: Asset[]
}
/** A list with what is out of the library counted: six of the same chair are one line, "6 × Office chair". Anything else has a line of its own. */
export function lots(list: readonly Asset[]): Lot[] {
  const by = new Map<string, Lot>()
  for (const a of list) {
    const key = a.lib ? `${a.lib} ${a.name.trim().toLowerCase()}` : a.id
    const had = by.get(key)
    if (had) had.items.push(a)
    else by.set(key, { key, name: a.name, items: [a] })
  }
  return [...by.values()]
}
export const lotName = (x: Lot): string => (x.items.length > 1 ? `${x.items.length} × ${x.name}` : x.name)

/** The numbers of a few things as somebody would say them: "OCH-001 to 006, 009". Those that were typed in by hand are given as they are. */
export function numbersOf(list: readonly Pick<Asset, 'tag'>[]): string {
  const at = list.map((a) => ({ tag: a.tag, c: codeParts(a.tag) })).filter((x) => x.tag).sort((a, b) => byCode(a.c ? `${a.c.letters}-${a.c.n}` : a.tag, b.c ? `${b.c.letters}-${b.c.n}` : b.tag))
  const three = (n: number) => String(n).padStart(3, '0')
  const out: string[] = []
  let letters: string | undefined
  for (let i = 0; i < at.length; i++) {
    const c = at[i].c
    if (!c) {
      out.push(at[i].tag)
      letters = undefined
      continue
    }
    let j = i
    while (at[j + 1]?.c?.letters === c.letters && at[j + 1].c!.n === at[j].c!.n + 1) j++
    const first = `${letters === c.letters ? '' : `${c.letters}-`}${three(c.n)}`
    // two in a row are said one by one
    if (j - i > 1) out.push(`${first} to ${three(at[j].c!.n)}`)
    else j = i
    if (j === i) out.push(first)
    letters = c.letters
    i = j
  }
  return out.join(', ')
}

export interface InRoom {
  /** The room, or the storey for what is in none. */
  id: ID
  /** What the place is called, and where that is. */
  room: string
  where: string
  buildingId: ID
  items: Asset[]
}
/** Assets room by room, in the order of the buildings, their storeys and the rooms on each, and by their codes in every room. */
export function byRoom(p: Project, list: readonly Asset[]): InRoom[] {
  const out: InRoom[] = []
  const at = new Map<ID, Map<ID | undefined, Asset[]>>()
  const several = severalBuildings(p)
  const storey = new Map(p.buildings.flatMap((b) => b.levels.map((l) => [l.id, l] as const)))
  for (const a of list) {
    const room = roomForItem(storey.get(a.levelId), a)?.id
    const rooms = at.get(a.levelId) ?? new Map<ID | undefined, Asset[]>()
    at.set(a.levelId, rooms)
    const here = rooms.get(room)
    if (here) here.push(a)
    else rooms.set(room, [a])
  }
  for (const b of p.buildings)
    for (const l of [...b.levels].sort((x, y) => x.elevation - y.elevation)) {
      const rooms = at.get(l.id)
      const where = b.grounds ? '' : [l.name, several ? b.name : ''].filter(Boolean).join(' · ')
      for (const r of rooms ? [...l.rooms, undefined] : []) {
        const items = rooms!.get(r?.id)
        if (items) out.push({ id: r?.id ?? l.id, room: r?.name ?? (b.grounds ? b.name : 'In no room'), where, buildingId: b.id, items: items.sort((x, y) => byCode(x.tag, y.tag)) })
      }
    }
  return out
}

/** The furniture, a row for each piece, room by room. */
export const furnitureRows = (p: Project): string[][] => [
  ['Number', 'Name', 'What it is', 'Room', 'Storey', 'Building', 'Wide (m)', 'Deep (m)', 'High (m)', 'Notes'],
  ...byRoom(p, furnitureOf(p)).flatMap(({ room, buildingId, items }) => {
    const b = p.buildings.find((x) => x.id === buildingId)
    return items.map((a) => [a.tag, a.name, typeName(a, p), room, b?.grounds ? '' : (b?.levels.find((l) => l.id === a.levelId)?.name ?? ''), b?.name ?? '', String(a.w), String(a.d), String(a.ht), openWords(p, { t: 'asset', id: a.id })])
  }),
]

/** The register, a row for each asset, building by building. Furniture is not on it. */
export function assetRows(p: Project, roomOf: (a: Asset) => string): string[][] {
  const order = new Map(p.buildings.map((b, i) => [b.id, i]))
  const list = equipmentOf(p).sort((a, b) => (order.get(a.buildingId) ?? 99) - (order.get(b.buildingId) ?? 99) || byCode(a.tag, b.tag))
  return [
    ['Asset code', 'Name', 'Building code', 'Building', 'Type', 'Category', 'Make', 'Model', 'Serial', 'Location', 'Condition', 'Installed', 'Last inspected', 'Next due', 'Supplied by', 'Last test result', 'Notes'],
    ...list.map((a) => {
      const b = p.buildings.find((x) => x.id === a.buildingId)
      const c = p.circuits.find((x) => x.id === a.circuitId)
      return [a.tag, a.name, buildingCode(p, b), b?.name ?? '', typeName(a, p), catOf(a).label, a.make, a.model, a.serial, assetWhere(p, a, roomOf(a)), a.condition, a.installed, a.lastService, a.nextDue, c?.name ?? '', a.pat[0]?.result ?? '', openWords(p, { t: 'asset', id: a.id })]
    }),
  ]
}
