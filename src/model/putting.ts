// Putting in what comes out of the library, and turning it, moving it, putting another beside it, and giving it a colour and a size of its
// own. Where it goes is worked out in landing.ts; here it is done to the job, so that each is one step of Undo. It is fetched with the
// menu that things are chosen from, or the first time that one of them is picked up: see atHand.ts.

import { isDraft, original } from 'immer'
import { create } from 'zustand'
import { findLevel } from '../elec/routes'
import { fromSite, pointInPoly, toSite } from '../geom/geom'
import { unread } from './assets'
import { pointKind } from './catalog'
import { frame, fromFace } from './faces'
import { seenAt, sideAt } from './finishing'
import { colour } from './fields'
import { alongIt, askew, bodyFrom, bodyOf, goesWith, isClear, isIn, landing, onThisSide, swung, tidy, wallSide, type Body, type How, type Landed, type Spot } from './landing'
import { addLib, assetFrom, libOf, shelfNow, type LibThing, type ModelSpec } from './library'
import { madeBy, madeNow } from './made'
import { BRICK, fabricOf } from './fabric'
import { fitsUnder, fitted, homeOf, spanAt, type Fit } from './fabricplace'
export { fitsOf, overhangs } from './fabricplace'
import { alongWith, bringNewer } from './newer'
import { shiftItem } from './notes'
import { addAsset, addPoint, removePoint, uid } from './ops'
import type { Hit3D } from './place'
import { ensureGrounds, nextAssetCode, typeCode, withFurniture } from './site'
import { asDrawn, letDown as comeDown, onThing, stoodOn, under } from './stand'
import { useStore, type PutLooks } from './store'
import type { Asset, Building, ID, Project, Vec2 } from './types'

export type Model = LibThing & { spec: ModelSpec }
const isModel = (t: LibThing | undefined): t is Model => t?.spec.t === 'model'
/** A key for one go at something, so that it is taken back with one Undo. */
const oneGo = () => `thing:${uid()}`
const mm = (n: number) => Math.round(n * 1000) / 1000 + 0
const QUARTER = Math.PI / 2
const RECENT = 24
type Dim = 'w' | 'd' | 'ht'

/** What there is to choose from by an id: the app's own, what somebody has made, and what came with this job. */
export function thingBy(id: ID | undefined): Model | undefined {
  if (!id) return undefined
  const t = shelfNow().get(id) ?? madeBy(id) ?? libOf(useStore.getState().project ?? undefined, id)
  return isModel(t) ? t : undefined
}

/** Those that have been put in of what is in hand, the newest last. */
export const useJustPut = create<{ ids: ID[] }>(() => ({ ids: [] }))
/** The last of them that is there: one can have been taken back again. The menu says its number, and what is done there is done to it. */
export function lastPut(p = useStore.getState().project, { ids } = useJustPut.getState()): Asset | undefined {
  for (const id of [...ids].reverse()) {
    const a = p?.assets.find((x) => x.id === id)
    if (a) return a
  }
  return undefined
}
const nonePut = () => useJustPut.setState({ ids: [] })
const wasPut = (id: ID) => useJustPut.setState(({ ids }) => ({ ids: [...ids.filter((x) => x !== id), id] }))
/** How far the one in hand has been turned from having its back to the wall since it was chosen: the next ones along the wall are as the last. */
let aside = 0
/** Where the last one was put in, and whether the mouse has gone on from there to where the next is to be. */
let last: Spot | undefined
let ahead = false

/** What goes in is there to be seen, and what is there already with it, though that sort of thing had been put out of sight. */
const inSight = (sort: 'furniture' | 'assets' | 'points') => {
  const st = useStore.getState()
  if (!st.ui.layers[sort]) st.setLayers({ [sort]: true })
}

/** Take something up to put in: each tap puts one in, until another is chosen or it is put down. */
export function choose(id: ID, tints?: readonly string[]) {
  const st = useStore.getState()
  if (st.ui.placeLib !== id) {
    aside = 0
    last = undefined
    nonePut()
  }
  st.setUi({ tool: 'asset', placeLib: id, placeTints: tints?.length ? [...tints] : undefined, selection: null, chainFrom: undefined })
  if (!fabricOf({ lib: id })) inSight('furniture')
}

/** Put it down again, and the menu that it came out of away: or have that stay, for another to be chosen. */
export function putDown(menu = false) {
  const st = useStore.getState()
  nonePut()
  aside = 0
  last = undefined
  st.setUi({ tool: 'select', placeLib: undefined, placeTints: undefined, panel: menu ? 'things' : 'none' })
}

/** A finish by its id, wherever it is to be had. */
const finishOf = (p: Pick<Project, 'lib'>, id: ID) => shelfNow().get(id) ?? libOf(p, id) ?? madeBy(id)

const used = (id: ID) => {
  const st = useStore.getState()
  if (st.settings.recentThings?.[0] !== id) st.setSettings((s) => void (s.recentThings = [id, ...(s.recentThings ?? []).filter((x) => x !== id)].slice(0, RECENT)))
}

/** What is in hand, as it is to be: a part of the building is as big as was asked for, and as tall or as long as it has to be where nobody has said. */
function inHand(t: Model): Body {
  const looks = useStore.getState().ui.placeLooks?.[t.id]
  const built = fabricOf({ lib: t.id })
  if (!built) return bodyFrom(t)
  const { w, d, ht } = { ...t.spec, ...given(looks) }
  const said = built.built === 'beam' ? looks?.w : looks?.ht
  return { ...bodyFrom(t, { w, d: built.form === 'round' ? w : d, ht }), ...(said !== undefined && { fit: false as const }) }
}
const given = (looks: PutLooks | undefined) => Object.fromEntries((['w', 'd', 'ht'] as const).flatMap((k) => (looks?.[k] === undefined ? [] : [[k, looks[k]]]))) as Partial<Record<Dim, number>>
/** What a section of a wall is in where nobody has said: not what the wall itself is in, or there would be nothing to see. */
function otherThan(p: Project, at: Spot): ID {
  const b = p.buildings.find((x) => x.id === at.buildingId)
  const l = b?.levels.find((x) => x.id === at.levelId)
  if (!b || !l || l.rooms.some((r) => pointInPoly(at, r.poly))) return 'brick-red'
  const now = seenAt(p, sideAt(b, l, at, at.out) ?? { t: 'building', id: b.id })
  return /brick/.test(now ?? 'brick') ? 'render-white' : 'brick-red'
}
/** And what it is to look like besides. */
const wearing = (looks: PutLooks | undefined): Partial<Asset> => ({ ...(looks?.faced && { faced: looks.faced }), ...(looks?.frame && { frame: looks.frame }) })

/** What the thing in hand would do for a place, or nothing where there is none for it there. For its outline before it is put in, and for putting it in. */
export function wouldLand(at: Spot): (Landed & { thing: Model; body: Body }) | undefined {
  const { project: p, ui } = useStore.getState()
  const thing = thingBy(ui.placeLib)
  if (!p || !thing) return undefined
  // right where the last one went in, it is that one that is meant, until the mouse goes on from there
  ahead = !last || last.levelId !== at.levelId || Math.hypot(last.x - at.x, last.y - at.y) > 0.08
  if (!ahead && lastPut(p)) return undefined
  const body = inHand(thing)
  const home = body.built ? homeOf(p, body.built, at) : at
  const to = landing(p, body, home, { turn: ui.placeTurn, quarter: aside })
  // one that goes to another part of the site is shown where that is from here
  return to && { ...(home.levelId === at.levelId ? to : seenFrom(p, home, at, to)), thing, body: { ...body, ...to.size } }
}

/** A place in one building as it is from another. */
function seenFrom(p: Project, home: Spot, at: Spot, to: Landed): Landed {
  const [b, from] = [home, at].map((s) => p.buildings.find((x) => x.id === s.buildingId)!)
  const up = (x: Building, id: ID) => x.levels.find((l) => l.id === id)?.elevation ?? 0
  return { ...to, ...fromSite(from, toSite(b, to)), h: to.h + up(b, home.levelId) - up(from, at.levelId), angle: to.angle + ((b.rotation - from.rotation) * Math.PI) / 180 }
}

/** Put the thing in hand in where a place was tapped for it. `key`: that of what was done to have somewhere to put it, so that one Undo takes back the two. */
export function putThing(at: Spot, key = oneGo()): ID | undefined {
  const st = useStore.getState()
  const p = st.project
  const t = thingBy(st.ui.placeLib)
  if (!p || !t) return undefined
  const body = inHand(t)
  const home = body.built ? homeOf(p, body.built, at) : at
  const to = landing(p, body, home, { turn: st.ui.placeTurn, quarter: aside })
  if (!to) return void st.toast(body.built?.built === 'open' ? 'That goes in a ceiling. Tap inside a room that has one.' : t.spec.stands === 'wall' ? 'That goes on a wall. Tap a wall, or the floor right beside one.' : 'There is nothing up there to stand it on. Tap inside the walls.')
  let id = ''
  const along = alongWith(p, t)
  const looks = st.ui.placeLooks?.[t.id]
  const { w, d: deep, ht } = { ...body, ...to.size }
  const faced = looks?.faced ?? (t.id === 'wall-section' ? otherThan(p, home) : undefined)
  const more: Partial<Asset> = body.built ? { w, d: deep, ht, ...(t.id === 'wall-frame' && { frame: BRICK }), ...wearing({ ...looks, faced }) } : to.fixed ? { fixed: to.fixed } : {}
  st.mutate((d) => {
    const x = faced ? finishOf(d, faced) : undefined
    if (x) addLib(d, x, madeNow())
    id = add(d, t, { buildingId: home.buildingId, levelId: home.levelId, x: to.x, y: to.y, h: to.h, angle: to.angle }, st.ui.placeTints, more)
  }, key)
  if (along) st.toastUndo(along)
  used(t.id)
  last = at
  ahead = false
  if (home.levelId !== at.levelId && home.buildingId === at.buildingId) st.toast(`That stands on the ground, so it is on ${p.buildings.find((b) => b.id === home.buildingId)?.levels.find((l) => l.id === home.levelId)?.name ?? 'the ground floor'}.`)
  st.setUi({ placeTurn: to.angle, ...(useStore.getState().ui.selection ? { selection: null } : {}) })
  wasPut(id)
  return id
}

/** One more of a thing on a job, with a number and with all that it needs to look the same wherever the job goes. */
export function add(d: Project, t: Model, at: { buildingId: ID; levelId: ID; x: number; y: number; h: number; angle: number }, tints?: readonly string[], more: Partial<Asset> = {}): ID {
  const { name, category, ...rest } = assetFrom(t, tints)
  const { buildingId, levelId, x, y, h, angle } = at
  const a = addAsset(d, { buildingId, levelId, x, y, h, angle }, name, category, { ...rest, ...more })
  a.tag = nextAssetCode(d, buildingId, t.spec.code, a.id)
  // those that are there from before it was last changed go along with it in all, and are not left in its new shape at their old size
  if (!bringNewer(d, t, madeNow())) addLib(d, t, madeNow())
  return a.id
}

/** What is being pointed at in 3D or in Walk: the floor, the wall or the ceiling there, the thing that is before it, and the place on that. */
export interface Pointed {
  on?: Hit3D | null
  hit?: string | null
  /** On the site, and how high over it. */
  site: Vec2
  high?: number
}
/** A tap in 3D or in Walk, as a place for what is in hand. */
export function spotIn3D({ on, hit, site, high }: Pointed): Spot | undefined {
  const { project: p, ui } = useStore.getState()
  const [t, id] = hit?.split(':') ?? []
  const a = t === 'asset' ? p?.assets.find((x) => x.id === id) : undefined
  // what hangs on a wall goes on the wall behind what was tapped, and the rest goes by the thing itself
  if (a && !(on && thingBy(ui.placeLib)?.spec.stands === 'wall')) {
    const b = p!.buildings.find((x) => x.id === a.buildingId)!
    const q = fromSite(b, site)
    return { buildingId: a.buildingId, levelId: a.levelId, x: q.x, y: q.y, on: a.id, up: high === undefined ? undefined : high - (b.levels.find((x) => x.id === a.levelId)?.elevation ?? 0) }
  }
  return on ? { buildingId: on.buildingId, levelId: on.levelId, x: on.x, y: on.y, up: on.up, surface: on.surface, out: on.out, ...(on.fixed && { fixed: on.fixed }) } : undefined
}

/** Put the thing in hand in where it was tapped in 3D. `goTo` has that storey as the one being worked on. */
export function putIn3D(at: Pointed, goTo: (buildingId: ID, levelId: ID) => void): ID | undefined {
  const st = useStore.getState()
  const key = oneGo()
  let to = spotIn3D(at)
  if (!to && !st.project?.buildings.some((b) => b.grounds) && (at.high ?? 1) < 0.3) {
    // out on the grass, where there has been nothing until now
    st.mutate((d) => void ensureGrounds(d), key)
    const g = useStore.getState().project?.buildings.find((b) => b.grounds)
    if (g) to = { buildingId: g.id, levelId: g.levels[0].id, ...fromSite(g, at.site), up: 0, surface: 'floor' }
  }
  if (!to) return void st.toast('Tap the floor where it goes, or a wall.')
  goTo(to.buildingId, to.levelId)
  return putThing(to, key)
}

// ───────────────────────── One that is there already ─────────────────────────

/** The job as it was before the change that is being made to it. */
const before = (d: Project): Project => (isDraft(d) ? original(d)! : d)
/** One that is there, with its front where it is drawn: on equipment that was put in long ago nobody has said which side that is. */
function thereIs(p: Project | null | undefined, id: ID): Asset | undefined {
  const a = p?.assets.find((x) => x.id === id)
  const l = a && findLevel(p!, a.buildingId, a.levelId)?.l
  return l ? asDrawn(l, a) : a
}

/** Where a thing and all that is stood on it go: worked out before, and only written down here. */
function settle(d: Project, was: Asset, to: { x: number; y: number; h: number; angle: number; fixed?: ID }, on: readonly Asset[]) {
  const put = (a: Asset, q: { x: number; y: number; h: number; angle: number; fixed?: ID }) => {
    const x = d.assets.find((o) => o.id === a.id)
    if (!x) return
    shiftItem(d, 'asset', x, q)
    x.h = q.h
    x.angle = q.angle
    if (q.fixed) x.fixed = q.fixed
    if (a.front && !a.lib) Object.assign(x, { w: a.w, d: a.d, front: true })
  }
  put(was, to)
  for (const a of on) put(a, { ...goesWith(was, to, a), h: mm(a.h + to.h - was.h) })
}

const stands = (p: Project, a: Asset) => bodyOf(p, a).stands
/** Which way it is turned from having its back to the wall, or from what it is stood on: that is kept while it is moved. */
function sideOf(p: Project, a: Asset): number {
  const under1 = holds(p, a)
  return under1 ? quarters(a.angle - under1.angle) : (wallSide(p, a)?.quarter ?? 0)
}
const quarters = (angle: number) => ((Math.round(angle / QUARTER) % 4) + 4) % 4
/** What a thing is stood on, or in. */
function holds(p: Project, a: Asset): Asset | undefined {
  const sort = stands(p, a)
  if (sort === 'floor') return p.assets.find((x) => x.id !== a.id && !!x.lib && x.levelId === a.levelId && under(x, a) && isIn(p, a, x))
  if (a.h < 0.05 || sort !== 'top') return undefined
  return p.assets.filter((x) => x.id !== a.id && x.levelId === a.levelId && x.h < a.h - 0.04 && a.h <= x.h + x.ht + 0.03 && under(x, a)).sort((x, y) => y.h + y.ht - (x.h + x.ht))[0]
}

/** One that is being dragged: as it was before that began, with what is on it. */
let drag: { key: string; was: Asset; on: Asset[]; body: Body; quarter: number; angle: number; up?: number } | undefined

/** Where a thing is being dragged to: `at` is where the finger is and `grab` how far that was from the middle of it. `on`: the wall that it is over, in 3D and square-on. */
export interface Dragged {
  at: Vec2
  grab?: Vec2
  on?: Hit3D | null
}
/**
 * Drag a thing, with the same drawing up to walls and to what is beside it as when it was put in. `key`: that of the drag, from its
 * beginning to its end, and `from` the job as it was then.
 */
export function dragThing(id: ID, key: string, { at, grab = { x: 0, y: 0 }, on }: Dragged, from?: Project): void {
  const st = useStore.getState()
  const p = st.project
  const first = drag?.key === key && drag.was.id === id ? drag.was : thereIs(from ?? p, id)
  if (!p || !first) return
  if (drag?.was !== first) drag = { key, was: first, on: stoodOn(from ?? p, id), body: bodyOf(p, first), quarter: sideOf(from ?? p, first), angle: first.angle }
  const { was, body, quarter } = drag
  const not = new Set([id, ...drag.on.map((x) => x.id)])
  // where on it the finger had it goes round with it, and is never the far side of a wall from the finger
  const by = drag.angle - was.angle
  const [c, s] = [Math.cos(by), Math.sin(by)]
  const mid = { x: at.x - (grab.x * c - grab.y * s), y: at.y - (grab.x * s + grab.y * c) }
  const spot: Spot = { buildingId: was.buildingId, levelId: was.levelId, ...onThisSide(p, was, at, mid) }
  let h = was.h
  if (body.stands === 'wall' && on && on.levelId === was.levelId) {
    const { out } = on
    if (on.surface === 'wall' && out) {
      // as far along the wall from the finger as it was when it was taken hold of
      const s0 = grab.x * Math.cos(was.angle) + grab.y * Math.sin(was.angle)
      Object.assign(spot, { x: on.x - out.y * s0, y: on.y + out.x * s0, surface: on.surface, out, ...(on.fixed && { fixed: on.fixed }) })
    }
    // up and down the wall as well, once it is clear that that is meant
    drag.up ??= on.up
    const rise = on.up - drag.up
    h = Math.max(0, Math.round((Math.abs(rise) < 0.12 ? was.h : was.h + rise - Math.sign(rise) * 0.12) * 20) / 20)
  }
  const to = landing(p, body, spot, { turn: was.angle, quarter: body.built ? 0 : quarter, not, held: true })
  if (!to) return
  drag.angle = to.angle
  const { on: load } = drag
  st.propose((d) => {
    settle(d, was, { ...to, h: body.stands === 'wall' ? h : to.h }, load)
    // a pillar that is taken to where the ground is lower goes up as high as it did
    const x = body.built?.built === 'pillar' && Math.abs(to.h - was.h) < was.ht - 0.3 ? d.assets.find((a) => a.id === id) : undefined
    if (x) x.ht = mm(was.ht + was.h - to.h)
  }, key, true)
}

/** Whether it can be turned: what hangs on a wall has its back to that, and no other way to be. */
export const turns = (p: Project, a: Asset): boolean => stands(p, a) !== 'wall' || !wallSide(p, a)

/** Turn a thing a quarter of the way round, clockwise as the plan has it, or `by` quarters. Against a wall it stays against it, and what is on it goes round with it. */
export function turnThing(id: ID, by = 1): void {
  const st = useStore.getState()
  const p = st.project
  const a = thereIs(p, id)
  if (!p || !a || !turns(p, a)) return
  const on = stoodOn(p, id)
  const not = new Set([id, ...on.map((x) => x.id)])
  const body = bodyOf(p, a)
  const wall = wallSide(p, a)
  const base = holds(p, a)
  const next = (sideOf(p, a) + by + 4) % 4
  let to: Landed | undefined
  const round = by && !base ? swung(p, body, a, by) : undefined
  if (base) {
    const there = landing(p, body, { buildingId: a.buildingId, levelId: a.levelId, x: a.x, y: a.y, on: base.id }, { quarter: next, not, held: true })
    // what fits in only the one way stays where it is, and is turned there
    if (there?.on === base.id) to = there
  } else if (round) to = round
  else if (wall && body.stands === 'floor') {
    // told which wall by the wall itself: in a corner there are two as near as each other
    const f = frame(wall.side)
    to = landing(p, body, { buildingId: a.buildingId, levelId: a.levelId, ...fromFace(f, wall.s), surface: 'wall', out: f.n }, { quarter: next, not, held: true })
  }
  // a beam that goes from wall to wall does so the other way as well
  const span = body.built?.built === 'beam' && body.built ? beamTurned(p, a, tidy(a.angle + by * QUARTER)) : undefined
  const go = to ?? { x: a.x, y: a.y, h: a.h, angle: tidy(a.angle + by * QUARTER) }
  // pressed again and again, it is one thing that is being done
  st.mutate((d) => {
    settle(d, a, { ...go, ...span?.at, h: base ? go.h : a.h }, on)
    const x = span && d.assets.find((o) => o.id === id)
    if (x) x.w = span.w
  }, spun(id))
  if (lastPut()?.id === id) {
    if ((wall && !round) || base) aside = next
    st.setUi({ placeTurn: go.angle })
  }
}
/** A beam turned to go the other way, where it goes from one side to the other of where it is. */
function beamTurned(p: Project, a: Asset, angle: number): { at: Vec2; w: number } | undefined {
  const loc = findLevel(p, a.buildingId, a.levelId)
  const now = loc && spanAt(loc.b, loc.l, a, a.angle)
  const to = now && Math.abs(now.hi - now.lo - a.w) < 0.03 ? spanAt(loc.b, loc.l, a, angle) : undefined
  const mid = to && (to.lo + to.hi) / 2
  return to && { at: { x: mm(a.x + Math.cos(angle) * mid!), y: mm(a.y + Math.sin(angle) * mid!) }, w: mm(to.hi - to.lo) }
}
/**
 * Turn whatever is meant by the key for it: what is picked; or with something in hand the last that was put in, until the mouse has gone on to
 * where the next is to be, and then that one before it goes in.
 */
export function turnHand(by = 1): void {
  const { ui, setUi } = useStore.getState()
  if (ui.tool !== 'asset') return ui.selection?.t === 'asset' ? turnThing(ui.selection.id, by) : undefined
  const was = lastPut()
  if (!ahead && was) return turnThing(was.id, by)
  aside = (aside + by + 4) % 4
  setUi({ placeTurn: tidy(ui.placeTurn + by * QUARTER) })
}
let spin = { id: '', at: 0, key: '' }
function spun(id: ID): string {
  const now = Date.now()
  spin = { id, at: now, key: spin.id === id && now - spin.at < 1500 ? spin.key : oneGo() }
  return spin.key
}

/** Turn it to so many degrees, for what stands at a slant. */
export function setTurn(id: ID, degrees: number): void {
  const st = useStore.getState()
  const p = st.project
  const a = thereIs(p, id)
  if (!p || !a) return
  st.mutate((d) => settle(d, a, { x: a.x, y: a.y, h: a.h, angle: tidy((degrees * Math.PI) / 180) }, stoodOn(p, id)), `turn:${id}`)
}

/** Put it right there, with what is on it: for the arrow keys and for a place that has been typed, which go where they are told. */
export function shiftThing(d: Project, id: ID, to: Vec2, h: number): void {
  const p = before(d)
  const a = p.assets.find((x) => x.id === id)
  if (a) settle(d, a, { x: to.x, y: to.y, h, angle: a.angle }, stoodOn(p, id))
}

/** What stood on a thing that is taken away comes down. To be done before it goes. */
export function letDown(d: Project, id: ID): void {
  const p = before(d)
  const a = p.assets.find((x) => x.id === id)
  if (!a) return
  const on = stoodOn(p, id).map((x) => ({ ...x }))
  comeDown(p, a, on)
  for (const x of on) {
    const q = d.assets.find((o) => o.id === x.id)
    if (q) q.h = x.h
  }
}

/** The next bay of what comes in bays: the first has posts at both ends, and those after it share the last one. */
const nextOf = (t: Model | undefined): Model | undefined => (t && /-first(?=-|$)/.test(t.id) ? thingBy(t.id.replace(/-first(?=-|$)/, '-next')) : undefined) ?? t

/**
 * Another the same beside it: the next in the row, going the way that the row is going already, or round the corner, or in the next place
 * at the table. Gives back the new one, which is then the one that is picked: pressed again, the row goes on.
 */
export function sameAgain(id: ID): ID | undefined {
  const st = useStore.getState()
  const p = st.project
  const a = thereIs(p, id)
  if (!p || !a) return undefined
  const was = thingBy(a.lib)
  const t = nextOf(was)
  const body = t && t !== was ? bodyFrom(t) : bodyOf(p, a)
  const wall = wallSide(p, a)
  const base = holds(p, a)
  const quarter = sideOf(p, a)
  const place = { buildingId: a.buildingId, levelId: a.levelId }
  const how: How = { turn: a.angle, quarter, row: true }
  /** Along the wall it is the side of it that is along the wall that counts. */
  const [long, deep] = [(a.w + body.w) / 2, (a.d + body.d) / 2]
  const hung = body.stands === 'wall'
  // the way that the row is going: on from the one that it is up against already
  const beside = p.assets.filter((x) => x.id !== a.id && x.lib && x.levelId === a.levelId && Math.abs(x.h - a.h) < 0.05 && Math.abs(askew(x.angle, a.angle)) < 0.02 && (x.lib === a.lib || bodyOf(p, x).code === body.code))
  const touching = (dir: Vec2) => beside.some((x) => ((q) => Math.abs(q.x - dir.x * long) < 0.12 && Math.abs(q.y - dir.y * deep) < 0.12)(onThing(a, x)))
  const ways: Vec2[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]
  const order = [...ways.filter((w) => touching({ x: -w.x, y: -w.y }) && !touching(w)), ...ways.filter((w) => !touching({ x: -w.x, y: -w.y }) && !touching(w))]
  let to: Landed | undefined
  // pillars are some way apart, and not side by side
  const apart = body.built?.built === 'pillar' ? Math.max(1, 2 / Math.max(long, deep)) : 1
  for (const near of apart > 1 ? [apart, apart / 2, apart * 1.5] : [1, 1.6, 2.4])
    for (const w of order) {
      if (to) break
      const q = alongIt(a, w.x * long * near, w.y * deep * near)
      const spot: Spot = { ...place, x: q.x, y: q.y }
      if (hung) {
        if (w.y) continue
        const f = { x: -Math.sin(a.angle), y: Math.cos(a.angle) }
        if (wall) Object.assign(spot, { x: q.x - (f.x * a.d) / 2, y: q.y - (f.y * a.d) / 2, surface: 'wall', out: f })
      }
      // what is on a worktop has the next one on that too, or on the one beside it that is as high; and what is in something the next one in that, as high as it is or wherever else there is room
      for (const on of base ? [base.id, undefined] : [undefined]) {
        const got: Landed | undefined = to ? undefined : landing(p, body, { ...spot, on, ...(on && a.h < base!.h + base!.ht - 0.03 && { up: a.h + 0.02 }) }, how)
        if (!got || (base && (!got.on || (got.on !== base.id && Math.abs(got.h - a.h) > 0.05)))) continue
        const at: Landed = hung ? { ...got, h: a.h } : got
        if (Math.hypot(at.x - a.x, at.y - a.y, at.h - a.h) < 0.05 || Math.hypot(at.x - q.x, at.y - q.y) > Math.max(long, deep) * 1.6 + 0.3) continue
        // it is where it was asked for, and nothing is there: or else another way is tried. What it is stood on is not in its way, though the back of that may be higher than its top
        if (isClear(p, body, { ...place, ...at }, new Set(at.on ? [at.on] : []))) to = at
      }
    }
  if (!to) return void st.toast('There is no room beside it. Tap where the next one goes.')
  let nid = ''
  const at = to
  const along = t && alongWith(p, t)
  st.mutate((d) => {
    const looks = { w: body.w, d: body.d, ht: to!.size?.ht ?? body.ht, ...(a.elec && { elec: unread(a.elec) }), ...wearing(a) }
    if (t) return void (nid = add(d, t, { ...place, ...at }, a.tints, t === was ? { ...looks, ...(a.plain ? { plain: true } : { plain: undefined }) } : {}))
    // one that is not in the library is copied as it is, with nothing that is its own alone
    const { lib, plain, tints, kind, category, name } = a
    const n = addAsset(d, { ...place, x: at.x, y: at.y, h: at.h, angle: at.angle }, name, category, { kind, ...(lib ? { lib } : { front: true }), ...(plain && { plain }), ...(tints && { tints: [...tints] }), ...looks })
    n.tag = nextAssetCode(d, a.buildingId, typeCode(a, d), n.id)
    nid = n.id
  }, oneGo())
  if (along) st.toastUndo(along)
  if (!fabricOf(a)) inSight(withFurniture(a) ? 'furniture' : 'assets')
  if (useStore.getState().ui.tool === 'asset') wasPut(nid)
  else st.select({ t: 'asset', id: nid })
  return nid
}

// ───────────────────────── What it looks like ─────────────────────────

/** The colours that it has, one for each that can be chosen: what was chosen, or what it came with. */
export const coloursOf = (t: Model | undefined, tints: readonly string[] | undefined): string[] => (t?.spec.tints ?? []).map((x, i) => colour(tints?.[i]) ?? x.tone)

/** The same with one of them changed: nothing, where they are all as it came. */
export function recoloured(t: Model, tints: readonly string[] | undefined, i: number, tone: string): string[] | undefined {
  const all = coloursOf(t, tints)
  all[i] = tone.toLowerCase()
  return all.every((x, k) => x.toLowerCase() === t.spec.tints![k].tone.toLowerCase()) ? undefined : all
}

/** Give a thing a colour. `all`: every other one of the same that is in the job looks the same as well. */
export function paint(id: ID, tints: string[] | undefined, all = false, key = `tint:${id}`): void {
  const st = useStore.getState()
  const lib = st.project?.assets.find((x) => x.id === id)?.lib
  st.mutate((d) => {
    for (const x of d.assets) {
      if (x.id !== id && !(all && lib && x.lib === lib)) continue
      if (tints) x.tints = [...tints]
      else delete x.tints
    }
  }, key)
}

/** What can be had in any size, and which way. A chair, a WC or a kettle is the size that it is. A plant or a tree is taller and broader all at once. */
export function stretches(t: Model | undefined): { dims: Dim[]; whole?: true } {
  if (!t) return { dims: ['w', 'd', 'ht'] }
  const { code, elec, w, d } = t.spec
  const is = (words: RegExp) => words.test(t.name)
  const built = fabricOf({ lib: t.id })
  if (built) return { dims: built.form === 'round' ? ['w', 'ht'] : built.built === 'open' ? ['w', 'd'] : ['w', 'd', 'ht'] }
  if (elec) return { dims: [] }
  if (code === 'PLT' || code === 'TRE') return { dims: ['ht'], whole: true }
  if (code === 'RUG') return { dims: ['w', 'd'] }
  if (code === 'KUN') return { dims: is(/worktop|island/i) ? ['w', 'd'] : is(/corner/i) ? [] : ['w'] }
  if (['CUR', 'PIC', 'MIR', 'WHB', 'RAD'].includes(code)) return { dims: ['w', 'ht'] }
  if (code === 'SCN' || code === 'BEN') return { dims: code === 'BEN' ? ['w'] : ['w', 'ht'] }
  // with chairs drawn round it, it is not only the table that would be stretched
  if (is(/chairs|stools|seats|set\b/i)) return { dims: [] }
  if (['TBL', 'DSK', 'WKB', 'CTR', 'BAR', 'SST', 'SHF', 'CBD', 'CHD', 'WRD', 'STG'].includes(code)) return { dims: ['w', 'd', 'ht'] }
  if (is(/shelv|racking|counter|platform|pallet|container|raised bed|trellis|shed|fence|gate|pergola|gazebo|pond|sand pit|deck|plinth|mat\b|stage|partition|ramp/i) && w > 0.3 && d > 0.02) return { dims: ['w', 'd', 'ht'] }
  return { dims: [] }
}
/** The least and the most that one may be: a quarter of what it came as, and four times that. */
export const sizeSpan = (t: Model | undefined, k: Dim): [number, number] => (t && !fabricOf({ lib: t.id }) ? [Math.max(0.01, t.spec[k] / 4), Math.min(30, t.spec[k] * 4)] : [0.02, 30])

/** Make it another size: it stays against the wall that it is against, and on the floor. Nothing given: as it came. */
export function resize(id: ID, size: Partial<Record<Dim, number>> | undefined): void {
  const st = useStore.getState()
  const p = st.project
  const a = p?.assets.find((x) => x.id === id)
  if (!p || !a) return
  const t = thingBy(a.lib)
  const own = t && { w: t.spec.w, d: t.spec.d, ht: t.spec.ht }
  let to = { w: a.w, d: a.d, ht: a.ht, ...(size ?? own) }
  if (size && t && stretches(t).whole) {
    const k = to.ht / t.spec.ht
    to = { w: t.spec.w * k, d: t.spec.d * k, ht: to.ht }
  }
  const built = fabricOf(a)
  if (built?.form === 'round') to.d = to.w
  // as it came is as tall as there is room for, where it is
  if (built && !size) to.ht = (built.built === 'pillar' && fitsUnder(p, a)) || to.ht
  for (const k of ['w', 'd', 'ht'] as const) to[k] = Math.round(Math.max(sizeSpan(t, k)[0], Math.min(sizeSpan(t, k)[1], to[k])) * 1000) / 1000
  const on = stoodOn(p, id)
  const wall = wallSide(p, a)
  // its back stays where it is: it is its front that comes further out
  const out = wall ? (wall.quarter % 2 ? to.w - a.w : to.d - a.d) / 2 : 0
  const way = wall && frame(wall.side).n
  // one that is where it would be put, in under a corner or flush with a wall, is still that when it is broader
  const held: How = { turn: a.angle, not: new Set([id, ...on.map((x) => x.id)]), held: true }
  const sat = built?.built === 'pillar' && size?.ht === undefined ? landing(p, bodyOf(p, a), a, held) : undefined
  const next = sat && Math.hypot(sat.x - a.x, sat.y - a.y) < 0.004 ? landing(p, { ...bodyOf(p, a), ...to }, a, held) : undefined
  st.mutate((d) => {
    const x = d.assets.find((o) => o.id === id)
    if (!x) return
    Object.assign(x, to)
    // a beam goes on being up against the ceiling, and comes down lower
    if (built?.built === 'beam') x.h = mm(a.h + a.ht - to.ht)
    if (next) shiftItem(d, 'asset', x, { x: next.x, y: next.y })
    else if (way && out) shiftItem(d, 'asset', x, { x: mm(a.x + way.x * out), y: mm(a.y + way.y * out) })
    // what is on it is as high as the top of it is now, or as the shelf that it is on
    for (const o of on) {
      const q = d.assets.find((k) => k.id === o.id)
      if (q) q.h = mm(a.h + ((o.h - a.h) * to.ht) / a.ht)
    }
  }, `size:${id}`)
}

/** Make a pillar, a beam or a section fit where it is. */
export function makeFit(id: ID, how: Fit): void {
  const st = useStore.getState()
  const p = st.project
  const a = p?.assets.find((x) => x.id === id)
  if (!p || !a) return
  const to = fitted(p, a, how)
  if (!to) return void st.toast(how === 'up' ? 'There is nothing over it. Give it a height instead.' : how === 'room' ? 'It is not in a room with a ceiling.' : 'There is no wall there for it to go by.')
  st.mutate((d) => {
    const x = d.assets.find((o) => o.id === id)
    if (!x) return
    shiftItem(d, 'asset', x, { x: to.x, y: to.y })
    Object.assign(x, { h: to.h, w: to.w, d: to.d, ht: to.ht })
  }, oneGo())
}

// ───────────────────────── Plugged in, or wired in ─────────────────────────

/** Whether it can be either: an oven can have a plug on it, or a cable of its own. */
export const canBeWired = (t: Model | undefined): boolean => !!t?.spec.like && !!t.spec.elec

/** It is wired in: an item from now on, which wants a circuit, with the looks of the thing and with what was kept of that as its record. Gives back the item. */
export function wireIn(id: ID): ID | undefined {
  const st = useStore.getState()
  const p = st.project
  const a = thereIs(p, id)
  const t = thingBy(a?.lib)
  if (!p || !a || !t || !canBeWired(t)) return undefined
  const k = pointKind(t.spec.like!)
  const wall = k.mount === 'wall' ? wallSide(p, a) : undefined
  const f = wall && frame(wall.side)
  const at = f ? { ...fromFace(f, wall!.s), angle: Math.atan2(f.n.y, f.n.x) } : { x: a.x, y: a.y, angle: a.angle }
  // an item on a wall or a ceiling is as high as its middle is, or as where it is fixed
  const h = t.spec.stands === 'wall' ? a.h + a.ht / 2 : t.spec.stands === 'ceiling' ? a.h + a.ht : k.h
  const kw = t.spec.kw ?? (a.elec?.watts ? a.elec.watts / 1000 : undefined)
  let pt = ''
  st.mutate((d) => {
    const x = d.assets.find((o) => o.id === id)
    if (!x) return
    pt = addPoint(d, t.spec.like!, { buildingId: a.buildingId, levelId: a.levelId, x: mm(at.x), y: mm(at.y), h: mm(h), angle: at.angle }, undefined, undefined, { lib: t.id, ...(kw && { kw }) }).id
    x.pointId = pt
  }, oneGo())
  inSight('points')
  st.select({ t: 'point', id: pt })
  return pt
}

/** And it has a plug on it after all: the item goes, with its cables, and the thing is there by itself again. */
export function plugIn(pointId: ID): ID | undefined {
  const st = useStore.getState()
  const p = st.project
  const pt = p?.points.find((x) => x.id === pointId)
  const a = p?.assets.find((x) => x.pointId === pointId)
  if (!p || !pt || !a?.lib) return undefined
  const to = landing(p, bodyOf(p, a), { buildingId: pt.buildingId, levelId: pt.levelId, x: pt.x, y: pt.y }, { turn: a.angle, not: new Set([a.id]) })
  st.mutate((d) => {
    removePoint(d, pointId)
    const x = d.assets.find((o) => o.id === a.id)
    if (!x) return
    delete x.pointId
    if (to) Object.assign(x, { x: to.x, y: to.y, h: to.h, angle: to.angle })
  }, oneGo())
  inSight('furniture')
  st.select({ t: 'asset', id: a.id })
  return a.id
}
