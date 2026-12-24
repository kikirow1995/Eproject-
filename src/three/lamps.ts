// The light of the lamps that are switched on. A light in three.js goes through
// walls, so each one is kept to its own room: the shader is told the outline of
// the room and how high it goes, and nothing outside of it is lit. Only so many
// can be drawn at once; when more are on, those nearest are the ones that show.

import * as THREE from 'three'
import type { ID, Vec2 } from '../model/types'

/** Lights drawn at once, and the sides of all their rooms together. */
const MOST = 10
const SIDES = 72

export interface LampSource {
  at: THREE.Vector3
  /** Gives more light than most: a batten, a floodlight, a lamp on a column. */
  big?: boolean
  room?: { id: ID; poly: Vec2[]; y0: number; y1: number }
  /** Fixed to the outside of a wall: which way it looks. */
  faces?: THREE.Vector3
}
interface Lamp extends LampSource {
  power: number
}

const HEAD = /* glsl */ `
#if NUM_POINT_LIGHTS > 0
uniform vec4 lampSide[ ${SIDES} ];
uniform vec4 lampRoom[ ${MOST} ];
uniform vec4 lampFace[ ${MOST} ];
float lampReaches( const in int n, const in vec3 w ) {
  vec4 r = lampRoom[ n ];
  if ( r.y <= r.x ) return step( lampFace[ n ].w, dot( lampFace[ n ].xyz, w ) );
  if ( w.y < r.z || w.y > r.w ) return 0.0;
  bool within = false;
  for ( int e = int( r.x ); e < int( r.y ); e ++ ) {
    vec4 s = lampSide[ e ];
    if ( ( s.y > w.z ) != ( s.w > w.z ) && w.x < ( s.z - s.x ) * ( w.z - s.y ) / ( s.w - s.y ) + s.x ) within = ! within;
  }
  return within ? 1.0 : 0.0;
}
#endif
`

const LOOP = 'getPointLightInfo( pointLight, geometryPosition, directLight );'
const HIT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'

/** Three's own lighting, with each lamp kept to its room and a little of its light thrown back off the walls. */
function lit(): string {
  const src = THREE.ShaderChunk.lights_fragment_begin
  const from = src.indexOf(LOOP)
  const hit = src.indexOf(HIT, from)
  if (from < 0 || hit < 0) return src
  return (
    src.slice(0, from) +
    `${LOOP}\n directLight.color *= lampReaches( UNROLLED_LOOP_INDEX, lampPos );\n` +
    src.slice(from + LOOP.length, hit) +
    `${HIT}\n reflectedLight.indirectDiffuse += directLight.color * 0.3 * BRDF_Lambert( material.diffuseColor );\n` +
    src.slice(hit + HIT.length)
  ).replace('PointLight pointLight;', 'PointLight pointLight;\n vec3 lampPos = ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz + cameraPosition;')
}

const plain = THREE.Material.prototype.onBeforeCompile

export class LampLight {
  private lights: THREE.PointLight[] = []
  private lamps: Lamp[] = []
  /** Which of the lamps are being shown. Something that no list of them comes to, for as long as that is still to be seen to. */
  private shown = '?'
  private on = false
  private side = { value: Array.from({ length: SIDES }, () => new THREE.Vector4()) }
  private room = { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }
  private face = { value: Array.from({ length: MOST }, () => new THREE.Vector4(0, 0, 0, -1)) }
  private chunk = lit()
  private dressed = new WeakSet<THREE.Material>()

  /**
   * One of these for as long as the scene is there: a material keeps the outlines it was first made with, so with a
   * second one it would go on lighting the rooms of the first.
   */
  constructor(private scene: THREE.Scene) {
    for (let i = 0; i < MOST; i++) this.lights.push(new THREE.PointLight(0xffd9a0, 0, 16, 1.15))
  }

  /** The switches are no longer being worked: no lamps, and nothing spent on drawing them. */
  off() {
    if (!this.on) return
    this.on = false
    this.lamps = []
    this.shown = '?'
    for (const l of this.lights) this.scene.remove(l)
  }

  /** The lamps that are on. A room with several has them drawn as fewer, brighter ones where there would be too many. */
  set(from: LampSource[]) {
    // all of the lights go in together, dark: a change in how many there are would have every shader made again
    if (!this.on) for (const l of this.lights) this.scene.add(l)
    this.on = true
    const rooms = new Map<string, LampSource[]>()
    from.forEach((s, i) => {
      const key = s.room?.id ?? `out${i}`
      const had = rooms.get(key)
      if (had) had.push(s)
      else rooms.set(key, [s])
    })
    const each = from.length <= MOST
    this.lamps = []
    for (const mine of rooms.values()) {
      const whole = (mine.some((s) => s.big) ? 7 : 4.6) * Math.min(1.7, Math.sqrt(mine.length))
      if (each || mine.length === 1) for (const s of mine) this.lamps.push({ ...s, power: whole / mine.length })
      else {
        const mid = mine.reduce((m, s) => m.add(s.at), new THREE.Vector3()).divideScalar(mine.length)
        // in a room that bends, the middle of its lamps may be outside of it: the lamp nearest to that will do
        const near = mine.reduce((a, b) => (b.at.distanceToSquared(mid) < a.at.distanceToSquared(mid) ? b : a))
        this.lamps.push({ ...near, at: near.at.distanceTo(mid) < 1.2 ? mid : near.at, power: whole })
      }
    }
    this.shown = '?'
  }

  /** Light the ones nearest to where is being looked at. */
  nearest(eye: THREE.Vector3) {
    if (!this.on) return
    const order = this.lamps.map((_, i) => i)
    if (this.lamps.length > MOST) order.sort((a, b) => this.lamps[a].at.distanceToSquared(eye) - this.lamps[b].at.distanceToSquared(eye))
    const now = order.slice(0, MOST).sort((a, b) => a - b)
    const key = `${now.join(',')}`
    if (key === this.shown) return
    this.shown = key
    let n = 0
    const at = new Map<string, [number, number]>()
    this.lights.forEach((l, i) => {
      const s = this.lamps[now[i]]
      l.intensity = s?.power ?? 0
      if (!s) return
      l.position.copy(s.at)
      const { room } = s
      if (!room) {
        this.room.value[i].set(0, 0, 0, 0)
        if (s.faces) this.face.value[i].set(s.faces.x, s.faces.y, s.faces.z, s.faces.dot(s.at) - 0.3)
        else this.face.value[i].set(0, 0, 0, -1)
        return
      }
      let span = at.get(room.id)
      if (!span) {
        let poly = room.poly
        if (n + poly.length > SIDES || poly.length > 24) {
          const xs = poly.map((q) => q.x)
          const ys = poly.map((q) => q.y)
          const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
          poly = [
            { x: x0, y: y0 },
            { x: x1, y: y0 },
            { x: x1, y: y1 },
            { x: x0, y: y1 },
          ]
        }
        if (n + poly.length > SIDES) {
          l.intensity = 0
          return
        }
        span = [n, n + poly.length]
        poly.forEach((a, j) => {
          const b = poly[(j + 1) % poly.length]
          this.side.value[n + j].set(a.x, a.y, b.x, b.y)
        })
        n += poly.length
        at.set(room.id, span)
      }
      this.room.value[i].set(span[0], span[1], room.y0, room.y1)
    })
  }

  /** Have everything in the scene that takes light take it this way. */
  dress() {
    this.each((m) => {
      if (this.dressed.has(m)) return
      this.dressed.add(m)
      m.onBeforeCompile = this.compile
      m.needsUpdate = true
    })
  }

  private compile = (shader: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }) => {
    shader.uniforms.lampSide = this.side
    shader.uniforms.lampRoom = this.room
    shader.uniforms.lampFace = this.face
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${HEAD}`).replace('#include <lights_fragment_begin>', this.chunk)
  }

  private each(fn: (m: THREE.Material) => void) {
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material
      for (const x of Array.isArray(m) ? m : m ? [m] : []) if ((x as THREE.MeshLambertMaterial).isMeshLambertMaterial) fn(x)
    })
  }

  dispose() {
    for (const l of this.lights) {
      this.scene.remove(l)
      l.dispose()
    }
    this.each((m) => {
      if (!this.dressed.has(m)) return
      m.onBeforeCompile = plain
      m.needsUpdate = true
    })
  }
}
