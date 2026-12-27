// Work that is proposed, shown where it is to go: a socket here, a light there, or anything else in somebody's own words.
// A customer shows what they would like on their copy, and once it is sent it stands on the electrician's own drawing of the
// same place. An electrician shows what they are pricing in the same way (see proposed.ts). It is no part of the drawing
// until the electrician puts it there: nothing is wired to it, tested or counted with the rest before that.

import { roomNameAt } from '../geom/geom'
import { placeAuto } from './auto'
import { OTHER, POINT_KIND, kindName, pointKind } from './catalog'
import { addNote } from './notes'
import { addPoint, uid } from './ops'
import { levelOf } from './storeys'
import type { ID, Placed, Project, Quote, Wish } from './types'

export { OTHER }
export const WISH_COLOR = '#34e0a1'
/** The most that go in one request. */
export const MOST_WISHES = 60

/** What people ask for in and around a home, the likeliest first. */
export const WISH_KINDS = ['socket2', 'light', 'downlight', 'switch1', 'socket-usb', 'outside-light', 'socket-out', 'ev', 'wall-light', 'dimmer', 'smoke', 'extractor', 'ceiling-fan', 'data', 'tv', 'cctv', 'doorbell', 'shower', 'thermostat']
export const WISH_GARDEN = ['spike-light', 'post-lantern', 'bollard-light', 'deck-light', 'outside-light', 'floodlight', 'hook-up', 'ev-post', 'pond-pump', 'gate-motor', 'cctv-column']

/** As it is sent: with where it is in words as well, for whoever has not got the drawing open. */
export interface Want extends Omit<Wish, 'ask' | 'got' | 'out' | 'offer'> {
  where: string
}

/** What it has become on the drawing, if it is still there. */
export const gotOf = (p: Project, w: Wish): boolean => !!w.got && (p.points.some((x) => x.id === w.got) || !!p.notebook?.some((x) => x.id === w.got))
/** What a customer asked for is asked for still if it is taken off the drawing again. An electrician's own that was put on, and then taken off, is done with. */
const settled = (p: Project, w: Wish): boolean => !!w.out || (!w.ask && !!w.offer?.off) || (w.ask ? gotOf(p, w) : !!w.got)
/** Still to be settled: neither on the drawing nor left out. These are the ones that show. */
export const wishesOf = (p: Project): Wish[] => (p.wishes ?? []).filter((w) => !settled(p, w) && !!levelOf(p, w.buildingId, w.levelId))
/** Theirs to change, whoever has it open. A customer's, until it is sent, or while the request it is part of is being put right; and an electrician's own. What was asked for stays on the electrician's drawing as it was asked for, and what they have been quoted for on the customer's as it was quoted. */
export const isMine = (p: Project, w: Wish, of?: ID): boolean => (p.shared ? (w.ask ? w.ask === of : !w.offer) : !w.ask)

export const aboutOf = (p: Project, w: Pick<Wish, 'on'>): string | undefined => {
  const it = w.on && (w.on.t === 'point' ? p.points : w.on.t === 'board' ? p.boards : p.assets).find((x) => x.id === w.on!.id)
  if (!it) return undefined
  return ('label' in it && it.label) || ('name' in it && it.name) || (it.kind && POINT_KIND[it.kind] ? kindName(it.kind) : undefined)
}

const upper = (s: string) => s.replace(/^./, (c) => c.toUpperCase())
/** What it is, in a few words. */
export const wishName = (w: Pick<Wish, 'kind' | 'words'>): string => (w.kind === OTHER ? upper(w.words?.trim().split('\n')[0] || 'Something here') : kindName(w.kind))
/** Anything they said about it, over and above what it is. */
export const wishWords = (w: Pick<Wish, 'kind' | 'words'>): string => (w.kind === OTHER ? (w.words?.trim().split('\n').slice(1).join('\n').trim() ?? '') : (w.words?.trim() ?? ''))
export const wishWhere = (p: Project, w: Placed & { kind: string }): string => {
  const at = levelOf(p, w.buildingId, w.levelId)
  if (!at) return ''
  if (at.b.grounds) return at.b.name
  const room = roomNameAt(at.l, w.kind === OTHER ? { x: w.x, y: w.y } : w)
  const of = p.buildings.filter((b) => !b.grounds).length > 1 && at.b.name
  // on the outside of a wall: which storey only where that is not the one the ground is at
  if (room === 'Outside') return [of, of ? 'outside' : 'Outside', at.l.elevation > 0.5 && at.l.name.toLowerCase()].filter(Boolean).join(', ')
  return [of, room || at.l.name].filter(Boolean).join(', ')
}

const mm = (n: number) => Math.round(n * 1000) / 1000
export const wantOf = (p: Project, w: Wish): Want => {
  const { ask: _a, got: _g, out: _o, offer: _f, ...rest } = w
  return { ...rest, x: mm(w.x), y: mm(w.y), h: mm(w.h), angle: mm(w.angle), where: wishWhere(p, w) }
}

/** What came with a request, with nothing taken on trust: it was written on somebody else's device. */
export function readWants(raw: unknown): Want[] {
  if (!Array.isArray(raw)) return []
  const text = (x: unknown, most: number) => (typeof x === 'string' ? x.slice(0, most) : '')
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 100000 ? x : undefined)
  return raw.slice(0, MOST_WISHES).flatMap((r: unknown): Want[] => {
    const o = (r ?? {}) as Record<string, unknown>
    const [id, buildingId, levelId, kind] = [text(o.id, 60), text(o.buildingId, 60), text(o.levelId, 60), text(o.kind, 40)]
    const [x, y, h] = [num(o.x), num(o.y), num(o.h)]
    if (!id || !buildingId || !levelId || x === undefined || y === undefined) return []
    const known = kind !== OTHER && Object.hasOwn(POINT_KIND, kind)
    const on = o.on as { t?: unknown; id?: unknown } | undefined
    const about = on && (on.t === 'point' || on.t === 'board' || on.t === 'asset') && typeof on.id === 'string' ? ({ t: on.t, id: on.id.slice(0, 60) } as const) : undefined
    const words = text(o.words, 1000)
    return [{ id, kind: known ? kind : OTHER, ...(words || !known ? { words } : {}), ...(about ? { on: about } : {}), buildingId, levelId, x, y, h: h ?? (known ? pointKind(kind).h : 1.2), angle: num(o.angle) ?? 0, where: text(o.where, 120) }]
  })
}

export interface WantLine {
  kind: string
  name: string
  n: number
  where: string
  words: string
}
/** The same things in the same place said once: 2 double sockets in the kitchen. */
export function wantLines(wants: readonly Want[]): WantLine[] {
  const out = new Map<string, WantLine>()
  for (const w of wants) {
    const line = { kind: w.kind, name: wishName(w), n: 1, where: w.where, words: wishWords(w) }
    const key = JSON.stringify([line.kind, line.name, line.where, line.words])
    const had = out.get(key)
    if (had) had.n++
    else out.set(key, line)
  }
  return [...out.values()]
}
export const sayLine = (l: WantLine): string => `${l.n > 1 ? `${l.n} × ` : ''}${l.name}${l.where ? `, ${l.where}` : ''}${l.words ? `: ${l.words}` : ''}`

/** What to call all of it: "2 × Double socket and 3 more". What the rest are is in the list under it. */
export function wantTitle(wants: readonly Want[]): string {
  const n = new Map<string, number>()
  for (const w of wants) n.set(wishName(w), (n.get(wishName(w)) ?? 0) + 1)
  const [first] = [...n].sort((a, b) => b[1] - a[1])
  if (!first) return ''
  const [name, c] = first
  const more = wants.length - c
  return `${c > 1 ? `${c} × ` : ''}${name.length > 80 ? `${name.slice(0, 77)}…` : name}${more ? ` and ${more} more` : ''}`
}

/** Put one on their copy, or on the drawing it is being looked at on. */
export function addWish(p: Project, w: Omit<Wish, 'id'> & { id?: ID }): Wish {
  const made: Wish = { id: uid(), ...w }
  ;(p.wishes ??= []).push(made)
  return made
}
export function dropWish(p: Project, id: ID): void {
  offPapers(p, id)
  p.wishes = (p.wishes ?? []).filter((w) => w.id !== id)
  if (!p.wishes.length) delete p.wishes
}
/** The quotes that some of what is on a customer's copy is on, whatever they have said to them. */
export function offersOf(p: Pick<Project, 'wishes'>): { paper: ID; no: string }[] {
  const by = new Map((p.wishes ?? []).flatMap((w) => (w.offer ? [[`${w.offer.paper} ${w.offer.no}`, { paper: w.offer.paper, no: w.offer.no }] as const] : [])))
  return [...by.values()]
}
/** What is on a quote they have said no to is not shown any more, until they change their mind. */
export function answerOffers(p: Project, no: (x: { paper: ID; no: string }) => boolean): void {
  for (const w of p.wishes ?? []) {
    if (!w.offer || !!w.offer.off === no(w.offer)) continue
    if (w.offer.off) delete w.offer.off
    else w.offer.off = true
  }
}

/** What is not to be done is not to be charged for. What has been sent to somebody stays as they have it. */
export function offPapers(p: Project, id: ID): void {
  for (const q of [p.quote, ...(p.quotes ?? [])]) if (q?.proposes?.includes(id) && !q.sent && !q.invoice) rename(p, q, () => takeOffPaper(q, id))
}
export function takeOffPaper(q: Quote, id: ID): void {
  q.proposes = (q.proposes ?? []).filter((x) => x !== id)
  // one in somebody's own words is a line of its own
  q.lines = q.lines.filter((l) => l.id !== id)
}
/** What to call a quote for these: what most of it is, and how much more there is. */
const titleFor = (p: Project, ids: readonly ID[]): string => wantTitle((p.wishes ?? []).filter((w) => ids.includes(w.id) && !w.out).map((w) => wantOf(p, w)))
/** Change what a quote is for. Its name goes with what is on it, unless it has been given another. */
export function rename(p: Project, q: Quote, fn: () => void): void {
  const own = !q.title || q.title === titleFor(p, q.proposes ?? [])
  fn()
  if (!own) return
  const title = titleFor(p, q.proposes ?? [])
  if (title) q.title = title
  else delete q.title
}

/**
 * What came with a request goes on the job it is about, to be looked at in its place. What is there already, on the
 * drawing or left out, is not put there twice. Gives back how many of them have a storey here to stand on.
 */
export function bringWants(p: Project, ask: ID, wants: readonly Want[]): number {
  const there = wants.filter((w) => levelOf(p, w.buildingId, w.levelId))
  for (const { where: _, ...w } of there) if (!p.wishes?.some((x) => x.id === w.id)) addWish(p, { ...w, ask })
  // one they have since moved, changed or taken off goes by what they say now, as long as nothing has been done about it here
  p.wishes = (p.wishes ?? []).flatMap((w) => {
    const now = there.find((x) => x.id === w.id)
    if (w.got || w.out || (w.ask ? w.ask !== ask : !now)) return [w]
    if (!now) return []
    const { where: _, ...rest } = now
    return [{ ...rest, ask, ...(w.offer ? { offer: w.offer } : {}) }]
  })
  if (!p.wishes.length) delete p.wishes
  return there.length
}

/** The request has been sent, or it was put right: these went with it. */
export function markSent(p: Project, ask: ID, ids: readonly ID[]): void {
  for (const w of p.wishes ?? []) if (ids.includes(w.id)) w.ask = ask
  // what was taken out of it again goes from the build as well
  p.wishes = (p.wishes ?? []).filter((w) => w.ask !== ask || ids.includes(w.id))
  if (!p.wishes.length) delete p.wishes
}

/** What a customer's copy shows, by how each request stands: `gone` are over with, or were turned down; and one that was taken back is theirs again, not sent. */
export function settleWishes(p: Project, asks: readonly { id: ID; wants: readonly Want[]; gone: boolean }[], changing?: ID): void {
  const by = new Map(asks.map((a) => [a.id, a]))
  for (const w of [...(p.wishes ?? [])]) {
    const a = w.ask ? by.get(w.ask) : undefined
    if (a?.gone) dropWish(p, w.id)
    else if (w.ask && !a && w.ask !== changing) delete w.ask
  }
  for (const a of asks) if (!a.gone && a.wants.length) bringWants(p, a.id, a.wants)
}

/**
 * Put one on the drawing for real. An item from the catalogue goes in as any other does, wired where it can be; something in
 * their own words is a thing to do, marked at that place. Gives back what it is there.
 */
export function putOn(p: Project, id: ID, wire: boolean): ID | undefined {
  const w = p.wishes?.find((x) => x.id === id)
  if (!w || !levelOf(p, w.buildingId, w.levelId)) return undefined
  const { buildingId, levelId, x, y, h, angle } = w
  const at = { buildingId, levelId, x, y, h, angle }
  const words = w.words?.trim() ?? ''
  const got =
    w.kind === OTHER
      ? addNote(p, { kind: 'todo', text: words || 'Something they asked for', at: { buildingId, levelId, x, y, h }, on: w.on && aboutOf(p, w) ? { ...w.on } : { t: 'level', id: levelId } }).id
      : wire
        ? placeAuto(p, w.kind, at, words ? { notes: words } : {}).pointId
        : addPoint(p, w.kind, at, undefined, undefined, words ? { notes: words } : {}).id
  const live = p.wishes!.find((q) => q.id === id)!
  live.got = got
  delete live.out
  return got
}

/**
 * What a customer had on their copy, once a newer copy has come in its place: what they have not sent stays, and so does
 * what they have, until it is there for real. Something of that kind close by is taken to be it. What they are being quoted
 * for comes with the copy, and goes by that alone.
 */
export function stillWished(had: readonly Wish[] | undefined, now: Project): Wish[] | undefined {
  const offers = new Map((now.wishes ?? []).filter((w) => w.offer).map((w) => [w.id, w]))
  const left = (had ?? []).flatMap((w): Wish[] => {
    const { offer: was, ...own } = w
    if (was && !w.ask) return []
    if (!levelOf(now, w.buildingId, w.levelId) || (w.ask && w.kind !== OTHER && now.points.some((x) => x.kind === w.kind && x.levelId === w.levelId && Math.hypot(x.x - w.x, x.y - w.y) < 0.6))) return []
    const offer = offers.get(w.id)?.offer
    offers.delete(w.id)
    return [{ ...own, ...(offer ? { offer } : {}) }]
  })
  const all = [...left, ...offers.values()]
  return all.length ? all : undefined
}
