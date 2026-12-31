// What everything in the view is drawn in. It is all made once and shared, so that a building put up again, or an item
// moved, has nothing to be made afresh but its shape.

import * as THREE from 'three'
import { WALL_FINISHES } from '../model/catalog'
import type { WallFinish } from '../model/types'
import { pattern, type FloorFinish, type Pattern } from './finishes'
import { texture } from './garden'

type Mat = THREE.MeshLambertMaterial
type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }

/** How bright the walls of a room are of themselves, by day: the light that is thrown about a room, which no lamp or window in the view gives. */
const DAY = 0.34
const NIGHT = 0.03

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
  /** Cables seen through whatever is in front of them, each as faintly as it was told to be. */
  ghost = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false })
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

  /** What is seen through with the x-ray on. */
  private solids: Mat[] = [this.wall, this.top, this.tiles, this.sheets, this.flat, this.felt, this.dormer, this.joinery, ...Object.values(this.facings)]
  xray(on: boolean) {
    for (const m of this.solids) {
      if (m.transparent === on) continue
      m.transparent = on
      m.opacity = on ? 0.16 : 1
      m.depthWrite = !on
      m.needsUpdate = true
    }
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
    seenFrom(this.ceiling, on ? THREE.BackSide : THREE.DoubleSide)
    for (const m of [this.planks.x, this.planks.y]) seenFrom(m, on ? THREE.FrontSide : THREE.DoubleSide)
  }

  /** By day the inside of a building has light of its own; after dark only what the lamps give it. */
  night(on: boolean) {
    this.own.value = on ? NIGHT : DAY
    for (const m of [this.ceiling, this.felt]) m.emissiveIntensity = on ? 0.06 : 1
  }

  dispose() {
    // the patterns are kept: they are as good on the next view as on this one
    for (const x of Object.values(this)) for (const m of x instanceof Map ? x.values() : Array.isArray(x) ? x : [x, ...Object.values(x as object)]) if (m instanceof THREE.Material) m.dispose()
  }
}
