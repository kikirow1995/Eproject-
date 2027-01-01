// What is in the hands, for a slide of a lesson: a tester and where its leads go, the back of a socket, a ring with its ends joined, the way
// that a fault goes round. All that there is to draw is named here, with what may be said of each and how that is written, and the drawings
// are in src/learn/Show.tsx, one for everything named. What is not here cannot be asked for: it is said, and never drawn wrong.

export type Tone = 'brown' | 'black' | 'grey' | 'blue' | 'green' | 'red'
export const TONES: readonly Tone[] = ['brown', 'black', 'grey', 'blue', 'green', 'red']

/** `on`: what it is set on. `short`: the word beside the pointer. `unit`: what it reads in. */
interface DialOf {
  name: string
  on: 'tester' | 'volts' | 'pat' | 'clamp'
  short: string
  unit: readonly string[]
  leads: readonly Lead[]
}
export interface Lead {
  /** What it is put on: "Line", "Leg 1, line". */
  to: string
  tone: Tone
}
const LNE: readonly Lead[] = [{ to: 'Line', tone: 'red' }, { to: 'Neutral', tone: 'black' }, { to: 'Earth', tone: 'green' }]
const pair = (a: string, b: string): readonly Lead[] => [{ to: a, tone: 'red' }, { to: b, tone: 'black' }]
export const DIALS = {
  volts: { name: 'Two-pole voltage tester', on: 'volts', short: 'V', unit: ['V'], leads: pair('Line', 'Neutral') },
  proving: { name: 'Tester on a proving unit', on: 'volts', short: 'V', unit: ['V'], leads: [] },
  'low-ohms': { name: 'Low resistance ohms', on: 'tester', short: 'Ω', unit: ['Ω'], leads: pair('One end', 'The other end') },
  insulation: { name: 'Insulation resistance', on: 'tester', short: 'MΩ', unit: ['MΩ'], leads: pair('Line and neutral', 'Earth') },
  loop: { name: 'Earth fault loop', on: 'tester', short: 'Zs', unit: ['Ω'], leads: LNE },
  'loop-no-trip': { name: 'Earth fault loop, no trip', on: 'tester', short: 'Zs no trip', unit: ['Ω'], leads: LNE },
  pfc: { name: 'Prospective fault current', on: 'tester', short: 'Ipf', unit: ['kA'], leads: LNE },
  rcd: { name: 'RCD test', on: 'tester', short: 'RCD', unit: ['ms', 'mA'], leads: LNE },
  earth: { name: 'Earth electrode', on: 'tester', short: 'RE', unit: ['Ω'], leads: [{ to: 'Electrode', tone: 'green' }, { to: 'Inner stake', tone: 'black' }, { to: 'Outer stake', tone: 'red' }] },
  'pat-earth': { name: 'Appliance: earth continuity', on: 'pat', short: 'Earth', unit: ['Ω'], leads: [{ to: 'Bare metal of the case', tone: 'black' }] },
  'pat-insulation': { name: 'Appliance: insulation', on: 'pat', short: 'MΩ', unit: ['MΩ'], leads: [{ to: 'The case', tone: 'black' }] },
  'pat-leakage': { name: 'Appliance: leakage', on: 'pat', short: 'mA', unit: ['mA'], leads: [] },
  clamp: { name: 'Clamp meter', on: 'clamp', short: 'A', unit: ['A', 'mA'], leads: [{ to: 'Line', tone: 'brown' }] },
} as const satisfies Record<string, DialOf>
export type Dial = keyof typeof DIALS
/** What a tester says where there is no figure to say. */
export const WORDS_READ = ['Open', 'Trips', 'No trip', 'All lit', 'Nothing'] as const

/** The things that wires go into: what is looked at, and what its terminals are called, as they are marked on most makes. */
export const FITTINGS = {
  socket: { name: 'A socket, from the back', terminals: ['L', 'N', 'E'] },
  switch: { name: 'A one-way switch, from the back', terminals: ['COM', 'L1', 'E'] },
  'two-way': { name: 'A two-way switch, from the back', terminals: ['COM', 'L1', 'L2', 'E'] },
  intermediate: { name: 'An intermediate switch, from the back', terminals: ['A1', 'A2', 'B1', 'B2', 'E'] },
  spur: { name: 'A fused spur, from the back', terminals: ['L supply', 'N supply', 'L load', 'N load', 'E'] },
  light: { name: 'A ceiling rose', terminals: ['Loop', 'N', 'SL', 'E'] },
  cooker: { name: 'A cooker switch, from the back', terminals: ['L supply', 'N supply', 'L load', 'N load', 'E'] },
  shower: { name: 'The terminal block of a shower', terminals: ['L', 'N', 'E'] },
  isolator: { name: 'A double-pole isolator', terminals: ['L supply', 'N supply', 'L load', 'N load', 'E'] },
  'isolator-3': { name: 'A three-phase isolator', terminals: ['L1 in', 'L2 in', 'L3 in', 'N in', 'L1 out', 'L2 out', 'L3 out', 'N out', 'E'] },
  board: { name: 'A board with its cover off', terminals: ['L in', 'N in', 'N bar', 'E bar', 'Way 1', 'Way 2', 'Way 3', 'Way 4'] },
  rcbo: { name: 'An RCBO', terminals: ['L in', 'L out', 'N out', 'N lead', 'FE lead'] },
  plug: { name: 'A plug, opened', terminals: ['L', 'N', 'E'] },
  junction: { name: 'A junction box', terminals: ['L', 'N', 'SL', 'E'] },
  charger: { name: 'The terminals of a car charger', terminals: ['L', 'N', 'E', 'CT'] },
  contactor: { name: 'A contactor', terminals: ['A1', 'A2', '1', '2', '3', '4', '5', '6'] },
  thermostat: { name: 'A room thermostat', terminals: ['L', 'N', 'COM', 'NO', 'E'] },
  fan: { name: 'A fan with a timer', terminals: ['L', 'SL', 'N'] },
  'fan-isolator': { name: 'A three-pole fan isolator', terminals: ['L in', 'SL in', 'N in', 'L out', 'SL out', 'N out', 'E'] },
  immersion: { name: 'An immersion heater', terminals: ['L', 'N', 'E'] },
  alarm: { name: 'The base of a mains alarm', terminals: ['L', 'N', 'IC'] },
  'earth-bar': { name: 'The main earthing terminal', terminals: ['Supply', 'Board', 'Water', 'Gas', 'Steel', 'Rod'] },
} as const satisfies Record<string, { name: string; terminals: readonly string[] }>
export type Fitting = keyof typeof FITTINGS

/** Everything that is picked up, worn or put up for a job, and what it is called. */
export const THINGS = {
  tester: 'Multifunction tester',
  volts: 'Voltage tester',
  'proving-unit': 'Proving unit',
  lock: 'Lock',
  tag: 'Warning tag',
  'lock-off': 'Lock-off for a breaker',
  leads: 'Test leads',
  multimeter: 'Multimeter',
  clamp: 'Clamp meter',
  pat: 'Appliance tester',
  'socket-tester': 'Socket tester',
  'ring-lead': 'Socket adaptor',
  link: 'Shorting link',
  stakes: 'Earth stakes',
  'smoke-can': 'Test smoke',
  'heat-gun': 'Heat tester',
  key: 'Key',
  gloves: 'Gloves',
  glasses: 'Eye protection',
  mask: 'Dust mask',
  boots: 'Safety boots',
  hat: 'Hard hat',
  ladder: 'Steps',
  torch: 'Torch',
  driver: 'Insulated screwdriver',
  torque: 'Torque driver',
  strippers: 'Strippers',
  cutters: 'Side cutters',
  knife: 'Knife',
  crimper: 'Crimper',
  spanner: 'Spanner',
  hacksaw: 'Hacksaw',
  drill: 'Drill',
  chisel: 'Chisel and hammer',
  level: 'Level',
  tape: 'Tape measure',
  detector: 'Cable detector',
  rods: 'Cable rods',
  gland: 'Gland',
  clips: 'Cable clips',
  grommet: 'Grommet',
  sleeve: 'Earth sleeve',
  label: 'Labels',
  camera: 'Camera',
  pen: 'Pen',
  phone: 'Phone',
  form: 'Schedule',
  book: 'Log book',
  barrier: 'Barrier',
} as const
export type Thing = keyof typeof THINGS

/** Things cut open, or laid out to scale, and the names of their parts. */
export const CUTAWAYS = {
  probe: { name: 'A test probe that is safe to use', parts: ['Tip', 'Barrier', 'Fuse', 'Lead', 'Shroud'] },
  gland: { name: 'A gland on armoured cable', parts: ['Outer sheath', 'Armour', 'Inner sheath', 'Shroud', 'Back nut', 'Cone', 'Body', 'Earth tag', 'Box', 'Locknut'] },
  joist: { name: 'Holes and notches in a joist', parts: ['Holes', 'Notches', 'Middle of the joist', 'Depth'] },
  bathroom: { name: 'The zones of a bathroom', parts: ['Zone 0', 'Zone 1', 'Zone 2', 'Outside the zones'] },
  trench: { name: 'A cable in the ground', parts: ['Tape', 'Cable', 'Sand', 'Backfill', 'Depth'] },
  stakes: { name: 'An electrode with two stakes', parts: ['Electrode', 'Inner stake', 'Outer stake', 'Tester', 'Moved stake'] },
  breaker: { name: 'What is written on an RCBO', parts: ['Rating', 'Breaking capacity', 'Trip current', 'RCD type', 'Test button', 'Standard'] },
  cable: { name: 'Twin and earth, made ready', parts: ['Sheath', 'Line', 'Neutral', 'Earth', 'Sleeve'] },
  lockoff: { name: 'A breaker locked off', parts: ['Breaker', 'Lock-off', 'Lock', 'Tag'] },
  'call-point': { name: 'A call point with its test key in', parts: ['Cover', 'Light', 'Window', 'Band', 'Test key'] },
  'fire-panel': { name: 'The front of a fire alarm panel', parts: ['Mains light', 'Fault light', 'Zone lights', 'Silence', 'Reset', 'Key', 'Zone plan'] },
  'detector-gaps': { name: 'A smoke detector, and what has to stay clear of it', parts: ['Detector', 'New wall', 'Clear below', 'Stock'] },
  zones: { name: 'A building cut through, with the zones of its fire alarm', parts: ['One floor', 'Stairs', 'Panel', 'Fire'] },
  'emergency-light': { name: 'An emergency light with its own battery', parts: ['Lights circuit', 'Test switch', 'Lamp', 'Battery', 'Charging light'] },
  'site-transformer': { name: 'A site transformer, and what comes out of it', parts: ['From the socket', 'To the tool', 'Middle to earth'] },
  'site-plugs': { name: 'Three site sockets, from the front', parts: ['Yellow, 110 V', 'Blue, 230 V', 'Red, 400 V', 'Earth pin'] },
  'power-tool': { name: 'A site drill with its lead and plug', parts: ['Plug', 'Lead', 'Cord grip', 'Switch', 'Case', 'Label'] },
  trunking: { name: 'Metal trunking with its lid half off', parts: ['Lid', 'Support', 'Wires', 'Earth link', 'Bush', 'Bend'] },
  'trunking-full': { name: 'Trunking cut across, as full as it may be', parts: ['Lid', 'Divider', 'Power', 'Data', 'Room left'] },
  'same-hole': { name: 'One circuit through a steel plate, two ways', parts: ['All in one hole', 'A hole for each'] },
  'site-supply': { name: 'The cabinet that feeds a site', parts: ['Supplier’s fuse', 'Supplier’s earth', 'Off switch', 'RCDs', 'Sockets', 'Lock', 'Rod'] },
  'load-limit': { name: 'What a house and a car take, at three times of the day', parts: ['Main fuse', 'House', 'Car', 'Too much'] },
  'car-charger': { name: 'A car charger on an outside wall, with its cover off', parts: ['Seal', 'Terminals', 'Supply cable', 'Clamp wires', 'Lead', 'Plug'] },
  'solar-string': { name: 'A string of solar panels, down to the board', parts: ['Panels', 'D.c. cables', 'D.c. isolator', 'Inverter', 'A.c. isolator', 'Board'] },
  'home-battery': { name: 'A battery that can keep a house going', parts: ['Mains', 'Changeover', 'Battery', 'Board', 'Earth rod', 'Alarm'] },
  'heat-pump': { name: 'A heat pump outside a house, and what it feeds', parts: ['Outdoor unit', 'Clear space', 'Isolator', 'Board', 'Cylinder', 'Room sensor'] },
  'data-power': { name: 'A power cable and a data cable, three ways', parts: ['Side by side', 'Apart', 'Straight across'] },
  'data-cable': { name: 'A data cable made off at its outlet', parts: ['Sheath', 'Twist', 'Outlet'] },
  plug: { name: 'A plug with its cover off, and its pins from the side', parts: ['Earth', 'Neutral', 'Line', 'Fuse', 'Cord grip', 'Sleeved pins'] },
  plate: { name: 'The plate on an appliance', parts: ['Volts', 'Power', 'Serial number', 'Class mark'] },
  classes: { name: 'The marks of the three classes', parts: ['Class I', 'Class II', 'Class III'] },
  'pat-label': { name: 'The labels that go on after a test', parts: ['Passed', 'Number', 'Date', 'Tested by', 'Failed'] },
  extension: { name: 'A lead with sockets at the end of it', parts: ['Plug', 'Cord grips', 'Lead', 'Size', 'Sockets'] },
  microwave: { name: 'A microwave with its door open', parts: ['Seal', 'Hinges', 'Latches', 'Window', 'Plate', 'Vents'] },
  intake: { name: 'From the main fuse to the board', parts: ['Main fuse', 'Meter', 'Isolator', 'Tails', 'Main switch', 'Circuits'] },
  hasp: { name: 'One thing locked off by two people', parts: ['Isolator', 'Hasp', 'Your lock', 'Their lock', 'Tags'] },
  bond: { name: 'A bond on a pipe', parts: ['Meter', 'Clamp', 'Label', 'Bond', 'First branch'] },
  downlight: { name: 'A downlight in a ceiling', parts: ['Joist', 'Ceiling', 'Clips', 'Fitting', 'Connection box', 'Insulation', 'Gap'] },
  'setting-out': { name: 'Downlights set out on a ceiling, from below', parts: ['Half', 'Whole', 'Joists', 'Worktop'] },
  duct: { name: 'A fan through an outside wall', parts: ['Fan', 'Duct', 'Fall to the outside', 'Flaps', 'Gap under the door'] },
  'outside-socket': { name: 'A socket on the outside of a wall', parts: ['Socket inside', 'Hole', 'Seal', 'Socket outside', 'Lid'] },
} as const satisfies Record<string, { name: string; parts: readonly string[] }>
export type Cutaway = keyof typeof CUTAWAYS

export interface Core {
  /** The cable that it is in: "From the board". Cores with the same words are drawn in one cable. */
  from: string
  /** The terminal it goes to, by the name that is on it. */
  to: string
  tone: Tone
  /** The colour it has been marked with, where that is not its own: brown on the blue core of a switch drop. */
  sleeve?: Tone
  /** It has been taken out of that terminal. */
  off?: true
}
export type Conductor = 'line' | 'neutral' | 'cpc'
const CONDUCTORS: readonly Conductor[] = ['line', 'neutral', 'cpc']
export const RING_STEPS = {
  ends: 'Each conductor from one end to the other',
  crossed: 'Line of one leg to neutral of the other',
  cpc: 'Line of one leg to earth of the other',
  straight: 'Joined wrongly: line and neutral of the same leg',
  leg: 'Joined at leg 1 only, to find where a break is',
} as const
export type RingStep = keyof typeof RING_STEPS
export const PATHS = {
  fault: 'A fault to earth: from line to the metal, and back by the earth',
  loop: 'The earth fault loop, with the tester in it',
  neutral: 'What the current does with nothing wrong: out on line, and back on neutral',
  r1r2: 'R1+R2: line and earth joined at the board, and read at the far end',
  rcd: 'What an RCD sees: more going out on line than comes back on neutral',
} as const
export type PathOf = keyof typeof PATHS

/** What leaks to earth from one thing or another, and the types of RCD that see it. `from`: what it comes out of, as a rule. */
export type RcdType = 'AC' | 'A' | 'F' | 'B'
export const WAVES = {
  ac: { name: 'Plain a.c.', from: 'A heater, or a cut flex', seen: ['AC', 'A', 'F', 'B'] },
  pulses: { name: 'Pulses', from: 'Anything with electronics', seen: ['A', 'F', 'B'] },
  fast: { name: 'Mixed, and fast', from: 'Single-phase motor drives', seen: ['F', 'B'] },
  dc: { name: 'Smooth d.c.', from: 'Car chargers, solar', seen: ['B'] },
} as const satisfies Record<string, { name: string; from: string; seen: readonly RcdType[] }>
/** Which way three phases turn, by a tester with its leads on L1, L2 and L3. */
export const TURNS = { right: { word: 'Clockwise', say: 'its three leads on L1, L2 and L3, and it turns clockwise' }, wrong: { word: 'Anticlockwise', say: 'two of the three lines are over, and it turns anticlockwise' } } as const
/** The arcs that burn a cable with nothing to show for it. */
export const ARCS = { loose: 'in one wire, where it is loose or broken', damaged: 'from line to neutral, where the insulation is damaged' } as const

/** The app's own buttons, by the words that are on them. A test holds these to the app, so that nobody is sent to one that is not there. */
export const BUTTONS = ['Home', 'AI', 'Model', 'Circuits', 'Test', 'Certs', 'Assets', 'Progress', 'Jobs', 'Notes', 'Find', 'Plan', '3D', 'Walk', 'Select', 'Build', 'Electrics', 'Garden', 'More', 'Undo', 'Wall', 'Room', 'Shape', 'Door', 'Window', 'Area', 'Label', 'Trace', 'Board', 'Cable', 'Propose', 'Asset', 'Observation', 'Note', 'New job', 'New scene', 'Finish', 'Measure', 'Site', 'Quick fill'] as const
export type Button = (typeof BUTTONS)[number]
/** What some of them were called when a lesson that is kept was written. */
const WAS: Record<string, Button> = { Explain: 'New job' }
/** What a finger does on the plan. */
export const FINGERS = {
  room: 'the last room is drawn out with it, from corner to corner, with its size',
  fit: 'the last thing in fit is tapped into its place',
  cable: 'the things in fit are tapped in turn, each with its number, for a cable to be run from one to the next',
} as const
export type Finger = keyof typeof FINGERS
/** What can be put in a room that is drawn, and what each is in the catalogue. */
export const FITS = { door: '', window: '', board: '', socket: 'socket2', spur: 'fcu', switch: 'switch1', light: 'light', alarm: 'smoke' } as const
export type FitOf = keyof typeof FITS
export const WALLS = ['top', 'right', 'bottom', 'left'] as const
/** A room as it is drawn on the plan, metres: `x` and `y` are its top left corner, `w` is across and `d` is down. */
export interface Drawn {
  name: string
  x: number
  y: number
  w: number
  d: number
}
/** Something in a wall of one of them, `at` so far along it, from 0 at the left or the top to 1. With no wall it is in the middle of the room. */
export interface Fit {
  what: FitOf
  room: string
  wall?: (typeof WALLS)[number]
  at?: number
}

/** Somewhere on a line from nothing up: "Expected", at "0.68 Ω". `good`: it has a tick on it, or a cross. */
export interface Spot {
  name: string
  at: string
  good?: boolean
}

export type Show =
  | { t: 'meter'; dial: Dial; at?: string; leads?: Lead[]; reads?: string; good?: boolean }
  | { t: 'terminals'; of: Fitting; cores?: Core[]; links?: [string, string][]; probes?: string[]; reads?: string; good?: boolean }
  | { t: 'ring'; step: RingStep; circuit?: string; of?: Conductor; broken?: Conductor }
  | { t: 'path'; of: PathOf; circuit?: string; broken?: 'neutral' | 'cpc' | 'pen' }
  | { t: 'halve'; of: number; what?: 'socket' | 'light'; ends?: [string, string]; left?: [number, number]; cut?: number; reads?: string[]; bad?: 1 | 2; found?: number }
  | { t: 'scale'; marks: Spot[]; most?: Spot; least?: Spot }
  | { t: 'origin'; earth: 'off' | 'on'; dial?: 'loop' | 'pfc'; reads?: string; good?: boolean }
  | { t: 'turning'; way?: keyof typeof TURNS }
  | { t: 'phases'; amps: [number, number, number]; fuse?: number }
  | { t: 'waves'; type: RcdType }
  | { t: 'arc'; of: keyof typeof ARCS }
  | { t: 'kit'; things: Thing[] }
  | { t: 'parts'; of: Cutaway; lit?: string[] }
  | { t: 'table'; rows: string[][]; mark?: [number, number] }
  | { t: 'code'; code: 'C1' | 'C2' | 'C3' | 'FI'; words: string }
  | { t: 'press'; keys: Button[] }
  | { t: 'draw'; rooms: Drawn[]; fit?: Fit[]; finger?: Finger }

/** What comes back down the neutral of three lines, in amps: nothing at all where they carry the same. */
export const neutralOf = ([a, b, c]: readonly [number, number, number]) => Math.sqrt(Math.max(0, a * a + b * b + c * c - a * b - b * c - c * a))

/** What each code means, in the words that reports use for it. */
export const CODES = {
  C1: 'Danger present. Risk of injury. Immediate remedial action required',
  C2: 'Potentially dangerous. Urgent remedial action required',
  C3: 'Improvement recommended',
  FI: 'Further investigation advised',
} as const

/** The figures of a circuit that a drawing has beside it, Ω: worked out by the app, from the build. */
export interface Sums {
  r1?: number
  rn?: number
  r2?: number
  ze?: number
  /** R1 and R2 at the far end, each by itself. */
  far1?: number
  far2?: number
  zs?: number
  supply?: string
}

// ───────────────────────── Read, whoever wrote it ─────────────────────────

export type Bag = Record<string, unknown>
export const bag = (x: unknown): Bag => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Bag) : {})

/** A field at a time out of something nobody has looked at yet. What is wrong with it goes to `say`, in words. */
export interface Reading {
  say(what: string): undefined
  /** Words of so many letters at the most. */
  text(from: Bag, key: string, most: number, must?: boolean): string | undefined
  one<T extends string>(from: Bag, key: string, of: readonly T[], must?: boolean): T | undefined
  /** Nothing but these is in it. */
  only(from: Bag, keys: readonly string[], what?: string): void
}
const names = <T extends object>(x: T) => Object.keys(x) as (keyof T & string)[]
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])

/** What a tester has on it: a figure in the unit it is set to, or one of a few words. A figure from the build is written in braces. */
export function readsRight(dial: Dial, reads: string): boolean {
  const units = DIALS[dial].unit as readonly string[]
  return (WORDS_READ as readonly string[]).includes(reads) || /^\{[^{}]+\}$/.test(reads) || units.some((u) => reads.endsWith(` ${u}`) && /^((over|under|about) )?\d[\d,]*(\.\d+)?$/i.test(reads.slice(0, -u.length - 1)))
}

interface Kind {
  /** How one is written, for whoever writes one. */
  rule: string
  read(o: Bag, r: Reading): Show | undefined
}
export const MOST_ROWS = 4
/** Each kind of drawing: how it is asked for, and how that is read. */
export const SHOWS: Record<Show['t'], Kind> = {
  meter: {
    rule: `{ t: "meter", dial, at?, leads?, reads?, good? }: a tester as it is set and what it says. dial: ${names(DIALS).join(', ')}. at: the range or the test, as "500 V" or "30 mA, 1 ×". leads: up to 3 of { to: what it is on, tone: ${TONES.join(', ')} }; left out, the usual ones. reads: "0.76 Ω" or "Over 999 MΩ" (MΩ for insulation, kA for pfc, ms for rcd, mA for leakage, V for volts), or ${WORDS_READ.join(', ')}. good: true a tick, false a cross.`,
    read(o, r) {
      r.only(o, ['t', 'dial', 'at', 'leads', 'reads', 'good'], 'show')
      const dial = r.one(o, 'dial', names(DIALS), true)
      const [at, reads] = [r.text(o, 'at', 24), r.text(o, 'reads', 60)]
      if (!dial) return undefined
      if (reads && !readsRight(dial, reads)) r.say(`show.reads: ${DIALS[dial].name.toLowerCase()} reads in ${DIALS[dial].unit.join(' or ')}, as "12 ${DIALS[dial].unit[0]}", or it is one of ${WORDS_READ.join(', ')}`)
      const leads = list(o.leads).flatMap((x): Lead[] => {
        const l = bag(x)
        const [to, tone] = [r.text(l, 'to', 28, true), r.one(l, 'tone', TONES, true)]
        return to && tone ? [{ to, tone }] : []
      })
      if (leads.length > 3) r.say('show.leads: 3 at the most')
      return { t: 'meter', dial, ...(at ? { at } : {}), ...(leads.length ? { leads: leads.slice(0, 3) } : {}), ...(reads ? { reads } : {}), ...(typeof o.good === 'boolean' ? { good: o.good } : {}) }
    },
  },
  terminals: {
    rule: `{ t: "terminals", of, cores?, links?, probes?, reads?, good? }: where wires go. of, and the names of its terminals: ${names(FITTINGS).map((f) => `${f} (${FITTINGS[f].terminals.join(', ')})`).join('; ')}. cores: up to 12 of { from: the cable it is in, up to 4 of those, to: the terminal, tone, sleeve?: the colour it is marked with, off?: true taken out of it }. links: pairs of terminals joined by a link. probes: up to 3 terminals with a probe on them, and reads and good for what is read there.`,
    read(o, r) {
      r.only(o, ['t', 'of', 'cores', 'links', 'probes', 'reads', 'good'], 'show')
      const of = r.one(o, 'of', names(FITTINGS), true)
      if (!of) return undefined
      const there = FITTINGS[of].terminals as readonly string[]
      const known = (to: string | undefined, what: string) => (to && !there.includes(to) ? r.say(`show.${what}: ${FITTINGS[of].name.toLowerCase()} has no terminal ${to}. It has ${there.join(', ')}`) : to)
      const cores = list(o.cores).flatMap((x): Core[] => {
        const c = bag(x)
        r.only(c, ['from', 'to', 'tone', 'sleeve', 'off'], 'show.cores')
        const [from, to, tone, sleeve] = [r.text(c, 'from', 28, true), known(r.text(c, 'to', 20, true), 'cores'), r.one(c, 'tone', TONES, true), r.one(c, 'sleeve', TONES)]
        return from && to && tone ? [{ from, to, tone, ...(sleeve ? { sleeve } : {}), ...(c.off === true ? { off: true } : {}) }] : []
      })
      if (cores.length > 12) r.say('show.cores: 12 at the most')
      if (new Set(cores.map((c) => c.from)).size > 4) r.say('show.cores: from 4 cables at the most')
      const links = list(o.links).flatMap((x): [string, string][] => {
        const [a, b] = list(x).map((y) => (typeof y === 'string' ? known(y, 'links') : undefined))
        return a && b ? [[a, b]] : []
      })
      const probes = list(o.probes).flatMap((x) => (typeof x === 'string' ? (known(x, 'probes') ?? []) : []))
      if (links.length > 3 || probes.length > 3) r.say('show: 3 links and 3 probes at the most')
      const reads = r.text(o, 'reads', 60)
      return { t: 'terminals', of, ...(cores.length ? { cores } : {}), ...(links.length ? { links } : {}), ...(probes.length ? { probes } : {}), ...(reads ? { reads } : {}), ...(typeof o.good === 'boolean' ? { good: o.good } : {}) }
    },
  },
  ring: {
    rule: `{ t: "ring", step, circuit?, of?, broken? }: a ring and its two ends at the board, with where the current goes. step: ${names(RING_STEPS).map((s) => `${s} (${RING_STEPS[s].toLowerCase()})`).join(', ')}. circuit: the ring on the build that its figures are of. of: which conductor is being read end to end: ${CONDUCTORS.join(', ')}. broken: the conductor with a break in it.`,
    read(o, r) {
      r.only(o, ['t', 'step', 'circuit', 'of', 'broken'], 'show')
      const [step, circuit, of, broken] = [r.one(o, 'step', names(RING_STEPS), true), r.text(o, 'circuit', 80), r.one(o, 'of', CONDUCTORS), r.one(o, 'broken', CONDUCTORS)]
      return step && { t: 'ring', step, ...(circuit ? { circuit } : {}), ...(of ? { of } : {}), ...(broken ? { broken } : {}) }
    },
  },
  path: {
    rule: `{ t: "path", of, circuit?, broken? }: the supply, the board and one circuit, with where the current goes. of: ${names(PATHS).map((s) => `${s} (${PATHS[s].toLowerCase()})`).join(', ')}. circuit: the one on the build that its figures are of. broken: neutral, cpc or pen, for a break in it.`,
    read(o, r) {
      r.only(o, ['t', 'of', 'circuit', 'broken'], 'show')
      const [of, circuit, broken] = [r.one(o, 'of', names(PATHS), true), r.text(o, 'circuit', 80), r.one(o, 'broken', ['neutral', 'cpc', 'pen'] as const)]
      return of && { t: 'path', of, ...(circuit ? { circuit } : {}), ...(broken ? { broken } : {}) }
    },
  },
  halve: {
    rule: `{ t: "halve", of, what?, ends?, left?, cut?, reads?, bad?, found? }: a fault found by halves: the things on one cable in the order that it goes, opened in the middle. of: how many, 2 to 14. what: socket or light. ends: what is at each end, as ["Leg 1", "Leg 2"] of a ring, or ["Board", "Far end"]. left: [first, last] of those still in doubt. cut: it is opened after this one. reads: what each side of that reads, or the whole of it where there is no cut, as ["Over 999 MΩ", "0.01 MΩ"]. bad: which side it is in, 1 or 2. found: the one that it was at.`,
    read(o, r) {
      r.only(o, ['t', 'of', 'what', 'ends', 'left', 'cut', 'reads', 'bad', 'found'], 'show')
      const n = o.of
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 2 || n > 14) return r.say('show.of: how many there are, 2 to 14')
      const one = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= n ? x : undefined)
      const what = r.one(o, 'what', ['socket', 'light'] as const)
      const [e1, e2] = list(o.ends).map((x) => r.text({ end: x }, 'end', 12))
      const [a, b] = list(o.left).map(one)
      const [cut, found] = [one(o.cut), one(o.found)]
      const [from, to] = [a ?? 1, b ?? n]
      if (o.left !== undefined && !(a && b && a <= b)) r.say(`show.left: [first, last], from 1 to ${n}`)
      if (o.cut !== undefined && !(cut && cut >= from && cut < to)) r.say(`show.cut: after which one, from ${from} to ${to - 1}`)
      if (o.found !== undefined && !found) r.say(`show.found: which one, from 1 to ${n}`)
      const reads = list(o.reads).flatMap((x) => (typeof x === 'string' ? [x] : []))
      for (const x of reads) if (!names(DIALS).some((d) => readsRight(d, x))) r.say(`show.reads: ${x.slice(0, 30)} is not what a tester says`)
      if (reads.length > (cut ? 2 : 1)) r.say('show.reads: one for each side of the cut, or one with no cut')
      if (o.bad !== undefined && o.bad !== 1 && o.bad !== 2) r.say('show.bad: 1 or 2')
      return { t: 'halve', of: n, ...(what ? { what } : {}), ...(e1 && e2 ? { ends: [e1, e2] as [string, string] } : {}), ...(a && b ? { left: [a, b] as [number, number] } : {}), ...(cut ? { cut } : {}), ...(reads.length ? { reads } : {}), ...(o.bad === 1 || o.bad === 2 ? { bad: o.bad } : {}), ...(found ? { found } : {}) }
    },
  },
  scale: {
    rule: `{ t: "scale", marks, most?, least? }: a line from nothing up, with where a reading is on it and the most, or the least, that it may be. marks: 1 to 3 of { name, at: "0.68 Ω" or a figure in braces, good? }. most, least: { name, at }.`,
    read(o, r) {
      r.only(o, ['t', 'marks', 'most', 'least'], 'show')
      const spot = (x: unknown, what: string): Spot | undefined => {
        const q = bag(x)
        r.only(q, ['name', 'at', 'good'], what)
        const [name, at] = [r.text(q, 'name', 24, true), r.text(q, 'at', 60, true)]
        if (at && !/^\{[^{}]+\}$|\d/.test(at)) return r.say(`${what}: at is a figure, as "0.68 Ω"`)
        return name && at ? { name, at, ...(typeof q.good === 'boolean' ? { good: q.good } : {}) } : undefined
      }
      const marks = list(o.marks).flatMap((x) => spot(x, 'show.marks') ?? [])
      if (!marks.length || marks.length > 3) return r.say('show.marks: from 1 to 3 of them')
      const [most, least] = [o.most === undefined ? undefined : spot(o.most, 'show.most'), o.least === undefined ? undefined : spot(o.least, 'show.least')]
      return { t: 'scale', marks, ...(most ? { most } : {}), ...(least ? { least } : {}) }
    },
  },
  origin: {
    rule: '{ t: "origin", earth, dial?, reads?, good? }: where the supply comes in, with the main switch off and a tester on the live side of it. earth: off, the supplier’s earth taken off its bar for Ze, or on. dial: loop or pfc.',
    read(o, r) {
      r.only(o, ['t', 'earth', 'dial', 'reads', 'good'], 'show')
      const [earth, dial, reads] = [r.one(o, 'earth', ['off', 'on'] as const, true), r.one(o, 'dial', ['loop', 'pfc'] as const), r.text(o, 'reads', 60)]
      if (reads && !readsRight(dial ?? 'loop', reads)) r.say(`show.reads: it reads in ${DIALS[dial ?? 'loop'].unit.join(' or ')}`)
      return earth && { t: 'origin', earth, ...(dial ? { dial } : {}), ...(reads ? { reads } : {}), ...(typeof o.good === 'boolean' ? { good: o.good } : {}) }
    },
  },
  turning: {
    rule: `{ t: "turning", way? }: a phase rotation tester on L1, L2 and L3. way: ${names(TURNS).map((k) => `${k} (${TURNS[k].say})`).join(', ')}. Left out, its leads and no reading.`,
    read(o, r) {
      r.only(o, ['t', 'way'], 'show')
      const way = r.one(o, 'way', names(TURNS))
      return { t: 'turning', ...(way ? { way } : {}) }
    },
  },
  phases: {
    rule: '{ t: "phases", amps, fuse? }: what each of three lines carries, and beside them what the neutral brings back, which is worked out. amps: [L1, L2, L3]. fuse: the size of the one on each line.',
    read(o, r) {
      r.only(o, ['t', 'amps', 'fuse'], 'show')
      const right = (x: unknown): x is number => typeof x === 'number' && x >= 0 && x <= 999
      const [a, b, c, more] = list(o.amps)
      if (!right(a) || !right(b) || !right(c) || more !== undefined) return r.say('show.amps: [L1, L2, L3], from 0 to 999')
      if (o.fuse !== undefined && !(right(o.fuse) && o.fuse > 0)) return r.say('show.fuse: amps, from 1 to 999')
      return { t: 'phases', amps: [a, b, c], ...(right(o.fuse) ? { fuse: o.fuse } : {}) }
    },
  },
  waves: {
    rule: '{ t: "waves", type }: what an RCD of that type can see leaking to earth, and what it cannot. type: AC, A, F, B.',
    read(o, r) {
      r.only(o, ['t', 'type'], 'show')
      const type = r.one(o, 'type', ['AC', 'A', 'F', 'B'] as const, true)
      return type && { t: 'waves', type }
    },
  },
  arc: {
    rule: `{ t: "arc", of }: an arc in a cable, and what would switch it off. of: ${names(ARCS).map((k) => `${k} (${ARCS[k]})`).join(', ')}.`,
    read(o, r) {
      r.only(o, ['t', 'of'], 'show')
      const of = r.one(o, 'of', names(ARCS), true)
      return of && { t: 'arc', of }
    },
  },
  kit: {
    rule: `{ t: "kit", things }: what is needed, up to 8 of ${names(THINGS).join(', ')}.`,
    read(o, r) {
      r.only(o, ['t', 'things'], 'show')
      const things = list(o.things).flatMap((x): Thing[] => (names(THINGS).includes(x as Thing) ? [x as Thing] : (r.say(`show.things: there is no ${String(x).slice(0, 30)}. There is ${names(THINGS).join(', ')}`) ?? [])))
      if (!things.length || things.length > 8) r.say('show.things: from 1 to 8 of them')
      return things.length ? { t: 'kit', things } : undefined
    },
  },
  parts: {
    rule: `{ t: "parts", of, lit? }: one thing cut open, with its parts named. of, and what can be lit: ${names(CUTAWAYS).map((f) => `${f} (${CUTAWAYS[f].parts.join(', ')})`).join('; ')}.`,
    read(o, r) {
      r.only(o, ['t', 'of', 'lit'], 'show')
      const of = r.one(o, 'of', names(CUTAWAYS), true)
      if (!of) return undefined
      const there = CUTAWAYS[of].parts as readonly string[]
      const lit = list(o.lit).flatMap((x): string[] => (there.includes(x as string) ? [x as string] : (r.say(`show.lit: ${CUTAWAYS[of].name.toLowerCase()} has no ${String(x).slice(0, 30)}. It has ${there.join(', ')}`) ?? [])))
      return { t: 'parts', of, ...(lit.length ? { lit } : {}) }
    },
  },
  table: {
    rule: `{ t: "table", rows, mark? }: up to ${MOST_ROWS} rows of up to ${MOST_ROWS}, each cell a few words, the first row the headings. mark: [row, column] from 1, the one that is lit.`,
    read(o, r) {
      r.only(o, ['t', 'rows', 'mark'], 'show')
      const rows = list(o.rows).map((x) => list(x).map((y) => r.text({ cell: typeof y === 'number' ? String(y) : y }, 'cell', 60) ?? ''))
      const wide = rows[0]?.length ?? 0
      if (rows.length < 2 || rows.length > MOST_ROWS || wide < 2 || wide > MOST_ROWS || rows.some((x) => x.length !== wide)) return r.say(`show.rows: from 2 to ${MOST_ROWS} rows, with the same number of cells in each, from 2 to ${MOST_ROWS}`)
      const [a, b] = list(o.mark)
      const mark = typeof a === 'number' && typeof b === 'number' && rows[a - 1]?.[b - 1] !== undefined ? ([a, b] as [number, number]) : o.mark === undefined ? undefined : r.say('show.mark: [row, column], from 1, of a cell that there is')
      return { t: 'table', rows, ...(mark ? { mark } : {}) }
    },
  },
  code: {
    rule: `{ t: "code", code, words }: how something is coded on a report. code: ${names(CODES).join(', ')}. words: the observation, up to 120 letters.`,
    read(o, r) {
      r.only(o, ['t', 'code', 'words'], 'show')
      const [code, words] = [r.one(o, 'code', names(CODES), true), r.text(o, 'words', 120, true)]
      return code && words ? { t: 'code', code, words } : undefined
    },
  },
  press: {
    rule: `{ t: "press", keys }: buttons of this app, in the order that they are pressed, up to 4 of ${BUTTONS.join(', ')}.`,
    read(o, r) {
      r.only(o, ['t', 'keys'], 'show')
      const keys = list(o.keys).map((x) => WAS[String(x)] ?? x).flatMap((x): Button[] => (BUTTONS.includes(x as Button) ? [x as Button] : (r.say(`show.keys: there is no button ${String(x).slice(0, 30)}. There is ${BUTTONS.join(', ')}`) ?? [])))
      if (!keys.length || keys.length > 4) r.say('show.keys: from 1 to 4 of them')
      return keys.length ? { t: 'press', keys } : undefined
    },
  },
  draw: {
    rule: `{ t: "draw", rooms, fit?, finger? }: rooms being drawn on the plan of this app. rooms: up to 5 of { name, x, y, w, d }, metres, x across and y down to the top left corner. fit: up to 8 of { what: ${names(FITS).join(', ')}; room; wall: ${WALLS.join(', ')}; at: how far along it, 0 to 1 }, a light or an alarm with no wall. finger: ${names(FINGERS).map((f) => `${f} (${FINGERS[f]})`).join(', ')}.`,
    read(o, r) {
      r.only(o, ['t', 'rooms', 'fit', 'finger'], 'show')
      const rooms = list(o.rooms).flatMap((x): Drawn[] => {
        const q = bag(x)
        r.only(q, ['name', 'x', 'y', 'w', 'd'], 'show.rooms')
        const name = r.text(q, 'name', 24, true)
        const [x0, y, w, d] = [q.x, q.y, q.w, q.d].map((n) => (typeof n === 'number' && isFinite(n) ? n : NaN))
        if (![x0, y].every((n) => Math.abs(n) <= 60) || ![w, d].every((n) => n >= 0.5 && n <= 60)) return r.say('show.rooms: x, y, w and d in metres, with w and d half a metre at the least') ?? []
        return name ? [{ name, x: x0, y, w, d }] : []
      })
      if (!rooms.length || rooms.length > 5) r.say('show.rooms: from 1 to 5 of them')
      const fit = list(o.fit).flatMap((x): Fit[] => {
        const q = bag(x)
        r.only(q, ['what', 'room', 'wall', 'at'], 'show.fit')
        const [what, room, wall] = [r.one(q, 'what', names(FITS), true), r.text(q, 'room', 24, true), r.one(q, 'wall', WALLS)]
        if (!what || !room) return []
        if (!rooms.some((y) => y.name === room)) return r.say(`show.fit: there is no room ${room} in rooms`) ?? []
        if (!wall && what !== 'light' && what !== 'alarm') return r.say(`show.fit: say which wall the ${what} is in`) ?? []
        return [{ what, room, ...(wall ? { wall } : {}), ...(typeof q.at === 'number' && q.at >= 0 && q.at <= 1 ? { at: q.at } : {}) }]
      })
      if (fit.length > 8) r.say('show.fit: 8 at the most')
      const finger = r.one(o, 'finger', names(FINGERS))
      if ((finger === 'fit' && !fit.length) || (finger === 'cable' && fit.length < 2)) r.say('show.finger: there is nothing in fit for it')
      return rooms.length ? { t: 'draw', rooms: rooms.slice(0, 5), ...(fit.length ? { fit: fit.slice(0, 8) } : {}), ...(finger ? { finger } : {}) } : undefined
    },
  },
}

export function readShow(x: unknown, r: Reading): Show | undefined {
  const o = bag(x)
  const t = r.one(o, 't', names(SHOWS), true)
  return t && SHOWS[t].read(o, r)
}

/** The same in words, for whoever cannot see it. */
export function sayShow(s: Show): string {
  const and = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}` : (x[0] ?? ''))
  const said = (reads?: string, good?: boolean) => (reads ? ` It says ${reads}${good === undefined ? '' : good ? ', which is right' : ', which is wrong'}.` : '')
  switch (s.t) {
    case 'meter': {
      const leads: readonly Lead[] = s.leads ?? DIALS[s.dial].leads
      return `${DIALS[s.dial].name}${s.at ? `, ${s.at}` : ''}.${leads.length ? ` Leads: ${leads.map((l) => `${l.tone} on ${l.to}`).join(', ')}.` : ''}${said(s.reads, s.good)}`
    }
    case 'terminals':
      return `${FITTINGS[s.of].name}. ${(s.cores ?? []).map((c) => `${c.from}: ${c.tone}${c.sleeve ? ` marked ${c.sleeve}` : ''} ${c.off ? 'out of' : 'to'} ${c.to}`).join('. ')}${s.cores?.length ? '.' : ''}${s.links?.length ? ` Joined: ${s.links.map((l) => l.join(' to ')).join(', ')}.` : ''}${s.probes?.length ? ` Probes on ${and(s.probes)}.` : ''}${said(s.reads, s.good)}`
    case 'ring':
      return `A ring at the board. ${RING_STEPS[s.step]}.${s.broken ? ` The ${s.broken === 'cpc' ? 'earth' : s.broken} is broken.` : ''}`
    case 'path':
      return `${PATHS[s.of]}.${s.broken ? ` The ${s.broken === 'pen' ? 'supply neutral and earth' : s.broken === 'cpc' ? 'earth' : s.broken} is broken.` : ''}`
    case 'halve': {
      const [a, b] = s.left ?? [1, s.of]
      const side = (k: number) => (s.bad === undefined ? '' : s.bad === k + 1 ? ', and it is in there' : ', and it is not in there')
      const of = s.what === 'light' ? 'lights' : 'sockets'
      return `${s.of} ${of} on one cable. ${s.cut ? `It is opened after ${s.cut}. ${(s.reads ?? []).map((x, k) => `From ${k ? s.cut! + 1 : a} to ${k ? b : s.cut}: ${x}${side(k)}`).join('. ')}.` : s.reads?.[0] ? `From ${a} to ${b}: ${s.reads[0]}.` : ''}${s.found ? ` It was at ${s.found}.` : ''}`
    }
    case 'scale': {
      const at = (q: Spot) => `${q.name} ${q.at}${q.good === undefined ? '' : q.good ? ', which is right' : ', which is wrong'}`
      return `On a line from nothing up: ${s.marks.map(at).join('; ')}.${s.least ? ` The least it may be: ${at(s.least)}.` : ''}${s.most ? ` The most it may be: ${at(s.most)}.` : ''}`
    }
    case 'origin':
      return `The main switch is off, and what comes in to it is live. The supplier’s earth is ${s.earth === 'off' ? 'off its bar' : 'on its bar'}. The tester is on line and neutral coming in, and on ${s.earth === 'off' ? 'the end of that earth' : 'the earth bar'}.${said(s.reads, s.good)}`
    case 'turning':
      return s.way ? `A phase rotation tester: ${TURNS[s.way].say}.` : 'A phase rotation tester, with a lead of its own on each of L1, L2 and L3.'
    case 'phases':
      return `L1 carries ${s.amps[0]} A, L2 ${s.amps[1]} A and L3 ${s.amps[2]} A${s.fuse ? `, each on a fuse of ${s.fuse} A` : ''}. The neutral brings back ${Math.round(neutralOf(s.amps))} A.`
    case 'waves':
      return `An RCD of type ${s.type}. ${names(WAVES).map((k) => `${WAVES[k].name}: ${(WAVES[k].seen as readonly string[]).includes(s.type) ? 'it sees it' : 'it does not'}`).join('. ')}.`
    case 'arc':
      return `An arc in a cable, ${ARCS[s.of]}. An AFDD would switch it off. An RCD would not, and a breaker ${s.of === 'loose' ? 'would not' : 'only might'}.`
    case 'kit':
      return `What is needed: ${and(s.things.map((x) => THINGS[x].toLowerCase()))}.`
    case 'parts':
      return `${CUTAWAYS[s.of].name}${s.lit?.length ? `: ${and(s.lit.map((x) => x.toLowerCase()))}` : ''}.`
    case 'table':
      return s.rows.map((r) => r.join(', ')).join('. ') + '.'
    case 'code':
      return `${s.code}, ${CODES[s.code].toLowerCase()}: ${s.words}`
    case 'press':
      return `Press ${s.keys.join(', then ')}.`
    case 'draw': {
      const room = s.rooms[s.rooms.length - 1]
      const last = s.fit?.[s.fit.length - 1]
      const size = (r: Drawn) => `${r.name}, ${r.w.toFixed(2)} by ${r.d.toFixed(2)} m`
      if (s.finger === 'room') return `A finger draws the ${size(room)}, from one corner to the other.${s.rooms.length > 1 ? ` Beside it: ${and(s.rooms.slice(0, -1).map((r) => r.name))}.` : ''}`
      if (s.finger === 'cable' && s.fit) return `A finger taps ${s.fit.map((f, i) => `${i + 1}, the ${f.what} in the ${f.room}`).join('; ')}.`
      if (s.finger === 'fit' && last) return `A finger taps ${last.wall ? 'a wall of' : 'the middle of'} the ${last.room}, and there is a ${last.what} there.`
      return `On the plan: ${s.rooms.map(size).join('; ')}.${s.fit?.length ? ` With a ${and(s.fit.map((f) => f.what))}.` : ''}`
    }
  }
}
