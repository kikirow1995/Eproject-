import { produce } from 'immer'
import { draftsForCopy } from '../certs/life'
import { highestAny } from '../certs/numbering'
import { settleAttics } from './attic'
import { create } from 'zustand'
import { onStorageProblem, requestPersistence, storage } from '../platform/storage'
import { buildDemo, buildSiteDemo } from './demo'
import { stairLayout, stairCount, stairRise } from '../geom/geom'
import type { Face, WallFace } from './faces'
import { deriveSwitching } from './lighting'
import { addBuilding, addLevel, newProject, nowIso, uid, upgradeStair } from './ops'
import { isOpen, keepNotes } from './notes'
import { overall } from './progress'
import { clientCopy, sharedBy, type ShareOpts } from './share'
import { ensureGrounds, groundsOf, keepRegister } from './site'
import type { CableSpec, GroundKind, ID, Leg, NodeRef, NoteKind, NoteOn, Project, ProjectMeta, RouteMode, Selection, Settings, Vec2 } from './types'

export type Tab = 'model' | 'circuits' | 'test' | 'certs' | 'assets' | 'progress' | 'notes' | 'more'
export type Mode = '2d' | '3d' | 'walk'
export type Tool = 'select' | 'wall' | 'room' | 'poly' | 'door' | 'window' | 'rooflight' | 'dormer' | 'stairs' | 'label' | 'board' | 'point' | 'asset' | 'connect' | 'measure' | 'obs' | 'site' | 'road' | 'ground'

export interface Layers {
  cables: boolean
  points: boolean
  labels: boolean
  assets: boolean
  obs: boolean
  ceilings: boolean
  xray: boolean
  dims: boolean
  allLevels: boolean
  /** Roofs, shown whenever the whole building is on show. */
  roof: boolean
  /** Sky and grass round the site in 3D, rather than a plain backdrop. */
  outside: boolean
  /** Joists: floor finishes and ceilings lifted in 3D, and joist lines on the plan. */
  structure: boolean
  /** Letters on the plan tying each switch to the lights it works. */
  switching: boolean
}

/** A cable part-way through being drawn with the Cable tool. */
export interface CableDraft {
  from: NodeRef
  /** The corners put down so far, in site plan coordinates, each with where the stretch arriving at it is run. */
  pts: { at: Vec2; leg: Leg | null }[]
  /** It carries on from an item the last cable has just been taken to. */
  joined?: boolean
  /** The loose end this was picked up from: it goes once the cable is finished, and stays if the drawing is given up. */
  tailId?: ID
}

export interface Target {
  t: 'room' | 'point' | 'board' | 'asset' | 'obs' | 'cable' | 'building' | 'stair' | 'level' | 'circuit' | 'ground' | 'road'
  id: ID
}

export interface UI {
  screen: 'home' | 'project' | 'settings' | 'tools' | 'library'
  tab: Tab
  mode: Mode
  buildingId: ID
  levelId: ID
  tool: Tool
  placeKind: string
  /** Items wire themselves onto the right circuit as they are placed. */
  autoWire: boolean
  /** Items picked from the full list lately, kept to hand in the tray. */
  recentKinds: string[]
  placeAsset: string
  selection: Selection
  activeCircuitId?: ID
  /** Node the next placed point is chained from, overriding the circuit tail. */
  chainFrom?: { t: 'b' | 'p'; id: ID }
  hidden: Record<ID, boolean>
  solo?: ID
  layers: Layers
  explorer: boolean
  panel: 'none' | 'circuits' | 'layers' | 'palette' | 'levels' | 'roof'
  diagram: boolean
  target?: Target
  /** Bumped to ask the 3D view to move the camera to `target`. */
  teleportNonce: number
  /** Highlighted cables (fault finder, point-to-point). */
  highlightCables: ID[]
  circuitDetail?: ID
  certId?: ID
  assetId?: ID
  /** `undo` puts a button on it that takes the change it speaks of back. */
  toast?: { text: string; id: number; undo?: boolean }
  /** Request the plan view to centre on a position. */
  focus?: { p: Vec2; nonce: number }
  ghost: boolean
  roomType: string
  /** Thickness for newly drawn walls, metres; 0 lets the app decide. */
  wallThickness: number
  /** Shape the stairs tool puts down. */
  stairShape?: 'straight' | 'l-left' | 'l-right' | 'u-left' | 'u-right'
  /** Room whose naming sheet is open. */
  labelRoom?: ID
  /** The set of lights being chosen for a switch: taps on the plan add and remove lights. */
  pickGroup?: ID
  /** A cable that has just been taken out of doors, to ask how it is run. */
  askOutside?: ID
  /** Which joists the plan shows: under this floor, or over this ceiling. */
  joistSide: 'floor' | 'ceiling'
  /** Where the next stretch drawn with the Cable tool is run. */
  cableRoute: RouteMode
  /** How high the next stretch is, when it is run in or on a wall, metres. Undefined: level with the item the cable starts at. */
  cableH?: number
  /** What the Cable tool puts in, where that is not simply the circuit's own cable: type, size, number of cores. */
  cablePen?: CableSpec
  /** The cable being drawn with the Cable tool. It is kept when the storey shown is changed, so a run can go from floor to floor. */
  cableDraft?: CableDraft
  /** Site tool: what a tap on open ground does. */
  /** What the Road tool draws next. */
  roadKind?: 'road' | 'path' | 'parking'
  /** What the Garden tool lays next, and the height it is laid at (unset: the usual height for that kind). */
  groundKind?: GroundKind
  groundLevel?: number
  /** The tool dock folded away to a single button. */
  dockShut?: boolean
  /** Which group of tools the dock is showing (phones). */
  dockGroup?: string
  /** Assets tab: show only this building's. */
  assetBuilding?: ID
  /** What the 2D view looks at: the plan, the ceiling, under the floor, or one wall square-on. */
  face: Face
  /** The wall being looked at. */
  elev?: WallFace
  /** Waiting for a tap on the plan to say which wall to look at. */
  pickWall?: boolean
  /** Bumped to ask the plan to fit everything on the screen again. */
  fitNonce?: number
  /** Asks the 3D view to put the camera somewhere: from outside looking at a place, or — walking — stood at one. Scene metres: x across, y up, z down the plan. */
  shot?: { from: [number, number, number]; to: [number, number, number]; nonce: number }
  /** Which page of the Test tab, and of the More tab, is showing. */
  testView?: 'schedule' | 'points' | 'legs' | 'p2p' | 'faults'
  moreView?: 'menu' | 'project' | 'obs' | 'materials' | 'data' | 'share'
  /** What Find opens with: words already typed, and whether the keyboard comes up straight away. */
  findQuery?: string
  findFocus?: boolean
  /** The note being looked at on the Notes screen, and a new one being written about something. */
  noteId?: ID
  noteDraft?: { on: { t: NoteOn; id?: ID }; kind?: NoteKind }
  /** Looking at the job as the client will: nothing can be changed. */
  viewAs?: boolean
  /** Switches are worked rather than selected: tap one and see what comes on. */
  operate?: boolean
  /** What was tapped last while operating, whose switches are to hand. */
  opAt?: { t: 'point' | 'board'; id: ID }
  /** While operating in 3D: daylight, in place of the dark that shows what the lights do. */
  day?: boolean
  /** Switch positions while operating, keyed by set and switch; and circuits switched off at the board. */
  sw?: Record<string, boolean>
  off?: Record<ID, boolean>
  /** The working diagram open in the circuit builder. */
  labId?: ID
}

export const defaultLayers: Layers = { cables: true, points: true, labels: true, assets: true, obs: true, ceilings: true, xray: false, dims: true, allLevels: false, roof: true, outside: true, structure: false, switching: true }

export const defaultSettings = (): Settings => ({
  company: { name: '', address: '', postcode: '', phone: '', email: '', website: '', scheme: '', registration: '', logo: '' },
  engineers: [],
  instruments: { mft: '', continuity: '', insulation: '', loop: '', rcd: '', electrode: '' },
  theme: 'dark',
  certSeq: 1,
  welcomed: false,
})

const HISTORY = 80

interface State {
  ready: boolean
  storageKind: string
  index: ProjectMeta[]
  project: Project | null
  /** The job itself, put by while it is looked at as the client will see it. */
  own: Project | null
  past: Project[]
  future: Project[]
  coalesceKey?: string
  coalesceAt: number
  settings: Settings
  ui: UI
  dirty: boolean
  init(): Promise<void>
  /** `demo` opens an example instead of an empty job; `kind` says whether a new job is one building or a site. */
  createProject(name: string, demo?: boolean | 'site', kind?: 'house' | 'site'): Promise<void>
  importProject(p: Project): Promise<void>
  /** Take in the read-only copies from a client's file: one build, or several. */
  importShared(list: Project[]): Promise<void>
  /** Bring back builds from a backup file. A build already here is replaced only by a newer copy. Company details fill only what is blank. */
  restoreBackup(list: Project[], settings?: Settings): Promise<{ added: number; replaced: number; kept: number }>
  /** Look at the open job the way the client will: the copy they would be sent, which cannot be changed. */
  viewAsClient(on: boolean, opts?: ShareOpts): Promise<void>
  openProject(id: ID): Promise<void>
  closeProject(): Promise<void>
  deleteProject(id: ID): Promise<void>
  duplicateProject(id: ID): Promise<void>
  /** Apply a change to the open project with undo support. */
  mutate(fn: (p: Project) => void, coalesce?: string): void
  undo(): void
  redo(): void
  setUi(patch: Partial<UI>): void
  setLayers(patch: Partial<Layers>): void
  setSettings(fn: (s: Settings) => void): void
  toast(text: string, ms?: number): void
  /** Say what has just been done, with a button to take it back. */
  toastUndo(text: string): void
  select(sel: Selection): void
  /** Focus a target in the model view; `walk` drops into the 3D walk-through beside it. */
  goTo(target: Target, walk?: boolean): void
  save(): Promise<void>
}

function metaOf(p: Project): ProjectMeta {
  return {
    id: p.id,
    name: p.name,
    ref: p.ref,
    siteAddress: p.siteAddress,
    clientName: p.client.name,
    updated: p.updated,
    counts: { buildings: p.buildings.filter((b) => !b.grounds).length, circuits: p.circuits.length, points: p.points.length, certificates: p.certificates.length },
    kind: p.kind,
    progress: p.progress?.stages.length ? Math.round(overall(p.progress)) : undefined,
    open: (p.notebook ?? []).filter(isOpen).length || undefined,
    sharedBy: p.shared ? p.shared.by.name || 'Your electrician' : undefined,
  }
}

/** A copy handed to a client, or the job looked at the way the client will see it: nothing in it can be changed. */
export const readOnly = (s: { project: Project | null; ui: { viewAs?: boolean } }): boolean => !!s.project?.shared || !!s.ui.viewAs

const baseUi = (): UI => ({
  screen: 'home',
  tab: 'model',
  mode: '2d',
  buildingId: '',
  levelId: '',
  tool: 'select',
  placeKind: 'socket2',
  autoWire: true,
  recentKinds: [],
  placeAsset: 'other',
  selection: null,
  hidden: {},
  layers: { ...defaultLayers },
  joistSide: 'floor',
  cableRoute: 'auto',
  face: 'plan',
  explorer: false,
  panel: 'none',
  diagram: false,
  teleportNonce: 0,
  highlightCables: [],
  ghost: false,
  roomType: 'other',
  wallThickness: 0,
})

/**
 * The screen after the job has changed under it: nothing is left pointing at
 * something that has gone — a circuit shown on its own that has been deleted
 * would leave the plan bare, and a half-drawn cable needs the item it starts at.
 */
function keepUi(ui: UI, p: Project): UI {
  const circuit = (id?: ID) => !id || p.circuits.some((c) => c.id === id)
  const node = (n?: NodeRef) => !n || (n.t === 'b' ? p.boards : p.points).some((x) => x.id === n.id)
  const out: Partial<UI> = {}
  if (!circuit(ui.solo)) out.solo = undefined
  // the button on a message takes back the last change: once there has been another, it is not for that one
  if (ui.toast?.undo) out.toast = undefined
  if (!circuit(ui.activeCircuitId)) out.activeCircuitId = undefined
  if (!circuit(ui.circuitDetail)) out.circuitDetail = undefined
  if (!node(ui.chainFrom)) out.chainFrom = undefined
  if (ui.cableDraft && (!node(ui.cableDraft.from) || (ui.cableDraft.tailId && !p.tails?.some((t) => t.id === ui.cableDraft!.tailId)))) out.cableDraft = undefined
  if (ui.pickGroup && !p.switching.some((g) => g.id === ui.pickGroup)) out.pickGroup = undefined
  if (ui.opAt && !(ui.opAt.t === 'board' ? p.boards : p.points).some((x) => x.id === ui.opAt!.id)) out.opAt = undefined
  if (ui.askOutside && !p.cables.some((k) => k.id === ui.askOutside)) out.askOutside = undefined
  if (ui.certId && !p.certificates.some((c) => c.id === ui.certId)) out.certId = undefined
  if (ui.highlightCables.length && !ui.highlightCables.every((id) => p.cables.some((k) => k.id === id))) out.highlightCables = ui.highlightCables.filter((id) => p.cables.some((k) => k.id === id))
  const b = p.buildings.find((x) => x.id === ui.buildingId)
  if (!b?.levels.some((l) => l.id === ui.levelId)) {
    const home = b ?? p.buildings[0]
    if (home) {
      out.buildingId = home.id
      out.levelId = home.levels[0]?.id ?? ''
    }
  }
  return Object.keys(out).length ? { ...ui, ...out } : ui
}

/**
 * Whether an edit left everything as it was. Whatever was not touched is the
 * very same object, so only what was touched is looked into.
 */
function unchanged(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  const keys = Object.keys(x)
  if (keys.length !== Object.keys(y).length) return false
  return keys.every((k) => k in y && unchanged(x[k], y[k]))
}

let saveTimer: ReturnType<typeof setTimeout> | undefined
/** Asked once a visit for the browser to keep what is saved, even when the phone runs short of space. */
let persistAsked = false
/** A save that failed has been told about: say it once, not at every retry. */
let lastStorageWarning = 0
let lastLockNote = 0

/** Bring older saved projects up to the current shape. */
export function migrate(p: Project): Project {
  return settleAttics(upgrade(p))
}

function upgrade(p: Project): Project {
  return produce(p, (d) => {
    d.assets ??= []
    d.observations ??= []
    d.certificates ??= []
    d.cables ??= []
    d.slackPct ??= 10
    d.buildings ??= []
    // A project always has somewhere to draw.
    if (!d.buildings.length) addBuilding(d, 'Main building')
    for (const b of d.buildings) {
      b.levels ??= []
      if (!b.levels.length) addLevel(d, b.id)
    }
    for (const b of d.buildings)
      for (const l of b.levels) {
        l.walls ??= []
        l.stairs ??= []
        // stairs from before they could turn
        l.stairs = l.stairs.map((st) => (Array.isArray(st.turns) ? st : upgradeStair(st as unknown as Record<string, unknown>, stairRise(b, l))))
      }
    for (const c of d.circuits) {
      c.test ??= {}
      c.route ??= 'auto'
      // burying is now a choice for the part of a run that is out of doors
      if ((c.route as string) === 'buried') c.route = 'auto'
    }
    for (const k of d.cables) {
      k.via ??= []
      if ((k.route as string) === 'buried') {
        k.route = 'auto'
        k.outside ??= 'buried'
      }
      // waypoints from before routes could be drawn by hand were stops on a hand-made route
      if (k.via.length && k.manual === undefined) k.manual = true
    }
    // a stub with no run to it, left at an item that has its cable: there was never anything to carry on
    if (d.tails?.length) d.tails = d.tails.filter((t) => t.pts.length || (t.end && t.end.in !== 'wall' && !d.cables.some((k) => k.a.id === t.from.id || k.b.id === t.from.id)))
    // which switch works which light, for projects from before that was recorded
    if (!Array.isArray(d.switching)) deriveSwitching(d)
    for (const pt of d.points) {
      pt.test ??= {}
      pt.photoIds ??= []
    }
    for (const a of d.assets) {
      a.pat ??= []
      a.photoIds ??= []
    }
    // a site always has its open ground to put roads and columns on
    if (d.kind === 'site') ensureGrounds(d)
    if (d.progress) {
      d.progress.stages ??= []
      d.progress.days ??= []
    }
    d.notebook ??= []
    d.schematics ??= []
    for (const n of d.notebook) n.on ??= { t: 'job' }
    keepRegister(d)
  })
}

/** Put a project on screen. */
function show(p: Project) {
  const b = p.buildings[0]
  useStore.setState({
    project: p,
    past: [],
    future: [],
    dirty: false,
    // a site opens on the whole site, a house on its ground floor
    ui: { ...baseUi(), screen: 'project', buildingId: b?.id ?? '', levelId: b?.levels[0]?.id ?? '', activeCircuitId: undefined, tool: p.kind === 'site' && !p.shared ? 'site' : 'select' },
  })
}

/** Back from the client's view to the job itself. */
function leaveClientView() {
  const own = useStore.getState().own
  if (own) useStore.setState((s) => ({ project: own, own: null, ui: { ...s.ui, viewAs: false } }))
}

export const useStore = create<State>((set, get) => ({
  ready: false,
  storageKind: '',
  index: [],
  project: null,
  own: null,
  past: [],
  future: [],
  coalesceAt: 0,
  settings: defaultSettings(),
  ui: baseUi(),
  dirty: false,

  async init() {
    onStorageProblem(() => {
      const now = Date.now()
      if (now - lastStorageWarning < 30000) return
      lastStorageWarning = now
      get().toast('Could not save to this device just now. Your work stays while this page is open, and the app keeps trying. To be safe, download a backup from More › Data.', 8000)
    }, () => get().toast('Saved'))
    const kv = await storage()
    let index: ProjectMeta[] = []
    let saved: Settings | undefined
    let last: ID | undefined
    try {
      index = (await kv.get<ProjectMeta[]>('index')) ?? []
      saved = await kv.get<Settings>('settings')
      last = await kv.get<ID>('last')
    } catch {
      // What is stored cannot be read. Run from memory and leave it untouched.
      kv.giveUp?.()
      index = []
      saved = undefined
      last = undefined
      setTimeout(() => get().toast('Saved projects could not be read on this device, so nothing will be kept after you leave. Reload the page to try again.', 9000), 300)
    }
    const settings = { ...defaultSettings(), ...(saved ?? {}) }
    settings.company = { ...defaultSettings().company, ...(saved?.company ?? {}) }
    settings.instruments = { ...defaultSettings().instruments, ...(saved?.instruments ?? {}) }
    set({ ready: true, index, settings, storageKind: kv.kind })
    document.documentElement.dataset.theme = settings.theme
    if (last && index.some((m) => m.id === last)) await get().openProject(last)
  },

  async createProject(name, demo, kind) {
    const p = demo === 'site' ? buildSiteDemo() : demo ? buildDemo() : newProject(name || 'Untitled project')
    if (demo && name) p.name = name
    if (!demo && kind === 'site') {
      p.kind = 'site'
      p.premises = 'commercial'
      p.buildings[0].name = 'Building 1'
      ensureGrounds(p)
    }
    await get().importProject(p)
  },

  async importProject(p) {
    await get().save()
    leaveClientView()
    const proj = migrate({ ...p, id: get().index.some((m) => m.id === p.id) ? uid() : p.id })
    const index = [metaOf(proj), ...get().index.filter((m) => m.id !== proj.id)]
    // Show it straight away; writing it to the device must never hold the screen up.
    set({ index })
    show(proj)
    const kv = await storage()
    await kv.set(`project:${proj.id}`, proj)
    await kv.set('index', index)
    await kv.set('last', proj.id)
  },

  async restoreBackup(list, settings) {
    await get().save()
    leaveClientView()
    const kv = await storage()
    let index = get().index
    let added = 0
    let replaced = 0
    let kept = 0
    for (const raw of list) {
      const have = index.find((m) => m.id === raw.id)
      // the copy here has been worked on since the backup was made: it is left alone
      if (have && (raw.updated ?? '') <= (have.updated ?? '')) {
        kept++
        continue
      }
      const proj = migrate(raw)
      await kv.set(`project:${proj.id}`, proj)
      index = [metaOf(proj), ...index.filter((m) => m.id !== proj.id)]
      if (have) replaced++
      else added++
    }
    index.sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? ''))
    await kv.set('index', index)
    set({ index, project: null, past: [], future: [], ui: { ...baseUi(), screen: 'home' } })
    // a new phone takes the company details and engineers from the backup; nothing already filled in is changed
    if (settings) {
      get().setSettings((s) => {
        const c = s.company as Record<string, string>
        for (const [k, v] of Object.entries(settings.company ?? {})) if (!c[k] && typeof v === 'string' && v) c[k] = v
        if (!s.engineers.length && settings.engineers?.length) s.engineers = settings.engineers
        const ins = s.instruments as Record<string, string>
        for (const [k, v] of Object.entries(settings.instruments ?? {})) if (!ins[k] && typeof v === 'string' && v) ins[k] = v
      })
    }
    return { added, replaced, kept }
  },

  async importShared(list) {
    await get().save()
    leaveClientView()
    const kv = await storage()
    let index = get().index
    const done: Project[] = []
    for (const raw of list) {
      // a newer copy of something already handed over takes its place; it never takes the place of a job of one's own
      const clash = index.find((m) => m.id === raw.id)
      const proj = migrate({ ...raw, id: clash && !clash.sharedBy ? uid() : raw.id })
      index = [metaOf(proj), ...index.filter((m) => m.id !== proj.id)]
      await kv.set(`project:${proj.id}`, proj)
      done.push(proj)
    }
    set({ index })
    await kv.set('index', index)
    if (done.length === 1) {
      show(done[0])
      await kv.set('last', done[0].id)
    } else set({ project: null, past: [], future: [], ui: { ...baseUi(), screen: 'home' } })
  },

  async viewAsClient(on, opts) {
    if (!on) {
      leaveClientView()
      return
    }
    if (!get().project || get().own || get().project?.shared) return
    await get().save()
    const cur = get().project
    if (!cur) return
    set((s) => ({
      own: cur,
      project: clientCopy(cur, sharedBy(s.settings), opts),
      ui: { ...s.ui, viewAs: true, tool: 'select', selection: null, panel: 'none', pickGroup: undefined, pickWall: false, cableDraft: undefined, chainFrom: undefined, tab: s.ui.tab === 'more' ? 'model' : s.ui.tab },
    }))
  },

  async openProject(id) {
    await get().save()
    leaveClientView()
    const kv = await storage()
    let raw: Project | undefined
    try {
      raw = await kv.get<Project>(`project:${id}`)
    } catch {
      raw = undefined
    }
    if (!raw) {
      get().toast('That project could not be loaded.')
      return
    }
    show(migrate(raw))
    await kv.set('last', id)
  },

  async closeProject() {
    await get().save()
    leaveClientView()
    set({ project: null, past: [], future: [], ui: { ...baseUi(), screen: 'home' } })
    const kv = await storage()
    await kv.del('last')
  },

  async deleteProject(id) {
    const index = get().index.filter((m) => m.id !== id)
    set({ index })
    if (get().project?.id === id) set({ project: null, own: null, past: [], future: [], ui: { ...baseUi(), screen: 'home' } })
    const kv = await storage()
    await kv.del(`project:${id}`)
    await kv.set('index', index)
  },

  async duplicateProject(id) {
    const kv = await storage()
    const raw = await kv.get<Project>(`project:${id}`).catch(() => undefined)
    if (!raw) {
      get().toast('That project could not be loaded.')
      return
    }
    // the certificates issued for the first job belong to it alone; drafts go along, with numbers of their own
    const { certs, seq } = draftsForCopy(raw.certificates ?? [], Math.max(get().settings.certSeq, highestAny(raw.certificates ?? []) + 1))
    const copy: Project = { ...raw, id: uid(), name: `${raw.name} (copy)`, created: nowIso(), updated: nowIso(), certificates: certs }
    if (certs.length) get().setSettings((s) => void (s.certSeq = seq))
    await kv.set(`project:${copy.id}`, copy)
    const index = [metaOf(copy), ...get().index]
    await kv.set('index', index)
    set({ index })
  },

  mutate(fn, coalesce) {
    const cur = get().project
    if (!cur) return
    if (readOnly(get())) {
      // a client's copy, or the job seen as the client sees it: looked at, never changed
      const now = Date.now()
      if (now - lastLockNote > 4000) {
        lastLockNote = now
        get().toast(cur.shared ? 'This is a read-only copy — nothing in it can be changed.' : 'You are looking at this as the client sees it. Leave the client view to make changes.')
      }
      return
    }
    const changed = produce(cur, (d) => {
      fn(d)
      // every wired column, post and pillar keeps its record on the asset register
      keepRegister(d)
      // a note outlives what it was pinned to
      keepNotes(d)
      // a loose end goes with the item it was run from
      if (d.tails?.length) d.tails = d.tails.filter((t) => (t.from.t === 'b' ? d.boards : d.points).some((x) => x.id === t.from.id))
    })
    // nothing came of it: there is nothing to undo, and nothing to save
    if (changed === cur || unchanged(changed, cur)) return
    // the attic goes up and down with the roof
    const next = produce(settleAttics(changed, cur), (d) => void (d.updated = nowIso()))
    const now = Date.now()
    const merge = coalesce !== undefined && coalesce === get().coalesceKey && now - get().coalesceAt < 1500
    set((s) => ({
      project: next,
      past: merge ? s.past : [...s.past.slice(-HISTORY + 1), cur],
      future: [],
      coalesceKey: coalesce,
      coalesceAt: now,
      dirty: true,
      ui: keepUi(s.ui, next),
    }))
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().save(), 700)
  },

  undo() {
    const { past, project, future } = get()
    if (!project || past.length === 0 || readOnly(get())) return
    const back = past[past.length - 1]
    set((s) => ({ project: back, past: past.slice(0, -1), future: [project, ...future], coalesceKey: undefined, dirty: true, ui: keepUi(s.ui, back) }))
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().save(), 700)
  },

  redo() {
    const { past, project, future } = get()
    if (!project || future.length === 0 || readOnly(get())) return
    const on = future[0]
    set((s) => ({ project: on, past: [...past, project], future: future.slice(1), coalesceKey: undefined, dirty: true, ui: keepUi(s.ui, on) }))
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().save(), 700)
  },

  setUi(patch) {
    set((s) => ({
      ui: {
        ...s.ui,
        ...patch,
        // in a copy that cannot be changed there is one tool: the one that picks things out
        ...(patch.tool && patch.tool !== 'select' && readOnly(s) ? { tool: 'select' as const } : {}),
        // working the switches gives way to anything else taken up
        ...(s.ui.operate && patch.operate === undefined && ((patch.tool && patch.tool !== 'select') || patch.selection || patch.diagram || patch.pickWall || patch.pickGroup || patch.face === 'wall') ? { operate: false, opAt: undefined } : {}),
      },
    }))
  },

  setLayers(patch) {
    set((s) => ({ ui: { ...s.ui, layers: { ...s.ui.layers, ...patch } } }))
  },

  setSettings(fn) {
    const next = produce(get().settings, fn)
    set({ settings: next })
    document.documentElement.dataset.theme = next.theme
    void storage().then((kv) => kv.set('settings', next))
  },

  toast(text, ms = 3200) {
    const id = Date.now()
    set((s) => ({ ui: { ...s.ui, toast: { text, id } } }))
    setTimeout(() => {
      if (get().ui.toast?.id === id) set((s) => ({ ui: { ...s.ui, toast: undefined } }))
    }, ms)
  },

  toastUndo(text) {
    if (readOnly(get()) || !get().past.length) return
    get().toast(text, 7000)
    set((s) => ({ ui: { ...s.ui, toast: s.ui.toast && { ...s.ui.toast, undo: true } } }))
  },

  select(sel) {
    set((s) => ({ ui: { ...s.ui, selection: sel, ...(sel && s.ui.operate ? { operate: false, opAt: undefined } : {}) } }))
  },

  goTo(target, walk) {
    // Switch the model view to wherever the target lives, then ask the views to focus it.
    const p = get().project
    if (!p) return
    let buildingId = get().ui.buildingId
    let levelId = get().ui.levelId
    let pos: Vec2 | undefined
    const place = (it?: { buildingId?: ID; levelId?: ID; x?: number; y?: number }) => {
      if (it?.buildingId && it.levelId) {
        buildingId = it.buildingId
        levelId = it.levelId
        if (it.x !== undefined && it.y !== undefined) pos = { x: it.x, y: it.y }
      }
    }
    if (target.t === 'point') place(p.points.find((x) => x.id === target.id))
    else if (target.t === 'board') place(p.boards.find((x) => x.id === target.id))
    else if (target.t === 'asset') place(p.assets.find((x) => x.id === target.id))
    else if (target.t === 'obs') place(p.observations.find((x) => x.id === target.id))
    else if (target.t === 'building') {
      const b = p.buildings.find((x) => x.id === target.id)
      if (b) {
        buildingId = b.id
        levelId = b.levels[0]?.id ?? levelId
      }
    } else if (target.t === 'room') {
      for (const b of p.buildings)
        for (const l of b.levels) {
          const r = l.rooms.find((x) => x.id === target.id)
          if (r) {
            buildingId = b.id
            levelId = l.id
            const cx = r.poly.reduce((a, q) => a + q.x, 0) / r.poly.length
            const cy = r.poly.reduce((a, q) => a + q.y, 0) / r.poly.length
            pos = { x: cx, y: cy }
          }
        }
    } else if (target.t === 'stair') {
      for (const b of p.buildings)
        for (const l of b.levels) {
          const st = (l.stairs ?? []).find((x) => x.id === target.id)
          if (st) {
            buildingId = b.id
            levelId = l.id
            const bb = stairLayout(st, stairCount(st, stairRise(b, l, st))).outline
            pos = { x: bb.reduce((m, q) => m + q.x, 0) / bb.length, y: bb.reduce((m, q) => m + q.y, 0) / bb.length }
          }
        }
    } else if (target.t === 'cable') {
      const c = p.cables.find((x) => x.id === target.id)
      const n = c?.a.t === 'p' ? p.points.find((x) => x.id === c.a.id) : p.boards.find((x) => x.id === c?.a.id)
      place(n)
    } else if (target.t === 'level') {
      for (const b of p.buildings)
        if (b.levels.some((l) => l.id === target.id)) {
          buildingId = b.id
          levelId = target.id
        }
    } else if (target.t === 'ground' || target.t === 'road') {
      // out of doors everything is on the grounds, in site coordinates
      const g = groundsOf(p)
      const pts = (target.t === 'ground' ? (p.ground ?? []).find((x) => x.id === target.id)?.pts : (p.roads ?? []).find((x) => x.id === target.id)?.pts) ?? []
      if (g && pts.length) {
        buildingId = g.id
        levelId = g.levels[0].id
        pos = { x: pts.reduce((a, q) => a + q.x, 0) / pts.length - g.origin.x, y: pts.reduce((a, q) => a + q.y, 0) / pts.length - g.origin.y }
      }
    } else if (target.t === 'circuit') {
      // a circuit is everywhere it runs: go to its first point where one is on show already, else to wherever it starts
      const mine = p.points.filter((x) => x.circuitId === target.id)
      const c = p.circuits.find((x) => x.id === target.id)
      place(mine.find((x) => x.levelId === levelId) ?? mine[0] ?? p.boards.find((x) => x.id === c?.boardId))
    }
    const sel: Selection =
      target.t === 'room' || target.t === 'point' || target.t === 'board' || target.t === 'asset' || target.t === 'obs' || target.t === 'cable' || target.t === 'stair' || target.t === 'ground' || target.t === 'road'
        ? ({ t: target.t, id: target.id } as Selection)
        : null
    // a circuit is shown on its own, lit up, with its diagram to hand
    const circuit = target.t === 'circuit' ? { solo: target.id, activeCircuitId: target.id, highlightCables: p.cables.filter((k) => k.circuitId === target.id).map((k) => k.id), layers: { ...get().ui.layers, cables: true, points: true } } : {}
    set((s) => ({
      ui: {
        ...s.ui,
        screen: 'project',
        tab: 'model',
        mode: walk ? 'walk' : s.ui.mode,
        buildingId,
        levelId,
        target,
        selection: sel,
        operate: false,
        opAt: undefined,
        teleportNonce: s.ui.teleportNonce + 1,
        focus: pos ? { p: pos, nonce: s.ui.teleportNonce + 1 } : s.ui.focus,
        explorer: false,
        tool: target.t === 'ground' && !readOnly(s) && s.ui.tool === 'ground' ? 'ground' : 'select',
        // back from looking at one wall: what was asked for is found on the plan
        face: s.ui.face === 'wall' ? 'plan' : s.ui.face,
        pickWall: false,
        pickGroup: undefined,
        ...circuit,
      },
    }))
  },

  async save() {
    clearTimeout(saveTimer)
    const { project, dirty, own } = get()
    // the client's view is a copy made for looking at: it is never what gets saved
    if (!project || !dirty || own) return
    // Cleared first: an edit made while this is being written marks it dirty again.
    const index = [metaOf(project), ...get().index.filter((m) => m.id !== project.id)]
    set({ index, dirty: false })
    // in one go, so that both are kept if the page is on its way out. What the device will not take is held and tried again.
    const kv = await storage()
    await kv.setMany([
      [`project:${project.id}`, project],
      ['index', index],
    ])
    // once something is saved, ask the browser not to clear it when the phone runs short of space
    if (!persistAsked) {
      persistAsked = true
      void requestPersistence()
    }
  },
}))

if (typeof window !== 'undefined') {
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void useStore.getState().save()
  })
  window.addEventListener('pagehide', () => void useStore.getState().save())
}

export const useProject = () => useStore((s) => s.project)!
export const useUi = () => useStore((s) => s.ui)
/** Whether wiring and routes that look unusual are to be pointed out. */
export const useHints = () => useStore((s) => !!s.settings.hints)

// handy when driving the app from a test or the console
if (import.meta.env.DEV) (globalThis as unknown as { __store?: typeof useStore }).__store = useStore
