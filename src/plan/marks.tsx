// How each kind of item is drawn on a plan, and where the drawing stands. The conventions are those of UK electrical
// layout drawings (BS EN 60617 style), and the drawings are the same everywhere: on the plan, on a wall, in the tray
// and the panels, and on the printed drawings with their key.
//
// Each is drawn in a unit box (about −1.2…1.2) with its wall along the top and the room below it, and turns with the
// wall it is on. Letters never turn: on every wall they are upright. All of it has to read at 20 pixels across, which
// is as small as the plan draws it.

import type { ReactNode } from 'react'
import { closestOnSeg, levelWalls } from '../geom/geom'
import { pointKind } from '../model/catalog'
import type { Way } from '../model/lighting'
import type { Board, Level, Vec2 } from '../model/types'

/** What a symbol is drawn with. */
export interface Ink {
  /** An outline, blank inside: no wall or cable shows through it. */
  open: object
  /** The same with a lighter line, for what is round a drawing. */
  thin: object
  line: object
  fine: object
  solid: object
  /** Solid, with no line round it to make it bigger. */
  dot: object
  /** A line on something solid. */
  onSolid: object
  /** Letters, upright wherever the wall is; `x` and `y` are where the drawing has them. */
  say: (t: string, size: number, x?: number, y?: number, onSolid?: boolean) => ReactNode
  /** What goes round while a fan is running. */
  turning: (what: ReactNode) => ReactNode
  way?: Way
}

interface Mark {
  draw: (i: Ink) => ReactNode
  /** It has a side that goes to the wall. Undefined: it is upright whichever wall it is on, as letters are. */
  turns?: boolean
  /** From its middle to the edge that is against the wall, and to its sides: for what goes on a wall. */
  back?: number
  w?: number
}

type Part = (i: Ink) => ReactNode

const lamp = (i: Ink, r: number, y = 0): ReactNode => {
  const c = r * 0.707
  return (
    <>
      <circle cx={0} cy={y} r={r} {...i.open} />
      <path d={`M ${-c} ${y - c} L ${c} ${y + c} M ${-c} ${y + c} L ${c} ${y - c}`} {...i.line} />
    </>
  )
}

const boxed = (w: number, h: number, inside: Part, round = 0.2): Mark => ({
  w,
  back: h,
  draw: (i) => (
    <>
      <rect x={-w} y={-h} width={w * 2} height={h * 2} rx={round} {...i.open} />
      {inside(i)}
    </>
  ),
})
const ringed = (r: number, inside: Part): Mark => ({
  w: r,
  back: r,
  draw: (i) => (
    <>
      <circle r={r} {...i.open} />
      {inside(i)}
    </>
  ),
})

/** How wide letters come out in the heavy type they are drawn with, for a size of 1. */
const breadth = (t: string) => [...t].reduce((a, c) => a + (/[I/.]/.test(c) ? 0.33 : /[MW]/.test(c) ? 1 : 0.72), 0)
const sizeOf = (t: string) => [1.05, 0.96, 0.82, 0.72][Math.min(4, t.length) - 1]
const widthOf = (t: string) => Math.max(0.78, (breadth(t) * sizeOf(t)) / 2 + 0.24)
/** Letters in a box, as wide as they need. */
const letters = (t: string): Mark => boxed(widthOf(t), 0.72, (i) => i.say(t, sizeOf(t)))
/** A panel that other things are wired back to: the same, filled in. */
const panel = (t: string): Mark => ({
  w: widthOf(t),
  back: 0.72,
  draw: (i) => (
    <>
      <rect x={-widthOf(t)} y={-0.72} width={widthOf(t) * 2} height={1.44} rx={0.2} {...i.solid} />
      {i.say(t, sizeOf(t), 0, 0, true)}
    </>
  ),
})
/** Letters in a ring: what watches for something, and what has a motor. */
const ring = (t: string): Mark => ringed(0.96, (i) => i.say(t, t.length > 2 ? 0.72 : t.length > 1 ? 0.9 : 1.1))

/** Half a disc with its flat side along the wall. */
const cup = (r: number, y: number) => `M ${-r} ${y} A ${r} ${r} 0 0 0 ${r} ${y} Z`
/** A socket: half a disc on the wall, with a stem for each gang. */
const socket = (gangs: 1 | 2, how: 'solid' | 'open', more?: Part): Mark => ({
  turns: true,
  back: 0.75,
  draw: (i) => (
    <>
      <path d={gangs === 2 ? 'M -0.3 0 L -0.3 0.8 M 0.3 0 L 0.3 0.8' : 'M 0 0 L 0 0.8'} {...i.line} />
      <path d={cup(0.82, -0.75)} {...i[how]} />
      {more?.(i)}
    </>
  ),
})

const GANG_ARMS: Record<number, number[]> = { 1: [42], 2: [-42, 42], 3: [-60, 0, 60], 4: [-75, -25, 25, 75] }
const WAY_ARMS: Record<Way, number[]> = { 'one-way': [45], 'two-way': [45, 225], intermediate: [45, 135, 225, 315] }
/** The arm of a switch, `deg` round from straight out into the room, with a tick at its end: turned out to the side it is on, or the same way round on them all. */
const arm = (deg: number, y: number, length: number, same: boolean): string => {
  const a = (deg * Math.PI) / 180
  const [x, z] = [Math.sin(a), Math.cos(a)]
  const tick = same || deg >= 0 ? 0.4 : -0.4
  const at = (px: number, py: number) => `${px.toFixed(3)} ${(y + py).toFixed(3)}`
  return `M ${at(0, 0)} L ${at(x * length, z * length)} L ${at(x * length + z * tick, z * length - x * tick)}`
}
const arms = (list: number[], y: number, length: number, same = false) => list.map((a) => arm(a, y, length, same)).join(' ')

/**
 * A switch: a dot with an arm for each gang. A two-way one has an arm to either side and an intermediate has four,
 * whatever its gangs; how many of those there are is then written by it.
 */
const plate = (gangs: number, more?: Part): Mark => ({
  turns: true,
  back: 0.98,
  draw: (i) => {
    const way = i.way ?? 'one-way'
    const y = way === 'one-way' ? -0.62 : 0
    return (
      <>
        <path d={way === 'one-way' ? arms(GANG_ARMS[gangs], y, 1.05) : arms(WAY_ARMS[way], y, way === 'two-way' ? 1.05 : 0.95, true)} {...i.line} />
        <circle cx={0} cy={y} r={0.32} {...i.solid} />
        {gangs > 1 && way === 'two-way' && i.say(String(gangs), 0.85, -0.6, 0.72)}
        {gangs > 1 && way === 'intermediate' && i.say(String(gangs), 0.75, 0.95, -0.12)}
        {more?.(i)}
      </>
    )
  },
})
/** The ramp a dimmer goes up and down, where the arms leave room for it. */
const RAMP: Record<Way, string> = {
  'one-way': 'M -1.05 0.42 L -0.12 0.42 L -0.12 -0.12 Z',
  'two-way': 'M -1.05 0.95 L -0.15 0.95 L -0.15 0.42 Z',
  intermediate: 'M -1.2 0.34 L -0.64 0.34 L -0.64 -0.04 Z',
}
/** The cord of a switch on the ceiling, with its toggle. */
const cord = (i: Ink, from: number): ReactNode => (
  <>
    <path d={`M 0 ${from} L 0 0.86`} {...i.line} />
    <circle cx={0} cy={1} r={0.16} {...i.solid} />
  </>
)

/** The earth symbol: a stem and three bars, each shorter than the last. */
const earth = (k: number, y: number): string => {
  const bar = (half: number, down: number) => `M ${-half * k} ${y + down * k} L ${half * k} ${y + down * k}`
  return `M 0 ${y - 0.95 * k} L 0 ${y} ${bar(0.62, 0)} ${bar(0.4, 0.36)} ${bar(0.18, 0.72)}`
}
const bell = (i: Ink): ReactNode => (
  <>
    <path d="M -0.8 0.42 Q -0.52 0.16 -0.52 -0.24 A 0.52 0.52 0 0 1 0.52 -0.24 Q 0.52 0.16 0.8 0.42 Z" {...i.solid} />
    <circle cx={0} cy={0.68} r={0.17} {...i.solid} />
  </>
)
/** A camera with its lens to the room. */
const camera = (i: Ink): ReactNode => (
  <>
    <path d="M -0.2 0.1 L 0.2 0.1 L 0.58 0.85 L -0.58 0.85 Z" {...i.open} />
    <rect x={-0.44} y={-0.85} width={0.88} height={1.05} rx={0.14} {...i.solid} />
  </>
)
/** Rings going out from a place over a quarter of a turn, as sound and wireless are shown. */
const waves = (x: number, y: number, deg: number, radii: number[]): string => {
  const at = (r: number, d: number) => `${(x + r * Math.cos((d * Math.PI) / 180)).toFixed(3)} ${(y + r * Math.sin((d * Math.PI) / 180)).toFixed(3)}`
  return radii.map((r) => `M ${at(r, deg - 45)} A ${r} ${r} 0 0 1 ${at(r, deg + 45)}`).join(' ')
}
/** A ceiling fan from below: four blades round the motor, or round the lamp where it has one. */
const ceilingFan = (lit: boolean): Mark => ({
  draw: (i) => (
    <>
      <circle r={1.15} {...i.thin} strokeDasharray="3 2" />
      {i.turning([45, 135, 225, 315].map((a) => <path key={a} d="M 0.12 -0.12 Q 0.62 -0.36 1.0 -0.2 Q 1.08 0 1.0 0.2 Q 0.62 0.1 0.12 0.12 Z" transform={`rotate(${a})`} {...i.thin} />))}
      {lit ? lamp(i, 0.44) : <circle r={0.22} {...i.solid} />}
    </>
  ),
})

const MARKS: Record<string, Mark> = {
  // ── Power ──
  socket1: socket(1, 'solid'),
  socket2: socket(2, 'solid'),
  'socket-usb': socket(2, 'solid', (i) => i.say('U', 0.66, 0, -0.39, true)),
  // left open: it has no switch of its own
  'socket-appliance': socket(1, 'open'),
  'socket-floor': boxed(0.92, 0.92, (i) => (
    <>
      <path d="M 0 0 L 0 0.6" {...i.line} />
      <path d={cup(0.56, -0.46)} {...i.solid} />
    </>
  )),
  // under its cover
  'socket-out': {
    turns: true,
    back: 0.75,
    draw: (i) => (
      <>
        <path d="M -0.3 0.1 L -0.3 0.85 M 0.3 0.1 L 0.3 0.85" {...i.line} />
        <path d={cup(0.95, -0.75)} {...i.open} />
        <path d={cup(0.5, -0.75)} {...i.solid} />
      </>
    ),
  },
  // the pins in it
  commando: socket(1, 'open', (i) => [[-0.42, -0.5], [0.42, -0.5], [0, -0.22]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={0.15} {...i.dot} />)),
  jb: ring('JB'),
  'pull-cord-45': {
    draw: (i) => (
      <>
        {cord(i, 0.4)}
        <circle cx={0} cy={-0.32} r={0.76} {...i.open} />
        {i.say('45', 0.8, 0, -0.32)}
      </>
    ),
  },
  bond: ringed(0.98, (i) => <path d={earth(0.72, 0.02)} {...i.line} />),
  'earth-rod': { draw: (i) => <path d={earth(1.12, 0.06)} {...i.line} /> },

  // ── Lighting ──
  light: { draw: (i) => lamp(i, 0.86) },
  downlight: ringed(0.66, (i) => <circle r={0.27} {...i.dot} />),
  batten: boxed(1.22, 0.34, (i) => <path d="M -1.22 0 L 1.22 0" {...i.line} />, 0.1),
  'panel-light': boxed(0.88, 0.88, (i) => <path d="M 0 -0.88 L 0 0.88 M -0.88 0 L 0.88 0" {...i.line} />, 0.06),
  // one big lamp
  'high-bay': {
    draw: (i) => (
      <>
        {lamp(i, 0.96)}
        <circle r={0.36} {...i.solid} />
      </>
    ),
  },
  // a run with its ends marked, and the lamps along it
  'strip-light': {
    turns: true,
    back: 0.45,
    draw: (i) => (
      <>
        <path d="M -1.2 -0.36 L -1.2 0.36 M 1.2 -0.36 L 1.2 0.36 M -1.2 0 L 1.2 0" {...i.line} />
        {[-0.68, 0, 0.68].map((x) => (
          <circle key={x} cx={x} cy={0} r={0.25} {...i.dot} />
        ))}
      </>
    ),
  },
  // on a bracket from the wall
  'wall-light': {
    turns: true,
    back: 0.95,
    draw: (i) => (
      <>
        <path d="M -0.62 -0.95 L 0.62 -0.95 M 0 -0.95 L 0 -0.4" {...i.line} />
        {lamp(i, 0.68, 0.22)}
      </>
    ),
  },
  // under a cover, as an outdoor socket is
  'outside-light': {
    turns: true,
    back: 0.85,
    draw: (i) => (
      <>
        <path d="M -0.95 -0.85 L -0.95 -0.1 A 0.95 0.95 0 0 0 0.95 -0.1 L 0.95 -0.85 Z" {...i.open} />
        {lamp(i, 0.55, -0.12)}
      </>
    ),
  },
  // a lamp in its reflector, and the beam it throws
  floodlight: {
    turns: true,
    back: 0.95,
    draw: (i) => (
      <>
        <path d="M -0.5 0.25 L -1 1 M 0.5 0.25 L 1 1" {...i.line} />
        <path d="M -0.78 -0.17 A 0.78 0.78 0 0 1 0.78 -0.17 Z" {...i.solid} />
        {lamp(i, 0.5, -0.17)}
      </>
    ),
  },
  bulkhead: { ...boxed(1.1, 0.66, (i) => <path d="M -0.44 -0.44 L 0.44 0.44 M -0.44 0.44 L 0.44 -0.44" {...i.line} />, 0.66), turns: true },
  'ceiling-fan': ceilingFan(false),
  'ceiling-fan-light': ceilingFan(true),
  'emergency-light': boxed(
    0.85,
    0.85,
    (i) => (
      <>
        <path d="M -0.85 -0.85 L 0.85 0.85 M -0.85 0.85 L 0.85 -0.85" {...i.line} />
        <circle r={0.3} {...i.solid} />
      </>
    ),
    0.06,
  ),
  'exit-sign': {
    w: 1.18,
    back: 0.66,
    draw: (i) => (
      <>
        <rect x={-1.18} y={-0.66} width={2.36} height={1.32} rx={0.14} {...i.solid} />
        <path d="M -0.7 0 L 0.66 0 M 0.24 -0.36 L 0.7 0 L 0.24 0.36" {...i.onSolid} />
      </>
    ),
  },

  // ── Control ──
  switch1: plate(1),
  switch2: plate(2),
  switch3: plate(3),
  switch4: plate(4),
  'switch-2way': plate(1),
  'switch-int': plate(1),
  dimmer: plate(1, (i) => <path d={RAMP[i.way ?? 'one-way']} {...i.solid} />),
  'pull-cord': {
    draw: (i) => (
      <>
        <path d={arms(i.way === 'intermediate' ? [60, 120, 240, 300] : i.way === 'two-way' ? [120, 300] : [120], -0.35, 0.98, true)} {...i.line} />
        {cord(i, -0.35)}
        <circle cx={0} cy={-0.35} r={0.32} {...i.solid} />
      </>
    ),
  },
  pir: ring('PIR'),
  photocell: ring('PEC'),
  // a dial
  'fan-control': boxed(0.88, 0.88, (i) => (
    <>
      <path d="M -0.42 0.42 A 0.6 0.6 0 1 1 0.42 0.42" {...i.fine} />
      <path d="M 0 0 L 0.3 -0.3" {...i.line} />
      <circle r={0.16} {...i.solid} />
    </>
  )),
  // a stat, with the warmth of the floor under it
  'ufh-stat': boxed(0.88, 0.88, (i) => (
    <>
      {i.say('T', 0.9, 0, -0.24)}
      <path d="M -0.54 0.48 Q -0.27 0.18 0 0.48 Q 0.27 0.78 0.54 0.48" {...i.fine} />
    </>
  )),
  // a clock
  timer: ringed(0.9, (i) => <path d="M 0 -0.55 L 0 0 L 0.42 0.24" {...i.line} />),

  // ── Fire and safety ──
  smoke: ring('SD'),
  heat: ring('HD'),
  co: ring('CO'),
  // the glass to break
  'call-point': boxed(0.82, 0.82, (i) => <circle r={0.34} {...i.solid} />, 0),
  sounder: ringed(0.98, (i) => <g transform="translate(0 -0.02) scale(0.74)">{bell(i)}</g>),
  'fire-panel': panel('FAP'),

  // ── Data and extra-low voltage ──
  data: { turns: true, back: 0.75, draw: (i) => <path d="M -0.9 -0.75 L 0.9 -0.75 L 0 0.8 Z" {...i.solid} /> },
  speaker: {
    w: 0.95,
    back: 0.85,
    draw: (i) => (
      <>
        <path d="M -0.42 -0.32 L 0.12 -0.8 L 0.12 0.8 L -0.42 0.32 Z" {...i.open} />
        <rect x={-0.95} y={-0.32} width={0.53} height={0.64} rx={0.04} {...i.solid} />
        <path d={waves(0.02, 0, 0, [0.58, 1])} {...i.line} />
      </>
    ),
  },
  'data-cabinet': panel('CAB'),
  cctv: { turns: true, back: 0.85, draw: camera },
  wap: {
    w: 1.1,
    back: 0.95,
    draw: (i) => (
      <>
        <circle cx={0} cy={0.66} r={0.2} {...i.dot} />
        <path d={waves(0, 0.66, -90, [0.62, 1.1, 1.58])} {...i.line} />
      </>
    ),
  },
  doorbell: { w: 0.85, back: 0.85, draw: bell },
  // its keys
  keypad: boxed(0.8, 0.92, (i) => [-0.46, 0, 0.46].flatMap((y) => [-0.4, 0, 0.4].map((x) => <circle key={`${x} ${y}`} cx={x} cy={y} r={0.13} {...i.dot} />))),
  'alarm-panel': panel('ALM'),
  // what it looks over
  'alarm-pir': {
    turns: true,
    back: 0.85,
    draw: (i) => (
      <>
        <path d="M 0 -0.7 L -1.05 0.3 M 0 -0.7 L -0.42 0.8 M 0 -0.7 L 0.42 0.8 M 0 -0.7 L 1.05 0.3" {...i.line} />
        <path d={cup(0.5, -0.85)} {...i.solid} />
      </>
    ),
  },
  'door-contact': ring('DC'),
  'bell-box': boxed(0.95, 0.95, (i) => <g transform="translate(0 0.02) scale(0.78)">{bell(i)}</g>),

  // ── Equipment ──
  extractor: boxed(0.88, 0.88, (i) => i.turning([0, 120, 240].map((a) => <path key={a} d="M 0 0 Q -0.4 -0.3 -0.24 -0.58 Q 0 -0.78 0.24 -0.58 Q 0.2 -0.24 0 0 Z" transform={`rotate(${a})`} {...i.dot} />))),
  // the canopy and its flue
  'cooker-hood': { w: 1.1, back: 0.85, draw: (i) => <path d="M -0.34 -0.85 L 0.34 -0.85 L 0.34 -0.2 L 1.1 0.36 L 1.1 0.78 L -1.1 0.78 L -1.1 0.36 L -0.34 -0.2 Z" {...i.open} /> },
  'hand-dryer': letters('DRY'),
  // four rings
  hob: boxed(0.9, 0.9, (i) => [-0.41, 0.41].flatMap((y) => [-0.41, 0.41].map((x) => <circle key={`${x} ${y}`} cx={x} cy={y} r={0.25} {...i.fine} />)), 0.14),
  // the cable, back and forth under the floor
  ufh: boxed(1, 0.78, (i) => <path d="M -0.66 0.78 L -0.66 -0.2 A 0.22 0.22 0 0 1 -0.22 -0.2 L -0.22 0.2 A 0.22 0.22 0 0 0 0.22 0.2 L 0.22 -0.2 A 0.22 0.22 0 0 1 0.66 -0.2 L 0.66 0.78" {...i.fine} />, 0.14),
  // a row of terminals
  'wiring-centre': boxed(
    1.18,
    0.62,
    (i) => (
      <>
        <path d="M -0.4 -0.62 L -0.4 0.62 M 0.4 -0.62 L 0.4 0.62" {...i.fine} />
        {[-0.79, 0, 0.79].map((x) => (
          <circle key={x} cx={x} cy={0} r={0.17} {...i.dot} />
        ))}
      </>
    ),
    0.1,
  ),
  // a valve in the pipe with its motor on top
  'motor-valve': {
    w: 0.98,
    back: 0.95,
    draw: (i) => (
      <>
        <path d="M 0 0.42 L 0 -0.2" {...i.line} />
        <path d="M -0.98 0 L 0.98 0.84 L 0.98 0 L -0.98 0.84 Z" {...i.open} />
        <circle cx={0} cy={-0.52} r={0.42} {...i.solid} />
      </>
    ),
  },
  // the way it sends the water
  'heating-pump': ringed(0.92, (i) => <path d="M -0.42 -0.56 L 0.66 0 L -0.42 0.56 Z" {...i.solid} />),
  motor: ring('M'),

  // ── Site and garden: a lamp, with what it stands on round it ──
  // the lantern is out on an arm
  'lamp-post': {
    draw: (i) => (
      <>
        <circle r={0.92} {...i.open} />
        {lamp(i, 0.55)}
        <path d="M 0.55 0 L 1.25 0" {...i.line} strokeWidth={3} />
      </>
    ),
  },
  'bollard-light': {
    draw: (i) => (
      <>
        <rect x={-0.9} y={-0.9} width={1.8} height={1.8} rx={0.2} {...i.thin} />
        {lamp(i, 0.56)}
      </>
    ),
  },
  'flood-mast': {
    draw: (i) => (
      <>
        <path d="M 0 0 L -1.15 -0.95 M 0 0 L 1.15 -0.95" {...i.line} />
        <circle cx={0} cy={0.1} r={0.88} {...i.thin} />
        {lamp(i, 0.55, 0.1)}
      </>
    ),
  },
  'cctv-column': {
    draw: (i) => (
      <>
        <circle r={1.1} {...i.thin} />
        <g transform="scale(0.78)">{camera(i)}</g>
      </>
    ),
  },
  'spike-light': {
    draw: (i) => (
      <>
        <path d="M 0 0.1 L 0 1.1 M -0.32 0.76 L 0 1.1 L 0.32 0.76" {...i.line} />
        {lamp(i, 0.6, -0.42)}
      </>
    ),
  },
  'post-lantern': {
    draw: (i) => (
      <>
        <path d="M 0 -1.2 L 1.2 0 L 0 1.2 L -1.2 0 Z" {...i.thin} />
        {lamp(i, 0.6)}
      </>
    ),
  },
  // flush with what it is let into
  'deck-light': {
    draw: (i) => (
      <>
        <circle r={0.85} {...i.thin} strokeDasharray="2.4 2" />
        <circle r={0.34} {...i.solid} />
      </>
    ),
  },
  pump: ring('PS'),
  'pond-pump': ring('PP'),
}

const lettered = new Map<string, Mark>()
/** Whatever has no drawing of its own is its letters in a box. */
export function markOf(kind: string): Mark {
  const drawn = MARKS[kind] ?? lettered.get(kind)
  if (drawn) return drawn
  const made = letters(pointKind(kind).short)
  lettered.set(kind, made)
  return made
}

/** The size of a symbol in metres, for a scale of so many pixels to the metre: life-size, near enough, and never too small to read. */
export const symSize = (k: number) => Math.max(0.14, 10 / k)

const SINGLE = new Set(['socket1', 'socket-appliance', 'fcu', 'fcu-unsw', 'dp-switch', 'cooker-outlet', 'flex-outlet', 'switch1', 'switch2', 'switch3', 'switch-2way', 'switch-int', 'dimmer', 'fan-control', 'fan-isolator', 'thermostat', 'ufh-stat', 'call-point', 'data', 'tv', 'satellite', 'hdmi', 'phone'])
const DOUBLE = new Set(['socket2', 'socket-usb', 'socket-out', 'grid-switch', 'cooker-switch', 'shaver', 'switch4'])
/** How high the plate of an accessory is, metres, and how wide. Nothing: it is not one with a plate. */
export const PLATE = 0.086
export const plateOf = (kind: string): number | undefined => (DOUBLE.has(kind) ? 0.146 : SINGLE.has(kind) ? PLATE : undefined)

/** From this scale on, the items have their names by them. */
export const NAMED_FROM = 78

/** How far round the drawing of an item is turned, degrees, for the way the item faces: on a wall, out into the room. */
export const turnOf = (kind: string, angle: number): number => (pointKind(kind).mount === 'wall' ? (angle * 180) / Math.PI - 90 : 0)

/** From the middle of an upright drawing to its edge, the way `angle` goes. */
const reach = ({ back = 0.9, w = 0.9 }: Mark, angle: number) => Math.abs(Math.cos(angle)) * w + Math.abs(Math.sin(angle)) * back

/** From the middle of an upright drawing to its sides and to its top, for one that is a box or a ring of its own size. */
export function spanOf(kind: string): [number, number] | undefined {
  const m = markOf(kind)
  return m.turns || !m.w || !m.back ? undefined : [m.w, m.back]
}

/** How far out from the face of its wall the middle of a symbol is, in sizes of the symbol: a drawing with a side for the wall is right on it, and letters are kept just clear. */
export function standOff(kind: string, angle: number): number {
  const m = markOf(kind)
  return m.turns ? (m.back ?? 0.9) : reach(m, angle) + 0.14
}

const faces = new WeakMap<object, { level: Level; out: number }>()
/** From where an item is held, inside its wall, out to the face of that wall: metres. Kept until the item or the walls change. */
export function faceOut(level: Level, it: Vec2 & { proud?: number }): number {
  // on a pillar, or on what stands out from a wall, it is known already
  if (it.proud !== undefined) return it.proud
  const was = faces.get(it)
  if (was?.level === level) return was.out
  let out = 0
  for (const w of levelWalls(level)) {
    const { d } = closestOnSeg(it, w.a, w.b)
    if (d < w.thickness / 2 + 0.02) out = Math.max(out, w.thickness / 2 - d)
  }
  faces.set(it, { level, out })
  return out
}

const NOWHERE: Vec2 = { x: 0, y: 0 }
const outBy = (angle: number, far: number): Vec2 => ({ x: Math.cos(angle) * far, y: Math.sin(angle) * far })
/** Where the middle of a symbol of this size goes, metres from where its item is held: against the face of the wall, which is `out` from there. Nothing on the ceiling or the floor is moved. */
export const offWall = (kind: string, angle: number, size: number, out = 0): Vec2 => (pointKind(kind).mount === 'wall' ? outBy(angle, out + size * standOff(kind, angle)) : NOWHERE)
/** The same for a board. A feeder pillar stands on its own, with no wall behind it. */
export const boardOff = (b: { kind?: Board['kind']; angle: number }, size: number, out = 0): Vec2 => (b.kind === 'feeder-pillar' ? NOWHERE : outBy(b.angle, out + size * 0.8))

export interface WordsAt {
  x: number
  y: number
  textAnchor: 'start' | 'middle' | 'end'
  dominantBaseline: 'auto' | 'middle' | 'hanging'
}
/** Words so far out from the middle of a symbol the way it faces, and clear of it: beside it, over it or under it. */
export function wordsOut(angle: number, far: number): WordsAt {
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)]
  if (Math.abs(dx) > 0.5) return { x: dx * far, y: dy * far, textAnchor: dx > 0 ? 'start' : 'end', dominantBaseline: 'middle' }
  return { x: 0, y: dy > 0 ? far : -far, textAnchor: 'middle', dominantBaseline: dy > 0 ? 'hanging' : 'auto' }
}
const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
/** How many places there are for the letter of an item. */
export const sidesOf = (kind: string): number => (pointKind(kind).mount === 'wall' ? 3 : 4)
/**
 * The letter an item is known by with its switches, from the middle of a symbol of this size: out into the room from
 * what is on a wall, and below and beside anything else. Where something is in the way there, `side` is another place:
 * to one side of it or the other along the wall, or at another corner.
 */
export function letterAt(kind: string, angle: number, size: number, side = 0): WordsAt {
  if (pointKind(kind).mount !== 'wall') {
    const [x, y] = CORNERS[side]
    return { x: size * 1.25 * x, y: size * 1.5 * y, textAnchor: x > 0 ? 'start' : 'end', dominantBaseline: y > 0 ? 'auto' : 'hanging' }
  }
  const m = markOf(kind)
  if (!side) return wordsOut(angle, size * ((m.turns ? 1.1 : reach(m, angle)) + 0.3))
  const along = angle + (side === 1 ? Math.PI / 2 : -Math.PI / 2)
  const at = wordsOut(along, size * ((m.turns ? (m.w ?? 0.9) : reach(m, along)) + 0.3))
  // over it or under it, from the wall out
  return at.textAnchor === 'middle' ? { ...at, x: -Math.cos(angle) * size * 0.6, textAnchor: Math.cos(angle) > 0 ? 'start' : 'end' } : at
}
/** Its name: in the same place, or on past a letter of this size, and under what is not on a wall. */
export function nameAt(kind: string, angle: number, size: number, letter = 0): WordsAt {
  if (pointKind(kind).mount !== 'wall') return wordsOut(Math.PI / 2, size * (letter ? 2 : 1.4))
  const at = letterAt(kind, angle, size)
  return { ...at, x: at.x + Math.cos(angle) * letter, y: at.y + Math.sin(angle) * letter }
}
/** The same for the name of a board. */
export const boardWords = (b: { kind?: Board['kind']; angle: number }, size: number): WordsAt => (b.kind === 'feeder-pillar' ? wordsOut(Math.PI / 2, size * 1.5) : wordsOut(b.angle, size * 1.15))
/**
 * The name of a piece of equipment, from the middle of a symbol of this size: under it. Where something is in the way
 * there, `side` is another place: to the right of it, to the left, or over it.
 */
export const equipAt = (size: number, side = 0): WordsAt => wordsOut([Math.PI / 2, 0, Math.PI, -Math.PI / 2][side], size * (side === 1 || side === 2 ? 1.15 : 1.3))
