// The 3D view: the job as a doll's house to turn about, and as somewhere to walk round. Here is where the camera is, what
// is done with fingers, keys and the mouse, and the drawing of each frame; what there is to be seen is in scenery.ts.

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { findLevel } from '../elec/routes'
import { bbox, centroid, closestOnSeg, fromSite, insetPoly, levelBelow, levelPoints, pointInPoly, roomForItem, roomsAt, spotsIn, toSite, v } from '../geom/geom'
import { enclosedRooms, levelFootprint, merge, onFloor, overlap, roomsIn, type Region } from '../geom/regions'
import { roofForm } from '../geom/roof'
import { groundHeight, groundPieces, isLine, slopes } from '../model/ground'
import { surfaceOf } from '../model/surfaces'
import { pointKind } from '../model/catalog'
import { findOpening } from '../model/ops'
import type { Hit3D } from '../model/place'
import { type Box, clearPlace, roomLeft } from '../plan/clear'
import type { Ink } from '../plan/ink'
import type { Layers, Target } from '../model/store'
import type { Building, ID, Level, Project, Road, Room, Selection, Stand as RoomStand, Vec2, Vec3 } from '../model/types'
import { guardTap } from '../plan/hit'
import { PointerSet, isMouseWheel, wasTap } from '../plan/pointers'
import { TURF, letGo, pattern } from './finishes'
import type { Lights } from '../model/scenes'
import { type Stand, standClear } from './fit'
import { facing } from './fitted'
import { buildGarden, drape, drapedShape } from './garden'
import { roadArea } from '../model/roadbed'
import { longWay, runAlong, wornOn } from './coverings'
import { beforeStairs, meantOf, type Grip, type Met, type Ray } from './grip'
import { Heap, rgb } from './heap'
import { LampLight } from './lamps'
import { fromStand, outOf, roomById, stayIn } from './calm'
import { atDoorway, inWay, justInside, lookFrom, roomByWall, roomView, standBefore } from './look'
import { mergedMesh } from './mesh'
import { solidInk } from './pen'
import { roofOn, wallAlong, wallOn } from './parts'
import { RANK } from './names'
import { Paint } from './paint'
import { Scenery } from './scenery'
import { mapped, plain, plate } from './solid'
import { Floorcloth, type Underfoot } from './underfoot'
import { EYE, crosses, groundLevel, inTheWay, nearest, outsideOf, recall, remember, roomsBySize, roomOverhead, standingAt, startOnGrounds, stepTo, type Spot, type Standing, type Stood } from './walk'
import { facingWall, hasSpot, picked, placeOf, roomAt, wallAt } from './where'

export interface ViewOpts {
  mode: '3d' | 'walk'
  layers: Layers
  /** The whole building was asked for, and not only shown for what is in hand: the view stands back to take it in. */
  whole: boolean
  /** The buildings of the site are being arranged: the view stands back to take in all of them. */
  site?: boolean
  hidden: Record<ID, boolean>
  solo?: ID
  selection: Selection
  target?: Target
  highlightCables: ID[]
  buildingId: ID
  levelId: ID
  ghost: boolean
  theme: 'dark' | 'light'
  /** The job's own switches are being worked: what is lit and turning, which gangs are pressed (a switch and which of its gangs, `id:0`), and whether it is by daylight. */
  work?: { lit: ReadonlySet<ID>; spin: ReadonlySet<ID>; pressed: ReadonlySet<string>; day: boolean }
  /** The tape measure is out: taps mark where to measure from and to. */
  measuring?: boolean
  /** Whoever asked for this is about to say where to look: the view does not go anywhere of its own accord. */
  hold?: boolean
  /** A floor is being drawn on. */
  floor?: Underfoot
  /**
   * It is only being looked at: a tap does nothing but work a door. `held`: to one room, which nobody walks out of, or with none to the house from
   * outside, which stays in the middle. `stand`: where that room is begun from, where it is not its doorway. `nonce`: changed to go back there.
   */
  calm?: { held: boolean; room?: ID; stand?: RoomStand; nonce?: number }
  /** What is being looked at on the way round what the app has pointed out: marked for as long as it is. */
  pins?: readonly Target[]
  /** What is pointed out in the scene of a job, or is shown by itself. */
  lights?: Lights
}

/** Somewhere on the view, as it is pointed at: what is there, and where that is. */
export interface Found {
  /** What is meant, as the tools know it: `point:<id>`, `opening:<id>`, `wall:<id>`, `room:<id>`, `roof:<building>:<which of its roofs>`, `ground:<id>`. Nothing, for bare grass and for the sky. */
  hit: string | null
  /** It is one of the small things, and the place is right on it and not just beside. */
  right?: boolean
  /** The wall, floor or ceiling there. Out of doors the ground is the floor of the grounds, where the site has any. */
  on: Hit3D | null
  /** The wall itself, where that is glass and `on` is what is seen through it. */
  glass?: Hit3D
  /** Where on the site it is, and how high. */
  at?: Vec3
  /** A floor seen from above, to go and stand on. `best`: somewhere better to stand in the room it is in. */
  floor?: { b: Building; l: Level; best?: Spot }
  /** The ground outside, to go and stand on. */
  outdoors?: boolean
  /** The wall there, to be looked at or behind. */
  wall?: WallSpot
  /** The end of a roof, which is as upright as the wall that it goes on from: where on the plan of the building, how high, and which way it looks. */
  end?: { at: Vec2; up: number; out: Vec2 }
}

/**
 * The tools that things are drawn and changed with, while they have the view to work in. They are asked first about every finger,
 * pen and mouse that comes down on it; places are in dots from its top left corner.
 */
export interface Hands {
  /** Something has come down on the view, or on one of the handles drawn over it. Says whether a tool takes hold: where it goes is then no longer the view's to follow. */
  down(x: number, y: number, handle?: string): boolean
  move(x: number, y: number): void
  up(x: number, y: number): void
  /** What was in hand has been dropped: by a second finger, or because the screen took the touch for something else. `keep`: only the letting go was missed. */
  drop(keep?: boolean): void
  /** The mouse, with no button down — or nowhere, when it has left the view. */
  hover(x?: number, y?: number): void
  /** A tap. `wide` is how far off something small it can land and still be meant for it. Says whether the tools have dealt with it. */
  tap(x: number, y: number, wide: number): boolean
  /** The view has been drawn afresh, from wherever it is seen now. */
  drawn(): void
}

/** What the tape measure says: straight from one mark to the other, along the level, up or down, and each mark's height off the floor under it. */
export interface Measured {
  from: number
  to?: { straight: number; along: number; up: number; high: number }
}

/** A stretch of wall in front of the camera: the storey it is on, and a place on it in the building's own plan. */
export interface WallSpot {
  buildingId: ID
  levelId: ID
  at: Vec2
  /** The way the side of it that is seen looks. */
  out?: Vec2
}

export interface Pose {
  x: number
  z: number
  y: number
  yaw: number
  levelId: ID
  buildingId: ID
}

export interface ViewerEvents {
  /** Something was tapped to be picked, or nothing was. */
  onPick(sel: Selection): void
  /** A door has been tapped while the 3D is only being looked at. */
  onDoor?(id: ID): void
  /** The same, before anything is made of it: where on the view, and all that there is to say of the place. Says whether that was all that was wanted of it. */
  onTap?(at: Vec2, f: Found): boolean
  onPose(p: Pose | null): void
  onLevel(buildingId: ID, levelId: ID): void
  /** Close enough to what was being looked for to call it found. */
  onArrive?(t: Target): void
  /** What is under the cross in the middle of the view, whenever that changes. */
  onLook?(sel: Selection): void
  /** A place on the floor has been marked to walk to, or is no longer. */
  onAim?(on: boolean): void
  onMeasure?(m: Measured | null): void
  /** On foot, a floor, a wall or a ceiling was tapped: what it is part of, which may be wanted to change it, or the wall to look behind. */
  onNear?(f: Found): void
  /** A floor was tapped while looking in from outside: how somebody would stand there, to walk on from it. Nothing, once it is no longer marked; `go` when it has been asked to go there. */
  onFloor?(at: Stood | undefined, go?: boolean): void
  /** The graphics have been taken away, and have not been given back. */
  onLost?(): void
}

const SKY_TOP = 0x4b8fdc
const SKY_HORIZON = 0xd4e6f6
const NIGHT = 0x0a0f18

/** Let go of the shapes and the colours of something that has been taken away. The patterns are shared, and stay. */
function disposeTree(o: THREE.Object3D) {
  o.traverse((n) => {
    const m = n as THREE.Mesh
    m.geometry?.dispose()
    // what somebody has chosen to lay it with is the paint's, and is wanted again
    for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) if (!x.userData.of) x.dispose()
  })
}

/** How much the camera takes in from top to bottom, in degrees. */
const LENS = 62
/** What of all that lies over the view a building is to be clear of when it is stood back from: what stays there while it is worked on. */
const TOOLS = '.dock, .things:not([data-moved]), .finishes:not([data-moved]), .tray, .wirebar, .hint, .pick-bar, .hud-actions, .scene-panel, .scene-bar'
/** And what has one side of it to itself for as long as it is up: a menu, and what is said and done in the scene of a job. */
const MENUS = '.things:not([data-moved]), .finishes:not([data-moved]), .scene-panel, .scene-bar'

/** How much less sharply it is drawn while moving, in steps, on something that cannot otherwise keep up. */
const SHARP = [1, 0.8, 0.62, 0.5]
/** Slower than this between one frame and the next, and it is seen to stutter. Milliseconds. */
const SLOW = 27

export class Viewer {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private orbit: OrbitControls
  private paint = new Paint()
  /** The buildings and everything in them. */
  private scenery = new Scenery(this.paint)
  private marks = new THREE.Group()
  /** Roads, paths and yards, laid on the ground. */
  private roads = new THREE.Group()
  /** The garden: lawns, patios, decking, beds and the rest, each at its own height. */
  private garden = new THREE.Group()
  /** Garden surfaces that can be tapped to walk to, and the fences and hedges, which cannot. */
  private gardenTops: THREE.Object3D[] = []
  private fences: THREE.Object3D[] = []
  /** Lays the rough grass round about a garden, with holes in it for any cellars. */
  private roughGrass?: (holes: Vec2[][]) => THREE.Group
  private gardenRough: THREE.Object3D[] = []
  private ground: THREE.Mesh
  private grass: THREE.Mesh
  private sky: THREE.Mesh
  private fog = new THREE.Fog(SKY_HORIZON, 90, 520)
  private grid: THREE.GridHelper
  /** The sides of the hole a cellar is dug in, and the rough grass round a garden, which has to be cut away for it. */
  private lid = new THREE.Group()
  private cloth = new Floorcloth()
  private p: Project | null = null
  private opts: ViewOpts | null = null
  private raf = 0
  private dirty = true
  private last = performance.now()
  private keys = new Set<string>()
  /** Off the page for now, and doing nothing until it is wanted again. */
  away = true
  /** Only just put back on it. */
  private back = false
  /** The size of what the view from outside was last set to take in. */
  private framed = ''
  /** What lies over the view that is no part of it: the tools, their bars, the details of something. All of it, or only of a kind. */
  atop: (what?: string) => Box[] = () => []
  /** Where that was taken from, and whether of the one building by itself: it is kept clear of the tools for as long as nobody has moved it. */
  private posed: (Stand & { alone: boolean }) | null = null
  /** The view from outside on its way from one place to another. */
  private swing: { from: Stand; to: Stand; t: number; secs: number } | null = null
  /** Slid over for what was picked not to lie under its own details: from where, and to where. */
  private aside: { from: Stand; to: Stand } | null = null
  /** The last tap, and when. */
  private tapped: (Vec2 & { when: number }) | null = null
  private disposed = false
  // walk state
  pos = new THREE.Vector3(2, EYE, 2)
  yaw = 0
  pitch = 0
  private walkLevel: ID = ''
  private walkBuilding: ID = ''
  /** How many times bigger than the usual the site is: how far off it can be seen from, and where the haze begins, go by it. */
  private big = 1
  /** How far it is across, metres. */
  private across = 0
  /** Height of whatever is underfoot: a floor, a step or a landing. The eye follows it smoothly. */
  private floorY = 0
  joy = { x: 0, y: 0 }
  /** On the way to somewhere. `look` goes once the person has turned to look somewhere else on the way. */
  private tween: { from: THREE.Vector3; to: THREE.Vector3; yaw0: number; yaw1: number; pitch0: number; pitch1: number; t: number; dur: number; look: boolean } | null = null
  private drag: { id: number; x: number; y: number; sx: number; sy: number; moved: boolean; timeStamp: number } | null = null
  /** Every finger (or mouse, or pen) down on the view. */
  private ptrs = new PointerSet()
  /** A second finger has joined the first: whatever this turns out to be, it is no tap. */
  private many = false
  /** Two fingers down: which way they lie from each other, how far round they have gone, and whether that is far enough to be meant. */
  private twist: { lie: number; by: number; on: boolean } | null = null
  private lastTap = 0
  /** The tools, while there are any in use. */
  hands: Hands | null = null
  /** The finger, pen or mouse one of them has hold of, and where it has got to. */
  private held: { id: number; x: number; y: number; moved: boolean } | null = null
  /** Where the mouse is, over the view with nothing held down, until the tools have been told. */
  private over: Vec2 | null = null
  /** The handle a press has landed on, until it has been handed on with it. */
  private handle?: string
  /** A finger is being given over to the camera's own controls. */
  private passing = false
  private targetPos: THREE.Vector3 | null = null
  private beacon: THREE.Group | null = null
  private beaconSig = ''
  /** The marks throb for a while and are then still: nothing is drawn that has not changed. */
  private throbTill = 0
  /** What has just been arrived at, lit up for a moment. */
  private found: { mesh: THREE.Mesh; till: number } | null = null
  private pins = new THREE.Group()
  /** Somewhere on the floor that has been tapped: tapped again, that is where to go. */
  private aim: { mesh: THREE.Mesh; at: THREE.Vector3; till: number; go: () => void } | null = null
  private tape: { a: THREE.Vector3; b?: THREE.Vector3; aHigh: number; group: THREE.Group } | null = null
  private lookAt = 0
  private looked = ''
  private lookSent = ''
  markerEl: HTMLElement | null = null
  private lastPose = 0
  private poseSent = ''
  /** What the ground, the roads and the size of it all were last laid out for. */
  private was = { ground: undefined as unknown, shown: undefined as unknown, laid: '', roads: undefined as unknown, paved: '', lie: -1, far: undefined as unknown, sized: '', holes: '', cut: '', rough: undefined as unknown }
  /** How often the lie of the land has changed. */
  private lie = 0
  /** The garden and the roads have not been laid yet: there is only grass. */
  private bare = true
  private ro: ResizeObserver
  /** The lights that are always there, each with how bright it is by day. */
  private daylight: THREE.Light[] = []
  private lamps?: LampLight
  private el!: HTMLElement
  private ev!: ViewerEvents
  /** How sharply it is drawn just now, how long each frame has been taking, and how many there have been one after another. */
  private pace = { step: 0, ms: 16, run: 0, still: 0 }

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(this.full())
    this.camera = new THREE.PerspectiveCamera(LENS, 1, 0.1, 600)
    this.camera.position.set(12, 12, 14)
    this.paint.changed = () => (this.dirty = true)
    // before the camera's own controls: what a tool takes hold of is not to turn the view about as well
    this.renderer.domElement.addEventListener('pointerdown', this.onDown)
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement)
    this.orbit.enableDamping = true
    this.orbit.dampingFactor = 0.12
    this.orbit.maxPolarAngle = Math.PI / 2 - 0.03
    this.orbit.minDistance = 1.5
    this.orbit.maxDistance = 220
    this.orbit.zoomToCursor = true
    // slid about, it goes along the ground, as far as the fingers do: left to itself it goes up and down as well, and before long is underneath
    this.orbit.screenSpacePanning = false
    const own = this.orbit as unknown as { _pan(x: number, y: number): void }
    const pan = own._pan.bind(own)
    own._pan = (x, y) => pan(x, y / Math.max(0.25, Math.cos(this.orbit.getPolarAngle())))
    this.orbit.addEventListener('change', () => (this.dirty = true))

    const sky = new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.15)
    const sun = new THREE.DirectionalLight(0xffffff, 1.25)
    sun.position.set(18, 30, 12)
    const fill = new THREE.DirectionalLight(0xffffff, 0.45)
    fill.position.set(-14, 12, -20)
    this.daylight = [sky, sun, fill]
    this.daylight.forEach((l) => {
      l.userData.k = l.intensity
      this.scene.add(l)
    })

    this.ground = new THREE.Mesh(plain(800), new THREE.MeshLambertMaterial({ color: 0x1b2430 }))
    this.ground.position.y = -0.03
    this.ground.userData = { t: 'ground' }
    this.scene.add(this.ground)
    this.grid = new THREE.GridHelper(400, 400, 0x3a4a60, 0x263243)
    this.grid.position.y = -0.02
    ;(this.grid.material as THREE.Material).transparent = true
    ;(this.grid.material as THREE.Material).opacity = 0.5
    this.scene.add(this.grid)

    // the outside: grass underfoot and a sky that pales towards the horizon
    this.grass = new THREE.Mesh(plain(1200), new THREE.MeshLambertMaterial({ map: pattern('grass') }))
    this.grass.position.y = -0.03
    this.grass.userData = { t: 'ground' }
    this.scene.add(this.grass)
    const dome = new THREE.SphereGeometry(540, 32, 16)
    const top = new THREE.Color(SKY_TOP)
    const low = new THREE.Color(SKY_HORIZON)
    const tint: number[] = []
    const at = dome.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const c = low.clone().lerp(top, Math.pow(Math.max(0, at.getY(i) / 540), 0.55))
      tint.push(c.r, c.g, c.b)
    }
    dome.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3))
    this.sky = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }))
    this.sky.renderOrder = -1
    this.scene.add(this.sky)
    this.scene.add(this.garden, this.roads, this.scenery.group, this.marks, this.lid, this.cloth.group)

    const dom = this.renderer.domElement
    dom.addEventListener('pointermove', this.onMove)
    dom.addEventListener('pointerup', this.onUp)
    dom.addEventListener('pointercancel', this.onCancel)
    dom.addEventListener('pointerleave', this.onLeave)
    dom.addEventListener('wheel', this.onWheel, { passive: false })
    dom.addEventListener('contextmenu', (e) => e.preventDefault())
    // a graphics context that was lost and has come back is blank until something is drawn on it
    dom.addEventListener('webglcontextlost', this.onLost)
    dom.addEventListener('webglcontextrestored', this.onRestored)
    this.ro = new ResizeObserver(() => this.resize())
  }

  /** Put it on the page, to carry on from where it was. */
  show(el: HTMLElement, ev: ViewerEvents) {
    this.rest()
    this.el = el
    this.ev = ev
    this.away = false
    el.appendChild(this.renderer.domElement)
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    this.ro.observe(el)
    // whoever it tells has heard nothing yet
    this.poseSent = this.lookSent = this.looked = '?'
    this.last = performance.now()
    this.back = true
    this.resize()
    this.raf = requestAnimationFrame(this.loop)
  }

  /** Take it off the page: nothing is drawn, and nothing is heard, until it is put back. */
  rest() {
    if (this.away) return
    this.keepPlace()
    this.dropAim()
    this.dropTape()
    this.dropFound()
    this.joy = { x: 0, y: 0 }
    this.keys.clear()
    this.drag = this.held = this.over = null
    this.hands = null
    this.markerEl = null
    this.away = true
    cancelAnimationFrame(this.raf)
    this.ro.disconnect()
    window.removeEventListener('keydown', this.onKey)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    this.renderer.domElement.remove()
  }

  /** Whether the graphics card has let go of it, as a phone does with what has been out of sight for a while. */
  get lost() {
    return this.disposed || this.renderer.getContext().isContextLost()
  }

  /** Make a note of where the walk has got to, to go back to. */
  private keepPlace() {
    if (this.opts?.mode !== 'walk' || !this.p) return
    const to = this.tween?.to ?? this.pos
    remember(this.p.id, { x: to.x, z: to.z, y: this.floorY, yaw: this.tween?.look ? this.tween.yaw1 : this.yaw, pitch: this.tween?.look ? this.tween.pitch1 : this.pitch, buildingId: this.walkBuilding, levelId: this.walkLevel })
  }

  dispose() {
    if (this.disposed) return
    this.rest()
    this.disposed = true
    this.orbit.dispose()
    this.lamps?.dispose()
    this.scenery.dispose()
    disposeTree(this.scene)
    this.paint.dispose()
    // the patterns are kept for the next time, but not in this one's hands
    letGo()
    this.renderer.dispose()
    // hand the graphics context back now: a browser allows only a few at a time, and would otherwise keep this one until the canvas is collected
    this.renderer.forceContextLoss()
  }

  private onLost = () => {
    // most of the time it is given back in a moment
    setTimeout(() => !this.away && this.lost && this.ev.onLost?.(), 3000)
  }
  private onRestored = () => {
    this.dirty = true
  }

  /** As sharp as the screen is, up to where nobody could tell the difference. */
  private full = () => Math.min(window.devicePixelRatio || 1, 2)

  private resize() {
    const w = this.el.clientWidth || 1
    const h = this.el.clientHeight || 1
    const sharp = this.full() * SHARP[this.pace.run ? this.pace.step : 0]
    const c = this.renderer.domElement
    const same = this.renderer.getPixelRatio() === sharp && c.width === Math.floor(w * sharp) && c.height === Math.floor(h * sharp)
    if (!same) {
      this.renderer.setPixelRatio(sharp)
      this.renderer.setSize(w, h, false)
    }
    this.camera.aspect = w / h
    this.widen()
    this.dirty = true
    // another size wipes it clean: drawn again there and then, it never shows empty as the screen is shared out or folded
    if (!same && this.opts && this.p && !this.away && !this.lost) this.draw(performance.now(), 0)
  }

  /** How much is taken in from top to bottom: more of it to somebody walking with a phone held upright, who would otherwise see hardly anything to either side. */
  private widen() {
    const upright = this.opts?.mode === 'walk' && this.camera.aspect < 1.2
    this.camera.fov = upright ? Math.max(LENS, Math.min(80, (Math.atan(Math.tan((56 * Math.PI) / 360) / this.camera.aspect) * 360) / Math.PI)) : LENS
    this.setAside(this.camera, this.lean.now)
  }

  /** The middle of what is seen, moved over from the middle of the screen: how far to the left, and how far up. */
  private lean = { now: v(0, 0), to: v(0, 0) }
  private setAside(cam: THREE.PerspectiveCamera, { x, y }: Vec2) {
    const [w, h] = [this.el.clientWidth || 1, this.el.clientHeight || 1]
    if (x || y) cam.setViewOffset(w, h, x, y, w, h)
    else cam.clearViewOffset()
    cam.updateProjectionMatrix()
  }
  /** A menu has one side of the view for as long as it is up: what is looked at is in the middle of what that leaves. */
  leanFor(menu = MENUS) {
    const r = roomLeft(this.el.clientWidth, this.el.clientHeight, this.atop(menu))
    const to = v(Math.round((r.right - r.left) / 2), Math.round((r.bottom - r.top) / 2))
    if (to.x === this.lean.to.x && to.y === this.lean.to.y) return
    this.lean.to = to
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) this.lean.now = to
    this.widen()
    this.dirty = true
  }
  private leanOn(dt: number) {
    const { now, to } = this.lean
    const [dx, dy] = [to.x - now.x, to.y - now.y]
    if (!dx && !dy) return
    const k = Math.hypot(dx, dy) < 1 ? 1 : Math.min(1, dt * 14)
    this.lean.now = v(now.x + dx * k, now.y + dy * k)
    this.widen()
    this.dirty = true
  }

  // ───────────────────────── Bringing it up to date ─────────────────────────

  update(p: Project, o: ViewOpts) {
    const prev = this.opts
    const modeChanged = !prev || prev.mode !== o.mode || this.p?.id !== p.id
    if (modeChanged) this.keepPlace()
    else if (o.mode === 'walk' && this.p !== p) this.liftWith(p)
    this.p = p
    this.opts = o
    this.light(o)
    const garden = !!p.ground?.length || this.garden.children.length > 0
    // what stands out of doors goes up and down with the ground
    if (this.was.ground !== p.ground && garden) this.lie++
    this.was.ground = p.ground
    this.scenery.update(p, o, this.lie)
    // how much there is to take in: more when a building, a road or a garden goes further out
    const sized = `${this.scenery.shape}|${this.lie}`
    if (this.was.far !== p.roads || sized !== this.was.sized) this.stretch(p)
    this.was.far = p.roads
    this.was.sized = sized
    // a site is not kept waiting for its ground either: that is laid once there is a picture of the building that is looked at
    if (!this.scenery.unfinished || this.drawnOnce) this.layGround()
    else this.showGround()
    this.paint.tidy(this.scene)
    this.buildBeacon()
    this.buildPins()
    this.applyWork()
    this.cloth.lay(o.floor, () => (this.dirty = true))

    const back = this.back
    this.back = false
    if (modeChanged || (back && (o.mode === 'walk' || this.framed !== this.extent()))) {
      // a thumb left on the joystick when the walk ended must not carry on walking the next time
      this.joy = { x: 0, y: 0 }
      this.orbit.enabled = o.mode === '3d'
      this.dropAim()
      this.dropTape()
      this.widen()
      if (o.mode === 'walk') this.enterWalk()
      else this.frameBuilding()
    } else if (!o.hold && !o.calm?.held) this.follow(prev, o)
    this.keepHeld(modeChanged ? undefined : prev?.calm, o)
    if (!o.measuring) this.dropTape()
    this.dirty = true
  }

  // ───────────────────────── Held to one room, or to the house ─────────────────────────

  /** The house that is kept in the middle of the view: where the middle of it is, and how far it goes to each side of that. */
  private homed: { at: THREE.Vector3; half: { w: number; h: number; d: number }; turned: number } | null = null

  /** Go to the room that is asked for, or stand back from the house. `was`: what it was held to before, in the same view. */
  private keepHeld(was: ViewOpts['calm'], o: ViewOpts) {
    const to = o.calm
    const out = !!to?.held && o.mode === '3d'
    this.orbit.enablePan = !out
    this.orbit.zoomToCursor = !out
    if (!out && this.homed) {
      this.homed = null
      this.orbit.minDistance = 1.5
      this.orbit.maxDistance = 220 * this.big
    }
    if (!to?.held) return
    if (out) {
      if (!this.homed || !was?.held) this.faceHouse(!!was)
      return
    }
    if (!to.room || (was?.held && was.room === to.room && was.nonce === to.nonce)) return
    const loc = roomById(this.p!, to.room)
    if (!loc) return
    const { b, l, r } = loc
    // whoever is in it already goes on from where they are, unless they ask to begin again
    if (was && !to.nonce && this.walkLevel === l.id && pointInPoly(fromSite(b, v(this.pos.x, this.pos.z)), r.poly)) return
    this.lookIn(b, l, r, to.stand, !!was && this.walkLevel === l.id)
  }

  /** Stand where a room is begun from: where somebody chose, in its doorway, or else wherever there is the most of it to be seen. */
  private lookIn(b: Building, l: Level, r: Room, stand: RoomStand | undefined, slowly: boolean) {
    const own = fromStand(b, r, stand)
    const seen = own ? undefined : (atDoorway(this.p!, b, l, r, this.scenery.barriers) ?? (b.grounds ? undefined : roomView(this.p!, b, l, r, this.scenery.barriers)))
    const at = own?.at ?? seen?.at ?? toSite(b, this.standIn(b, l, r))
    const mid = seen?.look ?? { x: toSite(b, centroid(r.poly)).x, y: l.elevation + EYE - 0.25, z: toSite(b, centroid(r.poly)).y }
    const on = nearest(this.standing(at.x, at.y).filter((c) => c.levelId === l.id), l.elevation)
    const y = on?.y ?? l.elevation
    const [yaw, pitch] = own ? [own.yaw, own.pitch] : [Math.atan2(mid.x - at.x, mid.z - at.y), Math.atan2(mid.y - (y + EYE), Math.hypot(mid.x - at.x, mid.z - at.y) || 1)]
    if (slowly) {
      this.setWalkLevel(b.id, l.id)
      const eye = new THREE.Vector3(at.x, y + EYE, at.y)
      return this.flyTo(eye, eye.clone().add(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))))
    }
    this.put(at.x, at.y, y, b.id, l.id)
    this.yaw = yaw
    this.pitch = Math.max(-1.2, Math.min(1.2, pitch))
    this.applyWalkCamera()
  }

  /** Stand back from the house with the middle of it in the middle of the view, from whichever side it is being looked at, and with room for all of it whichever way it is turned. */
  private faceHouse(slowly: boolean) {
    const p = this.p!
    const b = p.buildings.find((x) => x.id === this.opts!.buildingId && !x.grounds) ?? p.buildings.find((x) => !x.grounds)
    if (!b) return
    const pts = b.levels.flatMap((l) => levelPoints(l, b))
    const bb = pts.length ? bbox(pts) : { minX: 0, minY: 0, maxX: 8, maxY: 6 }
    const top = Math.max(2.5, roofForm(b)?.top ?? 0, ...b.levels.map((l) => l.elevation + l.height))
    const mid = toSite(b, v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2))
    const half = { w: Math.max(1, (bb.maxX - bb.minX) / 2), h: top / 2, d: Math.max(1, (bb.maxY - bb.minY) / 2) }
    const at = new THREE.Vector3(mid.x, half.h, mid.y)
    this.homed = { at, half, turned: (b.rotation * Math.PI) / 180 }
    const way = this.camera.position.clone().sub(this.orbit.target)
    if (!slowly || way.length() < 0.1) way.set(0.75, 0.55, 1.15)
    way.normalize().setY(Math.max(0.2, Math.min(0.7, way.y))).normalize()
    const up = (this.camera.fov * Math.PI) / 360
    const across = Math.atan(Math.tan(up) * (this.camera.aspect || 1))
    const far = (Math.hypot(half.w, half.h, half.d) / Math.sin(Math.min(up, across))) * 0.94
    this.orbit.maxDistance = Math.max(far * 3, 60)
    this.orbit.minDistance = 0.5
    this.posed = null
    this.aside = null
    this.goStand({ at, cam: at.clone().addScaledVector(way, far) }, slowly)
  }
  /** As close to the house as anybody can come from the side that they are on, without going in through the wall. */
  private hug() {
    const h = this.homed
    if (!h || this.swing) return
    const way = this.camera.position.clone().sub(h.at).normalize()
    const [c, s] = [Math.cos(h.turned), Math.sin(h.turned)]
    this.orbit.minDistance = outOf(h.half, { x: way.x * c + way.z * s, y: way.y, z: way.z * c - way.x * s }) + 0.9
  }

  /** What there is underfoot out of doors, laid again as far as something about it has changed. */
  private layGround() {
    const p = this.p!
    this.bare = false
    // buildings stand on the garden and are cut out of it: it is laid again when one of those cuts has changed, and not for a door or a wall upstairs
    const shown = p.ground?.length || this.garden.children.length ? groundPieces(p) : undefined
    const laid = shown ? wornOn(p.ground, p) : ''
    if (shown && (shown !== this.was.shown || laid !== this.was.laid)) {
      this.was.shown = shown
      this.was.laid = laid
      disposeTree(this.garden)
      this.garden.clear()
      const built = buildGarden(p, () => pattern('grass'), this.paint)
      this.garden.add(built.group)
      this.gardenTops = built.tops
      this.fences = built.lines
      this.roughGrass = built.rough
    }
    const paved = wornOn(p.roads, p)
    if (this.was.roads !== p.roads || this.was.lie !== this.lie || this.was.paved !== paved) this.buildRoads()
    this.was.roads = p.roads
    this.was.paved = paved
    this.was.lie = this.lie
    this.openGround()
    this.showGround()
  }

  private showGround() {
    const out = this.opts!.layers.outside
    this.sky.visible = out
    // where a garden has been laid, the ground around it is part of the garden: cut away for whatever is sunk into it
    this.grass.visible = out && !this.gardenTops.length
    this.garden.visible = out
    this.ground.visible = !out
    this.grid.visible = !out && !this.grid.userData.off
    for (const m of this.lid.children) if (m instanceof THREE.Group) m.visible = out
  }

  /** How big the building being worked on is, to the nearest metre: grown while the plan was being drawn, it is stood back from again. */
  private extent(): string {
    const b = this.p?.buildings.find((x) => x.id === this.opts?.buildingId)
    const pts = b?.levels.flatMap((l) => levelPoints(l, b)) ?? []
    return `${b?.id}|${b?.grounds ? this.across.toFixed() : pts.length ? Object.values(bbox(pts)).map((n) => n.toFixed()) : ''}`
  }

  /** The time of day, the sky and the backdrop. */
  private light(o: ViewOpts) {
    const night = !!o.work && !o.work.day
    const out = o.layers.outside
    this.fog.color.set(night ? NIGHT : SKY_HORIZON)
    ;(this.sky.material as THREE.MeshBasicMaterial).color.set(night ? 0x1a2338 : 0xffffff)
    for (const l of this.daylight) l.intensity = l.userData.k * (night ? 0.17 : 1)
    this.paint.night(night)
    this.scene.background = new THREE.Color(night ? NIGHT : out ? SKY_HORIZON : o.theme === 'light' ? 0xdfe6ee : 0x0c1118)
    ;(this.ground.material as THREE.MeshLambertMaterial).color.set(o.theme === 'light' ? 0xc9d2dc : 0x18212c)
    this.scene.fog = out ? this.fog : null
  }

  /** The storey being walked round has been raised or lowered, by a change to its height or to one below it: whoever is on it goes with it. */
  private liftWith(p: Project) {
    const was = findLevel(this.p!, this.walkBuilding, this.walkLevel)?.l.elevation
    const now = findLevel(p, this.walkBuilding, this.walkLevel)?.l.elevation
    if (was === undefined || now === undefined || Math.abs(now - was) < 1e-6) return
    this.floorY += now - was
    this.pos.y += now - was
    if (this.tween) for (const q of [this.tween.from, this.tween.to]) q.y += now - was
  }

  private quiet = ''
  /** The next change to this storey comes of something done in the view itself: the view is to stay as it is. */
  stay(levelId: ID) {
    this.quiet = levelId
  }

  /** Another building or storey has been picked while the view was open: go to it. */
  private follow(prev: ViewOpts, o: ViewOpts) {
    const quiet = this.quiet === o.levelId
    this.quiet = ''
    if (quiet && prev.levelId !== o.levelId) return
    const other = prev.buildingId !== o.buildingId
    const storey = prev.levelId !== o.levelId
    if (o.mode === 'walk') {
      if ((other || storey) && (o.buildingId !== this.walkBuilding || o.levelId !== this.walkLevel)) this.setLevel(o.buildingId, o.levelId)
      return
    }
    if (o.site && !prev.site) return this.frameBuilding()
    if (other) return this.frameBuilding(true)
    if (o.whole && !prev.whole) return this.frameBuilding()
    if (!storey || o.layers.allLevels) return
    // the same view, of the floor above or below
    const b = this.p!.buildings.find((x) => x.id === o.buildingId)
    const at = (id: ID) => b?.levels.find((l) => l.id === id)?.elevation ?? 0
    const up = at(o.levelId) - at(prev.levelId)
    this.land()
    const kept = this.untouched()
    this.orbit.target.y += up
    this.camera.position.y += up
    this.orbit.update()
    if (kept) this.posed = { ...this.stood(), alone: this.posed!.alone }
  }

  // ───────────────────────── Where it is seen from outside ─────────────────────────

  private stood = (): Stand => ({ cam: this.camera.position.clone(), at: this.orbit.target.clone() })
  /** Look from somewhere else: there and then, or going over to it for the eye to follow. */
  private goStand(to: Stand, slowly: boolean, secs = 0.24) {
    this.swing = slowly && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? { from: this.stood(), to, t: 0, secs } : null
    if (!this.swing) this.seeFrom(to)
    this.dirty = true
  }
  private seeFrom({ cam, at }: Stand) {
    this.orbit.target.copy(at)
    this.camera.position.copy(cam)
    this.orbit.update()
    this.dirty = true
  }
  /** Get there at once, where it is on its way. */
  private land() {
    const to = this.swing?.to
    this.swing = null
    if (to) this.seeFrom(to)
  }
  private swingOn(dt: number) {
    const s = this.swing
    if (!s) return
    s.t = Math.min(1, s.t + dt / s.secs)
    if (s.t >= 1) return this.land()
    const e = 1 - (1 - s.t) ** 3
    this.seeFrom({ cam: s.from.cam.clone().lerp(s.to.cam, e), at: s.from.at.clone().lerp(s.to.at, e) })
  }
  /** Nobody has moved the view since it was put there. */
  private stillAt(q: Stand | null | undefined): boolean {
    const now = this.swing?.to ?? this.stood()
    return !!q && now.cam.distanceTo(q.cam) < 0.02 && now.at.distanceTo(q.at) < 0.02
  }
  private untouched = () => this.stillAt(this.posed)

  /** The tools over the view have changed: a building that nobody has yet looked at any closer goes on being clear of them. `slowly`: for the eye to follow. */
  keepClear(slowly = true) {
    if (this.away || this.opts?.mode !== '3d' || this.homed || this.held || this.drag || !this.untouched()) return
    this.frameBuilding(this.posed!.alone, slowly)
  }
  /** What was tapped just now has come to lie under something, as a rule its own details: the view is slid over the ground until it does not. */
  clearTap() {
    const t = this.tapped
    if (this.away || this.opts?.mode !== '3d' || this.held || this.drag || !t || performance.now() - t.when > 700) return
    this.land()
    const to = clearPlace(t, this.el.clientWidth, this.el.clientHeight, this.atop())
    if (!to) return
    const high = this.meet(this.ray(t.x, t.y), [...this.scenery.solid, ...this.outside()])[0]?.point.y ?? 0
    const [a, b] = [this.flat(t.x, t.y, high), this.flat(to.x, to.y, high)]
    if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y) > 40 * this.big) return
    this.slide(new THREE.Vector3(a.x - b.x, 0, a.y - b.y))
  }
  /** A place that is to be seen beside whatever lies over the view: from outside it is slid over as far as that takes, and on foot it is looked towards. */
  bringClear(place: Vec3) {
    if (this.away || !this.opts || this.held || this.drag) return
    // where it was pressed was marked as somewhere to go, which is not what it was for
    this.dropAim()
    this.land()
    const at = new THREE.Vector3(place.x, place.y, place.z)
    const [w, h] = [this.el.clientWidth || 1, this.el.clientHeight || 1]
    const eye = this.camera.clone()
    this.setAside(eye, this.lean.to)
    eye.updateMatrixWorld()
    const ahead = at.clone().project(eye)
    // behind whoever is looking, a place is seen the wrong way round
    if (ahead.z > 1) return
    const to = clearPlace({ x: ((ahead.x + 1) / 2) * w, y: ((1 - ahead.y) / 2) * h }, w, h, this.atop())
    if (!to) return
    const through = () => {
      const rc = new THREE.Raycaster()
      rc.setFromCamera(new THREE.Vector2((to.x / w) * 2 - 1, 1 - (to.y / h) * 2), eye)
      return rc.ray
    }
    if (this.opts.mode === 'walk') {
      const [yaw0, pitch0] = [this.yaw, this.pitch]
      const want = at.clone().sub(this.pos).normalize()
      let [yaw, pitch] = [yaw0, pitch0]
      // turning by the angle between the two is not quite enough away from the middle of the view: the rest of it in the next two goes
      for (let i = 0; i < 3; i++) {
        const is = through().direction
        const turn = Math.atan2(want.x, want.z) - Math.atan2(is.x, is.z)
        yaw += Math.atan2(Math.sin(turn), Math.cos(turn))
        pitch = Math.max(-1.2, Math.min(1.2, pitch + Math.asin(want.y) - Math.asin(is.y)))
        eye.lookAt(this.pos.x + Math.sin(yaw) * Math.cos(pitch), this.pos.y + Math.sin(pitch), this.pos.z + Math.cos(yaw) * Math.cos(pitch))
        eye.updateMatrixWorld()
      }
      this.tween = { from: this.pos.clone(), to: this.pos.clone(), yaw0, yaw1: yaw, pitch0, pitch1: pitch, t: 0, dur: 0.35, look: true }
      this.dirty = true
      return
    }
    // straight across the view, and no nearer to it: only not down into the ground
    const there = through().intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(eye.getWorldDirection(new THREE.Vector3()), at), new THREE.Vector3())
    if (!there) return
    const by = at.clone().sub(there)
    this.slide(by.setY(Math.max(by.y, 0.6 - eye.position.y)))
  }
  private slide(by: THREE.Vector3) {
    const from = this.stood()
    this.aside = { from: this.aside && this.stillAt(this.aside.to) ? this.aside.from : from, to: { cam: from.cam.clone().add(by), at: from.at.clone().add(by) } }
    this.goStand(this.aside.to, true)
  }
  /** It has been let go of again: back to where the view was, unless it has been moved since. */
  slideBack() {
    const was = this.aside
    this.aside = null
    if (was && this.opts?.mode === '3d' && !this.held && this.stillAt(was.to)) this.goStand(was.from, true)
  }

  /** The ground is opened up over a cellar: under the building, for the stairs down to it, and all of it while the cellar is the storey being looked into. */
  private openGround() {
    const p = this.p!
    const o = this.opts!
    const whole = o.mode === 'walk' || o.layers.allLevels
    const laid = this.gardenTops.length > 0
    const sig = [this.scenery.shape, this.lie, laid, whole ? 'whole' : `${o.buildingId}/${o.levelId}`].join('|')
    if (sig === this.was.holes) return
    this.was.holes = sig
    const holes: Vec2[][] = []
    for (const b of p.buildings) {
      if (b.grounds) continue
      const down = b.levels.filter((l) => l.elevation < -0.3)
      if (!down.length) continue
      const into = !whole && b.id === o.buildingId && down.some((l) => l.id === o.levelId)
      const site = (r: Region) => r[0].map((q) => toSite(b, q))
      const below = merge(down.flatMap((l) => enclosedRooms(l).map((r) => (into ? insetPoly(r.poly, -0.15) : r.poly))))
      const house = merge(b.levels.filter((l) => l.elevation >= -0.3).flatMap((l) => levelFootprint(l).map((r) => r[0])))
      holes.push(...(into ? below : overlap(below, house)).map(site))
    }
    // most of what is done to a building leaves the ground round it as it was
    const cut = JSON.stringify(holes)
    if (cut === this.was.cut && this.roughGrass === this.was.rough) return
    this.was.cut = cut
    this.was.rough = this.roughGrass
    for (const [m, size] of [[this.ground, 800], [this.grass, 1200]] as const) {
      m.geometry.dispose()
      // with a hole in it the ground stays put, so it has to reach as far as anyone might go
      m.geometry = plain(holes.length ? 2400 : size, holes)
      m.userData.fixed = holes.length > 0
    }
    this.grid.userData.off = holes.length > 0
    disposeTree(this.lid)
    this.lid.clear()
    // the earth the hole is dug in, seen between the turf and the top of the cellar walls
    const earth = holes.flatMap((poly) => poly.map((a, i) => (([c, y0, y1]) => plate([new THREE.Vector3(a.x, y0, a.y), new THREE.Vector3(c.x, y0, c.y), new THREE.Vector3(c.x, y1, c.y), new THREE.Vector3(a.x, y1, a.y)], 0))([poly[(i + 1) % poly.length], -1, -0.03] as const)))
    const sides = mergedMesh(earth, new THREE.MeshLambertMaterial({ color: 0x7a6046, side: THREE.DoubleSide }), { t: 'ground' })
    if (sides) this.lid.add(sides)
    // a garden brings its own rough grass, which is laid round the hole
    if (laid && this.roughGrass) {
      const rough = this.roughGrass(holes)
      this.lid.add(rough)
      this.gardenRough = rough.children.filter((m) => m.userData.t === 'ground')
    } else this.gardenRough = []
  }

  private get drawnOnce() {
    return this.renderer.info.render.frame > 0
  }
  /** The next of what a site has still to come: its ground, and then a building at a time. Or `all` of it. */
  private putUp(all = false) {
    if (this.bare) this.layGround()
    else this.scenery.more()
    if (all) this.scenery.finish()
    this.applyWork()
    this.dirty = true
  }

  private applyWork() {
    const w = this.opts!.work
    const lit = this.scenery.work()
    if (!w) return this.lamps?.off()
    this.lamps ??= new LampLight(this.scene)
    if (lit) this.lamps.set(lit, w.day)
    this.lamps.dress()
  }

  /** Roads and paths as strips on the ground, yards as the shape drawn. */
  private buildRoads() {
    disposeTree(this.roads)
    this.roads.clear()
    const p = this.p
    const list: Road[] = p?.roads ?? []
    if (!p || !list.length) return
    const raised = (p.ground ?? []).some((g) => !isLine(g) && (slopes(g) || g.level !== 0))
    const pieces = raised ? groundPieces(p).pieces : []
    const mats: Record<Road['kind'], THREE.MeshLambertMaterial> = {
      road: new THREE.MeshLambertMaterial({ color: 0x3d434c }),
      path: new THREE.MeshLambertMaterial({ color: 0xa9adb3 }),
      parking: new THREE.MeshLambertMaterial({ color: 0x4a5059 }),
    }
    const line = new THREE.MeshBasicMaterial({ color: 0xe9edf2 })
    const flat = (parts: THREE.BufferGeometry[], mat: THREE.Material, y: number, r: Road) => {
      const chosen = mat !== line && surfaceOf(r.look, p)
      // one way for the whole length of it, bends and all: so there is no seam in it
      const way = chosen && longWay(r.pts, r.kind === 'parking')
      const m = way ? mergedMesh(parts.map((g) => runAlong(mapped(g), way)), this.paint.cover(chosen, 'ground'), { t: 'ground', hit: `road:${r.id}` }) : mergedMesh(parts, mat, { t: 'ground', hit: `road:${r.id}` })
      if (!m) return
      m.rotation.x = -Math.PI / 2
      m.position.y = y
      this.roads.add(m)
    }
    /** A broken white line down the middle of a road. */
    const dashes = (r: Road, y: number) => {
      if (r.kind !== 'road' || r.width < 4) return
      const marks: THREE.BufferGeometry[] = []
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1]
        const b = r.pts[i]
        const L = Math.hypot(b.x - a.x, b.y - a.y)
        const n = Math.floor(L / 6)
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n
          const at = (m: number, side: number) => v(a.x + (b.x - a.x) * (t + m / L) - ((b.y - a.y) / L) * side, a.y + (b.y - a.y) * (t + m / L) + ((b.x - a.x) / L) * side)
          const mark = [at(-1, -0.06), at(1, -0.06), at(1, 0.06), at(-1, 0.06)]
          for (const d of (raised && drape([[mark]], pieces)) || [{ patch: [mark], height: () => 0 }]) marks.push(drapedShape(d.patch, d.height, y + 0.006))
        }
      }
      flat(marks, line, 0, r)
    }
    for (const r of list) {
      // over a bank, a terrace or a ramp the road goes up and down with the ground
      const draped = raised && r.pts.length >= (r.kind === 'parking' ? 3 : 2) ? drape(roadArea(r), pieces) : null
      if (draped) {
        const lift = r.kind === 'parking' ? 0.012 : r.kind === 'road' ? 0.016 : 0.02
        flat(draped.map((d) => drapedShape(d.patch, d.height, lift)), mats[r.kind], 0, r)
        dashes(r, lift)
        continue
      }
      // a shape in the plan's own axes: laid flat, its y becomes the scene's z
      if (r.kind === 'parking') {
        if (r.pts.length < 3) continue
        const sh = new THREE.Shape(r.pts.map((q) => new THREE.Vector2(q.x, -q.y)))
        flat([new THREE.ShapeGeometry(sh)], mats.parking, 0.012, r)
        continue
      }
      const y = r.kind === 'road' ? 0.016 : 0.02
      const parts: THREE.BufferGeometry[] = []
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1]
        const b = r.pts[i]
        const L = Math.hypot(b.x - a.x, b.y - a.y)
        if (L < 0.01) continue
        const g = new THREE.PlaneGeometry(L, r.width)
        g.rotateZ(Math.atan2(-(b.y - a.y), b.x - a.x))
        g.translate((a.x + b.x) / 2, -(a.y + b.y) / 2, 0)
        parts.push(g)
      }
      dashes(r, y)
      // round the corners off
      for (let i = 1; i < r.pts.length - 1; i++) {
        const c = new THREE.CircleGeometry(r.width / 2, 20)
        c.translate(r.pts[i].x, -r.pts[i].y, 0)
        parts.push(c)
      }
      flat(parts, mats[r.kind], y, r)
    }
  }

  // ───────────────────────── Targets and teleporting ─────────────────────────

  private targetWorld(t: Target) {
    const at = placeOf(this.p!, t)
    return at && { ...at, pos: new THREE.Vector3(at.pos.x, at.pos.y, at.pos.z) }
  }

  private buildBeacon() {
    const t = this.opts?.target
    const tw = t ? this.targetWorld(t) : null
    this.targetPos = tw?.pos ?? null
    // the same mark in the same place is left as it is
    const sig = t && tw ? `${t.t}:${t.id}@${tw.pos.x.toFixed(3)},${tw.pos.y.toFixed(3)},${tw.pos.z.toFixed(3)}` : ''
    if (sig === this.beaconSig) return
    this.beaconSig = sig
    if (this.beacon) {
      disposeTree(this.beacon)
      this.marks.remove(this.beacon)
      this.beacon = null
    }
    if (!t || !tw || !hasSpot(t)) return
    const g = new THREE.Group()
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 60, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffb224, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false, side: THREE.DoubleSide }),
    )
    beam.position.set(tw.pos.x, tw.pos.y + 30, tw.pos.z)
    beam.renderOrder = 12
    const halo = haloAt(tw.pos)
    halo.name = 'halo'
    g.add(beam, halo)
    this.beacon = g
    this.marks.add(g)
    this.throbTill = performance.now() + 5000
  }

  /** Marks that stay for as long as what is there is looked at, through whatever stands before them. */
  private buildPins() {
    const at = (this.opts?.pins ?? []).flatMap((t) => (hasSpot(t) ? (this.targetWorld(t)?.pos ?? []) : []))
    const now = this.pins.children
    if (at.length === now.length && at.every((x, i) => now[i].position.equals(x))) return
    disposeTree(this.pins)
    this.pins.clear()
    if (at.length) this.marks.add(this.pins.add(...at.map(haloAt)))
  }

  /** Got to what was being looked for: light it up for a moment, and say so. */
  private arrive(t: Target, at: THREE.Vector3) {
    this.dropFound()
    // the whole room is what was looked for, not a place in the middle of it
    if (hasSpot(t)) {
      const mesh = haloAt(at)
      this.marks.add(mesh)
      this.found = { mesh, till: performance.now() + 3500 }
    }
    this.ev.onArrive?.(t)
  }
  /** Whether whoever is walking has got to it. */
  private isAt(t: Target, at: THREE.Vector3): boolean {
    // a cable or a circuit is somewhere to follow rather than somewhere to get to
    if (!t.at && (t.t === 'cable' || t.t === 'circuit')) return false
    if (!hasSpot(t)) {
      const loc = this.p && findLevel(this.p, this.walkBuilding, this.walkLevel)
      const r = loc && roomAt(loc.b, loc.l, this.pos)
      return !!r && t.id === (t.t === 'room' ? r.id : t.t === 'level' ? loc.l.id : loc.b.id)
    }
    // a roof is looked up at from a way back from the building
    if (t.t === 'roof' || (t.t === 'note' && this.p?.notebook?.find((x) => x.id === t.id)?.on.t === 'roof')) return Math.hypot(at.x - this.pos.x, at.z - this.pos.z) < 14
    // a pace off from it is there, and that is further from the middle of a van than of a chair
    const it = t.t === 'asset' ? this.p?.assets.find((x) => x.id === t.id) : undefined
    return Math.hypot(at.x - this.pos.x, at.z - this.pos.z) < 2.3 + (it ? Math.max(it.w, it.d) / 2 : 0) && Math.abs(at.y - this.pos.y) < 2.8
  }
  private dropFound() {
    if (!this.found) return
    this.marks.remove(this.found.mesh)
    disposeTree(this.found.mesh)
    this.found = null
    this.dirty = true
  }

  /** Move the camera to look at the current target. */
  teleport(t: Target) {
    const p = this.p
    const o = this.opts
    if (!p || !o) return
    const tw = this.targetWorld(t)
    if (!tw) return
    if (o.mode === '3d') {
      this.swing = null
      const d = this.camera.position.clone().sub(this.orbit.target)
      const want = t.t === 'building' ? 26 : t.t === 'room' ? 9 : 6
      d.setLength(Math.min(Math.max(d.length(), 3), want))
      if (d.y < want * 0.45) d.y = want * 0.6
      this.orbit.target.copy(tw.pos)
      this.camera.position.copy(tw.pos.clone().add(d))
      this.orbit.update()
      this.dirty = true
      return
    }
    const loc = tw.buildingId && tw.levelId ? findLevel(p, tw.buildingId, tw.levelId) : undefined
    if (!loc) return
    this.dropAim()
    const floorY = loc.l.elevation
    // the ground outside is reckoned to belong to the building being walked round
    this.walkBuilding = loc.b.id
    // out of doors, what is in the way is whatever stands there
    const inWay = this.scenery.barriers.filter((g) => (loc.b.grounds ? inTheWay(g, { y: groundHeight(p, v(tw.pos.x, tw.pos.z)), buildingId: loc.b.id, levelId: loc.l.id }) : g.levelId === loc.l.id))
    let stand: THREE.Vector3
    // where the walker ends up: as a rule on the storey the target is on
    let at = { buildingId: loc.b.id, levelId: loc.l.id }
    if (tw.out) {
      // a roof is seen from out of doors, looking up at it
      const on = nearest(this.standing(tw.out.x, tw.out.y), 0)
      stand = new THREE.Vector3(tw.out.x, (on ? on.y : 0) + EYE, tw.out.y)
      if (on) at = on
      this.flyTo(stand, tw.pos)
    } else if (tw.stair) {
      // stand a pace or two back from the bottom step, looking up the flight
      const st = tw.stair
      const d = v(Math.cos(st.angle), Math.sin(st.angle))
      // straight back from it where there is room to; else as near that as the walls allow
      const spots = [1.4, 1.1, 0.8, 0.5].flatMap((k) => [0, 0.35, -0.35, 0.7, -0.7].map((side) => v(st.x - d.x * k - d.y * side, st.y - d.y * k + d.x * side)))
      const walls = inWay
      const foot = toSite(loc.b, v(st.x + d.x * 0.1, st.y + d.y * 0.1))
      const good = (q: Vec2, room: number) => {
        const s = toSite(loc.b, q)
        return (
          loc.l.rooms.some((r) => pointInPoly(q, r.poly)) &&
          this.standing(s.x, s.y).some((c) => c.levelId === loc.l.id && Math.abs(c.y - floorY) < 0.02) &&
          !walls.some((g) => closestOnSeg(s, g.a, g.b).d < room || crosses(s.x, s.y, foot.x, foot.y, g.a, g.b))
        )
      }
      const s = toSite(loc.b, spots.find((q) => good(q, 0.3)) ?? spots.find((q) => good(q, 0.2)) ?? v(st.x - d.x * 0.5, st.y - d.y * 0.5))
      // look up the bottom steps, which may be all that can be seen before a turn
      const ahead = toSite(loc.b, v(st.x + d.x * 1.2, st.y + d.y * 1.2))
      stand = new THREE.Vector3(s.x, floorY + EYE, s.y)
      this.flyTo(stand, new THREE.Vector3(ahead.x, floorY + 1.1, ahead.y))
    } else if (tw.room) {
      // the room the front door opens into is seen the way it is on coming in, and any other from a corner of it or from its doorway
      const door = loc.l === groundLevel(loc.b) ? justInside(p, loc.b, this.scenery.barriers) : undefined
      const best = door && pointInPoly(fromSite(loc.b, door.at), tw.room.poly) ? door : loc.b.grounds ? undefined : roomView(p, loc.b, loc.l, tw.room, this.scenery.barriers)
      if (best) this.flyTo(new THREE.Vector3(best.at.x, best.y + EYE, best.at.y), new THREE.Vector3(best.look.x, best.look.y, best.look.z))
      else {
        // stand well inside the room, on its own floor, and look at the far end
        const c = toSite(loc.b, this.standIn(loc.b, loc.l, tw.room))
        const far = tw.room.poly.map((q) => toSite(loc.b, q)).reduce((m, q) => (Math.hypot(q.x - c.x, q.y - c.y) > Math.hypot(m.x - c.x, m.y - c.y) ? q : m))
        this.flyTo(new THREE.Vector3(c.x, floorY + EYE, c.y), new THREE.Vector3(far.x, floorY + 1.2, far.y))
      }
    } else {
      const it = tw.item
      const rot = (loc.b.rotation * Math.PI) / 180
      // whether it is fixed to a wall is the item's own business, whatever was asked for (a circuit goes to its board)
      const board = it ? p.boards.find((x) => x === it) : undefined
      const point = it ? p.points.find((x) => x === it) : undefined
      const wallish = board ? board.kind !== 'feeder-pillar' : point ? pointKind(point.kind).mount === 'wall' : false
      // something on the outside of a wall is in no room, and is looked at from outside
      const room = it ? roomForItem(loc.l, it) : undefined
      const candidates: THREE.Vector3[] = []
      const a = (it?.angle ?? 0) + rot
      // a thing that stands about is looked at from its front, clear of the rest of what stands there
      const thing = t.t === 'asset' ? p.assets.find((x) => x === it) : undefined
      const before = thing && standBefore(p, loc.b, loc.l, thing, this.scenery.barriers)
      if (before) candidates.push(new THREE.Vector3(before.x, 0, before.y))
      if (it && wallish) for (const d of [1.7, 1.1, 0.7]) candidates.push(new THREE.Vector3(tw.pos.x + Math.cos(a) * d, 0, tw.pos.z + Math.sin(a) * d))
      if (room) {
        const c = toSite(loc.b, this.standIn(loc.b, loc.l, room))
        const dir = new THREE.Vector3(c.x - tw.pos.x, 0, c.y - tw.pos.z)
        const L = dir.length()
        if (L > 0.3) {
          dir.normalize()
          for (const d of [1.8, 1.2]) candidates.push(new THREE.Vector3(tw.pos.x + dir.x * Math.min(d, L), 0, tw.pos.z + dir.z * Math.min(d, L)))
        }
        candidates.push(new THREE.Vector3(c.x, 0, c.y))
      }
      // and all round it, further off first
      for (const d of [1.4, 0.8]) for (let k = 0; k < 8; k++) candidates.push(new THREE.Vector3(tw.pos.x + Math.cos(a + (k * Math.PI) / 4) * d, 0, tw.pos.z + Math.sin(a + (k * Math.PI) / 4) * d))
      const walls = inWay.filter((g) => !(it && closestOnSeg(v(tw.pos.x, tw.pos.z), g.a, g.b).d < g.r && !g.levelId))
      // what is looked at: the face of a wall-mounted item rather than the middle of the wall it is on
      const reach = it && wallish ? facing(p, it).half + 0.06 : 0
      const tx = tw.pos.x + Math.cos(a) * reach
      const tz = tw.pos.z + Math.sin(a) * reach
      const inRoom = (c: THREE.Vector3) => !room || pointInPoly(fromSite(loc.b, v(c.x, c.z)), room.poly)
      const sight = (c: THREE.Vector3) => !walls.some((g) => crosses(c.x, c.z, tx, tz, g.a, g.b))
      const clear = (c: THREE.Vector3) => !walls.some((g) => closestOnSeg(v(c.x, c.z), g.a, g.b).d < g.r + 0.06)
      const stands = (c: THREE.Vector3, upright = false) => {
        const on = this.standing(c.x, c.z)
        // indoors, on the floor of the room itself: not over the stairwell, where the only footing is the flight below
        if (room && !loc.b.grounds) return on.some((s) => s.buildingId === loc.b.id && s.levelId === loc.l.id && Math.abs(s.y - floorY) < 0.02 && !(upright && s.head))
        return on.length > 0
      }
      // not right up against a flight of stairs, which is then all that can be seen or tapped
      const off = (c: THREE.Vector3) => ![0, 1, 2, 3, 4, 5, 6, 7].some((k) => this.standing(c.x + Math.cos((k * Math.PI) / 4) * 0.35, c.z + Math.sin((k * Math.PI) / 4) * 0.35).some((s) => s.rise && s.y > floorY + 0.1))
      const pick =
        candidates.find((c) => inRoom(c) && stands(c, true) && sight(c) && clear(c) && off(c)) ??
        candidates.find((c) => inRoom(c) && stands(c, true) && sight(c) && clear(c)) ??
        candidates.find((c) => inRoom(c) && stands(c) && sight(c) && clear(c)) ??
        candidates.find((c) => inRoom(c) && stands(c) && sight(c)) ??
        candidates.find((c) => inRoom(c) && stands(c)) ??
        candidates.find((c) => stands(c) && sight(c)) ??
        candidates.find((c) => stands(c)) ??
        candidates[0]
      // stood on whatever is underfoot there: an outside light upstairs is looked up at from the ground
      const on = nearest(this.standing(pick.x, pick.z), loc.b.grounds ? tw.pos.y - (it?.h ?? 0) : floorY)
      stand = new THREE.Vector3(pick.x, (on ? on.y : floorY) + EYE, pick.z)
      if (on) at = on
      this.flyTo(stand, tw.pos)
    }
    this.walkBuilding = at.buildingId
    this.walkLevel = at.levelId
    this.ev.onLevel(at.buildingId, at.levelId)
  }

  /**
   * Somewhere to stand in a room: on its own floor — not over a stairwell,
   * where the flight from the storey below comes up — clear of the walls, and
   * as near the middle as that allows. In the building's own plan.
   */
  private standIn(b: Building, l: Level, r: Room): Vec2 {
    // not in a smaller room that stands inside it
    const inner = roomsIn(l.rooms, r)
    const all = spotsIn(r.poly, inner.length ? 14 : undefined)
    const free = all.filter((q) => !inner.some((o) => pointInPoly(q, o.poly)))
    const spots = free.length ? free : all
    const walls = this.scenery.walls.filter((g) => g.levelId === l.id)
    const own = (q: Vec2, stoop = false) => {
      if (b.grounds) return true
      const s = toSite(b, q)
      return this.standing(s.x, s.y).some((c) => c.buildingId === b.id && c.levelId === l.id && Math.abs(c.y - l.elevation) < 0.02 && (stoop || !c.head))
    }
    const clear = (q: Vec2) => {
      const s = toSite(b, q)
      return !walls.some((g) => closestOnSeg(s, g.a, g.b).d < 0.3)
    }
    // nor in the bed or on the table, where there is a way round them
    const things = inWay(this.p!, b, l, this.scenery.barriers).filter((g) => !g.levelId)
    const empty = (q: Vec2) => {
      const s = toSite(b, q)
      return clear(q) && !things.some((g) => closestOnSeg(s, g.a, g.b).d < g.r)
    }
    // under the slope of a roof or the stairs only where there is nowhere better: there, as near the middle as anyone can get
    return spots.find((q) => own(q) && empty(q)) ?? spots.find((q) => own(q, true) && empty(q)) ?? spots.find((q) => own(q) && clear(q)) ?? spots.find((q) => own(q)) ?? spots.find((q) => own(q, true) && clear(q)) ?? spots.find((q) => own(q, true)) ?? spots[0] ?? v(0, 0)
  }

  private flyTo(stand: THREE.Vector3, look: THREE.Vector3) {
    const d = look.clone().sub(stand)
    const yaw = Math.atan2(d.x, d.z)
    const pitch = Math.max(-1.2, Math.min(1.2, Math.atan2(d.y, Math.hypot(d.x, d.z))))
    let y0 = this.yaw
    while (yaw - y0 > Math.PI) y0 += Math.PI * 2
    while (yaw - y0 < -Math.PI) y0 -= Math.PI * 2
    const far = this.pos.distanceTo(stand)
    this.floorY = stand.y - EYE
    // going to stand under the slope of a roof: arrive stooped, not with a head through the tiles
    const under = nearest(this.standing(stand.x, stand.z), this.floorY)
    if (under && Math.abs(under.y - this.floorY) < 0.05) stand.setY(this.floorY + this.eyeAt(stand.x, stand.z, under.levelId, under.buildingId))
    this.tween = { from: this.pos.clone(), to: stand, yaw0: y0, yaw1: yaw, pitch0: this.pitch, pitch1: pitch, t: 0, dur: far > 25 ? 0.01 : Math.min(0.9, 0.25 + far * 0.06), look: true }
    this.dirty = true
  }

  /** Room for a very large site: seen from further off, with the sky and the haze as much further away. */
  private stretch(p: Project) {
    const pts = [...p.buildings.flatMap((b) => levelPoints(groundLevel(b)).map((q) => toSite(b, q))), ...[...(p.roads ?? []), ...(p.ground ?? [])].flatMap((r) => r.pts)]
    const bb = bbox(pts.length ? pts : [v(0, 0)])
    this.across = Math.hypot(bb.maxX - bb.minX, bb.maxY - bb.minY)
    this.big = Math.max(1, this.across / 100)
    this.orbit.maxDistance = 220 * this.big
    this.camera.far = 600 * this.big
    this.camera.updateProjectionMatrix()
    this.fog.near = 90 * this.big
    this.fog.far = 520 * this.big
    this.sky.scale.setScalar(this.big)
    for (const m of [this.grass, this.ground, this.grid]) m.scale.set(this.big, 1, this.big)
  }

  /**
   * Set the camera to take in the building, and its neighbours if they stand close: or that one alone, when it has been picked from among
   * them. It goes in what the tools leave of the view.
   */
  private frameBuilding(alone = false, slowly = false) {
    const p = this.p!
    const o = this.opts!
    const b = p.buildings.find((x) => x.id === o.buildingId) ?? p.buildings[0]
    if (!b) return
    this.framed = this.extent()
    const lv = b.levels.find((l) => l.id === o.levelId) ?? b.levels[0]
    const whole = o.layers.allLevels
    // the grounds are the whole site: every building, the roads, and whatever stands out of doors
    const grounds = b.grounds ? b : p.buildings.find((x) => x.grounds)
    const sitePts =
      b.grounds || o.site
        ? [
            ...p.buildings.flatMap((x) => levelPoints(x.levels[0]).map((q) => toSite(x, q))),
            ...[...(p.roads ?? []), ...(p.ground ?? [])].flatMap((r) => r.pts),
            ...(grounds ? [...p.points, ...p.boards].filter((it) => it.buildingId === grounds.id).map((it) => toSite(grounds, v(it.x, it.y))) : []),
          ]
        : undefined
    const pts = sitePts ?? (whole ? b.levels.flatMap((l) => levelPoints(l, b)) : levelPoints(levelPoints(lv).length ? lv : b.levels[0])).map((q) => toSite(b, q))
    let bb = bbox(pts.length ? pts : [toSite(b, v(0, 0)), toSite(b, v(8, 6))])
    const own = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY, 5)
    // Take in the neighbouring buildings too when the whole site is compact.
    const site = bbox([...pts, ...p.buildings.filter((x) => x.id !== b.id).flatMap((x) => levelPoints(x.levels[0]).map((q) => toSite(x, q)))])
    if (!alone && pts.length && Math.max(site.maxX - site.minX, site.maxY - site.minY) <= own * 2.6) bb = site
    const cx = (bb.minX + bb.maxX) / 2
    const cz = (bb.minY + bb.maxY) / 2
    const w = Math.max(bb.maxX - bb.minX, 5)
    const d = Math.max(bb.maxY - bb.minY, 5)
    // Pull back far enough for the plan to fit a narrow (phone) or a wide view.
    const aspect = this.camera.aspect || 1
    const span = Math.max(d, w / Math.max(0.55, aspect) * 0.95, 5)
    const top = Math.max(roofForm(b)?.top ?? 0, ...b.levels.map((l) => l.elevation + l.height))
    // the whole building from outside: stand further off and lower down, so the walls and roof are seen
    const reach = Math.max(span, top * 1.6)
    const to: Stand = whole
      ? { at: new THREE.Vector3(cx, top * 0.45, cz), cam: new THREE.Vector3(cx + reach * 0.75, top * 0.9 + reach * 0.5, cz + reach * 1.15) }
      : { at: new THREE.Vector3(cx, lv.elevation + 0.5, cz), cam: new THREE.Vector3(cx + span * 0.5, lv.elevation + span * 0.95, cz + span * 0.95) }
    const [low, high] = whole ? [0, top] : [lv.elevation, lv.elevation + lv.height]
    const corners = [bb.minX, bb.maxX].flatMap((x) => [bb.minY, bb.maxY].flatMap((z) => [low, high].map((y) => ({ x, y, z }))))
    const eye = this.camera.clone()
    eye.position.copy(to.cam)
    // the menu may have been put away this moment
    this.leanFor()
    this.setAside(eye, this.lean.to)
    const [wide, tall] = [this.el.clientWidth, this.el.clientHeight]
    const clear = standClear(eye, to.at, corners, wide, tall, roomLeft(wide, tall, this.atop(TOOLS)), this.orbit.maxDistance) ?? to
    this.posed = { ...clear, alone }
    this.aside = null
    if (slowly && this.stillAt(clear)) return
    this.goStand(clear, slowly)
  }

  /** Stand somewhere, there and then. */
  private put(x: number, z: number, y: number, buildingId: ID, levelId: ID) {
    this.tween = null
    this.walkBuilding = buildingId
    this.walkLevel = levelId
    this.floorY = y
    this.pos.set(x, y + this.eyeAt(x, z, levelId, buildingId), z)
    this.dirty = true
  }

  private putAt(s: Spot) {
    this.put(s.at.x, s.at.y, s.y, s.buildingId, s.levelId)
    const dx = s.look.x - s.at.x
    const dz = s.look.z - s.at.y
    this.yaw = Math.atan2(dx, dz)
    this.pitch = Math.max(-0.6, Math.min(0.6, Math.atan2(s.look.y - this.pos.y, Math.hypot(dx, dz))))
  }

  private enterWalk() {
    const p = this.p!
    const o = this.opts!
    const b = p.buildings.find((x) => x.id === o.buildingId) ?? p.buildings[0]
    const l = b?.levels.find((x) => x.id === o.levelId) ?? b?.levels[0]
    if (!b || !l) return
    this.dropAim()
    // carry on from where the last walk stopped, unless another storey has been picked since
    const was = recall(p.id)
    if (was && was.buildingId === b.id && was.levelId === l.id && nearest(this.standing(was.x, was.z), was.y)) {
      this.put(was.x, was.z, nearest(this.standing(was.x, was.z), was.y)!.y, b.id, l.id)
      this.yaw = was.yaw
      this.pitch = was.pitch
    } else this.start(b, l)
    this.applyWalkCamera()
  }

  /** Where to begin on a storey nobody has walked round yet. */
  private start(b: Building, l: Level) {
    const p = this.p!
    if (b.grounds) {
      const s = startOnGrounds(p, b, this.scenery.barriers)
      if (s) return this.putAt(s)
    }
    // on the ground floor, just inside the front door: the way anybody would come in
    const door = l === groundLevel(b) ? justInside(p, b, this.scenery.barriers) : undefined
    if (door) return this.putAt(door)
    this.pitch = -0.05
    // in the biggest closed-in room, looking along its length
    const r = roomsBySize(l)[0]
    const all = levelPoints(l)
    if (r) {
      const c = toSite(b, this.standIn(b, l, r))
      this.put(c.x, c.y, l.elevation, b.id, l.id)
      const bb = bbox(r.poly)
      this.yaw = (bb.maxX - bb.minX > bb.maxY - bb.minY ? Math.PI / 2 : 0) - (b.rotation * Math.PI) / 180
      return
    }
    // walls but nothing closed in yet: the middle of what has been drawn
    const bb = all.length ? bbox(all) : { minX: 0, minY: 0, maxX: 4, maxY: 4 }
    const c = toSite(b, v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2))
    this.put(c.x, c.y, l.elevation, b.id, l.id)
  }

  /** Go to another storey, or to another building: straight up or down where there is a floor there to stand up on, else to the biggest room. */
  setLevel(buildingId: ID, levelId: ID) {
    const loc = this.p ? findLevel(this.p, buildingId, levelId) : undefined
    if (!loc || this.opts?.mode !== 'walk') return
    this.dropAim()
    if (this.tween) this.pos.copy(this.tween.to)
    const { x, z } = this.pos
    const over = !loc.b.grounds && this.standing(x, z).some((c) => !c.out && !c.head && c.buildingId === buildingId && c.levelId === levelId && Math.abs(c.y - loc.l.elevation) < 0.02)
    if (over && onFloor(loc.l, fromSite(loc.b, v(x, z)))) this.put(x, z, loc.l.elevation, buildingId, levelId)
    else this.start(loc.b, loc.l)
    this.applyWalkCamera()
    this.dirty = true
  }

  /** Step out of the building and turn to look back at it. */
  goOutside() {
    const p = this.p
    if (!p || this.opts?.mode !== 'walk') return
    const b = p.buildings.find((x) => x.id === this.walkBuilding && !x.grounds) ?? p.buildings.find((x) => !x.grounds && x.levels.some((l) => l.rooms.length))
    const s = b && outsideOf(p, b, this.scenery.barriers)
    if (!s) return
    this.dropAim()
    this.setWalkLevel(s.buildingId, s.levelId)
    this.flyTo(new THREE.Vector3(s.at.x, s.y + EYE, s.at.y), new THREE.Vector3(s.look.x, s.look.y, s.look.z))
  }

  /** Put the camera at one place looking at another: from outside in the 3D view, there and then or in so many seconds, or stood on the floor there when walking. */
  shot(from: [number, number, number], to: [number, number, number], secs?: number, see: { w?: number; h?: number } = {}) {
    if (!this.p || !this.opts) return
    if (this.opts.mode === '3d') {
      const stand = { cam: this.asMuch(new THREE.Vector3(...from), new THREE.Vector3(...to), see), at: new THREE.Vector3(...to) }
      this.asked = see.w ? { from, to, see, stand } : null
      return this.goStand(stand, !!secs, secs)
    }
    this.dropAim()
    const at = nearest(this.standing(from[0], from[2]), from[1])
    if (at) this.setWalkLevel(at.buildingId, at.levelId)
    this.flyTo(new THREE.Vector3(from[0], (at ? at.y : from[1]) + EYE, from[2]), new THREE.Vector3(to[0], to[1], to[2]))
  }

  /** What the scene of a job asked to be shown, and where that put the view. */
  private asked: { from: [number, number, number]; to: [number, number, number]; see: { w?: number; h?: number }; stand: Stand } | null = null
  /** The words of it have been put somewhere else, or are as big again: all that was asked for is shown in what they leave, unless the view has been moved since. */
  askAgain() {
    this.leanFor()
    const a = this.asked
    if (a && this.opts?.mode === '3d' && this.stillAt(a.stand)) this.shot(a.from, a.to, 0.24, a.see)
  }

  /** How far in from each edge the view is clear of what has a side of it to itself. */
  spare = () => roomLeft(this.el.clientWidth, this.el.clientHeight, this.atop(MENUS))

  /** How many metres of what is looked at there is to be seen in what is clear of the view, across and down. */
  taken(): { w: number; h: number } {
    const [w, h, r] = [this.el.clientWidth || 1, this.el.clientHeight || 1, this.spare()]
    const metre = (2 * this.camera.position.distanceTo(this.orbit.target) * Math.tan((this.camera.fov * Math.PI) / 360)) / h
    return { w: Math.max(0.1, (w - r.left - r.right) * metre), h: Math.max(0.1, (h - r.top - r.bottom) * metre) }
  }

  /** The place to look from, the same way, for so many metres to be seen in what is clear of this view: further off on a small screen. */
  private asMuch(from: THREE.Vector3, to: THREE.Vector3, see: { w?: number; h?: number }): THREE.Vector3 {
    if (!see.w) return from
    const [w, h, r] = [this.el.clientWidth || 1, this.el.clientHeight || 1, this.spare()]
    const metre = Math.max(see.w / Math.max(60, w - r.left - r.right), (see.h ?? 0) / Math.max(60, h - r.top - r.bottom))
    const far = (metre * h) / (2 * Math.tan((LENS * Math.PI) / 360))
    return to.clone().add(from.clone().sub(to).setLength(Math.max(0.6, Math.min(this.orbit.maxDistance, far))))
  }

  /** Where the view is looked at from, and what is being looked at, for `shot` to come back to. On foot it is the floor stood on. */
  looking(): { from: [number, number, number]; to: [number, number, number] } {
    if (this.opts?.mode !== 'walk') return { from: this.camera.position.toArray(), to: this.orbit.target.toArray() }
    const { x, z } = this.pos
    const way = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch))
    return { from: [x, this.floorY, z], to: new THREE.Vector3(x, this.floorY + EYE, z).addScaledVector(way, 3).toArray() }
  }

  moveTo(x: number, z: number, y = this.floorY) {
    this.dropAim()
    const at = this.p ? nearest(this.standing(x, z), y) : undefined
    const stand = new THREE.Vector3(x, at ? at.y + EYE : this.pos.y, z)
    if (at) this.setWalkLevel(at.buildingId, at.levelId)
    const fwd = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch))
    this.flyTo(stand, stand.clone().add(fwd))
  }

  /** How high the eye is over the floor at a place: lower where the roof of an attic, or a flight of stairs, makes anyone stoop. */
  private eyeAt(x: number, z: number, levelId: ID, buildingId: ID): number {
    const loc = this.p ? findLevel(this.p, buildingId, levelId) : undefined
    if (!loc || loc.b.grounds || !(loc.l.attic || loc.l.stairs?.length)) return EYE
    return Math.max(0.45, Math.min(EYE, roomOverhead(loc.b, loc.l, fromSite(loc.b, v(x, z)), this.floorY) - 0.22))
  }

  private applyWalkCamera() {
    this.camera.position.copy(this.pos)
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch))
    this.camera.lookAt(this.pos.clone().add(dir))
  }

  // ───────────────────────── Input ─────────────────────────

  private onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
    // a shortcut is not a step — and while Cmd is held a Mac never says that the letter pressed with it was let go
    if (e.metaKey || e.ctrlKey || e.altKey) return
    this.keys.add(e.key.toLowerCase())
    this.dirty = true
  }
  private onKeyUp = (e: KeyboardEvent) => {
    // letting go of Cmd is all that is heard of the keys that were held down with it
    if (e.key === 'Meta') this.keys.clear()
    else this.keys.delete(e.key.toLowerCase())
  }
  private onBlur = () => this.keys.clear()

  /** Where something on the page is on the view, from its top left corner. */
  private within(cx: number, cy: number): Vec2 {
    const r = this.renderer.domElement.getBoundingClientRect()
    return v(cx - r.left, cy - r.top)
  }

  /** A press on one of the handles drawn over the view: the same as one on the view itself, but for what it has landed on. */
  press(e: PointerEvent, handle: string) {
    this.handle = handle
    this.renderer.domElement.dispatchEvent(new PointerEvent('pointerdown', e))
    this.handle = undefined
  }
  /** A tap at a place on the view that a tool had taken hold of, and turned out to have no use for. */
  poke(x: number, y: number) {
    const r = this.renderer.domElement.getBoundingClientRect()
    this.tap(x + r.left, y + r.top, false, 8)
  }
  /** Hand a finger over to the camera's own controls, which have been told nothing of it so far. */
  private pass(q: { id: number; type: string; x: number; y: number }) {
    this.passing = true
    this.renderer.domElement.dispatchEvent(new PointerEvent('pointerdown', { pointerId: q.id, pointerType: q.type, isPrimary: true, clientX: q.x, clientY: q.y, button: 0, buttons: 1 }))
    this.passing = false
  }
  /** What a tool had hold of has been dropped. `keep`: it was only the letting go that nothing was heard of. */
  private letGo(keep = false) {
    this.held = null
    this.hands?.drop(keep)
  }
  /** Everything done with this finger from now on is for the view, wherever it goes. */
  private capture(id: number) {
    try {
      this.renderer.domElement.setPointerCapture(id)
    } catch {
      // a pointer that has already gone cannot be held on to: whatever it was doing just ends where it leaves the view
    }
  }

  private onDown = (e: PointerEvent) => {
    if (this.passing) return
    const now = performance.now()
    // the side of the hand that holds the pen does nothing at all, to the camera either
    if (this.ptrs.palm(e.pointerType, now)) return e.stopImmediatePropagation()
    const walk = this.opts?.mode === 'walk'
    this.swing = null
    this.ptrs.down(e.pointerId, e.pointerType, e.isPrimary, e.clientX, e.clientY, now)
    if (this.held && (this.held.id === e.pointerId || !this.ptrs.has(this.held.id))) this.letGo(true)
    if (this.ptrs.size > 1) {
      const lie = this.pairWay()
      this.twist = lie === undefined ? null : { lie, by: 0, on: false }
      // a second finger: a pinch or a two-finger turn, never a tap. The first finger keeps the look.
      this.many = true
      const first = this.held && this.ptrs.get(this.held.id)
      if (first) {
        // a tool had hold of the first: it is the two of them together that are meant, and they move the view
        this.letGo()
        if (walk) this.drag = { id: first.id, x: first.x, y: first.y, sx: first.x, sy: first.y, moved: true, timeStamp: 0 }
        else this.pass(first)
      }
      if (walk) this.capture(e.pointerId)
      return
    }
    this.many = false
    const at = this.within(e.clientX, e.clientY)
    if (e.button === 0 && this.hands?.down(at.x, at.y, this.handle)) {
      e.stopImmediatePropagation()
      this.drag = null
      this.held = { id: e.pointerId, ...at, moved: false }
      this.capture(e.pointerId)
      return
    }
    if (walk) this.capture(e.pointerId)
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, timeStamp: e.timeStamp }
  }
  private onMove = (e: PointerEvent) => {
    if (e.pointerType === 'pen') this.ptrs.penSeen(performance.now())
    this.ptrs.move(e.pointerId, e.clientX, e.clientY, performance.now())
    this.turnWith()
    if (this.held) {
      if (this.held.id !== e.pointerId) return
      // the button came up somewhere else, and nothing was heard of it
      if (e.pointerType === 'mouse' && !e.buttons) return this.letGo(true)
      // seen to once a frame, however often it is told of
      Object.assign(this.held, this.within(e.clientX, e.clientY), { moved: true })
      return
    }
    if (e.pointerType === 'mouse' && !e.buttons && this.hands) this.over = this.within(e.clientX, e.clientY)
    // the first of two fingers has lifted: the one still down carries on looking round
    if (!this.drag && this.many && this.ptrs.has(e.pointerId)) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: true, timeStamp: 0 }
    const d = this.drag
    if (!d || d.id !== e.pointerId) return
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) d.moved = true
    if (this.opts?.mode === 'walk' && d.moved) {
      const s = e.pointerType === 'touch' ? 0.0052 : 0.0042
      this.yaw -= (e.clientX - d.x) * s
      this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - (e.clientY - d.y) * s))
      // on the way somewhere: look about, and still get there
      if (this.tween) this.tween.look = false
      this.dirty = true
    }
    d.x = e.clientX
    d.y = e.clientY
  }
  private onUp = (e: PointerEvent) => {
    this.ptrs.up(e.pointerId)
    const h = this.held
    if (h?.id === e.pointerId) {
      this.held = null
      guardTap(e, this.renderer.domElement)
      const at = this.within(e.clientX, e.clientY)
      this.tapped = { ...at, when: performance.now() }
      this.hands?.move(at.x, at.y)
      this.hands?.up(at.x, at.y)
      return
    }
    const d = this.drag
    if (!d || d.id !== e.pointerId) return
    this.drag = null
    guardTap(e, this.renderer.domElement)
    // the other buttons of a mouse only ever move the view
    if (this.many || d.moved || e.button > 0 || !wasTap(d, e)) return
    const dbl = e.timeStamp - this.lastTap < 340
    this.lastTap = e.timeStamp
    this.tapped = { ...this.within(e.clientX, e.clientY), when: performance.now() }
    this.tap(e.clientX, e.clientY, dbl, e.pointerType === 'touch' ? 17 : 8)
  }
  /** The system took the touch for something of its own — a scroll, a swipe from the edge: whatever it was, it was no tap. */
  private onCancel = (e: PointerEvent) => {
    this.ptrs.up(e.pointerId)
    if (this.held?.id === e.pointerId) this.letGo()
    if (this.drag?.id === e.pointerId) this.drag = null
  }
  private onLeave = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || this.held) return
    this.over = null
    this.hands?.hover()
  }

  /** While the button of the mouse is for drawing with, it is the other one that turns the view about. Two fingers move it and turn it whatever is in hand. */
  drawing(on: boolean) {
    this.orbit.mouseButtons.RIGHT = on ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN
    this.orbit.mouseButtons.MIDDLE = on ? THREE.MOUSE.PAN : THREE.MOUSE.DOLLY
  }
  /** Which way two fingers lie from each other. */
  private pairWay(): number | undefined {
    const [a, b, more] = this.ptrs.touches()
    return a && b && !more ? Math.atan2(b.y - a.y, b.x - a.x) : undefined
  }
  /** Two fingers turned round each other turn what they are on, once it is plain that they are doing so and not only sliding or pinching it. */
  private turnWith() {
    const lie = this.opts?.mode === '3d' ? this.pairWay() : undefined
    if (lie === undefined || !this.twist) return
    const d = Math.atan2(Math.sin(lie - this.twist.lie), Math.cos(lie - this.twist.lie))
    this.twist = { lie, by: this.twist.by + d, on: this.twist.on || Math.abs(this.twist.by + d) > 0.15 }
    if (this.twist.on) this.orbit.rotateLeft(-d)
  }
  /** The wheel turned over something drawn on top of the view: it is meant for the view. */
  wheel(e: WheelEvent) {
    this.renderer.domElement.dispatchEvent(new WheelEvent('wheel', e))
  }
  private onWheel = (e: WheelEvent) => {
    this.swing = null
    if (this.opts?.mode !== 'walk') return
    e.preventDefault()
    // on the way to somewhere: not to be knocked off course, nor stood at the height of whatever is passed on the way
    if (this.tween || !e.deltaY) return
    // a notch of a mouse wheel is a short pace; two fingers on a trackpad send a stream of small amounts, and go as far as they are moved
    const pace = isMouseWheel(e) ? -Math.sign(e.deltaY) * 0.45 : Math.max(-0.45, Math.min(0.45, -e.deltaY * (e.ctrlKey ? 0.02 : 0.004)))
    this.stepWalk(new THREE.Vector2(0, pace))
    this.dirty = true
  }

  /** Is it on show, itself and everything it belongs to? */
  private seen(ob: THREE.Object3D | null): boolean {
    for (let n = ob; n; n = n.parent) if (!n.visible) return false
    return true
  }

  /** The ground outside, and whatever is laid or stands on it. */
  private outside = () => [this.grass, this.ground, ...this.gardenRough, ...this.gardenTops, ...this.fences, ...this.roads.children]

  /**
   * What is there at a place on the view. `wide` is how far off something small it can be and still be meant for that, in dots;
   * `solid`, that walls being seen through are still walls, and the cables in them are in nobody's way, for something to be put on them;
   * `tails`, that a loose end of a cable is still looked for there; `names`, that the name of a thing is as good as the thing; `bare`,
   * that only what the building and the ground are made of will do, whatever is fixed to that, let into it or standing in front of it.
   */
  find(x: number, y: number, { wide = 8, solid: whole, tails, names, bare }: { wide?: number; solid?: boolean; tails?: boolean; names?: boolean; bare?: boolean } = {}): Found {
    const { mode, layers } = this.opts!
    const walk = mode === 'walk'
    const [w, h] = [this.el.clientWidth || 1, this.el.clientHeight || 1]
    // from outside everything is small, and what is tapped is as likely to be the room it is in
    const slack = walk ? (wide * 2 * Math.tan((this.camera.fov * Math.PI) / 360)) / h : 0
    const rc = this.ray(x, y)
    // a name is written over whatever is behind it, and is as good as what it is the name of
    const said = names && this.scenery.names.at(this.camera, h, x - w / 2, h / 2 - y)
    const named = said && this.called(said.key)
    if (named) return named
    /** Looking upwards: at a ceiling, or at the underside of a floor. */
    const rising = rc.ray.direction.y > 0
    const { floors, ceilings, solid } = this.scenery
    // what is in the way: floors and whatever ceilings are on show, and — unless they are being seen through — walls, stairs and roofs
    const over = layers.xray && !whole ? floors : [...solid, ...ceilings]
    const hits = this.meet(rc, over)
    const first: THREE.Intersection | undefined = hits[0]
    // out of doors, the ground: nearer than anything of a building — or over the top of it, where there is a cellar below
    const ground = this.meet(rc, this.outside())[0]
    const outdoors = ground && (!walk || ground.distance < 60) && (!first || ground.distance < first.distance) ? ground : undefined
    const cover = outdoors ?? first
    const on = outdoors ? this.onGrounds(outdoors.point) : this.placeAt(rc, hits, rising)
    const floor = !outdoors && first?.object.userData.t === 'floor' && !rising
    const line = { from: rc.ray.origin, way: rc.ray.direction }

    const meant = bare ? undefined : this.meant(rc, over, hits, slack)
    // a window or a door is as good as solid, but for the glass: what is seen through that and tapped right on is what is meant
    const part = this.scenery.partAt(line)
    const seen = part && part.far < (cover?.distance ?? Infinity) + 0.35 ? part : undefined
    const cable = whole && !tails ? undefined : this.scenery.cableAt(line, whole)
    const front = beforeStairs(meant, cable)
    if (meant && !front && !(seen && !seen.glass && seen.far < meant.far - 0.05)) return { hit: `${meant.it.t}:${meant.it.id}`, right: meant.on, on, at: meant.at }
    // Walking, a cable is picked in the wall or the ceiling it runs in. Under a floor it is only in the way of going there.
    if (cable && (front || !walk || ((!cover || cable.far < cover.distance + (floor || outdoors ? 0 : 0.3)) && !(seen && !seen.glass && seen.far < cable.far)))) return { hit: cable.hit, on, at: rc.ray.at(cable.far, new THREE.Vector3()) }
    if (seen) {
      // what is put on a window or a door is on the wall that is in, and not on whatever is seen through it
      const [kind, id] = seen.hit.split(':')
      const o = kind === 'opening' ? findOpening(this.p!, id) : undefined
      const pane = o || !seen.level ? undefined : findLevel(this.p!, seen.buildingId ?? '', seen.level)
      const glass = pane && wallAlong(pane.b, pane.l, line)
      // nothing is behind a wall of glass, seen from inside it, but the garden: there it is the wall that is meant
      return { hit: seen.hit, ...(glass && { glass }), on: (o && wallAlong(o.b, o.l, line, o.o)) ?? (outdoors || !on ? glass : undefined) ?? on, at: rc.ray.at(seen.far, new THREE.Vector3()) }
    }
    const { t, hit } = (cover?.object.userData ?? {}) as { t?: string; hit?: string }
    if (outdoors) return { hit: hit ?? null, on, at: outdoors.point, outdoors: t === 'ground' }
    if (!first) return { hit: null, on }
    const at = first.point
    if (t === 'roof') {
      const b = this.p?.buildings.find((q) => q.id === first.object.userData.id)
      const n = b && Math.abs(first.face?.normal.y ?? 1) < 0.2 ? this.looks(first) : undefined
      const [q, r] = b && n ? [fromSite(b, v(at.x, at.z)), fromSite(b, v(at.x + n.x, at.z + n.z))] : []
      return { hit: b ? (roofOn(b, fromSite(b, v(at.x, at.z)), at.y) ?? `building:${b.id}`) : null, on, at, ...(q && r && { end: { at: q, up: at.y, out: v(r.x - q.x, r.y - q.y) } }) }
    }
    // with nothing but what the building is made of wanted, a pillar is as much that as a wall is
    if (t === 'fabric') return { hit: `asset:${first.object.userData.id as ID}`, on, at }
    const wall = this.wallOf(first)
    const loc = findLevel(this.p!, (on ?? wall)?.buildingId ?? '', (on ?? wall)?.levelId ?? '')
    if (!loc) return { hit: null, on, at }
    const { b, l } = loc
    if (wall) return { hit: wallOn(l, wall.at, wall.out ?? v(0, 0)) ?? null, on, at, wall }
    const room = on && roomsAt(l, v(on.x, on.y))[0]
    return { hit: room ? `room:${room.id}` : null, on, at, ...(floor && { floor: { b, l } }) }
  }

  /** The doorway that is tapped, by the door in it or by looking through it on the way to what is seen there: the wall that it is in, at the middle of it. */
  doorway(x: number, y: number, f: Found): Found | undefined {
    const { origin: from, direction: way } = this.ray(x, y).ray
    const part = this.scenery.doorwayAt({ from, way })
    const past = f.at ? Math.hypot(f.at.x - from.x, f.at.y - from.y, f.at.z - from.z) + 0.05 : Infinity
    const hit = f.hit?.startsWith('opening:') ? f.hit : part && part.far < past ? part.hit : undefined
    const o = hit ? findOpening(this.p!, hit.slice(8)) : undefined
    const on = o && o.o.kind !== 'window' ? wallAlong(o.b, o.l, { from, way }, o.o) : undefined
    if (!o || !on) return undefined
    const q = toSite(o.b, v(o.o.x, o.o.y))
    return { hit: hit!, on, at: { x: q.x, y: o.l.elevation + on.up, z: q.y } }
  }

  /** The wall that is tapped for something to go up against: the first of that storey on the way to what is seen there, which may be a room by its window or through an open door. */
  wallFirst(x: number, y: number, f: Found): Found {
    const loc = f.on && f.at && !f.outdoors ? findLevel(this.p!, f.on.buildingId, f.on.levelId) : undefined
    const { origin: from, direction: way } = this.ray(x, y).ray
    const on = loc && wallAlong(loc.b, loc.l, { from, way })
    if (!on) return f
    const q = toSite(loc.b, v(on.x, on.y))
    const at = { x: q.x, y: loc.l.elevation + on.up, z: q.y }
    const far = (c: Vec3) => Math.hypot(c.x - from.x, c.y - from.y, c.z - from.z)
    return far(at) < far(f.at!) + 0.05 ? { ...f, on, at } : f
  }

  /** `wide` is how far off something small a tap can land and still be meant for it, in dots. */
  private tap(cx: number, cy: number, dbl: boolean, wide: number) {
    const o = this.opts
    if (!o) return
    const { x, y } = this.within(cx, cy)
    if (o.calm) {
      // the handle of a door, or whatever hangs on it, is not as good as the door here: there is nothing else to press
      const [kind, door] = this.find(x, y, { wide }).hit?.split(':') ?? []
      if (kind === 'opening') this.ev.onDoor?.(door)
      return
    }
    if (o.measuring) return this.mark(this.ray(x, y))
    if (this.hands?.tap(x, y, wide)) return
    const f = this.find(x, y, { wide, names: true })
    if (!dbl && this.ev.onTap?.(v(x, y), f)) return
    const walk = o.mode === 'walk'
    const [t, id] = f.hit?.split(':') ?? []
    if (t === 'building' && dbl) {
      // a second tap goes to it
      const b = this.p!.buildings.find((q) => q.id === id)
      if (b && !walk) return this.ev.onLevel(b.id, groundLevel(b).id)
    }
    if (walk && t === 'stair' && dbl && f.at) return this.climb(f.at, id)
    if (f.hit && t !== 'room' && t !== 'wall' && !f.outdoors) return this.ev.onPick(picked(f.hit))
    if (walk) {
      // on foot a floor is first of all somewhere to go, and a wall something to look at or behind. To change it is offered beside that
      const near = f.wall && f.at && this.pos.distanceTo(new THREE.Vector3(f.at.x, f.at.y, f.at.z)) > 6 ? { ...f, wall: undefined } : f
      if (f.outdoors && f.at) {
        const { x: ax, y: ay, z: az } = f.at
        this.aimAt(new THREE.Vector3(ax, ay, az), dbl, () => this.moveTo(ax, az, ay))
      } else if (f.floor && f.at) {
        const { b, l } = f.floor
        const at = new THREE.Vector3(f.at.x, l.elevation, f.at.z)
        this.aimAt(at, dbl, () => {
          this.setWalkLevel(b.id, l.id)
          const stand = at.clone().setY(at.y + EYE)
          const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw))
          this.flyTo(stand, stand.clone().add(fwd).setY(stand.y + Math.sin(this.pitch)))
        })
      } else this.dropAim()
      if (dbl) return
      this.ev.onPick(null)
      return this.ev.onNear?.(near)
    }
    // From outside, a floor can be walked on as well as picked. Most floors are behind a wall: that of a room, inside or out, is as good a place to tap.
    const loc = f.wall && findLevel(this.p!, f.wall.buildingId, f.wall.levelId)
    const q = loc && f.wall!.out && roomByWall(loc.l, f.wall!.at, f.wall!.out)
    if (f.floor && f.at) this.offer(f.floor.b, f.floor.l, v(f.at.x, f.at.z), dbl, f.floor.best)
    else if (q) this.offer(loc.b, loc.l, toSite(loc.b, q), dbl)
    else this.dropAim()
    if (!dbl) this.ev.onPick(f.hit ? picked(f.hit) : null)
  }
  /** Go and stand on a step. */
  private climb(at: Vec3, stairId: ID) {
    const b = this.p!.buildings.find((q) => q.levels.some((l) => l.stairs?.some((st) => st.id === stairId)))
    const on = nearest(
      this.standing(at.x, at.z).filter((c) => c.buildingId === b?.id),
      at.y,
    )
    if (!on) return
    this.dropAim()
    this.setWalkLevel(on.buildingId, on.levelId)
    const stand = new THREE.Vector3(at.x, on.y + EYE, at.z)
    this.flyTo(stand, stand.clone().add(new THREE.Vector3(Math.sin(this.yaw), Math.sin(this.pitch), Math.cos(this.yaw))))
  }

  /** What the name of something stands for, if there is anything to be done about it. */
  private called(id: ID): Found | undefined {
    const p = this.p!
    for (const [t, list] of [['board', p.boards], ['asset', p.assets], ['point', p.points], ['wish', p.wishes ?? []]] as const) if (list.some((x) => x.id === id)) return { hit: `${t}:${id}`, on: null }
    if (this.opts!.mode !== '3d') return undefined
    if (p.buildings.some((b) => b.id === id)) return { hit: `building:${id}`, on: null }
    for (const b of p.buildings)
      for (const l of b.levels) {
        const r = l.rooms.find((x) => x.id === id)
        if (!r) continue
        const at = toSite(b, this.standIn(b, l, r))
        return { hit: `room:${id}`, on: null, at: { x: at.x, y: l.elevation, z: at.y }, floor: { b, l, best: b.grounds || r.open ? undefined : roomView(p, b, l, r, this.scenery.barriers) } }
      }
    return undefined
  }

  /** Mark a floor that has been tapped from outside, for it to be walked on, or go straight there. `best` is somewhere better to stand, when it is the whole room that is wanted. */
  private offer(b: Building, l: Level, at: Vec2, now: boolean, best?: Spot) {
    const here = this.footing(b, l, new THREE.Vector3(at.x, l.elevation, at.y))
    const to = best ? { ...here, x: best.at.x, z: best.at.y, y: best.y, yaw: Math.atan2(best.look.x - best.at.x, best.look.z - best.at.y) } : here
    this.aimAt(new THREE.Vector3(here.x, here.y, here.z), now, () => this.ev.onFloor?.(to, true))
    if (this.aim) this.ev.onFloor?.(to)
  }

  /** Where somebody would stand who was put down at a place that has been tapped: clear of the walls, and looking the way it is being looked from. */
  private footing(b: Building, l: Level, at: THREE.Vector3): Stood {
    const walls = this.scenery.barriers.filter((s) => s.levelId === l.id)
    const clear = (x: number, z: number) => this.standing(x, z).some((c) => c.levelId === l.id && Math.abs(c.y - at.y) < 0.02 && !c.head) && !walls.some((s) => closestOnSeg(v(x, z), s.a, s.b).d < s.r + 0.1 || crosses(at.x, at.z, x, z, s.a, s.b))
    let [x, z] = [at.x, at.z]
    look: for (const r of [0, 0.2, 0.4, 0.6, 0.9])
      for (let k = 0; k < (r ? 12 : 1); k++) {
        const q = [at.x + Math.cos((k * Math.PI) / 6) * r, at.z + Math.sin((k * Math.PI) / 6) * r]
        if (!clear(q[0], q[1])) continue
        ;[x, z] = q
        break look
      }
    const way = this.orbit.target.clone().sub(this.camera.position)
    return { buildingId: b.id, levelId: l.id, x, y: at.y, z, yaw: lookFrom(v(x, z), Math.atan2(way.x, way.z), walls), pitch: -0.05 }
  }

  /** The way a place on the screen points: from the left to the right of it, and from the bottom to the top, each from −1 to 1. */
  private pointing(x: number, y: number): THREE.Raycaster {
    const rc = new THREE.Raycaster()
    rc.setFromCamera(new THREE.Vector2(x, y), this.camera)
    return rc
  }
  /** The way a place on the view points, in dots from the top left corner of it. */
  private ray(x: number, y: number): THREE.Raycaster {
    return this.pointing((x / (this.el.clientWidth || 1)) * 2 - 1, 1 - (y / (this.el.clientHeight || 1)) * 2)
  }
  /** The same as a line, for the sums. */
  line(x: number, y: number): Ray {
    const { origin, direction } = this.ray(x, y).ray
    return { from: origin, way: direction }
  }
  /** Where a place on the view is on the flat, so high over the site: nowhere, when it looks out over the top of that, or so far that it could be anywhere. */
  flat(x: number, y: number, high: number): Vec2 | undefined {
    const { from, way } = this.line(x, y)
    const far = (high - from.y) / way.y
    return far > 0 && far < (this.opts?.mode === 'walk' ? 40 : 900) ? v(from.x + way.x * far, from.z + way.z * far) : undefined
  }
  /** On foot, where on the floor of a storey is being pointed at: on the floor itself, or at the foot of the wall that is in the way. */
  foot(x: number, y: number, levelId: ID, high: number): Vec2 | undefined {
    const h = this.meet(this.ray(x, y), this.scenery.solid)[0]
    const home = h?.object.parent?.userData as { levelId?: ID } | undefined
    const own = h && (h.object.userData.levelId ?? home?.levelId) === levelId && h.object.userData.t !== 'stair'
    return own ? v(h.point.x, h.point.z) : this.flat(x, y, high)
  }
  /** Where on the outside of a roof, or on the slope over an attic, is being pointed at. */
  slope(x: number, y: number): Vec3 | undefined {
    return this.meet(this.ray(x, y), this.scenery.solid).find((h) => h.object.userData.t === 'roof')?.point
  }
  /** How far round it is looking from the way the plan is drawn, with the top of that straight ahead. */
  heading(): number {
    const way = this.camera.getWorldDirection(new THREE.Vector3())
    return Math.atan2(way.x, -way.z)
  }
  /** Which way on the site is across the screen and down it, to the nearest quarter of a turn. */
  turned(across: number, down: number): Vec2 {
    const q = Math.round(this.heading() / (Math.PI / 2)) * (Math.PI / 2)
    const [c, s] = [Math.round(Math.cos(q)), Math.round(Math.sin(q))]
    return v(across * c - down * s, across * s + down * c)
  }
  /** How many dots there are to a metre held up at a place, facing the camera. */
  scale(at: Vec2, high: number): number {
    const away = new THREE.Vector3(at.x, high, at.y).sub(this.camera.position)
    const deep = Math.max(0.2, away.dot(this.camera.getWorldDirection(new THREE.Vector3())))
    return (this.el.clientHeight || 1) / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * deep)
  }
  /** How big the view is, in dots. */
  size(): { w: number; h: number } {
    return { w: this.el.clientWidth || 1, h: this.el.clientHeight || 1 }
  }
  /** What the marks of the tools are drawn with, as the view stands. `floor`: how high the floor being worked on is at a place. */
  pen(floor: (q: Vec2) => number): Ink {
    return solidInk(this.camera, this.el.clientWidth || 1, this.el.clientHeight || 1, floor)
  }
  /** The item or board that a place on the view is right beside, if it is on show there. `not` is left out. */
  near(x: number, y: number, not?: string): string | null {
    const over = [...this.scenery.solid, ...this.scenery.ceilings]
    const ink = this.pen(() => 0)
    let best: { hit: string; off: number } | undefined
    for (const g of this.scenery.grips()) {
      const hit = `${g.t}:${g.id}`
      if ((g.t !== 'point' && g.t !== 'board') || hit === not) continue
      const c = ink.at(v(g.at.x, g.at.z), g.at.y)
      const off = c ? Math.hypot(c.x - x, c.y - y) : Infinity
      if (off < 15 + g.r * this.scale(v(g.at.x, g.at.z), g.at.y) && (!best || off < best.off) && !this.hidden(g, over)) best = { hit, off }
    }
    return best?.hit ?? null
  }
  /** Out on the site, the ground is the floor of the grounds: somewhere to put a lamp post, or a note. */
  private onGrounds(at: THREE.Vector3): Hit3D | null {
    const g = this.p?.buildings.find((b) => b.grounds)
    if (!g) return null
    const q = fromSite(g, v(at.x, at.z))
    return { buildingId: g.id, levelId: g.levels[0].id, x: q.x, y: q.y, up: 0, surface: 'floor' }
  }
  /** What of these it comes to, nearest first, leaving out whatever is not on show. */
  private meet = (rc: THREE.Raycaster, of: THREE.Object3D[]) => rc.intersectObjects(of, false).filter((h) => this.seen(h.object))

  /** The surface that something new is to go on, or null where there is none. */
  private placeAt(rc: THREE.Raycaster, met: THREE.Intersection[], rising: boolean): Hit3D | null {
    // A ceiling is somewhere to put a light when it is looked up at — whether or not ceilings are being
    // drawn just now — and never when it is looked down on from the storey above.
    let hits = met.filter((h) => h.object.userData.t !== 'ceiling')
    const walk = this.opts?.mode === 'walk'
    if (rising && walk) {
      const { ceiling } = this.paint
      const side = ceiling.side
      ceiling.side = THREE.DoubleSide
      const over = rc.intersectObjects(this.scenery.ceilings, false).filter((h) => this.seen(h.object.parent))
      ceiling.side = side
      hits = [...hits, ...over].sort((p, q) => p.distance - q.distance)
    }
    const h = hits[0]
    // looked up at from inside an attic, the slope of the roof is where a light goes
    const loft = h && walk && rising && h.object.userData.t === 'roof' ? this.p?.buildings.find((x) => x.id === h.object.userData.id) : undefined
    const attic = loft?.levels.find((x) => x.attic && x.id === this.walkLevel)
    if (h && loft && attic) {
      const at = fromSite(loft, v(h.point.x, h.point.z))
      return { buildingId: loft.id, levelId: attic.id, x: at.x, y: at.y, up: h.point.y - attic.elevation, surface: 'ceiling' }
    }
    let home: THREE.Object3D | null = h?.object ?? null
    while (home && !home.userData.levelId) home = home.parent
    const b = home ? this.p?.buildings.find((x) => x.id === home!.userData.buildingId) : undefined
    let l = b?.levels.find((x) => x.id === home!.userData.levelId)
    if (!h || !b || !l || h.object.userData.t === 'roof') return null
    const t = h.object.userData.t as string
    let surface: Hit3D['surface'] = t === 'floor' ? 'floor' : t === 'ceiling' ? 'ceiling' : 'wall'
    if (t === 'fabric') return this.onPiece(h, b, l)
    // the underside of a floor is the ceiling of the storey below it
    const under = t === 'floor' && rising ? levelBelow(b, l) : undefined
    if (under) {
      l = under
      surface = 'ceiling'
    }
    const at = fromSite(b, v(h.point.x, h.point.z))
    return { buildingId: b.id, levelId: l.id, x: at.x, y: at.y, up: h.point.y - l.elevation, surface, out: surface === 'wall' ? this.wallOf(h)?.out : undefined }
  }

  /** A place on a pillar, a beam or a section of a wall: on the side of it that is seen, or on the underside. What is flush with its wall is that wall, for whatever is to go on it. */
  private onPiece(h: THREE.Intersection, b: Building, l: Level): Hit3D {
    const { id, fix } = h.object.userData as { id: ID; fix?: boolean }
    const at = fromSite(b, v(h.point.x, h.point.z))
    const n = this.looks(h)
    const q = n && fromSite(b, v(h.point.x + n.x, h.point.z + n.z))
    return { buildingId: b.id, levelId: l.id, x: at.x, y: at.y, up: h.point.y - l.elevation, surface: n ? 'wall' : 'ceiling', ...(q && { out: v(q.x - at.x, q.y - at.y) }), ...(fix && { fixed: id }) }
  }

  /**
   * What a tap is meant for, of all that can be picked along the way it points. `over` is what
   * can be in the way of it, and `hits` where the way it points meets that.
   */
  private meant(rc: THREE.Raycaster, over: THREE.Object3D[], hits: THREE.Intersection[], slack = 0): Met<Grip | Flight> | undefined {
    // as far as the first thing in the way — and a little into it, for whatever is fixed to its face
    let reach = rc.far
    let wall = Infinity
    for (const h of hits) {
      reach = Math.min(reach, h.distance + (h.object.userData.t === 'floor' || h.object.userData.t === 'ceiling' ? 0.05 : 0.3))
      if (h.object.userData.t !== 'stair') wall = Math.min(wall, h.distance)
    }
    // a flight of stairs is tapped where it is seen, not through the wall beside it
    const flights = this.meet(rc, this.scenery.stairs)
      .filter((h) => h.distance < reach && h.distance <= wall + 0.03)
      .map((h) => ({ it: h.object.userData as Flight, at: h.point, far: h.distance, on: true, off: 0 }))
    return meantOf({ from: rc.ray.origin, way: rc.ray.direction }, this.scenery.grips(), reach, wall, flights, (g) => this.hidden(g, over), slack)
  }

  /** Whether something small is out of sight behind any of these: on the far side of the wall that was tapped, say. A mark on a cable in a wall is over the wall. */
  private hidden(it: Grip, over: THREE.Object3D[]): boolean {
    const from = this.camera.position
    const way = new THREE.Vector3(it.at.x, it.at.y, it.at.z).sub(from)
    const far = way.length()
    return far >= 0.05 && this.meet(new THREE.Raycaster(from, way.normalize(), 0, Math.max(0.01, far - (it.t === 'note' || it.t === 'wish' ? 0.2 : 0.03))), over).some((h) => h.object.userData.id !== it.id)
  }

  /** The way a surface that has been hit looks, level with the ground and towards the camera. Nothing for a floor or a ceiling. */
  private looks(h: THREE.Intersection): THREE.Vector3 | undefined {
    if (!h.face) return undefined
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld).setY(0)
    if (n.length() < 0.5) return undefined
    n.normalize()
    return n.dot(this.camera.position.clone().sub(h.point)) < 0 ? n.negate() : n
  }

  /** The stretch of wall something hit is part of. */
  private wallOf(h: THREE.Intersection): WallSpot | undefined {
    if (h.object.userData.t !== 'wall') return undefined
    const home = h.object.parent?.userData as { buildingId?: ID; levelId?: ID } | undefined
    const loc = this.p && home?.buildingId && home.levelId ? findLevel(this.p, home.buildingId, home.levelId) : undefined
    if (!loc) return undefined
    const c = this.camera.position
    const n = this.looks(h) ?? new THREE.Vector3(c.x - h.point.x, 0, c.z - h.point.z).normalize()
    const hit = fromSite(loc.b, v(h.point.x, h.point.z))
    const q = fromSite(loc.b, v(h.point.x + n.x, h.point.z + n.z))
    return { buildingId: loc.b.id, levelId: loc.l.id, ...wallAt(loc.l, hit, v(q.x - hit.x, q.y - hit.y), fromSite(loc.b, v(c.x, c.z))) }
  }

  /** The wall straight ahead, if there is one near enough to be looking at. */
  wallAhead(): WallSpot | undefined {
    const p = this.p
    if (!p) return undefined
    const loc = findLevel(p, this.walkBuilding, this.walkLevel)
    const here = loc && !loc.b.grounds && roomAt(loc.b, loc.l, this.pos) ? facingWall(loc.b, loc.l, this.pos, this.yaw) : undefined
    if (here) return { buildingId: this.walkBuilding, levelId: this.walkLevel, ...here }
    const rc = new THREE.Raycaster()
    // level with the floor: looking down at a skirting board is still looking at the wall
    rc.set(this.camera.position, new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)))
    rc.far = 12
    const h = rc.intersectObjects(this.scenery.solid, false).filter((x) => x.object.userData.t === 'wall' && this.seen(x.object))[0]
    return h && this.wallOf(h)
  }

  /** Mark a place on the floor to walk to. A second tap on it, or a double tap to begin with, is the word to go. */
  private aimAt(at: THREE.Vector3, now: boolean, go: () => void) {
    const same = this.aim && this.aim.at.distanceTo(at) < Math.max(0.5, this.camera.position.distanceTo(at) * 0.09)
    if (now || same) {
      const to = same ? this.aim!.go : go
      this.dropAim()
      to()
      return
    }
    this.dropAim()
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.32, 36), new THREE.MeshBasicMaterial({ color: 0x4cc2ff, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(at.x, at.y + 0.03, at.z)
    // far off it is drawn bigger, so that there is something to tap
    mesh.scale.setScalar(Math.max(1, this.camera.position.distanceTo(at) / 5))
    mesh.renderOrder = 14
    this.marks.add(mesh)
    this.aim = { mesh, at: at.clone(), till: performance.now() + 7000, go }
    this.dirty = true
    this.ev.onAim?.(true)
  }
  private dropAim() {
    if (!this.aim) return
    this.marks.remove(this.aim.mesh)
    disposeTree(this.aim.mesh)
    this.aim = null
    this.dirty = true
    this.ev.onAim?.(false)
    if (this.opts?.mode === '3d') this.ev.onFloor?.(undefined)
  }

  // ───────────────────────── The tape measure ─────────────────────────

  /** A tap with the tape out: the first is where it is held, the next is how far it is pulled, and the one after starts again. */
  private mark(rc: THREE.Raycaster) {
    const over = [...this.scenery.solid, ...this.scenery.ceilings]
    const surface = this.meet(rc, [...over, ...this.gardenTops, ...this.roads.children, ...this.gardenRough, this.grass, this.ground])[0]
    const meant = this.meant(rc, over, this.meet(rc, over))
    const it = meant && meant.it.t !== 'stair' ? (meant.it as Grip) : undefined
    // an accessory is measured from its middle, however near the edge of it the tap lands; an appliance, from where it is tapped
    const from = it?.mid ? it.at : it ? meant!.at : surface?.point
    if (!from) return
    const at = new THREE.Vector3(from.x, from.y, from.z)
    // on a wall, the floor it is over is the one a pace out from it: right under it might be the storey above, or the ground outside
    const n = it?.mid ? it.front : it ? undefined : this.looks(surface!)
    const under = standingAt(this.p!, at.x + (n?.x ?? 0) * 0.35, at.z + (n?.z ?? 0) * 0.35, this.walkBuilding, true).filter((c) => c.y < at.y + 0.05)
    const high = Math.max(0, at.y - Math.max(0, ...under.map((c) => c.y)))
    const had = this.tape && !this.tape.b ? this.tape : null
    if (!had) {
      this.dropTape(true)
      const group = new THREE.Group()
      this.marks.add(group)
      this.tape = { a: at, aHigh: high, group }
    } else had.b = at
    const t = this.tape!
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd400, depthTest: false, transparent: true }))
    dot.position.copy(at)
    dot.renderOrder = 17
    t.group.add(dot)
    if (t.b) {
      const line = new Heap()
      line.bar(t.a, t.b, 0.012, rgb(0xffd400))
      const run = line.made(new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }))
      if (run) {
        run.renderOrder = 16
        t.group.add(run)
      }
      const straight = t.a.distanceTo(t.b)
      this.scenery.tape({ key: 'tape', text: `${straight.toFixed(2)} m`, at: t.a.clone().lerp(t.b, 0.5), rank: RANK.tape, size: 0.14, look: 'tape' })
      this.ev.onMeasure?.({ from: t.aHigh, to: { straight, along: Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z), up: t.b.y - t.a.y, high } })
    } else this.ev.onMeasure?.({ from: t.aHigh })
    this.dirty = true
  }
  private dropTape(quiet = false) {
    if (!this.tape) return
    this.marks.remove(this.tape.group)
    disposeTree(this.tape.group)
    this.scenery.tape()
    this.tape = null
    this.dirty = true
    if (!quiet) this.ev.onMeasure?.(null)
  }
  /** Take up the tape and leave it ready to start again. */
  clearTape() {
    this.dropTape()
  }

  private stepWalk(move: THREE.Vector2) {
    // a long pace — a notch of the wheel, a slow frame — is taken in short ones: in a single stride it would clear a wall
    const n = Math.max(1, Math.ceil(move.length() / 0.12))
    const fx = Math.sin(this.yaw)
    const fz = Math.cos(this.yaw)
    // move.x is to the right and move.y straight on, in metres
    const dx = (fx * move.y - fz * move.x) / n
    const dz = (fz * move.y + fx * move.x) / n
    let at = { x: this.pos.x, z: this.pos.z, y: this.floorY, buildingId: this.walkBuilding, levelId: this.walkLevel }
    const held = this.opts!.calm?.held ? roomById(this.p!, this.opts!.calm.room) : undefined
    const { barriers } = this.scenery
    for (let i = 0; i < n; i++) {
      let next = stepTo(this.p!, at, at.x + dx, at.z + dz, barriers, this.opts!.ghost && !held)
      if (next && held) {
        // not out of the room: along the side of it, where that would be through an open door or off the end of what has no wall
        const { b, l, r } = held
        const [from, to] = [fromSite(b, v(at.x, at.z)), fromSite(b, v(next.x, next.z))]
        const kept = stayIn(r.poly, from, to)
        if (kept && kept !== to) {
          const q = toSite(b, kept)
          next = stepTo(this.p!, at, q.x, q.y, barriers)
          if (next && !pointInPoly(fromSite(b, v(next.x, next.z)), r.poly)) next = undefined
        } else if (!kept) next = undefined
        if (next && next.levelId !== l.id) next = undefined
      }
      if (!next) break
      at = next
    }
    this.pos.x = at.x
    this.pos.z = at.z
    this.floorY = at.y
    this.setWalkLevel(at.buildingId, at.levelId)
  }

  private setWalkLevel(buildingId: ID, levelId: ID) {
    if (levelId === this.walkLevel && buildingId === this.walkBuilding) return
    this.walkLevel = levelId
    this.walkBuilding = buildingId
    this.ev.onLevel(buildingId, levelId)
  }

  /** Whether a wall of the storey being walked round stands in front of a place. */
  private behind = (at: Vec3) => {
    const { x, z } = this.camera.position
    return !this.opts!.layers.xray && this.scenery.barriers.some((g) => g.levelId === this.walkLevel && g.y1 - g.y0 > 1.8 && crosses(x, z, at.x, at.z, g.a, g.b))
  }

  private standing(x: number, z: number): Standing[] {
    return standingAt(this.p!, x, z, this.walkBuilding)
  }

  private loop = () => {
    if (this.away) return
    this.raf = requestAnimationFrame(this.loop)
    const now = performance.now()
    const gap = now - this.last
    const dt = Math.min(0.05, gap / 1000)
    this.last = now
    const o = this.opts
    if (!o || !this.p) return
    this.leanOn(dt)
    if (o.mode === 'walk') this.walkOn(dt, o)
    else {
      this.swingOn(dt)
      this.hug()
      this.orbit.update()
    }
    if (this.beacon && now < this.throbTill + 100) {
      const halo = this.beacon.getObjectByName('halo')
      halo?.scale.setScalar(now < this.throbTill ? 1 + 0.25 * Math.sin(now / 260) : 1)
      this.dirty = true
    }
    if (this.found) {
      if (now > this.found.till) this.dropFound()
      else {
        this.found.mesh.scale.setScalar(1 + 0.25 * Math.sin(now / 200))
        this.dirty = true
      }
    }
    if (this.aim && now > this.aim.till) this.dropAim()
    if (this.held?.moved) {
      this.held.moved = false
      this.hands?.move(this.held.x, this.held.y)
    }
    if (this.over) {
      const { x, y } = this.over
      this.over = null
      this.hands?.hover(x, y)
    }
    if (this.scenery.turn(dt)) this.dirty = true
    // the patterns that there was no time for are laid one to a picture
    const laid = this.paint.more()
    if (laid) this.dirty = true
    if (this.scenery.names.due(now)) this.dirty = true
    // the other buildings of a site go up one to a frame, once there is a picture of the one that is looked at. That takes as long as it takes: it is no reason to draw any less sharply
    if (this.scenery.unfinished && this.drawnOnce) this.putUp()
    else if (!laid) this.keepUp(now, gap)
    if (this.dirty) this.draw(now, dt)
    if (now - this.lastPose > 120) {
      this.lastPose = now
      // only a walk has a place to tell of
      const pose: Pose | null = o.mode === 'walk' ? { x: this.pos.x, z: this.pos.z, y: this.pos.y, yaw: this.yaw, levelId: this.walkLevel, buildingId: this.walkBuilding } : null
      // standing still, there is nothing new to tell
      const key = pose ? `${pose.x.toFixed(3)}|${pose.z.toFixed(3)}|${pose.y.toFixed(3)}|${pose.yaw.toFixed(4)}|${pose.levelId}|${pose.buildingId}` : ''
      if (key !== this.poseSent) {
        this.poseSent = key
        this.ev.onPose(pose)
      }
    }
    if (now - this.lookAt > 200) {
      this.lookAt = now
      this.lookAhead()
    }
  }

  /** Everything that moves whoever is walking: on the way somewhere, by the keys or the stick, up and down with the steps. */
  private walkOn(dt: number, o: ViewOpts) {
    if (this.tween) {
      const tw = this.tween
      tw.t = Math.min(1, tw.t + dt / tw.dur)
      const e = tw.t < 0.5 ? 2 * tw.t * tw.t : 1 - Math.pow(-2 * tw.t + 2, 2) / 2
      this.pos.lerpVectors(tw.from, tw.to, e)
      if (tw.look) {
        this.yaw = tw.yaw0 + (tw.yaw1 - tw.yaw0) * e
        this.pitch = tw.pitch0 + (tw.pitch1 - tw.pitch0) * e
      }
      if (tw.t >= 1) this.tween = null
      this.dirty = true
    }
    const k = this.keys
    let mx = this.joy.x
    let my = this.joy.y
    if (k.has('w') || k.has('arrowup')) my += 1
    if (k.has('s') || k.has('arrowdown')) my -= 1
    if (k.has('d')) mx += 1
    if (k.has('a')) mx -= 1
    let turn = 0
    if (k.has('arrowleft') || k.has('q')) turn += 1
    if (k.has('arrowright') || k.has('e')) turn -= 1
    if (turn) {
      if (this.tween) this.tween.look = false
      this.yaw += turn * 1.9 * dt
      this.dirty = true
    }
    // off again before getting there: be quick about it, and walk on from there. Stopped half-way, there might be no floor to stand on.
    if ((mx || my) && this.tween) this.tween.dur = Math.min(this.tween.dur, 0.12 / Math.max(0.05, 1 - this.tween.t))
    else if (mx || my) {
      const sp = (k.has('shift') ? 4.6 : 2.3) * dt
      const l = Math.max(1, Math.hypot(mx, my))
      this.stepWalk(new THREE.Vector2((mx / l) * sp, (my / l) * sp))
      this.dirty = true
    }
    if (!this.tween) {
      // the eye rises and falls with the steps rather than jumping
      const t = o.target
      if (t && this.targetPos && this.isAt(t, this.targetPos)) this.arrive(t, this.targetPos)
      const dy = this.floorY + this.eyeAt(this.pos.x, this.pos.z, this.walkLevel, this.walkBuilding) - this.pos.y
      if (Math.abs(dy) > 0.001) {
        this.pos.y += Math.abs(dy) < 0.004 ? dy : dy * Math.min(1, dt * 12)
        this.dirty = true
      }
    }
    if (this.dirty) this.applyWalkCamera()
  }

  /**
   * Draw a little less sharply while the view is moving, where it would otherwise stutter, and as sharply as can be again
   * once it is still. `gap` is how long it has been since the last frame.
   */
  private keepUp(now: number, gap: number) {
    const w = this.pace
    if (!this.dirty) {
      if (w.run && now - w.still > 160) {
        w.run = 0
        if (w.step) this.resize()
      }
      return
    }
    w.still = now
    // one by itself says nothing: it is how they follow one another that tells
    if (++w.run < 3) return w.run === 2 && w.step ? this.resize() : undefined
    w.ms += (Math.min(gap, 120) - w.ms) * 0.12
    if (w.run % 15) return
    const step = w.ms > SLOW ? Math.min(SHARP.length - 1, w.step + 1) : w.ms < 17.5 && w.run > 240 ? Math.max(0, w.step - 1) : w.step
    if (step === w.step) return
    w.step = step
    w.run = 3
    w.ms = 20
    this.resize()
  }

  private draw(now: number, dt: number) {
    const walk = this.opts!.mode === 'walk'
    const cam = this.camera.position
    this.focusNear(walk ? 0.1 : Math.max(0.05, Math.min(2 * this.big, cam.distanceTo(this.orbit.target) * 0.01)))
    // what has only now come within sight is lit as the rest is
    if (this.scenery.nearBy(cam, walk ? { buildingId: this.walkBuilding, levelId: this.walkLevel } : undefined)) this.lamps?.dress()
    const more = this.scenery.names.see(this.camera, this.el.clientWidth || 1, this.el.clientHeight || 1, walk ? this.behind : undefined, now, dt)
    this.lamps?.nearest(walk ? cam : this.orbit.target)
    this.sky.position.set(cam.x, 0, cam.z)
    if (this.grass.userData.fixed) this.grass.position.set(0, -0.03, 0)
    else {
      const tile = TURF * this.big
      this.grass.position.set(Math.round(cam.x / tile) * tile, -0.03, Math.round(cam.z / tile) * tile)
    }
    this.renderer.render(this.scene, this.camera)
    this.dirty = more || this.scenery.waiting
    this.updateMarker()
    this.hands?.drawn()
  }

  /** Say what is under the cross in the middle of the view, if the view has moved since it was last looked at. */
  private lookAhead() {
    const o = this.opts!
    const c = this.camera
    const from = o.mode === 'walk' ? [...c.position.toArray(), this.yaw, this.pitch].map((n) => n.toFixed(3)).join('|') + `|${this.scenery.fitting}` : ''
    if (from === this.looked) return
    this.looked = from
    let sel: Selection = null
    if (from && !this.tween) {
      const { x, y } = this.lean.now
      const rc = this.pointing((-2 * x) / (this.el.clientWidth || 1), (2 * y) / (this.el.clientHeight || 1))
      rc.far = 9
      // the same thing that a tap on the cross would pick
      const over = o.layers.xray ? this.scenery.floors : [...this.scenery.solid, ...this.scenery.ceilings]
      const it = this.meant(rc, over, this.meet(rc, over))?.it
      if (it) sel = { t: it.t, id: it.id } as Selection
    } else if (this.tween) this.looked = ''
    const key = sel ? `${sel.t}:${(sel as { id: ID }).id}` : ''
    if (key === this.lookSent) return
    this.lookSent = key
    this.ev.onLook?.(sel)
  }

  /** How near things can come before they are cut off. The further back the view stands the further that can be, and the steadier what is far away is drawn. */
  private focusNear(near: number) {
    if (Math.abs(this.camera.near - near) < this.camera.near * 0.15) return
    this.camera.near = near
    this.camera.updateProjectionMatrix()
  }

  /** Position the DOM marker that points towards the current target. */
  private updateMarker() {
    const el = this.markerEl
    if (!el) return
    const t = this.targetPos
    if (!t || !this.opts?.target) {
      el.style.display = 'none'
      return
    }
    const w = this.el.clientWidth
    const h = this.el.clientHeight
    const cam = this.camera
    const v3 = t.clone().project(cam)
    const behind = t.clone().sub(cam.position).dot(cam.getWorldDirection(new THREE.Vector3())) < 0
    let x = (v3.x * 0.5 + 0.5) * w
    let y = (-v3.y * 0.5 + 0.5) * h
    if (behind) {
      x = w - x
      y = h - 40
    }
    const m = 46
    const off = behind || x < m || x > w - m || y < m + 50 || y > h - m
    x = Math.max(m, Math.min(w - m, x))
    y = Math.max(m + 50, Math.min(h - m, y))
    // it has a mark of its own where it is: which way it lies is only wanted while it is out of sight
    if (!off && this.opts.pins?.length) return void (el.style.display = 'none')
    const d = t.distanceTo(cam.position)
    el.style.display = 'flex'
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -110%)`
    el.dataset.off = off ? '1' : ''
    const span = el.querySelector('[data-dist]')
    if (span) span.textContent = `${d.toFixed(1)} m`
  }

  /** On its way to where it has been asked to be. */
  get going(): boolean {
    return !!this.swing || !!this.tween
  }

  /** Be where it is on its way to at once: what is wanted is a picture from there. */
  beThere() {
    this.land()
    const t = this.tween
    if (!t) return
    this.pos.copy(t.to)
    if (t.look) [this.yaw, this.pitch] = [t.yaw1, t.pitch1]
    this.tween = null
    this.dirty = true
  }

  /** The view as it stands, as a picture: as sharp as can be, with the names all in their places. */
  picture(): Promise<Blob | null> {
    this.pace.run = 0
    this.resize()
    if (this.scenery.unfinished) this.putUp(true)
    this.paint.finish()
    const walk = this.opts?.mode === 'walk'
    if (walk) this.applyWalkCamera()
    // no menu is in it, and what is looked at is in the middle
    this.setAside(this.camera, v(0, 0))
    do if (this.scenery.nearBy(this.camera.position, walk ? { buildingId: this.walkBuilding, levelId: this.walkLevel } : undefined)) this.lamps?.dress()
    while (this.scenery.waiting)
    this.scenery.names.see(this.camera, this.el.clientWidth || 1, this.el.clientHeight || 1, walk ? this.behind : undefined, performance.now(), 0, true)
    // copied off in the same breath as it is drawn: a moment later the browser is free to wipe it
    this.renderer.render(this.scene, this.camera)
    this.widen()
    this.dirty = true
    return new Promise((done) => this.renderer.domElement.toBlob(done, 'image/jpeg', 0.9))
  }
}

/** A flight of stairs that has been tapped. */
interface Flight {
  t: 'stair'
  id: ID
  buildingId: ID
}

/** The glow round something that is being looked for, or has just been found. */
function haloAt(at: THREE.Vector3): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffb224, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false }))
  m.position.copy(at)
  m.renderOrder = 13
  return m
}
