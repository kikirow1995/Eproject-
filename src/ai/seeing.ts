// What the AI sees of a job: the plan, the building in 3D, or a room as somebody stood in it would see it. It is the app's own
// view that is pointed there and photographed, so whoever is watching sees it too.

import { bbox, toSite, v } from '../geom/geom'
import { pictureOf } from '../features/camera'
import { closeJob, legFor, litFrom, lookFrom, nodeOf, openJob, showOnly } from '../features/explaining'
import { groundLevel } from '../three/walk'
import { paperId, papersOf } from '../model/papers'
import { litCalled, planOf } from '../model/scenes'
import { useStore, type Target, type UI } from '../model/store'
import type { Building, Level, Lit, Project, Room } from '../model/types'
import type { Picture } from '../platform/pictures'
import { useTry } from '../try/state'
import { buildingNamed, floorNamed } from './build'
import { sideOf, text } from './plan'
import { onOf, refTo, TARGET, type Ref, type RefKind } from './refs'
import { roomNamed, wallsOf, sideOfRoom } from './where'

type Bag = Record<string, unknown>
const st = () => useStore.getState()

/** The building and floor that were asked for, or the ones on the screen. */
export function floorOf(p: Project, x: Bag): { b: Building; l: Level } | string {
  const [building, floor] = [text(x.building), text(x.floor)]
  const at = refTo(p, floor, ['floor'])
  if (at) for (const b of p.buildings) for (const l of b.levels) if (l.id === at.id) return { b, l }
  const { ui } = st()
  const b = building ? (p.buildings.find((q) => q.id === refTo(p, building, ['building'])?.id) ?? buildingNamed(p, building)) : (p.buildings.find((q) => q.id === ui.buildingId && !(q.grounds && floor)) ?? p.buildings.find((q) => !q.grounds) ?? p.buildings[0])
  if (!b) return `There is no building called "${building}". There are: ${p.buildings.map((q) => q.name).join(', ')}.`
  const l = floor ? floorNamed(b, floor) : (b.levels.find((q) => q.id === ui.levelId) ?? groundLevel(b))
  return l ? { b, l } : `There is no floor called "${floor}" in ${b.name}. There are: ${b.levels.map((q) => q.name).join(', ')}.`
}

/** The room that is meant, by its reference or its name: on that floor, unless it is its reference that was said. */
export function roomOf(p: Project, l: Level, said: string): { l: Level; r: Room } | undefined {
  const id = refTo(p, said, ['room'])?.id
  if (id) for (const b of p.buildings) for (const q of b.levels) for (const r of q.rooms) if (r.id === id) return { l: q, r }
  const r = roomNamed(l, said)
  return r && { l, r }
}

const plain = { selection: null, operate: false, panel: 'none', diagram: false, explorer: false, pickWall: false, solo: undefined, tool: 'select', round: false, through: undefined, only: undefined, legFrom: undefined, lighting: undefined } satisfies Partial<UI>

export async function look(p: Project, x: Bag): Promise<{ text: string; pic?: Picture }> {
  // what there is to try is being gone through by itself, with the page put away: no drawing is going to come up
  if (useTry.getState().busy) return late
  const { jump } = st()
  if (text(x.id)) {
    const ref = refTo(p, x.id)
    const t = ref && TARGET[ref.t]
    if (!ref) return { text: `There is nothing on the build with the reference ${text(x.id)}.` }
    if (!t || !STANDS.has(ref.t)) return { text: 'That is not one thing that can be stood in front of. Look at its room or its floor instead.' }
    st().goTo({ t, id: ref.id } as Target, true)
    const pic = await pictureOf('walk')
    // it was lit up for the picture, and is not what they had chosen themselves
    st().setUi({ selection: null })
    return pic ? { text: 'Stood in front of it. It is the one that is lit up.', pic } : late
  }
  const at = floorOf(p, x)
  if (typeof at === 'string') return { text: at }
  const { b } = at
  let { l } = at
  const view = text(x.view) ?? 'plan'
  const said = text(x.room)
  const found = said ? roomOf(p, l, said) : undefined
  if (said && !found) return { text: `There is no room called "${said}" on the ${l.name}. There are: ${l.rooms.map((r) => r.name).join(', ')}.` }
  if (found) l = found.l
  const nonce = Date.now()
  const go = (ui: Partial<UI>) => jump({ screen: 'project', tab: 'model', ...plain, buildingId: b.id, levelId: l.id, ...ui })
  if (view === '3d') {
    const whole = x.whole === true
    st().setLayers({ allLevels: whole, roof: whole })
    const pts = (whole ? b.levels : [l]).flatMap((q) => q.rooms.flatMap((r) => r.poly))
    if (!pts.length) return { text: 'There is nothing built to look at yet.' }
    const bb = bbox(pts)
    const mid = toSite(b, v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2))
    const size = Math.max(6, Math.hypot(bb.maxX - bb.minX, bb.maxY - bb.minY))
    const from = sideOf(x.from) ?? 'bottom'
    const turn = { bottom: Math.PI / 2, top: -Math.PI / 2, left: Math.PI, right: 0 }[from] + (b.rotation * Math.PI) / 180 + 0.45
    const [out, up] = whole ? [1.25, 0.75] : [0.8, 1.15]
    const y = whole ? 2 : l.elevation
    go({ mode: '3d', shot: { from: [mid.x + Math.cos(turn) * size * out, y + size * up, mid.y + Math.sin(turn) * size * out], to: [mid.x, y, mid.y], nonce } })
    const pic = await pictureOf('3d')
    return pic ? { text: `${whole ? b.name : `The ${l.name} of ${b.name}`} in 3D, from the ${from} of the plan.`, pic } : late
  }
  if (view === 'room') {
    if (!found) return { text: 'Say which room to stand in.' }
    const { r } = found
    const bb = bbox(r.poly)
    const c = v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2)
    const way = sideOf(x.towards) ?? 'top'
    const wall = wallsOf(r).filter((f) => sideOfRoom(f) === way).sort((q, w) => w.L - q.L)[0]
    const d = { top: v(0, -1), bottom: v(0, 1), left: v(-1, 0), right: v(1, 0) }[way]
    // stood with the back against the wall across from it
    const deep = Math.abs(d.x) > 0.5 ? bb.maxX - bb.minX : bb.maxY - bb.minY
    const stand = toSite(b, v(c.x - d.x * Math.max(0, deep / 2 - 0.35), c.y - d.y * Math.max(0, deep / 2 - 0.35)))
    const to = wall ? toSite(b, v((wall.a.x + wall.b.x) / 2, (wall.a.y + wall.b.y) / 2)) : toSite(b, v(c.x + d.x, c.y + d.y))
    go({ mode: 'walk', shot: { from: [stand.x, l.elevation, stand.y], to: [to.x, l.elevation + 1.15, to.y], nonce } })
    const pic = await pictureOf('walk')
    return pic ? { text: `Stood in ${r.name}, looking at the ${way} wall.`, pic } : late
  }
  const bb = found && bbox(found.r.poly)
  go({
    mode: '2d',
    face: x.ceiling === true ? 'ceiling' : 'plan',
    ...(bb ? { focus: { p: v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2), w: Math.max(bb.maxX - bb.minX, (bb.maxY - bb.minY) * 1.3) + 1.6, nonce } } : { fitNonce: (st().ui.fitNonce ?? 0) + 1 }),
  })
  const pic = await pictureOf('plan', 1500)
  return pic ? { text: `The plan of ${found ? `${found.r.name}, ` : ''}${l.name}, ${b.name}${x.ceiling === true ? ', looking up at the ceiling' : ''}.`, pic } : late
}
const late = { text: 'The view did not come up in time, so there is no picture. Go by the words instead (read_build), or try once more.' }

/** What somebody can be stood in front of. */
const STANDS = new Set<RefKind>(['room', 'opening', 'stairs', 'wall', 'item', 'board', 'asset', 'ground', 'road'])

/** One thing by itself, or the one cable that goes between two of them: all else that is fitted and wired is out of sight. In place of it, why it cannot be. */
function byItself(p: Project, x: Bag, ref: Ref): Lit | string {
  const to = text(x.to)
  if (!to) return litFrom(p, onOf(ref)) ?? `${text(x.id)} is a ${ref.t}, which cannot be shown by itself.`
  // the ends of cables are the trade's own business
  if (p.shared) return 'Where each cable goes is for the trade, and is not on a copy that a customer was sent. The thing itself can be shown.'
  const end = refTo(p, to)
  if (!end) return `There is nothing on the build with the reference ${to}, so nothing was shown.`
  const [a, b] = [nodeOf(p, onOf(ref)), nodeOf(p, onOf(end))]
  if (!a || !b) return `A cable goes between accessories and boards, and ${a ? to : text(x.id)} is neither.`
  return legFor(p, a, b) ?? `No cable goes between ${text(x.id)} and ${to}.`
}

/** Take whoever is asking to something: on the plan, in 3D, or stood in front of it. `there`: they are. */
export function show(p: Project, x: Bag): { text: string; there?: boolean } {
  const ref = refTo(p, x.id)
  const view = text(x.view)
  const walk = view === 'walk'
  // whatever floor they are on is no answer to being asked for a thing that is not there
  if (text(x.id) && !ref) return { text: `There is nothing on the build with the reference ${text(x.id)}, so nothing was shown.` }
  const only = ref && (text(x.to) || x.only === true) ? byItself(p, x, ref) : undefined
  if (typeof only === 'string') return { text: only }
  const at = ref ? undefined : floorOf(p, x)
  if (typeof at === 'string') return { text: at }
  if (ref && !TARGET[ref.t] && !['job', 'certificate', 'quote'].includes(ref.t)) return { text: 'That has no place on the drawing.' }
  // nothing is shown with the scene of a job still over it, nor with only one thing to be seen
  closeJob()
  st().setUi({ explainId: undefined, only: undefined })
  if (ref?.t === 'job') {
    const i = openJob(ref.id)
    return { text: `They are at scene ${i + 1} of it on their screen now, and go through it with Next and Back.`, there: true }
  }
  if (only) {
    // a cable is gone to by the first length of it
    const on = only.t === 'leg' ? ({ t: 'cable', id: only.cables[0] } as const) : onOf(ref)!
    if (walk || view === '3d' || !lookFrom(p, planOf(p, [only]))) st().goTo(on as Target, walk)
    if (view === '3d') st().setUi({ mode: '3d' })
    st().jump({ screen: 'project', tab: 'model' })
    showOnly(only)
    return { text: `Only this is showing on their screen now: ${litCalled(p, only)}. “Show all”, over the drawing, brings the rest back.`, there: true }
  }
  if (ref) {
    const t = TARGET[ref.t]
    if (ref.t === 'certificate') {
      st().jump({ screen: 'project', tab: 'certs', certId: ref.id, certQuick: false })
      return { text: 'The certificate is open.', there: true }
    }
    if (ref.t === 'quote' && !p.shared) {
      const bill = !!papersOf(p).find((q) => paperId(q) === ref.id)?.direct
      st().jump({ screen: 'project', tab: 'more', moreView: 'prices', pricePage: bill ? 'invoice' : 'quote', paperId: ref.id })
      return { text: `The ${bill ? 'invoice' : 'quote'} is open.`, there: true }
    }
    if (!t) return { text: 'That has no place on the drawing.' }
    st().goTo({ t, id: ref.id } as Target, walk)
    if (view === '3d') st().setUi({ mode: '3d' })
    if (view === 'plan') st().setUi({ mode: '2d' })
    return { text: 'It is on their screen now.', there: true }
  }
  if (!at) return { text: 'Say what is to be shown.' }
  st().goTo({ t: 'level', id: at.l.id } as Target, walk)
  st().setUi({ mode: walk ? 'walk' : view === '3d' ? '3d' : '2d', selection: null })
  return { text: `The ${at.l.name} of ${at.b.name} is on their screen now.`, there: true }
}
