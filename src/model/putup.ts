// What goes up with one tap on a building: a conservatory, a porch, a bay, a garage. And what is in hand off the shelf of such things, with
// the doors and the windows there. The same on the plan, in 3D and on foot: each says where on the site was tapped, and what was there.

import { closestOnSeg, fromSite, levelWalls } from '../geom/geom'
import { addConservatory, footOf, groundOf, isBare, USUAL, type Conservatory } from './conservatory'
import { addLib, libOf, LIMITS, shelfNow, thingsIn, type LibThing, type PartSpec } from './library'
import { madeBy, madeNow } from './made'
import { fitOpening } from './openings'
import { isGarageDoor } from './openstyles'
import { addPiece, type Up } from './pieces'
import type { Hit3D } from './place'
import { restyle, retype } from './setin'
import { useStore, type Tool } from './store'
import type { Building, ID, Level, Opening, OpeningStyle, Project, Vec2 } from './types'

const TAP = 'Tap the outside wall that it goes against'

/** What is chosen for the next conservatory: the usual one, but for what somebody has said about it since. */
export const wanted = (): Conservatory => ({ ...USUAL, ...useStore.getState().ui.conservatory })

// ───────────────────────── The shelf ─────────────────────────

/** A piece of a building off the shelf: a door, a window, a conservatory, or a room or more with a roof. */
export type Part = LibThing & { spec: PartSpec }
const isPart = (t: LibThing | undefined): t is Part => t?.spec.t === 'part'

/** All there are to choose from: the app's own, then what somebody has made, and what the job has come with. */
export function partsFor(p: Pick<Project, 'lib'> | undefined, mine: unknown, shelf: ReadonlyMap<ID, LibThing> = shelfNow()): Part[] {
  const all = new Map<ID, Part>()
  for (const t of [...shelf.values(), ...thingsIn(mine), ...thingsIn(p?.lib)]) if (isPart(t) && !all.has(t.id)) all.set(t.id, t)
  return [...all.values()]
}
const partOf = ({ project: p }: ReturnType<typeof useStore.getState>, id: ID | undefined): Part | undefined => {
  const t = id ? (libOf(p ?? undefined, id) ?? madeBy(id)) : undefined
  return isPart(t) ? t : undefined
}

/** Which tool one goes in with. */
const toolFor = ({ spec }: Part): Tool => (spec.of === 'window' || spec.of === 'wall' ? spec.of : spec.of === 'door' ? (isGarageDoor({ kind: 'door', style: spec.style }) ? 'garage' : 'door') : 'part')

/** Take one of them up, to be put in with the next tap on the plan or in 3D. With none said, there is the shelf to choose from. */
export function takePart(id?: ID): boolean {
  const st = useStore.getState()
  const t = partOf(st, id)
  const more = { ...(t && { partGroup: t.group }), selection: null, chainFrom: undefined, placeH: undefined }
  if (t?.spec.of === 'wall') {
    // a wall is drawn from corner to corner, and it is only what the next one is made of that is chosen
    const { t: _t, of: _of, ...wallMake } = t.spec
    st.setUi({ tool: 'wall', wallMake, ...more })
  } else st.setUi({ tool: t ? toolFor(t) : 'part', placePart: t?.id, ...more })
  return !!t
}

/** What is in hand of those. */
export const partInHand = (): Part | undefined => {
  const st = useStore.getState()
  return partOf(st, st.ui.placePart)
}

/** What to do with it, for the line at the top. */
export function partHint(): string | undefined {
  const { project: p, ui } = useStore.getState()
  const spec = partInHand()?.spec
  const level = p?.buildings.find((b) => b.id === ui.buildingId && !b.grounds)?.levels.find((l) => l.id === ui.levelId)
  if (level && isBare(level) && (spec ? spec.of === 'conservatory' : ui.tool === 'conservatory')) return 'Tap where it goes'
  if (!spec) return undefined
  if (spec.of === 'door' || spec.of === 'window') return `Tap the wall that it goes in, or a ${spec.of} that is there already for it to take the place of`
  return spec.of === 'piece' && spec.against === 'open' ? 'Tap the ground where it is to stand' : TAP
}

type Leaf = { kind: 'door' | 'window'; style: OpeningStyle; made: Partial<Omit<Opening, 'id' | 'kind' | 'style' | 'x' | 'y' | 'angle'>> & { lib: ID }; alone: true }
/** A door or a window among them, as it is written on a job. */
export function leafOf(t: Part | undefined): Leaf | undefined {
  if (!t || (t.spec.of !== 'door' && t.spec.of !== 'window')) return undefined
  const { t: _t, of, style, ...made } = t.spec
  return { kind: of, style, made: { ...made, lib: t.id }, alone: true }
}

/** Give the job its copy of one that is not the app's own, in the same change as it is put to use. */
export function bring(d: Project, t: Part) {
  addLib(d, t, madeNow().slice(0, LIMITS.lib))
}

/** Make a door or a window that is there already into one of those, where it is. */
export function refit(l: Level, o: Opening, { kind, style, made }: Leaf) {
  retype(l, o, kind)
  restyle(l, o, style)
  for (const k of ['panels', 'bars', 'frosted', 'colour', 'out', 'open'] as const) delete o[k]
  const height = Math.min(made.height ?? o.height, l.height - 0.05)
  Object.assign(o, made, { height, sill: Math.max(0, Math.min(made.sill ?? o.sill, l.height - 0.05 - height)) })
  Object.assign(o, fitOpening(l, o))
}

// ───────────────────────── Up it goes ─────────────────────────

/**
 * The storey that something against a wall is meant for: the one that is being drawn on, or in 3D the one whose wall was tapped, down to
 * where that wall stands on the ground. Beside a building counts as well, on the grass where the thing is to stand.
 */
function meantFor(p: Project, site: Vec2, on: Hit3D | null | undefined, here?: { buildingId: ID; levelId: ID }): { b: Building; l: Level; at: Vec2 } | undefined {
  const known = here ?? (on && !p.buildings.find((b) => b.id === on.buildingId)?.grounds ? on : undefined)
  const b = known && p.buildings.find((x) => x.id === known.buildingId)
  const l = b?.levels.find((x) => x.id === known!.levelId)
  if (b && l && !b.grounds && !l.attic) {
    const at = fromSite(b, site)
    return { b, l: here ? l : footOf(b, l, at), at }
  }
  let best: { b: Building; l: Level; at: Vec2; d: number } | undefined
  for (const x of p.buildings) {
    if (x.grounds) continue
    const at = fromSite(x, site)
    const lv = [...x.levels].filter((q) => !q.attic && q.elevation > -0.6).sort((q, r) => q.elevation - r.elevation)[0]
    const d = lv ? Math.min(Infinity, ...levelWalls(lv).flatMap((w) => (w.out && !w.make ? [closestOnSeg(at, w.a, w.b).d] : []))) : Infinity
    if (lv && d < 3 && (!best || d < best.d)) best = { b: x, l: lv, at, d }
  }
  // with nothing drawn anywhere there is the building that is waiting to be
  const [only, more] = p.buildings.filter((x) => !x.grounds)
  const l0 = only && !more ? groundOf(only) : undefined
  return best ?? (l0 && isBare(l0) ? { b: only, l: l0, at: fromSite(only, site) } : undefined)
}

/** Put up what is in hand where somebody has tapped, all in one step to undo: gives back what it is, if it could be done. Whatever stops it is said. */
export function putUp(site: Vec2, on?: Hit3D | null, here?: { buildingId: ID; levelId: ID }): Up | undefined {
  const st = useStore.getState()
  const p = st.project
  if (!p) return undefined
  const part = partInHand()
  if (st.ui.tool === 'part' && !part) return void st.toast('Choose one below first')
  const spec = part?.spec
  const alone = spec?.of === 'piece' && spec.against === 'open'
  const to = alone ? undefined : meantFor(p, site, on, here)
  if (!alone && !to) return void st.toast(TAP)
  let made: Up | undefined
  let no = TAP
  st.mutate((d) => {
    const where = { buildingId: to?.b.id ?? '', levelId: to?.l.id ?? '', at: to?.at ?? site, site }
    let r: Up | string
    if (spec?.of === 'piece') r = addPiece(d, where, spec, part!.name, part!.id)
    else {
      const room = addConservatory(d, where, spec?.of === 'conservatory' ? spec : wanted(), part?.id)
      r = typeof room === 'string' ? room : { t: 'room', id: room.id, name: room.name }
    }
    if (typeof r === 'string') no = r
    else {
      made = r
      if (part) bring(d, part)
    }
  })
  if (!made) return void st.toast(no)
  const up: Up = made
  // one is enough for most houses: what is tapped next is meant to be looked at, and not to have another put on it
  st.setUi({ tool: 'select', selection: null, ...(to && { buildingId: to.b.id, levelId: to.l.id }) })
  st.toastWith(`${up.name} added`, { label: 'Change it', run: () => show(up) })
  return up
}

/** Go to what has been put up, with everything that there is to say about it. */
function show(up: Up) {
  const st = useStore.getState()
  if (up.t === 'room') return st.select({ t: 'room', id: up.id })
  const b = st.project?.buildings.find((x) => x.id === up.id)
  if (b) st.setUi({ buildingId: b.id, levelId: b.levels[0].id, selection: { t: 'building', id: b.id } })
}
