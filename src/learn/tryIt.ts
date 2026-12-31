// "Try it on this build": the example itself, opened at the place that a slide is about, with a way back to that slide. One that is only being
// looked at can be gone round and not changed, so what is learned of the app itself is tried on a copy, which is kept among the person's own jobs
// and is the same one each time.

import { wallsOf, sideOfRoom } from '../ai/where'
import { freshExample, openExample } from '../model/examples/open'
import { circuitOf, findOn, floorsOf, type Lesson, type Slide } from '../model/lessons'
import { type Target, type UI, useStore, wayBack } from '../model/store'
import type { ID, Project } from '../model/types'
import { storage } from '../platform/storage'

/** The room, the item or the floor that a slide is about. */
function placeOf(p: Project, s: Slide): Target | undefined {
  const first = s.on?.map((w) => findOn(p, w)).find((x): x is Target => typeof x !== 'string')
  if (first) return first
  const k = s.look
  if (k && 'room' in k && k.room) {
    const r = findOn(p, { t: 'room', name: k.room, floor: k.floor, building: k.building })
    if (typeof r !== 'string') return r
  }
  if (k?.view === 'plan' || k?.view === '3d') {
    const at = floorsOf(p, k)
    if (typeof at !== 'string') return { t: 'level', id: at[0].l.id }
  }
  if (k?.view === 'board') {
    const b = p.boards.find((x) => x.name === k.board) ?? p.boards[0]
    if (b) return { t: 'board', id: b.id }
  }
  const name = s.show && 'circuit' in s.show ? s.show.circuit : undefined
  const c = name ? circuitOf(p, name) : undefined
  return c && typeof c !== 'string' ? { t: 'circuit', id: c.id } : undefined
}
/** The page of a job that shows the same thing as the slide does, where that is not the drawing itself. */
function pageOf(p: Project, { look: k }: Slide): Partial<UI> | undefined {
  if (k?.view === 'certificate') {
    const c = p.certificates.find((x) => x.formId === k.form)
    return c && { screen: 'project', tab: 'certs', certId: c.id }
  }
  if (k?.view === 'diagram') {
    const c = circuitOf(p, k.circuit)
    return typeof c === 'string' ? undefined : { screen: 'project', tab: 'circuits', circuitDetail: c.id }
  }
  if (k?.view === 'wall') {
    const at = findOn(p, { t: 'room', name: k.room, floor: k.floor, building: k.building })
    const r = typeof at === 'string' ? undefined : p.buildings.flatMap((b) => b.levels.flatMap((l) => l.rooms)).find((x) => x.id === (at as { id: string }).id)
    const f = r && wallsOf(r).find((x) => sideOfRoom(x) === k.towards)
    return f && { mode: '2d', face: 'wall', elev: { a: f.a, b: f.b, roomId: r.id, side: wallsOf(r).indexOf(f) } }
  }
}

/** The copy that was kept the last time, if they still have it. */
async function copyOf(build: Lesson['build']): Promise<ID | undefined> {
  const kv = await storage()
  for (const m of useStore.getState().index) if (m.example && (await kv.get<Project>(`project:${m.id}`).catch(() => undefined))?.example === build) return m.id
}

export async function tryIt(lesson: Lesson, s: Slide): Promise<void> {
  const st = useStore.getState
  const from = wayBack(st())
  const walk = s.look?.view === 'room'
  if (lesson.sort === 'app') {
    const mine = await copyOf(lesson.build)
    // what the made-up client has asked for is left off it: it is there to be drawn on
    if (mine) await st().openProject(mine)
    else await st().importProject({ ...(await freshExample(lesson.build)), wishes: [] })
  } else await openExample(lesson.build)
  const p = st().project
  if (!p) return
  const to = placeOf(p, s)
  if (to) st().goTo(to, walk)
  if (s.look?.view === '3d') st().setUi({ mode: '3d' })
  st().setUi({ screen: 'project', ...pageOf(p, s), from })
}
