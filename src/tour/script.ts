// The guided demo. A three-bedroom house with a garage and a garden is built,
// wired, tested and certified one action at a time, each with a line saying
// what is being done. The steps are plain data: what to say, what to point at,
// which tool to pick up, and the change to make to the job — so the same list
// plays forwards on screen, rebuilds the job to any step, and is run by a test.

import { original } from 'immer'
import { sortFaults } from '../elec/faults'
import { tickOff } from '../model/checked'
import { faceAt } from '../model/faces'
import { atticOf } from '../geom/attic'
import { defaultRoof, roofOver, setPartRoof } from '../geom/roof'
import { pointInPoly, rectPoly, v } from '../geom/geom'
import { addGrid } from '../model/auto'
import { pointKind } from '../model/catalog'
import { fillReadings } from '../model/demo'
import { addGround } from '../model/ground'
import { addGang, setLightGroup } from '../model/lighting'
import { addRoofWindow } from '../model/attic'
import { addConservatory, USUAL } from '../model/conservatory'
import { sideAt } from '../model/finishing'
import { addNote } from '../model/notes'
import { asStyle } from '../model/openstyles'
import { allTo, gangKey } from '../model/operate'
import { addArea, addAsset, addBoard, addCircuit, addLevel, addObservation, addPoint, addRoom, addStair, addWall, connect, newProject, uniqueRoomName } from '../model/ops'
import { loadShelf } from '../model/library'
import { logDay, startProgress } from '../model/progress'
import { newQuote, tradeOf } from '../model/quote'
import { addAssetOfType, addRoad, ensureGrounds, groundsPlace, keepRegister, registerBoard } from '../model/site'
import { defaultLayers } from '../model/store'
import type { GroundKind, Project, Settings, Vec2 } from '../model/types'
import { newCertificate } from '../certs/autofill'
import { lookOver } from '../certs/check'
import { formOf } from '../certs/forms'
import { answerFor } from '../certs/looked'
import { jobKey } from '../certs/looks'
import { boards } from '../certs/schema'
import { pricesFor } from './firm'
import { DOWNSTAIRS, TABLE, UPSTAIRS } from './furniture'
import { DEMO_ID, DEMO_NAME } from './house'
import { door, E, F, finish, furnish, G, hit, house, level, N, on, pick, put, room, S, scene, W, win } from './making'
import type { Hand } from './hand'
import { pointOut } from './point'
import { box as boxOf, CLEAR, first, makeShow, nav, resolve, T, type Ctx, type Section, type UiPatch } from './step'

export { DEMO_ID, DEMO_NAME }

/** A clean screen out in the garden. */
const outside =
  (extra: UiPatch = {}): UiPatch =>
  (c, p) => ({ ...CLEAR, layers: { ...defaultLayers }, buildingId: c.id.garden, levelId: c.id.gl, dockGroup: 'garden', ...resolve(extra, c, p) })

/** Something standing out in the garden. */
function stand(p: Project, c: Ctx, key: string, kind: string, x: number, y: number, label: string) {
  const r = put(p, c, key, kind, groundsPlace(p, v(x, y), pointKind(kind).h), label)
  // armoured cable out of doors goes in the ground
  for (const k of p.cables) if (k.circuitId === r.circuitId && !k.outside) Object.assign(k, { outside: 'buried', outsideAt: 0.5 })
  return r
}
function lay(p: Project, c: Ctx, key: string, kind: GroundKind, pts: Vec2[], name?: string, opts: { level?: number; to?: number; dir?: number } = {}) {
  const g = addGround(p, kind, pts, opts)
  if (name) g.name = name
  c.id[key] = g.id
}
const box = (x0: number, y0: number, x1: number, y1: number) => rectPoly(v(x0, y0), v(x1, y1))

function shiftDate(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}
function workdaysAgo(n: number): string {
  const d = new Date()
  d.setHours(12)
  while (n > 0) {
    d.setDate(d.getDate() - 1)
    if (d.getDay() !== 0 && d.getDay() !== 6) n--
  }
  return d.toISOString().slice(0, 10)
}

/** What was read of R1+R2 on the garage sockets, as it is on the certificate. */
function garageReading(p: Project, c: Ctx, r1r2: string) {
  const row = boards(p.certificates.find((x) => x.id === c.id.cert)?.data ?? {})
    .flatMap((b) => b.circuits)
    .find((r) => r.cid === c.id.garageSockets)
  if (row) row.r1r2 = r1r2
}
/** The check of the certificate that is open, with what it found. It is up already where the step before left it. */
const checking = async (h: Hand) => void (document.querySelector('.modal .cx-check') ?? (await h.tap(T('cert-check'))))

// ───────────────────────── The demo ─────────────────────────

const SECTIONS: Section[] = [
  {
    id: 'start',
    title: 'Getting started',
    blurb: 'A new build, and where everything is on the screen',
    pages: ['tab:model'],
    steps: [
      {
        title: 'Welcome',
        say: 'This demo builds a three-bedroom house with a garage and a garden, wires it, tests it and certifies it — one action at a time. Pause, step back or jump to another section whenever you like.',
        ui: scene(),
      },
      {
        title: 'A new build',
        say: 'Every build starts empty: one building with a ground floor, ready to draw on. This button holds its buildings and storeys.',
        at: '.level-btn',
      },
      {
        title: 'The tools',
        say: 'The tools are always on screen: down the side here, or along the bottom on a phone under Build, Electrics and More. Hide folds them away to a single button when you want the whole screen.',
        at: T('dock'),
      },
      {
        title: 'Plan, 3D and Walk',
        say: 'Three ways to look at the build: the drawing, a 3D model you can turn, and walking through it on foot.',
        at: '.topbar .seg',
      },
      {
        title: 'The rest of it',
        say: 'The tabs hold everything else: circuits, test results, certificates, assets and progress. We will visit each one.',
        at: '.nav',
      },
    ],
  },
  {
    id: 'rooms',
    title: 'Rooms and walls',
    blurb: 'Drag out rooms, draw walls, name spaces',
    steps: [
      {
        title: 'Drag out a room',
        say: 'Room tool: choose the kind of room in the bar below, then drag from one corner to the opposite one. This is the living room, 4.2 m by 4.4 m.',
        at: T('tool-room'),
        ui: scene('g', { tool: 'room', roomType: 'living' }),
        run: (p, c) => room(p, c, 'g', 'living', 0, 0, 4.2, 4.4, 'living', 'Living room'),
        then: hit('room', 'living'),
        fit: true,
      },
      {
        title: 'Rooms snap together',
        say: 'Start the next room on a corner of the last one. They snap together and share the wall between them. This is the hall.',
        ui: { roomType: 'hall' },
        run: (p, c) => room(p, c, 'g', 'hall', 4.2, 0, 6.3, 4.4, 'hall', 'Hall'),
        then: hit('room', 'hall'),
        fit: true,
      },
      {
        title: 'Carry on round the floor',
        say: 'A cloakroom and a utility off the hall, and a kitchen/diner right across the back.',
        ui: { roomType: 'kitchen' },
        run: (p, c) => {
          room(p, c, 'g', 'cloak', 6.3, 0, 9, 1.8, 'wc', 'Cloakroom')
          room(p, c, 'g', 'utility', 6.3, 1.8, 9, 4.4, 'utility', 'Utility')
          room(p, c, 'g', 'kitchen', 0, 4.4, 9, 7.6, 'kitchen', 'Kitchen / diner')
        },
        then: hit('room', 'kitchen'),
        fit: true,
      },
      {
        title: 'Change a room',
        say: 'Tap a room with Select to rename it, change its kind or read its sizes. Drag a corner or an edge to reshape it — to any size you like.',
        at: '.inspector',
        ui: pick('room', 'living'),
      },
      {
        title: 'Draw walls',
        say: 'Wall tool: tap from corner to corner. Three walls against the side of the house close in a new space — the garage.',
        at: T('tool-wall'),
        ui: { tool: 'wall', selection: null },
        run: (p, c) => {
          const b = house(p, c)
          addWall(p, b.id, c.id.g, v(9, 0), v(12, 0))
          addWall(p, b.id, c.id.g, v(12, 0), v(12, 5.6))
          addWall(p, b.id, c.id.g, v(12, 5.6), v(9, 5.6))
          const l = level(p, c, 'g')
          c.id.garage = l.rooms[l.rooms.length - 1].id
        },
        then: hit('room', 'garage'),
        fit: true,
      },
      {
        title: 'Name a space',
        say: 'Label tool: tap a space and choose its name from the list, or type your own. It is now the Garage.',
        at: T('tool-label'),
        ui: { tool: 'label' },
        run: (p, c) => {
          const l = level(p, c, 'g')
          const r = l.rooms.find((x) => x.id === c.id.garage)!
          r.name = uniqueRoomName(l, 'Garage', r.id)
          r.named = true
          r.type = 'garage'
        },
        then: hit('room', 'garage'),
      },
      {
        title: 'Mark out an area with no walls',
        say: 'Open plan? Area tool: drag a box round part of the floor, or tap each corner of it, and name it. No walls go up, and what you put in it is listed as being there. Here, the workbench at the back of the garage.',
        at: T('tool-area'),
        ui: { tool: 'area' },
        run: (p, c) => {
          const l = level(p, c, 'g')
          const r = addArea(p, house(p, c).id, l.id, box(9.6, 4.4, 11.9, 5.5))!
          r.name = 'Workbench'
          r.named = true
          c.id.bench = r.id
        },
        then: hit('room', 'bench'),
      },
      {
        title: 'Trace over a drawing',
        say: 'Got the architect’s drawing? Trace puts a photo or a PDF of it under the plan. Tap both ends of something you know the length of, type the length, and it is to scale: then draw the walls over the top.',
        at: T('tool-trace'),
        ui: { tool: 'select', dockGroup: 'build' },
      },
    ],
  },
  {
    id: 'doors',
    title: 'Doors and windows',
    blurb: 'Fit them with a tap, then set any size',
    steps: [
      {
        title: 'Fit a door',
        say: 'Door tool: tap a wall and a door is fitted there. This is the front door, into the hall.',
        at: T('tool-door'),
        ui: scene('g', { tool: 'door' }),
        run: (p, c) => door(p, c, 'g', 'frontDoor', 5.6, 0, 0, 0.9),
        then: hit('opening', 'frontDoor'),
        fit: true,
      },
      {
        title: 'Doors inside',
        say: 'The same for every room: living room, kitchen, cloakroom, utility, and through from the utility to the garage.',
        run: (p, c) => {
          door(p, c, 'g', 'd1', 4.2, 0.6, N)
          door(p, c, 'g', 'd2', 5.7, 4.4, 0)
          door(p, c, 'g', 'd3', 6.3, 1.0, N, 0.7)
          door(p, c, 'g', 'd4', 7.6, 4.4, 0)
          door(p, c, 'g', 'd5', 9, 3.2, N)
          door(p, c, 'g', 'd6', 10.5, 5.6, 0, 0.84)
        },
      },
      {
        title: 'Any style and size',
        say: 'Select a door to choose another style from the pictures, or to set its width and height. These are patio doors 1.8 m wide, at the back.',
        at: '.inspector',
        run: (p, c) => door(p, c, 'g', 'patioDoor', 2.5, 7.6, 0, 1.8, 2.05),
        after: pick('opening', 'patioDoor'),
      },
      {
        title: 'A garage door',
        say: 'Garage door has a tool of its own: roller, up and over, sectional or side hung, in the sizes they are sold in. Tap the wall and it goes in, shut. Its panel opens it, and so does a tap when you are walking round.',
        at: T('tool-garage'),
        ui: { tool: 'garage', selection: null },
        run: (p, c) => {
          door(p, c, 'g', 'garageDoor', 10.5, 0, 0)
          Object.assign(level(p, c, 'g').openings.find((x) => x.id === c.id.garageDoor)!, asStyle('sectional'))
        },
        then: hit('opening', 'garageDoor'),
      },
      {
        title: 'Windows',
        say: 'Window tool: tap a wall. Each window goes in at a standard size and sill height, ready to change.',
        at: T('tool-window'),
        ui: { tool: 'window', selection: null },
        run: (p, c) => {
          win(p, c, 'g', 'w1', 2.1, 0, 0, 1.8)
          win(p, c, 'g', 'w2', 0, 2.2, N)
          win(p, c, 'g', 'w3', 0, 6.0, N)
          win(p, c, 'g', 'w4', 6.5, 7.6, 0, 1.5, 1.05, 1.05)
          win(p, c, 'g', 'w5', 9, 6.6, N, 0.9)
          win(p, c, 'g', 'cloakWin', 7.65, 0, 0, 0.9)
        },
      },
      {
        title: 'Size and sill height',
        say: 'Select a window to set its width, height and how high the sill is. The cloakroom window is made small and high up.',
        at: '.inspector',
        ui: pick('opening', 'cloakWin'),
        run: (p, c) => {
          const o = level(p, c, 'g').openings.find((x) => x.id === c.id.cloakWin)!
          o.width = 0.6
          o.height = 0.6
          o.sill = 1.5
        },
      },
    ],
  },
  {
    id: 'stairs',
    title: 'Stairs and upstairs',
    blurb: 'A staircase, a second storey and its rooms',
    steps: [
      {
        title: 'Stairs',
        say: 'Stairs tool: choose straight, L-shaped or U-shaped, tap where the bottom step is and drag the way you climb. Width, depth of step and number of steps are all yours to set.',
        at: T('tool-stairs'),
        ui: scene('g', { tool: 'stairs', stairShape: 'straight' }),
        run: (p, c) => {
          c.id.stairs = addStair(p, c.id.house, c.id.g, { x: 4.7, y: 1.2, angle: Math.PI / 2, going: 0.2, width: 0.9 })!.id
        },
        after: pick('stair', 'stairs'),
        then: hit('stair', 'stairs'),
      },
      {
        title: 'Add a storey',
        say: 'Buildings and storeys: one added on top starts empty, or you can copy the one below with all its rooms. Each has its own height and floor: timber joists or solid.',
        at: '.level-row',
        ui: { panel: 'levels', selection: null },
        run: (p, c) => {
          c.id.f = addLevel(p, c.id.house, 'First floor')!.id
        },
      },
      {
        title: 'Rooms upstairs',
        say: 'Upstairs, the floor below shows faintly underneath to draw over. Two bedrooms, the landing and the bathroom.',
        at: T('tool-room'),
        ui: on('f', { panel: 'none', tool: 'room', roomType: 'bedroom' }),
        run: (p, c) => {
          room(p, c, 'f', 'bed2', 0, 0, 4.2, 4.4, 'bedroom', 'Bedroom 2')
          room(p, c, 'f', 'landing', 4.2, 0, 6.3, 4.4, 'landing', 'Landing')
          room(p, c, 'f', 'bath', 6.3, 0, 9, 2.6, 'bathroom', 'Bathroom')
          room(p, c, 'f', 'bed1', 0, 4.4, 5, 7.6, 'bedroom', 'Bedroom 1')
        },
        fit: true,
      },
      {
        title: 'A room of any shape',
        say: 'Shape tool: tap each corner in turn, then Finish — for rooms that are not a plain rectangle. Bedroom 3 is L-shaped.',
        at: T('tool-poly'),
        ui: { tool: 'poly' },
        run: (p, c) => {
          c.id.bed3 = addRoom(p, c.id.house, c.id.f, [v(6.3, 2.6), v(9, 2.6), v(9, 7.6), v(5, 7.6), v(5, 4.4), v(6.3, 4.4)], 'bedroom', 'Bedroom 3')!.id
        },
        then: hit('room', 'bed3'),
      },
      {
        title: 'Doors and windows upstairs',
        say: 'Doors and windows go in the same way. The stairs have cut their own opening through this floor, only as big as they need: select them to make it bigger, move it or leave it out.',
        at: T('tool-door'),
        ui: { tool: 'door' },
        run: (p, c) => {
          door(p, c, 'f', 'fd1', 4.2, 0.6, N)
          door(p, c, 'f', 'fd2', 6.3, 1.6, N)
          door(p, c, 'f', 'fd3', 4.65, 4.4, 0)
          door(p, c, 'f', 'fd4', 5.75, 4.4, 0)
          win(p, c, 'f', 'fw1', 2.1, 0, 0, 1.8)
          win(p, c, 'f', 'fw2', 5.25, 0, 0, 0.9)
          win(p, c, 'f', 'fw3', 7.65, 0, 0, 0.9, 0.9, 1.2)
          win(p, c, 'f', 'fw4', 0, 2.2, N)
          win(p, c, 'f', 'fw5', 0, 6.0, N)
          win(p, c, 'f', 'fw6', 2.5, 7.6, 0, 1.5)
          win(p, c, 'f', 'fw7', 7, 7.6, 0, 1.5)
          win(p, c, 'f', 'fw8', 9, 5.2, N)
        },
      },
      {
        title: 'Changing storey',
        say: 'These buttons change the storey you are working on: G for the ground floor, 1 for the first floor — and A for the attic, once there is a roof.',
        at: '.levelpills',
        ui: { tool: 'select' },
      },
    ],
  },
  {
    id: 'roof',
    title: 'The roof',
    blurb: 'Gable, hip, lean-to or flat — and one for each part',
    steps: [
      {
        title: 'Put the roof on',
        say: 'Roof: choose gable, hipped, lean-to or flat, then set the pitch and how far it overhangs the walls. It is one roof over the whole building unless you ask for more.',
        at: first(T('tool-roof'), '.modal .stair-shapes'),
        ui: scene('g', { panel: 'roof' }),
        run: (p, c) => {
          house(p, c).roof = defaultRoof('gable')
        },
      },
      {
        title: 'A roof for each part',
        say: 'A lower part — a garage, a porch, an extension — can have a roof of its own, and each is named by the floor it covers. Here the ground floor roof, over the garage, becomes a lean-to.',
        run: (p, c) => {
          const b = house(p, c)
          const part = roofOver(b, c.id.g, box(9, 0, 12, 5.6))
          if (part) setPartRoof(b, part, { kind: 'mono', pitch: 15, overhang: 0.3 })
        },
      },
      {
        title: 'The attic',
        say: 'A pitched roof brings an attic with it: A on the storey buttons. It is a room like any other — name it, divide it, wire it. The lines show the ridge and where there is 1.5 m of headroom.',
        ui: (c, p) => ({ ...CLEAR, layers: { ...defaultLayers }, buildingId: c.id.house, levelId: atticOf(house(p, c))?.id ?? c.id.f }),
        fit: true,
      },
      {
        title: 'Windows in the roof',
        say: 'In an attic the Build tools have Skylight and Dormer. Tap the slope and it is fitted; drag it to move it. A dormer gives headroom where the roof comes down low.',
        run: (p, c) => {
          const b = house(p, c)
          const l = atticOf(b)
          if (!l) return
          const dormer = addRoofWindow(b, l, 'dormer', v(2.6, 6.6))
          const light = addRoofWindow(b, l, 'window', v(6.4, 5.6))
          if (dormer) c.id.dormer = dormer.id
          if (light) c.id.skylight = light.id
        },
        then: hit('roofwin', 'dormer'),
      },
      {
        title: 'See it standing',
        say: 'In 3D the house stands with its roof on. Drag to turn it; pinch or scroll to zoom.',
        at: '.topbar .seg',
        ui: (c) => ({ panel: 'none', mode: '3d', layers: { ...defaultLayers, allLevels: true }, levelId: c.id.g }),
        shot: { from: [-3.5, 7.5, -10.5], to: [6.2, 2.4, 3.2] },
      },
    ],
  },
  {
    id: 'garden',
    title: 'The garden',
    blurb: 'Lawns, patio, decking, ground at different heights, fences and paths',
    steps: [
      {
        title: 'Out to the garden',
        say: 'The Garden button takes you outside. Everything out of doors is drawn here, round the house.',
        at: T('tab-garden'),
        then: T('tool-ground'),
        ui: scene(),
        run: (p, c) => {
          const g = ensureGrounds(p)
          c.id.garden = g.id
          c.id.gl = g.levels[0].id
        },
        after: outside({ tool: 'ground', groundKind: 'lawn', groundLevel: undefined }),
      },
      {
        title: 'Lay the lawns',
        say: 'Garden tool: choose what to lay, tap each corner of it, then Finish. A lawn at the front and a big one at the back.',
        at: T('garden-kind'),
        ui: outside({ tool: 'ground', groundKind: 'lawn', groundLevel: undefined }),
        run: (p, c) => {
          lay(p, c, 'lawnBack', 'lawn', box(-3, 7.6, 13, 15), 'Back lawn')
          lay(p, c, 'lawnFront', 'lawn', box(-3, -6, 8.6, 0), 'Front lawn')
        },
        fit: true,
      },
      {
        title: 'Patio, drive and gravel',
        say: 'Change the kind and lay the next piece — each new piece sits on top of the last. A patio by the back doors, a block-paved drive, and gravel down both sides.',
        ui: { groundKind: 'patio' },
        run: (p, c) => {
          lay(p, c, 'patio', 'patio', box(0, 7.6, 6, 10.6))
          lay(p, c, 'drive', 'paving', box(8.6, -6, 13, 0), 'Drive')
          lay(p, c, 'gravel1', 'gravel', box(-3, 0, 0, 7.6), 'Side passage')
          lay(p, c, 'gravel2', 'gravel', [v(12, 0), v(13, 0), v(13, 7.6), v(9, 7.6), v(9, 5.6), v(12, 5.6)], 'Behind the garage')
        },
        fit: true,
      },
      {
        title: 'Decking at a height',
        say: 'Every piece has a height. Set it here in millimetres before you lay it: this decking is 300 mm above the lawn, with steps down to it.',
        at: T('garden-height'),
        ui: { groundKind: 'decking', groundLevel: 0.3 },
        run: (p, c) => {
          lay(p, c, 'deck', 'decking', box(6, 7.6, 9.6, 10.6), undefined, { level: 0.3 })
          lay(p, c, 'deckSteps', 'steps', box(7, 10.6, 8.6, 11.2), 'Deck steps', { level: 0, to: 0.3, dir: 0 })
        },
      },
      {
        title: 'Change it afterwards',
        say: 'Tap any piece with Select for its panel: name, kind, height, whether it slopes and which way it climbs. Drag its corners to reshape it.',
        at: '.inspector',
        ui: pick('ground', 'deck'),
      },
      {
        title: 'Ground at different levels',
        say: 'The far end of this garden is 900 mm higher. A top lawn, a bank that slopes up to it, and a flight of steps cut into the bank.',
        ui: { tool: 'ground', selection: null, groundKind: 'lawn', groundLevel: 0.9 },
        run: (p, c) => {
          lay(p, c, 'bank', 'lawn', box(-3, 15, 13, 16.5), 'Bank', { level: 0, to: 0.9, dir: 2 })
          lay(p, c, 'lawnTop', 'lawn', box(-3, 16.5, 13, 20), 'Top lawn', { level: 0.9 })
          lay(p, c, 'bankSteps', 'steps', box(4, 15, 5.6, 16.5), 'Garden steps', { level: 0, to: 0.9, dir: 2 })
        },
        at: T('garden-height'),
        fit: true,
      },
      {
        title: 'A pond and a raised bed',
        say: 'Heights go down as well as up: a pond sunk 300 mm into the lawn. And a raised planting bed along the fence.',
        ui: { groundKind: 'pond', groundLevel: -0.3 },
        run: (p, c) => {
          lay(p, c, 'pond', 'pond', [v(9.6, 12), v(11.6, 11.7), v(12.2, 13), v(11.2, 14.2), v(9.4, 13.6)], undefined, { level: -0.3 })
          lay(p, c, 'bed', 'bed', box(-3, 7.6, -1.8, 15), 'Raised bed', { level: 0.25 })
        },
        at: T('garden-height'),
      },
      {
        title: 'Fences, hedges and walls',
        say: 'Fences, hedges and garden walls are drawn as lines: tap along the line, then Finish. They follow the ground up and down, and you set how tall they stand.',
        ui: { groundKind: 'fence', groundLevel: undefined },
        run: (p, c) => {
          lay(p, c, 'fence', 'fence', [v(-3, 0), v(-3, 20), v(13, 20), v(13, 0)])
          lay(p, c, 'hedge', 'hedge', [v(-3, -6), v(4.6, -6)])
          lay(p, c, 'gwall', 'gwall', [v(6.6, -6), v(8.6, -6)], 'Front wall')
        },
        fit: true,
      },
      {
        title: 'Paths and roads',
        say: 'Road tool: a footpath to the front door, and the road past the house. It draws car parks and yards for bigger sites too.',
        at: T('tool-road'),
        ui: { tool: 'road', roadKind: 'path' },
        run: (p, c) => {
          const path = addRoad(p, 'path', [v(5.6, -6), v(5.6, 0)])
          path.name = 'Front path'
          c.id.path = path.id
          const road = addRoad(p, 'road', [v(-8, -9.4), v(18, -9.4)])
          road.name = 'Orchard Road'
          c.id.road = road.id
        },
        fit: true,
      },
      {
        title: 'The garden in 3D',
        say: 'In 3D the garden is built to those heights: the raised deck, the bank and its steps, the top lawn and the sunken pond.',
        ui: { mode: '3d', tool: 'select', layers: { ...defaultLayers, allLevels: true } },
        shot: { from: [-10, 15, 34], to: [5, 0, 9] },
      },
    ],
  },
  {
    id: 'glass',
    title: 'A conservatory and finishes',
    blurb: 'Glass against the back wall, and what the floors and walls are done in',
    steps: [
      {
        title: 'Put up a conservatory',
        say: 'Conservatory is under Build. Choose Lean-to, Edwardian, Gable or Victorian, then tap the outside wall it goes against. The doors in that wall stay, and are the way into it.',
        at: T('tool-conservatory'),
        ui: scene('g', { tool: 'conservatory', conservatory: { width: 3.5, depth: 2.5 } }),
        run: (p, c) => {
          const r = addConservatory(p, { buildingId: c.id.house, levelId: c.id.g, at: v(2.05, 7.7) }, { ...USUAL, width: 3.5, depth: 2.5 })
          if (typeof r !== 'string') c.id.glass = r.id
        },
        // put down again, what the tool is chosen from is out of the way of what it has put up
        after: { tool: 'select' },
        then: hit('room', 'glass'),
        fit: true,
      },
      {
        title: 'Change it, or start from a room',
        say: 'Its panel has the size, the low wall, the doors and the roof. If you have drawn it as a room already, tap the room, set Type to Conservatory and press Make it glass. Undo takes it back.',
        at: '.inspector .cons-panel',
        ui: pick('room', 'glass'),
      },
      {
        title: 'What a floor is done in',
        say: 'Tap a room, and Finishes in its panel has the floor, the walls and the ceiling. There are hundreds to choose from, by picture: wood, tiles, carpet, paint and more. The living room here is now in dark oak boards.',
        at: '.inspector .fin-list',
        ui: scene('g', (c) => ({
          mode: '3d',
          panel: 'finishes',
          selection: { t: 'room', id: c.id.living },
          finishing: { t: 'room', id: c.id.living, part: 'floor' },
          layers: { ...defaultLayers, roof: false, ceilings: false, allLevels: false },
        })),
        run: (p, c) => finish(p, { t: 'room', id: c.id.living, part: 'floor' }, 'floor-oak-dark'),
        shot: { from: [1.2, 8.5, -3.2], to: [2.1, 0, 2.3] },
      },
      {
        title: 'The walls outside',
        say: 'Outside there is brick, stone, render and boards. In 3D, tap a wall and press Finishes: it can be that wall, that side of the house, that storey or all of them. “As it was” puts back what was there.',
        at: '.inspector .fin-seg',
        ui: scene('f', (c, p) => {
          const b = house(p, c)
          return { mode: '3d', panel: 'finishes', finishing: sideAt(b, level(p, c, 'f'), v(2.5, 7.6), v(0, 1)), layers: { ...defaultLayers, allLevels: true } }
        }),
        run: (p, c) => {
          const at = sideAt(house(p, c), level(p, c, 'f'), v(2.5, 7.6), v(0, 1))
          if (at) finish(p, at, 'timber-cedar')
        },
        shot: { from: [-2.5, 5.2, 19], to: [3.6, 2.4, 7] },
      },
    ],
  },
  {
    id: 'walk',
    title: '3D and walking through',
    blurb: 'Turn the model, build and change things in it, and walk the house and garden',
    steps: [
      {
        title: 'The 3D model',
        say: '3D shows the whole build at once. Drag to turn it, pinch or scroll to zoom, and drag with two fingers — or the right mouse button — to slide it.',
        ui: scene('g', { mode: '3d', layers: { ...defaultLayers, allLevels: true } }),
        shot: { from: [22, 15, -17], to: [5.5, 1.5, 5] },
      },
      {
        title: 'Layers',
        say: 'Layers choose what is drawn: the roof and ceilings, see-through walls, the garden, joists, cables, labels and more.',
        at: 'button[aria-label="Layers"]',
        ui: { panel: 'layers' },
      },
      {
        title: 'Look inside',
        say: 'With the roof and ceilings off and one storey showing, you can look straight down into every room.',
        ui: { panel: 'none', layers: { ...defaultLayers, roof: false, ceilings: false, allLevels: false } },
        shot: { from: [4.5, 19, 15.5], to: [5.2, 0, 3.9] },
      },
      {
        title: 'Build in 3D',
        say: 'The tools are all here too. Tap the floor from corner to corner for a wall, or tap a wall for a door. Three walls against the side of the garage close in a cupboard, and that is a space of its own.',
        at: T('tool-wall'),
        ui: { tool: 'wall' },
        run: (p, c) => {
          const corners = [v(12, 3.2), v(11, 3.2), v(11, 4.6), v(12, 4.6)]
          for (let i = 0; i < 3; i++) addWall(p, c.id.house, c.id.g, corners[i], corners[i + 1])
          const l = level(p, c, 'g')
          const r = l.rooms.find((x) => pointInPoly(v(11.5, 3.9), x.poly) && x.id !== c.id.garage)
          if (r) Object.assign(r, { name: uniqueRoomName(l, 'Garage cupboard', r.id), named: true, type: 'cupboard' })
          door(p, c, 'g', 'cupDoor', 11, 3.9, N, 0.76)
        },
        // put down again, the walls are solid and what was built can be seen
        after: { tool: 'select' },
        then: first(T('tool-wall'), T('dock')),
        shot: { from: [6.4, 8.2, 6.2], to: [10.5, 0.4, 3.3] },
      },
      {
        title: 'Change it in 3D',
        say: 'Tap anything with Select and it has handles, as it does on the plan. Here the living room window is slid along its wall. Turn the view with two fingers, or the right mouse button, while a tool is in hand.',
        ui: pick('opening', 'w1'),
        run: (p, c) => {
          const o = level(p, c, 'g').openings.find((x) => x.id === c.id.w1)
          if (o) o.x = 1.6
        },
        then: hit('hold:opening', 'w1'),
        shot: { from: [-0.6, 3.6, -7.2], to: [2.2, 1.2, 0.6] },
      },
      {
        title: 'Walk in',
        say: 'Walk puts you inside at eye height. Push the joystick or use the arrow keys to move, and drag to look round. Or tap the floor and then the ring that shows there.',
        at: '.joystick',
        ui: { mode: 'walk', selection: null, layers: { ...defaultLayers } },
        go: (c) => ({ t: 'room', id: c.id.kitchen }),
      },
      {
        title: 'Up the stairs',
        say: 'Walk at the stairs and you climb them to the next floor — the ceiling above opens over the flight.',
        go: (c) => ({ t: 'stair', id: c.id.stairs }),
      },
      {
        title: 'Upstairs',
        say: 'Bedroom 1, on the first floor. Where there is the room for it, a small map in the corner shows where you are. Tap it to make it bigger, then tap where you want to go.',
        at: '.minimap',
        go: (c) => ({ t: 'room', id: c.id.bed1 }),
      },
      {
        title: 'Change it on foot',
        say: 'You can do it all from in here as well: pick up a tool and tap the wall or the floor, or tap what is there already to move it, size it or take it out. This window is made wider from inside the room.',
        at: '.inspector',
        ui: pick('opening', 'fw6'),
        run: (p, c) => {
          const o = level(p, c, 'f').openings.find((x) => x.id === c.id.fw6)
          if (o) o.width = 2.1
        },
        shot: { from: [2.5, 2.7, 5], to: [2.5, 3.9, 7.6] },
      },
      {
        title: 'Pictures and showing round',
        say: 'The three dots hold the rest: take a picture for the build, see what is behind the wall in front of you, walk through walls, or show someone round room by room.',
        at: T('more-3d'),
        ui: { selection: null },
      },
      {
        title: 'Out in the garden',
        say: 'Outside you walk on the real ground: over the lawn, round the pond and up the steps in the bank.',
        ui: { target: undefined, selection: null },
        shot: { from: [2.6, 0, 12.2], to: [8.6, 1.2, 18] },
      },
      {
        title: 'From the top lawn',
        say: 'Up on the top lawn, 900 mm higher, looking back over the garden to the house and the decking.',
        shot: { from: [4.8, 0.9, 18.6], to: [5.2, 1.4, 7.6] },
      },
    ],
  },
  {
    id: 'board',
    title: 'Consumer unit and sockets',
    blurb: 'Place the board, then sockets that wire themselves into rings',
    steps: [
      {
        title: 'The consumer unit',
        say: 'Board tool: tap the wall where the consumer unit goes. Everything you place after this is wired back to it.',
        at: T('tool-board'),
        ui: scene('g', { tool: 'board' }),
        run: (p, c) => {
          c.id.cu = addBoard(p, G(c, 7.0, 1.8, 1.6, N), { name: 'Consumer unit', ways: 16, make: 'All-RCBO, with surge protection', mainRating: 100 }).id
        },
        then: hit('board', 'cu'),
        fit: true,
      },
      {
        title: 'Choose an item',
        say: 'Electrics: choose an item from the tray — All items holds every kind there is — then tap where it goes. Anything for a wall snaps to the nearest wall.',
        at: '.tray-items',
        ui: { tool: 'point', placeKind: 'socket2' },
      },
      {
        title: 'Sockets wire themselves',
        say: 'With Wire automatically on, the first socket starts a ring final circuit and every one after it joins that ring. The ring always comes back to the board.',
        at: '.tray-wiring',
        run: (p, c) => {
          c.id.ringG = put(p, c, 'sUtil1', 'socket2', G(c, 8.4, 1.8, 1.1, N), 'Utility socket 1').circuitId!
          put(p, c, 'sUtil2', 'socket2', G(c, 9, 3.9, 1.1, W), 'Utility socket 2')
          put(p, c, 'sKit1', 'socket2', G(c, 7.9, 7.6, 1.1, S), 'Kitchen worktop 1')
        },
        then: hit('point', 'sKit1'),
      },
      {
        title: 'Round the ground floor',
        say: 'Kitchen worktop, dining end, living room and hall. Each new socket is slotted into the ring wherever it adds the least cable.',
        run: (p, c) => {
          put(p, c, 'sKit2', 'socket2', G(c, 5.2, 7.6, 1.1, S), 'Kitchen worktop 2')
          put(p, c, 'sKit3', 'socket2', G(c, 9, 5.0, 1.1, W), 'Kitchen worktop 3')
          put(p, c, 'sDin1', 'socket2', G(c, 0, 5.0, 0.45, E), 'Dining socket')
          put(p, c, 'sLiv1', 'socket2', G(c, 0, 3.6, 0.45, E), 'Living socket 1')
          put(p, c, 'sLiv2', 'socket2', G(c, 0, 0.8, 0.45, E), 'Living socket 2')
          put(p, c, 'sLiv3', 'socket2', G(c, 3.5, 0, 0.45, N), 'Living socket 3')
          put(p, c, 'sLiv4', 'socket2', G(c, 4.2, 3.4, 0.45, W), 'Living socket 4')
          put(p, c, 'sHall', 'socket2', G(c, 6.3, 3.0, 0.45, W), 'Hall socket')
        },
      },
      {
        title: 'Set a height',
        say: 'Select any item to set its height, name it or move it to another circuit. The worktop sockets sit at 1100 mm; the others at 450 mm.',
        at: '.inspector',
        ui: pick('point', 'sKit1'),
      },
      {
        title: 'Look at a wall',
        say: 'Wall shows one wall square-on, with its doors and windows, so items can be placed and dragged to an exact height. This is the back wall of the kitchen.',
        at: '.facebar',
        ui: (c, p) => ({ selection: null, tool: 'select', face: 'wall', pickWall: false, elev: faceAt(level(p, c, 'g'), v(5, 7.3)) }),
      },
      {
        title: 'Or stand in the room',
        say: 'Walk is just as exact. Stand where it goes, tap the wall, and it is fitted there at that height. Here is a socket for a television, up on the living room wall and on the same ring.',
        ui: scene('g', { mode: 'walk', tool: 'point', placeKind: 'socket2' }),
        run: (p, c) => void put(p, c, 'sTv', 'socket2', G(c, 2.1, 4.4, 1.4, S), 'Television socket'),
        shot: { from: [2.1, 0, 1.5], to: [2.1, 1.4, 4.4] },
      },
      {
        title: 'A spur off the ring',
        say: 'To wire by hand instead, select an item and choose Wire on, then place the next one: a fused spur for the boiler, taken off the utility socket.',
        ui: scene('g', { tool: 'point', placeKind: 'fcu' }),
        run: (p, c) => {
          c.id.fcu = addPoint(p, 'fcu', G(c, 9, 2.6, 1.2, W), c.id.ringG, { t: 'p', id: c.id.sUtil2 }, { label: 'Boiler spur' }).id
        },
        then: hit('point', 'fcu'),
      },
      {
        title: 'Upstairs sockets',
        say: 'On the first floor the first socket starts a second ring, for that floor. Sockets for three bedrooms and the landing.',
        ui: on('f', { tool: 'point', placeKind: 'socket2' }),
        run: (p, c) => {
          c.id.ringF = put(p, c, 'sB3a', 'socket2', F(c, 9, 3.4, 0.45, W), 'Bed 3 socket 1').circuitId!
          put(p, c, 'sB3b', 'socket2', F(c, 9, 6.6, 0.45, W), 'Bed 3 socket 2')
          put(p, c, 'sB3c', 'socket2', F(c, 5, 6.2, 0.45, E), 'Bed 3 socket 3')
          put(p, c, 'sB1a', 'socket2', F(c, 5, 5.4, 0.45, W), 'Bed 1 socket 1')
          put(p, c, 'sB1b', 'socket2', F(c, 1.2, 7.6, 0.45, S), 'Bed 1 socket 2')
          put(p, c, 'sB1c', 'socket2', F(c, 0, 5.0, 0.45, E), 'Bed 1 socket 3')
          put(p, c, 'sB2a', 'socket2', F(c, 0, 3.6, 0.45, E), 'Bed 2 socket 1')
          put(p, c, 'sB2b', 'socket2', F(c, 0, 0.8, 0.45, E), 'Bed 2 socket 2')
          put(p, c, 'sB2c', 'socket2', F(c, 3.4, 0, 0.45, N), 'Bed 2 socket 3')
          put(p, c, 'sLand', 'socket2', F(c, 6.3, 3.4, 0.45, W), 'Landing socket')
        },
        fit: true,
      },
    ],
  },
  {
    id: 'lights',
    title: 'Lights and switches',
    blurb: 'Lights, a grid of downlights, and what each switch works',
    steps: [
      {
        title: 'A light and its switch',
        say: 'Place a light, then its switch: the switch picks up the lights in its room by itself. A pendant and a dimmer in the living room.',
        at: '.tray-items',
        ui: scene('g', { tool: 'point', placeKind: 'light' }),
        run: (p, c) => {
          c.id.lightsG = put(p, c, 'lLiv', 'light', G(c, 2.1, 2.2, 2.4), 'Living room light').circuitId!
          put(p, c, 'swLiv', 'dimmer', G(c, 4.2, 1.2, 1.2, W), 'Living room dimmer')
        },
        then: hit('point', 'swLiv'),
      },
      {
        title: 'A grid of downlights',
        say: 'Select a room and use Lay out a grid: eight downlights set out evenly over the kitchen and looped one to the next, then their switch by the door.',
        at: '.inspector',
        ui: pick('room', 'kitchen'),
        run: (p, c) => {
          addGrid(p, c.id.house, c.id.g, box(0, 4.4, 9, 7.6), 'downlight', 2, 4)
          put(p, c, 'swKit', 'switch1', G(c, 6.25, 4.4, 1.2, N), 'Kitchen switch')
        },
      },
      {
        title: 'The rest downstairs',
        say: 'Hall, utility and cloakroom lights, and two battens in the garage — all on one lighting circuit for the floor.',
        ui: { tool: 'point', placeKind: 'light', selection: null },
        run: (p, c) => {
          put(p, c, 'lHall', 'light', G(c, 5.7, 2.4, 2.4), 'Hall light')
          put(p, c, 'swHall', 'switch1', G(c, 6.3, 0.35, 1.2, W), 'Hall switch')
          put(p, c, 'lUtil', 'light', G(c, 7.65, 3.1, 2.4), 'Utility light')
          put(p, c, 'swUtil', 'switch1', G(c, 8.2, 4.4, 1.2, S), 'Utility switch')
          put(p, c, 'lCloak', 'light', G(c, 7.65, 0.9, 2.4), 'Cloakroom light')
          put(p, c, 'swCloak', 'switch1', G(c, 6.3, 1.5, 1.2, E), 'Cloakroom switch')
          put(p, c, 'lGar1', 'batten', G(c, 10.5, 1.5, 2.4), 'Garage batten 1')
          put(p, c, 'lGar2', 'batten', G(c, 10.5, 4.0, 2.4), 'Garage batten 2')
          put(p, c, 'swGar', 'switch1', G(c, 9, 2.6, 1.2, E), 'Garage switch')
        },
      },
      {
        title: 'Which switch works what',
        say: 'The letters on the plan tie each switch to its lights. Select a switch to add or take off lights, or to give it another gang.',
        at: '.inspector',
        ui: pick('point', 'swHall'),
      },
      {
        title: 'A second gang',
        say: 'The hall switch is given a second gang, and an outside light by the front door is put on it.',
        run: (p, c) => {
          put(p, c, 'lFront', 'outside-light', G(c, 6.25, 0, 2.2, S), 'Front door light')
          const gang = addGang(p, c.id.swHall)
          if (gang) setLightGroup(p, c.id.lFront, gang.id)
        },
        then: hit('point', 'lFront'),
      },
      {
        title: 'Lights upstairs',
        say: 'Bedrooms, the landing, and downlights in the bathroom on a pull-cord, with an extractor fan that runs with them — a second lighting circuit for this floor.',
        ui: on('f', { tool: 'point', placeKind: 'light', selection: null }),
        run: (p, c) => {
          c.id.lightsF = put(p, c, 'lB2', 'light', F(c, 2.1, 2.2, 2.4), 'Bed 2 light').circuitId!
          put(p, c, 'swB2', 'switch1', F(c, 4.2, 1.2, 1.2, W), 'Bed 2 switch')
          put(p, c, 'lB1', 'light', F(c, 2.5, 6.0, 2.4), 'Bed 1 light')
          put(p, c, 'swB1', 'switch1', F(c, 4.1, 4.4, 1.2, N), 'Bed 1 switch')
          put(p, c, 'lB3', 'light', F(c, 7.0, 5.6, 2.4), 'Bed 3 light')
          put(p, c, 'swB3', 'switch1', F(c, 6.25, 4.4, 1.2, N), 'Bed 3 switch')
          put(p, c, 'lBath1', 'downlight', F(c, 7.1, 1.3, 2.4), 'Bathroom downlight 1')
          put(p, c, 'lBath2', 'downlight', F(c, 8.2, 1.3, 2.4), 'Bathroom downlight 2')
          put(p, c, 'swBath', 'pull-cord', F(c, 6.7, 2.2, 2.4), 'Bathroom pull-cord')
          put(p, c, 'fan', 'extractor', F(c, 9, 0.7, 2.1, W), 'Bathroom fan')
          put(p, c, 'lLand', 'light', F(c, 5.6, 2.2, 2.4), 'Landing light')
          put(p, c, 'swLand', 'switch-2way', F(c, 6.3, 0.6, 1.2, W), 'Landing switch')
        },
        fit: true,
      },
      {
        title: 'What each core is',
        say: 'Select a light, a switch or a fan to see the cables that come to it. Each core has a button for phase, permanent live, switched live, neutral and earth: tap one to change it.',
        at: '.inspector .cable-here',
        ui: pick('point', 'fan'),
      },
      {
        title: 'Two-way switching',
        say: 'The landing light is worked from upstairs and from the hall. Put a two-way switch at each end and the 3-core cable between them is run for you.',
        ui: on('g'),
        run: (p, c) => {
          c.id.swStairs = addPoint(p, 'switch-2way', G(c, 4.7, 0, 1.2, N), c.id.lightsF, undefined, { label: 'Stairs switch' }).id
        },
        after: pick('point', 'swStairs'),
        then: hit('point', 'swStairs'),
      },
      {
        title: 'Work the switches',
        say: 'The bulb button lets you work them. Tap a switch and its lights come on, with the live cables lit up. Tap a board to turn a circuit off and see what goes dead.',
        at: T('operate-panel'),
        ui: scene('g', (c, p) => {
          const g = p.switching.find((x) => x.lights.includes(c.id.lLiv))
          return { operate: true, opAt: { t: 'point', id: c.id.swLiv }, sw: g ? { [gangKey(g.id, c.id.swLiv)]: true } : {} }
        }),
        fit: true,
      },
      {
        title: 'The same in 3D',
        say: 'In 3D and in Walk it goes dark, so you see what each switch does to the room. Handy for showing a client before anything is fitted.',
        ui: (c, p) => ({ mode: '3d', opAt: undefined, sw: allTo(p, true), levelId: c.id.g, layers: { ...defaultLayers, labels: false } }),
        shot: { from: [-3.5, 11, 13.5], to: [5.8, 0.6, 3.6] },
      },
    ],
  },
  {
    id: 'fixed',
    title: 'Cooker, shower, alarms and heating',
    blurb: 'Appliances that get a circuit of their own',
    steps: [
      {
        title: 'The cooker',
        say: 'Some items start a circuit of their own. The cooker switch starts a 32 A cooker circuit, and the outlet below it joins on.',
        at: '.tray-items',
        ui: scene('g', { tool: 'point', placeKind: 'cooker-switch' }),
        run: (p, c) => {
          c.id.cooker = put(p, c, 'cookSw', 'cooker-switch', G(c, 4.0, 7.6, 1.2, S), 'Cooker switch').circuitId!
          put(p, c, 'cookOut', 'cooker-outlet', G(c, 4.5, 7.6, 0.5, S), 'Cooker outlet')
        },
        then: hit('point', 'cookSw'),
      },
      {
        title: 'Smoke and heat alarms',
        say: 'Smoke alarms in the hall and on the landing and a heat alarm in the kitchen go on one circuit together, linked from one to the next.',
        ui: { placeKind: 'smoke' },
        run: (p, c) => {
          c.id.alarms = put(p, c, 'smHall', 'smoke', G(c, 5.7, 1.2, 2.4), 'Hall smoke alarm').circuitId!
          put(p, c, 'htKit', 'heat', G(c, 4.5, 6.0, 2.4), 'Kitchen heat alarm')
          put(p, c, 'smLand', 'smoke', F(c, 5.6, 3.3, 2.4), 'Landing smoke alarm')
        },
        then: hit('point', 'htKit'),
      },
      {
        title: 'Heating',
        say: 'The boiler supply and the room thermostat share a heating circuit.',
        ui: { placeKind: 'boiler' },
        run: (p, c) => {
          put(p, c, 'boiler', 'boiler', G(c, 9, 2.15, 1.4, W), 'Boiler')
          put(p, c, 'stat', 'thermostat', G(c, 4.2, 2.6, 1.5, E), 'Room thermostat')
        },
        then: hit('point', 'boiler'),
      },
      {
        title: 'The electric shower',
        say: 'Upstairs: a 9 kW shower on its own 40 A circuit, with an isolator outside the bathroom door. Choose New circuit in the tray when you want to choose the circuit yourself.',
        at: '.tray-wiring',
        ui: on('f', { placeKind: 'shower' }),
        run: (p, c) => {
          const sh = addCircuit(p, c.id.cu, 'shower', { name: 'Electric shower', ib: 39.1 })
          c.id.shower = sh.id
          const iso = addPoint(p, 'isolator', F(c, 6.3, 2.35, 2.1, W), undefined, undefined, { label: '45 A shower isolator' })
          iso.circuitId = sh.id
          c.id.showerIso = iso.id
          connect(p, sh.id, { t: 'b', id: c.id.cu }, { t: 'p', id: iso.id }, 'feed')
          c.id.showerPt = addPoint(p, 'shower', F(c, 8.5, 0, 1.8, N), sh.id, undefined, { label: 'Electric shower 9.0 kW' }).id
        },
        then: hit('point', 'showerPt'),
        fit: true,
      },
      {
        title: 'Data, TV and the doorbell',
        say: 'Aerial, data and bell points are placed the same way. They are extra-low voltage, so they are drawn and counted but not put on a circuit.',
        ui: on('g', { placeKind: 'tv' }),
        run: (p, c) => {
          put(p, c, 'tv', 'tv', G(c, 1.6, 0, 0.45, N), 'TV point')
          put(p, c, 'data', 'data', G(c, 1.2, 0, 0.45, N), 'Data point')
          put(p, c, 'bell', 'doorbell', G(c, 5.0, 0, 1.3, S), 'Doorbell')
        },
        then: hit('point', 'tv'),
      },
    ],
  },
  {
    id: 'outside',
    title: 'Garage, car charger and garden electrics',
    blurb: 'A circuit chosen by hand, and armoured cable to the garden',
    steps: [
      {
        title: 'A circuit of your choosing',
        say: 'The garage sockets go on a radial of their own: New circuit in the tray, choose 20 A radial, name it, and what you place next goes on it.',
        at: '.tray-wiring',
        ui: scene('g', (c) => ({ tool: 'point', placeKind: 'socket2', autoWire: false, activeCircuitId: c.id.ringG })),
        run: (p, c) => {
          const gs = addCircuit(p, c.id.cu, 'radial20', { name: 'Garage sockets' })
          c.id.garageSockets = gs.id
          c.id.sGar1 = addPoint(p, 'socket2', G(c, 9, 1.2, 1.1, E), gs.id, undefined, { label: 'Garage socket 1' }).id
          c.id.sGar2 = addPoint(p, 'socket2', G(c, 12, 2.6, 1.1, W), gs.id, undefined, { label: 'Garage socket 2' }).id
          c.id.sGar3 = addPoint(p, 'socket2', G(c, 11.4, 5.6, 1.1, S), gs.id, undefined, { label: 'Workbench socket' }).id
        },
        after: (c) => ({ activeCircuitId: c.id.garageSockets }),
        then: hit('point', 'sGar2'),
        fit: true,
      },
      {
        title: 'The car charger',
        say: 'Back on Wire automatically: an EV charge point on the front wall by the drive gets a 32 A circuit to itself.',
        ui: { autoWire: true, placeKind: 'ev' },
        run: (p, c) => {
          c.id.ev = put(p, c, 'evPt', 'ev', G(c, 8.6, 0, 1.2, S), 'EV charge point 7.4 kW').circuitId!
          const ev = p.circuits.find((x) => x.id === c.id.ev)
          if (ev) ev.rcdType = 'B'
          put(p, c, 'sOut', 'socket-out', G(c, 5.2, 7.6, 0.5, N), 'Patio socket')
        },
        then: hit('point', 'evPt'),
      },
      {
        title: 'Garden lights',
        say: 'Out in the garden, the Lights button has spike lights, deck lights, lamp posts and more. The first one starts a garden lighting circuit in armoured cable.',
        at: T('tool-lights'),
        ui: outside({ tool: 'point', placeKind: 'spike-light' }),
        run: (p, c) => {
          c.id.gardenLights = stand(p, c, 'gl1', 'spike-light', -1.2, 8.8, 'Bed spike light 1').circuitId!
          stand(p, c, 'gl2', 'spike-light', -1.2, 11.6, 'Bed spike light 2')
          stand(p, c, 'gl3', 'spike-light', -1.2, 14, 'Bed spike light 3')
        },
        then: hit('point', 'gl1'),
        fit: true,
      },
      {
        title: 'Deck lights and a lamp post',
        say: 'Deck lights along the edge of the decking and a lamp post by the garden steps join the same circuit. Each one stands at the height of the ground it is on.',
        ui: { placeKind: 'deck-light' },
        run: (p, c) => {
          stand(p, c, 'dl1', 'deck-light', 6.4, 10.3, 'Deck light 1')
          stand(p, c, 'dl2', 'deck-light', 7.8, 10.3, 'Deck light 2')
          stand(p, c, 'dl3', 'deck-light', 9.2, 10.3, 'Deck light 3')
          stand(p, c, 'post', 'post-lantern', 6.2, 14.6, 'Garden lamp post')
        },
        then: hit('point', 'post'),
      },
      {
        title: 'Power in the garden',
        say: 'A pump for the pond starts a garden power circuit. Cables out of doors in armoured cable are buried at 500 mm unless you say otherwise.',
        ui: { placeKind: 'pond-pump' },
        run: (p, c) => {
          c.id.gardenPower = stand(p, c, 'pump', 'pond-pump', 10.6, 12.8, 'Pond pump').circuitId!
        },
        then: hit('point', 'pump'),
      },
    ],
  },
  {
    id: 'cables',
    title: 'Cables, routes and views',
    blurb: 'Where every cable runs, and drawing a route of your own',
    steps: [
      {
        title: 'Every cable is routed',
        say: 'Each cable is run the way it would be installed: up or down the wall, through the ceiling void or under the floor. Tap one to see its length and every stretch of its route.',
        at: '.inspector',
        ui: scene('g', (c, p) => {
          const k = p.cables.find((x) => x.circuitId === c.id.cooker && x.a.t === 'b')
          return k ? { selection: { t: 'cable', id: k.id } } : {}
        }),
        fit: true,
      },
      {
        title: 'Above the ceiling',
        say: 'Ceiling shows what runs in the void above this storey: runs up there are drawn in full, the rest dotted, with a mark where each one comes up a wall.',
        at: '.facebar',
        ui: { selection: null, face: 'ceiling' },
      },
      {
        title: 'Under the floor',
        say: 'Underfloor shows what runs below this storey. Upstairs, with the Joists layer on, you see the joists the cables cross or run along.',
        at: '.facebar',
        ui: on('f', { face: 'floor', layers: { ...defaultLayers, structure: true } }),
      },
      {
        title: 'Draw your own route',
        say: 'Cable tool: tap the item the cable starts at, tap each corner on the way and then where it ends. The bar below sets where each stretch runs: ceiling, floor, wall or straight.',
        at: T('tool-connect'),
        ui: on('g', { face: 'plan', tool: 'connect', layers: { ...defaultLayers } }),
        run: (p, c) => {
          const k = p.cables.find((x) => x.circuitId === c.id.cooker && x.a.t === 'b')
          if (!k) return
          c.id.cookCable = k.id
          k.manual = true
          k.via = [v(7.0, 2.3), v(5.2, 2.3), v(5.2, 6.8), v(4.0, 6.8)]
          k.legs = [{ in: 'ceiling' }, { in: 'ceiling' }, { in: 'ceiling' }, { in: 'ceiling' }, { in: 'ceiling' }]
        },
        after: pick('cable', 'cookCable'),
        then: hit('cable', 'cookCable'),
      },
      {
        title: 'One circuit at a time',
        say: 'The circuit list hides or shows each circuit, or shows one on its own — here, just the ground-floor ring.',
        at: 'button[aria-label="Filter circuits"]',
        ui: (c) => ({ tool: 'select', selection: null, panel: 'circuits', solo: c.id.ringG, activeCircuitId: c.id.ringG }),
      },
      {
        title: 'Wiring diagram',
        say: 'The wiring diagram draws a circuit as a line diagram from the board, with every cable length. Tap an item on it to find it on the plan. Drag it by its heading to move it, pull its corner to make it smaller, or fold it away.',
        ui: (c) => ({ panel: 'none', diagram: true, activeCircuitId: c.id.ringG }),
      },
      {
        title: 'Cables in 3D',
        say: 'In 3D, with see-through walls, every cable is in its real place: dropping down the walls and crossing the voids.',
        ui: (c) => ({ diagram: false, solo: undefined, mode: '3d', levelId: c.id.g, layers: { ...defaultLayers, xray: true, roof: false, allLevels: true } }),
        shot: { from: [-6, 9, 16], to: [5, 1.6, 3.6] },
      },
    ],
  },
  {
    id: 'circuits',
    title: 'Checking the design',
    blurb: 'Every circuit checked to BS 7671 as you draw',
    pages: ['tab:circuits'],
    steps: [
      {
        title: 'The circuits',
        say: 'Circuits lists every circuit on each board, with its device, cable and length. Each is checked as you work — current, voltage drop, earth loop impedance, disconnection time — and one here is flagged.',
        at: T('nav-circuits'),
        ui: scene('g', { tab: 'circuits' }),
      },
      {
        title: 'Why it fails',
        say: 'Open a circuit to see why. Garden lighting is a long run in 1.5 mm² cable, and its voltage drop comes out just over the 3 % allowed for lighting.',
        at: '.modal .work:has(.chip.bad)',
        ui: (c) => ({ circuitDetail: c.id.gardenLights }),
      },
      {
        title: 'Put it right',
        say: 'Change the device, the cable, its size or the way it is installed and the results update at once. Going up to 2.5 mm² brings this circuit inside the limit.',
        at: '.modal .work:nth-child(2)',
        run: (p, c) => {
          const gl = p.circuits.find((x) => x.id === c.id.gardenLights)
          if (gl) Object.assign(gl, { csa: 2.5, cpc: 2.5 })
        },
      },
      {
        title: 'The supply',
        say: 'The supply — earthing, Ze, fault current and main fuse — feeds every calculation. Each board’s estimated demand is checked against it: here the car charger, shower and cooker together get a note to look closer.',
        ui: { circuitDetail: undefined },
      },
      {
        title: 'Working diagrams',
        say: 'Working diagrams show lighting and control circuits core by core. Press a switch or a contactor and watch what goes live. This one is the lighting you have just wired; there are ready-made ones too.',
        ui: (c) => ({ labId: `live:${c.id.lightsG}` }),
      },
    ],
  },
  {
    id: 'test',
    title: 'Testing and fault finding',
    blurb: 'Record readings, each beside what is expected',
    pages: ['tab:test'],
    steps: [
      {
        title: 'One test at a time',
        say: 'Test, then Start testing: first what is read where the supply comes in, then every circuit in order, dead tests before live, with one big box for each reading, how to take it, and what it should come to.',
        at: boxOf('External loop impedance Ze'),
        ui: scene('g', (c) => ({ tab: 'test', testView: 'schedule', guideBoard: c.id.cu })),
      },
      {
        title: 'Schedule of test results',
        say: 'Every reading goes into the schedule of test results, and can be typed straight in there too — filled in here as if the house had just been tested.',
        ui: scene('g', { tab: 'test', testView: 'schedule' }),
        run: (p, c) => fillReadings(p, c.id.sGar3),
      },
      {
        title: 'Carry readings across',
        say: 'One button takes readings across: from what is expected to the test results, from the test results to a certificate, or back again. Expected figures stay marked as expected until you have measured them.',
        at: T('across'),
      },
      {
        title: 'Reading by reading',
        say: 'Every point sets what you measured at each item beside what is expected there. One socket in the garage reads high.',
        ui: (c) => ({ testView: 'points', activeCircuitId: c.id.garageSockets }),
      },
      {
        title: 'Leg by leg',
        say: 'Every leg lists each cable end to end: what it should read by its length, and boxes for what it did read. A bad joint shows up on the leg it is in.',
        ui: { testView: 'legs' },
      },
      {
        title: 'Point to point',
        say: 'Point to point works out what you should read between any two items on a circuit, to narrow down where a fault lies.',
        ui: { testView: 'p2p' },
      },
      {
        title: 'Every fault in one place',
        say: 'Notes, observations and faults are on one page. Under Faults is whatever looks wrong in the build, the readings or a certificate. Go to one on the plan or in 3D, put it right, or write it up as an observation.',
        at: T('nav-notes'),
        ui: { tab: 'notes', noteShow: 'fault' },
      },
      {
        title: 'Right as it is',
        say: 'If one is right as it is, press It is fine. These stairs were there before the work, so it goes under Checked, with who said so and when. It is asked about again if they change, and your customer sees none of it.',
        at: '.fault{These stairs} .fault-fine',
        run: (p) => {
          const f = sortFaults(original(p)!).on.find((x) => x.target?.t === 'stair')
          if (f) tickOff(p, f, 'J. Carter', 'They were there before this work')
        },
        then: T('faults-checked'),
      },
      {
        title: 'Find it on the plan',
        say: 'Back on the plan, the suspect item is one tap away. The workbench socket: most likely a loose termination.',
        ui: (c) => ({ tab: 'model', solo: c.id.garageSockets, selection: { t: 'point', id: c.id.sGar3 } }),
        then: hit('point', 'sGar3'),
        fit: true,
      },
    ],
  },
  {
    id: 'certs',
    title: 'Certificates',
    blurb: 'Choose the form, and go through it one thing at a time, ready to sign and issue',
    pages: ['tab:certs'],
    steps: [
      {
        title: 'Start a certificate',
        say: 'Certs, then New certificate. The forms used most are first, then every kind of work, or find one by its name. “Which one do I need?” goes by what you did. Nothing to draw? “Certificate” on the first page starts one.',
        at: first('.modal .pk-side', '.modal .pk-tiles'),
        ui: scene('g', { tab: 'certs', certStart: { formId: '' } }),
      },
      {
        title: 'One thing at a time',
        say: 'It opens filled in from the build. Quick fill asks only for what is still empty: what is said on nearly every one is in it already, and one press says that the rest of a list is fine. Whole form shows you all of it again.',
        at: first('.modal .pk-tile{EIC, one signature}', '.modal .cx-form{EIC, one signature}'),
        run: (p, c) => {
          const cert = newCertificate('eic:one', p, c.settings)
          p.certificates.unshift(cert)
          c.id.cert = cert.id
        },
        after: (c) => ({ certStart: undefined, certId: c.id.cert, certQuick: true }),
        anew: true,
        then: T('quick-fill'),
      },
      {
        title: 'From box to box',
        say: 'Press an answer, or type it. Enter goes to the next box, and so does Next while you type on a phone. After the last box it goes on to the next step. Leave it half done, and it opens again where you were.',
        ui: { certQuick: true },
        act: async (h) => {
          await h.tap('.qk-next')
          await h.tap('.qk-box{Confirmation of supply polarity} button{Yes}')
          await h.tap('.qk-box{Other sources of supply} button{No}')
          await h.tap('.qk-box{breaking capacity} button{33}')
          await h.look('.qk-next')
        },
        then: '.qk-next',
      },
      {
        title: 'A reading that looks wrong',
        say: 'A figure that looks wrong says so under its box. Here the point is in the wrong place: 10.2 ohms is half a kilometre of cable, and 1.02 was read. Put it right there, or leave it for the check.',
        ui: { certQuick: true },
        run: (p, c) => garageReading(p, c, '10.2'),
        after: (c) => ({ certAt: { key: jobKey(c.id.garageSockets, 'r1r2-long') } }),
        then: '.qk-tell',
      },
    ],
  },
  {
    id: 'issue',
    title: 'Check and issue',
    blurb: 'A certificate signed, checked and saved as a PDF, and your old ones brought in',
    steps: [
      {
        title: 'Fill it in and sign',
        say: 'Your company’s name, address and registration number are at the top of every one. Work down the sections: client, supply, inspection, and the test results taken from the Test tab. Then sign on the screen.',
        ui: (c) => ({ certId: c.id.cert, certQuick: false }),
      },
      {
        title: 'Save it as a template',
        say: 'Fill in once what is the same every time — wording, a usual board, the inspection outcomes — and keep it as a template, under More, to start others from. The client, readings and signatures are never kept.',
        at: first(T('cert-save-template'), T('cert-more')),
      },
      {
        title: 'Check it',
        say: 'Check lists what is missing and what looks wrong: that reading is among them. Tap one to go to it. Where one press can put it right, the press is there beside it.',
        at: T('cert-check'),
        act: checking,
        then: '.modal .cx-check{R1+R2}',
      },
      {
        title: 'Put it right, or say that it is fine',
        say: 'With the reading put right it goes from the list. If one is right as it is, press “It is fine”: a figure over its limit asks why. It is kept under Checked with your name and the date, and is not printed.',
        at: '.modal .cx-check{bonding}',
        run: (p, c) => {
          garageReading(p, c, '1.02')
          const [was, cert] = [original(p)!, p.certificates.find((x) => x.id === c.id.cert)!]
          const found = lookOver(formOf(cert)!, was.certificates.find((x) => x.id === cert.id)!, was).open.find((x) => x.code === 'bonding')
          if (found) answerFor(p, cert.id, [found], 'J. Carter', 'The pipes come in as plastic')
        },
        act: async (h) => {
          await checking(h)
          await h.tap('.modal .cx-rests button{right as they are}')
        },
        then: '.modal .cx-rests .cx-check',
      },
      {
        title: 'Issue it',
        say: 'What is in red has to be put right first. The rest you can leave, and issue it as it is. Then it is locked: a change makes a new revision. Save it as a PDF, with your logo.',
        at: '.modal button{Issue it}',
        act: checking,
      },
      {
        title: 'Bring in the ones you have',
        say: 'Import takes other software’s PDFs and photos of paper ones, reads what it can for you to check, and puts each on the right build. Any of Tysoft EasyCert’s forty forms becomes one of your own, box for box.',
        at: T('cert-import'),
        ui: scene('g', { tab: 'certs' }),
      },
    ],
  },
  {
    id: 'things',
    title: 'Furniture and appliances',
    blurb: 'Over a thousand things to put in, each with a number',
    steps: [
      {
        title: 'The furniture',
        say: 'Furniture is among the tools: over a thousand things by picture, for homes, offices, shops, workshops and gardens. Find one by its name or by its group, and choose it.',
        at: first(T('tool-things'), '.things-find'),
        ui: scene('g', { panel: 'things' }),
      },
      {
        title: 'Tap where it goes',
        say: 'A sofa stands back to the wall and faces the room. What belongs on a table goes on the table, and what hangs goes on the wall. Each tap puts in another, until something else is chosen.',
        ui: scene('g', { tool: 'asset', placeLib: 'sofa-3', panel: 'things' }),
        run: (p, c) => {
          c.id.sofa = furnish(p, c, 'g', [['sofa-3', 2.16, 0.56, 0]])!
        },
        then: hit('asset', 'sofa'),
        fit: true,
      },
      {
        title: 'Move it, turn it, and another beside it',
        say: 'Drag it to move it. The button beside it, or R on a keyboard, turns it. Same again puts the next one beside it: chairs go round their table, and kitchen units along the wall and round the corner.',
        at: '.turn-thing',
        ui: pick('asset', 'sofa', { panel: 'none', placeLib: undefined }),
        run: (p, c) => {
          c.id.table = furnish(p, c, 'g', TABLE)!
        },
        after: pick('asset', 'table'),
        then: hit('asset', 'table'),
      },
      {
        title: 'Or all of it at once',
        say: 'Furnish it all puts what is usual into every room, where it would stand, and Undo takes it all out again. The panel of a room does the same for that room. Layers has a switch to put furniture out of sight.',
        at: '.things-group .btn',
        ui: scene('g', { mode: '3d', panel: 'things', layers: { ...defaultLayers, roof: false, ceilings: false, allLevels: false } }),
        shot: { from: [4.5, 19, 15.5], to: [5.2, 0, 3.9] },
        run: (p, c) => {
          furnish(p, c, 'g', DOWNSTAIRS)
          furnish(p, c, 'f', UPSTAIRS)
          addAssetOfType(p, G(c, 4.49, 7.17, 0, Math.PI), 'appliance', { front: true, name: 'Electric cooker', w: 0.6, d: 0.6, ht: 0.91 })
        },
        after: { panel: 'none' },
      },
      {
        title: 'Every one has a number',
        say: 'The number is on its card, with its colours, its size, the room it is in, a note and photos. The sofa here is the first of its kind.',
        at: '.inspector .thing-top',
        ui: scene('g', pick('asset', 'sofa')),
      },
      {
        title: 'Go to one by its number',
        say: 'Type its number into Find: SOF 1 will do for this sofa. Tap what is found to see it on the plan, or its footprints to stand beside it in 3D.',
        at: T('find-input'),
        ui: scene('g', { explorer: true }),
        act: async (h) => {
          await h.type(T('find-input'), 'SOF 1')
          await h.tap('.find-row [aria-label="Walk to it in 3D"]')
        },
        then: first('.hud-top{You are here}', '.inspector'),
      },
    ],
  },
  {
    id: 'assets',
    title: 'Assets and notes',
    blurb: 'Equipment to look after, and defects found',
    pages: ['tab:assets'],
    steps: [
      {
        title: 'Place an asset',
        say: 'Asset tool: choose what it is and tap where it stands. Each asset keeps its make, serial number and service dates, and is given a number.',
        at: T('tool-asset'),
        ui: scene('g', { tool: 'asset', placeAsset: 'boiler', dockGroup: 'more' }),
        run: (p, c) => {
          c.id.aBoiler = addAssetOfType(p, G(c, 8.69, 2.15, 1.4, W - Math.PI / 2), 'boiler', { front: true, name: 'Gas combi boiler', make: 'Example Heating', model: 'Combi 30', serial: 'CB30-221904', installed: '2022-03-12', lastService: shiftDate(-340), nextDue: shiftDate(25) }).id
          c.id.aWash = addAssetOfType(p, G(c, 7.0, 4.1, 0, Math.PI), 'appliance', { front: true, name: 'Washing machine', make: 'Example', model: 'WM-8kg', lastService: shiftDate(-200), nextDue: shiftDate(165) }).id
          c.id.aEv = addAsset(p, G(c, 8.6, -0.185, 1.2, S - Math.PI / 2), 'EV charge point', 'ev', { front: true, make: 'Example EV', model: '7.4 kW tethered', serial: 'EV74-009812', installed: shiftDate(-30), nextDue: shiftDate(335), w: 0.25, d: 0.15, ht: 0.4, circuitId: c.id.ev }).id
          // the consumer unit goes on the register as itself
          const cu = p.boards.find((b) => b.id === c.id.cu)
          if (cu) registerBoard(p, cu)
          keepRegister(p)
        },
        then: hit('asset', 'aBoiler'),
        fit: true,
      },
      {
        title: 'The asset register',
        say: 'Assets lists everything to look after, with what is due or overdue: here the boiler, the washing machine, the car charger and the consumer unit.',
        at: nav('assets'),
        ui: { tab: 'assets', tool: 'select' },
      },
      {
        title: 'Test what plugs in',
        say: 'PAT testing takes you through what plugs in, room by room: the television, the kettle, the fridge. What is not on the drawing yet is added as you come to it.',
        at: first('.pat-row', '.pat-top'),
        ui: { tab: 'assets', pat: 'round' },
      },
      {
        title: 'One after another',
        say: 'Say that it looks in order, and put in what the tester reads. You are told whether that passes for its class, and whether the fuse is right. Pass keeps it and goes on to the next. Make the certificate puts them all on one.',
        ui: { tab: 'assets', pat: 'round' },
        act: async (h) => {
          await h.tap('.pat-row')
          await h.tap('.pat .pat-looks button{All in order}')
          await h.tap('.pat .pat-read .pat-quick')
          await h.look('.pat .pat-says')
          await h.tap('.pat .btn.pass')
        },
        then: '.pat .pat-was',
      },
      {
        title: 'Notes and defects',
        say: 'The Observation tool: tap where a defect is, give it a code — C1, C2, C3 or FI — and say what is wrong. It marks the spot and goes on the condition report.',
        at: T('tool-obs'),
        ui: scene('g', { tool: 'obs', dockGroup: 'more' }),
        run: (p, c) => {
          c.id.obs = addObservation(p, {
            code: 'C3',
            text: 'Workbench socket reads high: terminations to be re-made and the circuit re-tested.',
            where: 'Garage, workbench socket',
            buildingId: c.id.house,
            levelId: c.id.g,
            x: 11.4,
            y: 5.4,
            h: 1.1,
            circuitId: c.id.garageSockets,
          }).id
        },
        after: pick('obs', 'obs'),
        then: hit('obs', 'obs'),
      },
      {
        title: 'Measure',
        say: 'Measure: drag between any two places to read the distance — handy for checking a drawing against a tape.',
        at: T('tool-measure'),
        ui: { tool: 'measure', selection: null, dockGroup: 'more' },
      },
    ],
  },
  {
    id: 'progress',
    title: 'Progress, notes, finding and sharing',
    blurb: 'The work day by day, jobs, notes, Find, and a copy for the client',
    pages: ['tab:progress', 'tab:notes', 'more:drawings', 'more:share'],
    steps: [
      {
        title: 'Keep progress',
        say: 'Progress splits the work into stages. Log each day — who, how long, what was done, what held you up — and it works out how far along you are and when you will finish. Wrong kind of work? Tap it at the top to change it or stop.',
        at: nav('progress'),
        ui: scene('g', { tab: 'progress' }),
        run: (p) => {
          const pr = startProgress(p, 'install')
          pr.start = workdaysAgo(4)
          pr.due = shiftDate(9)
          const st = pr.stages
          const at = (done: number[]) => Object.fromEntries(st.map((s, i) => [s.id, done[i] ?? 0]))
          logDay(p, { date: workdaysAgo(4), engineer: 'J. Carter', hours: 8, people: 1, notes: 'Set-up, safe isolation. Old board stripped out.', holdUps: '', stages: at([100, 10]) })
          logDay(p, { date: workdaysAgo(3), engineer: 'J. Carter', hours: 16, people: 2, notes: 'First fix downstairs: boxes in, ring and lighting cables run.', holdUps: '', stages: at([100, 45]) })
          logDay(p, { date: workdaysAgo(2), engineer: 'J. Carter', hours: 16, people: 2, notes: 'First fix upstairs. Armoured cable laid to the garden.', holdUps: 'Waiting on the plasterer before second fix.', stages: at([100, 85]) })
          logDay(p, { date: workdaysAgo(1), engineer: 'J. Carter', hours: 8, people: 1, notes: 'First fix finished. Second fix started in the garage.', holdUps: '', stages: at([100, 100, 15]) })
        },
      },
      {
        title: 'Photos',
        say: 'Any room, item, board, cable or note can have photos. Take one on the spot, say what it shows, and draw an arrow on it. More has them all together, and photos of defects are printed with the report.',
        ui: scene('g', (c) => ({ selection: { t: 'point', id: c.id.sGar3 } })),
        at: '.inspector .photo-add',
      },
      {
        title: 'Materials and prices',
        say: 'More counts everything the drawing takes: cable, accessories, devices and boards. Put in what you pay for each, once, and it is remembered for every build. Send the list to the wholesaler from here.',
        at: T('nav-more'),
        ui: scene('g', { tab: 'more', moreView: 'prices', pricePage: 'materials' }),
      },
      {
        title: 'A quote and an invoice',
        say: 'It makes a quote from those prices and the time to fit it all. See the PDF, send it, and make the invoice from it, with your bank details on. Documents, on the main menu, has them all, and starts one for a client with no build.',
        ui: { pricePage: 'quote' },
        settings: (s, p) => void (s.trade = { ...tradeOf(s), prices: { ...pricesFor(p), ...tradeOf(s).prices } }),
        run: (p, c) => {
          const q = newQuote(tradeOf(c.settings))
          q.intro = 'Wire the new house, garage and garden. Test and certify.'
          q.lines = [{ id: 'demo-skip', text: 'Skip for waste', qty: 1, price: 240 }]
          p.quote = q
        },
      },
      {
        title: 'Drawings to print',
        say: 'Print a plan of each floor to scale, with the key and the circuits beside it, and the circuit chart for the door of the board. Each comes out as a PDF.',
        ui: { moreView: 'drawings' },
      },
      {
        title: 'Everything on the build in one place',
        say: 'Files has the certificates, quotes, photos, drawings and asset register of this build, each a tap away. Every build is on the Builds page: keep them in folders, pin the ones you are on, and archive the old ones.',
        at: '.job-line',
        ui: { moreView: 'files' },
      },
      {
        title: 'Backups and settings',
        say: 'Also under More: a backup of the build, and Settings, for your company, engineers, instruments and prices. Your name, address, registration number and logo go in once, and onto every certificate, quote and printout.',
        at: T('tile-settings'),
        ui: { moreView: 'menu' },
      },
      {
        title: 'Notes on anything',
        say: 'Any room, item, circuit or cable can have a note: to do, waiting on someone, or a snag. Notes gathers them all. Type “waiting for the plasterer” and it knows what kind it is.',
        at: nav('notes'),
        ui: scene('g', { tab: 'notes' }),
        run: (p, c) => {
          addNote(p, { kind: 'todo', on: { t: 'point', id: c.id.sGar3 }, text: 'Re-make the terminations at the workbench socket, then re-test.' })
          addNote(p, { kind: 'waiting', who: 'Plasterer', on: { t: 'room', id: c.id.kitchen }, text: 'Waiting for the plasterer to skim the ceiling before the downlights go in.' })
          addNote(p, { kind: 'note', on: { t: 'board', id: c.id.cu }, text: 'Main switch is on the left. Torch kept on the shelf above.', client: true })
        },
      },
      {
        title: 'A new job, scene by scene',
        say: 'Press New job, tap what it is about and say what needs doing. Then a new scene: on the plan, in 3D or on foot. Whoever does the job goes from one scene to the next, and ticks each as it is done.',
        at: first(T('job-pill'), T('job-new')),
        ui: scene('g'),
        act: async (h, c) => {
          await h.tap(first(T('job-pill'), T('job-new')))
          await pointOut(h, { t: 'board', id: c.id.cu })
          await h.type(T('scene-words'), 'Fit an RCBO here for the new circuit to the garden room')
          await h.wait(900)
          await h.tap(T('explain-finish'))
          await h.find(T('explain-go'))
        },
        then: '.modal',
      },
      {
        title: 'The jobs on a build',
        say: 'They are all under Jobs, in folders if you like, each with who is to do it and when it is wanted. Share one with another engineer, or print it as a job sheet.',
        at: nav('jobs'),
        ui: scene('g', { tab: 'jobs' }),
      },
      {
        title: 'Find anything',
        say: 'Find looks through the whole build: rooms, circuits, items, cables, notes and certificates. Type a word or two, then go to it on the plan or walk straight to it in 3D.',
        at: T('find-input'),
        ui: scene('g', { explorer: true, findQuery: 'bathroom light' }),
      },
      {
        title: 'Share it with the client',
        say: 'Share makes a copy the client can look round, search and read, but not change. You choose what goes in it, and one file can hold several builds. Preview it to see what they will see.',
        at: first(T('share-account'), T('share-preview')),
        ui: scene('g', { tab: 'more', moreView: 'share' }),
      },
      {
        title: 'That is the tour',
        say: 'Press Finish, and you can keep this house as a build of your own, to explore and change. The demos are always there, on the menu and under More. Something wrong with the app, or an idea for it? Say so in Feedback.',
        ui: scene('g', { mode: '3d', layers: { ...defaultLayers, allLevels: true } }),
        shot: { from: [-9, 11, -15], to: [5.5, 1.6, 6] },
      },
    ],
  },
]

/** A new, empty job for the demo to build on. */
function fresh(settings: Settings): { p: Project; c: Ctx } {
  const p = newProject(DEMO_NAME)
  p.id = DEMO_ID
  p.ref = 'DEMO'
  p.client = { name: 'Mr & Mrs A. Sample', address: '8 Orchard Road, Westbury', postcode: 'BA13 4XX', phone: '', email: '' }
  p.siteAddress = '8 Orchard Road, Westbury'
  p.sitePostcode = 'BA13 4XX'
  p.occupier = 'Owner-occupier'
  p.notes = 'Built by the demo. It is yours to explore and change.'
  const b = p.buildings[0]
  b.name = 'House'
  return { p, c: { id: { house: b.id, g: b.levels[0].id }, settings } }
}

export const JOB = makeShow({
  id: 'job',
  title: 'The whole job',
  blurb: 'A three-bed house with a garage and a garden is drawn, wired, tested and certified, one thing at a time.',
  sections: SECTIONS,
  fresh,
  needs: loadShelf,
  keptAs: 'Demo house',
})
