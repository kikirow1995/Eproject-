// Pieces of a building, ready made: doors and windows in the colours that they are sold in, conservatories, and the porches, bays, garages and
// garden rooms that are built on to a house or stand beside it. Each goes in or up with one tap (see model/putup.ts), and all of it can be
// altered from then on. A piece is set out in metres from the middle of the wall that it goes against, along that wall and out from it; one
// that stands by itself from anywhere, with its front the furthest out.

import { USUAL } from '../conservatory'
import type { ConservatoryPart, LibThing, OpeningPart, PiecePart } from '../library'
import { asStyle, STYLE } from '../openstyles'
import type { DoorStyle, OpeningStyle, Roof, Vec2, Wall, WindowStyle } from '../types'

type Entry = LibThing & { kind: 'part' }
const entry = (group: string, id: string, name: string, words: string, spec: Entry['spec']): Entry => ({ id, v: 1, kind: 'part', name, words, group, spec, made: 'app' })

const WHITE = '#f3f3f0'
const CREAM = '#ece2c9'
const GREY = '#9aa2a8'
const ANTHRACITE = '#383e42'
const BLACK = '#1d1e20'
const BLUE = '#2c4a6e'
const SAGE = '#a2b29a'
const GREEN = '#2c463a'
const RED = '#8c2f2b'
const OAK = '#a9733c'
const ROSEWOOD = '#5a3024'

type Said = Partial<Omit<OpeningPart, 'of' | 'style'>>
/** One of a style as those are as a rule, but for what is said. Of another width, it has as many leaves as there is the width for. */
const like = <T extends OpeningStyle>(style: T, said: Said) => {
  const { panels, ...usual } = asStyle(style)
  return { ...usual, ...(panels && said.width === undefined ? { panels } : {}), ...said, style }
}
const door = (group: string, id: string, name: string, words: string, style: DoorStyle, said: Said = {}) => entry(group, id, name, words, { t: 'part', of: 'door', ...like(style, said) })
const pane = (id: string, name: string, words: string, style: WindowStyle, said: Said = {}) => entry('Windows', id, name, words, { t: 'part', of: 'window', ...like(style, said) })

const FRONT = 'Front doors'
const BACK = 'Back and patio doors'
const INSIDE = 'Inside doors'
const GARAGE = 'Garage doors'
const SHOP = 'Shops and units'
const WIDER = { width: 0.926, height: 2.04 }
const DOUBLE = { width: 4.267 }

const DOORS = [
  door(FRONT, 'door-front-white', 'White front door', 'entrance main composite upvc panelled', 'panel', { colour: WHITE }),
  door(FRONT, 'door-front-red', 'Red front door', 'entrance main composite panelled painted', 'panel', { colour: RED }),
  door(FRONT, 'door-front-black', 'Black front door', 'entrance main composite georgian panelled painted', 'panel', { colour: BLACK }),
  door(FRONT, 'door-front-blue', 'Blue front door', 'entrance main composite panelled painted navy', 'panel', { colour: BLUE }),
  door(FRONT, 'door-front-green', 'Dark green front door', 'entrance main composite panelled painted', 'panel', { colour: GREEN }),
  door(FRONT, 'door-front-rosewood', 'Rosewood front door', 'entrance main dark wood brown upvc panelled', 'panel', { colour: ROSEWOOD }),
  door(FRONT, 'door-front-glass-white', 'White front door, glazed', 'entrance main composite upvc half glazed', 'half', { colour: WHITE, frosted: true }),
  door(FRONT, 'door-front-glass-grey', 'Grey front door, glazed', 'entrance main composite anthracite half glazed', 'half', { colour: ANTHRACITE, frosted: true }),
  door(FRONT, 'door-front-oak', 'Golden oak front door', 'entrance main wood brown half glazed upvc', 'half', { colour: OAK, frosted: true }),
  door(FRONT, 'door-front-modern', 'Wide flush front door, grey', 'entrance main modern contemporary anthracite plain', 'flush', { colour: ANTHRACITE, ...WIDER }),
  door(FRONT, 'door-front-stable', 'Stable door, pale green', 'entrance cottage split dutch two halves sage', 'stable', { colour: SAGE }),
  door(FRONT, 'door-front-pair', 'Pair of front doors, black', 'entrance double georgian town house', 'panel', { colour: BLACK, width: 1.5, height: 2.04, panels: 2 }),

  door(BACK, 'door-back-white', 'White back door', 'kitchen upvc half glazed', 'half', { colour: WHITE }),
  door(BACK, 'door-back-grey', 'Grey back door', 'kitchen upvc half glazed anthracite', 'half', { colour: ANTHRACITE }),
  door(BACK, 'door-back-glazed', 'Glazed back door', 'kitchen garden all glass white', 'glazed', { colour: WHITE }),
  door(BACK, 'door-french-white', 'French doors, white', 'patio garden double glazed pair upvc', 'french', { colour: WHITE }),
  door(BACK, 'door-french-grey', 'Wide French doors, grey', 'patio garden double glazed pair anthracite', 'french', { colour: ANTHRACITE, width: 1.8 }),
  door(BACK, 'door-sliding-white', 'Sliding patio doors, white', 'garden double glazed upvc', 'sliding', { colour: WHITE }),
  door(BACK, 'door-sliding-grey', 'Wide sliding doors, grey', 'garden double glazed anthracite aluminium three panels wide', 'sliding', { colour: ANTHRACITE, width: 3.6, panels: 3 }),
  door(BACK, 'door-bifold-white', 'Bi-fold doors, 2.4 m, white', 'bifold folding patio garden three leaves', 'bifold', { colour: WHITE, width: 2.4, panels: 3 }),
  door(BACK, 'door-bifold-grey', 'Bi-fold doors, 3 m, grey', 'bifold folding patio garden anthracite aluminium four leaves', 'bifold', { colour: ANTHRACITE }),
  door(BACK, 'door-bifold-wide', 'Bi-fold doors, 5 m, grey', 'bifold folding patio garden anthracite aluminium six leaves wide', 'bifold', { colour: ANTHRACITE, width: 5, panels: 6 }),

  door(INSIDE, 'door-inside-white', 'White panelled door', 'internal room bedroom moulded', 'panel', { width: 0.762, colour: WHITE }),
  door(INSIDE, 'door-inside-flush', 'White flush door', 'internal room plain', 'flush', { width: 0.762, colour: WHITE }),
  door(INSIDE, 'door-inside-oak', 'Oak flush door', 'internal room veneer wood', 'flush', { width: 0.762, colour: OAK }),
  door(INSIDE, 'door-inside-oak-glazed', 'Oak door, glazed', 'internal room kitchen lounge glass wood', 'glazed', { width: 0.762, colour: OAK }),
  door(INSIDE, 'door-inside-frosted', 'White door with frosted glass', 'internal bathroom kitchen obscure', 'half', { width: 0.762, colour: WHITE, frosted: true }),
  door(INSIDE, 'door-inside-pair', 'Pair of glazed doors, white', 'internal double living dining room glass', 'glazed', { width: 1.5, panels: 2, colour: WHITE }),
  door(INSIDE, 'door-inside-wide', 'Wide door for a wheelchair', 'internal accessible disabled access ambulant', 'flush', { width: 0.926, height: 2.04 }),

  door(GARAGE, 'garage-upover-white', 'Up-and-over door, white', 'garage single 7 ft canopy steel', 'upover', { colour: WHITE }),
  door(GARAGE, 'garage-upover-black', 'Up-and-over door, black', 'garage single 7 ft canopy steel', 'upover', { colour: BLACK }),
  door(GARAGE, 'garage-upover-double', 'Double up-and-over, white', 'garage 14 ft canopy steel', 'upover', { colour: WHITE, ...DOUBLE }),
  door(GARAGE, 'garage-roller-white', 'Roller door, white', 'garage single 8 ft electric shutter', 'roller', { colour: WHITE }),
  door(GARAGE, 'garage-roller-grey', 'Roller door, grey', 'garage single 8 ft electric shutter anthracite', 'roller', { colour: ANTHRACITE }),
  door(GARAGE, 'garage-roller-double', 'Double roller door, grey', 'garage 14 ft electric shutter anthracite', 'roller', { colour: ANTHRACITE, ...DOUBLE }),
  door(GARAGE, 'garage-sectional-white', 'Sectional door, white', 'garage single 8 ft electric panelled', 'sectional', { colour: WHITE }),
  door(GARAGE, 'garage-sectional-grey', 'Sectional door with windows', 'garage single 8 ft electric panelled anthracite', 'sectional', { colour: ANTHRACITE, bars: 4 }),
  door(GARAGE, 'garage-sectional-oak', 'Sectional door, golden oak', 'garage single 8 ft electric panelled wood', 'sectional', { colour: OAK }),
  door(GARAGE, 'garage-sectional-double', 'Double sectional door, grey', 'garage 14 ft electric panelled anthracite', 'sectional', { colour: ANTHRACITE, ...DOUBLE }),
  door(GARAGE, 'garage-sidehung-green', 'Side-hung doors, dark green', 'garage pair timber wooden traditional 7 ft', 'sidehung', { colour: GREEN }),
  door(GARAGE, 'garage-sidehung-white', 'Side-hung doors with windows, white', 'garage pair timber wooden traditional 7 ft', 'sidehung', { colour: WHITE, bars: 4 }),

  door(SHOP, 'shop-door-grey', 'Shop door, grey', 'aluminium glass entrance commercial', 'shopdoor', { colour: ANTHRACITE }),
  door(SHOP, 'shop-door-pair', 'Pair of shop doors, grey', 'aluminium glass entrance commercial double', 'shopdoor', { colour: ANTHRACITE, width: 1.8, panels: 2 }),
  door(SHOP, 'steel-door-grey', 'Steel door, grey', 'security fire exit commercial industrial', 'steel', { colour: GREY }),
  door(SHOP, 'steel-door-blue', 'Pair of steel doors, blue', 'security fire exit commercial industrial double', 'steel', { colour: BLUE, width: 1.8, panels: 2 }),
  door(SHOP, 'loading-door', 'Roller door for loading, 3.6 m', 'commercial industrial unit warehouse shutter lorry goods', 'roller', { colour: GREY, width: 3.6, height: 3.6 }),
]

const WINDOWS = [
  pane('window-casement-white', 'Casement window, white', 'upvc double glazed usual', 'casement', { colour: WHITE }),
  pane('window-casement-grey', 'Casement window, grey', 'upvc double glazed anthracite', 'casement', { colour: ANTHRACITE }),
  pane('window-casement-oak', 'Casement window, oak', 'upvc double glazed wood brown', 'casement', { colour: OAK }),
  pane('window-casement-wide', 'Wide casement window, white', 'upvc double glazed three lights', 'casement', { colour: WHITE, width: 1.8 }),
  pane('window-cottage', 'Cottage window', 'casement bars leaded cream timber', 'casement', { colour: CREAM, width: 1.2, height: 1.05, bars: 2 }),
  pane('window-frosted', 'Small frosted window', 'bathroom toilet obscure casement', 'casement', { colour: WHITE, width: 0.6, height: 0.9, sill: 1.2, frosted: true }),
  pane('window-sash-white', 'Sash window, white', 'sliding victorian vertical', 'sash', { colour: WHITE }),
  pane('window-sash-bars', 'Sash window with bars', 'sliding georgian vertical glazing', 'sash', { colour: WHITE, bars: 2 }),
  pane('window-picture', 'Picture window', 'large fixed living room view', 'fixed', { colour: WHITE, width: 2.4, height: 1.5, sill: 0.6 }),
  pane('window-tall', 'Tall window, floor to head', 'full height fixed glass panel stairwell', 'fixed', { colour: ANTHRACITE, width: 0.9, height: 2.1, sill: 0.05 }),
  pane('window-high', 'Long high window', 'clerestory letterbox slot fixed kitchen', 'fixed', { colour: ANTHRACITE, width: 1.8, height: 0.45, sill: 1.7 }),
  pane('window-tilt-grey', 'Tilt and turn window, grey', 'inward european anthracite flat', 'tilt', { colour: ANTHRACITE }),
  pane('window-louvre', 'Louvre window, frosted', 'slats glass blades vent bathroom utility', 'louvre', { frosted: true }),
  pane('window-bay-white', 'Bay window, white', 'splayed front living room', 'bay', { colour: WHITE }),
  pane('window-bow-white', 'Bow window, white', 'curved front living room georgian', 'bow', { colour: WHITE }),
  entry(SHOP, 'shop-front', 'Shop window, 3 m', 'glass shopfront display commercial', { t: 'part', of: 'window', ...like('shopfront', { colour: ANTHRACITE }) }),
  entry(SHOP, 'shop-front-wide', 'Shop window, 5 m', 'glass shopfront display commercial showroom', { t: 'part', of: 'window', ...like('shopfront', { colour: ANTHRACITE, width: 5 }) }),
]

// ───────────────────────── Conservatories ─────────────────────────

const glass = (id: string, name: string, words: string, said: Partial<Omit<ConservatoryPart, 'of'>>) => entry('Conservatories', id, name, `conservatory glass extension ${words}`, { t: 'part', of: 'conservatory', ...USUAL, ...said })
const CONSERVATORIES = [
  glass('cons-leanto-small', 'Small lean-to conservatory', 'mediterranean narrow bungalow', { style: 'leanto', width: 3, depth: 2 }),
  glass('cons-leanto', 'Wide lean-to conservatory', 'mediterranean', { style: 'leanto', width: 5, depth: 2.5, doors: 'sliding' }),
  glass('cons-edwardian', 'Edwardian conservatory', 'square georgian', { style: 'edwardian', width: 4, depth: 3.5 }),
  glass('cons-edwardian-large', 'Large Edwardian conservatory', 'square georgian', { style: 'edwardian', width: 6, depth: 4, doors: 'bifold' }),
  glass('cons-victorian', 'Victorian conservatory', 'bay fronted', { style: 'victorian', width: 3.5, depth: 3.5 }),
  glass('cons-victorian-large', 'Large Victorian conservatory', 'bay fronted five', { style: 'victorian', width: 5, depth: 4.5 }),
  glass('cons-gable', 'Gable conservatory', 'gable fronted', { style: 'gable', width: 4, depth: 4 }),
  glass('cons-gable-grey', 'Grey gable conservatory', 'gable fronted anthracite aluminium floor to ceiling', { style: 'gable', width: 5, depth: 4, dwarf: 0, doors: 'bifold', colour: ANTHRACITE }),
  glass('cons-glass-room', 'Glass garden room', 'glass box veranda anthracite aluminium floor to ceiling', { style: 'leanto', width: 4, depth: 3, dwarf: 0, doors: 'sliding', colour: ANTHRACITE }),
  glass('cons-poly', 'Lean-to with a plastic roof', 'polycarbonate cheap sun lounge', { style: 'leanto', width: 4, depth: 2.5, roof: 'poly', doors: 'single' }),
  glass('cons-solid', 'Sun room with a tiled roof', 'solid warm roof edwardian', { style: 'edwardian', width: 4, depth: 3.5, roof: 'solid' }),
  glass('cons-oak', 'Oak Edwardian conservatory', 'square timber wood golden brown', { style: 'edwardian', width: 4.5, depth: 3.5, colour: OAK }),
]

// ───────────────────────── Built on, and by itself ─────────────────────────

type Put = NonNullable<PiecePart['openings']>[number]
const mm = (n: number) => Math.round(n * 1000) / 1000
/** A room of so wide and so deep, from the wall out, or from so far along and out. */
const box = (w: number, d: number, x = 0, y = 0): Vec2[] => [
  { x: mm(x - w / 2), y },
  { x: mm(x + w / 2), y },
  { x: mm(x + w / 2), y: mm(y + d) },
  { x: mm(x - w / 2), y: mm(y + d) },
]
const SIDE = 1.570796
/** What goes into a wall of it, so far along and so far out. `side`: in a wall that runs out from the house. */
const leaf = (style: OpeningStyle, x: number, y: number, said: Said & { side?: true } = {}): Put => {
  const { side, ...more } = said
  return { kind: STYLE[style].of, x, y, angle: side ? SIDE : 0, ...like(style, more) } as Put
}
/** The way through from the house, where it is open to it. */
const way = (width: number, height = 2.1): Put => ({ kind: 'gap', x: 0, y: 0, angle: 0, width, height, sill: 0 })
/** Walls of boards on a frame, which are not so thick as those of a house. */
const thin = (poly: Vec2[], thickness = 0.12): Omit<Wall, 'id'>[] => poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length], thickness }))

const TILED = (kind: Roof['kind'], pitch: number, overhang = 0.15): Roof => ({ kind, pitch, overhang })
const BUILT_ON = 'Porches and bays'
const EXTENSIONS = 'Extensions and carports'
const OUTBUILDINGS = 'Outbuildings'
const piece = (group: string, id: string, name: string, words: string, said: Omit<PiecePart, 'of'>) => entry(group, id, name, words, { t: 'part', of: 'piece', ...said })

const SPLAYED: Vec2[] = [{ x: -1.3, y: 0 }, { x: 1.3, y: 0 }, { x: 0.8, y: 0.7 }, { x: -0.8, y: 0.7 }]
const SPLAY = 2.191046

const PIECES = [
  piece(BUILT_ON, 'porch-open', 'Open porch on posts', 'canopy front door shelter gable tiled timber', {
    against: 'wall',
    rooms: [{ name: 'Porch', type: 'porch', unwalled: true, poly: box(2, 1.3), floor: 'paving-york' }],
    roof: TILED('gable', 35),
  }),
  piece(BUILT_ON, 'porch-canopy', 'Lean-to canopy on posts', 'porch front back door shelter tiled timber', {
    against: 'wall',
    rooms: [{ name: 'Porch', type: 'porch', unwalled: true, poly: box(2.4, 1), floor: 'paving-york' }],
    roof: TILED('mono', 20),
  }),
  piece(BUILT_ON, 'porch-brick', 'Brick porch', 'closed enclosed front door hall lobby', {
    against: 'wall',
    rooms: [{ name: 'Porch', type: 'porch', poly: box(2.2, 1.5) }],
    openings: [leaf('half', 0, 1.5, { colour: WHITE }), leaf('casement', -1.1, 0.75, { width: 0.8, height: 1.05, side: true }), leaf('casement', 1.1, 0.75, { width: 0.8, height: 1.05, side: true })],
    roof: TILED('gable', 35),
  }),
  piece(BUILT_ON, 'porch-glazed', 'Glazed porch', 'closed enclosed front door upvc glass lobby', {
    against: 'wall',
    rooms: [{ name: 'Porch', type: 'porch', poly: box(2.4, 1.4), make: { glass: true, dwarf: 0.6, tall: 2.1 } }],
    openings: [leaf('glazed', 0, 1.4, { colour: WHITE })],
    roof: { ...TILED('gable', 30, 0.1), facets: true },
  }),
  piece(BUILT_ON, 'bay-splayed', 'Bay window to the floor', 'walk in splayed front living room roof', {
    against: 'wall',
    rooms: [{ name: 'Bay', type: 'other', poly: SPLAYED }],
    openings: [way(2.2), leaf('casement', 0, 0.7, { width: 1.3, height: 1.4, sill: 0.7 }), leaf('casement', 1.05, 0.35, { width: 0.6, height: 1.4, sill: 0.7, panels: 1 }), leaf('casement', -1.05, 0.35, { width: 0.6, height: 1.4, sill: 0.7, panels: 1 })].map((o, i) => (i < 2 ? o : { ...o, angle: i === 2 ? SPLAY : -SPLAY })),
    roof: TILED('hip', 35, 0.12),
  }),
  piece(BUILT_ON, 'bay-square', 'Square bay to the floor', 'walk in box front living room roof', {
    against: 'wall',
    rooms: [{ name: 'Bay', type: 'other', poly: box(2.4, 0.75) }],
    openings: [way(2), leaf('casement', 0, 0.75, { width: 1.8, height: 1.4, sill: 0.7 })],
    roof: TILED('mono', 30, 0.12),
  }),

  piece(EXTENSIONS, 'orangery', 'Orangery with a roof lantern', 'extension brick garden kitchen dining flat roof skylight', {
    against: 'wall',
    rooms: [{ name: 'Orangery', type: 'conservatory', poly: box(5, 4) }],
    openings: [leaf('bifold', 0, 4, { colour: ANTHRACITE }), ...[-2.5, 2.5].flatMap((x) => [1.15, 2.85].map((y) => leaf('fixed', x, y, { width: 1.1, height: 1.8, sill: 0.35, colour: ANTHRACITE, side: true })))],
    roof: { kind: 'flat', pitch: 0, overhang: 0.2, cover: 'roof-rubber', lantern: true },
  }),
  piece(EXTENSIONS, 'kitchen-extension', 'Single-storey extension', 'kitchen dining rear lean to brick bifold', {
    against: 'wall',
    rooms: [{ name: 'Extension', type: 'other', poly: box(5, 3) }],
    openings: [leaf('bifold', 0.6, 3, { colour: ANTHRACITE }), leaf('casement', -1.75, 3, { width: 1, height: 1.05, sill: 1.05, colour: ANTHRACITE })],
    roof: TILED('mono', 15, 0.2),
  }),
  piece(EXTENSIONS, 'garage-attached', 'Garage built on', 'attached single integral side car', {
    against: 'wall',
    rooms: [{ name: 'Garage', type: 'garage', poly: box(3.2, 5.5) }],
    openings: [leaf('upover', 0, 5.5, { colour: WHITE }), leaf('half', 1.6, 1.2, { side: true })],
    roof: { kind: 'flat', pitch: 0, overhang: 0.15, cover: 'roof-felt' },
  }),
  piece(EXTENSIONS, 'store-leanto', 'Lean-to store', 'shed bin bike side brick utility', {
    against: 'wall',
    rooms: [{ name: 'Store', type: 'store', poly: box(2.4, 1.6) }],
    openings: [leaf('flush', 0, 1.6, { colour: GREEN })],
    roof: TILED('mono', 20),
  }),
  piece(EXTENSIONS, 'carport', 'Carport', 'car shelter drive parking posts clear plastic roof', {
    against: 'wall',
    rooms: [{ name: 'Carport', type: 'outdoor', unwalled: true, poly: box(5.2, 3) }],
    roof: { kind: 'mono', pitch: 5, overhang: 0.1, cover: 'poly-opal' },
  }),
  piece(EXTENSIONS, 'veranda', 'Glass veranda over a deck', 'canopy patio terrace posts aluminium shade roof', {
    against: 'wall',
    rooms: [{ name: 'Veranda', type: 'outdoor', unwalled: true, poly: box(5, 3), make: { glass: true, tall: 2.3, colour: ANTHRACITE }, floor: 'paving-deck-grey' }],
    roof: { kind: 'mono', pitch: 8, overhang: 0.1, cover: 'glass-clear' },
  }),

  piece(OUTBUILDINGS, 'garage-single', 'Detached garage', 'single car brick outbuilding pitched roof', {
    against: 'open',
    rooms: [{ name: 'Garage', type: 'garage', poly: box(3.3, 6) }],
    openings: [leaf('upover', 0, 6, { colour: WHITE }), leaf('half', 1.65, 1.4, { side: true }), leaf('casement', 1.65, 3.4, { width: 0.9, height: 0.9, sill: 1.1, side: true })],
    roof: TILED('gable', 35, 0.2),
  }),
  piece(OUTBUILDINGS, 'garage-double', 'Double garage', 'detached two cars brick outbuilding pitched roof', {
    against: 'open',
    rooms: [{ name: 'Double garage', type: 'garage', poly: box(6, 6) }],
    openings: [leaf('sectional', 0, 6, { colour: ANTHRACITE, ...DOUBLE }), leaf('half', 3, 1.4, { side: true }), leaf('casement', -3, 3, { side: true })],
    roof: TILED('hip', 30, 0.25),
  }),
  piece(OUTBUILDINGS, 'garden-room', 'Timber garden room', 'office studio gym summer house cedar insulated', {
    against: 'open',
    rooms: [{ name: 'Garden room', type: 'office', poly: box(5, 3), floor: 'floor-oak-light' }],
    walls: thin(box(5, 3), 0.18),
    openings: [leaf('bifold', -0.7, 3, { colour: ANTHRACITE }), leaf('fixed', 1.75, 3, { width: 0.6, height: 2, sill: 0.1, colour: ANTHRACITE })],
    roof: { kind: 'flat', pitch: 0, overhang: 0.3, cover: 'roof-rubber' },
    clad: 'timber-cedar',
    high: 2.4,
  }),
  piece(OUTBUILDINGS, 'garden-shed', 'Garden shed', 'timber wooden tools bike store hut', {
    against: 'open',
    rooms: [{ name: 'Shed', type: 'store', poly: box(3, 2.4), floor: 'floor-plywood' }],
    walls: thin(box(3, 2.4), 0.07),
    openings: [leaf('flush', -0.7, 2.4, { width: 0.762, height: 1.8, colour: '#8a6a45' }), leaf('fixed', 0.7, 2.4, { width: 0.9, height: 0.7, sill: 1, bars: 2 })],
    roof: { ...TILED('gable', 25, 0.1), cover: 'roof-felt' },
    clad: 'timber-shed',
    high: 1.95,
  }),
  piece(OUTBUILDINGS, 'workshop', 'Timber workshop', 'hobby shed large pair doors studio barn', {
    against: 'open',
    rooms: [{ name: 'Workshop', type: 'store', poly: box(6, 4) }],
    walls: thin(box(6, 4), 0.15),
    openings: [leaf('sidehung', -1.4, 4, { colour: GREEN }), leaf('casement', 1.6, 4, { colour: WHITE }), leaf('flush', 3, 1.2, { side: true, colour: GREEN })],
    roof: { ...TILED('gable', 30, 0.2), cover: 'roof-slate' },
    clad: 'timber-black',
    high: 2.4,
  }),
  piece(OUTBUILDINGS, 'glasshouse', 'Walk-in greenhouse', 'glasshouse glass growing plants tomatoes aluminium', {
    against: 'open',
    rooms: [{ name: 'Greenhouse', type: 'store', poly: box(2.6, 3.8), make: { glass: true, dwarf: 0.45, tall: 1.8, colour: GREEN }, floor: 'paving-slab' }],
    openings: [leaf('glazed', 0, 3.8, { width: 0.8, height: 1.75, colour: GREEN })],
    roof: { kind: 'gable', pitch: 30, overhang: 0.05, cover: 'glass-clear' },
    high: 1.8,
  }),
  piece(OUTBUILDINGS, 'site-office', 'Site office, two rooms', 'cabin portable container welfare building temporary', {
    against: 'open',
    rooms: [{ name: 'Office', type: 'office', poly: box(5, 3, -2, 0), floor: 'vinyl-safety-grey' }, { name: 'Welfare', type: 'other', poly: box(4, 3, 2.5, 0) }],
    walls: thin(box(9, 3), 0.1),
    openings: [leaf('steel', -3.6, 3, { colour: BLUE }), leaf('casement', -1.6, 3), leaf('steel', 3.6, 3, { colour: BLUE }), leaf('casement', 1.7, 3)],
    roof: { kind: 'flat', pitch: 0, overhang: 0.08, cover: 'roof-single-ply' },
    clad: 'metal-box-pale',
    high: 2.4,
  }),
  piece(OUTBUILDINGS, 'steel-unit', 'Steel-framed unit', 'workshop industrial warehouse barn farm portal cladding', {
    against: 'open',
    rooms: [{ name: 'Workshop', type: 'commercial', poly: box(12, 9) }],
    openings: [leaf('roller', -2.5, 9, { width: 3.6, height: 3.6, colour: BLUE }), leaf('steel', 1.6, 9, { colour: BLUE }), leaf('casement', 4, 9, { width: 1.8 })],
    roof: { ...TILED('gable', 10, 0.1), cover: 'metal-box' },
    clad: 'metal-box',
    high: 4.5,
  }),
]

export const BUILDING: LibThing[] = [...DOORS, ...WINDOWS, ...CONSERVATORIES, ...PIECES]
