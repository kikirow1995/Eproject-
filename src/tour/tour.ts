// Playing the guided demo: one step at a time on a job of its own, with the
// job rebuilt from scratch whenever a section is jumped to or a step gone back to.

import { create } from 'zustand'
import { migrate, useStore, type UI } from '../model/store'
import type { ID, Project } from '../model/types'
import { DEMO_ID, SECTION_START, STEPS, dwell, patchOf, replay, type Ctx, type Step } from './script'

interface TourState {
  /** The demo is on screen. */
  on: boolean
  /** The list of sections is open. */
  menu: boolean
  /** Asking what to do with the demo house on the way out. */
  leaving: boolean
  step: number
  playing: boolean
  /** The step's change is still being made. */
  busy: boolean
  /** What is being pointed at, as a CSS selector. */
  ring?: string
  speed: number
  /** How long this step stays up, for the bar that counts it down; 0 when nothing is counting. */
  countdown: number
  /** Bumped each time a countdown starts, so the bar starts again. */
  tick: number
}

/** Whether a step points at the tabs of the app. */
export const aboutNav = (s: Step) => [s.at, s.then].some((x) => typeof x === 'string' && (x.includes('.nav') || x.includes('"nav-')))

/** Whether a step is about the panel of the selected item. */
const aboutPanel = (s: Step) => [s.at, s.then].some((x) => typeof x === 'string' && x.includes('.inspector'))

/**
 * On a phone the panel of the selected item lies over the plan, so while the demo is on it stays folded to its
 * heading unless the step is about what is in it.
 */
export const useTourFolds = () => useTour((t) => t.on && !aboutPanel(STEPS[t.step]))

export const useTour = create<TourState>(() => ({ on: false, menu: false, leaving: false, step: 0, playing: false, busy: false, speed: 1, countdown: 0, tick: 0 }))

const set = useTour.setState
const get = useTour.getState

let ctx: Ctx | undefined
/** The project that was open when the demo was started, to go back to. */
let origin: ID | undefined
/** Any wait in progress belongs to this run of a step; a newer one cancels it. */
let token = 0
let timer: ReturnType<typeof setTimeout> | undefined
/** The job and the screen as the demo last left them: anything different means the user has had a go. */
let left: { p: Project | null; view: string } | undefined

const SPEEDS = [1, 1.5, 0.7]
const LEAD = 950

const sel = (s: Step['at'], c: Ctx | undefined) => (typeof s === 'function' ? (c ? s(c) : undefined) : s)
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** A phone, upright or on its side: the tools, the tray and the panels lie over a good part of the drawing. */
const small = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px), (max-height: 520px)').matches

/** On a phone what lies over the drawing changes from step to step, so the drawing is fitted again into what is left clear. */
function refit() {
  const st = useStore.getState()
  if (small() && st.ui.mode === '2d' && st.ui.tab === 'model') st.setUi({ fitNonce: Date.now() })
}

/** The parts of the screen's state that a step relies on. */
function viewOf(ui: UI): string {
  return JSON.stringify([ui.screen, ui.tab, ui.mode, ui.tool, ui.buildingId, ui.levelId, ui.face, ui.panel, ui.selection, ui.explorer, ui.diagram, ui.certId, ui.circuitDetail, ui.testView, ui.moreView, ui.dockShut])
}
const mark = () => {
  const st = useStore.getState()
  left = { p: st.project, view: viewOf(st.ui) }
}
const touched = () => {
  const st = useStore.getState()
  return !left || st.project !== left.p || viewOf(st.ui) !== left.view
}

function stopTimer() {
  clearTimeout(timer)
  timer = undefined
  if (get().countdown) set({ countdown: 0 })
}

function schedule() {
  stopTimer()
  const t = get()
  if (!t.on || !t.playing || t.busy || t.menu || t.leaving) return
  if (t.step >= STEPS.length - 1) {
    set({ playing: false })
    return
  }
  const ms = dwell(STEPS[t.step]) / t.speed
  set({ countdown: ms, tick: t.tick + 1 })
  timer = setTimeout(() => void next(), ms)
}

/** Put the job on screen as it stands at the start of a step, every earlier step made. */
async function rebuild(i: number) {
  const st = useStore.getState()
  const r = replay(i, st.settings)
  ctx = r.c
  if (st.project?.id === DEMO_ID) {
    useStore.setState((s) => ({ project: migrate(r.p), past: [], future: [], dirty: true, ui: { ...s.ui, ...r.ui, screen: 'project' } }))
    void useStore.getState().save()
  } else {
    if (st.index.some((m) => m.id === DEMO_ID)) await st.deleteProject(DEMO_ID)
    await useStore.getState().importProject(r.p)
    useStore.getState().setUi(r.ui)
  }
}

async function enter(i: number, how: 'forward' | 'jump') {
  const my = ++token
  stopTimer()
  const step = STEPS[i]
  set({ step: i, busy: true, ring: undefined })
  if (how === 'jump' || !ctx) {
    await rebuild(i)
    if (my !== token) return
  }
  const c = ctx!
  const st = () => useStore.getState()
  const p0 = st().project
  if (!p0) return
  st().setUi(patchOf(step.ui, c, p0))
  refit()
  set({ ring: sel(step.at, c) })
  if (step.run) {
    await wait(LEAD / get().speed)
    if (my !== token) return
    st().mutate((d) => step.run!(d, c))
  }
  const p1 = st().project
  if (!p1) return
  const after: Partial<UI> = { ...patchOf(step.after, c, p1) }
  if (step.fit || (small() && Object.keys(after).length)) after.fitNonce = Date.now()
  if (step.shot) after.shot = { ...step.shot, nonce: Date.now() }
  if (Object.keys(after).length) st().setUi(after)
  if (step.go) {
    st().goTo(step.go(c), true)
    st().select(null)
  }
  set({ busy: false, ring: sel(step.then ?? step.at, c) })
  // the view has to settle (a 3D view to open, a level to change) before what it reports is taken as the demo's own doing
  await wait(60)
  if (my !== token) return
  mark()
  schedule()
}

/** Open the list of sections — from anywhere, whether or not the demo is running. */
export function openTourMenu() {
  stopTimer()
  set({ menu: true })
}

export function closeTourMenu() {
  set({ menu: false })
  // the first time the list is seen counts as having been offered the demo
  const st = useStore.getState()
  if (!st.settings.welcomed) st.setSettings((s) => void (s.welcomed = true))
  schedule()
}

/** Start the demo at a section (the first, for the whole thing). */
export async function startTour(section = 0) {
  const st = useStore.getState()
  if (!st.settings.welcomed) st.setSettings((s) => void (s.welcomed = true))
  if (!get().on) origin = st.project && st.project.id !== DEMO_ID ? st.project.id : undefined
  set({ on: true, menu: false, leaving: false, playing: true })
  await enter(SECTION_START[Math.max(0, Math.min(SECTION_START.length - 1, section))] ?? 0, 'jump')
}

export async function next() {
  const t = get()
  if (!t.on || t.busy) return
  if (t.step >= STEPS.length - 1) return
  // carry straight on, unless the job or the screen has been changed by hand since: then build it afresh
  await enter(t.step + 1, touched() ? 'jump' : 'forward')
}

export async function prev() {
  const t = get()
  if (!t.on || t.busy) return
  await enter(Math.max(0, t.step - 1), 'jump')
}

export function pauseTour() {
  if (!get().playing) return
  set({ playing: false })
  stopTimer()
}

export function playTour() {
  const t = get()
  if (!t.on) return
  set({ playing: true })
  if (t.busy) return
  if (t.step >= STEPS.length - 1) void enter(0, 'jump')
  else if (touched()) void enter(t.step, 'jump')
  else schedule()
}

export function cycleSpeed() {
  const t = get()
  set({ speed: SPEEDS[(SPEEDS.indexOf(t.speed) + 1) % SPEEDS.length] })
  if (t.playing && !t.busy) schedule()
}

/** The way out: ask what to do with the demo house. */
export function askLeave() {
  stopTimer()
  set({ leaving: true })
}

export function cancelLeave() {
  set({ leaving: false })
  schedule()
}

/** Whether there is a job of the user's own to go back to. */
export const hasOrigin = () => !!origin && useStore.getState().index.some((m) => m.id === origin)

/**
 * Stop the demo. `keep` leaves the user in the demo house as a job of their
 * own; otherwise it is put away and they go back to where they were.
 */
export async function leaveTour(keep: boolean) {
  token++
  stopTimer()
  set({ on: false, menu: false, leaving: false, playing: false, busy: false, ring: undefined })
  ctx = undefined
  left = undefined
  const st = useStore.getState()
  if (keep) {
    // tidy the screen: no half-open tool, the plan of the ground floor
    if (st.project?.id === DEMO_ID) st.setUi({ tool: 'select', selection: null, panel: 'none', explorer: false, diagram: false, solo: undefined, target: undefined, certId: undefined, circuitDetail: undefined })
    return
  }
  const back = hasOrigin() ? origin : undefined
  origin = undefined
  if (st.index.some((m) => m.id === DEMO_ID) || st.project?.id === DEMO_ID) await st.deleteProject(DEMO_ID)
  if (back) await useStore.getState().openProject(back)
}

if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __tour?: unknown }).__tour = { useTour, startTour, next, prev, pauseTour, playTour, leaveTour }
