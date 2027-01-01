// Playing a demo: one step at a time, on a table of its own with everything of the person's put by. Whatever is on
// the table is built afresh whenever a section is jumped to, a step is gone back to, or somebody has had a go.

import { defaultLayers, isAside, migrate, stepAside, useStore, type Aside, type UI } from '../model/store'
import { uid } from '../model/ops'
import type { Project } from '../model/types'
import { storage, type KV } from '../platform/storage'
import { useAccount } from '../account/state'
import { PHONE } from '../ui/kit'
import { hush, makeHand, pointTo, pressDown, seen, speak, Stopped } from './hand'
import { keptName } from './house'
import { readMark, writeMark, type Mark } from './mark'
import { findShow, showsFor } from './shows'
import { useTour } from './state'
import { CLEAR, dwell, replay, resolve, titled, type Ctx, type PageKey, type Placed, type Show, type ShowId, type Step } from './step'
import { hereAs, makeWorld, type World } from './world'

/** Whether a step points at the tabs of the app. */
export const aboutNav = (s: Step) => [s.at, s.then].some((x) => typeof x === 'string' && (x.includes('.nav') || x.includes('"nav-')))

/** Whether a step is about the panel of the selected item, or the menu of furniture. */
const aboutPanel = (s: Step) => [s.at, s.then].some((x) => typeof x === 'string' && (x.includes('.inspector') || x.includes('.things')))

const set = useTour.setState
const get = useTour.getState

let show: Show | undefined
let ctx: Ctx | undefined
/** What the person's things were put by with, and how to get back to them. */
let table: Aside | undefined
let world: World | undefined
/** Where their own things are kept, for how far they have got. */
let theirs: KV | undefined
/** Any wait in progress belongs to this run of a step; a newer one cancels it. */
let token = 0
let timer: ReturnType<typeof setTimeout> | undefined
/** The job and the screen as the demo last left them: anything different means the user has had a go. */
let left: { p: Project | null; view: string } | undefined
/** Something was pressed while it was stopped, on a page that keeps what it shows to itself. */
let handled = false

export const LEAD = 950

const sel = (s: Step['at'], c: Ctx | undefined) => (typeof s === 'function' ? (c ? s(c) : undefined) : s)
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const onPage = () => typeof document !== 'undefined'

/** The demo that is playing. */
export const current = (): Show | undefined => show

/** A phone, upright or on its side: the tools, the tray and the panels lie over a good part of the drawing. */
const small = () => typeof window !== 'undefined' && !!window.matchMedia && (window.matchMedia(PHONE).matches || window.matchMedia('(max-height: 520px)').matches)

/** The tool that was put away for what it has done to be seen: with the words of a demo over it as well, a phone has not the height for the tools, the tray and the drawing. It is taken up again for the next step. */
let putAway: UI['tool'] | undefined

/** On a phone what lies over the drawing changes from step to step, so the drawing is fitted again into what is left clear. */
function refit() {
  const st = useStore.getState()
  if (small() && st.project && st.ui.mode === '2d' && st.ui.tab === 'model') st.setUi({ fitNonce: Date.now() })
}

/** The parts of the screen's state that a step relies on. */
function viewOf(ui: UI): string {
  return JSON.stringify([
    ...[ui.screen, ui.tab, ui.mode, ui.tool, ui.buildingId, ui.levelId, ui.face, ui.elev, ui.panel, ui.selection, ui.explorer, ui.diagram, ui.certId, ui.circuitDetail, ui.testView, ui.moreView, ui.pricePage, ui.paperId, ui.labId, ui.dockShut],
    // what is shown and what is hidden, how items are wired as they go in, and the switches
    ...[ui.layers, ui.hidden, ui.solo, ui.autoWire, ui.operate, ui.sw, ui.off, ui.day, ui.viewAs],
  ])
}
const mark = () => {
  const st = useStore.getState()
  left = { p: st.project, view: viewOf(st.ui) }
  handled = false
}
const touched = () => {
  const st = useStore.getState()
  return !left || handled || st.project !== left.p || viewOf(st.ui) !== left.view
}
/** Whether somebody has had a go since the demo last did anything. */
export const hadAGo = () => !!left && touched()

/** Write down how far it has got. */
function note(done?: boolean) {
  if (!theirs || !show) return
  const { step } = get()
  if (done && !get().seen.includes(show.id)) set({ seen: [...get().seen, show.id] })
  void writeMark(theirs, { ...(done || !step ? {} : { show: show.id, step }), seen: get().seen })
}

function stopTimer() {
  clearTimeout(timer)
  timer = undefined
  if (get().countdown) set({ countdown: 0 })
}

/** Leave the step up for long enough to be read, or to be read out, and then go on. */
function schedule(said?: Promise<void>) {
  stopTimer()
  const t = get()
  if (!show || !t.on || !t.playing || t.busy || t.menu || t.leaving) return
  const ms = dwell(show.steps[t.step]) / t.speed
  const last = t.step >= show.steps.length - 1
  if (last && !said) return set({ playing: false })
  set({ countdown: ms, tick: t.tick + 1 })
  const my = token
  timer = setTimeout(() => {
    void (said ?? Promise.resolve()).then(() => {
      if (my !== token || !get().playing) return
      if (last) set({ playing: false, countdown: 0 })
      else void next()
    })
  }, ms)
}

/** Put what the demo is played on back as it stands at the start of a step, every earlier step made. */
async function rebuild(i: number, my: number) {
  const s = show!
  if (s.fresh) {
    const r = replay(s, i, useStore.getState().settings)
    ctx = r.c
    if (useStore.getState().project?.id === r.p.id && !useStore.getState().own) {
      useStore.setState((x) => ({ project: migrate(r.p), past: [], future: [], undone: [], dirty: true, ui: { ...x.ui, ...r.ui, screen: 'project' } }))
    } else {
      table!.clear(true)
      await world!.reset(s.as, true)
      await useStore.getState().importProject(r.p)
      useStore.getState().setUi(r.ui)
    }
    const needs = s.steps.slice(0, i).filter((x) => x.settings)
    if (needs.length) useStore.getState().setSettings((d) => needs.forEach((x) => x.settings!(d, r.p)))
    return
  }
  // the scene as it is when the section starts, and then what has been done in it since
  set({ setting: true })
  try {
    const at = s.steps[i].section
    table!.clear()
    await world!.reset(s.as, false)
    const ui = await s.sections[at].set?.()
    if (my !== token) return
    set({ pages: get().pages + 1 })
    ctx = { id: {}, settings: useStore.getState().settings }
    useStore.getState().setUi({ ...CLEAR, screen: 'home', ...ui })
    // the page is drawn afresh first: what is pressed on the one before it goes when that does
    if (onPage() && i > s.starts[at]) await wait(60)
    const quick = makeHand(true, () => 1, () => my !== token)
    for (let n = s.starts[at]; n < i; n++) {
      const step = s.steps[n]
      useStore.getState().setUi(resolve(step.ui, ctx, useStore.getState().project!))
      if (step.act && onPage()) await step.act(quick, ctx)
      useStore.getState().setUi(resolve(step.after, ctx, useStore.getState().project!))
    }
  } finally {
    set({ setting: false })
  }
}

async function enter(i: number, how: 'forward' | 'jump') {
  const my = ++token
  stopTimer()
  hush()
  const step = show!.steps[i]
  set({ step: i, busy: true, ring: undefined, folds: !aboutPanel(step) })
  try {
    // the scene of a new section is set for it
    await take(step, i, how === 'forward' && !show!.fresh && show!.starts.includes(i) ? 'jump' : how, my)
  } catch (e) {
    if (e instanceof Stopped || my !== token) return
    console.error(e)
    // never left with buttons that do nothing: the next step, or this one again, builds it all afresh
    left = undefined
    ctx = undefined
    set({ busy: false, playing: false })
    useStore.getState().toast('That step could not be shown. Try the next one, or choose a part.')
  }
}

/** Take the hand to what is being pointed at, once it is there. */
async function follow(at: string | undefined, my: number) {
  if (!onPage()) return
  if (!at) return pointTo(undefined)
  for (let n = 0; n < 8 && my === token; n++) {
    const el = seen(at)
    if (el) {
      const r = el.getBoundingClientRect()
      // something wide is pointed at where its words start, not in the middle of nothing
      return pointTo({ x: r.left + Math.min(r.width / 2, 120), y: r.top + Math.min(r.height / 2, 90) })
    }
    await wait(80)
  }
}

async function take(step: Placed, i: number, how: 'forward' | 'jump', my: number) {
  if (how === 'jump' || !ctx) {
    await rebuild(i, my)
    if (my !== token) return
    putAway = undefined
  }
  const c = ctx!
  const st = () => useStore.getState()
  const p0 = st().project
  if (show!.fresh && !p0) return
  // what the step before said is not left lying over what this one is about
  if (how === 'forward') useStore.setState({ said: undefined })
  // on to another page: nothing of the one before is left lying over it
  const to: Partial<UI> = { ...(putAway ? { dockGroup: undefined, tool: putAway } : {}), ...resolve(step.ui, c, p0!) }
  putAway = undefined
  if (to.screen || to.tab) world?.away()
  st().setUi(to)
  refit()
  const at = sel(step.at, c)
  set({ ring: at })
  const said = get().voice && get().playing ? speak(`${titled(step)} ${step.say}`, get().speed) : undefined
  void follow(at, my)
  if (step.run) {
    await wait(LEAD / get().speed)
    if (my !== token) return
    // something was changed, or taken back with Undo, in the moment before: it is built again rather than built on
    if (st().project !== p0 && how === 'forward') return take(step, i, 'jump', my)
    if (at) pressDown()
    if (step.settings) {
      st().setSettings((d) => step.settings!(d, st().project!))
      c.settings = st().settings
    }
    st().mutate((d) => step.run!(d, c))
  }
  if (step.act && onPage()) {
    // time to read what is about to be done
    await wait(Math.min(2400, dwell(step) / 3) / get().speed)
    if (my !== token) return
    await step.act(makeHand(false, () => get().speed, () => my !== token), c)
    set({ ring: undefined })
  }
  const p1 = st().project
  const after: Partial<UI> = { ...resolve(step.after, c, p1!) }
  if (p1 && step.run && small()) {
    const now = { ...st().ui, ...after }
    if (now.screen === 'project' && now.tab === 'model' && (now.tool !== 'select' || !!now.dockGroup)) putAway = now.tool
    if (putAway) {
      // the tray of items is taller than the tools are: it goes too, as it does when Done is pressed
      const away: Partial<UI> = { dockGroup: 'none', ...(putAway === 'point' || putAway === 'board' ? { tool: 'select' } : {}) }
      Object.assign(after, away)
      pointTo(undefined)
      // what is left comes down to where they were a moment after they go: the drawing is fitted into what is clear then
      st().setUi(away)
      await wait(60)
      if (my !== token) return
    }
  }
  if (p1 && (step.fit || (small() && Object.keys(after).length))) after.fitNonce = Date.now()
  if (step.shot) after.shot = { ...step.shot, nonce: Date.now() }
  if (step.anew) set({ pages: get().pages + 1 })
  if (Object.keys(after).length) st().setUi(after)
  if (step.go) {
    st().goTo(step.go(c), true)
    st().select(null)
  }
  const then = sel(step.then ?? step.at, c)
  set({ busy: false, ring: then })
  if (step.then || putAway) void follow(then, my)
  note(i === show!.steps.length - 1)
  // the view has to settle (a 3D view to open, a level to change) before what it reports is taken as the demo's own doing
  await wait(60)
  if (my !== token) return
  mark()
  schedule(said)
}

/** Which page of the app is showing, for a part of a demo that is about it. */
function pageNow(): PageKey {
  const { screen, tab, moreView } = useStore.getState().ui
  if (screen !== 'project') return `screen:${screen}`
  return tab === 'more' && moreView !== 'menu' && moreView !== 'project' ? `more:${moreView}` : `tab:${tab}`
}

/** Open the list of demos, whether or not one is running. */
export async function showMenu() {
  stopTimer()
  hush()
  if (get().on) return set({ menu: true })
  const had = await readMark(await storage())
  const role = whose()
  const shows = await showsFor(role)
  const there = had.show && shows.find((s) => s.id === had.show)
  set({ menu: true, role, page: pageNow(), seen: had.seen ?? [], last: there && had.step && had.step < there.steps.length ? { show: there.id, step: had.step } : undefined })
}

function welcomed() {
  // the first time the list is seen counts as having been offered the demos
  const st = useStore.getState()
  if (st.ready && !isAside() && !st.settings.welcomed) st.setSettings((s) => void (s.welcomed = true))
}

export function closeTourMenu() {
  set({ menu: false })
  welcomed()
  schedule()
}

/** What the person is here as, whoever is made up for the demo that is on. */
const whose = () => (get().on ? get().role : hereAs(useAccount.getState().me))

/** Start a demo at one of its sections (the first, for the whole thing). */
export async function startTour(id: ShowId, section = 0): Promise<void> {
  const s = await findShow(id, whose())
  await startAt(id, s.starts[Math.max(0, Math.min(s.starts.length - 1, section))])
}

/** Start a demo, or carry it on, at any step. */
export async function startAt(id: ShowId, step: number): Promise<void> {
  const s = await findShow(id, whose())
  await s.needs?.()
  const other = show?.id !== id
  // the bar goes up before anything else, so that a second tap cannot start a second demo
  token++
  hush()
  if (!get().on) {
    if (get().busy) return
    // there is one place to put their own things by, and it is taken: a demo that ended would bring back who they are, and not their jobs
    if (isAside()) return useStore.getState().toast('Stop trying first: demos play on your own account.', 5000)
    welcomed()
    set({ busy: true, menu: false })
    try {
      const kv = await storage()
      const had: Mark = await readMark(kv)
      const role = whose()
      world = await makeWorld()
      table = await stepAside(world.settled)
      theirs = kv
      set({ seen: had.seen ?? [], role })
    } catch (e) {
      console.error(e)
      // nothing of theirs has been moved, and it is their own account that is asked again
      world?.gone()
      world = table = undefined
      set({ busy: false, on: false })
      useStore.getState().toast(e instanceof Error && e.message.startsWith('Your ') ? e.message : 'The demo could not start just now. Try again in a moment.', 6000)
      return
    }
    listen(true)
  }
  if (other) {
    left = ctx = undefined
    table!.clear(!!s.fresh)
  }
  show = s
  set({ on: true, show: id, menu: false, leaving: false, playing: true, busy: true, step })
  await enter(step, 'jump')
}

export async function next() {
  const t = get()
  if (!show || !t.on || t.busy || t.step >= show.steps.length - 1) return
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
  hush()
  set({ playing: false })
  stopTimer()
}

export function playTour() {
  const t = get()
  if (!show || !t.on) return
  set({ playing: true })
  if (t.busy) return
  if (t.step >= show.steps.length - 1) void enter(0, 'jump')
  else if (touched()) void enter(t.step, 'jump')
  else schedule()
}

export function setSpeed(speed: number) {
  set({ speed })
  if (get().playing && !get().busy) schedule()
}
export function setVoice(voice: boolean) {
  set({ voice })
  if (!voice) return hush()
  // said now, so that the device knows it was asked for: some will not speak otherwise
  if (show && get().on) void speak(show.steps[get().step].say, get().speed)
  else void speak('The demo will be read out.', get().speed)
}

/** The way out. With something built that could be kept, that is asked about first. */
export function askLeave() {
  stopTimer()
  hush()
  if (!show?.keptAs || !canKeep()) return void leaveTour(false)
  set({ leaving: true })
}

export function cancelLeave() {
  set({ leaving: false })
  schedule()
}

/** Whether what has been built can go in with their own jobs: not for a customer, or somebody whose membership has stopped. */
export const canKeep = () => !!world?.canKeep && !!show?.keptAs && !!useStore.getState().project

/** Stop the demo, and put everything of theirs back as it was. `keep`: what it has built goes in with their jobs, and is opened. */
export async function leaveTour(keep: boolean): Promise<void> {
  token++
  stopTimer()
  hush()
  listen(false)
  pointTo(undefined)
  const as = show?.keptAs
  const st = useStore.getState()
  const house = keep && canKeep() ? (st.own ?? st.project) : undefined
  set({ menu: false, leaving: false, playing: false, busy: true, ring: undefined })
  try {
    // nothing on the screen first, then who they are, and only then what is theirs: whose jobs these are goes by who is signed in
    table?.clear()
    world?.gone()
    await table?.back()
    set({ pages: get().pages + 1 })
    if (house && as) {
      const name = house.name.startsWith('Guided demo') ? keptName(as, useStore.getState().index.map((m) => m.name)) : house.name
      // as from a file: the numbers on its papers are not given out again
      await useStore.getState().importProject({ ...house, id: uid(), name }, { pictures: {} })
      // a tidy screen: no half-open tool, everything on show, the plan of the ground floor
      const p = useStore.getState().project!
      const b = p.buildings.find((x) => !x.grounds) ?? p.buildings[0]
      const l = b?.levels.reduce((m, x) => (Math.abs(x.elevation) < Math.abs(m.elevation) ? x : m), b.levels[0])
      useStore.getState().setUi({ ...CLEAR, layers: { ...defaultLayers }, buildingId: b?.id ?? '', levelId: l?.id ?? '', fitNonce: Date.now() })
      useStore.getState().toast(`Kept in Builds as “${name}”. It is yours to change.`, 5000)
    }
  } catch (e) {
    console.error(e)
    useStore.getState().toast('The demo did not close as it should. Open the app again: your own builds are safe.', 8000)
  }
  show = undefined
  table = world = undefined
  ctx = left = undefined
  theirs = undefined
  set({ on: false, busy: false })
}

/** Told of anything pressed on the app itself while the demo is stopped. */
const pressed = (e: Event) => {
  if (!get().playing && !(e.target as Element | null)?.closest?.('.tourbar, .tour-own')) handled = true
}
function listen(yes: boolean) {
  if (!onPage()) return
  for (const what of ['pointerdown', 'keydown']) (yes ? document.addEventListener : document.removeEventListener).call(document, what, pressed, true)
}

if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __tour?: unknown }).__tour = { useTour, startTour, startAt, next, prev, pauseTour, playTour, leaveTour, showMenu, current, findShow, setSpeed }
