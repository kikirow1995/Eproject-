// What the AI in the app can ask the app to do, as it is told of them. Each is carried out in the browser of whoever is asking,
// on their own build, by src/ai/tools.ts; there is nothing here that reaches the app itself, its server or anybody else's work.
// setup.mjs gives these to the agents in the creator's Anthropic account. A tool taken away here, or a box of one, has to stay
// understood by the app for a while: a copy of it that was opened yesterday is still talking to yesterday's agent.

export const text = (description) => ({ type: 'string', ...(description ? { description } : {}) })
export const number = (description) => ({ type: 'number', ...(description ? { description } : {}) })
export const yes = (description) => ({ type: 'boolean', ...(description ? { description } : {}) })
export const one = (of, description) => ({ type: 'string', enum: of, ...(description ? { description } : {}) })
export const list = (items, description) => ({ type: 'array', items, ...(description ? { description } : {}) })
export const box = (properties, required = [], description) => ({ type: 'object', properties, ...(required.length ? { required } : {}), ...(description ? { description } : {}) })
export const tool = (name, description, properties, required) => ({ type: 'custom', name, description, input_schema: box(properties, required) })

const SIDE = ['top', 'right', 'bottom', 'left']
const PAIR = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 }
const at = { ...PAIR, description: '[x, y] on the plan, in metres.' }
const BOX = { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4, description: '[left, top, width, depth] in metres: the INSIDE size of the room.' }
const CORNERS = list(PAIR, 'Every corner in order, [x, y] each, for a room that is not a rectangle. In place of box.')
/** Where something goes in a room. Any of it can be left out: the app then puts it where one of those usually goes. */
const SPOT = {
  room: text('The name of the room.'),
  wall: one(SIDE, 'Which wall of the room, as the plan is looked at.'),
  along: number('How far along that wall its middle is: metres from the left end for a top or bottom wall, from the top end for a left or right one.'),
  at,
  h: number('Height above the floor in metres. Left out: the usual height for one.'),
  on: text('Fixed to a pillar or a section of wall and not to the wall of a room: its reference or its name. wall is then which side of it.'),
}

export const ITEM_KINDS = {
  power: ['socket1', 'socket2', 'socket-usb', 'socket-appliance', 'socket-floor', 'socket-out', 'fcu', 'fcu-unsw', 'dp-switch', 'grid-switch', 'cooker-switch', 'cooker-outlet', 'pull-cord-45', 'isolator', 'shaver', 'commando', 'jb', 'flex-outlet', 'earth-bar', 'bond', 'earth-rod'],
  lighting: ['light', 'downlight', 'batten', 'panel-light', 'high-bay', 'strip-light', 'wall-light', 'bulkhead', 'outside-light', 'floodlight', 'ceiling-fan', 'ceiling-fan-light', 'emergency-light', 'exit-sign'],
  control: ['switch1', 'switch2', 'switch3', 'switch4', 'switch-2way', 'switch-int', 'dimmer', 'pull-cord', 'pir', 'photocell', 'fan-control', 'fan-isolator', 'thermostat', 'ufh-stat', 'cylinder-stat', 'timer', 'contactor'],
  fire: ['smoke', 'heat', 'co', 'call-point', 'sounder', 'fire-panel'],
  data: ['data', 'tv', 'satellite', 'hdmi', 'phone', 'speaker', 'data-cabinet', 'cctv', 'wap', 'doorbell', 'keypad', 'alarm-panel', 'alarm-pir', 'door-contact', 'bell-box'],
  equipment: ['shower', 'immersion', 'water-heater', 'ev', 'extractor', 'cooker-hood', 'hand-dryer', 'heater', 'towel-rail', 'ufh', 'air-con', 'boiler', 'wiring-centre', 'motor-valve', 'heating-pump', 'hob', 'motor', 'inverter', 'pv-isolator', 'battery', 'heat-pump'],
  outdoors: ['lamp-post', 'bollard-light', 'flood-mast', 'sign-light', 'cctv-column', 'ev-post', 'hook-up', 'gate-motor', 'pump', 'spike-light', 'post-lantern', 'deck-light', 'pond-pump'],
}
export const ASSET_KINDS = ['lighting-column', 'bollard-light', 'floodlight-mast', 'illuminated-sign', 'feeder-pillar', 'substation', 'meter-kiosk', 'draw-pit', 'earth-pit', 'ev-post', 'gate', 'cctv-column', 'pump-station', 'generator', 'hook-up', 'distribution-board', 'ev-point', 'fire-panel', 'alarm', 'fire-extinguisher', 'fire-blanket', 'emergency-pack', 'ahu', 'boiler', 'heat-pump', 'machine', 'inverter', 'access-panel', 'comms-rack', 'appliance', 'other']
export const GROUND_KINDS = ['lawn', 'patio', 'decking', 'gravel', 'paving', 'bed', 'pond', 'steps', 'fence', 'hedge', 'gwall', 'road', 'path', 'parking']
/** Parts of a building that go in one at a time, of any size (src/model/shelf/structure.ts). */
export const PARTS_OF_IT = ['pillar-square', 'pillar-round', 'pillar-steel', 'post-timber', 'beam-timber', 'beam-steel', 'beam-plastered', 'wall-section', 'wall-frame', 'open-ceiling']
export const ARCHES = ['round', 'low', 'pointed', 'none']
export const CIRCUIT_TYPES = ['ring', 'radial20', 'radial32', 'lights', 'lights10', 'cooker', 'shower', 'immersion', 'smoke', 'heating', 'ev', 'submain', 'motor', 'heat-pump', 'solar', 'battery', 'emergency', 'outside', 'garden', 'garden-power', 'street', 'site-power']
export const CABLES = ['te', 'singles70', 'singles90', 'multi70', 'multi90', 'swa70', 'swa90', 'fp', 'flex']
/** The sorts of door and of window that there are, by the names that the app has for them (src/model/openstyles.ts). */
export const DOOR_STYLES = ['panel', 'flush', 'half', 'glazed', 'french', 'stable', 'bifold', 'sliding', 'steel', 'shopdoor', 'roller', 'upover', 'sectional', 'sidehung']
export const WINDOW_STYLES = ['casement', 'sash', 'fixed', 'tilt', 'louvre', 'shopfront', 'bay', 'bow']
/** The four conservatories, what their roofs are covered with and the doors out of them (src/model/conservatory.ts). */
export const GLASS = { styles: ['leanto', 'edwardian', 'gable', 'victorian'], roofs: ['glass', 'poly', 'solid'], doors: ['french', 'bifold', 'sliding', 'single', 'none'] }
/** One finish of each sort that the app has, by its name there: what is said of finishes here is said by these. */
export const FINISHES = { outside: 'White render', floor: 'Oak boards', inside: 'Sage green', ceiling: 'Oak beams, white plaster', roof: 'Slates', ground: 'Sandstone paving' }
const WALLS = {
  description: `What the outside walls are in: brick, render, stone, timber, metal or any other finish by its name, such as "${FINISHES.outside}". Or by the sides of the plan: { "all": "brick", "top": "${FINISHES.outside}" }.`,
  anyOf: [text(), box({ all: text(), top: text(), right: text(), bottom: text(), left: text() })],
}
export const DEVICES = ['MCB', 'RCBO', 'MCCB', 'BS88-2', 'BS88-3', 'BS3036', 'BS1361', 'BS3871', 'BS1362']

const ITEM = box(
  {
    kind: text('One of the kinds listed in your instructions, such as socket2 or downlight.'),
    ...SPOT,
    count: number('This many alike: lights are spread evenly over the ceiling, anything else along the wall.'),
    label: text('What to call it, where that is worth saying.'),
    circuit: text('The name of the circuit it is on. Left out: the usual one for it.'),
    kw: number('What it draws, where that is known.'),
    outside: yes('True for something on the outside face of that wall.'),
  },
  ['kind'],
)

const FLOOR = box(
  {
    name: text('"Ground floor", "First floor", "Basement", "Loft". One that is there already is added to; any other is a new storey.'),
    height: number('Floor to ceiling, metres. Left out: 2.4.'),
    outside_walls: { ...WALLS, description: 'As walls of the building, for this floor alone: only where it is not in what the rest of it is.' },
    replace: yes('True to clear that floor first and start it again.'),
    rooms: list(
      box(
        {
          name: text('"Kitchen", "Bedroom 2". Every name on a floor once only. The name of one that is there already changes its shape.'),
          type: text('Only where the name does not say what kind of room it is.'),
          box: BOX,
          corners: CORNERS,
          area: yes('True for a part of a bigger room that has no walls of its own.'),
          notes: text(),
          floor: text(`What it is finished in, where that was said or can be seen: "${FINISHES.floor}". Any words will do, and find says what there is.`),
          walls: text(`The same: "${FINISHES.inside}". Left out: plain white.`),
          ceiling: text(`The same: "${FINISHES.ceiling}".`),
        },
        ['name'],
      ),
      'Every enclosed space, halls, landings and cupboards too. Leave 0.1 m between two rooms for an inside wall and the app closes it up; the outside walls are drawn round them all by the app.',
    ),
    doors: list(
      box({
        between: list(text(), 'The two rooms, or a room and "outside".'),
        at,
        wall: one(SIDE, 'For a door to outside: which wall of the room.'),
        kind: one(['door', 'double', 'opening', 'patio', 'bifold', 'garage'], 'opening: a gap with no door in it. patio and bifold: wide glazed doors. garage: a garage door, up and over unless style says otherwise.'),
        arch: one(ARCHES, 'An arch over the top of it. With kind opening it is an archway.'),
        style: one(DOOR_STYLES, 'The sort of door, where it can be seen or was said. half: half glazed. roller, upover, sectional and sidehung are garage doors. Left out: a plain one.'),
        colour: text('Such as #383e42, where it was said or can be seen.'),
        width: number('Metres. Left out: 0.76 inside, 0.9 outside, or as one of its style is sold.'),
        height: number('Left out: as they usually are. For a roller door that goes from the floor right up to the ceiling, the height of the floor to its ceiling.'),
        opens_into: text('The room it swings into.'),
        hinge: one(SIDE, 'The side its hinges are on.'),
      }, ['between']),
    ),
    windows: list(box({ room: text(), wall: one(SIDE), at, along: SPOT.along, width: number(), height: number(), sill: number('Floor to the bottom of it, metres. Left out: 0.9.'), style: one(WINDOW_STYLES, 'Where it can be seen or was said.'), arch: one(ARCHES), colour: text('Of its frame.'), frosted: yes() }, ['room'])),
    conservatories: list(
      box({
        room: text('The room it opens off. Left out: it goes over the door to the garden.'),
        wall: one(SIDE),
        at,
        style: one(GLASS.styles),
        width: number('Along the house, 4 if left out.'),
        depth: number('Out from it, 3 if left out.'),
        low_wall: number('The height of the brick under the glass, 0.6 if left out. 0: glass down to the floor.'),
        roof: one(GLASS.roofs, 'solid: tiles.'),
        doors: one(GLASS.doors),
        colour: text('Of its frames.'),
        name: text(),
      }),
      'Rooms of glass against an outside wall, each with its own roof and doors. Do not give one under rooms as well. What is in the wall of the house behind it stays.',
    ),
    parts: list(
      box({ part: text('Its name in the library: find says what there is.'), room: SPOT.room, wall: one(SIDE), at, between: list(text(), 'For an inside door: the two rooms. With no rooms, all the inside doors of the floor are changed to it.'), name: text('What to call it here, where that is something else.') }, ['part']),
      'Ready-made pieces of building: a porch, a bay, a carport, an orangery, an extension, a garage, a shed, a garden room, or a door or window such as "Red front door", which takes the place of the one there. With no place given, each goes where one usually does.',
    ),
    structure: list(
      box({
        kind: one(PARTS_OF_IT),
        holds: text('For pillars: the name of the floor over this one that hangs out past it. One goes under each corner that nothing holds up, and no place is needed.'),
        room: SPOT.room, wall: one(SIDE), along: SPOT.along, at,
        line: list(PAIR, 'Two places: a beam goes from one to the other, and count pillars are spread along it.'),
        count: number(),
        size: { ...PAIR, maxItems: 3, description: '[width, depth, height] in metres, any at all. For a section or a frame, depth is how far it stands out from the wall: 0.02 is flush, 0.215 two bricks. A height or the length of a beam that is left out is as far as it has to go.' },
        h: number('How high its bottom is, for a section that does not start at the floor.'),
        inside: yes('On the inside of an outside wall.'),
        fit: one(['wall', 'tall', 'room'], 'wall: as wide as the wall. tall: from the floor to the top. room: the whole ceiling.'),
        frame: number('How wide the border of a frame is, metres. 0.215 if left out.'),
        finish: text('Any brick, render, stone or timber by its name.'),
        name: text(),
        notes: text(),
      }, ['kind']),
      'What holds the building up or stands out of it: pillars and posts, beams, a section of a wall in another brick or render, a frame that stands out from a wall, a piece of ceiling open to the joists. On the floor that it stands on.',
    ),
    stairs: list(
      box({ room: text('The room they start in.'), at: { ...PAIR, description: 'The middle of the bottom step, [x, y].' }, towards: one(SIDE, 'Which way they climb.'), shape: one(['straight', 'l-left', 'l-right', 'u-left', 'u-right']), width: number(), steps: number() }),
      'On the floor they go up FROM.',
    ),
    inside_walls: list({ type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4 }, 'Walls that do not close off a room, [x1, y1, x2, y2] each.'),
    boards: list(box({ name: text(), ...SPOT, ways: number(), make: text(), main: number('Its main switch, amps.'), phases: number('1 or 3.'), fed_by: text('The name of the board or the circuit that feeds it, where it is not straight off the supply.') })),
    items: list(ITEM, 'What was seen, or asked for, by name. Do not list what usual puts in.'),
    usual: { description: '"all", or the names of rooms: puts in what a room like that usually has, with the sockets, lights, switches and alarms where they normally go. Where items has sockets, lights or switches for a room, that is how many it gets: usual adds no more of them.', anyOf: [text(), list(text())] },
    assets: list(
      box({
        type: text('A kind of equipment out of your instructions, such as boiler, or any furniture or appliance by its name: "three-seat sofa", "office chair", "kettle".'),
        name: text('Left out: what it is called in the library.'),
        ...SPOT,
        towards: one(SIDE, 'The way its front looks. Left out: into the room from the wall it is against.'),
        count: number('That many of them, side by side or in rows. Left out: 1.'),
        size: { ...PAIR, maxItems: 3, description: '[width, depth, height] in metres, where it was measured.' },
        colours: list(text(), 'Such as #8a5a3c, the main one first.'),
        make: text(),
        model: text(),
        serial: text(),
        notes: text(),
      }, ['type']),
      'Equipment for the register, and furniture and appliances, that were seen or asked for by name. Do not list what furnish puts in.',
    ),
    furnish: { description: '"all", or the names of rooms: puts in the furniture and appliances that a room like that usually has, each where it would stand, clear of doors and boards. What the room has already counts towards it.', anyOf: [text(), list(text())] },
  },
  ['name'],
)

const build = tool(
  'build',
  'Draw a property, or add to the one that is drawn, all in one go. This is how anything new is put in: floors, rooms, doors, windows, stairs, boards, items, equipment, garden, circuits. What is already there stays, unless a floor is given replace: true. It comes back saying what was made, what to look at again, and with a picture of each floor. Give a whole property in one call where you can: it is one step for them to undo, and the app fits the rooms to one another. All sizes are in metres on one plan shared by every floor of a building: x to the right, y DOWN the page, the top left inside corner of the house near [0, 0].',
  {
    wiring: one(['wired', 'items', 'none'], 'wired: everything is put on circuits and cabled. items: everything is put in its place but nothing is wired. none: the building with its equipment and furniture, and no boards, items or cables.'),
    scale: yes('False where the sizes are only guessed or the drawing is not to scale, so that cable lengths are not trusted. True where they were measured or given.'),
    buildings: list(
      box({
        name: text('Left out: the building that is there.'),
        at: { ...PAIR, description: 'Where on the site its [0, 0] goes, for a second building such as a garage.' },
        turn: number('Degrees it is turned.'),
        walls: WALLS,
        roof: box({ kind: one(['gable', 'hip', 'lean-to', 'flat', 'none']), pitch: number('Degrees.'), overhang: number(), ridge: one(['across', 'down'], 'Which way the ridge runs on the plan.'), cover: text(`What it is covered in: "${FINISHES.roof}".`) }),
        floors: list(FLOOR, 'From the bottom up.'),
      }),
    ),
    outside: list(
      box({ kind: one(GROUND_KINDS), box: { ...BOX, description: '[left, top, width, depth] in metres.' }, corners: list(PAIR), line: list(PAIR, 'For a fence, hedge, wall, road or path: the line it runs along.'), level: number('How high it stands above the ground round about, minus for below it: -0.2. For a fence, hedge or wall, how tall it is.'), slope_to: number('The height that it climbs or falls to at its far side.'), towards: one(SIDE, 'The side that slope_to is at.'), notes: text(), width: number('Of a road or path.'), name: text(), finish: text(`What it is laid with, or built of: "${FINISHES.ground}".`) }, ['kind']),
      'The garden and the drive, on the same plan.',
    ),
    circuits: list(
      box({ name: text(), type: one(CIRCUIT_TYPES), board: text(), way: number(), rating: number(), curve: one(['B', 'C', 'D']), device: one(DEVICES), csa: number('mm²'), cpc: number('mm²'), rcd: yes() }, ['name']),
      'Only where the circuits were told or can be read off a board. Left out: the usual ones are made as they are needed.',
    ),
  },
)

const change = tool(
  'change',
  'Change, move, wire or take out things that are there already. Each change names one thing by its reference (from read_build or find), and any number of them go in one call, which is one step to undo. To add something new use build.',
  {
    changes: list(
      box(
        {
          id: text('The reference of the thing, such as i:x3k9. Everything in the app that can be set has one, a cable (k:) and a roof window (v:) too. Or "build" for the details of the build, "supply" for the supply, or "unwired" to wire everything that has no circuit.'),
          delete: yes('True to take it out.'),
          move: box({ ...SPOT, floor: text(), building: text(), towards: one(SIDE, 'For stairs, the way they climb. For equipment and furniture, the way its front looks.') }, [], 'Where to. For a room, at is its top left corner. Only h: it stays where it is at another height. For a wall, at is its middle.'),
          wire: text('For an item: the name or reference of a circuit, "usual" for the usual one, or "off".'),
          set: {
            type: 'object',
            description:
              `What to change, by name. These are the ones wanted most: read_build { part: "panel", id } lists every box that a thing has, what is in it and what it can be, and all of those can be set. So never say that something cannot be changed before looking there. Item: kind, label, kw, amps, notes, works (the references of the lights a switch works. One that another switch works already is worked by both from then on, two-way. For a plate with more than one switch on it, a list for each, as [["i:a1"], ["i:b2"]]; an empty list: nothing). Board: name, ways, make, main, main_type (switch rcd mcb mccb fuse), main_rcd_ma, phases, spd, zdb, ipf, fed_by (a circuit or "supply"), notes. Circuit: name, way, board, device, curve, rating, ka, rcd, rcd_ma, rcd_type, afdd, cable (te singles70 singles90 multi70 multi90 swa70 swa90 fp flex), csa, cpc, method, grouped, ambient, insulation_mm, ib, length (0: as drawn), close (true: takes a ring that is open back to the board), notes, readings { r1, rn, r2, r1r2, r2_only, ir_ll, ir_le, ir_volts, zs, rcd_ms, polarity, rcd_button, remarks }. Room: name, type, notes, box, corners, floor, walls, ceiling (a finish each, by its name; "usual" puts back what it had by itself, here and wherever a finish goes), conservatory ({ style, width, depth, low_wall, roof, doors, colour }: makes the room one, or changes the one that it is; "none": solid walls again). Door or window: part (a ready-made one by its name), kind (door window gap), style (a door: ${DOOR_STYLES.join(' ')}; a window: ${WINDOW_STYLES.join(' ')}; plain), colour (#rrggbb), frosted, panels (how many leaves, or lights in a window), bars (glazing bars, 0 to 6), open (a door: 0 shut to 1 open), width, height, sill, arch (round low pointed none), rise, hung_other_side, opens_other_way. Stairs: shape, width, steps, going. Asset, which is equipment, an appliance or furniture: type (as in build: it is then one of those), name, number, size [width, depth, height], colours, make, model, serial, installed, last_service, next_due, condition (good fair poor defective), notes. A pillar, a beam or a section of wall: size, finish, frame, fit, colours, name, notes. Building: name, turn, walls (as in build), roof { kind, pitch, overhang, turned, cover }. Floor: name, height, level (how high its floor is), outside_walls (as walls, for that floor alone). Wall: outside (a finish), line, thickness, glass. Anything outside, a drive, a road or a path as well: name, kind, level (minus is below the ground), slope_to, towards, order (top or bottom), box, corners, line, finish, width, notes. Note: text, kind, who, due, done. Observation: text, code, where, done. Job: name, ref, premises (domestic commercial industrial other), site_address, site_postcode, notes, to_scale, client { name, address, postcode, phone, email }. Supply: earthing, phases, ze, ipf, main_fuse, tails, earthing_conductor, bonding_conductor. Dates are yyyy-mm-dd.`,
          },
        },
        ['id'],
      ),
    ),
  },
  ['changes'],
)

const read_build = (parts) =>
  tool(
    'read_build',
    `Read the build that is open, a part at a time. overview: what there is, in outline. floor: one floor in full, with every room, door, item and its reference. ${parts.includes('electrics') ? 'electrics: every board and circuit. circuit: one circuit with its sums, readings and what is on it. ' : ''}${parts.includes('panel') ? 'panel: with id, every box of one thing that can be set, as it is now. ' : ''}garden: outside. register: the equipment, and the furniture by room, with their numbers. jobs: the work that wants doing there, or with id one job, scene by scene. ${parts.includes('materials') ? 'notes: what has been noted, and everything that looks wrong, with who has said that it is fine. materials: what to buy. details: who it is for, where, and how to reach them: only when what was asked needs it. ' : ''}Read only the part you need.`,
    { part: one(parts), building: text(), floor: text('For floor. Left out: the one on their screen.'), id: text(`${parts.includes('panel') ? 'For panel: the reference of anything, or "supply" or "build". ' : ''}For circuit: its reference, or that of something on it. For jobs: one of them.`) },
    ['part'],
  )

const look = tool(
  'look',
  'See the build for yourself: a picture comes back. plan: a floor, or one room of it closer. 3d: a floor with its walls, from above and to one side, or the whole building with its roof on. room: stood in a room with your back to one wall, looking at the one across from it, which is the view to compare with a photo. They see it move on their screen as well.',
  {
    view: one(['plan', '3d', 'room']),
    building: text(),
    floor: text(),
    room: text(),
    towards: one(SIDE, 'For room: the wall to look at.'),
    from: one(SIDE, 'For 3d: the side of the plan to look from.'),
    whole: yes('For 3d: the whole building with its roof on.'),
    ceiling: yes('For plan: the ceiling, with its lights.'),
    id: text('In place of all the rest: one thing by its reference, stood in front of it.'),
  },
)
const make = tool(
  'make',
  'What there is to put in a build, and whatever they want that is not among it, made and kept in their library: furniture, fittings and appliances (item, asset), finishes for walls, floors, roofs and the ground (texture), and doors, windows, conservatories and porches (part). list: look there first, for there are well over a thousand. rules: how one of a kind is written: read it before the first of each kind. new: a picture of what you wrote comes back: hold it against what they asked for. change: put it right, sending only what is different. look: its picture again, and how it is written. offer: only when they ask for everybody to have it: whoever runs the app decides. delete: only when they ask. Nothing goes on the drawing by this: that is for build and change, by its name.',
  {
    do: one(['rules', 'list', 'new', 'change', 'look', 'offer', 'delete']),
    kind: one(['item', 'asset', 'texture', 'part'], 'asset is what plugs in.'),
    id: text('The one in the library: its reference from list, or its name. For new: one to begin from, with only what is different in spec.'),
    name: text('What it is, and what sets it apart.'),
    group: text('What it is filed under.'),
    words: text('For list: what to look for. Else what it is, and what else it is called.'),
    spec: { type: 'object', description: 'As rules has it.' },
  },
  ['do'],
)
const show = (trade) =>
  tool('show', 'Take them to something: it comes up on their screen, picked out. For when they ask where something is, or to finish by showing them what you have done.', {
    id: text('Its reference. Left out: the floor that is named.'),
    ...(trade ? { to: text('With id: the one cable that goes from that to this, by itself.') } : {}),
    only: yes('Only that, with everything else that is fitted and wired out of sight.'),
    building: text(),
    floor: text(),
    view: one(['plan', '3d', 'walk']),
  })
/** `trade`: for somebody who can put things in, and so has a use for what the library has. */
const find = (trade) =>
  tool('find', `Look for anything by words or by its number, such as OCH-003: things on the build that is open, and the pages, settings and calculators of the app. Gives their references, or the name of the page for open_page.${trade ? ' And what there is in the library by name: furniture and appliances with their sizes, for assets; ready-made pieces of building, for parts; and finishes for walls, floors, ceilings, roofs and the ground.' : ''}`, { words: text() }, ['words'])
const how = tool('how', 'How something is done in the app, step by step: what to press, and what comes of it. It comes from the app\'s own demos. Use it whenever they ask how to do something and your instructions do not say all of it.', { words: text('What they want to do, in a few words: "send a quote".') }, ['words'])
export const work_out = tool(
  'work_out',
  'Sums to BS 7671, done by the app from its own tables. Always use it for a figure: never give one from memory. circuit: the smallest cable that will do (or a check of the one given), with its volt drop, Zs, longest run and anything not met. max_zs: the highest Zs for a device. demand: after diversity. ring: what a ring should read. length: how long a cable is from its reading. fault: fault current along a cable. electrode, containment, battery, power (kW and amps).',
  {
    sum: one(['circuit', 'max_zs', 'demand', 'ring', 'length', 'fault', 'electrode', 'containment', 'battery', 'power']),
    kind: one(['ring', 'radial', 'lighting', 'cooker', 'shower', 'immersion', 'heating', 'ev', 'motor', 'fire', 'distribution', 'solar', 'other'], 'For circuit: what sort it is.'),
    kw: number(),
    amps: number(),
    length: number('Metres: for a ring, all the way round.'),
    device: one(DEVICES),
    curve: one(['B', 'C', 'D']),
    rating: number(),
    rcd_ma: number(),
    cable: one(CABLES, 'te: twin and earth. fp: fire-resistant. Left out: what is usual for the circuit.'),
    csa: number('mm². For circuit, left out: the smallest that will do.'),
    cpc: number('mm²'),
    method: text('Reference method: 100, 101, 102, 103, A, B, C, D1, D2, E, F.'),
    grouped: number('Circuits bunched together, this one too.'),
    ambient: number('°C'),
    insulation: number('Millimetres of thermal insulation it goes through.'),
    ze: number(),
    earthing: one(['TN-S', 'TN-C-S (PME)', 'TT']),
    ipf: number('kA'),
    phases: number('1 or 3.'),
    pf: number('Power factor.'),
    before: number('Volt drop on the way to its board, %.'),
    spur: number('Metres of spur off a ring.'),
    ohms: number('For length.'),
    premises: one(['home', 'shop'], 'For demand.'),
    loads: list(box({ sort: one(['lighting', 'sockets', 'cooking', 'shower', 'power', 'motor', 'ev', 'full']), kw: number(), amps: number(), count: number(), socket: yes('A cooker switch with a socket on it.') }), 'For demand.'),
    cables: list(box({ csa: number(), count: number() }), 'For containment: every single-core cable.'),
    bends: number(),
    soil: number('Ωm, for electrode.'),
    count: number('How many rods.'),
    diameter_mm: number(),
    watts: number(),
    volts: number(),
    hours: number(),
  },
  ['sum'],
)
const note = tool('note', 'Put a note on the build, on the thing it is about where there is one. With a code, it is an observation for a condition report.', { text: text(), id: text('The reference of what it is about.'), kind: one(['note', 'todo', 'waiting', 'snag']), who: text('Who is to do it.'), due: text('yyyy-mm-dd'), code: one(['C1', 'C2', 'C3', 'FI'], 'Only where the electrician has said the code, or has agreed to yours.'), where: text() }, ['text'])
const undo = tool('undo', 'Undo the last step on the build: everything one build or change did, or whatever they did last themselves.', {})
const certificate = tool(
  'certificate',
  'Start a certificate, read one, or fill in boxes of one that is still a draft. A new one is filled in from the build. It cannot be signed or issued from here: that is for them.',
  {
    do: one(['start', 'read', 'set']),
    form: text('For start: eic is an Electrical Installation Certificate, eicr a condition report, meiwc minor works. There are many more, for fire alarms, emergency lighting, solar and the rest: start with none said gives them all.'),
    circuits: list(text(), 'For start: the references of the circuits it is for. Left out: all of them.'),
    id: text('The reference of the certificate.'),
    set: { type: 'object', description: 'Boxes by the names that reading it gives, each with what goes in it. A checklist: { "insp": { "4.1": "✓" } }. A list: { "items": { "12": { "result": "Fail" } } } changes line 12 in those columns alone, by its number or else its place, and the number after the last is a new line; "delete": true takes one out. Only what they have told you or what the build says: never a reading, a date or a result that nobody has given you.' },
  },
  ['do'],
)
const quote = tool(
  'quote',
  'Start a quote or an invoice, read one, or change one that has not been sent. The first on a build that is drawn is priced from the drawing with their own price list. It cannot be sent from here: that is for them.',
  {
    do: one(['start', 'read', 'set']),
    kind: one(['quote', 'invoice']),
    title: text(),
    id: text(),
    set: box({ title: text(), intro: text('What the work is, in words for their client.'), excludes: text(), lines: list(box({ text: text(), qty: number(), unit: text(), price: number('Pounds each, before VAT.') }, ['text']), 'All of its own lines, in place of those there.'), add_lines: list(box({ text: text(), qty: number(), unit: text(), price: number() }, ['text'])), hours: number(), rate: number('Pounds an hour.'), markup: number('%'), discount: text('With its sign: “£50” or “10%”.'), valid_days: number(), only_lines: yes('Price it from its own lines alone and not from the drawing.') }),
  },
  ['do'],
)
const builds = (own) =>
  tool('builds', own ? 'Their builds: list them (words narrows it down), open one, or start a new one, which is then open with nothing drawn on it.' : 'The builds they have been sent: list them, or open one.', { do: one(own ? ['list', 'open', 'new'] : ['list', 'open']), words: text(), id: text('For open: from the list.'), ...(own ? { name: text('For new. Left out: it is called after where it is.'), kind: one(['build', 'site', 'certificates'], 'For new. site: more than one building, with roads and grounds.'), address: text(), postcode: text(), client: box({ name: text(), address: text(), postcode: text(), phone: text(), email: text() }) } : {}) }, ['do'])
/** What a job is made of. What they see of it is worked out by the app: what Claude has to say is what each scene is about. */
const SCENES = `Each scene has its view of the drawing, what it is about lit up in red, and a few words beside it, and they go from one to the next. Work the scenes out first, from what you have read of the build: one thing in each, in the order it is to be done`
const LIT = `What is there already is lit by its reference. What is to go in has none: give its kind and where it goes, and it gets a letter on the drawing, A, B, C in the order you give them in that scene, to call it by in the words. The view is worked out so that all that is lit is in it. new and change put the scenes on their screen, and pictures of them come back: look whether each shows what it says, and put right what does not. go takes them to one. look gives its pictures again.`
const jobs = (trade) =>
  tool(
    'jobs',
    trade
      ? `The jobs on the build that is open: a job shows whoever is to do a piece of work what wants doing, on the drawing itself. ${SCENES}, with what is to be isolated first where that matters, and what is to be tested last. The words are all that whoever does it has to go by: say plainly what to do there, with the cable, the device and the height where you were told them or have worked them out. ${LIT} Nobody else sees a job until they share it themselves, from its page.`
      : `Show their electrician a job that they would like done, on their own build. ${SCENES}. The words are theirs: say plainly what they would like there, and leave how it is done to their electrician. ${LIT} Nobody sees it until they press Send on it.`,
    {
      do: one(trade ? ['new', 'change', 'go', 'look', 'done', 'undone', 'delete'] : ['new', 'change', 'go', 'look', 'delete']),
      id: text('Which job: its reference. Left out: the one on their screen.'),
      name: text('What it is called: "Move the kitchen sockets".'),
      ...(trade ? { say: text('What there is to know that is not about one scene.'), who: text('Who is to do it.'), due: text('yyyy-mm-dd'), urgent: yes(), folder: text('The folder of jobs that it is kept in.') } : {}),
      scene: number('For all but new and change: one scene of it, from 1.'),
      scenes: list(
        box({
          n: number('For change: which scene, from 1, with only what is different. Left out: it is a new one.'),
          after: number('For a new one in change: the scene that it goes after. Left out: at the end.'),
          to: number('Where it goes in the order.'),
          delete: yes(),
          words: text('What is to be done there, in a sentence or two.'),
          view: one(['plan', 'wall', '3d', 'walk'], 'plan: where things are, and how cables run. wall: one wall square on, for heights. 3d: from above and to one side. walk: stood in the room, as they will see it. Left out: plan.'),
          light: list(
            box({
              id: text('What is there: its reference.'),
              ...(trade ? { to: text('With id: the cable that goes from that to this one.'), reading: text('With id: one of its readings, such as Zs.') } : {}),
              kind: text('What is to go in: one of the kinds listed in your instructions, or a few words.'),
              ...SPOT,
              say: text('A few words beside the letter.'),
            }),
            'In change: all that is to be lit in that scene, in place of what was.',
          ),
          only: yes('Everything else that is fitted and wired is out of sight.'),
          photos: list(text(), 'Photos they have sent you, to go with it: by their numbers in the last message that had any.'),
          building: text(),
          floor: text(),
          room: text('The room to look at, where nothing is lit or all of it is to be seen.'),
          towards: one(SIDE, 'For wall and walk: which wall.'),
          from: one(SIDE, 'For 3d: the side of the plan to look from.'),
          whole: yes('For 3d: the whole building.'),
        }),
      ),
    },
    ['do'],
  )
const open_page = tool('open_page', 'Open a page of the app for them: one that find gives, or by its name.', { page: text() }, ['page'])
const feedback = tool('feedback', 'Something is wrong with the app itself, or they wish it did something it does not: write it on the feedback sheet for them to look over and send.', { words: text('In their own words as far as possible.'), kind: one(['problem', 'idea', 'improvement', 'question']) }, ['words'])
const suggest = tool(
  'suggest',
  'Put what they would like on their own build, where they can see it in 3D: a socket here, a light there. It is a suggestion for their electrician, and nothing goes to anybody until they press Send.',
  { items: list(box({ kind: text('One of the kinds listed in your instructions, or "other".'), floor: text(), ...SPOT, words: text('Anything to say about it.') }, ['kind', 'room'])) },
  ['items'],
)
const ask_for_job = tool('ask_for_job', 'Fill in the form that asks their electrician for something, ready for them to look over, choose days and send.', { what: text('What they would like, in a line.'), kind: one(['work', 'fault', 'test'], 'fault: something is wrong. test: the electrics checked, with a certificate.'), where: text(), details: text() }, ['what'])
const lesson = tool(
  'lesson',
  'Lessons in the trade for those who work for the company that runs this app: 6 to 12 slides of few words, each shown on one of the example builds. Only for somebody the app says they are for: to anybody else there are none, so do not speak of them. list: which there are, so that none is written twice, and how theirs stand. With id, that one as it is written. rules: how one is written, and which builds there are: read it before the first. With build, what is on that one; with floor as well, everything there by its name. new: the whole of one. What is wrong with it is said slide by slide. When nothing is, it is kept as a draft that only they have, and pictures of its slides come back for you to go through. change: put right what is wrong, sending only what is different. look: pictures of its slides, or with slide, that one large. send: to whoever runs the app, who decides whether it is used. Nobody else sees it before that, and you cannot say yes for them. delete: only when they ask.',
  {
    do: one(['list', 'rules', 'new', 'change', 'look', 'send', 'delete']),
    id: text('Which one: its id, or its title. For new: one to begin from, with only what is different.'),
    words: text('For list: what it is to be on.'),
    title: text(),
    about: text('What they can do after it, in a line.'),
    sort: one(['safety', 'testing', 'installing', 'faults', 'app']),
    level: number('1 starting out, 2 some experience, 3 nearly qualified.'),
    build: text('Which example build it is shown on.'),
    building: text('For rules, where the build has several.'),
    floor: text('For rules.'),
    slides: list({ type: 'object' }, 'As rules has them.'),
    slide: number('For look: which one, from 1.'),
  },
  ['do'],
)

const PARTS = ['overview', 'floor', 'panel', 'electrics', 'circuit', 'garden', 'register', 'jobs', 'notes', 'materials', 'progress', 'details']
/** For whoever has builds of their own: the creator and the engineers. */
export const TRADE = [read_build(PARTS), build, change, make, look, show(true), find(true), how, work_out, jobs(true), note, undo, certificate, quote, builds(true), open_page, feedback, lesson]
/** For a customer, who has only the copies they were sent. */
export const CUSTOMER = [read_build(['overview', 'floor', 'electrics', 'circuit', 'garden', 'register', 'jobs', 'notes', 'progress']), look, show(false), find(false), how, suggest, jobs(false), ask_for_job, builds(false), open_page, feedback]
