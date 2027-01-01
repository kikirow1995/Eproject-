// Every sort of look there is, in one list: what a card of many of them is called, what it is filed under, and what it becomes when
// it is written up. The page, the AI and the guide all read it here. A code is for ever: it is part of what a look was put away or
// ticked off under on people's jobs, so one is never used again for something else.

export interface Sort {
  /** What it is called when there are many of it: "Stairs that are steep". */
  name: string
  group: 'wiring' | 'design' | 'build' | 'place' | 'asset' | 'unfinished'
  /** The code that it is given when it is written up as an observation. False: it is about the building or what stands in it, and is made a plain note, so that it never lands on a report of the wiring. */
  obs: 'C2' | 'C3' | 'FI' | false
}

const TABLE = {
  // ── cables (cables.ts)
  kx: { name: 'Cables across a door or a window', group: 'wiring', obs: 'C3' },
  kz: { name: 'Cables up or down a wall with nothing to show them', group: 'wiring', obs: 'C3' },
  ko: { name: 'Cables strung across a room', group: 'wiring', obs: 'C3' },
  kg: { name: 'Cables on the glass', group: 'wiring', obs: 'C3' },
  kc: { name: 'Cables through a fireplace', group: 'wiring', obs: 'C3' },
  kh: { name: 'Cables over a hob', group: 'wiring', obs: 'C3' },
  ub: { name: 'Cables in the ground under a building', group: 'wiring', obs: 'C3' },
  cr: { name: 'Cables in walls with no 30 mA RCD', group: 'wiring', obs: 'C3' },
  kb: { name: 'Cables in a bathroom wall with no 30 mA RCD', group: 'wiring', obs: 'C3' },
  cb: { name: 'Lights on two circuits', group: 'wiring', obs: 'C2' },
  cf: { name: 'Fire alarm cables', group: 'wiring', obs: 'C3' },
  ki: { name: 'Cables in outside walls', group: 'wiring', obs: 'FI' },
  kl: { name: 'Cables over the top ceiling', group: 'wiring', obs: 'FI' },
  fz: { name: 'Cables from a garage into the house', group: 'wiring', obs: 'C3' },
  kt: { name: 'Cables with nothing on the end', group: 'unfinished', obs: 'FI' },
  // what is said of the way a cable is run, which was on the plan before it was here: these keep the keys that they had there
  'r:well': { name: 'Cables across a stairwell', group: 'wiring', obs: 'C2' },
  'r:solid': { name: 'Cables under a solid floor', group: 'wiring', obs: 'C2' },
  'r:blocked': { name: 'Cables with no way round', group: 'wiring', obs: 'C3' },
  'r:armour': { name: 'Cables in the ground with no armour', group: 'wiring', obs: 'C2' },
  'r:shallow': { name: 'Cables not deep in the ground', group: 'wiring', obs: 'C3' },
  'r:low': { name: 'Overhead cables that hang low', group: 'wiring', obs: 'C3' },
  'r:road': { name: 'Cables under or over a road', group: 'wiring', obs: 'C3' },
  'r:sunlight': { name: 'Cables not made for out of doors', group: 'wiring', obs: 'C3' },
  'r:zone': { name: 'Cables in a wall that is not there', group: 'wiring', obs: 'C3' },
  'r:height': { name: 'Cables along a wall at an odd height', group: 'wiring', obs: 'C3' },
  'r:ask-outside': { name: 'Cables out of doors, not said how', group: 'unfinished', obs: 'FI' },

  // ── what is fixed to walls and ceilings (items.ts)
  io: { name: 'Fixed in a doorway or a window', group: 'place', obs: false },
  ib: { name: 'Switches behind a door', group: 'place', obs: false },
  if: { name: 'Meant for a wall, with none near', group: 'place', obs: false },
  iu: { name: 'Ceiling lights outside the building', group: 'place', obs: false },
  ih: { name: 'Higher than the ceiling', group: 'place', obs: false },
  m2: { name: 'Two things in one place', group: 'place', obs: false },
  mh: { name: 'Heights of sockets and switches', group: 'place', obs: false },
  wet: { name: 'Indoor kinds out of doors', group: 'place', obs: 'C2' },
  oi: { name: 'Outdoor kinds indoors', group: 'place', obs: false },
  bh: { name: 'Boards out of reach', group: 'place', obs: 'C3' },
  bb: { name: 'Boards in a bathroom', group: 'place', obs: 'C2' },
  bc: { name: 'Boards in the way out', group: 'place', obs: 'C3' },
  bf: { name: 'Boards with something in front of them', group: 'place', obs: 'C3' },
  mb: { name: 'Batteries where people sleep or get out', group: 'place', obs: 'C3' },

  // ── near water and heat (baths.ts)
  sb: { name: 'Sockets near a bath or a shower', group: 'place', obs: 'C2' },
  zw: { name: 'Switches near a bath or a shower', group: 'place', obs: 'C2' },
  zi: { name: 'Lights and fans near a bath or a shower', group: 'place', obs: 'C3' },
  hs: { name: 'Sockets close to a sink', group: 'place', obs: 'C3' },
  hh: { name: 'Sockets close to a hob', group: 'place', obs: 'C3' },

  // ── furniture and what plugs in (things.ts)
  bo: { name: 'Behind something', group: 'place', obs: false },
  fd: { name: 'In the way of a door', group: 'place', obs: false },
  tw: { name: 'Standing through a wall', group: 'place', obs: false },
  f2: { name: 'Standing in one another', group: 'place', obs: false },
  pl: { name: 'Nothing near to plug into', group: 'place', obs: false },
  ao: { name: 'Appliances out in the weather', group: 'place', obs: false },
  hd: { name: 'Low headroom', group: 'place', obs: false },
  ct: { name: 'Higher than the ceiling', group: 'place', obs: false },
  gw: { name: 'In the way of a garage door', group: 'place', obs: false },
  gt: { name: 'Under the track of a garage door', group: 'place', obs: false },
  gs: { name: 'Garages too short for their door', group: 'place', obs: false },

  // ── rooms, doors, stairs and glass (rooms.ts)
  rd: { name: 'Rooms with no way in', group: 'build', obs: false },
  ow: { name: 'Doors and windows not in a wall', group: 'build', obs: false },
  oo: { name: 'Doors and windows that overlap', group: 'build', obs: false },
  ot: { name: 'Doors and windows over the ceiling', group: 'build', obs: false },
  ds: { name: 'Doors that open over stairs', group: 'build', obs: false },
  st: { name: 'Steep stairs', group: 'build', obs: false },
  hr: { name: 'Headroom on the stairs', group: 'build', obs: false },
  sg: { name: 'Stairs with no banister', group: 'build', obs: false },
  tn: { name: 'Stairs with a turn that does not fit', group: 'build', obs: false },
  lv: { name: 'Floors with no stairs to them', group: 'build', obs: false },
  dd: { name: 'Doors upstairs with nothing outside them', group: 'build', obs: false },
  rw: { name: 'Bedrooms with no window', group: 'build', obs: false },
  ir: { name: 'Bedrooms through another room', group: 'build', obs: false },
  gd: { name: 'Doors to a garage', group: 'build', obs: false },
  ps: { name: 'Floors high up', group: 'build', obs: false },
  gl: { name: 'Low glass', group: 'build', obs: false },
  mw: { name: 'Low windows upstairs', group: 'build', obs: false },
  oh: { name: 'Rooms with nothing under them', group: 'build', obs: false },
  wg: { name: 'Walls that stop short', group: 'build', obs: false },
  po: { name: 'Rooms over each other', group: 'build', obs: false },
  rv: { name: 'Skylights and dormers that do not fit', group: 'build', obs: false },
  sz: { name: 'Sizes to check', group: 'build', obs: false },
  s2: { name: 'Stairs with one switch', group: 'place', obs: false },
  rl: { name: 'Rooms with no light', group: 'unfinished', obs: false },
  sl: { name: 'Stairs with no light', group: 'build', obs: false },

  // ── alarms, air and heat (alarms.ts)
  fs: { name: 'Floors with no smoke alarm', group: 'build', obs: false },
  fh: { name: 'Kitchens with no heat alarm', group: 'build', obs: false },
  fv: { name: 'Living rooms with no smoke alarm', group: 'build', obs: false },
  fw: { name: 'Alarms close to a wall', group: 'place', obs: false },
  fl: { name: 'Alarms beside a light', group: 'place', obs: false },
  fk: { name: 'Smoke alarms where there is steam or fumes', group: 'place', obs: false },
  fc: { name: 'Rooms that an alarm does not cover', group: 'place', obs: false },
  fo: { name: 'Ways out with no call point', group: 'place', obs: false },
  fa: { name: 'Alarms on a circuit with other things', group: 'design', obs: 'C3' },
  rc: { name: 'Boilers with no carbon monoxide alarm', group: 'build', obs: false },
  rf: { name: 'Rooms with no extractor fan', group: 'build', obs: false },
  dl: { name: 'Downlights under a loft', group: 'place', obs: 'FI' },
  me: { name: 'Emergency lighting', group: 'build', obs: false },

  // ── circuits (circuits.ts)
  ca: { name: 'Circuits over a large floor', group: 'design', obs: 'C3' },
  cn: { name: 'Rings with many spurs', group: 'design', obs: 'C3' },
  ch: { name: 'Heavy loads on a ring', group: 'design', obs: 'C3' },
  mx: { name: 'Cable sizes on a circuit', group: 'design', obs: false },
  cl: { name: 'Lights on more than 16 A', group: 'design', obs: 'C3' },
  km: { name: 'Cables in the ground, by another method', group: 'design', obs: false },
  c0: { name: 'Circuits with nothing on them', group: 'unfinished', obs: false },
  c3: { name: 'Phases of a circuit', group: 'design', obs: 'FI' },
  e2: { name: 'Charge points that share an RCD', group: 'design', obs: 'C3' },
  e3: { name: 'Chargers and solar that share a circuit', group: 'design', obs: 'C3' },
  rt: { name: 'The type of an RCD', group: 'design', obs: 'C3' },
  hk: { name: 'Hook-ups on a PME earth', group: 'design', obs: 'C2' },
  mi: { name: 'Nothing beside it to turn it off', group: 'design', obs: 'C3' },

  // ── boards, the supply and the job (boards.ts)
  'b:demand': { name: 'Boards with more on them than feeds them', group: 'design', obs: 'C3' },
  'b:managed': { name: 'Boards that depend on load management', group: 'design', obs: false },
  'b:ways': { name: 'Boards with too few ways', group: 'design', obs: false },
  'b:twice': { name: 'Two circuits on one way', group: 'design', obs: 'C3' },
  'b:spd': { name: 'Boards with no surge protection', group: 'design', obs: 'C3' },
  br: { name: 'One RCD for the whole board', group: 'design', obs: 'C3' },
  bs: { name: 'An RCD behind another', group: 'design', obs: 'C3' },
  bt: { name: 'Test buttons not ticked', group: 'design', obs: false },
  ph: { name: 'Phases of a board', group: 'design', obs: 'FI' },
  ms: { name: 'Main switches smaller than what feeds them', group: 'design', obs: 'C3' },
  sm: { name: 'Main breakers bigger than what feeds them', group: 'design', obs: false },
  gr: { name: 'Breakers no bigger than those behind them', group: 'design', obs: 'C3' },
  pb: { name: 'Uneven phases', group: 'design', obs: 'C3' },
  ob: { name: 'Thin earths to another building', group: 'design', obs: 'C3' },
  mt: { name: 'Long tails', group: 'design', obs: false },
  nt: { name: 'Circuits with no readings yet', group: 'unfinished', obs: false },
  du: { name: 'Labels for a second source', group: 'design', obs: 'C3' },
  eb: { name: 'Bonding', group: 'design', obs: 'FI' },
  af: { name: 'Arc fault protection', group: 'design', obs: 'C3' },
  pi: { name: 'Appliance tests to look at again', group: 'asset', obs: false },
  's:ze-high': { name: 'Ze', group: 'design', obs: 'FI' },
  's:ze-low': { name: 'Ze', group: 'design', obs: 'FI' },
  's:ze-ra': { name: 'Ze', group: 'design', obs: false },
  's:ipf': { name: 'Fault current at the supply', group: 'design', obs: false },
  's:tails': { name: 'Tails', group: 'design', obs: 'C3' },
  's:earth': { name: 'Earthing conductor', group: 'design', obs: 'C3' },
  's:bond': { name: 'Bonding conductors', group: 'design', obs: 'C3' },
  's:tt': { name: 'Earth electrode', group: 'design', obs: 'C3' },
} satisfies Record<string, Sort>

export type LookKind = keyof typeof TABLE
export const LOOK: Record<LookKind, Sort> = TABLE
