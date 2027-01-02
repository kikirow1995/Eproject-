// Core data model. All plan dimensions are metres. Plan coordinates are
// x → right, y → down (screen), which map to 3D x and z. Heights are metres
// above the finished floor of the item's level.

import type { Schematic } from '../sim/types'
import type { ExampleId } from './examples'
import type { LibThing } from './library'

export type ID = string

export interface Vec2 {
  x: number
  y: number
}
export interface Vec3 {
  x: number
  y: number
  z: number
}

// ───────────────────────── Building fabric ─────────────────────────

export type RoomType =
  | 'living'
  | 'kitchen'
  | 'dining'
  | 'conservatory'
  | 'bedroom'
  | 'bathroom'
  | 'ensuite'
  | 'wc'
  | 'hall'
  | 'porch'
  | 'landing'
  | 'utility'
  | 'cupboard'
  | 'garage'
  | 'office'
  | 'plant'
  | 'store'
  | 'corridor'
  | 'stairs'
  | 'loft'
  | 'commercial'
  | 'outdoor'
  | 'other'

/** Somewhere to stand in a room and look at it from: how far from the middle of its outline, the way that is looked, as an angle on the plan, and how far up (radians). */
export interface Stand {
  x: number
  y: number
  turn: number
  tilt: number
}

export interface Room {
  id: ID
  name: string
  type: RoomType
  /** Polygon in building-local plan coordinates. */
  poly: Vec2[]
  /** Open zone: no walls are generated (gardens, yards, car parks). */
  open?: boolean
  /**
   * How the outline is kept. Undefined: drawn by hand, and the room builds its
   * own walls. 'walls': traced from the drawn walls that enclose it and traced
   * again whenever they move. 'zone': a labelled area with no walls of its own.
   */
  source?: 'walls' | 'zone'
  /** Named by the user, so the label is kept even if its walls are taken away. */
  named?: boolean
  /** The colour that an area with no walls is marked out in. */
  tint?: string
  /** They have been: it was closed in once and no longer is. Closed in again, it is the space it was. */
  unwalled?: boolean
  /** Which way the joists under this room run, where that differs from the rest of the storey. */
  joists?: JoistDir
  /** What its floor, the inside of its walls and its ceiling are finished in (see surfaces.ts). Undefined: what is usual for that type of room. */
  floor?: ID
  walls?: ID
  ceiling?: ID
  /** What the walls that it builds are made of, where they are not solid: a conservatory's are glass. */
  make?: WallMake
  /** A roof of its own, over this room and nothing else: the main one stops at the wall of the house, as it does at a conservatory, a porch or a carport. */
  roof?: Roof
  /** How it was before it was made of glass, for if its walls are made solid again: the windows that went then, and the doors that were put in for it. */
  had?: { windows: Opening[]; door?: Opening }
  /** Where it is looked at from in going round the rooms in 3D, where somebody has chosen that. Undefined: its doorway. */
  stand?: Stand
  /** The part from the library that it was put up as. Only for saying so: nothing is looked up there to draw it. */
  built?: ID
  notes?: string
}

/** A wall that is glass, from the floor up or on top of a low wall. */
export interface WallMake {
  glass: true
  /** How high the low wall under it is, metres. Undefined or 0: glass from the floor. */
  dwarf?: number
  /** Where the top of it is, if not at the ceiling. */
  tall?: number
  /** About how wide each pane is, metres. */
  pane?: number
  /** What the frame is painted, '#rrggbb'. Undefined: white. */
  colour?: string
}

/** Which way joists run on plan: 'x' is left to right, 'y' is up and down the drawing. */
export type JoistDir = 'x' | 'y'

/** A wall drawn point to point, independent of any room. */
export interface Wall {
  id: ID
  a: Vec2
  b: Vec2
  /** Metres. Undefined: worked out from what the wall separates. */
  thickness?: number
  /** What it is made of, where it is not solid. */
  make?: WallMake
  /** This stretch faced with something else than the rest of the building. */
  clad?: ID
}

/** A stretch of the outside of a storey, and what it is faced with. */
export interface Facing {
  a: Vec2
  b: Vec2
  clad: ID
}

/** A change of direction part-way up a staircase. */
export interface StairTurn {
  /** Ordinary steps climbed before this turn — from the bottom, or from the turn before. */
  after: number
  dir: 'left' | 'right'
  /**
   * Steps taken going round the corner: 1 is a flat quarter landing, 2 or 3
   * are winders (wedge-shaped steps). 0 carries on level from the turn before,
   * which is how the second half of a half landing is made.
   */
  steps: 0 | 1 | 2 | 3
}

/**
 * How much of the floor above is cut out for a staircase: over the whole of it, none of it, from a step up, or a shape
 * of its own. That is set out from where the stairs arrive, so that it stays there whatever is done to the foot of
 * them: `x` is on the way they are going at the top, and `y` to the right of it.
 */
export type StairCut = 'all' | 'none' | { from: number } | { shape: Vec2[] }

/** A staircase from this level up to the next one: straight runs of steps with turns between them. */
export interface Stair {
  id: ID
  name: string
  /** Middle of the front edge of the bottom step, in building-local plan coordinates. */
  x: number
  y: number
  /** Direction of travel on the bottom steps, radians. */
  angle: number
  /** Width of the stair, metres. */
  width: number
  /** Depth of each ordinary step (the going), metres. */
  going: number
  /** Turns in the order they are met going up. None is a straight flight. */
  turns: StairTurn[]
  /** Number of rises from floor to floor. Undefined: worked out from the storey height. */
  steps?: number
  /** The opening for it in the floor above. Undefined: over the steps that have not the headroom without one. */
  cut?: StairCut
  /** Done without: the banister up the open sides of it, and the rail round the opening upstairs. */
  noBanister?: boolean
  noGuard?: boolean
  notes?: string
}

export interface Opening {
  id: ID
  kind: 'door' | 'window' | 'gap'
  x: number
  y: number
  /** Direction of the wall the opening sits in, radians. */
  angle: number
  width: number
  height: number
  sill: number
  /** A door hung on its other side, and one that opens the other way: across the plan of it, and through the wall. Undefined: as it was put in. */
  hinge?: 'other'
  swing?: 'other'
  /** What sort of door or window it is (see openstyles.ts). Undefined: the plain one that its size and place have always been given. */
  style?: OpeningStyle
  /** How far a door is open: 0 is shut, 1 is wide open. Undefined: open, and walked through. */
  open?: number
  /** Leaves of a folding or a sliding door, or lights of a window. */
  panels?: number
  /** What it is painted, '#rrggbb'. Undefined: white, or what is usual for the style. */
  colour?: string
  /** How far a bay or a bow window stands out, metres. */
  out?: number
  /** Glazing bars in each light. In a garage door, the small windows in a row across it. */
  bars?: number
  /** The glass cannot be seen through. */
  frosted?: boolean
  /** The part from the library that it was put in as. Only for saying so. */
  lib?: ID
  /** The top of it is an arch: what shape of one, and how much of its height that takes up, metres. Undefined: it is square. */
  arch?: { as: ArchShape; rise: number }
}
/** Half a circle, as it is where there is the height for it; flatter than that; or two curves that meet in a point. */
export type ArchShape = 'round' | 'low' | 'pointed'
export type DoorStyle = 'panel' | 'flush' | 'half' | 'glazed' | 'french' | 'stable' | 'bifold' | 'sliding' | 'steel' | 'shopdoor' | 'roller' | 'upover' | 'sectional' | 'sidehung'
export type WindowStyle = 'casement' | 'sash' | 'fixed' | 'tilt' | 'louvre' | 'shopfront' | 'bay' | 'bow'
export type OpeningStyle = DoorStyle | WindowStyle

/** A drawing — a photo of one, or a page of a PDF — put under the plan of a storey to trace over. */
export interface Underlay {
  /** The picture, kept with the photos. */
  photoId: ID
  /** Its middle, on the plan of the building. */
  x: number
  y: number
  /** Metres to one dot of the picture. */
  scale: number
  /** Degrees it has been turned, clockwise. */
  turn?: number
  /** How strongly it shows, 0 to 1. */
  opacity: number
  /** The size of the picture, in dots. */
  w: number
  h: number
  /** Its scale has been set from a distance on it. */
  scaled?: boolean
  /** It can be moved. Undefined: it is fixed where it is, so that drawing over it never shifts it. */
  loose?: boolean
  hidden?: boolean
  /** What the file was called. */
  name?: string
}

export interface Level {
  id: ID
  name: string
  /** Finished floor level relative to the building datum. */
  elevation: number
  /** Floor-to-ceiling height. */
  height: number
  rooms: Room[]
  openings: Opening[]
  walls: Wall[]
  stairs: Stair[]
  underlay?: Underlay
  /**
   * What the floor of this storey is made of. Undefined: solid (concrete) at
   * the bottom of a building, timber joists and boards on the storeys above.
   */
  floor?: 'timber' | 'solid'
  /** Which way this storey's floor joists run. Undefined: across the shorter span. */
  joists?: JoistDir
  /** Which way the ceiling joists run where nothing is built above. Undefined: as the floor joists. */
  ceilingJoists?: JoistDir
  /**
   * The space under the roof. Its floor level and its height (to the ridge) come
   * from the roof, and its walls stop at the slopes. `laid` is the outline it was
   * given, so that it can follow the walls below until it is altered by hand.
   */
  attic?: {
    laid: Vec2[][]
    /**
     * The storey it lies on, for an attic over an extension, a porch or a garage: it is beside the storeys
     * above that one, not one of them. Not given for the attic under the main roof.
     */
    over?: ID
    /** Asked for although there is less room in it than would be given an attic unasked. */
    low?: boolean
  }
  /** Windows in the slopes of the roof over an attic, and dormers built out of them. */
  roofWindows?: RoofWindow[]
  /** What stretches of the walls round its rooms are faced with outside, where that is not what the rest of the building has. A wall that was drawn as one says so itself. */
  facings?: Facing[]
}

/** A window in the slope of a roof, or a dormer standing out of it. */
export interface RoofWindow {
  id: ID
  kind: 'window' | 'dormer'
  /** On plan: the middle of a window; the middle of the front of a dormer. */
  x: number
  y: number
  width: number
  /** A window: how long it is, up the slope. A dormer: how high its ceiling is above the attic floor. */
  height: number
  /** What a dormer is covered with. Undefined: flat. */
  roof?: 'flat' | 'gable'
}

export interface Building {
  id: ID
  name: string
  /** Position of the building's local origin on the site. */
  origin: Vec2
  /** Rotation on the site, degrees clockwise. */
  rotation: number
  levels: Level[]
  /** The roof over the top storey; none until one is chosen. */
  roof?: Roof
  /**
   * Roofs chosen for other parts of the building — a porch, an extension, a wing —
   * where they are to differ from the one worked out for them. Each belongs to
   * the part of its storey that `at` falls in.
   */
  roofParts?: { levelId: ID; at: Vec2; roof: Roof; /** For the one roof over the whole of an outline, and not one of several over parts of it. */ all?: boolean }[]
  /** For a storey whose outline could take either: whether it has a roof for each part of it, or the one over all of it. Until somebody says, it is the one. */
  roofEach?: Record<ID, boolean>
  /** The attic was taken out on purpose: it is not to be put back. */
  noAttic?: boolean
  /** The same for the attics over lower roofs: the storeys they were over. */
  noAtticOver?: ID[]
  /** What the outside walls are faced with. */
  finish?: WallFinish
  /** One of the finishes in the library, in place of that one, which stays the nearest to it of the five. */
  clad?: ID
  /** Short code used at the front of this building's asset codes, such as B01 or GATE. */
  code?: string
  /**
   * The open ground of a site rather than a building: roads, lighting columns,
   * feeder pillars and anything else out of doors is placed on it. It has one
   * level, at ground, and nothing on it is ever indoors.
   */
  grounds?: boolean
  notes?: string
}

/** A road, path or hard-standing on a site, drawn along its middle (or round its edge, for an area). */
export interface Road {
  id: ID
  name: string
  /** Short code for drawings and schedules, such as R1. */
  code?: string
  kind: 'road' | 'path' | 'parking'
  /** Site plan coordinates. A road or path runs along these; an area is the shape they enclose. */
  pts: Vec2[]
  /** Width of a road or path, metres. */
  width: number
  /** What it is laid with. Undefined: what is usual for its kind. */
  look?: ID
  notes?: string
}

/** What a piece of ground out of doors is: a surface that is walked on, or something that stands along a line. */
export type GroundKind = 'lawn' | 'patio' | 'decking' | 'gravel' | 'paving' | 'bed' | 'pond' | 'steps' | 'fence' | 'hedge' | 'gwall'

/**
 * A piece of the garden or the grounds: a lawn, a patio, a deck, a bed, a pond,
 * a flight of garden steps — or a fence, hedge or wall along a line. Surfaces
 * can stand higher or lower than the ground round about, and can slope.
 */
export interface Ground {
  id: ID
  name: string
  kind: GroundKind
  /** Site plan coordinates. A surface is the shape these enclose; a fence, hedge or wall runs along them. */
  pts: Vec2[]
  /** A surface: how high it is above the ground round about (below it, if negative). A fence, hedge or wall: how tall it stands. Metres. */
  level: number
  /** A surface that slopes, or steps: the height it has climbed to at its far side. Undefined: level all over. */
  to?: number
  /** Which way a slope or a flight of steps climbs, in quarter turns: 0 up the drawing, 1 to the right, 2 down it, 3 to the left. */
  dir?: number
  /** What it is laid with. Undefined: what is usual for its kind. */
  look?: ID
  /** It is a road, a path or a yard that was given a height: whether cars go over it is asked of a cable that goes under. */
  road?: 'road' | 'path' | 'parking'
  notes?: string
}

export type RoofKind = 'flat' | 'gable' | 'hip' | 'mono'
export interface Roof {
  kind: RoofKind
  /** Slope in degrees (not used by a flat roof). */
  pitch: number
  /** How far the roof carries past the walls, metres. */
  overhang: number
  /** Quarter turns: which way the ridge runs, or which side a lean-to falls to. */
  turn?: number
  /** What it is covered with (see surfaces.ts): glass, on a conservatory. Undefined: tiles, or sheeting on a metal building. */
  cover?: ID
  /** That can be seen through, where it is not one of those the app comes with: it has to be known before the library has been fetched. */
  clear?: true
  /** It goes by the sides of the outline as they lie, with a hip a slope to each of them: over a bay, or out from a wall at a slant. */
  facets?: true
  /** A flat one has glass standing up out of the middle of it, as that of an orangery does. */
  lantern?: true
}
export type WallFinish = 'brick' | 'render' | 'stone' | 'timber' | 'metal'

/** Where something sits in the model. */
export interface Placed {
  buildingId: ID
  levelId: ID
  x: number
  y: number
  /** Height above floor, metres. */
  h: number
  /** Facing direction in plan, radians (wall normal for wall-mounted items). */
  angle: number
  /** The pillar, the section of wall that stands out or whatever else it is fixed to, where that is no wall: it goes where that goes. Its place is on the middle of that, as the place of what is on a wall is on the middle of the wall. */
  fixed?: ID
  /** How far out from its place the face is that it is on, where that is not the face of a plain wall: the side of a pillar, or the front of a section that stands out. */
  proud?: number
}

// ───────────────────────── Electrical ─────────────────────────

export type Earthing = 'TN-S' | 'TN-C-S (PME)' | 'TN-C-S (PNB)' | 'TT' | 'TN-C' | 'IT'

export interface Supply {
  earthing: Earthing
  phases: 1 | 3
  u0: number
  frequency: number
  /** External earth fault loop impedance, Ω. */
  ze: number
  /** Prospective fault current at the origin, kA. */
  pfc: number
  fuseBs: string
  fuseType: string
  fuseRating: number
  tailsCsa: number
  earthCsa: number
  bondCsa: number
  bondWater: boolean
  bondGas: boolean
  bondOil: boolean
  bondSteel: boolean
  bondOther: string
  electrodeType: string
  electrodeRa?: number
  dno: string
  mpan: string
  polarityConfirmed: boolean
  /** What somebody has put in, or said is what is there: the rest is only what the sums start with (see supply.ts). Undefined: a job from before this was kept. */
  said?: SupplyBox[]
  /** How Ze and Ipf were come by, as certificates ask. */
  how?: 'Measurement' | 'Enquiry' | 'Calculation'
  electrodeWhere?: string
  /** The connection and continuity of the earthing conductor, and of the main bonding, looked at and found good. */
  earthChecked?: boolean
  bondChecked?: boolean
}

/** One thing to find out about the supply. */
export type SupplyBox = 'earthing' | 'phases' | 'ze' | 'pfc' | 'fuse' | 'tailsCsa' | 'earthCsa' | 'bondCsa'

export type OcpdType = 'MCB' | 'RCBO' | 'MCCB' | 'BS88-2' | 'BS88-3' | 'BS3036' | 'BS1362' | 'BS3871' | 'BS1361'

export interface Ocpd {
  type: OcpdType
  /** The letter on a breaker, or the number on one to BS 3871 (type 1 to 4). */
  curve: 'B' | 'C' | 'D' | '1' | '2' | '3' | '4'
  rating: number
  /** Rated short-circuit capacity, kA. 0 where it has not been read off it yet. */
  ka: number
  /** Maximum Zs from the maker, Ω, for a device the standard tables do not cover. */
  maxZs?: number
}

export type RcdType = 'AC' | 'A' | 'F' | 'B'

export interface Board extends Placed {
  id: ID
  name: string
  kind: 'consumer-unit' | 'distribution-board' | 'switch-fuse' | 'isolator' | 'meter' | 'feeder-pillar'
  phases: 1 | 3
  ways: number
  mainType: 'switch' | 'rcd' | 'mcb' | 'mccb' | 'fuse'
  mainRating: number
  mainBs: string
  mainIdn?: number
  mainRcdType?: RcdType
  /** Rated time delay of an RCD main switch, ms (0 or not set: none). */
  mainDelay?: number
  /** 'origin' or the id of the distribution circuit that feeds this board. */
  fedBy: 'origin' | ID
  /** Measured loop impedance at the board, Ω (overrides the calculated value). */
  zdb?: number
  /** Measured prospective fault current at the board, kA. */
  ipf?: number
  spd: boolean
  spdType: string
  /** The surge device's own window or light was looked at, and shows that it is working. */
  spdOk?: boolean
  /** Poles of the main device, where that is not simply two on one phase. */
  mainPoles?: number
  /** Fuse in, or setting of, the main device, A, where it is not its rating. */
  mainFuse?: number
  /** Phase sequence checked at the board, and right. */
  phaseSeq?: boolean
  /** Polarity checked at the board, and right. */
  polarity?: boolean
  /** False until somebody has said that its main device and surge protection are what is there. Undefined: a board from before this was kept. */
  said?: boolean
  make: string
  notes: string
}

export type CircuitKind =
  | 'ring'
  | 'radial'
  | 'lighting'
  | 'cooker'
  | 'shower'
  | 'immersion'
  | 'heating'
  | 'ev'
  | 'fire'
  | 'distribution'
  | 'motor'
  | 'solar'
  | 'other'

export type RefMethod = 'A' | 'B' | 'C' | 'D1' | 'D2' | 'E' | 'F' | 'G' | '100' | '101' | '102' | '103'

export type CableTypeId =
  | 'te'
  | 'singles70'
  | 'singles90'
  | 'multi70'
  | 'multi90'
  | 'swa70'
  | 'swa90'
  | 'fp'
  | 'flex'

/**
 * Where the indoor part of a cable runs: 'auto' picks the void an electrician
 * would normally use, 'ceiling' is the void above, 'floor' the void under the
 * floor, 'wall' is chased in the wall at accessory height and 'direct' is
 * clipped to the surface straight between the two ends.
 */
export type RouteMode = 'auto' | 'ceiling' | 'floor' | 'wall' | 'direct'

/** How the part of a cable that is out of doors is installed. */
export type OutsideRun = 'buried' | 'duct' | 'catenary' | 'surface'

/** Where one stretch of a route drawn by hand is run. */
export interface Leg {
  in: Exclude<RouteMode, 'auto'>
  /** The storey whose ceiling void, floor void or walls the stretch is in. Undefined: that of the end the cable starts from. */
  levelId?: ID
  /** Height above that storey's floor of a run in or on a wall, metres. Undefined: the height of the accessory. */
  h?: number
}

/**
 * A cable run started from an item and left part-way — taken up to the ceiling,
 * say, to be picked up again from there. Its loose end is shown in every view
 * and can be carried on, or joined to another by tapping one and then the other.
 */
export interface CableTail {
  id: ID
  from: NodeRef
  /** Corners so far, in the plan of the building `from` is in, each with where the stretch arriving at it is run. */
  pts: { at: Vec2; leg: Leg | null }[]
  /** Where the loose end has been taken to: the ceiling void, under the floor, or a height in the wall. */
  end: Leg | null
}

export interface CircuitTest {
  /** Ring end-to-end readings, Ω. */
  r1?: number
  rn?: number
  r2?: number
  /** Highest measured R1+R2 (or R2), Ω. */
  r1r2?: number
  r2only?: number
  /** Insulation resistance, MΩ. */
  irLL?: number
  irLE?: number
  irVolts?: number
  polarity?: boolean
  /** Maximum measured earth fault loop impedance, Ω. */
  zs?: number
  /** RCD disconnection time at IΔn, ms. */
  rcdMs?: number
  rcdButton?: boolean
  afddButton?: boolean
  remarks?: string
  date?: string
  /** What was written down in place of a reading: not applicable, or a limitation. */
  marks?: Partial<Record<ReadingKey, ReadingMark>>
  /** `zs` was worked out from Zdb and the measured R1+R2, not read. */
  zsCalc?: boolean
  /** `r1r2` of a ring was worked out from r1 and r2 as they were read, not read at a socket. */
  rrCalc?: boolean
  /** Readings here that are the expected figures carried over, until somebody measures them or says that they did. */
  expected?: ReadingKey[]
}

export type ReadingMark = 'N/A' | 'LIM'
export type ReadingKey = 'r1' | 'rn' | 'r2' | 'r1r2' | 'r2only' | 'irLL' | 'irLE' | 'zs' | 'rcdMs' | 'ringLN' | 'ringLE'

export interface Circuit {
  id: ID
  boardId: ID
  way: number
  phase: 'L1' | 'L2' | 'L3' | '3P'
  name: string
  kind: CircuitKind
  color: string
  ocpd: Ocpd
  rcd: boolean
  rcdType: RcdType
  rcdIdn: number
  afdd: boolean
  cable: CableTypeId
  csa: number
  cpc: number
  method: RefMethod
  /** Design current Ib, A. When undefined the device rating is used. */
  ib?: number
  /** A car charger that turns itself down when the rest of the house is busy. */
  loadManaged?: boolean
  /** There is a socket on the cooker switch: 5 A more to allow for. */
  cookerSocket?: boolean
  /** Ambient temperature, °C. */
  ambient: number
  /** Temperature of the ground round a buried cable, °C. Undefined: 20. */
  groundTemp?: number
  /** Number of grouped circuits. */
  grouped: number
  /** Length of run enclosed in thermal insulation, mm (0 = none). */
  insulationMm: number
  /** Manual circuit length in metres; when undefined the modelled route is used. A ring: once round it and back, without its spurs. */
  lengthOverride?: number
  /** The longest spur off a ring whose length is typed in, metres. */
  spurLength?: number
  route: RouteMode
  /**
   * Lighting circuits: where the supply loops in. 'light' is loop-in at each
   * ceiling rose with a switch drop (no neutral at the switch); 'switch' loops
   * the supply through the switches and takes a switched feed up to the lights.
   * 'hand' puts in only the cables that are drawn.
   */
  lightWiring?: 'light' | 'switch' | 'hand'
  /** Cables taken out by hand on a circuit that lays itself out: pairs of ends that are not to be joined again unasked. */
  cut?: string[]
  /** Permitted voltage drop %, defaults by circuit kind. */
  maxVd?: number
  test: CircuitTest
  notes: string
}

export interface PointTest {
  /** Measured R1+R2 at this point, Ω. */
  r1r2?: number
  /** Measured Zs at this point, Ω. */
  zs?: number
  /** Ring cross-connected readings, Ω. */
  ringLN?: number
  ringLE?: number
  polarity?: boolean
  note?: string
  /** What was written down in place of a reading. */
  marks?: Partial<Record<ReadingKey, ReadingMark>>
  /** The ones that are expected figures carried over, not measured. */
  expected?: ReadingKey[]
}

export interface Point extends Placed {
  id: ID
  kind: string
  label: string
  /** The one in the library that it looks like. What it is wired, counted and priced as is still its kind. */
  lib?: ID
  circuitId?: ID
  /** What it takes, off its plate: kilowatts, or amps where that is what it says. Undefined: nobody has looked, and the usual figure for its kind is only a guess. */
  kw?: number
  amps?: number
  notes: string
  test: PointTest
  /** How conductors are joined here where that has been said: a connector block for the neutrals behind a switch, say. */
  joins?: Partial<Record<JoinOf, Joint>>
}

/**
 * What a core is used for. The ones a person picks from are phase, permanent
 * live, switched live, neutral, earth, the other phases, and nothing (parked).
 * The rest are how a switched live is told from another in the same cable: the
 * second one (a fan's, say), and the three between two-way switches by the
 * terminal each goes to. They are all just "SL" on the screen.
 */
export type CoreFn = 'L' | 'PL' | 'SL' | 'N' | 'E' | 'L2' | 'L3' | 'spare' | 'SF' | 'S1' | 'S2' | 'COM'
export type JoinOf = CoreFn

/** How a set of conductors is joined at a point. */
export type JoinType = 'terminal' | 'strip' | 'lever' | 'push' | 'crimp' | 'solder'
export interface Joint {
  type: JoinType
  /** Size in amps or number of ways, make, where it is tucked: anything worth knowing. */
  note?: string
}

/** What a cable is, wherever that differs from the rest of its circuit. */
export interface CableSpec {
  type?: CableTypeId
  csa?: number
  cpc?: number
  /** Insulated cores, not counting the earth. */
  cores?: number
  /** A name of its own: Cat 6, CY, bell wire… */
  name?: string
}

export type CableRole = 'feed' | 'switch' | 'switched' | 'strap' | 'link'

/** Lights that come on together, and the switch positions that work them. */
export interface SwitchGroup {
  id: ID
  /** Lights, and fans, switched together. The first is where the supply and the switch cable land. */
  lights: ID[]
  /** One switch is one-way, two is two-way, each one more adds an intermediate. The first is where the supply lands. */
  switches: ID[]
  /** Combined fans and lights whose fan is worked from here, the light being on another set or none. */
  fans?: ID[]
}

export interface NodeRef {
  t: 'b' | 'p'
  id: ID
}

export interface Cable {
  id: ID
  circuitId: ID
  a: NodeRef
  b: NodeRef
  route: RouteMode
  /** Corners of a route drawn by hand, in the 'a' node's building plan coordinates. */
  via: Vec2[]
  /** Routed by hand: the run goes straight from corner to corner through `via`. */
  manual?: boolean
  /**
   * Where each stretch of a hand-drawn route is run: `legs[i]` is the stretch
   * arriving at `via[i]`, and the last one arrives at the 'b' end. A missing
   * entry is run wherever the cable as a whole is (`route`).
   */
  legs?: (Leg | null)[]
  /** How the part of the run that is out of doors is installed. Undefined: not decided yet. */
  outside?: OutsideRun
  /** Depth of a buried run, or height above ground of an overhead or surface one, metres. */
  outsideAt?: number
  lengthOverride?: number
  /**
   * What the cable does. 'feed' carries the supply on (line, neutral, earth).
   * On lighting: 'switch' is a switch drop (permanent live down, switched live
   * back), 'switched' takes the switched live and neutral on to a light, and
   * 'strap' is the 3-core & earth between two-way and intermediate switches.
   */
  role: CableRole
  /** The set of lights this cable switches, for switch drops, switched feeds and strappers. */
  group?: ID
  /** Drawn by hand: it stays as it was drawn, whatever the rest of the circuit does. */
  drawn?: boolean
  /** `role` follows from the cores as they were set by hand, and is not to be worked out again. */
  roleSet?: boolean
  /** Its own type, size or number of cores, where different from the circuit's. */
  spec?: CableSpec
  /** What each core is used for, brown first, where that has been set by hand. It is one wire, so it is the same at both ends. */
  uses?: CoreFn[]
  /** Measured end-to-end reading for this leg, Ω (fault finding). */
  measured?: number
  /** Readings taken on this one leg, conductor by conductor. */
  test?: LegTest
}

/** What was measured on one leg of a circuit, end to end. */
export interface LegTest {
  /** Line, neutral and cpc on their own, Ω. */
  r1?: number
  rn?: number
  r2?: number
  /** Insulation resistance of the leg with both ends disconnected, MΩ. */
  ir?: number
  note?: string
}

// ───────────────────────── Assets & observations ─────────────────────────

export type AssetCategory =
  | 'distribution'
  | 'fire'
  | 'emergency'
  | 'hvac'
  | 'plant'
  | 'ev'
  | 'renewables'
  | 'security'
  | 'it'
  | 'appliance'
  | 'lighting'
  | 'other'

export interface PatRecord {
  date: string
  cls: 'I' | 'II' | 'III'
  visual: boolean
  earthOhm?: number
  irMOhm?: number
  /** The fuse in its plug, amps, or N/A where it has none: as it goes on the certificate. */
  fuse?: string
  /** The voltage its insulation was tested at. */
  irV?: number
  /** Protective conductor or touch current, mA. */
  leakMa?: number
  /** The plug, the lead, and which way round it is wired. Undefined: not said. */
  plug?: boolean
  lead?: boolean
  polarity?: boolean
  /** It was switched on, and did what it is for. */
  works?: boolean
  /** The tester it was done with, and the number on the label that was put on it where that is not its own. */
  with?: string
  label?: string
  /** What was done about it there and then: its fuse changed, taken out of use. */
  did?: string
  result: 'pass' | 'fail'
  by: string
  note: string
  /** On a failure, the condition the asset was in before it, to go back to when it is put right. */
  was?: Asset['condition']
  /** How many months it gave until the next. */
  months?: number
  /** The asset's dates as they stood before it, to go back to when it is corrected or taken off. */
  before?: { last: string; next: string }
}

/** What is known of something that plugs in before anybody has tested it. */
export interface Elec {
  cls: 'I' | 'II' | 'III'
  /** The fuse that belongs in its plug, amps. */
  fuse?: number
  plug?: boolean
  lead?: { m?: number; csa?: number; detachable?: boolean }
  watts?: number
  sort?: 'hand-held' | 'portable' | 'movable' | 'stationary' | 'fixed' | 'IT' | 'lead'
  /** Which of these somebody has read off its plate, or measured. The others are what is usual for one of its kind, as the library has it: something to start from. */
  read?: Partial<Record<'cls' | 'fuse' | 'watts' | 'lead', boolean>>
}

export interface Asset extends Placed {
  id: ID
  name: string
  /** The one in the library that it is one of: what it looks like, and what its number starts with. */
  lib?: ID
  /** Furniture and fittings: it has a number and a place, and is not equipment. It is not counted as such, dated, inspected or tested. */
  plain?: true
  /** The colours chosen for it, where its kind can be had in more than one. */
  tints?: string[]
  /** Of what is a part of the building (see fabric.ts): the finish that it has, out of the library. Undefined: as what it is part of. */
  faced?: ID
  /** Of a section of wall that is only a frame: how wide the frame is, metres. Undefined: all of it is filled in. */
  frame?: number
  elec?: Elec
  tag: string
  category: AssetCategory
  make: string
  model: string
  serial: string
  installed: string
  lastService: string
  nextDue: string
  condition: 'good' | 'fair' | 'poor' | 'defective'
  circuitId?: ID
  /** What it is, from the list of asset types (a lighting column, a feeder pillar…). */
  kind?: string
  /** Its front is where its angle says. Equipment put down before that was kept has its front worked out from the walls round it: see asDrawn. */
  front?: true
  /** The wired point this record belongs to: the two are one thing, and the record follows the point about. */
  pointId?: ID
  /** The board this record belongs to, in the same way (on a site, every board and pillar is on the register). */
  boardId?: ID
  notes: string
  /** Footprint for the 3D box, metres. */
  w: number
  d: number
  ht: number
  pat: PatRecord[]
  /** It was to be tested and could not be: on what day, and why. Gone once it has been. */
  missed?: { on: string; why: string }
}

export type ObsCode = 'C1' | 'C2' | 'C3' | 'FI' | 'NOTE'

export interface Observation {
  id: ID
  /** Blank until one is chosen. With no code, or no words, it is only begun: it goes on no certificate and to no customer. */
  code: ObsCode | ''
  text: string
  /** Where it is, typed by hand. Blank: as the plan has it, from what it was put down on. */
  where: string
  buildingId?: ID
  levelId?: ID
  x?: number
  y?: number
  h?: number
  /** The item it was put down on, which says where it is and which circuit it is on. */
  on?: { t: 'point' | 'board' | 'asset'; id: ID }
  circuitId?: ID
  created: string
  resolved: boolean
  /** What the app had found, where it was written up from a fault: so that the same one is not written up twice. */
  from?: string
  /** The item of the inspection schedule it stands against, for the reports it goes on. */
  item?: string
}

// ───────────────────────── Certificates ─────────────────────────

/** A certificate that came from somewhere else: the PDF it is, and what the lists go by. */
export interface CertFile {
  /** What the PDF is kept under, beside the photos. */
  id: ID
  name: string
  pages: number
  /** In bytes. */
  size: number
  /** The PDF as it came in, where its page of circuits has been laid out again since (src/certs/again.ts). The same as `id`: it is to stay as it came in. */
  was?: ID
  /** The same for the same file, so that one brought in twice is noticed. */
  mark?: string
  /** What it is, where it is not one of the forms here: "Gas safety record". */
  kind?: string
  /** Who issued it. */
  by?: string
  result?: 'ok' | 'bad'
  /** When it says the next inspection is due, yyyy-mm-dd. */
  due?: string
}

/** Where a certificate that was copied from one made in another app came from: every box of it is here, and the PDF it was read from is kept with it. */
export interface CertFrom {
  /** The app it was made in: "Tysoft EasyCert". */
  app: string
  /** The PDF it was read from. */
  pdf: Pick<CertFile, 'id' | 'name' | 'pages' | 'size' | 'mark'>
  /** The day it was copied. */
  at: string
  /** The standards it was issued to, each with its edition, in its own words: all that stands in the line for them, where a copy made before has only the Wiring Regulations. And the model form it was made after. */
  standard: string
  model?: string
  /** Its title, where that says more than the form's own: "… up to 100A supply". */
  title?: string
  /** And the title of its schedule of inspections. */
  schedule?: string
  /** Nothing is to be printed about where it came from. */
  quiet?: true
  /** The parts and the signatures of the form here that the original has not got ("boards", "sig:customer"): they are left out of the copy. */
  without?: string[]
  /** What stands over a signature on the original ("sig:customer"), or where a part here has words of its own, where that is anything else than what the form here says: '' where nothing does. And what stands where no observations are listed ("obs:none"), where the original does not say that there are none. */
  says?: Record<string, string>
  /** What whoever brought it in should look at, for as long as nobody has. */
  see?: string[]
  /** What stood in a box that it cannot have meant, and what was put there in its place: `at` is the box, as the editor marks it ("b0:r3:type"). */
  fixed?: { at: string; was: string; now: string }[]
}

export interface Certificate {
  /** The observations it marked as put right when it was issued: taken out of the job, they are open again. */
  settled?: ID[]
  id: ID
  formId: string
  number: string
  status: 'draft' | 'complete' | 'issued'
  created: string
  updated: string
  issued?: string
  /** Field values keyed by field id; see certs/schema.ts. */
  data: Record<string, unknown>
  /** The circuits this certificate is for. Not set: the installation as a whole. Settled when it is issued. */
  covers?: ID[]
  /** How many times it has been amended since it was first issued: 1 prints as "Rev A". */
  rev?: number
  /** An amendment: the issued certificate it takes the place of. */
  replaces?: ID
  /** An issued certificate that has since been amended: the one that took its place. */
  replacedBy?: ID
  /** The day the first issue went out, kept through every amendment. */
  firstIssued?: string
  /** Who issued it, as Settings stood on the day, so that later changes there leave an issued certificate alone. */
  snapshot?: CertSnapshot
  /**
   * When it was last filled from the project, and a mark of the circuits and readings as they then stood.
   * `got` is what the project gave, so that a box changed there can be told from one typed over here.
   * `afresh`: it was started with the readings blank, and the ones in `got` are from an earlier visit.
   */
  pulled?: { at: string; mark: string; got?: Record<string, unknown>; afresh?: boolean }
  /** What the check before issue raised and the person issuing it accepted. */
  accepted?: string[]
  /** Things the check before issue raised that were waved away one by one, in its words: from before they were ticked by what they are. */
  away?: string[]
  /** What the check pointed out on it, and somebody has looked at and says is right as it is. A circuit that came from the job has that on the job. */
  checked?: Record<string, Checked>
  /** It was for the whole installation: `covers` then holds the circuits there were on the day it was issued. */
  whole?: boolean
  /** The photos printed with it, settled when it is issued: which, the number of the observation each belongs to, and the words under it. */
  photos?: { id: ID; item: number; caption: string }[] // `item` 0: of the job as a whole
  /** An amendment: why it was made, and what differs from the one it replaces, settled when it is issued. */
  reason?: string
  changes?: string[]
  /** The report it follows from: the one whose faults it confirms were put right. */
  about?: ID
  /** Work that has to be notified to building control, or through a scheme. Kept beside the certificate, not printed on it. */
  notice?: { needed: boolean; sent?: string; ref?: string }
  /** Observations written only on this certificate that have since been dealt with, by their words. Kept beside it, not printed on it. */
  dealt?: string[]
  /** And those brought back by hand after a confirmation of remedial work said that they were done. */
  reopened?: string[]
  /** Brought in from outside: the certificate itself is this PDF, and `data` has only who and where it is for. */
  file?: CertFile
  /** Copied, box for box, from a certificate made in another app. */
  from?: CertFrom
  /** Which layout of its form it went out on: 2 has the boxes and numbers of July 2026 (src/certs/second.ts), 3 and 4 those of January 2027, which 4 prints in numbered boxes (src/certs/pdf.ts) and 3 as it did before that (src/certs/pdfThird.ts). Not set: the first (src/certs/before.ts). Settled when it is issued. */
  laid?: 2 | 3 | 4
  /** When its PDF last went to somebody, and to whom where that is known. `before`: the others that have had it, the last of them first. */
  sent?: { at: string; to?: string; before?: { at: string; to?: string }[] }
  /** While it is being written: the boxes the job took from this certificate, which it goes on taking from it. */
  gave?: string[]
  /** The boxes that say something else than the job on purpose, so that it is not pointed out again. */
  apart?: string[]
  /** While it is being written: which boxes were given the answer they nearly always have (see usualIn.ts). `off`: those were taken out again, and none are to be put in. */
  usual?: { put: string[]; off?: true }
  /** While it is being written: what was in the boxes whose question has been answered otherwise since, for if that comes back (see boxesFollow in certs/schema.ts). */
  putBy?: Record<string, unknown>
}

/** The company block, logo and engineer printed on an issued certificate. */
export interface CertSnapshot {
  company: Settings['company']
  engineer?: { name: string; position: string }
  at: string
  /** The number of the job that it was for. */
  job?: string
}

// ───────────────────────── Progress on the job ─────────────────────────

/** One stage of the work, and how far on it is. */
export interface JobStage {
  id: ID
  name: string
  /** How much of the whole job this stage is, against the others (any unit: hours, days, a share). */
  weight: number
  /** Per cent complete, 0 to 100. */
  done: number
  /** On a site, the building this stage is for. Undefined: the job as a whole, or the site works. */
  buildingId?: ID
}

/** What was done on one working day, filled in by the engineer at the end of it. */
export interface DayLog {
  id: ID
  /** yyyy-mm-dd */
  date: string
  engineer: string
  /** Hours worked that day, by everyone together. */
  hours: number
  /** How many were on the job. */
  people: number
  /** What was done. */
  notes: string
  /** Anything holding the job up, or needed for tomorrow. */
  holdUps: string
  /** The note that was made of it, which can be ticked off. */
  held?: ID
  /** The invoice its hours have been put on. */
  billed?: ID
  /** Where each stage stood at the end of the day: stage id → per cent complete. */
  stages: Record<ID, number>
  /** The whole job's per cent complete at the end of the day. */
  overall: number
  /** How much of the whole job the day added, in per cent. */
  gain?: number
}

export interface JobProgress {
  /** yyyy-mm-dd */
  start?: string
  /** The date the job is to be finished by, yyyy-mm-dd. */
  due?: string
  /** The kind of job it is, which its stages came from. */
  kind?: string
  stages: JobStage[]
  days: DayLog[]
}

// ───────────────────────── Project ─────────────────────────

/** The day a job is booked in for, and for how many days where that has been said. */
export interface Booked {
  /** yyyy-mm-dd */
  day: string
  days?: number
}

/** How far along a job is, from the first price to being paid for it. */
export type JobStatus = 'quoted' | 'booked' | 'on' | 'finished' | 'invoiced' | 'paid'

export interface Party {
  name: string
  address: string
  postcode: string
  phone: string
  email: string
}

export interface Project {
  id: ID
  name: string
  ref: string
  client: Party
  siteAddress: string
  sitePostcode: string
  occupier: string
  premises: 'domestic' | 'commercial' | 'industrial' | 'other'
  /** Where the job has got to. Undefined: not being kept. */
  status?: JobStatus
  booked?: Booked
  /** What was last chosen to go in a customer's copy. */
  share?: ShareOpts
  /** A single building, or a site of several with roads and equipment out of doors between them. */
  kind?: 'house' | 'site'
  /** Nothing is drawn on this job: it is only here for its certificates, or for a quote or an invoice. Taken off when a build is wanted. */
  only?: 'certs' | 'paper'
  /** Another firm's job, opened by the creator from their account: whose it is, and what they know it as. */
  from?: { firm: ID; id: ID; name: string; company?: Partial<Settings['company']> }
  /** One of the app's own examples, or a copy of one: everybody in it is made up. */
  example?: ExampleId | 'house' | 'plots'
  created: string
  updated: string
  /**
   * The last change to it was only heard from elsewhere (an answer to a quote, or something ticked off by whoever is doing it), and
   * every device puts that on for itself: when that was, and when somebody last did something to it.
   */
  heard?: { at: string; was: string }
  supply: Supply
  buildings: Building[]
  boards: Board[]
  circuits: Circuit[]
  points: Point[]
  cables: Cable[]
  /** Which switches work which lights. */
  switching: SwitchGroup[]
  /** Roads, paths and hard-standings on the site. */
  roads?: Road[]
  /** The garden and the grounds: lawns, patios, decking, beds, ponds, steps, fences and hedges. Later ones lie over earlier ones. */
  ground?: Ground[]
  /** Cable runs left part-way, waiting to be carried on or joined. */
  tails?: CableTail[]
  /** Stages of the work and the daily log of how far on it is. */
  progress?: JobProgress
  assets: Asset[]
  /** How far each run of asset numbers had got when what had the last number in it was taken away: that number is not given to anything else. */
  numbered?: Record<string, number>
  /** A copy of each thing from somebody's own library that is used on this job, so that it looks the same wherever the job goes. What comes with the app is not copied. They are as they came, whoever they came from: they are had by way of libOf or thingsIn (library.ts), which read them first. */
  lib?: LibThing[]
  observations: Observation[]
  certificates: Certificate[]
  /** Added to modelled cable lengths for terminations and slack, %. */
  slackPct: number
  notes: string
  /** Notes, things to do and hold-ups, each pinned to what it is about. */
  notebook?: Note[]
  /** What needs doing, explained one step at a time with pictures of the drawing (see explain.ts). On a customer's copy these are their own. */
  explains?: Explain[]
  /** What the customer has asked for in the app that has been put on it already, so that each is only put on once. */
  asked?: ID[]
  /** What the customer would like, shown where they would like it (see wishes.ts). None of it is on the drawing yet. */
  wishes?: Wish[]
  photos?: Photo[]
  /** What the job is priced at, and any more quotes and invoices on it (see papers.ts). */
  quote?: Quote
  quotes?: Quote[]
  /** What was used on it beyond what is drawn, and what is still to be got. */
  extras?: Extra[]
  /** What its printed drawings are known by, where that has been changed. */
  drawings?: DrawingInfo
  /** Control and wiring diagrams that can be switched on and watched working. */
  schematics?: Schematic[]
  /** What the app pointed out and nobody wants to hear about. */
  away?: Away
  /** What it pointed out, and somebody has looked at and says is right as it is (see checked.ts). */
  checked?: Record<string, Checked>
  /** Set on a copy handed to a client: it can be looked at and searched, never changed. */
  shared?: SharedCopy
}

/** What is written in the corner of the printed drawings of a job. Whatever is not here is made up for it (see print/sheets.ts). */
export interface DrawingInfo {
  /** The drawing number. */
  no?: string
  rev?: string
  /** The day of that revision. */
  date?: string
  /** Who drew it. */
  by?: string
}

/** Checks and faults that have been put away (see away.ts). */
export interface Away {
  /** One at a time, by what each is, with the words it had. */
  one?: Record<string, { title: string; text: string; at: string }>
  /** Every one of a kind. */
  kinds?: Record<string, { title: string; text: string; at: string }>
  /** The drawing is not to scale: nothing worked out from the lengths on it counts. */
  loose?: boolean
}

/** What something that was looked at went by: the things it was about, and its figures. */
export interface Basis {
  of?: string[]
  n?: number[]
}

/** Something the app pointed out that is right as it is: who says so, when and why, with the words it had (see checked.ts). */
export interface Checked {
  by?: string
  at: string
  why?: string
  title: string
  text: string
  mark?: Basis
}

// ───────────────────────── Photos ─────────────────────────

/** What a photo can be of: anything a note can be pinned to, and what notes, observations and the daily log hold themselves. */
export type PhotoOn = NoteOn | 'obs' | 'note' | 'day'

/** A photo of the job. The picture itself is kept on its own, under this id: only what is known about it is held here. */
export interface Photo {
  id: ID
  on: { t: PhotoOn; id?: ID; part?: number }
  caption?: string
  created: string
  w: number
  h: number
  /** Kept out of the client's copy. */
  private?: boolean
}

// ───────────────────────── Prices ─────────────────────────

/** What the electrician pays for one of something, and how long one takes to fit. */
export interface Price {
  cost?: number
  mins?: number
}

/** How the electrician prices work: carried from job to job. */
/** An account to be paid into, as it was typed. */
export interface Bank {
  name?: string
  /** Which bank it is with. */
  at?: string
  sort?: string
  account?: string
}

export interface Trade {
  /** By what it is: the key of a line in the materials list. */
  prices: Record<string, Price>
  /** Labour, £ an hour. */
  rate: number
  /** Added to the cost of materials, %. */
  markup: number
  /** VAT, %. Undefined: not registered for VAT. */
  vat?: number
  /** The customer accounts for the VAT (the building-trade reverse charge). */
  reverse?: boolean
  vatNo?: string
  /** Days a quote stands for, and days an invoice is to be paid in. */
  validDays: number
  dueDays: number
  /** How much the customer sees: one price, a price for each part, or every line. */
  detail: 'total' | 'sections' | 'lines'
  terms: string
  /** The account an invoice is paid into, and anything else about paying: both are printed on it. */
  bank?: Bank
  payTo: string
  quoteSeq: number
  invoiceSeq: number
}

/** A quote, or an invoice that never had one, as it is listed. */
export interface PaperLine {
  id: ID
  title: string
  no: string
  date: string
  until: string
  total: number
  /** The same before VAT. Left out of a line that was made before it was kept: the job itself has it. */
  net?: number
  direct?: true
  step: 'draft' | 'sent' | 'accepted' | 'declined'
  sent?: string
  answer?: string
  /** When the customer's own answer was last taken in. */
  answered?: string
  asked?: string
  of?: ID
  /** `total` and `net`: what it comes to, where that is not the whole of the quote. */
  invoice?: { no: string; date: string; due: string; step: 'draft' | 'sent' | 'paid'; paid: number; total?: number; net?: number; asked?: string }
}

/** One line of what was counted for a quote, with what it cost and how long it took then (see quote.ts). */
export interface HeldRow {
  key: string
  group: 'cable' | 'item' | 'device' | 'board' | 'connector'
  label: string
  kind?: string
  qty: number
  cost?: number
  mins: number
  guess?: true
}

/** So many of something proposed in one place, with anything said about it. */
export interface ProposedAt {
  where: string
  kind: string
  n: number
  words?: string
}

/** A price for this job, or for some of it, and the invoice made from it. */
export interface Quote {
  /** Missing on one made before a job could have several. */
  id?: ID
  /** What it is for, where that is not simply the job. */
  title?: string
  /** Only what is typed on it: nothing is counted from the drawing. */
  plain?: boolean
  /** An invoice with no quote before it. */
  direct?: boolean
  number: string
  /** yyyy-mm-dd */
  date: string
  validDays: number
  /** The circuits it is for. Undefined: the whole job. */
  covers?: ID[]
  /** What it is for, where that is work shown on the drawing and not a part of it yet (see proposed.ts). */
  proposes?: ID[]
  /** Without the drawing at the end that shows where it goes. */
  noDrawing?: true
  /** Lines of the materials list left out of the price, and quantities changed by hand. */
  skip?: string[]
  qty?: Record<string, number>
  /** Anything added by hand. */
  lines: { id: ID; text: string; qty: number; unit?: string; price: number }[]
  /** Hours charged for. Undefined: as worked out. */
  hours?: number
  /** One of several invoices for a job priced on another quote: which, and whether it was asked for before the work began. */
  of?: ID
  part?: 'deposit' | 'part'
  rate: number
  markup: number
  vat?: number
  reverse?: boolean
  discount?: number
  detail: Trade['detail']
  /** What the work is, and what is not included. */
  intro?: string
  excludes?: string
  /** What is included, where the words worked out from the drawing were not the ones wanted. Empty: nothing is said. */
  includes?: string
  terms: string
  /** Its date was put in by hand, so sending it on another day does not change it. */
  dated?: boolean
  /** yyyy-mm-dd they were last asked for an answer. */
  asked?: string
  /** When it was sent, and what it came to then. */
  sent?: { at: string; total: number }
  /**
   * What it was worked out from, and by whom. Once it or its invoice has been sent this is what it goes by, so that
   * changing the drawing or the price list does not change it; and it is what anybody else who opens the job has to go by.
   */
  held?: { by?: string; rows: HeldRow[]; bank?: Bank; payTo?: string; vatNo?: string; where?: string; at?: ProposedAt[] }
  /** yyyy-mm-dd it was accepted, or turned down. */
  accepted?: string
  declined?: string
  /** When the customer answered in their own account, once that has been taken in: it is not taken in twice. */
  answered?: string
  invoice?: {
    number: string
    date: string
    dueDays: number
    /** yyyy-mm-dd it was sent. */
    sent?: string
    /** What it came to when it was sent, or paid. */
    total?: number
    /** Paid so far, a deposit included, £. */
    paid?: number
    /** What had been paid before it was marked as paid in full. */
    before?: number
    dated?: boolean
    /** yyyy-mm-dd they were last reminded of it. */
    asked?: string
  }
}

/** Something got in for a job, or still to be got: put in as it is thought of, from the daily log or the list of materials. */
export interface Extra {
  id: ID
  text: string
  qty: number
  at: 'order' | 'ordered' | 'used'
  /** The day it was written down in the daily log. */
  day?: string
}

// ───────────────────────── Notes ─────────────────────────

/** What a note can be pinned to. `job` is the build as a whole. */
export type NoteOn = 'job' | 'building' | 'level' | 'room' | 'wall' | 'opening' | 'stair' | 'roof' | 'roofwin' | 'board' | 'circuit' | 'point' | 'cable' | 'asset' | 'road' | 'ground' | 'cert'
/** What something written down is about. */
export interface About {
  t: NoteOn
  id?: ID
  /** Which part of a room, where it was put on one of them. */
  side?: 'wall' | 'floor' | 'ceiling'
  /** Which of the roofs of a building, in the list of them that `roofForm` makes. */
  part?: number
}
/** A plain note, something to do, something held up waiting for someone, or a snag to put right. */
export type NoteKind = 'note' | 'todo' | 'waiting' | 'snag'

export interface Note {
  id: ID
  text: string
  kind: NoteKind
  /** Who is being waited for: the plumber, the builder, a delivery. */
  who?: string
  /** Dealt with. A plain note is kept for reference and is never outstanding. */
  done?: boolean
  doneAt?: string
  on: About
  /** Where it was put down, if that is how it was made: on the plan, or in 3D with how high up. */
  at?: { buildingId: ID; levelId: ID; x: number; y: number; h?: number }
  /** Shown in the copy shared with the client. */
  client?: boolean
  due?: string
  /** Who wrote it. */
  by?: string
  /** What the app had pointed out, where it was made from that: so that it is not said twice. */
  from?: string
  created: string
  updated?: string
  /** What it is about and where that is, in words, as it was when it last went to the account: for a list of everybody's notes, which is made without opening the jobs. */
  place?: string
}

/** Something drawn on the picture of a step. Everything is a part of the picture's own width and height, 0 to 1, but for the size of a ring, which is a part of its width. */
export type Mark =
  | { t: 'ring'; x: number; y: number; r: number }
  | { t: 'arrow'; x: number; y: number; x2: number; y2: number }
  | { t: 'line'; pts: number[] }
  /** A place with a letter, for the words to go by: from A to B. */
  | { t: 'pin'; x: number; y: number; name: string }

/** Where the drawing was looked at from, to look at it from there again. */
export type Looked =
  | { mode: '2d'; buildingId: ID; levelId: ID; face?: 'plan' | 'ceiling' | 'floor'; /** The middle of what was on the screen, on the plan, and how many metres across it was; and down, so that all of it is on a screen of another shape as well. */ x: number; y: number; w: number; h?: number }
  | { mode: 'wall'; buildingId: ID; levelId: ID; /** One wall, seen square-on. */ wall: { a: Vec2; b: Vec2; roomId?: ID; side?: number; out?: boolean } }
  | { mode: '3d' | 'walk'; /** What it was looked at from, and what was looked at, in the 3D. On foot the first is the floor stood on. */ eye: [number, number, number]; to: [number, number, number]; buildingId?: ID; levelId?: ID; /** From outside, with the whole building there and not cut away to a storey. */ whole?: boolean; /** How many metres across, and down, there were to be seen at what was looked at: on a screen of another shape it is stood further back from. */ w?: number; h?: number }

/**
 * What is pointed out on the drawing in a scene: something that is there, the cable between any two places, something read there, or
 * a place with a letter to go by. `name`: what it was called as it was put in, for a copy that has not got it.
 */
export type Lit =
  | { id: ID; t: 'thing'; on: About; name?: string }
  /** `cables`: the ones it goes along, the first of them from `a`. */
  | { id: ID; t: 'leg'; a: NodeRef; b: NodeRef; cables: ID[]; name?: string }
  /** `key`: which reading it is. Nothing: one that was typed in. `say`: how it is said, as it was then. */
  | { id: ID; t: 'reading'; on: About; key?: string; say: string; name?: string }
  /** `kind`: what is to go there, as it is called in the catalogue. */
  | { id: ID; t: 'place'; at: NonNullable<Note['at']>; letter: string; kind?: string; say?: string }

/** A photo that goes with a scene, and what is pointed out on it. */
export interface ScenePhoto {
  id: ID
  w: number
  h: number
  marks?: Mark[]
}

/** Where the words of a scene are on the drawing: how far across and down what is left of it beside them, 0 to 1, so that what is in a corner is in it at any size; and how much of it they take up. */
export interface PanelAt {
  x: number
  y: number
  w: number
  h: number
}
/** On a wide screen and on a narrow one they are laid out each in its own way: a phone that folds goes from the one to the other, and back. */
export type PanelPlaces = Partial<Record<'wide' | 'narrow', PanelAt>>

/** One scene of a job: the drawing as it is looked at, with something on it pointed out, and what needs doing there. */
export interface ExplainStep {
  id: ID
  /** The picture, kept as photos are, and its size. Empty: it has not been taken yet, and is the first time the scene is gone to. */
  pic: ID
  w: number
  h: number
  view: 'plan' | 'wall' | '3d' | 'walk' | 'photo'
  /** What it is about, and what that was called when the picture was taken. Nothing: the view as a whole. */
  on?: About
  name?: string
  /** Where on the drawing that is. */
  at?: Note['at']
  marks: Mark[]
  words: string
  from?: Looked
  /** What is pointed out on the drawing itself. Not set: one from before this was kept, where it is what `on` says. */
  lit?: Lit[]
  /** Of what is fitted and wired, only that is shown. */
  alone?: boolean
  panel?: PanelPlaces
  photos?: ScenePhoto[]
  /** What the picture shows, in short (see showsOf in scenes.ts): with something else pointed out, or looked at from elsewhere, another is taken. */
  shows?: string
  /** The day it was done. */
  done?: string
  /** What it was like when it came from a customer, in short: what has been changed in it since is the electrician's, and stays. */
  came?: string
  told?: Told
}

/** What was last heard from Certiphase about something being done: when it was said there, and whether it then stood as done here. */
export interface Told {
  at: string
  done: boolean
}

/** A job on a build, told in scenes one after another. */
export interface Explain {
  id: ID
  name: string
  /** What else there is to know before going: how to get in, what to bring. */
  say?: string
  by?: string
  created: string
  updated?: string
  steps: ExplainStep[]
  /** The folder it is in, among the jobs on this build. */
  folder?: string
  /** Who is to do it, and the day it is wanted by. */
  who?: string
  due?: string
  urgent?: boolean
  /** The day it was finished with, whatever was ticked. */
  closed?: string
  /** Shown in the copy shared with the client. */
  client?: boolean
  /** The customer's request that it came with, and what all of its scenes were like then, in short. */
  ask?: ID
  came?: string
  /** A customer's own, made on their copy; and once they have sent it, the request it went with. */
  own?: boolean
  sent?: ID
  /**
   * For whoever has the company's jobs in Certiphase as well (account/goesOver.ts): what the job that is made for it there goes by, or nothing
   * at all in it where it is not to be there; and the one there that it is only a part of, which comes before that. Not set: nobody has said.
   */
  over?: string
  within?: string
  told?: Told
}

/** Who a read-only copy came from, and when it was made. */
/** What goes in the copy of a job that is handed over. */
export interface ShareOpts {
  /** Which certificates go with it. */
  certs: 'issued' | 'all' | 'none'
  /** Measured test results, as well as the design figures. */
  readings: boolean
  /** The remarks typed against rooms, items and circuits. */
  remarks: boolean
  /** Photos of the job, other than those marked to be kept out. */
  photos: boolean
  /** How far on the job is, stage by stage. */
  progress: boolean
  /** The day-by-day log of who did what. */
  dayLog: boolean
}

export interface SharedCopy {
  by: { name: string; phone: string; email: string; website: string; logo: string }
  at: string
  /** What was chosen to go in it, so that bringing it up to date chooses the same again. */
  o?: ShareOpts
  /** Copies handed over together (a client with several buildings) carry the same pack id. */
  pack?: ID
  /** Only to see one note, or one explained job, that another engineer has shared: what that goes by in the account. It is not kept with the jobs. */
  look?: ID
}

/** A certificate as it is listed, without its job being opened (see certs/lines.ts). */
export interface CertLine {
  id: ID
  formId: string
  /** Which cut of its form it is on, where that has more than one. */
  variant?: string
  /** Its number, with the revision. */
  no: string
  status: 'draft' | 'complete' | 'issued'
  updated: string
  issued?: string
  /** The day that the first of it went out, on an amendment that went out on another. */
  first?: string
  /** When the next inspection falls due, unless a later certificate has done it. */
  due?: string
  result?: 'ok' | 'warn' | 'bad'
  /** What that is called on this one, where not every certificate on its form calls it the same. */
  says?: string
  covers?: string
  /** Who and where it is for, where that is not simply the job's. */
  client?: string
  address?: string
  /** Replaced by an amendment. */
  old?: true
  /** Brought in as a PDF: what it is, where it is not one of the forms here. */
  file?: string | true
  /** Copied from one made in another app. */
  from?: true
  /** Who issued one that was brought in: blank where that is not known. */
  by?: string
  /** The job has changed since it was filled in. */
  moved?: true
  /** Still to be notified to building control, or through a scheme, or sent to the network operator that it is a notice for. */
  notify?: true
  /** As it is on the certificate itself: whom it went to last, and before that. */
  sent?: Certificate['sent']
}

export interface JobToDo {
  id: ID
  name: string
  /** The day it is wanted by. */
  due?: string
  urgent?: true
  who?: string
}

export interface ProjectMeta {
  id: ID
  name: string
  ref: string
  siteAddress: string
  postcode?: string
  clientName: string
  created?: string
  updated: string
  /** When somebody last did something to it, where what has happened since was only heard from elsewhere. */
  work?: string
  counts: { buildings: number; circuits: number; points: number; certificates: number }
  kind?: 'house' | 'site'
  /** There is something drawn on it. */
  drawn?: true
  /** Left out for a home. */
  premises?: Project['premises']
  only?: 'certs' | 'paper'
  /** Who it is for, with how to reach them: offered wherever a customer is asked for. */
  client?: Party
  /** Its quotes and invoices, and where each has got to. */
  papers?: PaperLine[]
  certs?: CertLine[]
  /** The day it is booked in for, and how many days. */
  booked?: Booked
  /** The last day written up in its log, and the soonest that any of its equipment is due a service or a test. */
  logged?: string
  kit?: string
  /** Per cent of the job done, where progress is being kept. */
  progress?: number
  /** Notes, issues and hold-ups still asking for something to be done, and the days the ones with a date are due. */
  open?: number
  /** What the app sees that is to be put right or checked, and nobody has answered yet: counted a moment after the job is left alone. */
  look?: number
  dues?: string[]
  /** What those notes say, with the day each is due. */
  todo?: { id: ID; due: string; text: string }[]
  /** The jobs on it that are still to be done, as far as a list of everything there is to do wants them. */
  jobs?: JobToDo[]
  status?: JobStatus
  /** Another firm's job, opened from their account. */
  from?: { firm: ID; id: ID; name: string }
  /** A copy of one of the app's own examples: nothing on it is really owed or due (see `isExample`). */
  example?: true
  /** A read-only copy handed over by someone else: who it came from. */
  sharedBy?: string
  sharedAt?: string
  /** The quotes that it shows the work of, where it would go. */
  shows?: { paper: ID; no: string }[]
  /** How to reach them. */
  sharedReach?: { phone: string; email: string; website: string }
  /** The pictures it needs, so that none is thrown away while a build still has it. */
  pictures?: ID[]
}

// ───────────────────────── Settings ─────────────────────────

export interface Engineer {
  id: ID
  name: string
  position: string
  signature: string
}

export interface Settings {
  company: {
    name: string
    address: string
    postcode: string
    phone: string
    email: string
    website: string
    scheme: string
    registration: string
    logo: string
  }
  engineers: Engineer[]
  instruments: {
    mft: string
    continuity: string
    insulation: string
    loop: string
    rcd: string
    electrode: string
  }
  theme: 'dark' | 'light'
  certSeq: number
  /** The next job number, where there is no account to give them out (jobno.ts): they start again each year. */
  jobSeq?: { year: number; next: number }
  welcomed: boolean
  /** Point out wiring that looks unusual, and routes that look awkward. Off unless it is asked for: the wiring is taken as drawn. */
  hints?: boolean
  /** Do without the AI: there is nothing of it to be seen. */
  noAi?: boolean
  /** When every build was last backed up to a file. */
  lastBackup?: string
  /** Wording used before, offered again as it is typed: observation text, limitations, descriptions of work. Field id → what was typed, newest first. */
  phrases?: Record<string, string[]>
  /** The trades and people notes have been left waiting on, to pick from again. */
  trades?: string[]
  /** The company this copy of the app was put up for has been filled in. Once only, so that it can be changed or taken out. */
  builtIn?: boolean
  /** Prices, rates and terms, used again on every job. */
  trade?: Trade
  /** Certificates part-filled, to start others from. */
  templates?: CertTemplate[]
  /** Which folder each job is kept in, what is pinned, and what has been put in the archive. */
  filing?: Filing
  /** What has been put away from the list of what there is to do, so that it does not come back. */
  putBy?: string[]
  /** The kinds of item picked lately that are not in the tray as a rule, newest first: kept to hand there on every job. */
  recentKinds?: string[]
  /** The usual points for each kind of room, where somebody's own are not what the app starts with: how many more or fewer of a thing, and whether it is ticked. */
  usual?: Partial<Record<RoomType, Record<string, { by?: number; on?: boolean }>>>
  /** What was put in lately out of the library, newest first: offered again before all the rest of it. */
  recentThings?: ID[]
  /** What somebody has made for the library, kept here until the account has it. It is read before it is shown (see thingsIn in library.ts). */
  myThings?: LibThing[]
}

/** A folder for jobs. One that has been taken away is kept as a line that says so, so that another device does not bring it back. */
export interface Folder {
  name: string
  /** The folder that it is in itself. */
  in?: ID
  /** When it was last changed: between two devices the later one counts. */
  at: string
  gone?: boolean
}
/** Where one job is kept. */
export interface Filed {
  in?: ID
  pin?: boolean
  /** Put in the archive. */
  away?: boolean
  at: string
}
/** How somebody likes to keep their jobs. It is no part of any job, so none of it goes to a client or to another engineer. */
export interface Filing {
  folders: Record<ID, Folder>
  jobs: Record<ID, Filed>
}

/** How a form is filled in before a job starts: wording, usual circuits, outcomes. Nothing about any one job. */
export interface CertTemplate {
  id: ID
  name: string
  formId: string
  data: Record<string, unknown>
  created: string
  updated: string
}

/** Something to be done, shown at the place it is to be done: by a customer who would like it, or by an electrician to price it. */
export interface Wish extends Placed {
  id: ID
  /** One of the kinds in the catalogue, or 'other': something in their own words. */
  kind: string
  words?: string
  /** What it is about, where it is to do with something that is there already. */
  on?: { t: 'point' | 'board' | 'asset'; id: ID }
  /** The request it was sent with. Not set: it has not been sent. */
  ask?: ID
  /** What it is on the electrician's drawing, once it has been put there. */
  got?: ID
  /** The electrician has left it out. */
  out?: true
  /** On a customer's copy: it is on this quote, which they have been sent. `off`: they have said no to it. */
  offer?: { paper: ID; no: string; off?: true }
}

export type Selection =
  | { t: 'room'; id: ID }
  | { t: 'opening'; id: ID }
  | { t: 'roofwin'; id: ID }
  | { t: 'point'; id: ID }
  | { t: 'board'; id: ID }
  | { t: 'asset'; id: ID }
  | { t: 'cable'; id: ID }
  | { t: 'obs'; id: ID }
  /** A note put down on the plan. */
  | { t: 'note'; id: ID }
  /** Something a customer would like there. */
  | { t: 'wish'; id: ID }
  | { t: 'building'; id: ID }
  /** One of the roofs of a building: `part` is which of them, in the list of them that `roofForm` makes. */
  | { t: 'roof'; id: ID; part: number }
  | { t: 'wall'; id: ID }
  | { t: 'stair'; id: ID }
  | { t: 'road'; id: ID }
  | { t: 'tail'; id: ID }
  | { t: 'ground'; id: ID }
  | null
