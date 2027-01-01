import { produce } from 'immer'
import type { CertKind, Side } from '../certs/kinds'
import { DEMO_ID } from './demoid'
import { highestAny } from '../certs/numbering'
import { merged, threeWays, tookIn } from './settle'
import { settleAddresses } from './address'
import { nowIso, tradeOf, uid } from './basics'
import { create } from 'zustand'
import { keep, kept } from '../platform/kept'
import { borrow, putPictures, sweepPictures } from '../platform/pictures'
import { leftBehind, onStorageProblem, pretendStorage, requestPersistence, storage, type KV } from '../platform/storage'
import { who } from '../platform/who'
import { onOthers, tellOthers } from '../platform/windows'
import { NOT_DOWNLOADED } from '../ui/lazy'
import type { JobsShow } from './arrange'
import { builtIn, settingsOn, takeCompany } from './company'
import type { Face, WallFace } from './faces'
import type { FinishOn } from './finishing'
import { carryFiling, fileJobs, filingOf, folderOf, putBackFiling } from './filing'
import {
  addBuilding, addLevel, certLines, clientCopy, copyPaper, deriveSwitching, draftsFollow, draftsForCopy, ensureGrounds, findOpening, findRoofWindow, findWall, finishPictures, followFacings, followNotes, groundsOf, isOpen, keepIssued, keepNotes,
  keepPhotos, keepPrices, keepRegister, linesOf, loadShelf, newProject, noteAt, offersOf, openCount, OTHER, overall, paperId, papersOf, pictureIds, ROAD_KIND, roofForm, settleAttics, settleTicks, sharedBy, shortList, stairCount, stairLayout,
  stairRise, stillTheirs, stillWished, subjectOf, sweepLib, upgradeStair, usesOf, wishesOf, withFurniture, withJob,
} from './job'
import type { ConservatoryPart } from './library'
import { drawnFirst, opened, opening, takesAWhile } from './opening'
import type { About, CableSpec, DoorStyle, GroundKind, ID, Leg, NodeRef, NoteKind, Opening, OpeningStyle, Project, ProjectMeta, RouteMode, Selection, Settings, ShareOpts, Vec2, WallMake, WindowStyle } from './types'

export type Tab = 'model' | 'circuits' | 'test' | 'certs' | 'assets' | 'progress' | 'notes' | 'more'
export type Mode = '2d' | '3d' | 'walk'
export type Tool = 'select' | 'wall' | 'room' | 'poly' | 'conservatory' | 'part' | 'door' | 'garage' | 'window' | 'rooflight' | 'dormer' | 'stairs' | 'area' | 'label' | 'board' | 'point' | 'asset' | 'connect' | 'measure' | 'obs' | 'note' | 'explain' | 'wish' | 'site' | 'road' | 'ground' | 'trace'

export interface Layers {
  cables: boolean
  points: boolean
  labels: boolean
  assets: boolean
  /** What stands about in the rooms and is not equipment: put out of sight, the wiring behind it can be seen. */
  furniture: boolean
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
  /** Floors and the ground on the plan in the colours of what has been chosen for them. */
  finishes: boolean
  /** 3D as it will look once it is done: no cables, names, observations or notes, and nothing in its circuit's colour. */
  plain: boolean
}

/** The layer that each of these is on. A board is there whatever has been put out of sight. */
const SORT: Partial<Record<Target['t'], keyof Layers>> = { point: 'points', cable: 'cables', obs: 'obs', note: 'obs' }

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
  t: 'room' | 'wall' | 'opening' | 'point' | 'board' | 'asset' | 'obs' | 'note' | 'wish' | 'cable' | 'building' | 'stair' | 'roof' | 'roofwin' | 'level' | 'circuit' | 'ground' | 'road'
  id: ID
  /** Which of the roofs of a building. */
  part?: number
  /** The exact place, where that is not simply where the thing itself is: the doorway that a cable goes across. `h` is how high up, from the floor. */
  at?: { buildingId: ID; levelId: ID; x: number; y: number; h: number }
}

/** One more thing that can be done from a message. */
export interface ToastMore {
  label: string
  run: () => void
}

export interface UI {
  /** 'library' is that of the certificates, and 'things' that of all there is to put in a building. */
  screen: 'home' | 'jobs' | 'project' | 'settings' | 'tools' | 'library' | 'things' | 'papers' | 'people' | 'requests' | 'shared' | 'learning' | 'films' | 'try' | 'feedback' | 'account' | 'certiphase'
  tab: Tab
  mode: Mode
  buildingId: ID
  levelId: ID
  tool: Tool
  placeKind: string
  /** How high the next of a kind goes, where it is to be another like one that is there. */
  placeH?: { kind: string; h: number }
  /** Items wire themselves onto the right circuit as they are placed. */
  autoWire: boolean
  placeAsset: string
  /** What the Asset tool puts in where that is something out of the library, in place of a listed type; and the colours chosen for it. */
  placeLib?: ID
  placeTints?: string[]
  /** The way round that the last thing was put down, radians: the next goes in the same way, where there is no wall for it to go by. */
  placeTurn: number
  /** The style of the next door and of the next window. Undefined: the plain one that its size and place are given. */
  doorStyle?: DoorStyle
  /** And that of the next garage door. Undefined: up and over. */
  garageStyle?: DoorStyle
  /** Which of the sizes that its style is sold in the next one is to be. Undefined: the usual one, or that of the last. */
  openingSize?: { style: OpeningStyle; at: number }
  /** How the next one is to be made, where it is to be just like one that is there. Its style is with those of the rest. */
  openingLike?: Partial<Omit<Opening, 'id' | 'kind' | 'style' | 'x' | 'y' | 'angle'>>
  windowStyle?: WindowStyle
  /** What the next wall is made of, where it is not solid. */
  wallMake?: WallMake
  /** What is in hand off the shelf of ready-made pieces of a building, whichever tool it goes in with; and which part of that shelf was looked at last. */
  placePart?: ID
  partGroup?: string
  /** What has been chosen for the next conservatory, where that is not the usual. */
  conservatory?: Partial<Omit<ConservatoryPart, 'of'>>
  /** The request a customer is putting right on their drawing: what was sent with it is theirs to change again. */
  wishFor?: ID
  selection: Selection
  activeCircuitId?: ID
  /** Node the next placed point is chained from, overriding the circuit tail. */
  chainFrom?: { t: 'b' | 'p'; id: ID }
  hidden: Record<ID, boolean>
  solo?: ID
  layers: Layers
  explorer: boolean
  /** What is open beside the drawing. 'things' is what there is to put in, out of the library. */
  panel: 'none' | 'circuits' | 'layers' | 'palette' | 'levels' | 'roof' | 'things' | 'finishes'
  /** What a finish is being chosen for, while `panel` is 'finishes'. */
  finishing?: FinishOn
  diagram: boolean
  target?: Target
  /** Bumped to ask the 3D view to move the camera to `target`. */
  teleportNonce: number
  /** Being shown round on foot, room by room: `mode: 'walk'` goes with it. */
  round?: boolean
  /** Highlighted cables (fault finder, point-to-point). */
  highlightCables: ID[]
  circuitDetail?: ID
  /** The sheet for the supply is open, on the Circuits page: from the top, or at the sizes of its conductors. */
  supplySheet?: true | 'sizes'
  certId?: ID
  /** The certificate that is open is being gone through the quick way, over the whole form. */
  certQuick?: boolean
  /** The box of it that somebody is brought to as it opens: by what its check calls the row that is about it, or by the box itself. It is gone to once. */
  certAt?: { key?: string; at?: string }
  /** Which folder the list of jobs is showing, or the archive; and which of the jobs in it. */
  jobsAt?: ID | 'away'
  jobsShow?: JobsShow
  /** Only the builds, or only the certificates with nothing drawn. Not set: whichever was last chosen on this device. */
  jobsSide?: 'all' | Side
  /** Which page of the certificate library is showing, and the template being written. */
  libView?: 'certs' | 'templates'
  /** Which drawer of it is open: one kind of certificate. */
  libKind?: CertKind
  /** A certificate asked for from somewhere else: which form, which template, and what it is about. */
  certStart?: { formId: string; template?: ID; of?: ID }
  templateId?: ID
  /** Which one is open on the page of all there is to put in a building. */
  thingId?: ID
  assetId?: ID
  /** Whose card is to be up when the People page comes back: a customer's, or a company's. */
  person?: ID
  /** Somebody this job is to be sent to, by their email: the page for sending it comes up with them picked. */
  sendTo?: string
  /** Where this page was jumped to from, and what to call it: a way straight back is kept in sight until another page is chosen. */
  from?: { label: string; project?: ID; ui: Partial<UI> }
  /** Request the plan view to centre on a position. */
  focus?: { p: Vec2; /** How many metres across what is shown is to be: as it is, or closer, where that is not said. */ w?: number; nonce: number }
  ghost: boolean
  roomType: string
  /** Thickness for newly drawn walls, metres; 0 lets the app decide. */
  wallThickness: number
  /** Something is being drawn corner by corner: Undo takes back the last corner. */
  drawing?: boolean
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
  /** Going round the appliances with a tester: the list of them, or the one that is being tested. */
  pat?: 'round' | ID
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
  testView?: 'schedule' | 'points' | 'legs' | 'p2p'
  /** The board being tested one reading at a time. */
  guideBoard?: ID
  moreView?: 'menu' | 'project' | 'materials' | 'share' | 'photos' | 'prices' | 'drawings' | 'files'
  /** Which page of Materials and prices is showing. */
  pricePage?: 'materials' | 'quote' | 'invoice'
  /** Which of the job's quotes and invoices it shows. */
  paperId?: ID
  /** What Find opens with: words already typed, and whether the keyboard comes up straight away. */
  findQuery?: string
  findFocus?: boolean
  /** The note being looked at on the Notes screen, and a new one being written about something. */
  noteId?: ID
  /** The job explained step by step that is open, to be gone through, and which of its steps. */
  explainId?: ID
  explainAt?: number
  /** One that is being made with the Explain tool: what it goes by, and the place its next step takes among those there are, where that is not the last. */
  explaining?: { id: ID; at?: number }
  /** One that is being gone through in the building itself, and which step. */
  through?: { id: ID; i: number }
  /** What the app has pointed out that is being looked at where it is: the stops of the way round, each with the keys of what is there, and which stop this is. Past the last of them there is only what is left to say. `at`: the places that are marked for as long as this one is looked at. */
  looking?: { stops: string[][]; i: number; at?: Target[] }
  /** Which of the notes, observations and faults are listed. */
  noteShow?: 'any' | 'fault' | 'issue' | 'remark' | NoteKind
  noteDraft?: { on: About; kind?: NoteKind }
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
  /** Doors opened and shut on the screen only, and how far open each is: while operating, and by whoever may not change the job. */
  doors?: Record<ID, number>
  /** The working diagram open in the circuit builder. */
  labId?: ID
  /** The calculator that is open, by its id in features/tools/list.ts. None: the list of them. */
  calc?: string
  /** The lesson that is being gone through, and the slide that it is at, from nothing. None: the list of them. */
  lesson?: string
  slide?: number
}

export const defaultLayers: Layers = { cables: true, points: true, labels: true, assets: true, furniture: true, obs: true, ceilings: true, xray: false, dims: true, allLevels: false, roof: true, outside: true, structure: false, switching: true, finishes: true, plain: false }

export const defaultSettings = (): Settings => ({
  company: { name: '', address: '', postcode: '', phone: '', email: '', website: '', scheme: '', registration: '', logo: '' },
  engineers: [],
  instruments: { mft: '', continuity: '', insulation: '', loop: '', rcd: '', electrode: '' },
  theme: 'dark',
  certSeq: 1,
  welcomed: false,
})

const HISTORY = 80

/** Light or dark, on the page itself. There is no page while the app is being tested. */
const wear = (theme: Settings['theme']) => {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.theme = theme
  // the strip along the top of a phone goes with it: between the colour of the pages and that of the bar at the top of them
  document.querySelector?.('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#eaedf2' : '#0d1117')
  // for index.html, which shows before anything here has been read
  try {
    localStorage.setItem('eproject-theme', theme)
  } catch {
    // it starts dark, and changes when the settings have been read
  }
}

/** What became of the builds in a file: new here, newer than the one here, no newer than the one here, or not readable; and photos there was no room for. */
export interface TakenIn {
  added: number
  replaced: number
  kept: number
  bad: number
  lost: number
}

/** A job that has been deleted but not thrown away yet. */
export interface Binned {
  key: string
  at: string
  meta: ProjectMeta
  /** A newer copy of it was opened from a file. */
  replaced?: boolean
}
const BIN = 'bin:'
const BIN_LINE = 'binmeta:'
/** How long a deleted job is kept. */
export const BIN_DAYS = 30

/** Something said for a few seconds. `undo` puts a button on it that takes the change it speaks of back. */
export interface Said {
  text: string
  id: number
  undo?: boolean
  more?: ToastMore
  /** A second one beside it. */
  also?: ToastMore
}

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
  /** What could be put back with Redo before the drag now going on: a drag given up leaves that as it was too. */
  undone: Project[]
  settings: Settings
  ui: UI
  /** Kept beside `ui` and not in it: a drawing is not drawn again because something was said. */
  said?: Said
  dirty: boolean
  /** The membership has stopped: everything can be looked at and printed, and nothing changed. Never so without accounts. */
  locked: boolean
  init(): Promise<void>
  /** `demo` opens an example instead of an empty job; `kind` says whether a new job is one building or a site. */
  /** `first`: what is put in it before it is shown. */
  createProject(name: string, demo?: boolean | 'site', kind?: 'house' | 'site' | 'certs', first?: (p: Project) => void): Promise<void>
  /**
   * Put a build on the device and open it. One that comes from a file may be here
   * already: a newer one takes its place, the same one is simply opened, and an
   * older one is put beside it, so that neither is lost.
   */
  importProject(p: Project, file?: { pictures?: unknown }): Promise<{ how: 'added' | 'replaced' | 'same' | 'beside'; lost: number }>
  /** Take in the read-only copies from a client's file: one build, or several. One here already is replaced only by a copy made later. */
  importShared(list: Project[], pictures?: unknown): Promise<TakenIn>
  /** Bring back builds from a backup file. A build already here is replaced only by a newer copy. Company details fill only what is blank. */
  restoreBackup(list: Project[], settings?: Settings, pictures?: unknown): Promise<TakenIn>
  /** Look at the open job the way the client will: the copy they would be sent, which cannot be changed. */
  viewAsClient(on: boolean, opts?: ShareOpts): Promise<void>
  /** Look round a build that is not one of the jobs here: what a note that was shared is on. It is gone when it is left. */
  lookAt(p: Project, to?: Target, walk?: boolean): Promise<void>
  openProject(id: ID): Promise<void>
  closeProject(): Promise<void>
  deleteProject(id: ID): Promise<void>
  /** Jobs that have been deleted, or had a newer copy put in their place, in the last thirty days. The latest first. */
  bin: Binned[]
  /** Delete a job, but keep it to hand for a while in case it is wanted after all. */
  binProject(id: ID): Promise<void>
  /** Bring one back from the ones deleted. Gives back what it goes by now. */
  unbin(key: string): Promise<ID | undefined>
  /** Clear one away for good, or all of them. */
  emptyBin(key?: string): Promise<void>
  /** `first` changes the copy before it is kept: its name, and what of the first one is left behind. Gives back the id of the copy. */
  duplicateProject(id: ID, first?: (p: Project) => void): Promise<ID | undefined>
  /** Change a job that is not the one open, where it is kept. True once it is saved. */
  changeOther(id: ID, fn: (d: Project) => void): Promise<boolean>
  /** Give a build an id of its own, and a name if one is said, so that nothing going by the old id can reach it. If it is open it stays open. Gives back the new id. */
  moveProject(id: ID, name?: string): Promise<ID | undefined>
  /** Apply a change to the open project with undo support. */
  /**
   * `coalesce` makes one undo step of the edits that follow one another with the same key. With `over`
   * each of them takes the place of the one before, rather than carrying on from it, however long they
   * take: a drag, or a length being typed, passes through places nobody meant.
   */
  mutate(fn: (p: Project) => void, coalesce?: string, over?: boolean): void
  /** The same for what a customer would like: the one thing that can be put on a copy that is otherwise only to look at. */
  propose(fn: (p: Project) => void, coalesce?: string, over?: boolean): void
  /** What a customer would like, brought into line with what was sent: that is nothing they did here, so there is nothing before it to go back to. */
  settle(fn: (p: Project) => void): void
  /** A drag given up part-way: the job is as it was before the edits made with this key. */
  takeBack(key: string): void
  undo(): void
  redo(): void
  setUi(patch: Partial<UI>): void
  /** The same, for a button that goes to another page from the middle of this one: a way straight back is kept in sight. */
  jump(patch: Partial<UI>): void
  setLayers(patch: Partial<Layers>): void
  setSettings(fn: (s: Settings) => void): void
  toast(text: string, ms?: number): void
  /** Say what has just been done, with a button to take it back. */
  toastUndo(text: string, more?: ToastMore): void
  /** Say what has just been done, with a button of its own, or two. */
  toastWith(text: string, more: ToastMore, also?: ToastMore): void
  /** Change the settings in one go and say so, with a way to have them back as they were. */
  changeSettings(text: string, fn: (s: Settings) => void): void
  select(sel: Selection): void
  /** Focus a target in the model view; `walk` drops into the 3D walk-through beside it. */
  goTo(target: Target, walk?: boolean): void
  /** `leaving`: the page is on its way out, so there is no time to look at what another window has done first. */
  save(leaving?: boolean): Promise<void>
}

/**
 * The line in the list for one of the app's own examples: what it is called, where it is and how much is drawn on it. What is
 * counted, owed, booked, due or sent is made up on it, so none of that is in the line, nor who it is for. Everything outside a
 * job goes by these lines (Today, Quotes and invoices, the certificates due, the clients), and so none of them can take it for real.
 */
const exampleLine = ({ id, name, ref, siteAddress, postcode, created, updated, counts, kind, premises, only, pictures }: ProjectMeta): ProjectMeta => ({
  id,
  name,
  ref,
  siteAddress,
  postcode,
  clientName: '',
  created,
  updated,
  counts,
  kind,
  ...(premises ? { premises } : {}),
  ...(only ? { only } : {}),
  papers: [],
  certs: [],
  dues: [],
  todo: [],
  pictures,
  example: true,
})

/** How much the app sees on the job that is open that is to be put right or checked. It is worked out once the job has been left alone for a moment, so a line that is made before then has what it was a moment ago: and that of any other job has what it had. */
let looks: { id: ID; n: number } = { id: '', n: 0 }
const looksOn = (id: ID): number => (looks.id === id ? looks.n : (useStore.getState().index.find((m) => m.id === id)?.look ?? 0))

/** That has been worked out. The job's line goes by it, here and on the device; nothing of the job itself has changed. */
export async function setLooks(id: ID, n: number): Promise<void> {
  looks = { id, n }
  const line = (m: ProjectMeta): ProjectMeta => {
    const { look: _, ...rest } = m
    return n ? { ...rest, look: n } : rest
  }
  const row = useStore.getState().index.find((m) => m.id === id)
  if (!row || row.example || row.sharedBy || (row.look ?? 0) === n) return
  useStore.setState((s) => ({ index: s.index.map((m) => (m.id === id ? line(m) : m)) }))
  const kv = await storage()
  const key = `meta:${id}`
  // one that another window has saved since says for itself what there is on it
  if (await kv.get(key)) await kv.change?.<ProjectMeta>(key, (m) => (m?.updated === row.updated ? line(m) : m!))
}

export function metaOf(p: Project): ProjectMeta {
  const line: ProjectMeta = {
    id: p.id,
    name: p.name,
    ref: p.ref,
    siteAddress: p.siteAddress,
    postcode: p.sitePostcode,
    clientName: p.client.name,
    ...(p.shared ? {} : { client: { ...p.client } }),
    created: p.created ?? '',
    updated: p.updated,
    counts: { buildings: p.buildings.filter((b) => !b.grounds).length, circuits: p.circuits.length, points: p.points.length, certificates: p.certificates.length },
    kind: p.kind,
    ...(p.premises && p.premises !== 'domestic' ? { premises: p.premises } : {}),
    ...(p.only ? { only: p.only } : {}),
    papers: p.shared ? [] : linesOf(p, tradeOf(useStore.getState().settings)),
    certs: certLines(p),
    ...(p.booked ? { booked: { ...p.booked } } : {}),
    ...(p.progress?.days.length ? { logged: p.progress.days.reduce((a, d) => (d.date > a ? d.date : a), '') } : {}),
    kit: p.assets.reduce<string | undefined>((a, x) => (x.nextDue && (!a || x.nextDue < a) ? x.nextDue : a), undefined),
    ...(p.from ? { from: { firm: p.from.firm, id: p.from.id, name: p.from.name } } : {}),
    progress: p.progress?.stages.length ? Math.round(overall(p.progress)) : undefined,
    open: openCount(p) || undefined,
    ...(!p.shared && looksOn(p.id) ? { look: looksOn(p.id) } : {}),
    dues: (p.notebook ?? []).flatMap((n) => (isOpen(n) && n.due ? [n.due] : [])).sort(),
    todo: (p.notebook ?? []).flatMap((n) => (isOpen(n) && n.due ? [{ id: n.id, due: n.due, text: n.text.trim().split('\n')[0].slice(0, 120) }] : [])).sort((a, b) => a.due.localeCompare(b.due)),
    status: p.status,
    sharedBy: p.shared ? p.shared.by.name || 'Your electrician' : undefined,
    sharedAt: p.shared?.at,
    ...(p.shared && offersOf(p).length ? { shows: offersOf(p) } : {}),
    ...(p.shared ? { sharedReach: { phone: p.shared.by.phone, email: p.shared.by.email, website: p.shared.by.website } } : {}),
    pictures: pictureIds(p),
  }
  return p.example && !p.shared ? exampleLine(line) : line
}

/** One of the app's own examples that is only being looked at: it is not one of the jobs here, and nothing of it is saved until a copy of it is kept. */
export const lookedAt = (s: { project: Project | null; own?: Project | null; index?: readonly ProjectMeta[] }): boolean => {
  const p = s.own ?? s.project
  return !!p?.example && !s.index?.some((m) => m.id === p.id)
}

/** A copy handed to a client, the job looked at the way the client will see it, or an example that is only looked at: nothing in it can be changed. */
export const readOnly = (s: { project: Project | null; own?: Project | null; index?: readonly ProjectMeta[]; ui: { viewAs?: boolean }; locked?: boolean }): boolean => !!s.project?.shared || !!s.ui.viewAs || lookedAt(s) || (!!s.locked && s.project?.id !== DEMO_ID)

/** There is nothing to take back in a copy that cannot be changed, but for what the customer has put on it: nothing else can have been done to it. */
const stuck = (s: { project: Project | null; own: Project | null; ui: { viewAs?: boolean }; locked?: boolean }): boolean => readOnly(s) && !(s.project?.shared && !s.own)
/** What is being done is only putting on, moving or taking off something a customer would like. */
let proposing = false

/** What is on show in a drawing when a job is opened: as it was last chosen on this device. "As it will look" is for showing one job to somebody, and starts off. */
function layersHere(): Layers {
  const had = kept<Partial<Layers>>('layers') ?? {}
  const on = { ...defaultLayers }
  for (const k of Object.keys(on) as (keyof Layers)[]) if (k !== 'plain' && typeof had[k] === 'boolean') on[k] = had[k]
  return on
}

/** A choice under Layers, which holds for the next job as well. What the app itself puts on show for a moment goes through `setLayers`, and is not kept. */
export function chooseLayers(patch: Partial<Layers>) {
  useStore.getState().setLayers(patch)
  keep('layers', { ...kept<Partial<Layers>>('layers'), ...patch })
}

const baseUi = (): UI => ({
  screen: 'home',
  tab: 'model',
  mode: '2d',
  buildingId: '',
  levelId: '',
  tool: 'select',
  placeKind: 'socket2',
  autoWire: true,
  placeAsset: 'other',
  placeTurn: 0,
  selection: null,
  hidden: {},
  layers: layersHere(),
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

/** Whether what is selected is still there. */
export function there(p: Project, sel: NonNullable<Selection>): boolean {
  const has = (list?: { id: ID }[]) => !!list?.some((x) => x.id === sel.id)
  switch (sel.t) {
    case 'point':
      return has(p.points)
    case 'board':
      return has(p.boards)
    case 'cable':
      return has(p.cables)
    case 'asset':
      return has(p.assets)
    case 'obs':
      return has(p.observations)
    case 'note':
      return has(p.notebook)
    case 'wish':
      return wishesOf(p).some((x) => x.id === sel.id)
    case 'building':
      return has(p.buildings)
    case 'roof':
      // a conservatory has a roof of its own whether or not one has been chosen for the house
      return p.buildings.some((b) => b.id === sel.id && (b.roof || roofForm(b)?.parts[sel.part]))
    case 'road':
      return has(p.roads)
    case 'ground':
      return has(p.ground)
    case 'tail':
      return has(p.tails)
    default:
      return p.buildings.some((b) => b.levels.some((l) => has(sel.t === 'room' ? l.rooms : sel.t === 'wall' ? l.walls : sel.t === 'stair' ? l.stairs : sel.t === 'opening' ? l.openings : l.roofWindows)))
  }
}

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
  // with nothing selected, Delete has nothing to delete, and nothing to offer to take back
  if (ui.selection && !there(p, ui.selection)) out.selection = null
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

/** The last move of a drag: what it made of the job, and the job with all that follows from it. */
let lastMove: { made: Project; job: Project } | undefined

let saveTimer: ReturnType<typeof setTimeout> | undefined
/** Asked once a visit for the browser to keep what is saved, even when the phone runs short of space. */
let persistAsked = false
/** A save that failed has been told about: say it once, not at every retry. */
let lastStorageWarning = 0
let lastLockNote = 0
let lastSaid = 0

/** The versions of the open build that this window has read or written. A stored one that is not among them came from another window. */
const known = new Set<string>()
/** The open build has been changed both here and in another window. */
let clash = false
/** Settings as they stood before the changes here that are not written yet. */
let settingsFrom: Settings | undefined
let settingsQueue: Promise<void> = Promise.resolve()

/** Settings from the device, with anything newer than they are filled in. */
const whole = (saved: Partial<Settings> | undefined): Settings => {
  const d = defaultSettings()
  return { ...d, ...saved, company: { ...d.company, ...saved?.company }, instruments: { ...d.instruments, ...saved?.instruments } }
}

/**
 * Write the settings, changing only what was changed here: a name typed in another
 * window is not undone by the theme being switched in this one.
 */
async function writeSettings() {
  const from = settingsFrom
  // gone in with the change before
  if (!from) return
  settingsFrom = undefined
  const kv = await storage()
  const mine = useStore.getState().settings
  let next = mine
  const over = (there: Settings | undefined) => (next = there ? merged(from, mine, whole(there)) : mine)
  if (kv.change) await kv.change<Settings>('settings', over)
  else await kv.set('settings', over(await kv.get<Settings>('settings').catch(() => undefined)))
  useStore.setState((s) => ({ settings: s.settings === mine ? next : merged(mine, s.settings, next) }))
  tellOthers()
}

interface Listed {
  index: ProjectMeta[]
  /** Builds whose line in the list is missing, or was made by an earlier version of the app: to be made again from the build itself. */
  old: ID[]
  /** Listed once, but not on the device. */
  gone: number
}

/**
 * Every build on the device. Each keeps its own line for the list, and what is
 * there decides what is listed: one shared list would be written over whole by
 * whichever window saved last. (`index` is that shared list, from earlier versions.)
 */
async function readList(kv: KV): Promise<Listed> {
  const [jobs, before, lines] = await Promise.all([kv.keys('project:'), kv.get<ProjectMeta[]>('index'), kv.all<ProjectMeta>('meta:')])
  const was = new Map((Array.isArray(before) ? before : []).map((m) => [m.id, m]))
  const old: ID[] = []
  const rows = await Promise.all(
    jobs.map(async (key) => {
      const id = key.slice('project:'.length)
      const own = lines.get(`meta:${id}`)
      const shared = was.get(id)
      was.delete(id)
      const row = own && shared ? ((shared.updated ?? '') > (own.updated ?? '') ? shared : own) : (own ?? shared)
      if (row !== own || !row?.pictures || !row.papers || !row.certs || row.created === undefined) old.push(id)
      return row ?? Promise.all([kv.get<Project>(key), withJob()]).then(([p]) => metaOf(migrate(p!))).catch(() => undefined)
    }),
  )
  return { index: rows.filter((m) => !!m).sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? '')), old, gone: was.size }
}

/** Put a build and its line in the list on the device, both or neither. The list on screen changes in the same step, so the two are never seen apart. */
function put(kv: KV, as: Project): Promise<void> {
  const p = keepPrices(as, tradeOf(useStore.getState().settings))
  const row = metaOf(p)
  useStore.setState((s) => ({ index: [row, ...s.index.filter((m) => m.id !== p.id)] }))
  return kv.setMany([
    [`project:${p.id}`, p],
    [`meta:${p.id}`, row],
  ])
}

/** The number a build goes under. A client's copy and the job it was made from are two things, and one never takes the place of the other. */
function idFor(p: Project): ID {
  const have = useStore.getState().index.find((m) => m.id === p.id)
  if (!have || !!have.sharedBy === !!p.shared) return p.id
  return `${p.id}-${p.shared ? 'copy' : 'own'}`
}

/** The highest of the app's own numbers among these, Q0012 and the like. One somebody has made up for themselves is not one of a run. */
const highestOf = (what: 'Q' | 'INV', numbers: (string | undefined)[]): number => Math.max(0, ...numbers.map((x) => Number(new RegExp(`^${what}(\\d{4,6})$`).exec(x?.trim() ?? '')?.[1] ?? 0)))

/** Numbers already given out on a build that has come in are not given out again: certificates, quotes and invoices. Another company's go by numbers of their own. */
function passNumbers(projects: Project[]) {
  const ours = projects.filter((p) => !p.shared && !p.from && !p.example)
  const papers = ours.flatMap(papersOf)
  const top = { cert: Math.max(0, ...ours.map((p) => highestAny(p.certificates))), quote: highestOf('Q', papers.map((q) => q.number)), invoice: highestOf('INV', papers.map((q) => q.invoice?.number)) }
  const { settings } = useStore.getState()
  const t = tradeOf(settings)
  if (top.cert < settings.certSeq && top.quote < t.quoteSeq && top.invoice < t.invoiceSeq) return
  useStore.getState().setSettings((s) => {
    s.certSeq = Math.max(s.certSeq, top.cert + 1)
    if (top.quote >= t.quoteSeq || top.invoice >= t.invoiceSeq) s.trade = { ...tradeOf(s), quoteSeq: Math.max(t.quoteSeq, top.quote + 1), invoiceSeq: Math.max(t.invoiceSeq, top.invoice + 1) }
  })
}

/** Builds saved in the stand-in store, on a day the device's own would not open, brought in beside the rest. Nothing is written over. */
async function bringBack(kv: KV) {
  const from = await leftBehind()
  if (!from) return
  const done = ['index', 'last']
  const write: [string, unknown][] = []
  for (const key of await from.keys('')) {
    try {
      if (key.startsWith('project:')) {
        const p = await from.get<Project>(key)
        const there = await kv.get<Project>(key)
        if (p && there?.updated !== p.updated) {
          let n = 2
          while (there && (await kv.get(`project:${p.id}-${n}`))) n++
          const q = there ? { ...p, id: `${p.id}-${n}`, name: `${p.name} (${NTH[n - 2] ?? 'another'} version)` } : p
          await withJob()
          write.push([`project:${q.id}`, q], [`meta:${q.id}`, metaOf(migrate(q))])
        }
      } else if (key === 'settings') {
        const theirs = await from.get<Settings>(key)
        const mine = await kv.get<Settings>(key)
        if (theirs) write.push([key, mine ? tookIn(whole(mine), theirs) : theirs])
      } else if (key.startsWith('photo:') && !(await kv.get(key))) await (kv.put ?? kv.set)(key, await from.get(key))
      done.push(key)
    } catch {
      // cannot be read, or no room for it: it stays where it is
    }
  }
  await kv.setMany(write)
  if (!kv.held?.()) for (const key of done) await from.del(key)
}

/** Put a copy of a build by before it goes, or before another takes its place. */
async function keepInBin(kv: KV, id: ID, replaced?: boolean): Promise<Binned | undefined> {
  const p = await kv.get<Project>(`project:${id}`).catch(() => undefined)
  if (!p) return undefined
  await withJob()
  const at = nowIso()
  const line: Binned = { key: `${id}@${at}`, at, meta: metaOf(migrate(p)), ...(replaced ? { replaced } : {}) }
  await kv.setMany([
    [BIN + line.key, p],
    [BIN_LINE + line.key, line],
  ])
  return line
}

/** What has been deleted, and is still kept. Anything older than it needs to be is cleared away. */
async function readBin(kv: KV): Promise<Binned[]> {
  const all = await Promise.all((await kv.keys(BIN_LINE)).map((k) => kv.get<Binned>(k).catch(() => undefined)))
  const old = Date.now() - BIN_DAYS * 86400000
  const out: Binned[] = []
  for (const b of all) {
    if (!b?.key) continue
    if (Date.parse(b.at) >= old) out.push(b)
    else await Promise.all([kv.del(BIN + b.key), kv.del(BIN_LINE + b.key)])
  }
  return out.sort((a, b) => b.at.localeCompare(a.at))
}

/** With the app open and nothing waiting on it: bring the lines of the list up to date, and clear away pictures that belong to no build. */
export async function tidy(kv: KV, list: Listed) {
  await withJob()
  let sure = !list.gone
  let all = true
  for (const id of list.old) {
    const row = await kv
      .get<Project>(`project:${id}`)
      .then((p) => metaOf(migrate(p!)))
      .catch(() => undefined)
    if (!row) {
      sure = all = false
      continue
    }
    // deleted or saved again in the meantime
    if (useStore.getState().index.find((m) => m.id === id)?.updated !== row.updated) continue
    useStore.setState((s) => ({ index: s.index.map((m) => (m.id === id ? row : m)) }))
    await kv.set(`meta:${id}`, row)
  }
  if (all && !kv.held?.()) await kv.del('index')
  if (!sure) return
  const now = await readList(kv)
  if (now.old.length || now.index.some((m) => !m.pictures)) return
  const open = useStore.getState()
  await sweepPictures(new Set([...now.index.flatMap((m) => m.pictures!), ...(await readBin(kv)).flatMap((b) => b.meta.pictures ?? []), ...[open.project, open.own, ...open.past].flatMap((p) => (p ? pictureIds(p) : [])), ...finishPictures(open.settings.myThings)]))
}

/** The price list that the totals were last worked out with. */
let lookedWith: unknown
/** What a quote comes to follows the price list, which is not part of any one job: once that has changed, the totals in the list are worked out again before it is shown. */
export async function freshPapers(): Promise<void> {
  await withJob()
  const prices = useStore.getState().settings.trade?.prices ?? 'none'
  if (prices === lookedWith) return
  lookedWith = prices
  const kv = await storage()
  for (const m of useStore.getState().index) {
    // one that has gone out stays at what it was sent at, whatever is done to the price list
    if (m.sharedBy || !m.papers?.some((x) => !x.sent && (!x.invoice || x.invoice.step === 'draft'))) continue
    const s = useStore.getState()
    const open = s.own ?? s.project
    const p = open?.id === m.id ? open : await kv.get<Project>(`project:${m.id}`).catch(() => undefined)
    if (!p) continue
    const papers = linesOf(p, tradeOf(useStore.getState().settings))
    if (JSON.stringify(papers) !== JSON.stringify(m.papers)) useStore.setState((x) => ({ index: x.index.map((y) => (y.id === m.id ? { ...y, papers } : y)) }))
  }
}

/** Another window may have saved something: show it here, without disturbing anything changed here and not saved yet. */
async function lookAgain(): Promise<void> {
  const { getState: get, setState: set } = useStore
  if (!get().ready) return
  const kv = await storage()
  if (kv.kind === 'memory') return
  const before = get().index
  let list: Listed
  let saved: Settings | undefined
  try {
    list = await readList(kv)
    saved = await kv.get<Settings>('settings')
  } catch {
    return
  }
  // something was saved here while looking
  if (get().index !== before) return lookAgain()
  set({ index: list.index })
  if (saved && !settingsFrom && JSON.stringify(whole(saved)) !== JSON.stringify(get().settings)) {
    set({ settings: whole(saved) })
    wear(get().settings.theme)
  }
  const cur = get().own ?? get().project
  if (!cur) return
  const row = list.index.find((m) => m.id === cur.id)
  if (!row) {
    // one that was in no list has not gone from it: an example, or something that was sent, is only looked at
    if (get().dirty || !before.some((m) => m.id === cur.id)) return
    set({ project: null, own: null, past: [], future: [], ui: { ...baseUi(), screen: 'home' } })
    get().toast('That job has been deleted in another window.')
    return
  }
  if (known.has(row.updated)) return
  const raw = await kv.get<Project>(`project:${cur.id}`).catch(() => undefined)
  if (!raw || (get().own ?? get().project)?.id !== cur.id || known.has(raw.updated)) return
  if (get().dirty) {
    clash = true
    return
  }
  const p = migrate(raw)
  shelfFor(p)
  known.clear()
  known.add(p.updated)
  set((s) => (s.own ? { own: p } : { project: p, past: [], future: [], coalesceKey: undefined, ui: keepUi(s.ui, p) }))
  if (document.visibilityState === 'visible') get().toast('Brought up to date with the changes made in the other window')
}

const NTH = ['second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth']

/** What a job is called once it is kept beside the one it was: the next version that no job here is called yet. */
export function nextVersion(name: string): string {
  const bare = name.replace(/ \((?:second|third|fourth|fifth|sixth|seventh|eighth|ninth) version\)$/, '')
  const taken = new Set(useStore.getState().index.map((m) => m.name))
  return NTH.map((n) => `${bare} (${n} version)`).find((n) => !taken.has(n)) ?? `${bare} (another version)`
}

/** Changed here and in another window as well: neither is thrown away. What is on screen carries on as a build of its own. */
function keepBoth() {
  const id = uid()
  const apart = (p: Project): Project => ({ ...p, id, name: nextVersion(p.name) })
  clash = false
  known.clear()
  useStore.setState((s) => ({ project: s.project && apart(s.project), past: s.past.map(apart), future: s.future.map(apart) }))
  useStore.getState().toast(`This job was changed in another window at the same time. Both are kept: this one is now called ${useStore.getState().project?.name || 'something else'}.`, 9000)
}

/**
 * Where a run of cables, or a circuit being wired on from, had got to before each change. Undo takes the pen back there
 * along with the cable: the next one is not drawn from the item that was tapped by mistake.
 */
type Pen = Pick<UI, 'cableDraft' | 'cableRoute' | 'cableH' | 'chainFrom'>
let pens = new WeakMap<Project, Pen>()
const penOf = ({ cableDraft, cableRoute, cableH, chainFrom }: UI): Pen => ({ cableDraft, cableRoute, cableH, chainFrom })
/** That run is done with: Undo from here on leaves the pen alone. */
export function dropPens() {
  pens = new WeakMap()
}
function withPen(ui: UI, pen: Pen | undefined): UI {
  if (!pen) return ui
  if (ui.tool === 'connect') return { ...ui, ...(pen.cableDraft ? pen : {}), cableDraft: pen.cableDraft, chainFrom: ui.chainFrom }
  if (ui.tool === 'point' && !ui.autoWire) return { ...ui, chainFrom: pen.chainFrom }
  return ui
}

/** What Undo does first, while a run of walls or a shape is being drawn. True: that was all there was to do. */
let stepBack: (() => boolean) | undefined
export function onStepBack(fn: () => boolean): () => void {
  stepBack = fn
  return () => {
    if (stepBack === fn) stepBack = undefined
  }
}

/** Bring older saved projects up to the current shape. Of what one has with it out of anybody's library, only what it uses is let in. */
export function migrate(p: Project): Project {
  const q = settleAttics(upgrade(p))
  return produce(q, (d) => sweepLib(d, q))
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
    for (const c of d.certificates) if (c.status !== 'issued' && !c.file) shortList(c.formId, c.data)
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
    }
    for (const a of d.assets) {
      a.pat ??= []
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
    settleAddresses(d)
    settleTicks(d)
  })
}

/** Until the shelf is here, whatever is out of the library is drawn as a plain box. Nobody waits for it, and it is not fetched for a job with nothing of the kind. */
const shelfFor = (p: Project) => void (usesOf(p).size && loadShelf())
/** How long one that is about to be shown waits for it at the most, milliseconds. */
const MOMENT = 250
/** The shelf is on the device as a rule, and comes sooner than a plan is drawn. So a job that is about to be shown lets it come first: otherwise all that is in it would be plain boxes for a blink, and drawn a second time. */
async function shelfFirst(raw: Project): Promise<void> {
  let wanted = false
  try {
    wanted = usesOf(raw).size > 0
  } catch {
    // it is damaged, which whoever works it out says
  }
  if (wanted) await Promise.race([loadShelf(), new Promise((done) => setTimeout(done, MOMENT))])
}

/**
 * Jobs are put on the screen, and taken off it, one at a time and in the order that was asked for: what was pressed last
 * is what is left there, and not whichever took the longest to open.
 */
let turn: Promise<unknown> = Promise.resolve()
function inTurn<T>(fn: () => Promise<T>): Promise<T> {
  const mine = turn.then(fn)
  turn = mine.catch(() => undefined)
  return mine
}

/**
 * A job is on its way: said on the screen until `show` takes that away. With a big one the page is drawn first, with that on it.
 * It comes before the one that is open is saved and before the other is read, so that nothing done in the meantime is missed.
 */
async function onItsWay(name: string | undefined, points: number | undefined): Promise<void> {
  opening(name)
  // before anything is put away for it: with no signal the first time, what is on the screen stays there
  await withJob().catch((e: unknown) => {
    opened()
    throw e
  })
  if (takesAWhile(points)) await drawnFirst()
}

/** A job as it is to be shown. One that cannot be is not on its way any longer. */
function worked(raw: Project): Project {
  try {
    return migrate(raw)
  } catch (e) {
    opened()
    throw e
  }
}

/** Put a project on screen. */
function show(p: Project) {
  const b = p.buildings[0]
  shelfFor(p)
  known.clear()
  known.add(p.updated)
  clash = false
  useStore.setState({
    project: p,
    past: [],
    future: [],
    dirty: false,
    // typing on in the next job is not part of what was being typed in the last one
    coalesceKey: undefined,
    // a site opens on the whole site, a house on its ground floor
    ui: { ...baseUi(), jobsAt: useStore.getState().ui.jobsAt, jobsSide: useStore.getState().ui.jobsSide, screen: 'project', ...(p.only === 'certs' ? { tab: 'certs' as const } : p.only === 'paper' ? { tab: 'more' as const, moreView: 'prices' as const, pricePage: p.quote?.direct ? ('invoice' as const) : ('quote' as const) } : {}), buildingId: b?.id ?? '', levelId: b?.levels[0]?.id ?? '', activeCircuitId: undefined, tool: p.kind === 'site' && !p.shared ? 'site' : 'select' },
  })
  opened()
}

/** What each page is called, in "Back to …": the app's own, and those of a job. */
const SCREEN: Record<Exclude<UI['screen'], 'project'>, string> = {
  home: 'Home',
  certiphase: 'Certiphase',
  jobs: 'your jobs',
  papers: 'Quotes and invoices',
  library: 'Certificates',
  things: 'the library',
  tools: 'the calculators',
  people: 'People',
  requests: 'Requests',
  shared: 'Shared notes',
  learning: 'Learning',
  films: 'Films and builds',
  try: 'Try it out',
  feedback: 'Feedback',
  account: 'your account',
  settings: 'Settings',
}
const PAGE: Record<Tab, string> = { model: 'the plan', circuits: 'Circuits', test: 'Test', certs: 'the certificates', assets: 'Assets', progress: 'Progress', notes: 'Notes', more: 'More' }

/** The page that is showing, to come straight back to. */
export function wayBack(s: { ui: UI; project: Project | null; own: Project | null }): NonNullable<UI['from']> {
  const u = s.ui
  const { screen, tab, moreView, pricePage, paperId, certId, labId, testView, guideBoard, pat, noteShow, libView, libKind, thingId, jobsAt, jobsShow, jobsSide, calc, person, lesson, slide } = u
  const page = () => {
    if (tab === 'certs' && certId) return 'the certificate'
    if (tab === 'assets' && pat) return 'PAT testing'
    if (tab !== 'more') return PAGE[tab]
    if (moreView === 'prices') return pricePage === 'invoice' ? 'the invoice' : pricePage === 'materials' ? 'the materials' : 'the quote'
    return moreView === 'photos' ? 'the photos' : moreView === 'files' ? 'the files' : PAGE.more
  }
  const label = screen === 'project' ? page() : screen === 'learning' && lesson ? 'the lesson' : SCREEN[screen]
  return { label, project: (s.own ?? s.project)?.id, ui: { screen, tab, moreView, pricePage, paperId, certId, labId, testView, guideBoard, pat, noteShow, libView, libKind, thingId, jobsAt, jobsShow, jobsSide, calc, person, lesson, slide } }
}

/** A phone drops an app that has been put aside, and it then starts afresh: for this long it comes back to the page that was left. The next morning it starts at the beginning. */
const STILL_THERE = 4 * 3600_000
interface Place {
  who: string
  at: number
  project?: ID
  ui: Partial<UI>
}
const pageNow = () => JSON.stringify(wayBack(useStore.getState()))
/** A page that would not draw is not come back to. */
let broke: string | undefined
export const notBackHere = (): void => void (broke = pageNow())

/** Remember the page as the app is put aside. */
export function leavePlace(): void {
  const s = useStore.getState()
  if (!s.ready || isAside()) return
  const { project, ui } = wayBack(s)
  const { from, buildingId, levelId } = s.ui
  keep('place', pageNow() === broke ? undefined : ({ who: who(), at: Date.now(), project, ui: { ...ui, from, buildingId, levelId } } satisfies Place))
}

/** The page they were on, if that was a moment ago, with the same job open. */
function placeLeft(open: ID | undefined): Partial<UI> | undefined {
  const was = kept<Place>('place')
  const ago = Date.now() - (was?.at ?? 0)
  return was?.ui && was.who === who() && was.project === open && ago >= 0 && ago < STILL_THERE && (open || was.ui.screen !== 'project') ? was.ui : undefined
}

/** Go to it, as far as it is still there. */
function backTo(place: Partial<UI>): void {
  const { buildingId, levelId, ...page } = place
  useStore.setState((s) => {
    const storey = s.project?.buildings.some((b) => b.id === buildingId && b.levels.some((l) => l.id === levelId))
    return { ui: { ...s.ui, ...page, ...(storey ? { buildingId, levelId } : {}) } }
  })
}

export const STOPPED = 'Your membership is not running, so nothing can be added or changed. Start it on the Account page.'
/** Why nothing can be changed on an example that is only looked at. */
export const ONLY_AN_EXAMPLE = 'This is an example, and is not saved. Keep a copy of it to change it.'

/** Nothing new without a membership. Says so, and gives back true. */
function barred(): boolean {
  const { locked, toast } = useStore.getState()
  if (locked) toast(STOPPED, 6000)
  return locked
}

/**
 * A build from the account, brought up to date on this device. It is not a change made here, so it is
 * put in as it is. Not while the same build has something typed in it that is not saved yet: false.
 * `look`: how much there was to put right or check on it where it was last worked on. What this device had made of the version before does not go for this one.
 */
export async function takeFromAccount(p: Project, look = 0): Promise<boolean> {
  await withJob()
  const { getState: get, setState: set } = useStore
  const open = () => (get().own ?? get().project)?.id === p.id
  if (open() && get().dirty) return false
  const kv = await storage()
  let q = migrate(p)
  // a newer copy of a build has come: what its customer would like there is theirs, and goes on to it
  if (q.shared) {
    const had = open() ? get().project : await kv.get<Project>(`project:${p.id}`).catch(() => undefined)
    const wishes = stillWished(had?.wishes, q)
    const explains = stillTheirs(had?.explains, q)
    const { wishes: _w, explains: _e, ...rest } = q
    q = { ...rest, ...(wishes ? { wishes } : {}), ...(explains ? { explains } : {}) }
  }
  looks = { id: q.id, n: look }
  await put(kv, q)
  passNumbers([q])
  if (open() && !get().dirty) {
    shelfFor(q)
    known.clear()
    known.add(q.updated)
    set((s) => (s.own ? { own: q } : { project: q, past: [], future: [], coalesceKey: undefined, ui: keepUi(s.ui, q) }))
  }
  tellOthers()
  return true
}

/** Put a new job on the device without opening it. False: nothing can be added just now. */
export async function addQuietly(p: Project): Promise<boolean> {
  if (barred()) return false
  await withJob()
  await put(await storage(), migrate(p))
  tellOthers()
  return true
}

/**
 * Change a job wherever it is: the one that is open, one that is being looked at as the client sees it, or one that is
 * not open at all. It is not one for Undo. For what comes from the account, and for work that was still being got ready
 * when whoever was doing it moved on. False: it is not on the device any more.
 */
export async function putIn(id: ID, fn: (p: Project) => void, stamp: (updated: string) => string = nowIso): Promise<boolean> {
  await withJob()
  const { getState: get, setState: set } = useStore
  const kv = await storage()
  // a client or an address put right from elsewhere goes on to the certificates still being written, as it does on the job itself
  const too = (p: Project): Project => draftsFollow(produce(p, (d) => void fn(d)), p)
  const as = (p: Project): Project => keepPrices(produce(too(p), (d) => void (d.updated = stamp(p.updated))), tradeOf(get().settings))
  const open = get().own ?? get().project
  if (open?.id === id) {
    const next = as(open)
    known.add(next.updated)
    // it was no step of theirs, so stepping back does not take it out again
    set((s) => (s.own ? { own: next } : { project: next, past: s.past.map(too), future: s.future.map(too), undone: s.undone.map(too), ui: keepUi(s.ui, next) }))
    await put(kv, next)
  } else {
    const raw = await kv.get<Project>(`project:${id}`).catch(() => undefined)
    if (!raw) return false
    await put(kv, as(migrate(raw)))
  }
  tellOthers()
  return true
}

/** For `putIn`: only just later than it was, for what is no work of anybody's. Whatever somebody has done since, on another device, is the later of the two. */
export const barely = (was: string): string => {
  const at = Date.parse(was)
  return Number.isNaN(at) ? nowIso() : new Date(at + 1).toISOString()
}

let aside = false
/** Whether what is on the screen is made up: a demo is playing on jobs of its own, and the person's are put by. */
export const isAside = (): boolean => aside

/** The way back from a clean table, and how to clear it again. */
export interface Aside {
  /** Wipe the table: no jobs, nothing kept, and the settings the app starts with. `theirs`: a copy of their company and prices to work with. */
  clear(theirs?: boolean): void
  /** Put everything of the person's back just as it was, down to the page. */
  back(): Promise<void>
}

/**
 * Put everything of the person's by, and start on a clean table: no jobs, nothing kept. What is done there is done to
 * nothing of theirs, and there is nothing to tidy up if the app is closed part-way. `settled` waits for anything still
 * on its way somewhere; if it throws, nothing has been moved.
 */
export async function stepAside(settled?: () => Promise<void>): Promise<Aside> {
  const { getState: get, setState: set } = useStore
  aside = true
  let back: () => void
  try {
    await withJob()
    await settled?.()
    leaveClientView()
    await get().save()
    await settingsQueue
    clearTimeout(saveTimer)
    back = pretendStorage()
  } catch (e) {
    aside = false
    throw e
  }
  const { ready, index, bin, settings, project, past, future, undone, ui, locked } = get()
  const clear = (theirs = false) => {
    clearTimeout(saveTimer)
    clash = false
    known.clear()
    settingsFrom = undefined
    pretendStorage()
    // light or dark stays as it is on the page: they may have changed it since they came in
    const clean = { ...defaultSettings(), ...(theirs ? settings : {}), theme: get().settings.theme, welcomed: true }
    set({ ready: true, index: [], bin: [], project: null, own: null, past: [], future: [], undone: [], coalesceKey: undefined, dirty: false, locked: false, settings: clean, ui: baseUi(), said: undefined })
  }
  clear()
  return {
    clear,
    async back() {
      // off the table first, so that nothing still on its way is written to the wrong place
      clear()
      await settingsQueue
      back()
      aside = false
      if (project) known.add(project.updated)
      set({ ready, index, bin, settings, project, past, future, undone, locked, ui, said: undefined })
      wear(settings.theme)
      // another window may have been at work meanwhile
      void lookAgain()
    },
  }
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
  bin: [],
  project: null,
  own: null,
  past: [],
  future: [],
  coalesceAt: 0,
  undone: [],
  settings: defaultSettings(),
  ui: baseUi(),
  dirty: false,
  locked: false,

  async init() {
    onStorageProblem(() => {
      const now = Date.now()
      if (now - lastStorageWarning < 30000) return
      lastStorageWarning = now
      get().toast('Could not save to this device just now. Your work stays while this page is open, and the app keeps trying. To be safe, make a backup in Settings. Deleting old jobs or photos makes room.', 8000)
    }, () => get().toast('Saved'))
    // a job that was open comes up again, so what it needs is fetched while the list is read
    if (kept<Place>('place')?.project) void withJob().catch(() => undefined)
    const kv = await storage()
    let list: Listed = { index: [], old: [], gone: 0 }
    let saved: Settings | undefined
    let last: ID | undefined
    try {
      await bringBack(kv)
      ;[list, saved, last] = await Promise.all([readList(kv), kv.get<Settings>('settings'), kv.get<ID>('last')])
    } catch {
      // What is stored cannot be read. Run from memory and leave it untouched.
      kv.giveUp?.()
      list = { index: [], old: [], gone: 1 }
      saved = undefined
      last = undefined
      setTimeout(() => get().toast('Saved jobs could not be read on this device, so nothing will be kept after you leave. Reload the page to try again.', 9000), 300)
    }
    const settings = whole(saved)
    set({ index: list.index, settings, storageKind: kv.kind })
    wear(settings.theme)
    // the job that was open is what comes up first, not Home and then the job. A big one on a slow phone is not waited for
    const job = list.index.some((m) => m.id === last) ? last : undefined
    const place = placeLeft(job)
    const opened = job
      ? get()
          .openProject(job)
          .then(() => void (place && get().project?.id === job && backTo(place)))
      : undefined
    if (!job && place) backTo(place)
    if (opened) await Promise.race([opened, new Promise((r) => setTimeout(r, 1500))])
    set({ ready: true })
    const own = settings.builtIn ? undefined : builtIn()
    if (own)
      get().setSettings((s) => {
        takeCompany(s, own, true)
        s.builtIn = true
      })
    if (kv.standIn) setTimeout(() => get().toast('Your saved jobs could not be opened just now, so they are not listed. They are still on this device: close the app and open it again. Anything you do in the meantime will be added to them.', 12000), 300)
    onOthers(() => void lookAgain())
    void readBin(kv).then((bin) => set({ bin })).catch(() => {})
    await opened
    if (kv.kind !== 'memory') setTimeout(() => void tidy(kv, list).catch(() => {}), 1500)
  },

  async createProject(name, demo, kind, first) {
    if (barred()) return
    await withJob()
    let p: Project
    if (demo) {
      // only fetched when an example is asked for
      const { freshExample } = await import('./examples/open')
      p = await freshExample(demo === 'site' ? 'plots' : 'house')
    } else p = newProject(name || 'Untitled job')
    if (demo && name) p.name = name
    if (!demo && kind === 'site') {
      p.kind = 'site'
      p.premises = 'commercial'
      p.buildings[0].name = 'Building 1'
      ensureGrounds(p)
    }
    // nothing to draw: straight to the certificates
    if (!demo && kind === 'certs') p.only = 'certs'
    first?.(p)
    await get().importProject(p)
  },

  async importProject(p, file) {
    await inTurn(() => onItsWay(p.name, p.points?.length))
    await shelfFirst(p)
    await get().save()
    leaveClientView()
    const kv = await storage()
    // whoever's it was, it is one's own from here on
    const { from: _from, ...mine } = p
    let proj = worked({ ...mine, id: file ? idFor(p) : get().index.some((m) => m.id === p.id) ? uid() : p.id })
    let how: 'added' | 'replaced' | 'same' | 'beside' = 'added'
    const lost = file ? await putPictures(file.pictures) : 0
    const have = file && get().index.find((m) => m.id === proj.id)
    if (have) {
      const here = await kv.get<Project>(`project:${proj.id}`).catch(() => undefined)
      if (here && here.updated === proj.updated) {
        await get().openProject(proj.id)
        return { how: 'same', lost }
      }
      how = here && (here.updated ?? '') > (proj.updated ?? '') ? 'beside' : 'replaced'
      // the one that was here is not lost: it goes with the ones deleted
      if (how === 'replaced') {
        const line = await keepInBin(kv, proj.id, true)
        if (line) set((s) => ({ bin: [line, ...s.bin] }))
      }
      if (how === 'beside') proj = { ...proj, id: uid(), name: `${proj.name} (older version)` }
    }
    // Show it straight away; writing it to the device must never hold the screen up.
    const written = put(kv, proj)
    show(proj)
    if (file) passNumbers([proj])
    await written
    await kv.set('last', proj.id)
    tellOthers()
    return { how, lost }
  },

  async restoreBackup(list, settings, pictures) {
    await withJob()
    await get().save()
    leaveClientView()
    const kv = await storage()
    const got: TakenIn = { added: 0, replaced: 0, kept: 0, bad: 0, lost: await putPictures(pictures) }
    const inNow: Project[] = []
    for (const was of list) {
      // one that is damaged must not stop the rest from coming back
      try {
        const { from: _from, ...raw } = was
        const proj = migrate({ ...raw, id: idFor(raw) })
        if (!proj.id) throw new Error('no build')
        const have = get().index.find((m) => m.id === proj.id)
        // the copy here has been worked on since the backup was made: it is left alone
        if (have && (raw.updated ?? '') <= (have.updated ?? '')) {
          got.kept++
          continue
        }
        const line = have && (await keepInBin(kv, proj.id, true))
        if (line) set((s) => ({ bin: [line, ...s.bin] }))
        const written = put(kv, proj)
        inNow.push(proj)
        await written
        if (have) got.replaced++
        else got.added++
      } catch {
        got.bad++
      }
    }
    set((s) => ({ index: [...s.index].sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? '')), project: null, past: [], future: [], ui: { ...baseUi(), screen: 'home' } }))
    // a new phone takes the company details and engineers from the backup; nothing already filled in is changed
    if (settings) get().setSettings((s) => void Object.assign(s, tookIn(s, settings)))
    passNumbers(inNow)
    tellOthers()
    return got
  },

  async importShared(list, pictures) {
    await withJob()
    await get().save()
    leaveClientView()
    const kv = await storage()
    const got: TakenIn = { added: 0, replaced: 0, kept: 0, bad: 0, lost: await putPictures(pictures) }
    let one: ID | undefined
    for (const raw of list) {
      try {
        const proj = migrate({ ...raw, id: idFor(raw) })
        one = proj.id
        const have = get().index.find((m) => m.id === proj.id)
        const at = have && (have.sharedAt ?? (await kv.get<Project>(`project:${proj.id}`).catch(() => undefined))?.shared?.at)
        // a newer copy of something already handed over takes its place; one made earlier does not
        if (at && (proj.shared?.at ?? '') < at) {
          got.kept++
          continue
        }
        await put(kv, proj)
        if (have) got.replaced++
        else got.added++
      } catch {
        got.bad++
      }
    }
    tellOthers()
    if (list.length === 1 && one && !got.bad) await get().openProject(one)
    else set({ project: null, past: [], future: [], ui: { ...baseUi(), screen: 'home' } })
    return got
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
      project: clientCopy(cur, sharedBy(settingsOn(cur, s.settings)), opts),
      // going round what the app has pointed out ends with it, and nothing that was marked or lit up for that is left on the drawing
      ui: { ...s.ui, looking: undefined, target: undefined, highlightCables: [], solo: s.ui.looking ? undefined : s.ui.solo, viewAs: true, tool: 'select', selection: null, panel: 'none', pickGroup: undefined, pickWall: false, cableDraft: undefined, chainFrom: undefined, tab: s.ui.tab === 'more' ? 'model' : s.ui.tab },
    }))
  },

  async lookAt(p, to, walk) {
    const from = wayBack(get())
    await inTurn(async () => {
      await onItsWay(p.name, p.points?.length)
      await shelfFirst(p)
      await get().save()
      leaveClientView()
      show(worked(p))
      set((s) => ({ ui: { ...s.ui, from } }))
      if (to) get().goTo(to, walk)
    })
  },

  async openProject(id) {
    const row = get().index.find((m) => m.id === id)
    // said at once, even while the one before it is still on its way
    opening(row?.name)
    let noted: Promise<void> | undefined
    await inTurn(async () => {
      try {
        await onItsWay(row?.name, row?.counts?.points)
      } catch {
        return get().toastWith(NOT_DOWNLOADED, { label: 'Load again', run: () => window.location.reload() })
      }
      await get().save()
      leaveClientView()
      const kv = await storage()
      const read = () => kv.get<Project>(`project:${id}`).catch(() => undefined)
      const line = () => get().index.find((m) => m.id === id)
      const was = line()
      let raw = await read()
      if (raw) await shelfFirst(raw)
      // something was done to the job on the screen while this was being read: that is kept as well, and it may be this very job. Or a newer copy of it has come in
      if (get().dirty || line() !== was) {
        await get().save()
        raw = await read()
      }
      if (!raw) return get().toast('That job could not be loaded.')
      try {
        show(worked(raw))
      } catch {
        return get().toast('That job is damaged and could not be opened. It is still on this device: use its download button to save a copy.', 8000)
      }
      noted = kv.set('last', id)
    })
    await noted
  },

  async closeProject() {
    await inTurn(async () => {
      await get().save()
      leaveClientView()
      // the folder it was picked from is the one that is open when the list is gone back to
      set((s) => ({ project: null, past: [], future: [], ui: { ...baseUi(), jobsAt: s.ui.jobsAt, jobsSide: s.ui.jobsSide, screen: 'home' } }))
    })
    const kv = await storage()
    await kv.del('last')
  },

  async deleteProject(id) {
    const kv = await storage()
    set((s) => ({ index: s.index.filter((m) => m.id !== id) }))
    if ((get().own ?? get().project)?.id === id) set({ project: null, own: null, dirty: false, past: [], future: [], ui: { ...baseUi(), screen: 'home' } })
    // its photos are cleared away later, once no other build is found to be using them
    await Promise.all([kv.del(`project:${id}`), kv.del(`meta:${id}`)])
    tellOthers()
  },

  async binProject(id) {
    // what has just been typed goes with it
    if ((get().own ?? get().project)?.id === id) await get().save()
    const kv = await storage()
    const line = await keepInBin(kv, id)
    await get().deleteProject(id)
    if (line) set((s) => ({ bin: [line, ...s.bin] }))
  },

  async unbin(key) {
    await withJob()
    const kv = await storage()
    const raw = await kv.get<Project>(BIN + key).catch(() => undefined)
    if (!raw) {
      get().toast('That one could not be brought back.')
      return undefined
    }
    const was = migrate(raw)
    // the one that took its place is still here: this goes beside it
    const taken = get().index.some((m) => m.id === was.id)
    const p: Project = taken ? { ...was, id: uid(), name: `${was.name} (earlier version)` } : was
    await put(kv, p)
    await get().emptyBin(key)
    tellOthers()
    return p.id
  },

  async emptyBin(key) {
    const kv = await storage()
    const gone = get().bin.filter((b) => key === undefined || b.key === key)
    set((s) => ({ bin: s.bin.filter((b) => !gone.includes(b)) }))
    for (const b of gone) await Promise.all([kv.del(BIN + b.key), kv.del(BIN_LINE + b.key)])
  },

  async duplicateProject(id, first) {
    if (barred()) return
    await withJob()
    // what has just been typed goes into the copy too
    await get().save()
    const kv = await storage()
    const kept = await kv.get<Project>(`project:${id}`).catch(() => undefined)
    if (!kept) {
      get().toast('That job could not be loaded.')
      return
    }
    // brought up to date and then copied: what comes out of bringing it up to date cannot be written on
    const raw = first ? structuredClone(migrate(kept)) : kept
    first?.(raw)
    // a job begun from one of the app's examples is a real one. Its papers are not, nor what was explained on it, the make of anything, the plan it was traced from, or a building or a road that is named after a place that is made up
    const sample = !!raw.example
    if (sample && first) {
      for (const k of ['example', 'explains', 'wishes', 'quote', 'quotes'] as const) delete raw[k]
      // whose network it is on is worked out for the real place, or asked for there
      raw.supply.dno = ''
      for (const b of raw.boards) b.make = ''
      for (const a of raw.assets) a.make = a.model = ''
      for (const l of raw.buildings.flatMap((b) => b.levels)) delete l.underlay
      const place = `${kept.name} ${kept.siteAddress}`
      for (const b of raw.buildings) if (place.includes(b.name)) b.name = 'Building'
      for (const r of raw.roads ?? []) if (place.includes(r.name)) r.name = ROAD_KIND[r.kind].label
    }
    // the certificates issued for the first job belong to it alone; drafts go along, with numbers of their own
    const { certs, seq } = draftsForCopy(raw.certificates ?? [], Math.max(get().settings.certSeq, highestAny(raw.certificates ?? []) + 1), first && raw)
    const copy: Project = { ...raw, id: uid(), name: first ? raw.name : `${raw.name} (copy)`, created: nowIso(), updated: nowIso(), certificates: certs }
    // a new job: not booked, agreed or paid for because the first one was, and one's own whoever's that was
    delete copy.status
    delete copy.booked
    delete copy.from
    // nobody has looked at anything there yet, nor put anything away: what was said of the first could be hidden here, a reading that fails among it. A drawing that is not to scale still is not
    delete copy.checked
    if (copy.away?.loose) copy.away = { loose: true }
    else delete copy.away
    // its first quote comes too, with a number of its own; what else was charged for on that job does not
    delete copy.quote
    delete copy.quotes
    if (raw.quote && !raw.quote.direct) {
      const trade = tradeOf(get().settings)
      const at: Project = { ...copy, quote: raw.quote }
      const q = copyPaper(at, paperId(raw.quote), trade)
      copy.quote = q
      // a copy of an example is one as well, and uses up no number
      if (!sample) get().setSettings((s) => void (s.trade = { ...tradeOf(s), quoteSeq: trade.quoteSeq + 1 }))
    }
    if (certs.length && !(sample && copy.example)) get().setSettings((s) => void (s.certSeq = seq))
    // beside the one it was made from, in the same folder
    const folder = folderOf(filingOf(get().settings), id)
    if (folder) get().setSettings((s) => fileJobs(s, [copy.id], folder))
    // another company's photos are with that company, and the job they are on goes back to them
    if (raw.from) await borrow(pictureIds(raw), raw.from.firm)
    await put(kv, copy)
    tellOthers()
    return copy.id
  },

  async changeOther(id, fn) {
    await withJob()
    if (barred() || (get().own ?? get().project)?.id === id) return false
    const kv = await storage()
    const raw = await kv.get<Project>(`project:${id}`).catch(() => undefined)
    if (!raw) return false
    const was = migrate(raw)
    await put(kv, produce(draftsFollow(produce(was, (d) => void fn(d)), was), (d) => void (d.updated = nowIso())))
    tellOthers()
    return true
  },

  async moveProject(id, name) {
    await withJob()
    await get().save()
    const kv = await storage()
    const onScreen = () => (get().own ?? get().project)?.id === id
    const from = onScreen() ? (get().own ?? get().project) : await kv.get<Project>(`project:${id}`).catch(() => undefined)
    if (!from) return undefined
    const to = uid()
    const as = (q: Project): Project => (q.id === id ? { ...q, id: to, name: name ?? q.name, ...(q.from ? { from: { ...q.from, id: to } } : {}) } : q)
    await put(kv, as(migrate(from)))
    // the guided demo numbers its papers as it goes: once its house is a job like any other, the next one follows on
    passNumbers([as(migrate(from))])
    if (get().settings.filing?.jobs[id]) get().setSettings((s) => carryFiling(s, id, to))
    if (onScreen()) {
      set((s) => ({ project: s.project && as(s.project), own: s.own && as(s.own), past: s.past.map(as), future: s.future.map(as), undone: s.undone.map(as) }))
      await kv.set('last', to)
    }
    // the old one goes only once the new one is safely on the device
    if (!kv.held?.()) await get().deleteProject(id)
    return to
  },

  mutate(fn, coalesce, over) {
    const at = get().project
    if (!at) return
    if (readOnly(get()) && !(proposing && at.shared && !get().own)) {
      // a client's copy, or the job seen as the client sees it: looked at, never changed
      const now = Date.now()
      if (now - lastLockNote > 4000) {
        lastLockNote = now
        get().toast(lookedAt(get()) ? ONLY_AN_EXAMPLE : at.shared ? 'This is a read-only copy — nothing in it can be changed.' : get().locked && !get().own ? STOPPED : 'You are looking at this as the client sees it. Leave the client view to make changes.')
      }
      return
    }
    const merge = coalesce !== undefined && coalesce === get().coalesceKey && (!!over || Date.now() - get().coalesceAt < 1500) && get().past.length > 0
    // a drag is worked out afresh from where it began, not from where it had got to
    const cur = merge && over ? get().past[get().past.length - 1] : at
    const changed = produce(cur, (d) => {
      fn(d)
      // every wired column, post and pillar keeps its record on the asset register
      keepRegister(d)
      // a note goes along with what it was put down on, and outlives it
      if (d.notebook?.length) followNotes(d, cur)
      // what a wall is faced with goes along with the room
      followFacings(d, cur)
      keepNotes(d)
      keepPhotos(d)
      // a loose end goes with the item it was run from
      if (d.tails?.length) d.tails = d.tails.filter((t) => (t.from.t === 'b' ? d.boards : d.points).some((x) => x.id === t.from.id))
    })
    // nothing came of it: there is nothing to undo, and nothing to save
    if (changed === cur || unchanged(changed, cur)) {
      if (cur !== at) get().takeBack(coalesce!)
      return
    }
    // things are dragged from one mark to the next, a few centimetres apart: until it gets there nothing is new
    if (merge && over && lastMove?.job === at && unchanged(changed, lastMove.made)) return
    // the attic goes up and down with the roof, and certificates still being written go with who, where and the supply
    const settled = draftsFollow(settleAttics(changed, cur), cur)
    const next = produce(settled, (d) => {
      sweepLib(d, settled)
      d.updated = nowIso()
    })
    if (!merge) pens.set(cur, penOf(get().ui))
    set((s) => ({
      project: next,
      past: merge ? s.past : [...s.past.slice(-HISTORY + 1), cur],
      future: [],
      undone: merge ? s.undone : s.future,
      coalesceKey: coalesce,
      coalesceAt: Date.now(),
      dirty: true,
      ui: keepUi(s.ui, next),
    }))
    lastMove = over ? { made: changed, job: next } : undefined
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().save(), 700)
  },

  propose(fn, coalesce, over) {
    proposing = true
    try {
      get().mutate(fn, coalesce, over)
    } finally {
      proposing = false
    }
  },

  settle(fn) {
    const at = get().project
    if (!at) return
    const next = produce(at, (d) => void fn(d))
    if (next === at || (JSON.stringify(next.wishes) === JSON.stringify(at.wishes) && JSON.stringify(next.explains) === JSON.stringify(at.explains))) return
    set((s) => ({ project: next, past: [], future: [], undone: [], coalesceKey: undefined, dirty: true, ui: keepUi(s.ui, next) }))
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().save(), 700)
  },

  takeBack(key) {
    const { past, project, coalesceKey, undone } = get()
    if (!project || !past.length || coalesceKey !== key) return
    const back = past[past.length - 1]
    set((s) => ({ project: back, past: past.slice(0, -1), future: undone, coalesceKey: undefined, dirty: true, ui: keepUi(s.ui, back) }))
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().save(), 700)
  },

  undo() {
    // part-way through drawing something it is the last corner that is taken back
    if (!readOnly(get()) && stepBack?.()) return
    const { past, project, future } = get()
    if (!project || past.length === 0 || stuck(get())) return
    const was = past[past.length - 1]
    // an issued certificate has gone out to someone: stepping back does not call it back in
    const kept = keepIssued(project, was, true)
    const before = kept === was ? past.slice(0, -1) : past.slice(0, -1).map((x) => keepIssued(project, x, true))
    // a time of its own, so that this is not taken for the older version it was
    const back = produce(kept, (d) => void (d.updated = nowIso()))
    pens.set(project, penOf(get().ui))
    // a message with something to press speaks of what was put in last, which may be the very thing that has just gone
    set((s) => ({ project: back, past: before, future: [project, ...future], coalesceKey: undefined, dirty: true, ui: keepUi(withPen(s.ui, pens.get(was)), back), said: s.said?.more ? undefined : s.said }))
    if (kept !== was) get().toast('An issued certificate stays issued. To change it, open it and press Amend.', 6000)
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().save(), 700)
  },

  redo() {
    const { past, project, future } = get()
    if (!project || future.length === 0 || stuck(get())) return
    const on = produce(keepIssued(project, future[0], false), (d) => void (d.updated = nowIso()))
    pens.set(project, penOf(get().ui))
    set((s) => ({ project: on, past: [...past, project], future: future.slice(1), coalesceKey: undefined, dirty: true, ui: keepUi(withPen(s.ui, pens.get(future[0])), on) }))
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().save(), 700)
  },

  setUi(patch) {
    if (patch.tool && patch.tool !== get().ui.tool) dropPens()
    set((s) => ({
      ui: {
        ...s.ui,
        // another page chosen: the way back to where this one was jumped to from is done with
        ...((patch.tab && patch.tab !== s.ui.tab) || (patch.screen && patch.screen !== s.ui.screen) ? { from: undefined } : {}),
        // what was in hand off a shelf goes back there when another tool is taken up, and so does what the next one was to be like
        ...(patch.tool && patch.tool !== s.ui.tool ? { placePart: undefined, openingLike: undefined } : {}),
        // which way a certificate is being gone through is said of that one, and not of the next to be opened
        ...('certId' in patch && patch.certId !== s.ui.certId ? { certQuick: undefined } : {}),
        ...('certId' in patch ? { certAt: undefined } : {}),
        ...patch,
        // what is in somebody's own words is proposed, and is not an item to put in
        ...(patch.tool === 'point' && (patch.placeKind ?? s.ui.placeKind) === OTHER ? { placeKind: 'socket2' } : {}),
        // in a copy that cannot be changed there are two tools, the one that picks things out and the tape measure; and in a customer's own, what they would like goes in as well
        ...(patch.tool && patch.tool !== 'select' && patch.tool !== 'measure' && readOnly(s) && !((patch.tool === 'wish' || patch.tool === 'explain') && s.project?.shared && !s.own) ? { tool: 'select' as const } : {}),
        // working the switches gives way to anything else taken up
        ...(s.ui.operate && patch.operate === undefined && ((patch.tool && patch.tool !== 'select') || patch.selection || patch.diagram || patch.pickWall || patch.pickGroup || patch.face === 'wall') ? { operate: false, opAt: undefined } : {}),
      },
    }))
  },

  jump(patch) {
    const s = get()
    const moves = s.ui.screen !== (patch.screen ?? s.ui.screen) || s.ui.tab !== (patch.tab ?? s.ui.tab)
    s.setUi(moves ? { from: wayBack(s), ...patch } : patch)
  },

  setLayers(patch) {
    set((s) => ({ ui: { ...s.ui, layers: { ...s.ui.layers, ...patch } } }))
  },

  setSettings(fn) {
    const before = get().settings
    const next = produce(before, fn)
    if (next === before) return
    set({ settings: next })
    wear(next.theme)
    settingsFrom ??= before
    settingsQueue = settingsQueue.then(writeSettings)
  },

  toast(text, ms = 3200) {
    // the one would lie on top of the other
    opened()
    const id = ++lastSaid
    set({ said: { text, id } })
    setTimeout(() => {
      if (get().said?.id === id) set({ said: undefined })
    }, ms)
  },

  toastUndo(text, more) {
    if (stuck(get()) || !get().past.length) return
    get().toast(text, 7000)
    set((s) => ({ said: s.said && { ...s.said, undo: true, more } }))
  },

  toastWith(text, more, also) {
    get().toast(text, 8000)
    set((s) => ({ said: s.said && { ...s.said, more, also } }))
  },

  changeSettings(text, fn) {
    const before = get().settings
    get().setSettings(fn)
    const after = get().settings
    if (after === before) return
    get().toastWith(text, {
      label: 'Undo',
      run: () => {
        // only what this did: anything typed while the message was up stays, and so does a number given out meanwhile
        const now = get().settings
        const back = threeWays(after, now, before)
        const filing = putBackFiling(now.filing, back.filing)
        get().setSettings((s) => {
          for (const k of Object.keys(s)) if (!(k in back)) delete (s as unknown as Record<string, unknown>)[k]
          Object.assign(s, back, filing ? { filing } : {})
        })
        get().toast('Put back')
      },
    })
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
    // a note with no mark of its own is where the thing is that it is about
    const about = target.t === 'note' ? p.notebook?.find((x) => x.id === target.id) : undefined
    const spot = (about && !noteAt(p, about) && subjectOf(p, about.on)?.target) || target
    if (spot.t === 'point') place(p.points.find((x) => x.id === spot.id))
    else if (spot.t === 'board') place(p.boards.find((x) => x.id === spot.id))
    else if (spot.t === 'asset') place(p.assets.find((x) => x.id === spot.id))
    else if (spot.t === 'obs') place(p.observations.find((x) => x.id === spot.id))
    else if (spot.t === 'wish') place(p.wishes?.find((x) => x.id === spot.id))
    else if (spot.t === 'note') {
      const n = p.notebook?.find((x) => x.id === spot.id)
      place(n && noteAt(p, n))
    } else if (spot.t === 'wall') {
      const f = findWall(p, spot.id)
      place(f && { buildingId: f.b.id, levelId: f.l.id, x: (f.w.a.x + f.w.b.x) / 2, y: (f.w.a.y + f.w.b.y) / 2 })
    } else if (spot.t === 'opening') {
      const f = findOpening(p, spot.id)
      place(f && { buildingId: f.b.id, levelId: f.l.id, x: f.o.x, y: f.o.y })
    } else if (spot.t === 'roofwin') {
      const f = findRoofWindow(p, spot.id)
      place(f && { buildingId: f.b.id, levelId: f.l.id, x: f.w.x, y: f.w.y })
    } else if (spot.t === 'roof') {
      const b = p.buildings.find((x) => x.id === spot.id)
      const part = b && roofForm(b)?.parts[spot.part ?? 0]
      place(part && { buildingId: b.id, levelId: part.levelId, x: part.at.x, y: part.at.y })
    } else if (spot.t === 'building') {
      const b = p.buildings.find((x) => x.id === spot.id)
      if (b) {
        buildingId = b.id
        levelId = b.levels[0]?.id ?? levelId
      }
    } else if (spot.t === 'room') {
      for (const b of p.buildings)
        for (const l of b.levels) {
          const r = l.rooms.find((x) => x.id === spot.id)
          if (r) {
            buildingId = b.id
            levelId = l.id
            const cx = r.poly.reduce((a, q) => a + q.x, 0) / r.poly.length
            const cy = r.poly.reduce((a, q) => a + q.y, 0) / r.poly.length
            pos = { x: cx, y: cy }
          }
        }
    } else if (spot.t === 'stair') {
      for (const b of p.buildings)
        for (const l of b.levels) {
          const st = (l.stairs ?? []).find((x) => x.id === spot.id)
          if (st) {
            buildingId = b.id
            levelId = l.id
            const bb = stairLayout(st, stairCount(st, stairRise(b, l, st))).outline
            pos = { x: bb.reduce((m, q) => m + q.x, 0) / bb.length, y: bb.reduce((m, q) => m + q.y, 0) / bb.length }
          }
        }
    } else if (spot.t === 'cable') {
      const c = p.cables.find((x) => x.id === spot.id)
      const n = c?.a.t === 'p' ? p.points.find((x) => x.id === c.a.id) : p.boards.find((x) => x.id === c?.a.id)
      place(n)
    } else if (spot.t === 'level') {
      for (const b of p.buildings)
        if (b.levels.some((l) => l.id === spot.id)) {
          buildingId = b.id
          levelId = spot.id
        }
    } else if (spot.t === 'ground' || spot.t === 'road') {
      // out of doors everything is on the grounds, in site coordinates
      const g = groundsOf(p)
      const pts = (spot.t === 'ground' ? (p.ground ?? []).find((x) => x.id === spot.id)?.pts : (p.roads ?? []).find((x) => x.id === spot.id)?.pts) ?? []
      if (g && pts.length) {
        buildingId = g.id
        levelId = g.levels[0].id
        pos = { x: pts.reduce((a, q) => a + q.x, 0) / pts.length - g.origin.x, y: pts.reduce((a, q) => a + q.y, 0) / pts.length - g.origin.y }
      }
    } else if (spot.t === 'circuit') {
      // a circuit is everywhere it runs: go to its first point where one is on show already, else to wherever it starts
      const mine = p.points.filter((x) => x.circuitId === spot.id)
      const c = p.circuits.find((x) => x.id === spot.id)
      place(mine.find((x) => x.levelId === levelId) ?? mine[0] ?? p.boards.find((x) => x.id === c?.boardId))
    }
    // it is somewhere in particular on the thing: where a cable goes under the building next door
    place(target.at)
    const sel: Selection =
      target.t === 'room' || target.t === 'point' || target.t === 'board' || target.t === 'asset' || target.t === 'obs' || target.t === 'note' || target.t === 'wish' || target.t === 'cable' || target.t === 'stair' || target.t === 'ground' || target.t === 'road' || target.t === 'wall' || target.t === 'opening' || target.t === 'roofwin'
        ? ({ t: target.t, id: target.id } as Selection)
        : target.t === 'roof'
          ? { t: 'roof', id: target.id, part: target.part ?? 0 }
          : null
    // a circuit is shown on its own, lit up, with its diagram to hand
    const circuit = target.t === 'circuit' ? { solo: target.id, activeCircuitId: target.id, highlightCables: p.cables.filter((k) => k.circuitId === target.id).map((k) => k.id), layers: { ...get().ui.layers, cables: true, points: true } } : {}
    // whatever is gone to is there to be seen, though its sort had been put out of sight, or its circuit
    const asset = target.t === 'asset' ? p.assets.find((x) => x.id === target.id) : undefined
    const kind = asset ? (withFurniture(asset) ? 'furniture' : 'assets') : SORT[target.t]
    const on = (target.t === 'point' ? p.points : target.t === 'cable' ? p.cables : []).find((x) => x.id === target.id)?.circuitId
    set((s) => ({
      ui: {
        ...s.ui,
        screen: 'project',
        tab: 'model',
        ...(s.ui.screen === 'project' && s.ui.tab !== 'model' ? { from: wayBack(s) } : {}),
        // asked for from another page, "show it on the plan" is the plan, whatever was on show there last
        mode: walk ? 'walk' : s.ui.tab !== 'model' || s.ui.screen !== 'project' ? '2d' : s.ui.mode,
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
        ...(kind && !s.ui.layers[kind] ? { layers: { ...s.ui.layers, [kind]: true } } : {}),
        ...(on && (s.ui.solo ? s.ui.solo !== on : s.ui.hidden[on]) ? { solo: undefined, hidden: { ...s.ui.hidden, [on]: false } } : {}),
      },
    }))
  },

  async save(leaving) {
    clearTimeout(saveTimer)
    // the client's view is a copy made for looking at: it is never what gets saved
    const id = get().project?.id
    if (!id || !get().dirty || get().own || lookedAt(get())) return
    const kv = await storage()
    if (!leaving) {
      const there = await kv.get<ProjectMeta>(`meta:${id}`).catch(() => undefined)
      // there is nothing in a customer's copy to have been changed twice over
      if (there && get().project?.id === id && !get().project?.shared && !known.has(there.updated)) clash = true
    }
    // as it stands now, with anything typed while looking
    if (!get().project || !get().dirty || get().own) return
    if (clash) keepBoth()
    const project = keepPrices(get().project!, tradeOf(get().settings))
    known.add(project.updated)
    // Cleared first: an edit made while this is being written marks it dirty again.
    set({ dirty: false, project })
    // in one go, so that both are kept if the page is on its way out. What the device will not take is held and tried again.
    await put(kv, project)
    tellOthers()
    // once something is saved, ask the browser not to clear it when the phone runs short of space
    if (!persistAsked) {
      persistAsked = true
      void requestPersistence()
    }
  },
}))

if (typeof window !== 'undefined') {
  const leaving = () => {
    leavePlace()
    void useStore.getState().save(true)
  }
  window.addEventListener('visibilitychange', () => void (document.visibilityState === 'hidden' && leaving()))
  window.addEventListener('pagehide', leaving)
}

export const useProject = () => useStore((s) => s.project)!
export const useUi = () => useStore((s) => s.ui)
/** Whether wiring and routes that look unusual are to be pointed out: never on what a customer has, nor while it is looked at as they will. */
export const pointsOut = (s: Pick<State, 'settings' | 'project'>): boolean => !!s.settings.hints && !s.project?.shared
export const useHints = () => useStore(pointsOut)

// handy when driving the app from a test or the console
if (import.meta.env.DEV) (globalThis as unknown as { __store?: typeof useStore }).__store = useStore

// The button on a message takes back the last change: once there has been another, or another job is open, it is not for that one.
useStore.subscribe((s, was) => {
  if (s.project !== was.project && s.said?.undo && s.said === was.said) useStore.setState({ said: undefined })
})
