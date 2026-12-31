// The shape of everything that is wired: sockets, switches, lights, equipment, boards and the kit on the asset register.
// Each is a few simple pieces in its own colours. Something fixed to a wall is made with the wall behind it and looks
// along z; something on a ceiling hangs from it; anything else stands on the floor. A shape is made once and put down
// as often as it is wanted.

import * as THREE from 'three'
import { FAN_SWEEP, POINT_KIND } from '../model/catalog'
import type { Asset, Board } from '../model/types'
import { formOf, rgb, type Form, type Rgb } from './heap'

export interface Piece {
  form: Form
  tone: Rgb
  glow?: Rgb
  /** In the colour of its circuit, and left out when that is not wanted. A lamp is dark while it is off; a rocker goes over to `on`. */
  is?: 'mark' | 'lamp' | 'rocker'
  on?: Form
  /** Which gang of a switch this rocker is, or which way of a board it belongs to. */
  way?: number
}

type At = [x: number, y: number, z: number]

export interface Thing {
  pieces: Piece[]
  /** Its middle, from the place it is fixed. */
  mid: At
  /** Its own size, where it is bigger than a hand: it is tapped by its shape then, and not by its middle alone. */
  size?: At
  /** Where its light comes from. */
  lamp?: At
  /** The part of a fan that goes round, and how high up that is. */
  turns?: { y: number; pieces: Piece[] }
}

interface How {
  rx?: number
  ry?: number
  rz?: number
  is?: Piece['is']
  glow?: Rgb
  way?: number
}

const WHITE = rgb(0xfbfaf7)
const PALE = rgb(0xe4e6e8)
const GREY = rgb(0xaab1b9)
const MID = rgb(0x7f8994)
const DARK = rgb(0x39414c)
const BLACK = rgb(0x1f242b)
const STEEL = rgb(0xc3c9cf)
const GLASS = rgb(0x26303b)
const RED = rgb(0xc9372f)
const COPPER = rgb(0xb87345)
const BRASS = rgb(0xc7a34f)
const NONE = rgb(0)
const LAMP = rgb(0xfff2c0)
const TUBE = rgb(0xffffff)
const warm = (k: number) => rgb(0xffd76a, k)
const cool = (k: number) => rgb(0xfff4d6, k)

class Kit {
  private bits: { g: THREE.BufferGeometry; tone: Rgb; how: How; on?: THREE.BufferGeometry }[] = []

  private put(g: THREE.BufferGeometry, [x, y, z]: At, tone: Rgb, how: How = {}) {
    if (how.rx) g.rotateX(how.rx)
    if (how.ry) g.rotateY(how.ry)
    if (how.rz) g.rotateZ(how.rz)
    this.bits.push({ g: g.translate(x, y, z), tone, how })
    return this
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, tone: Rgb, how?: How) {
    return this.put(new THREE.BoxGeometry(w, h, d), [x, y, z], tone, how)
  }
  /** A round bar standing up, as wide at the foot and the top as it is told. */
  rod(foot: number, top: number, h: number, x: number, y: number, z: number, tone: Rgb, how?: How) {
    return this.put(new THREE.CylinderGeometry(top, foot, h, Math.max(foot, top) > 0.03 ? 18 : 8), [x, y, z], tone, how)
  }
  /** The same looking straight out: a dial, a lens, a grille. */
  disc(r: number, d: number, x: number, y: number, z: number, tone: Rgb, how: How = {}) {
    return this.rod(r, r, d, x, y, z, tone, { ...how, rx: Math.PI / 2 + (how.rx ?? 0) })
  }
  ball(r: number, x: number, y: number, z: number, tone: Rgb, how?: How) {
    return this.put(new THREE.SphereGeometry(r, 14, 10), [x, y, z], tone, how)
  }
  /** Half a ball, the round side down. */
  bowl(r: number, x: number, y: number, z: number, tone: Rgb, how?: How) {
    return this.put(new THREE.SphereGeometry(r, 16, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), [x, y, z], tone, how)
  }
  /** Some other shape, already where it goes. */
  shape(g: THREE.BufferGeometry, tone: Rgb, how?: How) {
    return this.put(g, [0, 0, 0], tone, how)
  }
  /** A mark on a face that looks out: a slot, a line, a button. */
  flat(w: number, h: number, x: number, y: number, z: number, tone: Rgb, how?: How) {
    return this.put(new THREE.PlaneGeometry(w, h), [x, y, z], tone, how)
  }
  /** One that goes over when it is pressed. */
  rocker(w: number, h: number, x: number, y: number, z: number, way: number, tone = PALE) {
    const at = (tip: number) => new THREE.BoxGeometry(w, h, 0.007).rotateX(tip).translate(x, y, z)
    this.bits.push({ g: at(-0.17), on: at(0.17), tone, how: { is: 'rocker', way } })
    return this
  }

  /** The plate of an accessory, with a fine dark line round it to tell it from the wall, and its circuit's colour round that. */
  plate(w = 0.086, h = 0.086, d = 0.01, tone = WHITE) {
    this.box(w + 0.03, h + 0.03, 0.005, 0, 0, 0.0025, NONE, { is: 'mark' })
    this.box(w + 0.005, h + 0.005, 0.004, 0, 0, 0.0045, GREY)
    return this.box(w, h, d, 0, 0, d / 2 + 0.002, tone)
  }
  /** The case of something bigger. */
  case(w: number, h: number, d: number, tone = WHITE, y = 0) {
    this.box(w + 0.03, h + 0.03, 0.02, 0, y, 0.01, NONE, { is: 'mark' })
    return this.box(w, h, d, 0, y, d / 2 + 0.002, tone)
  }
  /** The three holes of a 13 A socket. */
  pins(x: number, y = -0.01, z = 0.0125) {
    return this.flat(0.0045, 0.0095, x, y + 0.013, z, DARK)
      .flat(0.008, 0.0045, x - 0.011, y - 0.009, z, DARK)
      .flat(0.008, 0.0045, x + 0.011, y - 0.009, z, DARK)
  }

  thing(mid: At, more: Omit<Thing, 'pieces' | 'mid'> = {}): Thing {
    return { pieces: this.pieces(), mid, ...more }
  }
  /** What is in the same colour and does the same is made one piece. */
  pieces(): Piece[] {
    const sorts = new Map<string, typeof this.bits>()
    for (const b of this.bits) {
      const key = [b.tone.join(), b.how.glow?.join() ?? '', b.how.is ?? '', b.how.way ?? ''].join('|')
      const had = sorts.get(key)
      if (had) had.push(b)
      else sorts.set(key, [b])
    }
    return [...sorts.values()].map((list) => ({
      tone: list[0].tone,
      glow: list[0].how.glow,
      is: list[0].how.is,
      way: list[0].how.way,
      on: list[0].on && formOf(...list.map((b) => b.on!)),
      form: formOf(...list.map((b) => b.g)),
    }))
  }
}

const kit = () => new Kit()
const shine = (k = 0.9): How => ({ is: 'lamp', glow: warm(k) })
const tube = (k = 0.8): How => ({ is: 'lamp', glow: cool(k) })

/** Across a plate, where each of so many rockers goes. */
const spread = (n: number, gap: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap)
const switches = (n: number) => {
  const wide = n > 3
  const k = kit().plate(wide ? 0.146 : 0.086)
  const w = n === 1 ? 0.024 : n === 2 ? 0.021 : 0.017
  spread(n, wide ? 0.028 : n === 2 ? 0.026 : 0.021).forEach((x, i) => k.rocker(w, 0.044, x, 0, 0.0135, i))
  return k.thing([0, 0, 0.006])
}
const outlet = (n: number, more?: (k: Kit) => Kit) => {
  const k = kit().plate(n > 1 ? 0.146 : 0.086)
  for (const x of spread(n, 0.074)) k.pins(x).box(0.013, 0.02, 0.006, x, 0.027, 0.0135, PALE).flat(0.007, 0.0025, x, 0.034, 0.0168, RED)
  return (more?.(k) ?? k).thing([0, 0, 0.006])
}
const knob = (r: number) => kit().plate().disc(r + 0.004, 0.003, 0, 0, 0.0135, PALE).disc(r, 0.016, 0, 0, 0.02, WHITE).flat(0.003, r * 0.7, 0, r * 0.5, 0.0285, MID).thing([0, 0, 0.008])
const stat = (w = 0.09, h = 0.09) => kit().plate(w, h, 0.022).flat(w * 0.7, h * 0.46, 0, h * 0.1, 0.0245, GLASS).flat(w * 0.34, h * 0.16, 0, h * 0.1, 0.0247, rgb(0x9fd0ea), { glow: rgb(0x9fd0ea, 0.35) }).thing([0, 0, 0.012])
/** Pinched round a pipe, or set in the wall by itself: the bigger half of the small things a plumber leaves to be wired. */
const onPipe = (more: (k: Kit) => Kit) => more(kit().rod(0.014, 0.014, 0.42, 0, 0, 0.035, COPPER)).thing([0, 0, 0.04])
const pullCord = (k: Kit, long: number) => k.rod(0.0028, 0.0028, long, 0, -0.03 - long / 2, 0, PALE).rod(0.011, 0.006, 0.034, 0, -0.03 - long, 0, WHITE)
/** Round, on a ceiling. */
const puck = (more: (k: Kit) => Kit, mark = 0.066, lamp?: At) => more(kit().rod(mark, mark, 0.006, 0, -0.003, 0, NONE, { is: 'mark' })).thing([0, -0.02, 0], lamp ? { lamp } : {})

const fan = (light: boolean): Thing => {
  // a drop rod from the ceiling, the motor, five blades to size, and the lamp under it where it has one.
  // Under a sloping roof the rod is as long as it needs to be: the fan hangs at the height it is set to.
  const drop = 0.28
  const body = kit().rod(0.07, 0.06, 0.05, 0, -0.025, 0, NONE, { is: 'mark' }).rod(0.066, 0.056, 0.052, 0, -0.026, 0, WHITE).rod(0.012, 0.012, drop, 0, -drop / 2, 0, MID).rod(0.12, 0.1, 0.13, 0, -drop - 0.03, 0, WHITE)
  if (light) body.bowl(0.095, 0, -drop - 0.09, 0, LAMP, shine())
  const blades = kit()
  const wood = rgb(0x8a6a48)
  const long = FAN_SWEEP - 0.13
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5
    const r = 0.13 + long / 2
    // tipped a little, and pointing out from the middle
    const g = new THREE.BoxGeometry(long, 0.008, 0.13).rotateX(0.2).translate(r, 0, 0).rotateY(a)
    blades.shape(g, wood)
  }
  return body.thing([0, -drop, 0], { lamp: [0, -0.5, 0], turns: { y: -drop - 0.03, pieces: blades.pieces() } })
}

/** The shape of every kind that has one of its own. `h` is how high it is fixed: a cooker and a cylinder reach the floor. */
const SHAPES: Record<string, (h: number) => Thing> = {
  // sockets and their like
  socket1: () => outlet(1),
  socket2: () => outlet(2),
  'socket-usb': () => outlet(2, (k) => k.flat(0.005, 0.012, -0.004, -0.012, 0.0125, DARK).flat(0.005, 0.012, 0.004, -0.012, 0.0125, DARK)),
  'socket-appliance': () => kit().plate().pins(0, -0.002).thing([0, 0, 0.006]),
  'socket-out': () => kit().case(0.16, 0.11, 0.045, GREY).box(0.152, 0.09, 0.03, 0, 0.006, 0.06, STEEL).box(0.05, 0.012, 0.012, 0, -0.045, 0.068, MID).thing([0, 0, 0.04]),
  shaver: () => kit().plate(0.146).flat(0.05, 0.02, -0.028, 0, 0.0125, DARK).flat(0.05, 0.02, 0.032, 0, 0.0125, DARK).thing([0, 0, 0.006]),
  commando: () => kit().case(0.1, 0.13, 0.07, GREY).rod(0.036, 0.04, 0.07, 0, -0.012, 0.1, rgb(0x2f6fc4), { rx: 1.15 }).disc(0.042, 0.012, 0, -0.002, 0.132, rgb(0x2a62ad), { rx: -0.42 }).thing([0, 0, 0.05]),
  fcu: () => kit().plate().rocker(0.018, 0.026, -0.018, 0, 0.0135, 0).box(0.024, 0.014, 0.003, 0.018, 0.004, 0.0135, PALE).flat(0.005, 0.005, 0.018, -0.018, 0.0125, RED).thing([0, 0, 0.006]),
  'fcu-unsw': () => kit().plate().box(0.026, 0.014, 0.003, 0, 0.004, 0.0135, PALE).flat(0.005, 0.005, 0, -0.018, 0.0125, RED).thing([0, 0, 0.006]),
  'dp-switch': () => kit().plate().rocker(0.028, 0.044, 0, 0.004, 0.0135, 0).flat(0.012, 0.004, 0, -0.03, 0.0125, RED).thing([0, 0, 0.006]),
  'cooker-switch': () => kit().plate(0.146).box(0.032, 0.05, 0.009, -0.04, 0, 0.0145, RED).pins(0.036).box(0.013, 0.02, 0.006, 0.036, 0.027, 0.0135, PALE).thing([0, 0, 0.006]),
  'grid-switch': () => {
    const k = kit().plate(0.146, 0.146)
    for (const y of [0.034, -0.034]) for (const x of spread(4, 0.031)) k.box(0.019, 0.036, 0.007, x, y, 0.0135, PALE)
    return k.thing([0, 0, 0.006])
  },
  'cooker-outlet': () => kit().plate().box(0.05, 0.012, 0.006, 0, -0.03, 0.0125, PALE).thing([0, 0, 0.006]),
  'flex-outlet': () => kit().plate().disc(0.012, 0.008, 0, -0.012, 0.0145, PALE).disc(0.006, 0.009, 0, -0.012, 0.0148, DARK).thing([0, 0, 0.006]),
  isolator: () => kit().case(0.085, 0.13, 0.055, GREY).box(0.052, 0.052, 0.006, 0, 0.008, 0.06, rgb(0xe2bb2f)).disc(0.02, 0.014, 0, 0.008, 0.069, RED).box(0.012, 0.044, 0.012, 0, 0.008, 0.08, RED).thing([0, 0, 0.03]),
  'fan-isolator': () => kit().plate().rocker(0.036, 0.022, 0, 0.006, 0.0135, 0).flat(0.012, 0.004, 0, -0.024, 0.0125, RED).thing([0, 0, 0.006]),
  'earth-bar': () => {
    const k = kit().case(0.24, 0.05, 0.012, PALE).box(0.2, 0.018, 0.006, 0, 0, 0.024, COPPER)
    for (const x of spread(7, 0.027)) k.disc(0.006, 0.01, x, 0, 0.03, BRASS)
    return k.thing([0, 0, 0.02])
  },
  bond: () => onPipe((k) => k.rod(0.02, 0.02, 0.024, 0, 0, 0.035, COPPER).box(0.016, 0.02, 0.018, 0, 0, 0.062, BRASS).box(0.06, 0.03, 0.002, 0.04, -0.03, 0.05, rgb(0x3f8f4a)).box(0.06, 0.01, 0.0024, 0.04, -0.03, 0.05, rgb(0xe3c62f)).rod(0.022, 0.022, 0.01, 0, 0.024, 0.035, NONE, { is: 'mark' })),
  'socket-floor': () => kit().box(0.25, 0.006, 0.25, 0, 0.003, 0, NONE, { is: 'mark' }).box(0.22, 0.01, 0.22, 0, 0.005, 0, STEEL).box(0.17, 0.004, 0.17, 0, 0.012, 0, MID).box(0.05, 0.004, 0.012, 0, 0.014, 0.05, DARK).thing([0, 0.02, 0]),
  jb: () => puck((k) => k.rod(0.046, 0.046, 0.034, 0, -0.018, 0, WHITE).rod(0.008, 0.008, 0.036, 0, -0.019, 0, GREY)),
  'pull-cord-45': () => pullCord(kit().box(0.116, 0.005, 0.116, 0, -0.0025, 0, NONE, { is: 'mark' }).box(0.09, 0.045, 0.09, 0, -0.024, 0, WHITE).box(0.024, 0.006, 0.01, 0, -0.048, 0.02, RED), 0.85).thing([0, -0.03, 0]),
  'pull-cord': () => pullCord(puckKit().rod(0.042, 0.042, 0.032, 0, -0.016, 0, WHITE), 0.9).thing([0, -0.03, 0]),

  // switches and controls
  switch1: () => switches(1),
  switch2: () => switches(2),
  switch3: () => switches(3),
  switch4: () => switches(4),
  'switch-2way': () => switches(1),
  dimmer: () => knob(0.018),
  'fan-control': () => knob(0.023),
  pir: () => puck((k) => k.rod(0.045, 0.048, 0.018, 0, -0.009, 0, WHITE).bowl(0.028, 0, -0.018, 0, PALE)),
  photocell: () => kit().case(0.06, 0.07, 0.045, GREY).disc(0.022, 0.016, 0, 0.004, 0.055, WHITE).thing([0, 0, 0.03]),
  thermostat: () => stat(),
  'cylinder-stat': () => kit().plate(0.06, 0.11, 0.03).disc(0.02, 0.012, 0, 0.01, 0.036, PALE).flat(0.003, 0.014, 0, 0.018, 0.0425, RED).thing([0, 0, 0.016]),
  timer: () => {
    const k = kit().plate(0.15, 0.09, 0.028).flat(0.07, 0.036, -0.025, 0.012, 0.0305, GLASS)
    for (const x of spread(3, 0.022)) k.box(0.014, 0.009, 0.004, x - 0.025, -0.026, 0.031, GREY)
    return k.disc(0.015, 0.006, 0.046, 0, 0.032, PALE).thing([0, 0, 0.016])
  },
  contactor: () => kit().case(0.1, 0.14, 0.075, GREY).box(0.05, 0.09, 0.008, 0, 0, 0.08, DARK).box(0.02, 0.02, 0.006, 0, 0, 0.086, PALE).thing([0, 0, 0.04]),

  // lights
  light: () =>
    kit()
      .rod(0.055, 0.055, 0.008, 0, -0.004, 0, NONE, { is: 'mark' })
      .rod(0.03, 0.045, 0.03, 0, -0.018, 0, WHITE)
      .rod(0.004, 0.004, 0.26, 0, -0.15, 0, PALE)
      .rod(0.018, 0.012, 0.05, 0, -0.29, 0, WHITE)
      .rod(0.17, 0.05, 0.12, 0, -0.35, 0, rgb(0xf3e3c3), { is: 'lamp', glow: warm(0.42) })
      .ball(0.055, 0, -0.385, 0, LAMP, shine())
      .thing([0, -0.24, 0], { lamp: [0, -0.4, 0] }),
  downlight: () => puck((k) => k.rod(0.046, 0.05, 0.006, 0, -0.005, 0, WHITE).rod(0.034, 0.034, 0.003, 0, -0.0085, 0, LAMP, shine(1.1)), 0.066, [0, -0.22, 0]),
  batten: () => kit().box(1.24, 0.012, 0.11, 0, -0.006, 0, NONE, { is: 'mark' }).box(1.2, 0.035, 0.07, 0, -0.02, 0, WHITE).box(1.17, 0.03, 0.055, 0, -0.045, 0, TUBE, tube()).thing([0, -0.03, 0], { size: [1.24, 0.1, 0.11], lamp: [0, -0.22, 0] }),
  'panel-light': () => kit().box(0.63, 0.006, 0.63, 0, -0.003, 0, NONE, { is: 'mark' }).box(0.6, 0.012, 0.6, 0, -0.008, 0, WHITE).box(0.55, 0.004, 0.55, 0, -0.0155, 0, TUBE, tube(0.85)).thing([0, -0.02, 0], { size: [0.63, 0.06, 0.63], lamp: [0, -0.22, 0] }),
  'high-bay': () => kit().rod(0.05, 0.05, 0.008, 0, -0.004, 0, NONE, { is: 'mark' }).rod(0.006, 0.006, 0.3, 0, -0.15, 0, MID).rod(0.1, 0.07, 0.1, 0, -0.34, 0, DARK).rod(0.19, 0.12, 0.05, 0, -0.41, 0, MID).rod(0.165, 0.165, 0.006, 0, -0.436, 0, TUBE, tube(1)).thing([0, -0.32, 0], { size: [0.38, 0.45, 0.38], lamp: [0, -0.6, 0] }),
  'strip-light': () => kit().box(0.93, 0.03, 0.004, 0, 0, 0.002, NONE, { is: 'mark' }).box(0.9, 0.018, 0.014, 0, 0, 0.009, WHITE).box(0.88, 0.01, 0.006, 0, 0, 0.017, TUBE, tube(1)).thing([0, 0, 0.01], { size: [0.93, 0.05, 0.03], lamp: [0, -0.05, 0.22] }),
  'wall-light': () =>
    kit()
      .box(0.1, 0.17, 0.006, 0, 0, 0.003, NONE, { is: 'mark' })
      .box(0.075, 0.14, 0.014, 0, 0, 0.008, WHITE)
      .rod(0.008, 0.008, 0.06, 0, -0.03, 0.04, STEEL, { rx: Math.PI / 2 })
      .rod(0.042, 0.062, 0.15, 0, 0.02, 0.085, rgb(0xf6e8cc), { is: 'lamp', glow: warm(0.7) })
      .thing([0, 0, 0.05], { lamp: [0, 0.06, 0.27] }),
  'outside-light': () =>
    kit()
      .box(0.12, 0.25, 0.008, 0, 0, 0.004, NONE, { is: 'mark' })
      .box(0.09, 0.22, 0.016, 0, 0, 0.01, BLACK)
      .box(0.03, 0.03, 0.06, 0, 0.09, 0.04, BLACK)
      .box(0.14, 0.018, 0.14, 0, 0.09, 0.09, BLACK)
      .rod(0.075, 0.03, 0.05, 0, 0.124, 0.09, BLACK)
      .box(0.1, 0.15, 0.1, 0, 0.006, 0.09, LAMP, shine(0.75))
      .box(0.012, 0.15, 0.012, -0.05, 0.006, 0.14, BLACK)
      .box(0.012, 0.15, 0.012, 0.05, 0.006, 0.14, BLACK)
      .box(0.12, 0.014, 0.12, 0, -0.076, 0.09, BLACK)
      .thing([0, 0, 0.07], { lamp: [0, 0, 0.29] }),
  bulkhead: () => kit().disc(0.15, 0.008, 0, 0, 0.004, NONE, { is: 'mark' }).disc(0.135, 0.04, 0, 0, 0.022, DARK).disc(0.112, 0.05, 0, 0, 0.03, LAMP, shine(0.75)).thing([0, 0, 0.03], { lamp: [0, 0, 0.27] }),
  floodlight: () =>
    kit()
      .box(0.13, 0.13, 0.006, 0, 0, 0.003, NONE, { is: 'mark' })
      .box(0.1, 0.1, 0.02, 0, 0, 0.012, DARK)
      .box(0.03, 0.03, 0.08, 0, 0, 0.055, DARK)
      .box(0.24, 0.18, 0.045, 0, 0, 0.11, DARK, { rx: 0.45 })
      .box(0.21, 0.15, 0.006, 0, -0.0105, 0.1315, TUBE, { is: 'lamp', glow: cool(0.9), rx: 0.45 })
      .thing([0, 0, 0.08], { lamp: [0, -0.1, 0.3] }),
  'ceiling-fan': () => fan(false),
  'ceiling-fan-light': () => fan(true),
  'emergency-light': () => kit().box(0.36, 0.006, 0.14, 0, -0.003, 0, NONE, { is: 'mark' }).box(0.33, 0.03, 0.11, 0, -0.02, 0, WHITE).box(0.3, 0.025, 0.085, 0, -0.045, 0, LAMP, shine(0.6)).box(0.008, 0.004, 0.008, 0.15, -0.0365, 0.048, rgb(0x46c46a), { glow: rgb(0x46c46a, 0.8) }).thing([0, -0.03, 0], { size: [0.36, 0.1, 0.14], lamp: [0, -0.22, 0] }),
  'exit-sign': () =>
    kit()
      .box(0.38, 0.2, 0.006, 0, 0, 0.003, NONE, { is: 'mark' })
      .box(0.35, 0.17, 0.03, 0, 0, 0.018, WHITE)
      .flat(0.33, 0.15, 0, 0, 0.0345, rgb(0x1f9d55), { is: 'lamp', glow: rgb(0x1f9d55, 0.7) })
      .flat(0.1, 0.012, 0.085, 0.004, 0.0355, TUBE, { glow: rgb(0xffffff, 0.5) })
      .flat(0.04, 0.012, 0.125, 0.018, 0.0355, TUBE, { glow: rgb(0xffffff, 0.5), rz: -0.7 })
      .flat(0.04, 0.012, 0.125, -0.01, 0.0355, TUBE, { glow: rgb(0xffffff, 0.5), rz: 0.7 })
      .flat(0.07, 0.11, -0.09, -0.004, 0.0355, TUBE, { glow: rgb(0xffffff, 0.5) })
      .thing([0, 0, 0.02], { size: [0.38, 0.2, 0.05], lamp: [0, 0, 0.24] }),

  // alarms
  smoke: () => puck((k) => k.rod(0.052, 0.056, 0.012, 0, -0.006, 0, WHITE).rod(0.036, 0.05, 0.022, 0, -0.022, 0, WHITE).rod(0.0505, 0.0505, 0.005, 0, -0.0125, 0, GREY).box(0.006, 0.003, 0.006, 0.02, -0.0335, 0, rgb(0x46c46a), { glow: rgb(0x46c46a, 0.7) }), 0.072),
  heat: () => puck((k) => k.rod(0.05, 0.056, 0.014, 0, -0.007, 0, WHITE).rod(0.02, 0.03, 0.022, 0, -0.024, 0, WHITE).rod(0.006, 0.006, 0.014, 0, -0.04, 0, RED), 0.072),
  co: () => kit().plate(0.12, 0.08, 0.032).flat(0.044, 0.02, 0.024, 0.012, 0.0345, GLASS).disc(0.012, 0.004, -0.03, 0, 0.0355, GREY).flat(0.005, 0.005, 0.044, -0.016, 0.0345, RED).thing([0, 0, 0.018]),
  'call-point': () => kit().case(0.087, 0.087, 0.045, RED).flat(0.054, 0.054, 0, 0, 0.0475, WHITE).disc(0.008, 0.003, 0, 0, 0.0485, BLACK).thing([0, 0, 0.025]),
  sounder: () => kit().disc(0.066, 0.006, 0, 0, 0.003, NONE, { is: 'mark' }).disc(0.054, 0.05, 0, 0, 0.026, RED).disc(0.046, 0.02, 0, 0, 0.06, rgb(0xdc5a45)).disc(0.024, 0.008, 0, 0, 0.074, rgb(0x9e2a24)).thing([0, 0, 0.04]),
  'fire-panel': () => kit().case(0.38, 0.28, 0.09, PALE).flat(0.32, 0.12, 0, 0.055, 0.0925, RED).flat(0.1, 0.05, -0.07, 0.055, 0.093, GLASS).flat(0.012, 0.05, 0.05, 0.055, 0.093, rgb(0xf0c64a), { glow: rgb(0xf0c64a, 0.3) }).disc(0.01, 0.006, 0.14, -0.08, 0.095, STEEL).thing([0, 0, 0.05], { size: [0.38, 0.28, 0.1] }),

  // data and security
  data: () => kit().plate().flat(0.015, 0.013, -0.015, -0.004, 0.0125, DARK).flat(0.015, 0.013, 0.015, -0.004, 0.0125, DARK).thing([0, 0, 0.006]),
  tv: () => kit().plate().disc(0.0065, 0.012, 0, -0.002, 0.016, BRASS).disc(0.0025, 0.013, 0, -0.002, 0.0165, DARK).thing([0, 0, 0.006]),
  satellite: () => kit().plate().disc(0.0055, 0.014, -0.015, -0.002, 0.017, STEEL).disc(0.0055, 0.014, 0.015, -0.002, 0.017, STEEL).thing([0, 0, 0.006]),
  hdmi: () => kit().plate().flat(0.017, 0.0065, 0, -0.002, 0.0125, DARK).thing([0, 0, 0.006]),
  phone: () => kit().plate().flat(0.013, 0.012, 0, -0.004, 0.0125, DARK).flat(0.03, 0.002, 0, 0.018, 0.0125, GREY).thing([0, 0, 0.006]),
  speaker: () => puck((k) => k.rod(0.1, 0.1, 0.007, 0, -0.005, 0, WHITE).rod(0.084, 0.084, 0.003, 0, -0.0095, 0, GREY).rod(0.02, 0.02, 0.003, 0, -0.0115, 0, PALE), 0.115),
  'data-cabinet': () => kit().case(0.58, 0.5, 0.42, DARK).flat(0.5, 0.42, 0, 0, 0.424, GLASS).flat(0.4, 0.05, 0, 0.1, 0.4245, MID).flat(0.4, 0.05, 0, 0.03, 0.4245, MID).box(0.012, 0.08, 0.012, 0.25, 0, 0.43, STEEL).flat(0.1, 0.006, -0.12, 0.1, 0.425, rgb(0x57d08a), { glow: rgb(0x57d08a, 0.6) }).thing([0, 0, 0.21], { size: [0.58, 0.5, 0.42] }),
  cctv: () => kit().disc(0.05, 0.006, 0, 0, 0.003, NONE, { is: 'mark' }).disc(0.038, 0.02, 0, 0, 0.012, WHITE).rod(0.009, 0.009, 0.07, 0, -0.012, 0.045, WHITE, { rx: Math.PI / 2 }).rod(0.028, 0.028, 0.14, 0, -0.045, 0.11, WHITE, { rx: Math.PI / 2 + 0.3 }).disc(0.023, 0.006, 0, -0.0665, 0.178, BLACK, { rx: 0.3 }).thing([0, -0.02, 0.08]),
  wap: () => puck((k) => k.rod(0.085, 0.095, 0.022, 0, -0.012, 0, WHITE).rod(0.012, 0.012, 0.003, 0, -0.0245, 0, rgb(0x6db8ea), { glow: rgb(0x6db8ea, 0.7) }), 0.11),
  doorbell: () => kit().plate(0.05, 0.12, 0.024, DARK).disc(0.014, 0.004, 0, -0.022, 0.027, STEEL).disc(0.009, 0.005, 0, -0.022, 0.0275, WHITE, { glow: rgb(0x8cc8ee, 0.35) }).disc(0.009, 0.004, 0, 0.032, 0.027, BLACK).thing([0, 0, 0.014]),
  keypad: () => {
    const k = kit().plate(0.11, 0.14, 0.024).flat(0.08, 0.03, 0, 0.042, 0.0265, GLASS)
    for (const y of [0.01, -0.012, -0.034, -0.054]) for (const x of spread(3, 0.026)) k.flat(0.018, 0.014, x, y, 0.0265, PALE)
    return k.thing([0, 0, 0.014])
  },
  'alarm-panel': () => kit().case(0.28, 0.24, 0.08).flat(0.1, 0.03, 0, 0.05, 0.0825, GLASS).disc(0.008, 0.005, 0, -0.09, 0.084, GREY).thing([0, 0, 0.04], { size: [0.31, 0.27, 0.08] }),
  'alarm-pir': () => kit().box(0.085, 0.13, 0.004, 0, 0, 0.002, NONE, { is: 'mark' }).box(0.058, 0.1, 0.04, 0, 0, 0.022, WHITE).box(0.046, 0.04, 0.008, 0, -0.014, 0.044, PALE).flat(0.004, 0.004, 0, 0.03, 0.0425, RED).thing([0, 0, 0.022]),
  'door-contact': () => kit().box(0.034, 0.09, 0.003, 0, 0, 0.0015, NONE, { is: 'mark' }).box(0.014, 0.066, 0.014, 0, 0, 0.008, WHITE).thing([0, 0, 0.01]),
  'bell-box': () => kit().box(0.3, 0.3, 0.006, 0, 0, 0.003, NONE, { is: 'mark' }).box(0.26, 0.2, 0.075, 0, 0.03, 0.04, WHITE).box(0.2, 0.06, 0.07, 0, -0.1, 0.038, rgb(0x2f6fc4), { glow: rgb(0x2f6fc4, 0.25) }).thing([0, 0, 0.04], { size: [0.3, 0.3, 0.08] }),

  // equipment
  shower: () =>
    kit()
      .case(0.21, 0.34, 0.095)
      .disc(0.032, 0.02, 0, -0.03, 0.105, STEEL)
      .disc(0.02, 0.016, 0, 0.055, 0.103, PALE)
      .flat(0.1, 0.012, 0, 0.12, 0.0975, GREY)
      .rod(0.01, 0.01, 0.78, 0.2, -0.05, 0.05, STEEL)
      .rod(0.006, 0.006, 0.09, 0.2, 0.3, 0.09, STEEL, { rx: Math.PI / 2 + 0.3 })
      .rod(0.05, 0.02, 0.03, 0.2, 0.28, 0.15, STEEL, { rx: 0.35 })
      .thing([0, 0, 0.05], { size: [0.24, 0.37, 0.1] }),
  immersion: (h) => {
    // a hot water cylinder, standing on the floor, with the heater let into it at the height it is wired
    const top = 0.28
    const foot = -Math.min(h - 0.03, 1.1)
    const r = 0.22
    return kit()
      .rod(r + 0.012, r + 0.012, 0.03, 0, foot + 0.05, r + 0.03, NONE, { is: 'mark' })
      .rod(r, r, top - foot, 0, (top + foot) / 2, r + 0.03, rgb(0xe3e7e4))
      .rod(r, 0.1, 0.07, 0, top + 0.035, r + 0.03, rgb(0xd3d9d5))
      .rod(0.012, 0.012, 0.12, 0, top + 0.12, r + 0.03, COPPER)
      .disc(0.05, 0.05, 0, 0, 2 * r + 0.045, DARK)
      .disc(0.036, 0.02, 0, 0, 2 * r + 0.08, MID)
      .thing([0, (top + foot) / 2, r + 0.03], { size: [2 * r, top - foot, 2 * r] })
  },
  'water-heater': () => kit().case(0.32, 0.32, 0.24).disc(0.024, 0.016, 0.09, -0.1, 0.25, GREY).rod(0.009, 0.009, 0.1, -0.06, -0.2, 0.1, STEEL).rod(0.009, 0.009, 0.1, 0.06, -0.2, 0.1, STEEL).thing([0, 0, 0.12], { size: [0.35, 0.35, 0.24] }),
  boiler: () => {
    const k = kit().case(0.4, 0.68, 0.29).box(0.34, 0.07, 0.006, 0, -0.27, 0.294, DARK).disc(0.013, 0.01, -0.08, -0.27, 0.3, PALE).disc(0.013, 0.01, 0.08, -0.27, 0.3, PALE).flat(0.05, 0.026, 0, -0.27, 0.2975, rgb(0x9fd0ea), { glow: rgb(0x9fd0ea, 0.35) })
    for (const x of spread(5, 0.06)) k.rod(0.009, 0.009, 0.2, x, -0.44, 0.09, COPPER)
    return k.thing([0, 0, 0.15], { size: [0.43, 0.71, 0.29] })
  },
  ev: () => {
    const k = kit().case(0.21, 0.33, 0.12, DARK).box(0.17, 0.29, 0.006, 0, 0, 0.123, GLASS).disc(0.032, 0.006, 0, 0.07, 0.128, STEEL).disc(0.026, 0.007, 0, 0.07, 0.1285, rgb(0x46c46a), { glow: rgb(0x46c46a, 0.7) }).rod(0.026, 0.026, 0.05, 0, -0.18, 0.06, BLACK)
    // its lead, coiled up on its hook
    return k.shape(new THREE.TorusGeometry(0.115, 0.011, 7, 26).translate(0, -0.3, 0.07), BLACK).thing([0, 0, 0.06], { size: [0.24, 0.36, 0.12] })
  },
  extractor: () => {
    const k = kit().plate(0.16, 0.16, 0.03).disc(0.062, 0.006, 0, 0, 0.034, GREY)
    for (const y of spread(5, 0.021)) k.box(0.108 - Math.abs(y) * 0.9, 0.009, 0.006, 0, y, 0.038, WHITE)
    return k.thing([0, 0, 0.02])
  },
  'cooker-hood': () => kit().box(0.62, 0.02, 0.02, 0, 0.09, 0.01, NONE, { is: 'mark' }).box(0.6, 0.05, 0.46, 0, 0, 0.232, STEEL).box(0.44, 0.06, 0.34, 0, 0.05, 0.172, STEEL).box(0.24, 0.6, 0.22, 0, 0.36, 0.112, STEEL).box(0.5, 0.004, 0.36, 0, -0.026, 0.23, MID).thing([0, 0.02, 0.23], { size: [0.6, 0.2, 0.46] }),
  'hand-dryer': () => kit().case(0.26, 0.28, 0.16).box(0.12, 0.02, 0.06, 0, -0.145, 0.09, DARK).flat(0.08, 0.02, 0, 0.06, 0.1625, GREY).thing([0, 0, 0.08], { size: [0.29, 0.31, 0.16] }),
  heater: () => {
    const k = kit().case(0.72, 0.42, 0.08)
    for (const x of spread(11, 0.055)) k.flat(0.034, 0.012, x, 0.17, 0.0825, MID)
    return k.box(0.05, 0.02, 0.03, 0.31, 0.22, 0.05, GREY).thing([0, 0, 0.05], { size: [0.73, 0.45, 0.1] })
  },
  'towel-rail': () => {
    const k = kit().box(0.06, 0.06, 0.006, 0.23, -0.36, 0.003, NONE, { is: 'mark' }).rod(0.014, 0.014, 0.84, -0.23, 0, 0.075, STEEL).rod(0.014, 0.014, 0.84, 0.23, 0, 0.075, STEEL)
    for (const y of [-0.36, -0.29, -0.22, -0.15, 0.02, 0.09, 0.16, 0.29, 0.36]) k.rod(0.009, 0.009, 0.46, 0, y, 0.08, STEEL, { rz: Math.PI / 2 })
    for (const y of [-0.3, 0.3]) for (const x of [-0.23, 0.23]) k.rod(0.008, 0.008, 0.07, x, y, 0.036, STEEL, { rx: Math.PI / 2 })
    return k.thing([0, 0, 0.06], { size: [0.5, 0.84, 0.1] })
  },
  'air-con': () => kit().case(0.82, 0.28, 0.2).box(0.74, 0.03, 0.02, 0, -0.115, 0.195, DARK).flat(0.74, 0.004, 0, 0.06, 0.2025, GREY).flat(0.05, 0.016, 0.32, -0.02, 0.2025, rgb(0x9fd0ea), { glow: rgb(0x9fd0ea, 0.3) }).thing([0, 0, 0.1], { size: [0.85, 0.31, 0.2] }),
  'wiring-centre': () => {
    const k = kit().case(0.26, 0.16, 0.05).flat(0.22, 0.05, 0, 0.02, 0.0525, GREY)
    for (const x of spread(8, 0.025)) k.flat(0.006, 0.016, x, -0.045, 0.0525, x > 0 ? RED : MID)
    return k.thing([0, 0, 0.03])
  },
  'motor-valve': () => onPipe((k) => k.box(0.05, 0.06, 0.055, 0, 0, 0.035, BRASS).box(0.075, 0.085, 0.06, 0, 0.01, 0.095, WHITE).box(0.079, 0.012, 0.064, 0, -0.028, 0.095, NONE, { is: 'mark' }).box(0.02, 0.008, 0.012, 0, -0.03, 0.13, DARK)),
  'heating-pump': () => onPipe((k) => k.rod(0.036, 0.036, 0.09, 0, 0, 0.035, rgb(0xa8392f)).disc(0.05, 0.075, 0, 0, 0.085, rgb(0x8f3029)).disc(0.052, 0.01, 0, 0, 0.056, NONE, { is: 'mark' }).disc(0.03, 0.008, 0, 0, 0.127, DARK)),
  hob: (h) => {
    // a cooker under it where there is room for one: its top is where the hob is
    const tall = Math.min(h - 0.01, 0.92)
    const k = kit().box(0.6, 0.02, 0.02, 0, -0.02, 0.01, NONE, { is: 'mark' }).box(0.58, 0.014, 0.52, 0, 0.007, 0.3, BLACK)
    for (const [x, z, r] of [[-0.14, 0.18, 0.09], [0.14, 0.18, 0.075], [-0.14, 0.42, 0.075], [0.14, 0.42, 0.09]]) k.rod(r, r, 0.003, x, 0.0155, z, DARK).rod(r - 0.008, r - 0.008, 0.0034, x, 0.0155, z, BLACK)
    if (tall < 0.5) return k.thing([0, 0, 0.3], { size: [0.6, 0.1, 0.55] })
    k.box(0.6, tall, 0.56, 0, -tall / 2, 0.3, WHITE).box(0.52, 0.42, 0.012, 0, -0.42, 0.584, GLASS).rod(0.009, 0.009, 0.46, 0, -0.17, 0.61, STEEL, { rz: Math.PI / 2 }).flat(0.56, 0.08, 0, -0.07, 0.5815, DARK)
    for (const x of spread(5, 0.1)) k.disc(0.016, 0.016, x, -0.07, 0.59, STEEL)
    return k.thing([0, -tall / 2, 0.3], { size: [0.6, tall, 0.56] })
  },
  inverter: () => kit().case(0.36, 0.44, 0.15, PALE).box(0.36, 0.1, 0.004, 0, 0.12, 0.153, DARK).flat(0.08, 0.035, 0, 0.12, 0.156, rgb(0x9fd0ea), { glow: rgb(0x9fd0ea, 0.3) }).flat(0.008, 0.008, 0.1, 0.12, 0.156, rgb(0x46c46a), { glow: rgb(0x46c46a, 0.8) }).box(0.3, 0.02, 0.03, 0, -0.225, 0.08, MID).thing([0, 0, 0.08], { size: [0.39, 0.47, 0.15] }),
  battery: () => kit().case(0.5, 0.72, 0.17).box(0.504, 0.006, 0.166, 0, 0.16, 0.088, GREY).flat(0.012, 0.2, 0.18, 0.22, 0.1725, rgb(0x46c46a), { glow: rgb(0x46c46a, 0.7) }).thing([0, 0, 0.09], { size: [0.53, 0.75, 0.17] }),
  motor: () => kit().box(0.36, 0.02, 0.24, 0, 0.01, 0, DARK).box(0.34, 0.05, 0.05, 0, 0.045, 0.08, MID).box(0.34, 0.05, 0.05, 0, 0.045, -0.08, MID).rod(0.12, 0.12, 0.34, 0, 0.17, 0, rgb(0x4f6f8f), { rz: Math.PI / 2 }).rod(0.1, 0.1, 0.42, 0, 0.17, 0, MID, { rz: Math.PI / 2 }).rod(0.016, 0.016, 0.6, 0, 0.17, 0, STEEL, { rz: Math.PI / 2 }).box(0.12, 0.06, 0.1, 0, 0.3, 0, NONE, { is: 'mark' }).thing([0, 0.16, 0], { size: [0.42, 0.32, 0.26] }),
  'heat-pump': () => {
    const k = kit().box(0.9, 0.03, 0.05, 0, 0.05, 0, DARK, { ry: 0 }).box(0.95, 0.02, 0.36, 0, 0.075, 0, NONE, { is: 'mark' }).box(0.95, 0.72, 0.34, 0, 0.445, 0, PALE).disc(0.285, 0.012, -0.14, 0.45, 0.172, DARK).flat(0.004, 0.7, 0.18, 0.445, 0.1715, GREY)
    for (const r of [0.24, 0.17, 0.1]) k.shape(new THREE.TorusGeometry(r, 0.005, 5, 28).translate(-0.14, 0.45, 0.182), GREY)
    return k.disc(0.045, 0.016, -0.14, 0.45, 0.182, GREY).thing([0, 0.42, 0], { size: [0.95, 0.8, 0.36] })
  },
  ufh: () => {
    // laid in the floor: only its circuit's colour shows where it runs
    const k = kit()
    for (const z of spread(7, 0.11)) k.box(1, 0.004, 0.012, 0, 0.02, z, NONE, { is: 'mark' })
    for (let i = 0; i < 6; i++) k.box(0.012, 0.004, 0.122, i % 2 ? -0.5 : 0.5, 0.02, (i - 2.5) * 0.11, NONE, { is: 'mark' })
    return k.thing([0, 0.03, 0], { size: [1.05, 0.06, 0.75] })
  },
}
const puckKit = () => kit().rod(0.058, 0.058, 0.006, 0, -0.003, 0, NONE, { is: 'mark' })

/** Columns, posts and pedestals that stand out of doors, with their feet on the ground. `t` is how tall. */
const POSTS: Record<string, (t: number) => Kit> = {
  'lamp-post': (t) =>
    kit()
      .rod(0.09, 0.05, t, 0, t / 2, 0, MID)
      // the door in the base is where it is wired: the circuit's colour
      .box(0.2, 0.5, 0.2, 0, 0.55, 0, NONE, { is: 'mark' })
      .box(1.0, 0.06, 0.08, 0.5, t, 0, MID)
      .box(0.55, 0.1, 0.24, 0.95, t - 0.02, 0, DARK)
      .box(0.45, 0.03, 0.18, 0.95, t - 0.085, 0, LAMP, shine()),
  'flood-mast': (t) => {
    const k = kit().rod(0.13, 0.08, t, 0, t / 2, 0, MID).box(0.26, 0.6, 0.26, 0, 0.6, 0, NONE, { is: 'mark' }).box(1.6, 0.08, 0.08, 0, t, 0, MID)
    for (const x of [-0.6, 0, 0.6]) k.box(0.42, 0.3, 0.12, x, t - 0.22, 0.1, DARK).box(0.36, 0.24, 0.02, x, t - 0.22, 0.17, LAMP, shine())
    return k
  },
  'bollard-light': (t) => kit().rod(0.09, 0.09, t * 0.78, 0, t * 0.39, 0, DARK).rod(0.085, 0.085, t * 0.16, 0, t * 0.86, 0, LAMP, shine()).rod(0.092, 0.092, t * 0.06, 0, t * 0.97, 0, DARK).rod(0.1, 0.1, t * 0.05, 0, t * 0.965, 0, NONE, { is: 'mark' }),
  'cctv-column': (t) => kit().rod(0.08, 0.05, t, 0, t / 2, 0, MID).box(0.18, 0.4, 0.18, 0, 0.5, 0, NONE, { is: 'mark' }).box(0.32, 0.12, 0.12, 0.2, t - 0.05, 0, PALE).box(0.02, 0.08, 0.08, 0.365, t - 0.05, 0, BLACK),
  'sign-light': (t) => kit().rod(0.04, 0.04, t - 0.8, -0.4, t / 2 - 0.4, 0, MID).rod(0.04, 0.04, t - 0.8, 0.4, t / 2 - 0.4, 0, MID).box(1.0, 0.75, 0.08, 0, t - 0.45, 0, LAMP, shine()).box(1.06, 0.06, 0.1, 0, t - 0.04, 0, NONE, { is: 'mark' }),
  'ev-post': (t) => kit().box(0.3, t, 0.2, 0, t / 2, 0, DARK).box(0.24, 0.34, 0.01, 0, t * 0.72, 0.102, GLASS).box(0.16, 0.012, 0.012, 0, t * 0.72 + 0.12, 0.106, rgb(0x46c46a), { is: 'lamp', glow: rgb(0x46c46a, 0.9) }).disc(0.05, 0.04, 0, t * 0.42, 0.11, BLACK).box(0.32, 0.05, 0.22, 0, t + 0.02, 0, NONE, { is: 'mark' }),
  'gate-motor': (t) =>
    kit()
      .box(0.35, t, 0.35, 0, t / 2, 0, PALE)
      .box(0.37, 0.12, 0.37, 0, t * 0.6, 0, NONE, { is: 'mark' })
      // the arm of a barrier, lying across the way
      .box(3.2, 0.09, 0.07, 1.75, t - 0.12, 0, WHITE)
      .box(0.5, 0.1, 0.08, 3.1, t - 0.12, 0, RED)
      .box(0.5, 0.1, 0.08, 1.6, t - 0.12, 0, RED),
  // a spike in the ground with a small lamp on it, tipped up a little
  'spike-light': (t) => kit().rod(0.012, 0.012, t * 0.7, 0, t * 0.35, 0, DARK).rod(0.035, 0.05, 0.11, 0, t * 0.78, 0.02, DARK, { rx: 0.7 }).rod(0.046, 0.046, 0.012, 0, t * 0.78 + 0.045, 0.058, LAMP, { ...shine(), rx: 0.7 }).rod(0.02, 0.02, 0.03, 0, 0.05, 0, NONE, { is: 'mark' }),
  'post-lantern': (t) =>
    kit()
      .rod(0.045, 0.035, t - 0.35, 0, (t - 0.35) / 2, 0, BLACK)
      .box(0.12, 0.3, 0.12, 0, 0.35, 0, NONE, { is: 'mark' })
      // the lantern: a lit glass box under a cap
      .box(0.2, 0.26, 0.2, 0, t - 0.2, 0, LAMP, shine())
      .box(0.26, 0.03, 0.26, 0, t - 0.34, 0, BLACK)
      .shape(new THREE.ConeGeometry(0.2, 0.14, 4).rotateY(Math.PI / 4).translate(0, t, 0), BLACK),
  // let in flush: a steel ring with the lamp in the middle of it
  'deck-light': () => kit().rod(0.06, 0.06, 0.004, 0, 0.002, 0, NONE, { is: 'mark' }).rod(0.045, 0.045, 0.012, 0, 0.006, 0, MID).rod(0.032, 0.032, 0.016, 0, 0.009, 0, LAMP, shine()),
  'pond-pump': (t) => kit().box(0.22, t * 0.7, 0.16, 0, t * 0.35, 0, DARK).rod(0.02, 0.02, t, 0.06, t / 2, 0, MID).box(0.1, 0.05, 0.1, 0, t * 0.72, 0, NONE, { is: 'mark' }),
  pump: (t) => kit().rod(0.6, 0.6, 0.08, 0, 0.04, 0, MID).rod(0.5, 0.5, 0.012, 0, 0.084, 0, GREY).box(0.5, t, 0.3, 0.9, t / 2, 0, rgb(0x5f7364)).box(0.52, 0.06, 0.32, 0.9, t * 0.8, 0, NONE, { is: 'mark' }),
  // the rod in its pit, with the lid off
  'earth-rod': (t) => kit().box(0.26, 0.05, 0.26, 0, 0.025, 0, GREY).box(0.2, 0.012, 0.2, 0, 0.051, 0, DARK).rod(0.01, 0.01, t + 0.06, 0, t / 2 + 0.03, 0, COPPER).box(0.06, 0.03, 0.03, 0, t * 0.8, 0, NONE, { is: 'mark' }),
  'hook-up': (t) => kit().box(0.26, t, 0.26, 0, t / 2, 0, rgb(0x5f7364)).rod(0.034, 0.036, 0.05, 0, t * 0.66, 0.145, rgb(0x2f6fc4), { rx: 1.25 }).box(0.27, 0.05, 0.27, 0, t * 0.86, 0, NONE, { is: 'mark' }).box(0.29, 0.03, 0.29, 0, t + 0.012, 0, DARK),
}
/** A pedestal: what stands out of doors and has no shape of its own. */
const pedestal = (t: number) => kit().box(0.26, t, 0.26, 0, t / 2, 0, MID).box(0.2, Math.min(0.2, t * 0.4), 0.012, 0, t * 0.7, 0.135, NONE, { is: 'mark' })

const made = new Map<string, Thing>()
const once = (key: string, make: () => Thing): Thing => {
  let t = made.get(key)
  if (!t) made.set(key, (t = make()))
  return t
}

/** The shape of a kind of item, or of the one it is said to be like, or else something plain that suits where it is fixed. */
export function thingOf(kind: string, h = 1): Thing {
  const def = POINT_KIND[kind]
  const own = [kind, def?.like].find((k): k is string => !!k && (def?.tall ? k in POSTS : k in SHAPES))
  if (def?.tall) {
    const tall = def.tall
    return once(`${own ?? 'pedestal'}/${tall}`, () => (POSTS[own ?? ''] ?? pedestal)(tall).thing([0, Math.min(1.2, tall * 0.6), 0], { size: [0.3, tall + 0.1, 0.3], lamp: [0, tall * (tall > 1.5 ? 0.96 : 0.86), 0] }))
  }
  if (own) {
    // only what reaches down to the floor is different for being fixed higher
    const at = own === 'hob' || own === 'immersion' ? Math.round(h * 100) / 100 : 1
    return once(`${own}/${at}`, () => SHAPES[own](at))
  }
  const lit = def?.group === 'Lighting'
  if (def?.mount === 'ceiling') return once(lit ? '?lamp' : '?ceiling', () => (lit ? SHAPES.downlight(1) : puck((k) => k.rod(0.06, 0.065, 0.04, 0, -0.022, 0, WHITE), 0.081)))
  if (def?.mount === 'floor') return once('?floor', () => kit().box(0.35, 0.3, 0.3, 0, 0.15, 0, PALE).box(0.37, 0.05, 0.32, 0, 0.2, 0, NONE, { is: 'mark' }).thing([0, 0.15, 0], { size: [0.35, 0.3, 0.3] }))
  if (def?.control) return once('?switch', () => switches(1))
  if (lit) return once('?wall-light', () => SHAPES['wall-light'](1))
  const big = def?.group === 'Equipment'
  return once(big ? '?case' : '?plate', () => (big ? kit().case(0.24, 0.36, 0.1).flat(0.1, 0.03, 0, 0.1, 0.1025, GREY).thing([0, 0, 0.05], { size: [0.27, 0.39, 0.1] }) : kit().plate().thing([0, 0, 0.006])))
}

/** Whether a kind has a shape of its own, or has one lent to it. */
export const hasShape = (kind: string): boolean => {
  const def = POINT_KIND[kind]
  const from = def?.tall ? POSTS : SHAPES
  return kind in from || (!!def?.like && def.like in from)
}

/** Across a board, the room each way takes up. */
const WAY = 0.018

/**
 * A consumer unit or a distribution board: its case, and behind the flap a main switch and a breaker for each circuit,
 * with a dab of that circuit's colour under it. `ways` says which of the ways have a circuit on them.
 */
export function boardThing(b: Pick<Board, 'kind' | 'ways' | 'phases'>, ways: boolean[]): Thing {
  const n = Math.max(1, Math.min(36, b.ways))
  if (b.kind === 'meter')
    // the supplier's own: the meter with its window, and the fuse it comes in through
    return once('board/meter', () =>
      kit()
        .box(0.3, 0.44, 0.012, 0, 0, 0.006, rgb(0xd8cfbd))
        .box(0.15, 0.2, 0.07, 0, 0.09, 0.046, WHITE)
        .flat(0.1, 0.05, 0, 0.135, 0.0815, GLASS)
        .flat(0.074, 0.028, 0, 0.135, 0.082, rgb(0xb9cbb4), { glow: rgb(0x9fb59a, 0.25) })
        .flat(0.008, 0.008, 0.05, 0.075, 0.0815, RED)
        .box(0.152, 0.05, 0.074, 0, 0.0, 0.047, PALE)
        .box(0.1, 0.12, 0.08, 0, -0.13, 0.05, DARK)
        .flat(0.05, 0.03, 0, -0.12, 0.0905, GREY)
        .thing([0, 0, 0.05], { size: [0.3, 0.44, 0.09] }),
    )
  if (b.kind === 'isolator')
    return once('board/isolator', () => kit().box(0.17, 0.23, 0.1, 0, 0, 0.052, GREY).box(0.096, 0.096, 0.006, 0, 0.012, 0.105, rgb(0xe2bb2f)).disc(0.036, 0.018, 0, 0.012, 0.117, RED).box(0.02, 0.08, 0.018, 0, 0.012, 0.132, RED).thing([0, 0, 0.055], { size: [0.17, 0.23, 0.13] }))
  if (b.kind === 'switch-fuse')
    // a steel case with a door, worked by a handle on the side of it
    return once('board/switch-fuse', () => kit().box(0.28, 0.38, 0.14, 0, 0, 0.072, GREY).box(0.25, 0.35, 0.006, 0, 0, 0.144, STEEL).flat(0.1, 0.045, 0, 0.1, 0.1475, WHITE).box(0.02, 0.03, 0.03, 0.15, 0, 0.09, MID).box(0.018, 0.13, 0.022, 0.166, 0.05, 0.09, RED).thing([0, 0, 0.075], { size: [0.3, 0.38, 0.15] }))
  const key = `board/${b.kind}/${b.phases}/${n}/${ways.slice(0, n).map(Number).join('')}`
  return once(key, () => {
    if (b.kind === 'feeder-pillar') {
      // a cabinet standing on a plinth out of doors
      const k = kit().box(0.9, 0.12, 0.45, 0, 0.06, 0, GREY).box(0.8, 1.05, 0.35, 0, 0.645, 0, rgb(0x5d6b5f)).box(0.84, 0.04, 0.4, 0, 1.18, 0, rgb(0x536055)).flat(0.012, 0.95, 0, 0.645, 0.176, rgb(0x2a322c)).box(0.02, 0.1, 0.02, 0.05, 0.68, 0.182, STEEL)
      return k.flat(0.16, 0.14, -0.2, 0.9, 0.1765, rgb(0xf2c300), { glow: rgb(0x6b5600, 0.6) }).thing([0, 0.65, 0], { size: [0.9, 1.2, 0.45] })
    }
    if (b.phases === 3) {
      // on three phases it is a taller case, with the ways down either side of the middle
      const rows = Math.ceil(n / 2)
      const [w, h] = [0.42, 0.24 + rows * 0.056]
      const top = h / 2 - 0.13
      const k = kit().box(w + 0.006, h + 0.006, 0.006, 0, 0, 0.003, GREY).box(w, h, 0.12, 0, 0, 0.062, WHITE).flat(w - 0.08, h - 0.07, 0, 0, 0.1225, MID).flat(w - 0.086, h - 0.076, 0, 0, 0.1227, rgb(0x59636f))
      k.box(0.13, 0.062, 0.016, 0, h / 2 - 0.076, 0.129, WHITE).box(0.05, 0.026, 0.014, 0, h / 2 - 0.076, 0.141, RED)
      ways.slice(0, n).forEach((there, i) => {
        const side = i % 2 ? 1 : -1
        const y = top - Math.floor(i / 2) * 0.056 - 0.02
        if (!there) return void k.flat(0.13, 0.052, side * 0.074, y, 0.123, WHITE)
        k.box(0.13, 0.052, 0.012, side * 0.074, y, 0.128, WHITE).box(0.02, 0.036, 0.012, side * 0.03, y, 0.139, DARK).flat(0.014, 0.04, side * 0.112, y, 0.1345, NONE, { is: 'mark', way: i })
      })
      return k.thing([0, 0, 0.06], { size: [w, h, 0.125] })
    }
    const w = Math.min(0.9, 0.16 + b.ways * 0.019)
    const k = kit().box(w + 0.006, 0.266, 0.006, 0, 0, 0.003, GREY).box(w, 0.26, 0.105, 0, 0, 0.054, WHITE).flat(w - 0.04, 0.115, 0, 0.012, 0.107, MID).flat(w - 0.046, 0.109, 0, 0.012, 0.1072, rgb(0x59636f))
    const each = Math.min(WAY, (w - 0.09) / (n + 2))
    const from = (-(n + 2) * each) / 2
    // the main switch, and then the breakers in a row
    k.box(each * 2 - 0.002, 0.085, 0.014, from + each, 0.012, 0.113, WHITE).box(each * 1.3, 0.026, 0.012, from + each, 0.018, 0.124, RED)
    ways.slice(0, n).forEach((there, i) => {
      const x = from + each * (i + 2.5)
      if (!there) return void k.flat(each - 0.0015, 0.08, x, 0.012, 0.1075, WHITE)
      k.box(each - 0.0025, 0.08, 0.012, x, 0.012, 0.112, WHITE).box(each * 0.5, 0.02, 0.011, x, 0.018, 0.122, DARK).flat(each * 0.72, 0.012, x, -0.017, 0.1183, NONE, { is: 'mark', way: i })
    })
    return k.flat(w * 0.3, 0.008, 0, -0.09, 0.107, PALE).thing([0, 0, 0.055], { size: [w, 0.26, 0.11] })
  })
}

/**
 * What kind of thing a record on the asset register is by what it is called, where its type does not say: by whole words, since there is
 * a range in an orange chair and a rack in a tracker. The first that fits. What has a word in common with something and is nothing like it
 * comes before that, and is a plain box.
 */
const KNOWN: [RegExp, string][] = [
  [/\b(hair|hand) ?-?dr[iy]er|\b(pressure|jet|power) washer|\bmicrowave|\b(slow|rice|egg) cooker|\b(fish|toilet|septic) tank|\bmetal detector|\b(smoke|fog|coffee) machine|\b(coffee|bean|pepper|trouser|garlic|flower) (grinder|press)|\b(shoe|coat|bike|cycle|wine|plate|hat|towel|magazine|spice|dish) rack|\bbattery charger/i, 'plain'],
  [/\b(dish|glass) ?-?washer/i, 'dishwasher'],
  [/\bwashers?\b|\bwashing machine|\bwasher-dryer|\btumble\b|\bdr[iy]ers?\b/i, 'washer'],
  [/\b(air|evaporative) cooler/i, 'air'],
  [/\bfridges?\b|\bfreezers?\b|\brefrigerat|\bcoolers?\b|\bchillers?\b/i, 'fridge'],
  [/\bovens?\b|\bcookers?\b|\brange\b|\bhobs?\b/i, 'cooker'],
  [/\bdrills?\b|\blathes?\b|\bsaws?\b|\bpress\b|\bgrinders?\b/i, 'drill'],
  [/\bboilers?\b|\bcombi\b/i, 'boiler'],
  [/\bsmoke\b|\bheat (alarm|detector)|\bdetectors?\b/i, 'alarm'],
  [/\bfire\b.*\bpanel|\bpanel\b.*\bfire\b/i, 'fire'],
  [/\bev\b|\bcharge ?-?points?\b|\b(car|vehicle|wall) charger/i, 'ev'],
  [/\bcompressors?\b/i, 'compressor'],
  [/\bheat ?-?pumps?\b|\bcondens(er|ing)\b/i, 'outdoor'],
  [/\bcylinders?\b|\btanks?\b|\bvessels?\b/i, 'cylinder'],
  [/\binverters?\b|\bbatter(y|ies)\b|\bsolar\b|\bpv\b/i, 'inverter'],
  [/\b(server|comms|data|network|patch|switch|equipment) (rack|cabinet)|^racks?\b( \w+)?$|\bservers?\b|\bcomms\b|\bswitchboards?\b|\bcontrol cabinet/i, 'cabinet'],
  [/\bgenerators?\b|\bgen ?set\b/i, 'generator'],
  [/\bextract(ors?|ion)?\b|\bahu\b|\bair handling|\bventilat|\bfans?\b/i, 'air'],
]
const KINDS: Record<string, string> = {
  'feeder-pillar': 'pillar',
  substation: 'kiosk',
  'meter-kiosk': 'kiosk',
  'draw-pit': 'pit',
  'earth-pit': 'pit',
  'ev-post': 'ev',
  generator: 'generator',
  'distribution-board': 'panel',
  'fire-panel': 'fire',
  'fire-extinguisher': 'extinguisher',
  'fire-blanket': 'blanket',
  'emergency-pack': 'panel',
  'access-panel': 'panel',
  ahu: 'air',
  boiler: 'boiler',
  'heat-pump': 'outdoor',
  inverter: 'inverter',
  'comms-rack': 'cabinet',
  'ev-point': 'ev',
  alarm: 'alarm',
}
export function assetLooks(a: Pick<Asset, 'kind' | 'name' | 'category' | 'ht'>): string {
  const post = a.kind && { 'lighting-column': 'lamp-post', 'floodlight-mast': 'flood-mast', 'illuminated-sign': 'sign-light', 'bollard-light': 'bollard-light', 'cctv-column': 'cctv-column', gate: 'gate-motor', 'hook-up': 'hook-up', 'pump-station': 'pump' }[a.kind]
  if (post) return post
  if (a.kind && KINDS[a.kind]) return KINDS[a.kind]
  const said = KNOWN.find(([say]) => say.test(a.name))?.[1]
  if (said) return said
  return { distribution: 'panel', fire: 'panel', emergency: 'panel', hvac: 'air', plant: 'machine', ev: 'ev', renewables: 'inverter', security: 'panel', it: 'cabinet', lighting: 'plain', appliance: 'plain', other: 'plain' }[a.category] ?? 'plain'
}

/**
 * Something on the asset register, to its own size: from its foot up, looking along z. The colour of the kind of
 * asset it is goes on as a line round its foot, and the rest is as it would be in life.
 */
export function assetThing(a: Pick<Asset, 'kind' | 'name' | 'category' | 'w' | 'd' | 'ht'>): Thing {
  const looks = assetLooks(a)
  const [w, h, d] = [Math.max(0.02, a.w), Math.max(0.02, a.ht), Math.max(0.02, a.d)]
  return once(`asset/${looks}/${w}/${h}/${d}`, () => {
    const mid: At = [0, h / 2, 0]
    const size: At = [w, h, d]
    if (looks in POSTS) return POSTS[looks](h).thing(mid, { size })
    const z = d / 2
    const least = Math.min(w, h)
    const k = kit()
    const line = Math.min(0.035, h * 0.12)
    if (looks !== 'pit' && looks !== 'alarm') k.box(w + 0.012, line, d + 0.012, 0, line / 2, 0, NONE, { is: 'mark' })
    const body = (tone: Rgb) => k.box(w, h, d, 0, h / 2, 0, tone)
    const louvres = (x: number, y: number, wide: number, tall: number, at: number, tone = MID) => {
      const n = Math.max(3, Math.round(tall / 0.05))
      for (let i = 0; i < n; i++) k.flat(wide, (tall / n) * 0.45, x, y - tall / 2 + (tall * (i + 0.5)) / n, at, tone)
    }
    const grille = (r: number, x: number, y: number) => {
      k.disc(r, 0.01, x, y, z + 0.002, DARK)
      for (const t of [0.85, 0.6, 0.35]) k.shape(new THREE.TorusGeometry(r * t, Math.max(0.003, r * 0.02), 5, 28).translate(x, y, z + 0.01), GREY)
    }
    switch (looks) {
      case 'washer':
      case 'dishwasher':
        body(WHITE).flat(w * 0.94, h * 0.13, 0, h * 0.91, z + 0.001, PALE).flat(w * 0.2, h * 0.05, w * 0.05, h * 0.91, z + 0.002, GLASS).disc(least * 0.045, 0.02, w * 0.33, h * 0.91, z + 0.01, STEEL)
        if (looks === 'dishwasher') k.flat(w * 0.9, 0.004, 0, h * 0.8, z + 0.002, GREY)
        else k.disc(least * 0.31, 0.02, 0, h * 0.46, z + 0.006, STEEL).disc(least * 0.245, 0.024, 0, h * 0.46, z + 0.008, GLASS)
        break
      case 'fridge':
        body(PALE).flat(w, 0.008, 0, h * 0.38, z + 0.002, MID).box(0.018, h * 0.24, 0.025, w * 0.38, h * 0.58, z + 0.014, STEEL).box(0.018, h * 0.14, 0.025, w * 0.38, h * 0.27, z + 0.014, STEEL)
        break
      case 'cooker': {
        body(PALE).box(w * 0.96, 0.012, d * 0.9, 0, h + 0.006, 0, BLACK).flat(w * 0.94, h * 0.1, 0, h * 0.92, z + 0.002, DARK).flat(w * 0.82, h * 0.42, 0, h * 0.5, z + 0.002, GLASS).rod(0.009, 0.009, w * 0.76, 0, h * 0.77, z + 0.03, STEEL, { rz: Math.PI / 2 })
        for (const x of spread(5, w * 0.17)) k.disc(0.016, 0.014, x, h * 0.92, z + 0.01, STEEL)
        break
      }
      case 'boiler':
        body(WHITE).flat(w * 0.84, h * 0.1, 0, h * 0.11, z + 0.002, DARK).disc(0.014, 0.01, -w * 0.2, h * 0.11, z + 0.006, PALE).disc(0.014, 0.01, w * 0.2, h * 0.11, z + 0.006, PALE).flat(w * 0.14, h * 0.035, 0, h * 0.11, z + 0.003, rgb(0x9fd0ea), { glow: rgb(0x9fd0ea, 0.3) })
        break
      case 'alarm':
        k.rod(least * 0.5, least * 0.5, Math.min(h, 0.05), 0, h - Math.min(h, 0.05) / 2, 0, WHITE).rod(least * 0.56, least * 0.56, 0.006, 0, h - 0.003, 0, NONE, { is: 'mark' })
        break
      case 'ev':
        body(DARK).flat(w * 0.8, h * 0.55, 0, h * 0.62, z + 0.002, GLASS).disc(least * 0.12, 0.008, 0, h * 0.7, z + 0.006, rgb(0x46c46a), { glow: rgb(0x46c46a, 0.7) }).disc(least * 0.16, 0.05, 0, h * 0.24, z + 0.02, BLACK)
        break
      case 'compressor': {
        // the receiver lying on its feet, with the pump on top of it
        const r = Math.min(d * 0.46, h * 0.32)
        k.rod(r, r, w * 0.92, 0, h * 0.42, 0, rgb(0x3f6f9e), { rz: Math.PI / 2 }).rod(r * 0.7, r * 0.7, w, 0, h * 0.42, 0, rgb(0x386491), { rz: Math.PI / 2 })
        for (const x of [-1, 1]) k.box(0.05, h * 0.2, d * 0.7, x * w * 0.32, h * 0.1, 0, DARK)
        k.box(w * 0.34, h * 0.24, d * 0.6, -w * 0.16, h * 0.84, 0, MID).disc(h * 0.17, 0.04, -w * 0.16, h * 0.84, d * 0.34, DARK).rod(d * 0.2, d * 0.2, w * 0.26, w * 0.2, h * 0.84, 0, DARK, { rz: Math.PI / 2 })
        break
      }
      case 'cylinder': {
        const r = Math.min(w, d) / 2
        k.rod(r, r, h * 0.92, 0, h * 0.46, 0, rgb(0xe3e7e4)).rod(r, r * 0.45, h * 0.08, 0, h * 0.96, 0, rgb(0xd3d9d5)).disc(r * 0.24, 0.04, 0, h * 0.35, r + 0.01, DARK)
        break
      }
      case 'air':
        if (w > h * 1.05 || h < 0.7) {
          body(STEEL).flat(0.006, h * 0.94, w * 0.18, h / 2, z + 0.002, MID)
          louvres(-w * 0.18, h * 0.5, w * 0.52, h * 0.66, z + 0.002)
          k.box(0.02, h * 0.16, 0.02, w * 0.26, h * 0.5, z + 0.012, DARK)
        } else {
          body(STEEL)
          grille(least * 0.36, 0, h * 0.6)
        }
        break
      case 'outdoor':
        body(PALE)
        grille(Math.min(least * 0.4, w * 0.3), -w * 0.14, h * 0.52)
        break
      case 'inverter':
        body(PALE).flat(w * 0.98, h * 0.22, 0, h * 0.76, z + 0.002, DARK).flat(w * 0.2, h * 0.08, 0, h * 0.76, z + 0.003, rgb(0x9fd0ea), { glow: rgb(0x9fd0ea, 0.3) }).flat(0.01, 0.01, w * 0.26, h * 0.76, z + 0.003, rgb(0x46c46a), { glow: rgb(0x46c46a, 0.8) })
        break
      case 'cabinet':
        body(DARK).flat(w * 0.86, h * 0.9, 0, h * 0.51, z + 0.002, GLASS).box(0.016, h * 0.09, 0.02, w * 0.4, h * 0.52, z + 0.012, STEEL)
        for (let i = 1; i < Math.min(9, Math.round(h / 0.18)); i++) k.flat(w * 0.7, 0.03, 0, h * 0.95 - i * 0.18, z + 0.003, MID)
        break
      case 'panel':
        body(PALE).flat(w * 0.92, h * 0.92, 0, h * 0.5, z + 0.001, GREY).flat(w * 0.9, h * 0.9, 0, h * 0.5, z + 0.002, PALE).disc(Math.min(0.014, least * 0.06), 0.012, w * 0.37, h * 0.5, z + 0.008, DARK)
        break
      case 'fire':
        body(PALE).flat(w * 0.86, h * 0.44, 0, h * 0.66, z + 0.002, RED).flat(w * 0.3, h * 0.18, -w * 0.18, h * 0.66, z + 0.003, GLASS).flat(w * 0.03, h * 0.18, w * 0.14, h * 0.66, z + 0.003, rgb(0xf0c64a), { glow: rgb(0xf0c64a, 0.3) })
        break
      case 'extinguisher': {
        // the bottle, its handle, and the hose down one side
        const r = Math.min(w, d) * 0.4
        k.rod(r, r, h * 0.72, 0, h * 0.36, 0, RED).rod(r, r * 0.35, h * 0.1, 0, h * 0.77, 0, RED).rod(r * 1.02, r * 1.02, h * 0.12, 0, h * 0.42, 0, PALE)
        k.rod(r * 0.3, r * 0.3, h * 0.06, 0, h * 0.85, 0, BLACK).box(w * 0.14, h * 0.03, d * 0.7, 0, h * 0.94, d * 0.08, BLACK).rod(r * 0.14, r * 0.14, h * 0.6, r * 1.1, h * 0.5, 0, BLACK)
        break
      }
      case 'blanket':
        body(RED).flat(w * 0.76, h * 0.34, 0, h * 0.66, z + 0.002, WHITE)
        for (const x of [-1, 1]) k.box(w * 0.12, h * 0.2, 0.006, x * w * 0.2, h * 0.1, z + 0.004, BLACK)
        break
      case 'pillar':
        k.box(w, h * 0.9, d, 0, h * 0.55, 0, rgb(0x5d6b5f)).box(w * 1.06, h * 0.1, d * 1.15, 0, h * 0.05, 0, GREY).flat(0.012, h * 0.8, 0, h * 0.55, z + 0.002, rgb(0x2a322c)).flat(0.16, 0.14, -w * 0.25, h * 0.75, z + 0.003, rgb(0xf2c300), { glow: rgb(0x6b5600, 0.6) })
        break
      case 'kiosk':
        k.box(w, h * 0.94, d, 0, h * 0.47, 0, rgb(0x6f7f6d)).box(w * 1.06, h * 0.06, d * 1.08, 0, h * 0.97, 0, rgb(0x5a6758)).flat(0.014, h * 0.8, 0, h * 0.47, z + 0.002, rgb(0x384336))
        for (const x of [-1, 1]) louvres(x * w * 0.24, h * 0.2, w * 0.32, h * 0.16, z + 0.003, rgb(0x4b584a))
        k.flat(0.2, 0.17, -w * 0.24, h * 0.66, z + 0.003, rgb(0xf2c300), { glow: rgb(0x6b5600, 0.6) })
        break
      case 'generator':
        body(rgb(0x5f7a5a)).flat(0.008, h * 0.9, 0, h * 0.5, z + 0.002, DARK).rod(0.04, 0.04, 0.3, w * 0.36, h + 0.12, 0, MID)
        louvres(-w * 0.28, h * 0.5, w * 0.34, h * 0.55, z + 0.002, DARK)
        break
      case 'pit':
        k.box(w + 0.08, Math.max(0.02, h * 0.7), d + 0.08, 0, Math.max(0.01, h * 0.35), 0, GREY).box(w, 0.012, d, 0, Math.max(0.02, h * 0.7) + 0.006, 0, MID).box(w * 0.9, 0.004, 0.02, 0, Math.max(0.02, h * 0.7) + 0.014, 0, DARK).box(0.03, 0.006, 0.06, w * 0.4, Math.max(0.02, h * 0.7) + 0.013, 0, NONE, { is: 'mark' })
        break
      case 'drill':
        // a base, a column, the head and its table
        k.box(w * 0.7, h * 0.06, d * 0.9, 0, h * 0.03, 0, DARK).rod(least * 0.08, least * 0.08, h * 0.86, 0, h * 0.46, -d * 0.28, STEEL).box(w * 0.55, h * 0.2, d * 0.85, 0, h * 0.86, 0, rgb(0x3f6f7e)).rod(0.02, 0.03, h * 0.16, 0, h * 0.68, d * 0.16, STEEL).box(w * 0.6, h * 0.03, d * 0.55, 0, h * 0.5, d * 0.1, MID)
        break
      case 'machine':
        k.box(w, h * 0.58, d, 0, h * 0.29, 0, rgb(0x54707f)).box(w * 0.9, h * 0.42, d * 0.72, 0, h * 0.79, -d * 0.1, rgb(0x64808f)).flat(w * 0.34, h * 0.2, -w * 0.2, h * 0.8, d * 0.26 + 0.002, GLASS).flat(w * 0.86, 0.01, 0, h * 0.3, z + 0.002, DARK).disc(0.02, 0.02, w * 0.3, h * 0.8, d * 0.26 + 0.01, RED)
        break
      default:
        body(PALE).flat(w * 0.92, 0.006, 0, h * 0.72, z + 0.002, GREY).box(w * 0.98, 0.006, d * 0.98, 0, h + 0.002, 0, WHITE)
    }
    return k.thing(mid, { size })
  })
}
