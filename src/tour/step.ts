// What a demo is made of. A show is a list of sections, each a list of steps: what to say, what to point at, which
// tool to pick up, the change to make, the buttons to press. They are plain data, so the same list plays on the
// screen, builds what is on it afresh at any step, and is run by a test.

import { produce } from 'immer'
import { settleAttics } from '../model/attic'
import { keepRegister } from '../model/site'
import type { Role } from '../account/state'
import type { UI } from '../model/store'
import type { ID, Project, Settings } from '../model/types'
import type { Hand } from './hand'

/** Comes between things to point at, any of which will do, the best of them first. */
export const OR = ' || '

/** What the steps remember from one to the next: the ids of what they have made. */
export interface Ctx {
  id: Record<string, ID>
  settings: Settings
}

export type UiPatch = Partial<UI> | ((c: Ctx, p: Project) => Partial<UI>)
export type Sel = string | ((c: Ctx) => string)

export interface Step {
  /** What is being done, in a few words. */
  title: string
  /** One or two plain sentences about it. */
  say: string
  /** What to point at while it is explained: a CSS selector. */
  at?: Sel
  /** What to point at once it has been done — usually the thing just made. */
  then?: Sel
  /** How the screen is set before the change: the tool picked up, the storey shown. */
  ui?: UiPatch
  /** The change to the job. */
  run?: (p: Project, c: Ctx) => void
  /** Something kept in Settings that the step needs, put in for as long as the demo is on. */
  settings?: (s: Settings, p: Project) => void
  /** Buttons pressed and words typed on the page itself. */
  act?: (h: Hand, c: Ctx) => Promise<void>
  /** How the screen is set after the change. */
  after?: UiPatch
  /** The page is drawn afresh with that: a window that it has open by itself goes. */
  anew?: boolean
  /** Fit the plan to the screen once the change is made. */
  fit?: boolean
  /** Where to put the 3D camera, in scene metres (x across, y up, z down the plan); when walking, where to stand and what to look at. */
  shot?: { from: [number, number, number]; to: [number, number, number] }
  /** Walk to something. */
  go?: (c: Ctx) => { t: 'room' | 'stair' | 'point' | 'board'; id: ID }
}

/** The pages of the app that a section is about, to be offered when the demos are opened from one of them. */
export type PageKey = `screen:${UI['screen']}` | `tab:${UI['tab']}` | `more:${string}`

export interface Section {
  id: string
  title: string
  blurb: string
  steps: Step[]
  pages?: PageKey[]
  /** For a demo of the pages: what is there when the section starts, and the page it opens on. */
  set?: () => Promise<Partial<UI> | void>
}

/** A step, and which section it is in. */
export type Placed = Step & { section: number }

/** What somebody is here as. `staff`: an engineer in a company that is somebody else’s. */
export type As = Role | 'staff'

export type ShowId = 'quick' | 'job' | 'office' | 'boss' | 'customer'

export interface Show {
  id: ShowId
  title: string
  /** What it shows, for the list of them. */
  blurb: string
  sections: Section[]
  /** Every step in order. */
  steps: Placed[]
  /** The first step of each section. */
  starts: number[]
  /**
   * One job, built from nothing a step at a time: what it starts from. Without it, each section sets its own
   * scene and the steps press the real buttons.
   */
  fresh?: (settings: Settings) => { p: Project; c: Ctx }
  /** What is fetched before it starts: the library, where there is furniture in it. */
  needs?: () => Promise<unknown>
  /** What the job is called if it is kept. */
  keptAs?: string
  /** Who is signed in while it plays, where there are accounts. Without it, somebody like whoever is watching. */
  as?: As
}

export function makeShow(x: Omit<Show, 'steps' | 'starts'>): Show {
  const steps = x.sections.flatMap((s, i) => s.steps.map((st) => ({ ...st, section: i })))
  return { ...x, steps, starts: x.sections.map((_, i) => steps.findIndex((s) => s.section === i)) }
}

export const T = (id: string) => `[data-tour="${id}"]`
/** A button, by what it says. `within`: on this line, card or sheet only. */
export const B = (words: string, within = '') => `${within} button{${words}}`.trim()
/** The box under a label. */
export const box = (label: string, within = '.modal') => `${within} .field{${label}} input || ${within} .field{${label}} textarea`
/** The first of these that can be seen: on a phone some things are inside others. */
export const first = (...s: string[]) => s.join(OR)
/** What a step is called, ready to have its words put after it. */
export const titled = (s: Pick<Step, 'title'>) => (/[?!.]$/.test(s.title) ? s.title : `${s.title}.`)
/** A section of the job. The ones a phone has no room for are under More. */
export const nav = (id: string) => first(T(`nav-${id}`), T('nav-more'))

/** A clean screen: no tool half used, nothing open over it. */
export const CLEAR: Partial<UI> = {
  screen: 'project',
  tab: 'model',
  mode: '2d',
  face: 'plan',
  pickWall: false,
  elev: undefined,
  tool: 'select',
  placeLib: undefined,
  placeTints: undefined,
  placePart: undefined,
  conservatory: undefined,
  panel: 'none',
  finishing: undefined,
  explorer: false,
  diagram: false,
  selection: null,
  labelRoom: undefined,
  certId: undefined,
  // what is pointed at is on the form itself
  certQuick: undefined,
  certAt: undefined,
  certStart: undefined,
  thingId: undefined,
  lesson: undefined,
  slide: undefined,
  circuitDetail: undefined,
  supplySheet: undefined,
  assetId: undefined,
  assetBuilding: undefined,
  pat: undefined,
  solo: undefined,
  hidden: {},
  highlightCables: [],
  target: undefined,
  pickGroup: undefined,
  askOutside: undefined,
  cableDraft: undefined,
  chainFrom: undefined,
  autoWire: true,
  dockShut: false,
  dockGroup: undefined,
  ghost: false,
  testView: 'schedule',
  guideBoard: undefined,
  moreView: 'project',
  joistSide: 'floor',
  operate: false,
  opAt: undefined,
  sw: {},
  off: {},
  day: false,
  labId: undefined,
  findQuery: undefined,
  findFocus: false,
  noteId: undefined,
  noteShow: undefined,
  noteDraft: undefined,
  from: undefined,
  explainId: undefined,
  explaining: undefined,
  through: undefined,
  lighting: undefined,
  legFrom: undefined,
  only: undefined,
  focus: undefined,
}

export const resolve = (u: UiPatch | undefined, c: Ctx, p: Project): Partial<UI> => (typeof u === 'function' ? u(c, p) : (u ?? {}))

/**
 * The job as it stands when step `upTo` is about to start — every earlier step made — with how the screen had been
 * left. Nothing here touches the app.
 */
export function replay(show: Show, upTo: number, settings: Settings): { p: Project; c: Ctx; ui: Partial<UI> } {
  const { p: start, c } = show.fresh!(settings)
  let p = start
  let ui: Partial<UI> = {}
  for (const s of show.steps.slice(0, Math.max(0, upTo))) {
    ui = { ...ui, ...resolve(s.ui, c, p) }
    // as each change is made in the app: the attic is there, under the roof, for the steps that put windows in it
    if (s.run) p = settleAttics(produce(p, (d) => s.run!(d, c)), p)
    ui = { ...ui, ...resolve(s.after, c, p) }
  }
  return { p: produce(p, (d) => keepRegister(d)), c, ui }
}

/** How long a step is left on screen for reading, in milliseconds. */
export const dwell = (s: Step) => Math.max(3600, Math.min(9500, 1700 + s.say.length * 44))

const watch = (steps: Step[]) => steps.reduce((a, s) => a + dwell(s) + (s.act ? 3200 : s.run ? 900 : 0), 0)

/** Roughly how long a run of steps takes to watch, in minutes. */
export const minutes = (steps: Step[]) => Math.max(1, Math.round(watch(steps) / 60000))

/** The same in words, for a short run: "40 sec", "1 min", "1½ min". */
export function howLong(steps: Step[]): string {
  const sec = watch(steps) / 1000
  if (sec < 52) return `${Math.max(10, Math.round(sec / 10) * 10)} sec`
  const halves = Math.round(sec / 30)
  return `${Math.floor(halves / 2) || ''}${halves % 2 ? '½' : ''} min`
}
