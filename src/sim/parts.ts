// What each kind of part is: its name, its terminals and where they sit on the
// drawing, and how it starts out. Positions are in grid squares from the middle
// of the part, before it is turned.

import type { Part, PartKind } from './types'

export type PartGroup = 'Supply' | 'Switches' | 'Lamps and loads' | 'Control' | 'Joints'

export interface Term {
  id: string
  x: number
  y: number
  /** What is printed beside the terminal. */
  label?: string
}

export interface PartSpec {
  kind: PartKind
  label: string
  short: string
  group: PartGroup
  /** Size of the body, grid squares. */
  w: number
  h: number
  terms: Term[]
  hint: string
  /** What it is given when first placed. */
  init?: Partial<Part>
  /** Worked by hand while the diagram is running. */
  hand?: 'toggle' | 'push' | 'trigger'
}

const two = (a: string, b: string): Term[] => [
  { id: a, x: -1, y: 0 },
  { id: b, x: 1, y: 0 },
]

export const PART_SPECS: PartSpec[] = [
  {
    kind: 'supply',
    label: 'Supply, 230 V',
    short: 'Supply',
    group: 'Supply',
    w: 1.4,
    h: 3,
    terms: [
      { id: 'L', x: 1, y: -1, label: 'L' },
      { id: 'N', x: 1, y: 1, label: 'N' },
    ],
    hint: 'The incoming line and neutral. Every diagram needs one.',
  },
  { kind: 'mcb', label: 'Breaker or fuse', short: 'Breaker', group: 'Supply', w: 1.4, h: 1, terms: two('in', 'out'), hint: 'Trips on a short circuit or an overload. Tap to switch it off and on.', init: { rating: 6 }, hand: 'toggle' },
  { kind: 'sw1', label: 'One-way switch', short: '1-way', group: 'Switches', w: 1.4, h: 1, terms: two('c', 'l1'), hint: 'On or off: also an isolator, a pull cord, a key switch.', hand: 'toggle' },
  {
    kind: 'sw2',
    label: 'Two-way switch',
    short: '2-way',
    group: 'Switches',
    w: 1.4,
    h: 2.4,
    terms: [
      { id: 'c', x: -1, y: 0, label: 'C' },
      { id: 'l1', x: 1, y: -1, label: 'L1' },
      { id: 'l2', x: 1, y: 1, label: 'L2' },
    ],
    hint: 'Common goes to L1 or to L2. Two of them work a light from two places.',
    hand: 'toggle',
  },
  {
    kind: 'swi',
    label: 'Intermediate switch',
    short: 'Intermediate',
    group: 'Switches',
    w: 1.4,
    h: 2.4,
    terms: [
      { id: 'a1', x: -1, y: -1 },
      { id: 'a2', x: -1, y: 1 },
      { id: 'b1', x: 1, y: -1 },
      { id: 'b2', x: 1, y: 1 },
    ],
    hint: 'Goes between two two-way switches: straight through, or crossed over.',
    hand: 'toggle',
  },
  { kind: 'pb', label: 'Push button (start)', short: 'Start', group: 'Switches', w: 1.4, h: 1, terms: two('a', 'b'), hint: 'Makes while it is held in, and springs back.', hand: 'push' },
  { kind: 'pbnc', label: 'Push button (stop)', short: 'Stop', group: 'Switches', w: 1.4, h: 1, terms: two('a', 'b'), hint: 'Breaks while it is held in, and springs back.', hand: 'push' },
  { kind: 'estop', label: 'Emergency stop', short: 'E-stop', group: 'Switches', w: 1.4, h: 1, terms: two('a', 'b'), hint: 'Hit it and it stays open until it is twisted to release.', hand: 'toggle' },
  { kind: 'lamp', label: 'Lamp', short: 'Lamp', group: 'Lamps and loads', w: 1.2, h: 1.2, terms: two('l', 'n'), hint: 'Lights when there is a line on one side and a neutral on the other.', init: { watts: 10 } },
  { kind: 'load', label: 'Load (motor, heater, fan…)', short: 'Load', group: 'Lamps and loads', w: 1.4, h: 1.2, terms: two('l', 'n'), hint: 'Anything else that uses the supply.', init: { watts: 500, icon: 'motor' } },
  { kind: 'coil', label: 'Contactor or relay coil', short: 'Coil', group: 'Control', w: 1.4, h: 1, terms: two('a1', 'a2'), hint: 'When it is energised, every contact with the same name changes over.', init: { ref: 'K1' } },
  { kind: 'cno', label: 'Contact, normally open', short: 'N/O', group: 'Control', w: 1.4, h: 1, terms: two('a', 'b'), hint: 'Closes when the coil with the same name pulls in.', init: { ref: 'K1' } },
  { kind: 'cnc', label: 'Contact, normally closed', short: 'N/C', group: 'Control', w: 1.4, h: 1, terms: two('a', 'b'), hint: 'Opens when the coil with the same name pulls in.', init: { ref: 'K1' } },
  {
    kind: 'timer',
    label: 'Time switch',
    short: 'Timer',
    group: 'Control',
    w: 1.6,
    h: 1.6,
    terms: [
      { id: 'l', x: -1, y: 0, label: 'L' },
      { id: 'out', x: 1, y: 0 },
      { id: 'n', x: 0, y: 1, label: 'N' },
    ],
    hint: 'A time clock or one channel of a programmer. Tap to put it in an "on" period.',
    hand: 'toggle',
  },
  {
    kind: 'pir',
    label: 'Movement detector (PIR)',
    short: 'PIR',
    group: 'Control',
    w: 1.6,
    h: 1.6,
    terms: [
      { id: 'l', x: -1, y: 0, label: 'L' },
      { id: 'out', x: 1, y: 0 },
      { id: 'n', x: 0, y: 1, label: 'N' },
    ],
    hint: 'Tap to walk past it: it gives an output, and holds it for its set time.',
    init: { hold: 10 },
    hand: 'trigger',
  },
  {
    kind: 'photo',
    label: 'Photocell',
    short: 'Photocell',
    group: 'Control',
    w: 1.6,
    h: 1.6,
    terms: [
      { id: 'l', x: -1, y: 0, label: 'L' },
      { id: 'out', x: 1, y: 0 },
      { id: 'n', x: 0, y: 1, label: 'N' },
    ],
    hint: 'Gives an output when it is dark. Tap to change day into night.',
    hand: 'toggle',
  },
  { kind: 'stat', label: 'Thermostat', short: 'Stat', group: 'Control', w: 1.4, h: 1, terms: two('a', 'b'), hint: 'Makes when it calls for heat. Tap to turn it up or down.', hand: 'toggle' },
  {
    kind: 'runon',
    label: 'Run-on timer',
    short: 'Run-on',
    group: 'Control',
    w: 1.6,
    h: 2.6,
    terms: [
      { id: 'l', x: -1, y: -1, label: 'L' },
      { id: 'sl', x: -1, y: 1, label: 'SL' },
      { id: 'out', x: 1, y: 0 },
      { id: 'n', x: 0, y: 2, label: 'N' },
    ],
    hint: 'Runs while its switched live is on, and for a set time after: a bathroom fan.',
    init: { hold: 15 },
  },
  {
    kind: 'valve',
    label: 'Motorised valve',
    short: 'Valve',
    group: 'Control',
    w: 1.6,
    h: 2.6,
    terms: [
      { id: 'm', x: -1, y: -1, label: 'Br' },
      { id: 'n', x: -1, y: 1, label: 'Bl' },
      { id: 'c', x: 1, y: -1, label: 'Gy' },
      { id: 'no', x: 1, y: 1, label: 'Or' },
    ],
    hint: 'The motor opens the valve; when it is open its end switch joins grey to orange.',
  },
  { kind: 'node', label: 'Joint', short: 'Joint', group: 'Joints', w: 0.5, h: 0.5, terms: [{ id: 't', x: 0, y: 0 }], hint: 'A connector, terminal or junction box: wires joined together.' },
]

export const PART_SPEC = Object.fromEntries(PART_SPECS.map((s) => [s.kind, s])) as Record<PartKind, PartSpec>
export const PART_GROUPS: PartGroup[] = ['Supply', 'Switches', 'Lamps and loads', 'Control', 'Joints']

/** A terminal's place on the drawing, allowing for the part being turned. */
export function termAt(part: Part, term: string): { x: number; y: number } {
  const as = PART_SPEC[part.kind]?.terms.find((x) => x.id === term) ?? { x: 0, y: 0 }
  const t = part.flip ? { x: -as.x, y: as.y } : as
  const r = part.rot ?? 0
  const [dx, dy] = r === 1 ? [-t.y, t.x] : r === 2 ? [-t.x, -t.y] : r === 3 ? [t.y, -t.x] : [t.x, t.y]
  return { x: part.x + dx, y: part.y + dy }
}

/** What a part is called on the drawing and in lists. */
export function partName(p: Part): string {
  if (p.label) return p.label
  const s = PART_SPEC[p.kind]
  if (p.kind === 'coil' || p.kind === 'cno' || p.kind === 'cnc') return `${p.ref ?? 'K'}${p.kind === 'coil' ? '' : p.kind === 'cno' ? ' N/O' : ' N/C'}`
  if (p.kind === 'mcb') return `${p.rating ?? 6} A`
  return s?.short ?? p.kind
}
