// Explaining a job one step at a time, on the plan, in 3D or on foot. Whichever of them is on the screen is asked for a picture
// of itself; what was tapped has a ring put round it there; and then it is put in words what needs doing (see StepSheet.tsx).

import { create } from 'zustand'
import { useAccount } from '../account/state'
import { addStep, isDone, notSent, partOf, ringSize } from '../model/explain'
import { subjectOf } from '../model/notes'
import { uid } from '../model/ops'
import { readOnly, useStore, type Target } from '../model/store'
import type { About, Explain, ExplainStep, ID, Looked, Note, Project, Selection } from '../model/types'
import { OTHER, isMine, wantOf, wishName, wishesOf, type Want } from '../model/wishes'
import { whoIsHere } from '../platform/me'
import { readPicture, type Picture } from '../platform/pictures'

/** A picture that has just been taken, on its way to being a step. */
export type Shot = Omit<ExplainStep, 'id' | 'pic' | 'w' | 'h' | 'words' | 'done'> & { pic: Picture }
export const useShot = create<{ shot?: Shot; busy?: boolean }>(() => ({}))
export const dropShot = (): void => useShot.setState({ shot: undefined })

/** Each view, for as long as it is on the screen, can be asked for a picture of itself and for where it is looked at from. */
interface Camera {
  view: 'plan' | 'wall' | '3d' | 'walk'
  size(): { w: number; h: number }
  take(): Promise<Blob | null> | Blob | null
  /** Be where it is on its way to, where it goes there and is not there at once. */
  arrive?(): void
  from(): Looked | undefined
}
let camera: Camera | undefined
export function beCamera(c: Camera): () => void {
  camera = c
  return () => {
    if (camera === c) camera = undefined
  }
}

/** On the plan and on a wall, how much of the view the whole of a cable takes up. */
function reachOf(cable: ID, w: number, h: number): { x: number; y: number; w: number; h: number } | undefined {
  const view = document.querySelector('.plan2d')?.getBoundingClientRect()
  const its = document.querySelector(`.plan2d [data-hit="cable:${cable}"]`)?.getBoundingClientRect()
  return view && its && { x: (its.x - view.x) / w, y: (its.y - view.y) / h, w: its.width / w, h: its.height / h }
}

const drawn = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))

/**
 * A picture of a view that has been asked for, once it is on the screen and is where it was going. Undefined: it did not come up
 * in time, as when the app has been put away. `side`: the longest side of the picture.
 */
export async function pictureOf(view: Camera['view'], side = 1280, most = 12000): Promise<Picture | undefined> {
  const until = Date.now() + most
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
  while (camera?.view !== view || document.hidden) {
    if (Date.now() > until) return undefined
    await wait(60)
  }
  // what has only just been put on the drawing, or asked for of the view, is there from the next time it is drawn
  await drawn()
  await wait(view === 'plan' || view === 'wall' ? 60 : 350)
  camera?.arrive?.()
  await drawn()
  const blob = await camera?.take()
  return blob ? readPicture(blob, side, 0.82) : undefined
}

/** What something is called, and where that is, for whoever has only the picture. */
function calledOn(p: Project, on: About | undefined, at?: Note['at']): string | undefined {
  const s = on && on.t !== 'job' ? subjectOf(p, on, at) : undefined
  return s && [...new Set([s.name, s.where].filter(Boolean))].join(' · ')
}

/** What a tapped wish is: it is not on the drawing for a step to be about, but it has a name. */
function wishAt(p: Project, hit: string | null | undefined): string | undefined {
  const [t, id] = hit?.split(':') ?? []
  const w = t === 'wish' ? p.wishes?.find((x) => x.id === id) : undefined
  return w && wishName(w)
}

/** Take the picture. `x`, `y`: where it was tapped, in dots from the corner of the view; without them it is of the view as a whole. `hit`: what is there, for what has only a name. */
export async function shoot(o: { on?: About; hit?: string | null; at?: Note['at']; x?: number; y?: number } = {}): Promise<void> {
  const c = camera
  const st = useStore.getState()
  const p = st.project
  if (!c || !p || useShot.getState().busy) return
  useShot.setState({ busy: true })
  const was = st.ui.highlightCables
  // a cable is lit up from one end to the other: a ring on one bit of it does not say which of them it is
  const cable = o.on?.t === 'cable' ? o.on.id : undefined
  try {
    if (cable) st.setUi({ highlightCables: [cable] })
    await drawn()
    const { w, h } = c.size()
    const from = c.from()
    const at = o.x === undefined || o.y === undefined ? undefined : { x: o.x / w, y: o.y / h }
    const only = partOf(w, h, at, cable && (c.view === 'plan' || c.view === 'wall') ? reachOf(cable, w, h) : undefined)
    const blob = await c.take()
    if (!blob) throw new Error('no picture')
    const pic = await readPicture(blob, 1600, 0.86, only)
    const name = wishAt(p, o.hit) ?? calledOn(p, o.on, o.at)
    useShot.setState({
      shot: {
        view: c.view,
        pic,
        marks: at ? [{ t: 'ring', x: (at.x - only.x) / only.w, y: (at.y - only.y) / only.h, r: ringSize(w * only.w, h * only.h) }] : [],
        ...(o.on ? { on: o.on } : {}),
        ...(name ? { name } : {}),
        ...(o.at ? { at: o.at } : {}),
        ...(from ? { from } : {}),
      },
    })
  } catch (e) {
    console.warn('The picture could not be taken:', e)
    st.toast('The picture could not be taken. Try again.')
  } finally {
    if (cable) useStore.getState().setUi({ highlightCables: was })
    useShot.setState({ busy: false })
  }
}

/** A photo off the camera, or one that is on the device, as the next step. */
export async function shootFile(file: File | undefined): Promise<void> {
  if (!file) return
  try {
    useShot.setState({ shot: { view: 'photo', marks: [], pic: await readPicture(file, 1600, 0.82) } })
  } catch {
    useStore.getState().toast('That file could not be read as a picture.')
  }
}

/** Begin explaining a job, or go on with one: `at` is where the next step goes among those there are, where that is not at the end. */
export function startExplaining(o: { id?: ID; at?: number } = {}): void {
  const { ui, jump } = useStore.getState()
  const going = o.id ? undefined : ui.explaining
  const at = o.id ? o.at : going?.at
  jump({
    screen: 'project',
    tab: 'model',
    tool: 'explain',
    explaining: { id: o.id ?? going?.id ?? uid(), ...(at === undefined ? {} : { at }) },
    explainId: undefined,
    through: undefined,
    selection: null,
    operate: false,
    round: false,
    diagram: false,
    panel: 'none',
    pickWall: false,
    target: undefined,
  })
}

/** Enough has been said: what there is of it comes up, to be gone through, given a name, and shared or sent. */
export function finishExplaining(): void {
  const { ui, project, setUi } = useStore.getState()
  const id = ui.explaining?.id
  const any = project?.explains?.some((e) => e.id === id)
  setUi({ explaining: undefined, ...(ui.tool === 'explain' ? { tool: 'select' as const } : {}), ...(any ? { explainId: id, explainAt: 0 } : {}) })
}

/** Change what has been explained. A customer can on their own copy, where nothing else can be. */
export function change(fn: (p: Project) => void, key?: string): void {
  const s = useStore.getState()
  if (readOnly(s)) s.propose(fn, key)
  else s.mutate(fn, key)
}

/** Whether it is theirs to change: an electrician's on their own job; a customer's, what they made themselves and have not sent. */
export const canChange = (p: Project, ro: boolean, e: Pick<Explain, 'own' | 'sent'>): boolean => (ro ? !!p.shared && !p.shared.look && !!e.own && (!e.sent || e.sent === useStore.getState().ui.wishFor) : true)

/** What a customer has shown on their build and not sent. One in their own words with none in it yet is not a thing to send. */
export const wantsNotSent = (p: Project, changing?: ID): Want[] => wishesOf(p).flatMap((w) => (isMine(p, w, changing) && (w.kind !== OTHER || !!w.words?.trim()) ? [wantOf(p, w)] : []))

/** All that a customer has shown and explained on their build goes in the one request, for them to look over first. */
export async function sendExplain(): Promise<void> {
  const { project: p, ui, setUi } = useStore.getState()
  if (!p) return
  const { askFor, useRequests } = await import('../account/requests')
  const was = ui.wishFor ? useRequests.getState().list?.find((r) => r.id === ui.wishFor) : undefined
  const explain = notSent(p, ui.wishFor)
  setUi({ explainId: undefined, explaining: undefined, tool: 'select', selection: null })
  askFor({ kind: 'work', copy: p.id, wants: wantsNotSent(p, ui.wishFor), ...(explain ? { explain } : {}), ...(was ? { was } : {}) })
}

/** The step just written goes with the others. */
export function keepStep(s: ExplainStep): void {
  const { ui, project, settings, setUi } = useStore.getState()
  const { id, at } = ui.explaining ?? {}
  if (!id || !project) return
  const by = useAccount.getState().me?.name || whoIsHere(settings)?.name || undefined
  change((d) => addStep(d, id, s, { at, by, own: !!d.shared }))
  if (at !== undefined) setUi({ explaining: { id, at: at + 1 } })
}

// ───────────────────────── going to where a step is ─────────────────────────

let nonce = Date.now()

/** What of the things that can be gone to can be picked as well. */
const picks = (t: Target | undefined): Selection => (t && (t.t === 'room' || t.t === 'wall' || t.t === 'opening' || t.t === 'point' || t.t === 'board' || t.t === 'asset' || t.t === 'stair' || t.t === 'roofwin') ? { t: t.t, id: t.id } : null)

const isThere = (p: Project, buildingId?: ID, levelId?: ID) => !!p.buildings.find((b) => b.id === buildingId)?.levels.some((l) => l.id === levelId)

/** Whether there is anywhere on the drawing to go to for a step: not for a photo of something that is not on it. */
export const hasPlace = (p: Project, s: ExplainStep): boolean => !!s.from || (!!s.on && !!subjectOf(p, s.on, s.at)?.target)

/** Where the view that is on the screen is looked at from now. */
export const lookingFrom = (): Looked | undefined => camera?.from()

/** Look at the drawing from there again. False: there is no such place on it any more. */
export function lookFrom(p: Project, f: Looked | undefined, lit: ID[] = []): boolean {
  const { setUi, setLayers } = useStore.getState()
  const plain = { tool: 'select' as const, operate: false, round: false, diagram: false, panel: 'none' as const, pickWall: false, target: undefined, selection: null as Selection, highlightCables: lit }
  const there = !!f && isThere(p, f.buildingId, f.levelId)
  if (f?.mode === '2d' && there) {
    setUi({ ...plain, mode: '2d', buildingId: f.buildingId, levelId: f.levelId, face: f.face ?? 'plan', focus: { p: { x: f.x, y: f.y }, w: f.w, nonce: ++nonce } })
    return true
  }
  if (f?.mode === 'wall' && there) {
    setUi({ ...plain, mode: '2d', buildingId: f.buildingId, levelId: f.levelId, face: 'wall', elev: f.wall })
    return true
  }
  if ((f?.mode === '3d' || f?.mode === 'walk') && (there || !f.levelId)) {
    if (f.mode === '3d') setLayers({ allLevels: !!f.whole })
    setUi({ ...plain, mode: f.mode, ...(there ? { buildingId: f.buildingId, levelId: f.levelId } : {}), shot: { from: f.eye, to: f.to, nonce: ++nonce } })
    return true
  }
  return false
}

/** Look at the drawing again as it was looked at when the picture was taken, or at the thing itself where that has to do. */
export function goToStep(p: Project, s: ExplainStep): void {
  const { setUi, goTo } = useStore.getState()
  const target = s.on ? subjectOf(p, s.on, s.at)?.target : undefined
  const lit = s.on?.t === 'cable' && p.cables.some((c) => c.id === s.on!.id) ? [s.on.id!] : []
  if (lookFrom(p, s.from, lit) || !target) return
  goTo(target)
  setUi({ selection: picks(target), highlightCables: lit })
}

/** Go through it in the building itself, from one place to the next. */
export function goThrough(id: ID, i: number): void {
  const { project: p, ui, jump, setUi } = useStore.getState()
  const s = p?.explains?.find((x) => x.id === id)?.steps[i]
  if (!p || !s) return
  // asked for from a page, there is the way back to that
  if (ui.screen !== 'project' || ui.tab !== 'model') jump({ screen: 'project', tab: 'model' })
  setUi({ explainId: undefined, explaining: undefined })
  goToStep(p, s)
  setUi({ through: { id, i } })
}

/** The ones on a job that there is still something to do of, before the ones that are done. */
export const inTurn = (p: Pick<Project, 'explains'>): Explain[] => [...(p.explains ?? [])].sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || (b.updated ?? b.created).localeCompare(a.updated ?? a.created))
