// How something for the library is written down, as the AI is told it when it asks. What each may be, and how much of it, is read off the
// tables that the reader itself goes by (model/readthing.ts and surfaces.ts), so that the two can never say something else. The ones to go
// by are the app's own, off its shelf: they read as they are, and somebody has looked at every one of them.

import type { Rule } from '../model/fields'
import { LIMITS, type LibKind, type LibThing } from '../model/library'
import { bake, type Shape } from '../model/look3'
import { EACH, ELEC, FUSES, PARTS, PIECE, ROOF, SHAPES } from '../model/readthing'
import { LAYERS, LOOKS, MOST_LAYERS, USES } from '../model/surfaces'

/** What a rule asks for in as few letters as it can be said in: this is gone through by something that reads, and is paid for by the letter. */
function brief(r: Rule): string {
  if (r === 'colour' || r === 'colour?') return 'colour'
  if (r === 'colours') return '[1 to 8 colours]'
  if (r === 'id?') return 'a finish'
  if (r === 'yes') return 'true'
  if ('whole' in r) return `whole ${r.whole.join('-')}`
  if ('many' in r) return `[${r.many} of ${r.of.join(' to ')}]`
  const said = r.filter((x) => x !== '?')
  return said.join(typeof said[0] === 'number' ? '-' : '|')
}
const may = (r: Rule) => r === 'yes' || (typeof r === 'string' ? r.endsWith('?') : Array.isArray(r) ? r.includes('?') : !!(r as { may?: true }).may)
/** Every field that there is, and what it may be. The mark is for what can be left out. */
const all = (rules: Record<string, Rule>, but: readonly string[] = []) =>
  Object.entries(rules)
    .filter(([k]) => !but.includes(k))
    .map(([k, r]) => `${k}${may(r) ? '?' : ''} ${brief(r)}`)
    .join(', ')

/** The colours that there is no need to make up. */
const NAMES = 'birch, pine, oak, teak, walnut, dark wood, white, cream, light grey, grey, charcoal, black, steel, chrome, brass, copper, iron, ceramic, linen, oatmeal, stone, navy, teal, sage, mustard, rust, tan, terracotta, leaf'

const cornersOf = (x: Shape) => bake({ parts: [x] })[0].form.at.length / 3
const rod = (r: number) => cornersOf({ s: 'rod', r, h: 1, at: [0, 0, 0], tone: '#000000' })
const ball = (n: number) => cornersOf({ s: 'ball', size: [n, n, n], at: [0, 0, 0], tone: '#000000' })

const MODEL = () => `Metres. x goes across it, y up, and z out of its front: its back is to the wall. 0, 0, 0 is the middle of its foot. How big it is is measured from its parts.
spec: { parts, tints?, stands?, h?, top?, code?, elec?, like?, kw? }
parts: up to ${LIMITS.parts} shapes, each { s, at, tone } and what goes with its s:
- box: ${all(SHAPES.box)}. size is [across, up, deep]. r takes its edges off.
- rod: ${all(SHAPES.rod)}. Upright; top is how thick it is at the top. turn [90, 0, 0] lays it front to back, [0, 0, 90] side to side.
- ball: ${all(SHAPES.ball)}.
- lathe: pts [[out from the middle, up], ...], 2 to ${LIMITS.pts}: from the bottom up its outside, over the rim, and down its inside. Bowls, vases, shades, turned legs. Its heights are its own, so at is [x, 0, z] as a rule.
- push: pts [[across, up], ...], 3 to ${LIMITS.pts}, and ${all(SHAPES.push)}: an outline that does not cross itself, cut from a board d thick. turn [0, -90, 0] has it run from back to front.
at is the middle of the shape, [x, y, z]. tone is a colour like #8a5a3c, glass for what is seen through, or t1 to t${LIMITS.tints} for one of tints. These go by their names, and are what the app's own things are made in, so that it all goes together: ${NAMES}. Each may have:
- turn: degrees about x, then y, then z. glow: ${brief(EACH.glow)}, for a screen or a lamp.
- again: [{ n, by: [x, y, z] }], n of them in all, each so much further on; [{ n, round: true }], n of them in a ring round the middle. Two or three in the list nest: a row of legs, and that row again.
tints: up to ${LIMITS.tints} of { name: "Seat", tone }, colours that people can choose. A part that has one says t1 for the first.
stands: floor, wall, ceiling, or top (a desk, a worktop). h: how high its foot is, on a wall. top: true where things are stood on it.
code: 1 to 4 capitals that its number starts with, OCH for an office chair. Left out, it is made from its name.
elec, only for what plugs in, which is then an asset: ${all(ELEC)}, fuse? ${FUSES.join('|')}, plug? true|false, lead? { m, csa, detachable }. Off its plate, where there is a picture of that. cls is II only where the double square or its make and model says so; watts and fuse are left out where nobody knows them. Tell them to check it against the plate.
like, only for what is wired and does not plug in: the kind of item that it is wired as, by its name in build. kw: what it takes.
To look right:
- Real sizes. A seat is 0.45 up, a table 0.74, a worktop 0.9, a door 1.98.
- 5 to 20 parts, down to its feet and its handles. Two or three shades of a colour, the darker underneath and behind. r on what is soft or rounded.
- Feet reach y 0, and nothing hangs in the air. A face that lies just over another is 0.003 clear of it, or the two flicker.
- No more than ${LIMITS.corners} corners in all: a box has ${cornersOf({ s: 'box', size: [1, 1, 1], at: [0, 0, 0], tone: '#000000' })}, a rod ${rod(0.03)} to ${rod(0.3)}, a ball ${ball(0.1)}, or ${ball(0.5)} over 0.2 across, a lathe 8 to 20 for each point.`

const LOOK_WORDS: Record<keyof typeof LOOKS, string> = {
  plain: 'Paint.',
  grains: 'Render, carpet, gravel, tarmac. many: to a square metre. min and max: how big each is.',
  units: 'Bricks, blocks, tiles, slates, stone. w and h take in the joint. turns: the tones come in turn, as on a chequered floor. odd: how unlike they are in length.',
  boards: 'Planks, matchboard. long: how long one is. up: they stand upright. lap: each over the one under it.',
  ribs: 'Sheeting. form: box, roll like corrugated iron, or seam for a thin one that stands up. up: they run upright.',
  zigzag: 'A herringbone. long is 2 to 8 times w.',
  clouds: 'Concrete, marble. veins: a colour for lines through it.',
}
const TEXTURE = () => `Metres of the real thing.
spec: { use, base, look, clear? }
use: where it is offered, what it is most for first: a list out of ${USES.map((u) => u.id).join(', ')}. base: the one colour that it comes to from a way off. clear: 0.05 to 0.6, for what is seen through.
look is { kind } and what goes with it:
${(Object.keys(LOOKS) as (keyof typeof LOOKS)[]).map((k) => `- ${k}${k === 'plain' ? '' : `: ${all(LOOKS[k])}`}. ${LOOK_WORDS[k]}`).join('\n')}
- layers: tile [across, up], how much there is before it comes round again, and layers, 1 to ${MOST_LAYERS} of these, laid over base one after another. For what none of the others will do: cloth, leather, brushed steel, granite, terrazzo.
${(Object.keys(LAYERS) as (keyof typeof LAYERS)[]).map((l) => `  { l: "${l}", ${all(LAYERS[l])} }`).join('\n')}
  n of a speckle is to a whole tile. alpha: how much of it there is to see.
To look right:
- Real sizes: a brick with its joint is 0.225 by 0.075, a floorboard 0.12 to 0.2 wide.
- 3 to 6 tones that are near to one another, with vary 0.04 to 0.1. The joint a shade off them, and not black.
- A tile of layers is a whole number of what it is made of each way, or there is a seam.`

const PART = () => `A door, a window, a wall of glass, a conservatory, or rooms with a roof over them, with all about it chosen. Metres.
One that is only wanted once need not be made: build and change take the style, the size and the colour of a door, a window or a conservatory. Make one to keep it for other builds, or where there is nothing like it.
spec: { of } and what goes with it:
- door: ${all(PARTS.door)}. Its size and its leaves are those of its style where they are left out. bars: glazing bars.
- window: ${all(PARTS.window)}. The same. out: how far a bay stands out.
- wall, a wall of glass: ${all(PARTS.wall)}. dwarf: how high the brick under it is. tall: where its top is. pane: how wide each is.
- conservatory: ${all(PARTS.conservatory)}. width is along the house and depth out from it. dwarf: the brick under the glass. top: where the roof starts.
- piece: ${all(PIECE)}, rooms, openings?, walls?, roof?. A porch, a bay, a carport, a garage. It is set out from the middle of the wall that it goes against: x along that, y out from it. against open: it stands by itself, with its front the furthest out, and high is how high its walls are.
  rooms, up to ${LIMITS.rooms}: { name, type (as in build), poly: [[x, y], ...], unwalled? true (on posts), make? { glass: true } and what a wall of glass has, floor?, walls?, ceiling? }
  openings: { kind door|window|gap, x, y, angle } and what a door or a window has. angle is 0 in a wall along x and 1.571 in one along y.
  walls, only where they are not the sides of its rooms: { a: [x, y], b: [x, y], thickness?, clad?, make? }
  roof: { ${all(ROOF, ['clear', 'turn'])} }. pitch in degrees. facets: a slope to each side of a bay. lantern: glass up out of the middle of a flat one.
  What is faced with something takes the name of a finish: list has them.`

/** What each of the three sorts comes to, in a line. */
const SORTS: Record<LibKind, string> = {
  item: 'Items: furniture and fittings.',
  asset: 'Assets: appliances and equipment, whatever plugs in or is looked after.',
  texture: 'Finishes: what a wall, a floor, a ceiling, a roof or the ground is faced with.',
  part: 'Building: doors, windows, walls of glass, conservatories, porches, garages.',
}

type Example = Pick<LibThing, 'name' | 'group' | 'words' | 'spec'>
/** Some that are not on the shelf of every copy of the app, to go by all the same: a set of doors, a conservatory, and a porch. */
export const PART_EXAMPLES: Example[] = [
  { name: 'Bi-fold doors, 3 m, grey', group: 'Back and patio doors', words: 'Four glass leaves in grey aluminium that fold back on one another. Folding patio doors.', spec: { t: 'part', of: 'door', style: 'bifold', width: 3, height: 2.1, sill: 0, panels: 4, colour: '#383e42' } },
  { name: 'White Edwardian conservatory', group: 'Conservatories', words: 'A square glass room on a low brick wall, with doors to the garden.', spec: { t: 'part', of: 'conservatory', style: 'edwardian', width: 4, depth: 3, dwarf: 0.6, top: 2.1, doors: 'french', roof: 'glass' } },
  {
    name: 'Brick porch',
    group: 'Porches and bays',
    words: 'A small room in front of the front door, with a pitched roof. Entrance lobby.',
    spec: {
      t: 'part',
      of: 'piece',
      against: 'wall',
      rooms: [{ name: 'Porch', type: 'porch', poly: [{ x: -1.1, y: 0 }, { x: 1.1, y: 0 }, { x: 1.1, y: 1.5 }, { x: -1.1, y: 1.5 }] }],
      openings: [
        { kind: 'door', style: 'half', x: 0, y: 1.5, angle: 0, width: 0.838, height: 1.981, sill: 0, colour: '#f3f3f0' },
        { kind: 'window', style: 'casement', x: 1.1, y: 0.75, angle: 1.571, width: 0.8, height: 1.05, sill: 0.9 },
      ],
      roof: { kind: 'gable', pitch: 35, overhang: 0.15 },
    },
  },
]
/** Those of the app's own that show the most of how it is done in the fewest letters. */
const TO_GO_BY: Record<Exclude<LibKind, 'part'>, readonly string[]> = {
  item: ['office-chair', 'basin-counter', 'wall-shelf'],
  asset: ['desk-lamp-flat', 'office-chair', 'basin-counter'],
  texture: ['floor-check', 'panel-tongue-cream', 'ceiling-stipple'],
}
/** What would be said of each on its page if somebody had made it. The app's own have nothing there but what they are found by, which nobody reads. */
const LINES: Record<string, string> = {
  'office-chair': 'A desk chair with arms, on five wheels. Swivel chair, computer chair.',
  'basin-counter': 'A round bowl and a tall tap on a wooden stand, with towels under it. Washstand.',
  'wall-shelf': 'A wooden plank on two brackets. Shelving.',
  'desk-lamp-flat': 'A flat bar of light on a stand, to read and work by. Study lamp.',
  'floor-check': 'Square tiles, black and white in turn. Chequered floor, hall tiles.',
  'panel-tongue-cream': 'Narrow upright boards, painted cream. Matchboard, panelling.',
  'ceiling-stipple': 'An old white coating with a rough pattern in it. Textured ceiling.',
}
/** Those that there are of a kind to go by. */
export const toGoBy = (kind: LibKind, shelf: ReadonlyMap<string, LibThing>): Example[] =>
  kind === 'part' ? PART_EXAMPLES : TO_GO_BY[kind].flatMap((id) => (shelf.has(id) ? { ...shelf.get(id)!, words: LINES[id] } : []))

/** One of them as it would be sent: without what is measured or put on it here. */
export function asSent({ name, group, words, spec }: Example): Record<string, unknown> {
  const { t: _t, w: _w, d: _d, ht: _ht, ...rest } = spec as unknown as Record<string, unknown>
  // a place is as good as a pair of numbers, and half as long
  const short = (x: unknown): unknown =>
    Array.isArray(x) ? x.map(short) : x && typeof x === 'object' ? (Object.keys(x).join() === 'x,y' ? Object.values(x) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, short(v)]))) : x
  return { name, group, ...(words ? { words } : {}), spec: short(spec.t === 'part' ? { ...rest } : rest) }
}

/** What the AI is told of how one is made. `groups`: what the ones that there are go under, with how many of each. */
export function rulesFor(kind: LibKind | undefined, shelf: ReadonlyMap<string, LibThing>, groups: string): string {
  if (!kind) return ['Say which kind:', ...Object.entries(SORTS).map(([k, words]) => `- ${k}. ${words}`)].join('\n')
  const by = toGoBy(kind, shelf)
  return [
    SORTS[kind],
    'make { do: "new", kind, name, group, words, spec }. words: a line on what it is, and what else it is called: it is read on its page, and the thing is found by it. A mark? is on what can be left out.',
    kind === 'texture' ? TEXTURE() : kind === 'part' ? PART() : MODEL(),
    'No maker’s name, badge or writing on it, or in what it is called.',
    'make { do: "change", id, spec } puts one right, with only what is different in spec. A part is said by its number, from 1: parts: [{ n: 3, size: [0.5, 0.06, 0.5] }, { n: 7, gone: true }, { n: "new", s: "box", ... }]. null takes a thing away. A list with no n in it takes the place of all that was there.',
    groups ? `group is one of these where any of them will do: ${groups}.` : '',
    by.length ? `To go by:\n${by.map((t) => JSON.stringify(asSent(t))).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}
