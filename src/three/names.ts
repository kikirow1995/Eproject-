// The names and markers that stand in the view. They are drawn no smaller than can be read, however far off they are,
// so where there are many of them only some can be shown: the nearer, without piling up on one another.

import * as THREE from 'three'
import type { ID, Vec3 } from '../model/types'
import { OBS_COLOR } from '../plan/symbols'

/** What a name is of, which says how much it matters: the least number has the best of it. */
export const RANK = { tape: 0, building: 0.4, mark: 0.55, board: 0.8, room: 1, asset: 1.35, post: 1.5 } as const

export interface Name {
  /** What it is on. */
  key: string
  text: string
  at: Vec3
  rank: number
  /** How tall it is, metres. */
  size: number
  /**
   * A tag with a dark ground, the name of a room written straight over it, the tape, or a marker for something noted there. And for
   * what is pointed out in the scene of a job: a ring round it, a dot at it, a letter at a place, and what is said of it, a line for each.
   */
  look: 'tag' | 'room' | 'tape' | 'obs' | 'note' | 'wish' | 'ring' | 'dot' | 'letter' | 'said'
  /** What is said of something stands clear of it: how far it reaches from there, metres. */
  clear?: number
  /** The colour of a marker, or of the ground of a tag where that is not dark. */
  colour?: string
  /** The building it is in. */
  of?: ID
  /** It is the name of a whole building, which is only wanted from a long way off. */
  whole?: boolean
}

/** The least height a name is drawn at, on the screen. The words are about two thirds of it. */
const LEAST = 19
/** And the most, however close by. */
const MOST = 34
/** What is pointed out is there to be seen from anywhere, however small it has come to be: the least and the most that it is drawn at. */
const POINTED: Partial<Record<Name['look'], readonly [number, number]>> = { ring: [46, Infinity], dot: [13, 13], letter: [26, 44], said: [19, 30] }
const rows = (n: Name) => (n.look === 'said' ? n.text.split('\n').length : 1)
const heights = (n: Name): [number, number] => {
  const [lo, hi] = POINTED[n.look] ?? [LEAST, MOST]
  return [lo * rows(n), hi * rows(n)]
}
/** How far off something behind a wall can be and still be told of, to somebody walking round: metres. */
const NEXT_DOOR = 5
/** Once a name is written this tall over the site, metres, it is as big as the building it is in. */
const STOREY = 2.2

/**
 * The names there are to choose from, looking from a place: close to, of what is in a building, and from so far off that
 * they would hide it, of the building itself. `dots` is how many of them there are to a metre on the screen, a metre off.
 */
export function namedFrom(list: Name[], eye: Vec3, dots: number): Name[] {
  const tall = (n: Name) => (LEAST * Math.hypot(n.at.x - eye.x, n.at.y - eye.y, n.at.z - eye.z)) / dots
  const whole = new Set(list.filter((n) => n.whole && tall(n) > STOREY).map((n) => n.key))
  return list.filter((n) => (n.whole ? whole.has(n.key) : !n.of || !whole.has(n.of)))
}

/** A name where it would be on the screen, in pixels, from the middle of it. */
export interface Placed {
  x: number
  y: number
  w: number
  h: number
  /** How far off it is, metres. */
  far: number
  rank: number
  /** It is being shown already. */
  on?: boolean
  /** A marker, which is small and matters more than any name: only another marker right on top of it hides it. */
  mark?: boolean
}

/** How many names there is the room for on a screen of this size, without them being all that is seen. */
export const namesFor = (w: number, h: number) => Math.max(5, Math.min(22, Math.round((w * h) / 52000)))

/**
 * Which of them to show: the nearest first, with the ones that matter more allowed to be further off, and none that would
 * lie over one that is shown already or crowd up against it. One that is on show keeps its place unless another is
 * clearly the better, so that they do not come and go as the view moves.
 */
export function chosen(list: Placed[], most: number): boolean[] {
  const out = list.map(() => false)
  const worth = (a: Placed) => a.far * a.rank * (a.on ? 0.85 : 1)
  const order = list.map((_, i) => i).sort((i, j) => Number(!!list[j].mark) - Number(!!list[i].mark) || worth(list[i]) - worth(list[j]))
  const shown: Placed[] = []
  let left = most
  for (const i of order) {
    const a = list[i]
    if (!a.mark && left <= 0) break
    const clash = shown.some((b) => {
      const both = a.mark && b.mark
      const gap = both ? -Math.min(a.w, b.w) * 0.55 : a.on && b.on ? 1 : 5
      return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap * 0.6
    })
    if (clash) continue
    out[i] = true
    shown.push(a)
    if (!a.mark) left--
  }
  return out
}

/** A name no longer than can be taken in at a glance, cut off at a word. A long one lies over most of what it is about on a phone. */
export function brief(text: string, most = 28): string {
  if (text.length <= most) return text
  const cut = text.slice(0, most)
  const end = cut.lastIndexOf(' ')
  return `${(end > most / 2 ? cut.slice(0, end) : cut).replace(/[\s,.;:(&–—-]+$/, '')}…`
}

const FONT = '-apple-system, "Segoe UI", Roboto, Arial, sans-serif'

/** Something to draw on, so many units across. It is made hardly bigger than it will be seen, on a screen of this sharpness: shrunk by much more than that, small letters turn to a blur. */
function paper(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const k = Math.min(2, Math.max(1, window.devicePixelRatio || 1)) * 0.54
  const c = document.createElement('canvas')
  c.width = Math.ceil(w * k)
  c.height = Math.ceil(h * k)
  const g = c.getContext('2d')!
  g.scale(c.width / w, c.height / h)
  return [c, g]
}

/** What is read at a place, a line for each, with the red of what is pointed out down the side of it. */
function readOut(n: Name): HTMLCanvasElement {
  const lines = n.text.split('\n')
  const font = `700 42px ${FONT}`
  const [, ruler] = paper(1, 1)
  ruler.font = font
  const [w, h] = [Math.ceil(Math.max(...lines.map((x) => ruler.measureText(x).width))) + 46, lines.length * 54 + 12]
  const [c, g] = paper(w, h)
  g.fillStyle = 'rgba(15,20,28,.94)'
  g.beginPath()
  g.roundRect(0, 0, w, h, 14)
  g.fill()
  g.save()
  g.clip()
  g.fillStyle = POINT
  g.fillRect(0, 0, 12, h)
  g.restore()
  g.font = font
  g.textBaseline = 'middle'
  g.fillStyle = '#fff'
  lines.forEach((x, i) => g.fillText(x, 28, 6 + 54 * i + 29))
  return c
}

/** The words on their ground, or with a line round each letter where they have none. */
function written(n: Name, light: boolean): HTMLCanvasElement {
  if (n.look === 'said') return readOut(n)
  const pad = 14
  const font = `${n.look === 'room' ? 650 : 700} 44px ${FONT}`
  const [, ruler] = paper(1, 1)
  ruler.font = font
  const [w, h] = [Math.ceil(ruler.measureText(n.text).width) + pad * 2, 64]
  const [c, g] = paper(w, h)
  g.font = font
  g.textBaseline = 'middle'
  if (n.look === 'room') {
    g.strokeStyle = light ? 'rgba(255,255,255,.9)' : 'rgba(12,17,24,.78)'
    g.lineWidth = 10
    g.lineJoin = 'round'
    g.strokeText(n.text, pad, h / 2 + 2)
  } else {
    g.fillStyle = n.colour ?? 'rgba(15,20,28,.86)'
    g.beginPath()
    g.roundRect(0, 0, w, h, 16)
    g.fill()
  }
  g.fillStyle = n.look === 'tape' ? '#ffd400' : n.look === 'room' && light ? '#17202c' : '#fff'
  g.fillText(n.text, pad, h / 2 + 2)
  return c
}

/** Something marked at a place, whatever is in front of it. */
const MARKS = new Set<Name['look']>(['obs', 'note', 'wish', 'ring', 'dot', 'letter'])
/** The colour of what is pointed out, on a white edge: it is seen on anything. The same as on the plan and on a photo. */
const POINT = '#ff2d2d'
/** The name of something that is pointed out is written on a red a little deeper than that, for white letters to be read on. */
export const POINTED_AT = 'rgba(208,20,34,.95)'

/** The line of a ring, white and then red, in parts of 128 of it: as thick to look at however big the ring has come to be. */
const LINES = [[17, 10], [10.5, 6], [5.5, 3]] as const
const lineAt = (high: number): number => (high < 80 ? 0 : high < 200 ? 1 : 2)

/** What is pointed out: a ring that it is seen through, or a letter or a dot on a disc. */
function pointed(n: Name, line = 1): HTMLCanvasElement {
  // a ring may have half the screen in it, close to
  const k = n.look === 'ring' ? 4 : 1
  const [c, g] = paper(128 * k, 128 * k)
  g.scale(k, k)
  g.beginPath()
  g.arc(64, 64, n.look === 'ring' ? 55 : 52, 0, Math.PI * 2)
  if (n.look === 'ring') {
    for (const [colour, wide] of [['#fff', LINES[line][0]], [POINT, LINES[line][1]]] as const) {
      g.strokeStyle = colour
      g.lineWidth = wide
      g.stroke()
    }
    return c
  }
  g.fillStyle = POINT
  g.fill()
  g.strokeStyle = '#fff'
  g.lineWidth = n.look === 'dot' ? 20 : 9
  g.stroke()
  g.fillStyle = '#fff'
  g.font = `800 ${n.text.length > 1 ? 52 : 68}px ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(n.text, 64, 69)
  return c
}

/** Something noted at a place: a triangle with its code for an observation, a slip of paper for a note, a plus in a ring for something a customer would like. */
function marker(n: Name): HTMLCanvasElement {
  if (POINTED[n.look]) return pointed(n)
  const [c, g] = paper(128, 128)
  g.strokeStyle = 'rgba(0,0,0,.6)'
  g.lineWidth = 6
  g.lineJoin = 'round'
  g.lineCap = 'round'
  if (n.look === 'wish') {
    g.fillStyle = n.colour ?? '#fff'
    g.beginPath()
    g.arc(64, 64, 50, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    g.strokeStyle = '#0b1a14'
    g.lineWidth = 13
    g.beginPath()
    g.moveTo(64, 40)
    g.lineTo(64, 88)
    g.moveTo(40, 64)
    g.lineTo(88, 64)
    g.stroke()
    return c
  }
  if (n.look === 'note') {
    g.fillStyle = n.colour ?? '#38bdf8'
    g.beginPath()
    g.moveTo(16, 16)
    g.lineTo(112, 16)
    g.lineTo(112, 74)
    g.lineTo(74, 112)
    g.lineTo(16, 112)
    g.closePath()
    g.fill()
    g.stroke()
    g.fillStyle = 'rgba(0,0,0,.35)'
    g.beginPath()
    g.moveTo(112, 74)
    g.lineTo(74, 74)
    g.lineTo(74, 112)
    g.fill()
    g.strokeStyle = '#111'
    g.beginPath()
    for (const [y, x] of [[40, 92], [60, 92], [80, 58]]) {
      g.moveTo(34, y)
      g.lineTo(x, y)
    }
    g.stroke()
    return c
  }
  g.fillStyle = OBS_COLOR[n.text] ?? '#4cc2ff'
  g.beginPath()
  g.moveTo(64, 10)
  g.lineTo(120, 112)
  g.lineTo(8, 112)
  g.closePath()
  g.fill()
  g.stroke()
  g.fillStyle = '#111'
  g.font = '900 40px Arial'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(n.text === 'NOTE' ? 'i' : n.text || '?', 64, 80)
  return c
}

/** What is drawn over what: a ring under every name, and what is read there over them all. */
const over = (n: Name) => (n.look === 'ring' ? 18 : n.look === 'said' ? 24 : MARKS.has(n.look) ? 22 : 20)
/** How far over the place that it is about the middle of what is said of it goes, in dots: clear of it, and under it where there is not the room over it. */
const lifted = (n: Name, k: number, far: number, high: number, y: number, half: number) => {
  const up = Math.max(n.clear ? 20 : 9, ((n.clear ?? 0) * k) / far) + 5 + high / 2
  return y + up + high / 2 > half && y - up - high / 2 > -half ? -up : up
}

function printed(c: HTMLCanvasElement): THREE.CanvasTexture {
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

interface Label {
  n: Name
  /** Drawn the first time that it is to be shown. */
  s?: THREE.Sprite
  /** Its size in metres, once it has been drawn. */
  w: number
  /** How thick the line of a ring has been drawn. */
  line?: number
  /** How much of it shows, and how much of it is to. */
  a: number
  to: number
}

/** How far from the edge of the view the name of what is picked keeps. */
const EDGE = 6
/** The one thing that is picked, which is asked about: the tape comes before all others as well, but has its place on the line that was measured. */
const picked = (n: Name) => n.rank === RANK.tape && n.look === 'tag'
/**
 * Whether somebody on foot stands right beside what is picked. Its name is to tell it from the others across a room: this close there is a ring round
 * it, and what is picked is written under the view. A step back and forth over the line does not have it come and go.
 */
export const beside = (far: number, on?: boolean) => far < (on ? 2.3 : 2.7)

export class Names {
  group = new THREE.Group()
  private all = new Map<string, Label>()
  private light = false
  /** When it was last worked out which are to be shown, and whether the view has moved since. */
  private last = 0
  private owed = false

  /** Whether it is time to look at them again, though nothing else has moved. */
  due = (now: number) => this.owed && now - this.last > 110

  /** These are the names there are. One that is as it was is left alone. */
  set(list: Name[], light: boolean) {
    const had = this.all
    if (light !== this.light) for (const l of had.values()) if (l.n.look === 'room') this.drop(l)
    this.light = light
    this.all = new Map()
    for (const said of list) {
      const n = { ...said, text: said.look === 'said' ? said.text : brief(said.text) }
      const key = `${n.look}|${n.key}|${n.text}|${n.size}|${n.colour ?? ''}`
      const l = had.get(key)
      had.delete(key)
      if (l) l.s?.position.set(n.at.x, n.at.y, n.at.z)
      this.all.set(key, l ? Object.assign(l, { n }) : { n, w: 0, a: 0, to: 0 })
    }
    for (const l of had.values()) this.drop(l)
    this.last = 0
  }

  private drop(l: Label) {
    if (!l.s) return
    this.group.remove(l.s)
    l.s.material.map?.dispose()
    l.s.material.dispose()
    l.s = undefined
    l.a = 0
  }

  private drawn(l: Label): THREE.Sprite {
    const { n } = l
    const c = MARKS.has(n.look) ? marker(n) : written(n, this.light)
    l.line = undefined
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: printed(c), depthTest: false, transparent: true, opacity: 0 }))
    l.w = (c.width / c.height) * n.size
    s.position.set(n.at.x, n.at.y, n.at.z)
    s.renderOrder = over(n)
    this.group.add(s)
    l.s = s
    return s
  }

  /**
   * Bring them up to date with the camera. `w` and `h` are the size of the view in pixels. While walking, `behind` says
   * whether there is a wall in front of a place, and what is a way off or behind one is left out. With `still`, they are
   * as they will be, with none on its way in or out. Says whether any are.
   */
  see(cam: THREE.PerspectiveCamera, w: number, h: number, behind: ((at: Vec3) => boolean) | undefined, now: number, dt: number, still = false): boolean {
    if (!this.all.size) return false
    // which to show is worked out a few times a second: often enough, and it does not have them flicker as the view moves
    if (still || now - this.last > 110) {
      this.last = now
      this.owed = false
      this.choose(cam, w, h, behind)
    } else this.owed = true
    const k = h / (2 * Math.tan((cam.fov * Math.PI) / 360))
    const v3 = new THREE.Vector3()
    let going = false
    for (const l of this.all.values()) {
      if (!l.to && !l.a) continue
      const s = l.s ?? this.drawn(l)
      if (still) l.a = l.to
      else l.a += Math.sign(l.to - l.a) * Math.min(Math.abs(l.to - l.a), dt * 7)
      if (l.a !== l.to) going = true
      s.visible = l.a > 0.01
      s.material.opacity = l.a
      const far = Math.max(0.2, s.position.distanceTo(cam.position))
      const px = (l.n.size * k) / far
      const [lo, hi] = heights(l.n)
      const grow = px < lo ? lo / px : px > hi ? hi / px : 1
      // nearer ones over those further off
      s.renderOrder = over(l.n) + 1 / (1 + far)
      s.scale.set(l.w * grow, l.n.size * grow, 1)
      if (l.n.look === 'ring') {
        const line = lineAt(px * grow)
        if (line !== (l.line ?? 1)) {
          l.line = line
          s.material.map?.dispose()
          s.material.map = printed(pointed(l.n, line))
        }
      }
      if (l.n.look === 'said') {
        const high = (l.n.size * grow * k) / far
        s.center.y = 0.5 - lifted(l.n, k, far, high, (v3.copy(s.position).project(cam).y * h) / 2, h / 2) / high
      }
      if (picked(l.n) || l.n.look === 'said') {
        const [x, wide] = [(v3.copy(s.position).project(cam).x * w) / 2, (l.w * grow * k) / far]
        s.center.x = 0.5 + (Math.sign(x) * Math.max(0, Math.min(wide / 2, Math.abs(x) + wide / 2 - w / 2 + EDGE))) / wide
      }
    }
    return going
  }

  /** Whose name is written at a place on the screen, in pixels from the middle of it and upwards. */
  at(cam: THREE.PerspectiveCamera, h: number, x: number, y: number): Name | undefined {
    const k = h / (2 * Math.tan((cam.fov * Math.PI) / 360))
    const v3 = new THREE.Vector3()
    let best: Label | undefined
    for (const l of this.all.values()) {
      if (!l.s || l.a < 0.5 || (l.n.look !== 'tag' && l.n.look !== 'room')) continue
      const px = k / Math.max(0.2, l.s.position.distanceTo(cam.position))
      v3.copy(l.s.position).project(cam)
      if (Math.abs((v3.x * h * cam.aspect) / 2 - (l.s.center.x - 0.5) * l.s.scale.x * px - x) > (l.s.scale.x * px) / 2 || Math.abs((v3.y * h) / 2 - y) > (l.s.scale.y * px) / 2) continue
      if (!best || l.s.renderOrder > best.s!.renderOrder) best = l
    }
    return best?.n
  }

  private choose(cam: THREE.PerspectiveCamera, W: number, H: number, behind?: (at: Vec3) => boolean) {
    cam.updateMatrixWorld()
    const k = H / (2 * Math.tan((cam.fov * Math.PI) / 360))
    const v3 = new THREE.Vector3()
    const list: (Placed & { l: Label; show: number })[] = []
    const said: Placed[] = []
    const here = new Set(namedFrom([...this.all.values()].map((l) => l.n), cam.position, k))
    for (const l of this.all.values()) {
      l.to = 0
      const sure = !!POINTED[l.n.look]
      if (!here.has(l.n) && !sure) continue
      v3.set(l.n.at.x, l.n.at.y, l.n.at.z)
      const far = v3.distanceTo(cam.position)
      if (sure) {
        // there whatever is in front of it, and no name is written over what it says
        v3.project(cam)
        if (v3.z > 1) continue
        l.to = 1
        if (l.n.look === 'ring' || l.n.look === 'dot') continue
        const [lo, hi] = heights(l.n)
        const h = Math.max(lo, Math.min(hi, (l.n.size * k) / far))
        const wide = l.w || (l.n.look === 'letter' ? l.n.size : (l.n.size / rows(l.n)) * (0.5 * Math.max(...l.n.text.split('\n').map((x) => x.length)) + 0.8))
        const y = (v3.y * H) / 2
        said.push({ x: (v3.x * W) / 2, y: l.n.look === 'said' ? y + lifted(l.n, k, far, h, y, H / 2) : y, w: (wide * h) / l.n.size, h, far: 0, rank: 0, mark: false })
        continue
      }
      const limit = behind ? (l.n.look === 'tag' ? 16 : 9) : Infinity
      if (l.n.look !== 'tape' && (far < 0.2 || far > limit)) continue
      v3.project(cam)
      if (v3.z > 1 || Math.abs(v3.x) > 1.15 || Math.abs(v3.y) > 1.15) continue
      // what is just the other side of a wall is worth knowing of; what is beyond that only gets in the way
      if (l.n.look !== 'tape' && far > NEXT_DOOR && behind?.(l.n.at)) continue
      if (behind && picked(l.n) && beside(far, l.a > 0.3)) continue
      const h = Math.max(LEAST, Math.min(MOST, (l.n.size * k) / far))
      const mark = MARKS.has(l.n.look)
      // until it has been drawn, about as wide as so many letters are
      const wide = l.w || (mark ? l.n.size : l.n.size * (0.36 * l.n.text.length + 0.5))
      const at = { l, x: (v3.x * W) / 2, y: (v3.y * H) / 2, w: (wide * h) / l.n.size, h, far, rank: l.n.rank, on: l.a > 0.3, mark, show: behind && l.n.look !== 'tape' ? Math.min(1, (limit - far) / (limit * 0.2)) : 1 }
      // half a name at the edge of the view says nothing: that of what is picked is moved in, to be read there all the same
      const out = Math.abs(at.x) + at.w / 2 - W / 2
      if (picked(l.n)) at.x -= Math.sign(at.x) * Math.max(0, Math.min(at.w / 2, out + EDGE))
      else if (l.n.look !== 'tape' && !mark && out > (at.on ? at.w * 0.3 : 0)) continue
      list.push(at)
    }
    chosen([...said, ...list], namesFor(W, H) + said.length)
      .slice(said.length)
      .forEach((on, i) => {
        if (on) list[i].l.to = Math.max(0.15, list[i].show)
      })
  }

  dispose() {
    for (const l of this.all.values()) this.drop(l)
    this.all.clear()
  }
}
