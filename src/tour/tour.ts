// Playing the guided demo: one step at a time on a job of its own, with the
// job rebuilt from scratch whenever a section is jumped to or a step gone back to.

import { PHONE } from '../ui/kit'
import { defaultLayers, migrate, useStore, type UI } from '../model/store'
import type { ID, Project } from '../model/types'
import { DEMO_ID, DEMO_NAME, demoJob, isDemos, makeTheirs, readMark, writeMark, type Mark } from './house'
import { CLEAR, SECTION_START, STEPS, dwell, patchOf, replay, type Ctx, type Step } from './script'
import { useTour } from './state'

/** Whether a step points at the tabs of the app. */
export const aboutNav = (s: Step) => [s.at, s.then].some((x) => typeof x === 'string' && (x.includes('.nav') || x.includes('"nav-')))

/** Whether a step is about the panel of the selected item. */
const aboutPanel = (s: Step) => [s.at, s.then].some((x) => typeof x === 'string' && x.includes('.inspector'))

const set = useTour.setState
const get = useTour.getState

let ctx: Ctx | undefined
/** The project that was open when the demo was started, to go back to, and what was on the screen. */
let origin: ID | undefined
let view: Partial<UI> | undefined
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
const small = () => typeof window !== 'undefined' && (window.matchMedia(PHONE).matches || window.matchMedia('(max-height: 520px)').matches)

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
/** Write down where the demo has got to, and that its house is still its own. */
function note() {
  const p = useStore.getState().project
  const step = get().step
  if (p?.id !== DEMO_ID) return
  // seen to the end: nothing left to carry on with
  void writeMark({ step: step >= STEPS.length - 1 ? 0 : step, updated: p.updated, origin, view })
}
/** What of the screen is worth going back to in the user's own job. */
function screenOf(ui: UI): Partial<UI> {
  const { tab, mode, buildingId, levelId, face, elev, testView, moreView, pricePage, certId, circuitDetail, assetId, activeCircuitId, layers, hidden, solo } = ui
  return { tab, mode, buildingId, levelId, face, elev, testView, moreView, pricePage, certId, circuitDetail, assetId, activeCircuitId, layers, hidden, solo }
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
  // given a name of its own while the demo was stopped: somebody wants to keep it
  if (demoJob() && demoJob()!.name !== DEMO_NAME) await setAside()
  const r = replay(i, st.settings)
  ctx = r.c
  if (useStore.getState().project?.id === DEMO_ID) {
    useStore.setState((s) => ({ project: migrate(r.p), past: [], future: [], dirty: true, ui: { ...s.ui, ...r.ui, screen: 'project' } }))
    note()
    void useStore.getState().save()
  } else {
    if (demoJob()) await st.deleteProject(DEMO_ID)
    await useStore.getState().importProject(r.p)
    useStore.getState().setUi(r.ui)
    note()
  }
}

/** Put a house somebody has kept out of the demo's way, as a job of its own, and say where it is. */
async function setAside() {
  const name = await makeTheirs()
  // no room for a second copy just now: better no demo than to build over theirs
  if (demoJob()) throw new Error('The house that is there could not be moved out of the way')
  if (name) useStore.getState().toast(`Your own demo house is safe: it is in Projects as “${name}”.`, 6000)
}

async function enter(i: number, how: 'forward' | 'jump') {
  const my = ++token
  stopTimer()
  const step = STEPS[i]
  set({ step: i, busy: true, ring: undefined, folds: !aboutPanel(step) })
  try {
    await take(step, i, how, my)
  } catch (e) {
    console.error(e)
    if (my !== token) return
    // never left with buttons that do nothing: the next step, or this one again, builds the house afresh
    left = undefined
    ctx = undefined
    set({ busy: false, playing: false })
    useStore.getState().toast('That step could not be shown. Try the next one, or pick a section.')
  }
}

async function take(step: Step, i: number, how: 'forward' | 'jump', my: number) {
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
  note()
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

/** Open the list of sections, whether or not the demo is running. */
export async function showMenu() {
  stopTimer()
  // somewhere to carry on from, left off another time
  const had = get().on ? undefined : await readMark()
  set({ menu: true, back: false, last: had?.step && had.step < STEPS.length ? had.step : undefined })
}

export function closeTourMenu() {
  set({ menu: false })
  // the first time the list is seen counts as having been offered the demo
  const st = useStore.getState()
  if (!st.settings.welcomed) st.setSettings((s) => void (s.welcomed = true))
  schedule()
}

/** Start the demo at a section (the first, for the whole thing). */
export const startTour = (section = 0) => startAt(SECTION_START[Math.max(0, Math.min(SECTION_START.length - 1, section))] ?? 0)

/** Start the demo, or carry it on, at any step. */
export async function startAt(step: number) {
  const st = useStore.getState()
  if (!st.settings.welcomed) st.setSettings((s) => void (s.welcomed = true))
  const fresh = !get().on
  // the bar goes up before anything else, so that a second tap cannot start a second demo
  token++
  set({ on: true, menu: false, back: false, leaving: false, playing: true, busy: true, step })
  if (fresh) {
    try {
      const had = await readMark()
      const job = demoJob()
      const own = job && isDemos(job, had)
      if (job && !own) await setAside()
      const open = useStore.getState().own ?? useStore.getState().project
      if (open && open.id !== DEMO_ID) {
        origin = open.id
        view = screenOf(useStore.getState().ui)
      } else {
        // carrying on after the app was closed: back to where that demo was started from
        origin = own ? had?.origin : undefined
        view = own ? had?.view : undefined
      }
    } catch (e) {
      console.error(e)
      set({ on: false, playing: false, busy: false })
      useStore.getState().toast('The demo could not start: there is no room to keep the demo house you already have. Make some room on this device and try again.', 7000)
      return
    }
  }
  await enter(step, 'jump')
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
  // still on while the house is seen to, so that nothing takes it for one left behind
  set({ on: true, menu: false, leaving: false, back: false, playing: false, busy: true, ring: undefined })
  ctx = undefined
  left = undefined
  const step = get().step
  try {
    // one with a new name is somebody's, whatever was pressed
    const theirs = keep || (demoJob()?.name ?? DEMO_NAME) !== DEMO_NAME
    const st = useStore.getState()
    const open = st.project?.id === DEMO_ID
    if (theirs) {
      const name = await makeTheirs()
      const p = useStore.getState().project
      if (keep && open && p) {
        // tidy the screen: no half-open tool, everything on show, the plan of the ground floor
        const b = p.buildings.find((x) => !x.grounds) ?? p.buildings[0]
        const l = b?.levels.reduce((m, x) => (Math.abs(x.elevation) < Math.abs(m.elevation) ? x : m), b.levels[0])
        useStore.getState().setUi({ ...CLEAR, layers: { ...defaultLayers }, buildingId: b?.id ?? '', levelId: l?.id ?? '', fitNonce: Date.now() })
      }
      if (name) useStore.getState().toast(`Kept in Projects as “${name}”. It is yours: the demo will not touch it.`, 5000)
    } else if (demoJob()) await st.deleteProject(DEMO_ID)
    // the demo can still be picked up from here another day; it builds a new house to do it
    await writeMark(step > 0 && step < STEPS.length - 1 ? { step } : undefined)
    const back = !keep && hasOrigin() ? origin : undefined
    if (back) {
      await useStore.getState().openProject(back)
      if (view && useStore.getState().project?.id === back) useStore.getState().setUi(view)
    }
  } catch (e) {
    console.error(e)
    useStore.getState().toast('The demo house could not be moved, so it has been left as it is in Projects.')
  }
  origin = undefined
  view = undefined
  set({ on: false, busy: false })
}

/**
 * The demo's house is on the screen with no demo running: the app was closed part-way. One the demo
 * left as it was is asked about; one that has been kept is simply made a job like any other.
 */
export async function cameBack() {
  if (looking) return
  looking = true
  try {
    const had: Mark | undefined = await readMark()
    const job = demoJob()
    if (!job || get().on || get().menu || get().back) return
    if (!isDemos(job, had)) {
      await makeTheirs(false)
      return
    }
    origin = had?.origin
    view = had?.view
    set({ back: true, step: Math.max(0, Math.min(STEPS.length - 1, had?.step ?? 0)), last: had?.step || undefined })
  } finally {
    looking = false
  }
}
let looking = false

if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __tour?: unknown }).__tour = { useTour, startTour, startAt, next, prev, pauseTour, playTour, leaveTour, showMenu }
