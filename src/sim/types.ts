// A circuit drawn as parts and wires — a schematic — that can be switched on
// and watched working. Kept apart from the building model: a schematic shows
// how something is connected and what it does, not where it is.

export type PartKind =
  | 'supply' // the incoming line and neutral
  | 'mcb' // a breaker or fuse: in, out
  | 'sw1' // one-way switch, isolator or any plain contact worked by hand
  | 'sw2' // two-way switch
  | 'swi' // intermediate switch
  | 'pb' // push button, normally open, springs back
  | 'pbnc' // push button, normally closed, springs back
  | 'estop' // emergency stop: latches open until released
  | 'lamp'
  | 'load' // anything else that uses the supply: a motor, heater, fan, boiler, pump, sounder
  | 'coil' // the coil of a contactor or relay
  | 'cno' // a normally-open contact of a contactor or relay
  | 'cnc' // a normally-closed contact
  | 'timer' // time switch or one channel of a programmer
  | 'pir' // movement detector
  | 'photo' // photocell: on when it is dark
  | 'stat' // thermostat: makes when it calls for heat
  | 'runon' // run-on (overrun) timer, as in a bathroom fan
  | 'valve' // motorised zone valve with an end switch
  | 'node' // a joint: a connector, terminal or junction box

export type WireColour = 'brown' | 'blue' | 'black' | 'grey' | 'red' | 'orange' | 'green'

export interface Part {
  id: string
  kind: PartKind
  /** Where it is on the drawing, in grid squares. */
  x: number
  y: number
  /** Quarter turns clockwise. */
  rot?: 0 | 1 | 2 | 3
  /** Turned over, left to right, before it is turned round: a switch that faces the one it is joined to. */
  flip?: boolean
  label?: string
  /** The device a coil and its contacts belong to: K1, K2 … */
  ref?: string
  /** What a lamp or load takes, watts. */
  watts?: number
  /** Rating of a breaker or fuse, amperes. */
  rating?: number
  /** How long a detector or run-on timer holds on for, seconds. */
  hold?: number
  /** What a load is drawn as. */
  icon?: 'motor' | 'heater' | 'fan' | 'boiler' | 'pump' | 'sounder' | 'socket' | 'other'
  /** How it starts out: a switch already made, a time switch already on. */
  on?: boolean
  /** What it is on the job, where the diagram is of one of its circuits: a gang of a switch, or the circuit a breaker is for. */
  job?: string
}

export interface Wire {
  id: string
  /** Part id and terminal name at each end. */
  a: [string, string]
  b: [string, string]
  colour?: WireColour
  /** Corners the wire is drawn through, in grid squares. */
  via?: { x: number; y: number }[]
}

export interface Schematic {
  id: string
  name: string
  /** The circuit in the building this shows, if it shows one. */
  circuitId?: string
  parts: Part[]
  wires: Wire[]
  notes?: string
  created: string
  updated?: string
}

/** What every part is doing at one moment. Not saved: a diagram always opens as it was drawn. */
export interface SimState {
  /** Hand-worked contacts: switch positions, buttons held in, stops latched. A detector somebody stands in front of, and a supply that is off before it gets here. */
  pos: Record<string, number>
  /** Coils and valves that are pulled in, detectors and timers that are giving an output. */
  active: Record<string, boolean>
  /** Things holding on for a time after what set them going has stopped: the moment they let go, ms. */
  until: Record<string, number>
  /** Breakers that have tripped. */
  tripped: Record<string, boolean>
}

export interface SimResult {
  state: SimState
  /** Volts at each terminal, keyed `part.term`. Missing: not connected to the supply at all. */
  volts: Map<string, number>
  /** Lamps and loads that are working, 0 to 1 (a lamp in series with another glows dimly). */
  level: Record<string, number>
  /** Every part that is on, pulled in or giving an output. */
  on: Record<string, boolean>
  /** Wires that are live. */
  live: Set<string>
  /** Wires at neutral that are part of a complete circuit. */
  neutral: Set<string>
  /** Total taken from the supply. */
  watts: number
  amps: number
  /** A dead short the breakers could not clear. */
  short: boolean
  /** A relay circuit that never settles: it would chatter. */
  chatter: boolean
  /** When something on a timer next changes, ms, if anything is timing. */
  wake?: number
  /** What happened, in words: a breaker tripping, a short. */
  events: string[]
}
