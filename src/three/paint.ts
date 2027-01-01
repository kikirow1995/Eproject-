// What everything in the view is drawn in. It is all made once and shared, so that a building put up again, or an item
// moved, has nothing to be made afresh but its shape.

import * as THREE from 'three'
import { WALL_FINISHES } from '../model/catalog'
import type { Surface, SurfaceUse } from '../model/surfaces'
import type { ID, WallFinish } from '../model/types'
import { forget, made, madeNow, pattern, type FloorFinish, type Pattern } from './finishes'
import { texture } from './garden'

type Mat = THREE.MeshLambertMaterial
type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }

/** How bright the walls of a room are of themselves, by day: the light that is thrown about a room, which no lamp or window in the view gives. */
const DAY = 0.34
const NIGHT = 0.03
/** For how long finishes are drawn while the picture is waited for, in milliseconds. The rest are laid one to a picture after that. */
const BRIEF = 30
/** How many finishes are kept ready: more than most builds have on them, so that what was tried on just now can be gone back to at once. */
const READY = 24

function seeThrough(m: Mat, on: boolean) {
  if (m.transparent === on) return
  m.transparent = on
  m.opacity = on ? 0.16 : 1
  m.depthWrite = !on
  m.needsUpdate = true
}

export class Paint {
  private own = { value: DAY }

  /**
   * Something seen indoors: it has a little light of its own by day. `shines` is for shapes from a heap, each of
   * which has its own colour and may glow.
   */
  private indoor(m: Mat, shines = false): Mat {
    m.defines = { INDOOR: '', ...(shines ? { SHINES: '' } : {}) }
    m.onBeforeCompile = (s: Shader) => {
      s.uniforms.ownLight = this.own
      if (shines) {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 glow;\nvarying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow.rgb * 2.0;')
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
      }
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float ownLight;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ownLight${shines ? ' + vGlow' : ''};`)
    }
    return m
  }

  // set back a hair, and more so where it is seen edge-on: the ends of the walls just behind the brickwork would otherwise show through it as broken lines
  wall = this.indoor(new THREE.MeshLambertMaterial({ color: 0xf3f0ea, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }))
  /** The tops of the walls, where they are cut through to look into a storey. */
  top = new THREE.MeshLambertMaterial({ color: 0x3a4658, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
  glass = new THREE.MeshLambertMaterial({ color: 0xa8d3ee, transparent: true, opacity: 0.2, depthWrite: false })
  /** Glass that lets the light through and nothing else: that much of it by day that it is never as dark as a wall. */
  frosted = new THREE.MeshLambertMaterial({ color: 0xe6eef0, emissive: 0x4a5558, transparent: true, opacity: 0.93, depthWrite: false })
  // lit from above, the underside of a ceiling would be in shadow: it carries some light of its own so that it reads as white
  ceiling = new THREE.MeshLambertMaterial({ color: 0xf6f5f1, emissive: 0xb9b8b4, side: THREE.DoubleSide })
  felt = new THREE.MeshLambertMaterial({ color: 0xc9bda6, emissive: 0x4d483f, side: THREE.DoubleSide })
  /** Floorboards with the floor covering off. They run across the joists: one for each way. */
  planks = { x: new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), y: new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }) }
  joist = new THREE.MeshLambertMaterial({ color: 0xb08a55 })
  /** The line round an area that has no walls. */
  tape = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
  slab = this.indoor(new THREE.MeshLambertMaterial({ color: 0xcfd5dc, side: THREE.DoubleSide }))
  stair = this.indoor(new THREE.MeshLambertMaterial({ vertexColors: true }))
  private tiles = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  private sheets = new THREE.MeshLambertMaterial({ color: 0xb4bac2, side: THREE.DoubleSide })
  flat = new THREE.MeshLambertMaterial({ color: 0x6b727c, side: THREE.DoubleSide })
  dormer = new THREE.MeshLambertMaterial({ color: 0xf1efe9, side: THREE.DoubleSide })
  /** Doors, frames, skirting and everything else made of many small pieces, each in its own colour. */
  joinery = this.indoor(new THREE.MeshLambertMaterial({ vertexColors: true }), true)
  /** What is wired: accessories, lamps, boards and equipment. */
  things = this.indoor(new THREE.MeshLambertMaterial({ vertexColors: true }), true)
  /** The glass of what stands about: a shower screen, the top of a table, a fish bowl. */
  glassware = this.indoor(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.36, depthWrite: false }), true)
  /** Cables seen through whatever is in front of them, each as faintly as it was told to be. */
  ghost = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false })
  /** The wash over a room or a wall that is pointed out in the scene of a job. */
  lit = new THREE.MeshBasicMaterial({ color: 0xff2d2d, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide })
  /** The soft shadow where one surface meets another. */
  shade = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
  private facings = Object.fromEntries(WALL_FINISHES.map((f) => [f.id, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })])) as Record<WallFinish, Mat>
  private floors = new Map<FloorFinish['pattern'], Mat>()

  /** A pattern takes a while to draw, and a build has a few of them out of a long list: each is drawn when something is first covered with it. */
  private covered(m: Mat, kind: Pattern): Mat {
    if (!m.map) {
      m.map = pattern(kind)
      m.needsUpdate = true
    }
    return m
  }
  /** What the walls of a building are faced with. One that only a newer copy of the app knows is shown as brick. */
  clad(kind: WallFinish): Mat {
    const known = this.facings[kind] ? kind : 'brick'
    return this.covered(this.facings[known], `wall-${known}`)
  }
  get roof(): Mat {
    return this.covered(this.tiles, 'roof')
  }
  /** The roof of a building clad in metal: the same sheeting, a shade darker. */
  get sheeting(): Mat {
    return this.covered(this.sheets, 'wall-metal')
  }
  /** The floor covering is off somewhere, and the boards are there to be seen. */
  boards() {
    this.covered(this.planks.x, 'planks')
    this.covered(this.planks.y, 'planks-turned')
  }

  floor(kind: FloorFinish['pattern']): Mat {
    let m = this.floors.get(kind)
    if (!m) {
      const own = kind === 'boards' || kind === 'tiles' || kind === 'carpet' || kind === 'concrete'
      m = new THREE.MeshLambertMaterial({ map: own ? pattern(kind) : texture(kind), vertexColors: true, side: THREE.DoubleSide })
      this.floors.set(kind, m)
    }
    return m
  }

  /** What is covered with a finish out of the library, for each use of it. */
  private covers = new Map<`${SurfaceUse}|${ID}`, Mat>()
  /** Those whose pattern is still to be drawn, which are the plain colour of it until then. */
  private later: { m: Mat; s: Surface }[] = []
  private spent = 0
  private blank = Object.assign(new THREE.DataTexture(Uint8Array.of(255, 255, 255, 255), 1, 1), { needsUpdate: true })
  /** Told when a picture that a finish is made of has come. */
  changed = () => {}

  /**
   * What a wall, a floor, a ceiling, a roof or the ground is covered with where somebody has chosen that, as it is on such a thing: the
   * walls of a room have light of their own by day, and so has a ceiling. The shapes that it goes on have their patterns measured in metres.
   * `over`: on an inside wall that is as it is out of doors, over the bricks of the house.
   */
  cover(s: Surface, use: SurfaceUse, over = false): Mat {
    const key = `${use}|${s.id}${over ? '|over' : ''}` as const
    let m = this.covers.get(key)
    if (!m) {
      m = this.uncovered(s, use, over)
      this.covers.set(key, m)
    }
    if (m.userData.of !== s) {
      m.userData.of = s
      const had = madeNow(s)
      if (had || this.spent < BRIEF) {
        const t0 = performance.now()
        this.lay(m, had ?? made(s, () => this.changed()))
        this.spent += performance.now() - t0
      } else {
        // a build may have twenty of them, and no one is kept looking at nothing while they are drawn
        this.lay(m, this.blank, s.base)
        this.later.push({ m, s })
      }
    }
    return m
  }
  private uncovered(s: Surface, use: SurfaceUse, over: boolean): Mat {
    // The soft shadows indoors are brought forward by as much as they slope away from whoever is looking, which from outside is right through the
    // wall. On brick that is not noticed, and it is left as it always was; on white render it is a row of dots along the top of every room
    this.shade.polygonOffsetFactor = -0.1
    if (use === 'ceiling') return new THREE.MeshLambertMaterial({ emissive: this.ceiling.emissive, emissiveIntensity: this.ceiling.emissiveIntensity, side: this.ceiling.side })
    if (use === 'floor') return new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
    if (use === 'ground') return new THREE.MeshLambertMaterial()
    // only a roof is seen through: behind glass on a wall there is the wall
    if (use === 'roof' && s.clear) return new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, transparent: true, opacity: s.clear, depthWrite: false })
    // over the plaster, which is set back further, and under the soft shadows. The outside of a house has some light of its own as well: what the
    // sky gives an upright wall is so little that a white one would be grey, and nothing like the picture that it was chosen by. The bricks are not set
    // back, and what goes over them is not either: they would come through it wherever it is looked along
    const back = over ? {} : { polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 1 }
    const m = this.indoor(new THREE.MeshLambertMaterial(use === 'inside' ? back : { side: THREE.DoubleSide }))
    this.solids.push(m)
    seeThrough(m, this.wall.transparent)
    return m
  }
  private lay(m: Mat, map: THREE.Texture, colour = '#ffffff') {
    m.map = map
    if (m.emissive.getHex()) m.emissiveMap = map
    m.color.set(colour)
  }
  /** Draw the next pattern that something is waiting for. Says whether there was one. */
  more(): boolean {
    this.spent = 0
    const next = this.later.shift()
    // it may have been given another since
    if (next && next.m.userData.of === next.s) this.lay(next.m, made(next.s, () => this.changed()))
    return !!next
  }
  /** All of them: for a picture, which has everything in it. */
  finish() {
    while (this.later.length) this.more()
  }

  /**
   * Let go of what nothing in the view is covered with any more, the longest there first. Whoever is choosing a wallpaper tries on one after
   * another, and each of them takes up room on the graphics card.
   */
  tidy(view: THREE.Object3D) {
    if (this.covers.size <= Math.max(READY, this.needed)) return
    const on = new Set<unknown>()
    view.traverse((x) => void on.add((x as THREE.Mesh).material))
    for (const [key, m] of this.covers) {
      if (this.covers.size <= READY) break
      if (on.has(m)) continue
      this.covers.delete(key)
      this.solids = this.solids.filter((x) => x !== m)
      this.later = this.later.filter((x) => x.m !== m)
      m.dispose()
      const { id } = m.userData.of as Surface
      if (![...this.covers.values()].some((x) => (x.userData.of as Surface).id === id)) forget(id)
    }
    this.needed = this.covers.size
  }
  /** How many there were left the last time: they are all in use. */
  private needed = 0

  /** What is seen through with the x-ray on. */
  private solids: Mat[] = [this.wall, this.top, this.tiles, this.sheets, this.flat, this.felt, this.dormer, this.joinery, ...Object.values(this.facings)]
  xray(on: boolean) {
    for (const m of this.solids) seeThrough(m, on)
  }

  /**
   * With the structure on show a ceiling is looked down on from the floor above and seen
   * through from the room below, and the boards the other way about.
   */
  structure(on: boolean) {
    const seenFrom = (m: THREE.Material, side: THREE.Side) => {
      if (m.side === side) return
      m.side = side
      m.needsUpdate = true
    }
    for (const m of this.ceilings()) seenFrom(m, on ? THREE.BackSide : THREE.DoubleSide)
    for (const m of [this.planks.x, this.planks.y]) seenFrom(m, on ? THREE.FrontSide : THREE.DoubleSide)
  }

  private ceilings(): Mat[] {
    return [this.ceiling, ...[...this.covers].flatMap(([key, m]) => (key.startsWith('ceiling|') ? [m] : []))]
  }

  /** By day the inside of a building has light of its own; after dark only what the lamps give it. */
  night(on: boolean) {
    this.own.value = on ? NIGHT : DAY
    for (const m of [...this.ceilings(), this.felt, this.frosted]) m.emissiveIntensity = on ? 0.06 : 1
  }

  dispose() {
    this.blank.dispose()
    // the patterns are kept: they are as good on the next view as on this one
    for (const x of Object.values(this)) for (const m of x instanceof Map ? x.values() : Array.isArray(x) ? x : [x, ...Object.values(x as object)]) if (m instanceof THREE.Material) m.dispose()
  }
}
