// The jobs on a build, made and gone through on the drawing itself: on the plan, on a wall, in 3D or on foot. A job is told in
// scenes. Whoever makes it taps what each is about, which lights it up, and writes what needs doing; whoever is to do it is taken
// from one scene to the next, and back. The pictures of the scenes, for paper and for whoever has not got the drawing, take
// themselves as it goes along. (Where there is nothing drawn a scene is a photo, and is marked by hand: see StepSheet.tsx.)

import '../account/goesOver'
import { useAccount, type Role } from '../account/state'
import { addStep, editExplain, editStep, finishIt, isBare, isDone, light, notSent, removeExplain, removeStep } from '../model/explain'
import { subjectOf } from '../model/notes'
import { today, uid } from '../model/ops'
import { addPhoto, photoOn } from '../model/photos'
import { hasPlaces } from '../model/quotefor'
import { canLight, isMarked, isStale, legBetween, litOf, nextPlace, nodeCalled, planOf, sameLook, showsOf, turned } from '../model/scenes'
import { readOnly, useStore, type Target, type UI } from '../model/store'
import type { About, Explain, ExplainStep, ID, Lit, Looked, NodeRef, Note, PanelAt, PanelPlaces, Project, Selection } from '../model/types'
import { OTHER, isMine, wantOf, wishesOf, type Want } from '../model/wishes'
import { whoIsHere } from '../platform/me'
import { putPicture, readPicture } from '../platform/pictures'
import { cameraNow, lookingFrom, snap, viewReady } from './camera'
import { clearScene, keepTyped, useScene } from './scene'
import { useShot } from './shot'
import { sceneNow } from './spotlight'

export { dropShot, useShot, type Shot } from './shot'

// ───────────────────────── what may be changed, and by whom ─────────────────────────

/** Change a job. A customer can on their own copy, where nothing else can be. */
export function change(fn: (p: Project) => void, key?: string): void {
  const s = useStore.getState()
  if (readOnly(s)) s.propose(fn, key)
  else s.mutate(fn, key)
}

/** Whether it is theirs to change: an electrician's on their own job; a customer's, what they made themselves and have not sent. */
export const canChange = (p: Project, ro: boolean, e: Pick<Explain, 'own' | 'sent'>): boolean => (ro ? !!p.shared && !p.shared.look && !!e.own && (!e.sent || e.sent === useStore.getState().ui.wishFor) : true)

/**
 * Whether whoever is looking at a build can put a job on it: an electrician on one of theirs, and a customer on the copy they were
 * given, signed in or with the app by itself. One that is only to look at is no place for it, nor is a customer's for their electrician.
 */
export const mayMake = (p: Project, ro: boolean, role: Role | undefined): boolean => !ro || ((!role || role === 'customer') && !!p.shared && !p.shared.look && !p.only)

/** What a customer has shown on their build and not sent. One in their own words with none in it yet is not a thing to send. */
export const wantsNotSent = (p: Project, changing?: ID): Want[] => wishesOf(p).flatMap((w) => (isMine(p, w, changing) && (w.kind !== OTHER || !!w.words?.trim()) ? [wantOf(p, w)] : []))

/** A job of a customer's goes to their electrician, with anything else they have shown on their build and not sent, for them to look over first. `id`: which of their jobs, where it is not the one that comes next. */
export async function sendExplain(id?: ID): Promise<void> {
  const { project: p, ui, setUi } = useStore.getState()
  if (!p) return
  leaveScene()
  const { askFor, useRequests } = await import('../account/requests')
  // its last picture may have been taken just now
  await pictures
  const now = useStore.getState().project ?? p
  const explain = id ? now.explains?.find((e) => e.id === id) : notSent(now, ui.wishFor)
  // another job than the one that is being put right is something new to ask for
  const changing = id && explain?.sent !== ui.wishFor ? undefined : ui.wishFor
  const was = changing ? useRequests.getState().list?.find((r) => r.id === changing) : undefined
  setUi({ explainId: undefined, explaining: undefined, through: undefined, legFrom: undefined, tool: 'select', selection: null })
  askFor({ kind: 'work', copy: p.id, wants: changing === ui.wishFor ? wantsNotSent(p, changing) : [], ...(explain ? { explain } : {}), ...(was ? { was } : {}) })
}

/** A job that a customer makes while they are putting right something that they sent goes with that, where it has none yet. */
export const goesWith = (p: Project, e: Explain): void => {
  const { wishFor } = useStore.getState().ui
  if (e.own && wishFor && !notSent(p, wishFor)) e.sent = wishFor
}

/** Whoever is making one, by name. */
export const byMe = (): string | undefined => useAccount.getState().me?.name || whoIsHere(useStore.getState().settings)?.name || undefined

// ───────────────────────── going to where a scene is ─────────────────────────

let nonce = Date.now()

/** Which of the views is asked for. */
const viewOf = (ui: { mode: '2d' | '3d' | 'walk'; face?: string }) => (ui.mode === '2d' ? (ui.face === 'wall' ? 'wall' : 'plan') : ui.mode)

/** What of the things that can be gone to can be picked as well. */
const picks = (t: Target | undefined): Selection => (t && (t.t === 'room' || t.t === 'wall' || t.t === 'opening' || t.t === 'point' || t.t === 'board' || t.t === 'asset' || t.t === 'stair' || t.t === 'roofwin') ? { t: t.t, id: t.id } : null)

const isThere = (p: Project, buildingId?: ID, levelId?: ID) => !!p.buildings.find((b) => b.id === buildingId)?.levels.some((l) => l.id === levelId)

/** Whether there is anywhere on the drawing to go to for a scene: not for a photo of something that is not on it. */
export const hasPlace = (p: Project, s: ExplainStep): boolean => (!!s.from && (!s.from.levelId || isThere(p, s.from.buildingId, s.from.levelId))) || (!!s.on && !!subjectOf(p, s.on, s.at)?.target)

/** Whether a scene is looked at on the drawing, and not by its picture on a page of its own. */
export const onDrawing = (p: Project, s: ExplainStep): boolean => !p.only && (s.view === 'photo' ? hasPlace(p, s) : !!s.pic || litOf(s).length > 0 || hasPlaces(p))

/** Look at the drawing from there again. False: there is no such place on it any more. */
export function lookFrom(p: Project, f: Looked | undefined, lit: ID[] = []): boolean {
  const { setUi, setLayers } = useStore.getState()
  const plain = { tool: 'select' as const, operate: false, round: false, diagram: false, panel: 'none' as const, pickWall: false, target: undefined, selection: null as Selection, highlightCables: lit }
  const there = !!f && isThere(p, f.buildingId, f.levelId)
  if (f?.mode === '2d' && there) {
    setUi({ ...plain, mode: '2d', buildingId: f.buildingId, levelId: f.levelId, face: f.face ?? 'plan', focus: { p: { x: f.x, y: f.y }, w: f.w, ...(f.h ? { h: f.h } : {}), nonce: ++nonce } })
    return true
  }
  if (f?.mode === 'wall' && there) {
    setUi({ ...plain, mode: '2d', buildingId: f.buildingId, levelId: f.levelId, face: 'wall', elev: f.wall })
    return true
  }
  if ((f?.mode === '3d' || f?.mode === 'walk') && (there || !f.levelId)) {
    if (f.mode === '3d') setLayers({ allLevels: !!f.whole })
    setUi({ ...plain, mode: f.mode, ...(there ? { buildingId: f.buildingId, levelId: f.levelId } : {}), shot: { from: f.eye, to: f.to, ...(f.w ? { w: f.w, h: f.h } : {}), nonce: ++nonce } })
    return true
  }
  return false
}

/** Look at the drawing again as it was looked at for that scene, or at the thing itself where that has to do. */
export function goToStep(p: Project, s: ExplainStep): void {
  const { setUi, goTo } = useStore.getState()
  const target = s.on ? subjectOf(p, s.on, s.at)?.target : undefined
  // one that nobody has been to yet is looked at with all that is pointed out in it in sight
  if (lookFrom(p, s.from ?? (s.view === 'plan' && !s.pic ? planOf(p, litOf(s)) : undefined)) || !target) return
  // and where nobody has said where to stand for it, it is from where the app itself would
  goTo(target, s.view === 'walk')
  setUi({ selection: useStore.getState().ui.through ? null : picks(target), ...(s.view === '3d' && !s.pic ? { mode: '3d' as const } : {}) })
}

/** Nothing else is in the way of a job on the drawing, and nothing is left of what was being done there. */
const CLEAR = { explainId: undefined, explaining: undefined, only: undefined, legFrom: undefined, target: undefined, selection: null, operate: false, round: false, diagram: false, panel: 'none' as const, pickWall: false, highlightCables: [] as ID[] }

const samePlace = (a: PanelPlaces | undefined, b: PanelPlaces | undefined) => (['wide', 'narrow'] as const).every((k) => JSON.stringify(a?.[k]) === JSON.stringify(b?.[k]))

/** Go to one of the scenes of a job, in the building itself. `edit`: to put it right; where that is not said, as the one before was looked at. */
export function goThrough(id: ID, i: number, edit?: boolean): void {
  const { ui, project: p } = useStore.getState()
  const making = edit ?? (ui.through?.id === id && !!ui.through.edit)
  const before = p ? sceneNow(p, ui) : undefined
  const want = p?.explains?.find((x) => x.id === id)?.steps[Math.max(0, i)]
  leaveScene(want !== before)
  // by what it is, and not where it was: one before it may just have been taken out
  const there = useStore.getState().project?.explains?.find((x) => x.id === id)?.steps.findIndex((x) => x.id === want?.id) ?? -1
  comeTo(id, there < 0 ? i : there, making, before)
}

/** That scene is the one that is up from now on. `before`: the one that was. */
function comeTo(id: ID, i: number, making: boolean, before?: ExplainStep): void {
  const { ui, jump, setUi, project: p } = useStore.getState()
  const e = p?.explains?.find((x) => x.id === id)
  const at = Math.max(0, Math.min((e?.steps.length ?? 0) - 1, i))
  const s = e?.steps[at]
  if (!p || !s) return
  // asked for from a page, there is the way back to that
  if (ui.screen !== 'project' || ui.tab !== 'model') jump({ screen: 'project', tab: 'model' })
  // moved out of the way by whoever is going through it, the words stay there, until a scene comes that has a place of its own for them
  clearScene({ mine: samePlace(before?.panel, s.panel) ? useScene.getState().mine : undefined })
  last = undefined
  // where it is looked at from goes by where its words are: they are there first
  setUi({ ...CLEAR, through: { id, i: at, ...(making ? { edit: true } : {}) } })
  goToStep(p, s)
  setUi({ tool: making ? 'explain' : 'select', lighting: making ? 'thing' : undefined })
}

/** Go to a job, at the first scene of it that is not done, or the one that is said: on the drawing, where that is there to be seen, and otherwise on the page of the job. Gives back which scene that is. */
export function openJob(id: ID, at?: number): number {
  const { project: p, jump } = useStore.getState()
  const e = p?.explains?.find((x) => x.id === id)
  const i = at ?? Math.max(0, e?.steps.findIndex((s) => !s.done) ?? 0)
  const s = e?.steps[i]
  if (p && s && onDrawing(p, s)) goThrough(id, i, false)
  else if (p && s) jump({ screen: 'project', tab: 'jobs', explainId: id, explainAt: i })
  return i
}

/** The view has been moved from where the scene is looked at: back to that. */
export function backToScene(): void {
  const { ui } = useStore.getState()
  if (ui.through) goThrough(ui.through.id, ui.through.i)
}

// ───────────────────────── making one ─────────────────────────

/** With a keyboard up over half of the screen, what is left of the view is not what somebody chose to look at. */
const squeezed = () => document.documentElement.classList.contains('kb')

/** The one that is up is put right from here on, and not only looked at. */
export function putRight(): void {
  const { ui, setUi } = useStore.getState()
  if (ui.through) setUi({ ...CLEAR, tool: 'explain', lighting: ui.lighting ?? 'thing', through: { ...ui.through, edit: true } })
}

/** The scene that is up is taken out, and the one before it comes up. With the last of them the job goes. */
export function dropScene(): void {
  const { project: p, ui, toastUndo } = useStore.getState()
  const t = ui.through
  const s = p && sceneNow(p, ui)
  const e = p?.explains?.find((x) => x.id === t?.id)
  if (!t || !s || !e) return
  keepTyped()
  const only = e.steps.length === 1
  clearScene()
  change((d) => removeStep(d, e.id, s.id))
  toastUndo(only ? 'Job deleted' : `Scene ${t.i + 1} deleted`)
  if (!only) comeTo(e.id, Math.max(0, t.i - 1), true, s)
}

/** Begin a job on the drawing, or go on with one. `at`: where in it the next scene goes, where that is not at the end. `lit`: what is pointed out in it to begin with. */
export async function newJob(o: { id?: ID; at?: number; lit?: Lit[]; alone?: boolean; name?: string; folder?: string } = {}): Promise<void> {
  const { ui, jump, project: was } = useStore.getState()
  if (!was || useScene.getState().busy) return
  // where nothing is drawn it is told in photos
  if (was.only) return startExplaining({ id: o.id, at: o.at })
  leaveScene()
  const only = !o.id && !o.lit ? ui.only?.lit : undefined
  const lit = o.lit ?? only ?? []
  // another view may have been asked for only now, as when a build is opened in 3D for it: what is on the screen is still the one before
  const here = ui.screen === 'project' && ui.tab === 'model' && cameraNow()?.view === viewOf(ui)
  if (!here) jump({ screen: 'project', tab: 'model' })
  useStore.getState().setUi({ ...CLEAR, through: undefined, tool: 'explain' })
  useScene.setState({ busy: true })
  try {
    // from a page, the drawing has to come up first
    if (!here) {
      const mode = useStore.getState().ui
      await viewReady(viewOf(mode))
    }
    const c = cameraNow()
    const from = c?.from()
    const pic = await snap()
    if (!c || !pic) throw new Error('no picture')
    const picId = uid()
    await putPicture(picId, pic.data)
    const st = useStore.getState()
    const p = st.project
    // gone to another page, or given up, before it was there
    if (!p || p.id !== was.id || st.ui.tool !== 'explain' || st.ui.tab !== 'model') return
    const e = o.id ? p.explains?.find((x) => x.id === o.id) : undefined
    const id = o.id ?? uid()
    const at = Math.max(0, Math.min(e?.steps.length ?? 0, o.at ?? Infinity))
    const before = e?.steps[at - 1]
    const scene: ExplainStep = light(p, { id: uid(), pic: picId, w: pic.w, h: pic.h, view: c.view, marks: [], words: '', ...(from ? { from } : {}), ...(before?.panel ? { panel: before.panel } : {}), shows: '' }, lit.map((x) => ({ ...x, id: uid() })), !!(o.alone ?? only))
    change((d) => {
      addStep(d, id, scene, { at, by: byMe(), own: !!d.shared })
      const made = d.explains?.find((x) => x.id === id)
      if (made && !e) {
        if (o.name) made.name = o.name
        if (o.folder) made.folder = o.folder
        goesWith(d, made)
      }
    })
    clearScene({ fresh: scene.id, at: scene.id, rest: from })
    useStore.getState().setUi({ ...CLEAR, tool: 'explain', lighting: 'thing', through: { id, i: at, edit: true } })
  } catch (err) {
    console.warn('The scene could not be made:', err)
    useStore.getState().setUi({ tool: 'select' })
    useStore.getState().toast('The picture could not be taken. Try again.')
  } finally {
    useScene.setState({ busy: false })
  }
}

/** A customer has a job to show on their build: a new one; or the one that goes with something they sent and are putting right, to be changed. */
export function showJob(changing?: ID): void {
  const { project: p } = useStore.getState()
  const had = p && changing ? notSent(p, changing) : undefined
  if (had && !p?.only) goThrough(had.id, 0, true)
  else startExplaining({ id: had?.id })
}

/** The next scene, after the one that is up: looked at from where that is left, with nothing pointed out in it yet. */
export function nextScene(): void {
  const { ui, setUi } = useStore.getState()
  const t = ui.through
  if (!t) return
  leaveScene()
  const p = useStore.getState().project
  const s = p && sceneNow(p, ui)
  const c = cameraNow()
  if (!p || !s || !c) return
  const from = squeezed() ? (s.from ?? c.from()) : c.from()
  // until its own picture has been taken, a moment from now, it has the one of the scene before
  const scene: ExplainStep = { id: uid(), pic: s.pic, w: s.w, h: s.h, view: c.view, marks: [], words: '', lit: [], ...(from ? { from } : {}), ...(s.panel ? { panel: s.panel } : {}), shows: '' }
  change((d) => addStep(d, t.id, scene, { at: t.i + 1 }))
  clearScene({ fresh: scene.id, at: scene.id, rest: from })
  setUi({ ...CLEAR, tool: 'explain', lighting: 'thing', through: { id: t.id, i: t.i + 1, edit: true } })
}

/** Change the scene that is up. `quiet`: nothing that Undo is to go through. */
export function editScene(fn: (s: ExplainStep, p: Project) => ExplainStep, o: { key?: string; quiet?: boolean } = {}): void {
  const { project: p, ui, quietly } = useStore.getState()
  const s = p && sceneNow(p, ui)
  if (!p || !s || !ui.through) return
  const { id } = ui.through
  const put = (d: Project) => editStep(d, id, s.id, (x) => fn(x, d))
  if (o.quiet) quietly(put)
  else change(put, o.key)
}

/** What is pointed out in the scene that is up, changed. */
export const setLit = (next: (lit: readonly Lit[]) => Lit[], alone?: boolean): void => editScene((s, p) => light(p, s, next(litOf(s)), alone ?? s.alone))

// ───────────────────────── pointing things out ─────────────────────────

/** What a cable can start at or go to, of what has been tapped: a piece of equipment that stands for one of them counts as that. */
export function nodeOf(p: Project, on: About | undefined): NodeRef | undefined {
  if (on?.t === 'point' && on.id) return { t: 'p', id: on.id }
  if (on?.t === 'board' && on.id) return { t: 'b', id: on.id }
  const a = on?.t === 'asset' ? p.assets.find((x) => x.id === on.id) : undefined
  return a?.pointId ? { t: 'p', id: a.pointId } : a?.boardId ? { t: 'b', id: a.boardId } : undefined
}

/** A cable that has been tapped is pointed out from one end of it to the other. */
const wholeCable = (p: Project, id: ID): Lit | undefined => {
  const c = p.cables.find((x) => x.id === id)
  return c && { id: uid(), t: 'leg', a: c.a, b: c.b, cables: [c.id] }
}

/** What has been tapped, as something to point out. */
export function litFrom(p: Project, on: About | undefined): Lit | undefined {
  if (!canLight(on)) return undefined
  return on.t === 'cable' ? wholeCable(p, on.id) : { id: uid(), t: 'thing', on }
}

/** The cable between two places, with a word about the other way round where it is on a ring. Undefined: nothing goes between them. */
export function legFor(p: Project, a: NodeRef, b: NodeRef): Lit | undefined {
  const cables = legBetween(p, a, b)
  return cables && { id: uid(), t: 'leg', a, b, cables }
}

/** Of everything that is fitted and wired there is only this to be seen; with nothing said, all of it again. */
export const showOnly = (lit: Lit | undefined): void => useStore.getState().setUi({ only: lit && { lit: [lit] }, selection: null })

/** Begin showing a cable by itself, from one accessory or board to another: the next thing tapped is where it goes. */
export function legFromHere(a: NodeRef): void {
  useStore.getState().setUi({ ...CLEAR, tool: 'explain', lighting: 'leg', legFrom: a, through: undefined })
}

/** Something has been tapped on the drawing with the tool in hand. `hit`: what is there, for what is not on the drawing itself. */
export function shoot(o: { on?: About; hit?: string | null; at?: Note['at']; x?: number; y?: number } = {}): void {
  const { project: p, ui, setUi, toast } = useStore.getState()
  const s = p && sceneNow(p, ui)
  if (!p || useScene.getState().busy) return
  const making = !!s && !!ui.through?.edit
  const how = ui.lighting ?? 'thing'
  // one cable to be shown by itself, and no job about it
  if (!making && (how !== 'leg' || !ui.legFrom)) return void newJob({ lit: [litFrom(p, o.on)].filter((x) => !!x) })

  if (how === 'leg') {
    const cable = o.on?.t === 'cable' && o.on.id ? wholeCable(p, o.on.id) : undefined
    const node = nodeOf(p, o.on)
    const show = (leg: Lit) => {
      setUi({ legFrom: undefined, ...(making ? {} : { tool: 'select', lighting: undefined, only: { lit: [leg] } }) })
      if (making) setLit((lit) => turned(lit, leg))
    }
    if (cable && !ui.legFrom) return show(cable)
    if (!node) return toast(ui.legFrom ? 'Tap the accessory or the board that it goes to.' : 'Tap an accessory or a board.')
    if (!ui.legFrom) return setUi({ legFrom: node })
    if (ui.legFrom.t === node.t && ui.legFrom.id === node.id) return setUi({ legFrom: undefined, ...(making ? {} : { tool: 'select', lighting: undefined }) })
    const leg = legFor(p, ui.legFrom, node)
    if (!leg) return toast(`No cable goes between ${nodeCalled(p, ui.legFrom)} and ${nodeCalled(p, node)}.`, 5000)
    return show(leg)
  }

  if (how === 'place') {
    const at = o.at
    if (!at) return toast('Tap a wall, the floor or the ceiling.')
    return setLit((lit) => [...lit, { id: uid(), t: 'place', at, letter: nextPlace(lit) }])
  }

  if (how === 'reading') {
    if (!o.on || !canLight(o.on)) return toast('Tap an accessory, a board or a cable.')
    return useScene.setState({ asking: { t: 'reading', on: o.on } })
  }

  // what somebody would like is not on the drawing to be pointed out, but there is a place for it
  const [t, id] = o.hit?.split(':') ?? []
  const wish = t === 'wish' ? p.wishes?.find((w) => w.id === id) : undefined
  if (wish) {
    const { buildingId, levelId, x, y, h } = wish
    return setLit((lit) => {
      const had = lit.find((l) => l.t === 'place' && l.at.levelId === levelId && Math.hypot(l.at.x - x, l.at.y - y) < 0.02)
      return had ? lit.filter((l) => l !== had) : [...lit, { id: uid(), t: 'place', at: { buildingId, levelId, x, y, h }, letter: nextPlace(lit), ...(wish.kind === OTHER ? {} : { kind: wish.kind }), ...(wish.words?.trim() ? { say: wish.words.trim().slice(0, 200) } : {}) }]
    })
  }
  const it = litFrom(p, o.on)
  if (!it) return toast('There is nothing there to highlight. Use Place to mark a spot.')
  setLit((lit) => {
    // a cable that is part of a longer one that is lit: that is what is meant by tapping it again
    const along = it.t === 'leg' ? lit.find((l) => l.t === 'leg' && l.cables.includes(it.cables[0])) : undefined
    return along ? lit.filter((l) => l !== along) : turned(lit, it)
  })
}

// ───────────────────────── its pictures ─────────────────────────

/** The pictures that are still being made: whatever is to be sent waits for them. */
let pictures: Promise<unknown> = Promise.resolve()
/** All the pictures there are to be so far have been put by, each with its scene. */
export const picturesIn = (): Promise<unknown> => pictures

/**
 * Take the picture of the scene that is up, as it is this instant. `from`: and it is looked at from here from now on. What was
 * marked by hand on the one before is not lost: that stays with the scene, as a photo of it.
 */
function takePicture(from?: Looked): void {
  const { project: p, ui, quietly } = useStore.getState()
  const s = p && sceneNow(p, ui)
  const c = cameraNow()
  if (!p || !s || !c || !ui.through) return
  const { id } = ui.through
  if (from) quietly((d) => editStep(d, id, s.id, (x) => ({ ...x, from, view: c.view })))
  const shows = showsOf({ ...s, ...(from ? { from } : {}) })
  const taken = snap()
  const keep = async () => {
    const pic = await taken
    if (!pic) return
    const picId = uid()
    await putPicture(picId, pic.data)
    if (useStore.getState().project?.id !== p.id) return
    useStore.getState().quietly((d) =>
      editStep(d, id, s.id, ({ photos, ...x }) => {
        const all = [...(photos ?? []), ...(x.pic && isMarked(x) ? [{ id: x.pic, w: x.w, h: x.h, marks: x.marks }] : [])]
        return { ...x, pic: picId, w: pic.w, h: pic.h, marks: [], shows, ...(all.length ? { photos: all } : {}) }
      }),
    )
  }
  const done = keep().catch((e) => console.warn('The picture of a scene could not be kept:', e))
  pictures = Promise.all([pictures, done])
}

/**
 * The scene that is up is to be left: what there is to be seen of it is kept first. One that has only just been made is looked at
 * from wherever the view was left. `gone`: for another; one that was put in and had nothing at all done to it, looked at from where
 * the one before it is, was a slip of the finger, and goes.
 */
export function leaveScene(gone = false): void {
  keepTyped()
  const { project: p, ui, quietly } = useStore.getState()
  const t = ui.through
  const s = p && t?.edit ? sceneNow(p, ui) : undefined
  if (!p || !t || !s || s.view === 'photo') return
  const { fresh, moved } = useScene.getState()
  const now = squeezed() ? undefined : lookingFrom()
  const before = t.i ? p.explains?.find((x) => x.id === t.id)?.steps[t.i - 1] : undefined
  if (gone && before && fresh === s.id && !s.words.trim() && !s.lit?.length && !s.photos?.length && sameLook(now ?? s.from, before.from)) return quietly((d) => removeStep(d, t.id, s.id))
  const from = fresh === s.id && now && !sameLook(s.from, now, true) ? now : undefined
  if (from || (isStale(s) && !moved)) takePicture(from)
}

let last: Looked | undefined
/** Whether the scene that is up is as it was made, looked at every so often for as long as it is: about three times a second. */
export function keepScene(): void {
  const { project: p, ui } = useStore.getState()
  const s = p && sceneNow(p, ui)
  const st = useScene.getState()
  if (!s || st.busy || squeezed()) return
  const now = lookingFrom()
  if (!now) return
  // it has not come to rest before it has set off, nor while what is on the screen is still the view that it was asked for from
  if (cameraNow()?.going?.() || cameraNow()?.view !== viewOf(ui)) return void (last = undefined)
  const still = sameLook(last, now)
  last = now
  if (st.at !== s.id) {
    // it has only just been come to: where the view comes to rest is where it is looked at from
    if (still) useScene.setState({ at: s.id, rest: now, restBox: st.box, moved: false })
    return
  }
  // its words have been put somewhere else, or the screen has been turned: the view has moved over for that by itself
  if (!st.moved && st.restBox !== st.box) {
    if (still) useScene.setState({ rest: now, restBox: st.box })
    return
  }
  const same = sameLook(st.rest, now)
  // one that there is no picture of yet has it taken for whoever comes to it first, where the build is theirs to keep it on
  const mine = s.view !== 'photo' && (!!ui.through?.edit || (!s.pic && !readOnly(useStore.getState())))
  if (mine && (st.fresh === s.id || !s.from)) {
    if (!still) return
    const from = sameLook(s.from, now, true) ? undefined : now
    if (from || isStale(s)) takePicture(from)
    if (!same) useScene.setState({ rest: now })
    return
  }
  if (!same !== !!st.moved) useScene.setState({ moved: !same })
  else if (same && still && mine && isStale(s)) takePicture()
}

/** The scene is looked at from here from now on. */
export function takeThisView(): void {
  const c = cameraNow()
  const from = c?.from()
  if (!c || !from) return
  editScene((s) => ({ ...s, from, view: c.view }))
  useScene.setState({ rest: from, restBox: useScene.getState().box, moved: false })
  takePicture()
}

/** Where the words of it are on a screen like this one: for everybody where they have been put by whoever made it, and for themselves only by anybody else. */
export function putPanel(like: keyof PanelPlaces, at: PanelAt): void {
  const { project: p, ui } = useStore.getState()
  const s = p && sceneNow(p, ui)
  if (!s) return
  if (ui.through!.edit) editScene((x) => ({ ...x, panel: { ...x.panel, [like]: at } }), { quiet: true })
  else useScene.setState((x) => ({ mine: { ...(x.mine ?? s.panel), [like]: at } }))
}

// ───────────────────────── photos ─────────────────────────

/** Photos that go with the scene that is up, off the camera or from the device. An electrician's are on the build as well, on what the scene is about. */
export async function addScenePhotos(files: readonly File[]): Promise<void> {
  const { project: p, ui, toast } = useStore.getState()
  const t = ui.through
  const s = p && sceneNow(p, ui)
  if (!p || !t || !s) return
  useScene.setState({ busy: true })
  let wrong = 0
  try {
    for (const file of files) {
      try {
        const pic = await readPicture(file, 1600, 0.82)
        const id = uid()
        await putPicture(id, pic.data)
        change((d) => {
          editStep(d, t.id, s.id, (x) => ({ ...x, photos: [...(x.photos ?? []), { id, w: pic.w, h: pic.h }] }))
          if (!d.shared) addPhoto(d, { id, w: pic.w, h: pic.h, on: photoOn(d, s) })
        })
      } catch (e) {
        console.warn('A photo could not be added:', e)
        wrong++
      }
    }
  } finally {
    useScene.setState({ busy: false })
  }
  if (wrong) toast(wrong === files.length ? 'That file could not be read as a picture.' : `${wrong} of them could not be read as pictures.`)
}

// ───────────────────────── what has been done ─────────────────────────

/** One scene of a job has been done, or has not. */
export const tick = (id: ID, step: ID): void => change((d) => editStep(d, id, step, ({ done, ...x }) => (done ? x : { ...x, done: today() })))
/** The whole of it, whatever has been ticked. */
export const finishJob = (id: ID, done: boolean): void => change((d) => editExplain(d, id, (e) => finishIt(e, done)))

// where that is all of one that a customer asked for they are told, and told again if it is not after all: by Undo as well. Of what was done in Certiphase the
// account has told them
useStore.subscribe((s, was) => {
  const [p, q] = [s.project, was.project]
  if (!p || !q || p.explains === q.explains || p.id !== q.id || p.shared || !s.dirty || (p.heard?.at === p.updated && p.heard !== q.heard)) return
  for (const e of p.explains ?? []) {
    const had = e.ask ? q.explains?.find((x) => x.id === e.id) : undefined
    if (!had || isDone(had) === isDone(e)) continue
    void import('../account/requests').then((m) => m.askedDone(e.ask!, isDone(e), e.by)).catch((x) => console.warn('They could not be told:', x))
  }
})

// ───────────────────────── finishing ─────────────────────────

/** What goes off the drawing with the scene that is up. */
const OFF = (ui: UI) => ({ through: undefined, legFrom: undefined, lighting: undefined, selection: null, ...(ui.tool === 'explain' ? { tool: 'select' as const } : {}) })
/** What is up is put down for something else to be looked at. Nothing of it goes, though there is nothing in it yet: it may be come back to. */
export function setAside(): void {
  const { ui, setUi } = useStore.getState()
  if (!ui.through) return
  leaveScene()
  clearScene()
  setUi(OFF(ui))
}

/** Put the job down. One that nothing was said or pointed out in was begun by a slip of the finger, and is gone. */
export function closeJob(o: { sheet?: boolean } = {}): void {
  const { ui, setUi } = useStore.getState()
  const t = ui.through
  if (!t) return setUi({ tool: 'select', legFrom: undefined, lighting: undefined })
  leaveScene(true)
  const e = useStore.getState().project?.explains?.find((x) => x.id === t.id)
  const bare = !!t.edit && !!e && isBare(e)
  if (bare) useStore.getState().quietly((d) => removeExplain(d, t.id))
  clearScene()
  setUi({ ...OFF(ui), ...(o.sheet && e && !bare ? { explainId: t.id, explainAt: 0 } : {}) })
}

// ───────────────────────── where nothing is drawn ─────────────────────────

/** A photo off the camera, or one that is on the device, as the next scene of a job with nothing drawn for it. */
export async function shootFile(file: File | undefined): Promise<void> {
  if (!file) return
  try {
    useShot.setState({ shot: { view: 'photo', marks: [], pic: await readPicture(file, 1600, 0.82) } })
  } catch {
    useStore.getState().toast('That file could not be read as a picture.')
  }
}

/** Begin a job, or go on with one: on the drawing where there is one. */
export function startExplaining(o: { id?: ID; at?: number } = {}): void {
  const { project: p, ui, setUi } = useStore.getState()
  if (!p?.only) return void newJob(o)
  const going = o.id ? undefined : ui.explaining
  const at = o.id ? o.at : going?.at
  setUi({ explaining: { id: o.id ?? going?.id ?? uid(), ...(at === undefined ? {} : { at }) }, explainId: undefined })
}

/** Enough has been said: what there is of it comes up, to be given a name, and shared or sent. */
export function finishExplaining(): void {
  const { ui, project, setUi } = useStore.getState()
  if (ui.through) return closeJob({ sheet: true })
  const id = ui.explaining?.id
  const any = project?.explains?.some((e) => e.id === id)
  setUi({ explaining: undefined, ...(ui.tool === 'explain' ? { tool: 'select' as const } : {}), ...(any ? { explainId: id, explainAt: 0 } : {}) })
}

/** The photo just marked and written about goes with the others. */
export function keepStep(s: ExplainStep): void {
  const { ui, project, setUi } = useStore.getState()
  const { id, at, folder } = ui.explaining ?? {}
  if (!id || !project) return
  const fresh = !project.explains?.some((e) => e.id === id)
  change((d) => {
    addStep(d, id, s, { at, by: byMe(), own: !!d.shared })
    const made = fresh ? d.explains?.find((e) => e.id === id) : undefined
    if (made && folder) made.folder = folder
    if (made) goesWith(d, made)
  })
  if (at !== undefined) setUi({ explaining: { id, at: at + 1 } })
}

/** The ones on a job that there is still something to do of, before the ones that are done. */
export const inTurn = (p: Pick<Project, 'explains'>): Explain[] => [...(p.explains ?? [])].sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || Number(!!b.urgent) - Number(!!a.urgent) || (b.updated ?? b.created).localeCompare(a.updated ?? a.created))
