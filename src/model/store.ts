import { produce } from 'immer'
import { create } from 'zustand'
import { storage } from '../platform/storage'
import { buildDemo } from './demo'
import { newProject, nowIso, uid } from './ops'
import type { ID, Project, ProjectMeta, Selection, Settings, Vec2 } from './types'

export type Tab = 'model' | 'circuits' | 'test' | 'certs' | 'assets' | 'more'
export type Mode = '2d' | '3d' | 'walk'
export type Tool = 'select' | 'wall' | 'room' | 'poly' | 'door' | 'window' | 'stairs' | 'label' | 'board' | 'point' | 'asset' | 'connect' | 'measure' | 'obs' | 'site'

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
}

export interface Target {
  t: 'room' | 'point' | 'board' | 'asset' | 'obs' | 'cable' | 'building' | 'stair'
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
  placeAsset: string
  selection: Selection
  activeCircuitId?: ID
  /** Node the next placed point is chained from, overriding the circuit tail. */
  chainFrom?: { t: 'b' | 'p'; id: ID }
  hidden: Record<ID, boolean>
  solo?: ID
  layers: Layers
  explorer: boolean
  panel: 'none' | 'circuits' | 'layers' | 'palette' | 'levels'
  diagram: boolean
  target?: Target
  /** Bumped to ask the 3D view to move the camera to `target`. */
  teleportNonce: number
  /** Highlighted cables (fault finder, point-to-point). */
  highlightCables: ID[]
  circuitDetail?: ID
  certId?: ID
  assetId?: ID
  toast?: { text: string; id: number }
  /** Request the plan view to centre on a position. */
  focus?: { p: Vec2; nonce: number }
  ghost: boolean
  roomType: string
  /** Thickness for newly drawn walls, metres; 0 lets the app decide. */
  wallThickness: number
  /** Room whose naming sheet is open. */
  labelRoom?: ID
}

const defaultLayers: Layers = { cables: true, points: true, labels: true, assets: true, obs: true, ceilings: false, xray: false, dims: true, allLevels: false }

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
  past: Project[]
  future: Project[]
  coalesceKey?: string
  coalesceAt: number
  settings: Settings
  ui: UI
  dirty: boolean
  init(): Promise<void>
  createProject(name: string, demo?: boolean): Promise<void>
  importProject(p: Project): Promise<void>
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
  toast(text: string): void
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
    counts: { buildings: p.buildings.length, circuits: p.circuits.length, points: p.points.length, certificates: p.certificates.length },
  }
}

const baseUi = (): UI => ({
  screen: 'home',
  tab: 'model',
  mode: '2d',
  buildingId: '',
  levelId: '',
  tool: 'select',
  placeKind: 'socket2',
  placeAsset: 'other',
  selection: null,
  hidden: {},
  layers: { ...defaultLayers },
  explorer: false,
  panel: 'none',
  diagram: false,
  teleportNonce: 0,
  highlightCables: [],
  ghost: false,
  roomType: 'other',
  wallThickness: 0,
})

let saveTimer: ReturnType<typeof setTimeout> | undefined

/** Bring older saved projects up to the current shape. */
export function migrate(p: Project): Project {
  return produce(p, (d) => {
    d.assets ??= []
    d.observations ??= []
    d.certificates ??= []
    d.cables ??= []
    d.slackPct ??= 10
    for (const b of d.buildings)
      for (const l of b.levels) {
        l.walls ??= []
        l.stairs ??= []
      }
    for (const c of d.circuits) {
      c.test ??= {}
      c.route ??= 'auto'
    }
    for (const pt of d.points) {
      pt.test ??= {}
      pt.photoIds ??= []
    }
    for (const a of d.assets) {
      a.pat ??= []
      a.photoIds ??= []
    }
  })
}

export const useStore = create<State>((set, get) => ({
  ready: false,
  storageKind: '',
  index: [],
  project: null,
  past: [],
  future: [],
  coalesceAt: 0,
  settings: defaultSettings(),
  ui: baseUi(),
  dirty: false,

  async init() {
    const kv = await storage()
    const index = (await kv.get<ProjectMeta[]>('index')) ?? []
    const saved = await kv.get<Settings>('settings')
    const settings = { ...defaultSettings(), ...(saved ?? {}) }
    settings.company = { ...defaultSettings().company, ...(saved?.company ?? {}) }
    settings.instruments = { ...defaultSettings().instruments, ...(saved?.instruments ?? {}) }
    set({ ready: true, index, settings, storageKind: kv.kind })
    document.documentElement.dataset.theme = settings.theme
    const last = await kv.get<ID>('last')
    if (last && index.some((m) => m.id === last)) await get().openProject(last)
  },

  async createProject(name, demo) {
    const p = demo ? buildDemo() : newProject(name || 'Untitled project')
    if (demo && name) p.name = name
    await get().importProject(p)
  },

  async importProject(p) {
    const kv = await storage()
    const proj = migrate({ ...p, id: get().index.some((m) => m.id === p.id) ? uid() : p.id })
    await kv.set(`project:${proj.id}`, proj)
    const index = [metaOf(proj), ...get().index.filter((m) => m.id !== proj.id)]
    await kv.set('index', index)
    set({ index })
    await get().openProject(proj.id)
  },

  async openProject(id) {
    await get().save()
    const kv = await storage()
    const raw = await kv.get<Project>(`project:${id}`)
    if (!raw) {
      get().toast('That project could not be loaded.')
      return
    }
    const p = migrate(raw)
    const b = p.buildings[0]
    await kv.set('last', id)
    set({
      project: p,
      past: [],
      future: [],
      ui: { ...baseUi(), screen: 'project', buildingId: b?.id ?? '', levelId: b?.levels[0]?.id ?? '', activeCircuitId: undefined },
    })
  },

  async closeProject() {
    await get().save()
    const kv = await storage()
    await kv.del('last')
    set({ project: null, past: [], future: [], ui: { ...baseUi(), screen: 'home' } })
  },

  async deleteProject(id) {
    const kv = await storage()
    await kv.del(`project:${id}`)
    const index = get().index.filter((m) => m.id !== id)
    await kv.set('index', index)
    set({ index })
    if (get().project?.id === id) set({ project: null, ui: { ...baseUi(), screen: 'home' } })
  },

  async duplicateProject(id) {
    const kv = await storage()
    const raw = await kv.get<Project>(`project:${id}`)
    if (!raw) return
    const copy: Project = { ...raw, id: uid(), name: `${raw.name} (copy)`, created: nowIso(), updated: nowIso() }
    await kv.set(`project:${copy.id}`, copy)
    const index = [metaOf(copy), ...get().index]
    await kv.set('index', index)
    set({ index })
  },

  mutate(fn, coalesce) {
    const cur = get().project
    if (!cur) return
    const next = produce(cur, (d) => {
      fn(d)
      d.updated = nowIso()
    })
    if (next === cur) return
    const now = Date.now()
    const merge = coalesce !== undefined && coalesce === get().coalesceKey && now - get().coalesceAt < 1500
    set((s) => ({
      project: next,
      past: merge ? s.past : [...s.past.slice(-HISTORY + 1), cur],
      future: [],
      coalesceKey: coalesce,
      coalesceAt: now,
      dirty: true,
    }))
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().save(), 700)
  },

  undo() {
    const { past, project, future } = get()
    if (!project || past.length === 0) return
    set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future], coalesceKey: undefined, dirty: true })
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().save(), 700)
  },

  redo() {
    const { past, project, future } = get()
    if (!project || future.length === 0) return
    set({ project: future[0], past: [...past, project], future: future.slice(1), coalesceKey: undefined, dirty: true })
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().save(), 700)
  },

  setUi(patch) {
    set((s) => ({ ui: { ...s.ui, ...patch } }))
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

  toast(text) {
    const id = Date.now()
    set((s) => ({ ui: { ...s.ui, toast: { text, id } } }))
    setTimeout(() => {
      if (get().ui.toast?.id === id) set((s) => ({ ui: { ...s.ui, toast: undefined } }))
    }, 3200)
  },

  select(sel) {
    set((s) => ({ ui: { ...s.ui, selection: sel } }))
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
            pos = { x: st.x, y: st.y }
          }
        }
    } else if (target.t === 'cable') {
      const c = p.cables.find((x) => x.id === target.id)
      const n = c?.a.t === 'p' ? p.points.find((x) => x.id === c.a.id) : p.boards.find((x) => x.id === c?.a.id)
      place(n)
    }
    const sel: Selection =
      target.t === 'room' || target.t === 'point' || target.t === 'board' || target.t === 'asset' || target.t === 'obs' || target.t === 'cable' || target.t === 'stair'
        ? ({ t: target.t, id: target.id } as Selection)
        : null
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
        teleportNonce: s.ui.teleportNonce + 1,
        focus: pos ? { p: pos, nonce: s.ui.teleportNonce + 1 } : s.ui.focus,
        explorer: false,
        tool: 'select',
      },
    }))
  },

  async save() {
    clearTimeout(saveTimer)
    const { project, dirty } = get()
    if (!project || !dirty) return
    const kv = await storage()
    await kv.set(`project:${project.id}`, project)
    const index = [metaOf(project), ...get().index.filter((m) => m.id !== project.id)]
    await kv.set('index', index)
    set({ index, dirty: false })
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
