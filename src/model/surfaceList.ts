// The finishes that come with the app. To add one, put a line where the others of its sort are: an id that no other thing in the library
// has and that is for ever, what it is called, what it is for with what it is most used for first, its colour from a way off, how it is
// drawn, and other words that people would look for it by (where it goes is said for it). Then look at it: a test draws them all and says
// where there is a seam.

import type { LibThing } from './library'
import type { Layer, Look, SurfaceUse } from './surfaces'

/** On a house, and on a garden wall or a fence, which are part of the ground. */
const OUT: SurfaceUse[] = ['outside', 'inside', 'ground']
const WALLS: SurfaceUse[] = ['outside', 'inside']
/** The sums below come out a hair's breadth off a whole number of tenths of a millimetre, which is what a finish is kept in. Each is put right where it stands: to make another of it by way of its text took as long as all the rest of the list. */
const neat = <T extends object>(x: T): T => {
  for (const k of Object.keys(x) as (keyof T)[]) {
    const v = x[k]
    if (typeof v === 'number') x[k] = (Math.round(v * 10000) / 10000) as typeof v
    else if (typeof v === 'object' && v) neat(v)
  }
  return x
}
/** What people say of where it goes, for they look for a tin roof and a slate floor. It comes before the other words, and so makes no brick wall of tiles that are said to be laid like brick. */
const PLACE: [use: SurfaceUse, said: string][] = [['outside', 'wall'], ['inside', 'wall'], ['floor', 'floor'], ['ceiling', 'ceiling'], ['roof', 'roof']]
const placed = (use: SurfaceUse[], called: string, words: string) => PLACE.reduce((all, [u, said]) => (use.includes(u) && !`${called} ${all}`.toLowerCase().includes(said) ? `${said} ${all}` : all), words)
/** All of one sort, under the name of it. */
const group = (name: string, ...list: [id: string, name: string, use: SurfaceUse[], base: string, look: Look, words: string, clear?: number][]): LibThing[] =>
  list.map(([id, called, use, base, look, words, clear]) => ({ id, v: 1, kind: 'texture', name: called, words: placed(use, called, words), group: name, spec: { t: 'texture', use, base, look: neat(look), ...(clear ? { clear } : {}) }, made: 'app' }))

/** So much of the way from one colour to another. */
const mix = (a: string, b: string, k: number) => `#${[1, 3, 5].map((i) => Math.round(Number.parseInt(a.slice(i, i + 2), 16) * (1 - k) + Number.parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`
const lit = (c: string, k: number) => mix(c, '#ffffff', k)
const dim = (c: string, k: number) => mix(c, '#000000', k)

/** Five of them, from one colour to another: no two boards of a floor are the same, and none is a stranger there. */
const range = (a: string, b: string) => [0, 0.25, 0.5, 0.75, 1].map((k) => mix(a, b, k))

// what is laid one over another
type Bond = Extract<Layer, { l: 'units' }>['bond']
const layers = (w: number, h: number, ...list: Layer[]): Look => ({ kind: 'layers', tile: [w, h], layers: list })
/** Which bricks are the dark ones comes from the order of the `tones`: they are in the one that leaves the fewest patches to be seen from across the road. */
const laid = (w: number, h: number, gap: number, joint: string, bond: Bond, tones: string[], vary = 0.05, edge = 0.3): Layer => ({ l: 'units', w, h, gap, joint, bond, tones, vary, edge })
const grain = (tone: string, fine: number, alpha: number, up?: true): Layer => ({ l: 'grain', tone, fine, alpha, ...(up && { up }) })
const specks = (n: number, min: number, max: number, alpha: number, ...tones: string[]): Layer => ({ l: 'speckle', tones, n, size: [min, max], alpha })
const stripes = (every: number, wide: number, tone: string, alpha: number, up?: true): Layer => ({ l: 'stripes', every, wide, tone, alpha, ...(up && { up }) })
const veins = (tone: string, size: number, wide: number, alpha: number): Layer => ({ l: 'veins', tone, size, wide, alpha })
const cloud = (tone: string, size: number, alpha: number): Layer => ({ l: 'cloud', tone, size, alpha })
const weave = (tone: string, every: number, alpha: number): Layer => ({ l: 'weave', tone, every, alpha })

/** The colour that brick, stone and wood go in the shade of themselves, which is browner as well as darker: with black alone, whatever is yellow goes green. */
const burnt = (c: string, k: number) => mix(c, '#27150c', k)
/** What is laid over a coat of one colour, where that is not what it all comes to from a way off. */
const over = (c: string, w: number, h: number, ...list: Layer[]): Look => layers(w, h, stripes(w, w, c, 1, true), ...list)
/** Bricks laid as they mostly are. A big piece of wall, so that it is not to be seen from across the road how it comes again and again. */
const facing = (tones: string[], joints: string, vary = 0.07, bond: Bond = 'half'): Look => layers(2.7, 2.4, laid(0.225, 0.075, 0.01, joints, bond, tones, vary, 0.4), cloud(burnt(tones[0], 0.4), 0.05, 0.28), specks(6000, 0.002, 0.007, 0.3, burnt(tones[0], 0.5), lit(tones[0], 0.4)))
/** Those laid in a way that the layers have not got. */
const bonded = (tones: string[], joints: string, bond: 'flemish' | 'english'): Look => ({ kind: 'units', w: 0.225, h: 0.075, joint: 0.01, joints, tones, bond, vary: 0.5, edge: 0.45 })
/** Painted, so that one is the same as the next: it is the light on the edges of them that tells what is under the paint, and how rough that is. */
const coated = (w: number, h: number, c: string, joints: string, edge = 0.5): Look => layers(w * 6, h * (w > 0.3 ? 6 : 16), laid(w, h, 0.01, joints, 'half', [c], 0.008, edge), cloud(dim(c, 0.3), 0.014, 0.16), cloud(lit(c, 0.3), 0.03, 0.12))
/** Glazed, which lies thicker on one than on the next. */
const glazed = (c: string, joints: string, uneven = 0.05): Look => layers(2.7, 2.4, laid(0.225, 0.075, 0.01, joints, 'half', [c, lit(c, uneven), c, dim(c, uneven * 2)], uneven, 0.9), cloud(lit(c, 0.35), 0.035, 0.05 + uneven * 2))
/** Blocks, with as much of the grit in them to be seen as `rough` says. */
const blocks = (tones: string[], joints: string, rough = 0.4, bond: Bond = 'half'): Look => layers(3.6, 2.7, laid(0.45, 0.225, 0.01, joints, bond, tones, 0.015, 0.35), cloud(dim(tones[0], 0.35), 0.015, rough * 0.8), cloud(dim(tones[0], 0.2), 0.12, rough * 0.4), specks(6000, 0.005, 0.013, rough, dim(tones[0], 0.4), lit(tones[0], 0.4)))
const render = (c: string, rough = 0.4): Look => over(c, 1.4, 1.4, cloud(dim(c, 0.12), 0.45, 0.18), cloud(dim(c, 0.18), 0.012, 0.35), cloud(lit(c, 0.3), 0.016, rough), specks(2500, 0.003, 0.007, 0.3, lit(c, 0.45), dim(c, 0.2)))
const dash = (back: string, ...stones: string[]): Look => layers(0.9, 0.9, specks(5500, 0.006, 0.014, 0.95, ...stones), specks(1500, 0.004, 0.009, 0.8, back, dim(back, 0.3)))
/** Blocks of stone sawn square. */
const ashlar = (w: number, h: number, tones: string[], joints: string, rough = 0.22): Look => layers(w * Math.round(2.8 / w), h * 2 * Math.round(1.4 / h), laid(w, h, 0.005, joints, 'half', tones, 0.025, 0.35), cloud(dim(tones[0], 0.28), 0.18, rough), specks(5000, 0.002, 0.007, rough, dim(tones[0], 0.4), lit(tones[0], 0.4)))
/** Stones as they came: no two of a length, and no row as high as the next. The joints are as wide as the stones are rough, and it is by them that they are drawn so. */
const stones = (w: number, h: number, joint: number, joints: string, tones: string[], rough = 0.35, vary = 0.07): Look => layers(w * Math.max(6, Math.round(2.8 / w)), h * Math.max(8, Math.round(2.6 / h)), laid(w, h, joint, joints, 'random', tones, vary, 0.7), cloud(burnt(tones[0], 0.45), 0.07, rough), cloud(lit(tones[0], 0.45), 0.03, rough * 0.8), specks(5000, 0.003, 0.011, rough * 0.8, burnt(tones[0], 0.5), lit(tones[0], 0.45)))

/** Boards with the grain of the wood in them, each so long and so high, and those that stand upright the other way about. `grainy`: how plain the grain is. */
const boards = (long: number, w: number, tones: string[], gap: number, gaps: string, grainy = 0.4, vary = 0.05): Look => layers(long * Math.max(2, Math.round(2.4 / long)), w * Math.max(6, Math.round(1.8 / w)), laid(long, w, gap, gaps, 'random', tones, vary, 0.25), grain(burnt(tones[0], 0.38), 0.012, grainy), grain(lit(tones[0], 0.4), 0.02, grainy * 0.6))
const upright = (long: number, w: number, tones: string[], gap: number, gaps: string, grainy = 0.4, vary = 0.05): Look => layers(w * Math.max(6, Math.round(1.8 / w)), long, laid(w, long, gap, gaps, 'stack', tones, vary, 0.25), grain(burnt(tones[0], 0.38), 0.012, grainy), grain(lit(tones[0], 0.4), 0.02, grainy * 0.6))
/** Boards on a wall, each as long as the wall is or near it. */
const cladding = (w: number, tones: string[], gap: number, gaps: string, grainy = 0.4, vary = 0.05): Look => layers(3, w * Math.round(2.5 / w), laid(3, w, gap, gaps, 'random', tones, vary, 0.3), grain(burnt(tones[0], 0.38), 0.012, grainy), grain(lit(tones[0], 0.4), 0.02, grainy * 0.6))
/** Slats with a gap between them, behind which it is dark. */
const battens = (tones: string[], up?: true): Look => layers(up ? 2.28 : 2.4, up ? 2.4 : 2.28, laid(up ? 0.057 : 2.4, up ? 2.4 : 0.057, 0, tones[0], up ? 'stack' : 'random', tones, 0.05, 0), grain(burnt(tones[0], 0.4), 0.01, 0.4), stripes(0.057, 0.018, lit(tones[0], 0.35), 0.35, up), stripes(0.057, 0.013, '#1d1714', 1, up))
/** A floor of boards, or of strips. */
const planks = (long: number, w: number, tones: string[], grainy = 0.4, vary = 0.04): Look => boards(long, w, tones, 0.002, burnt(tones[0], 0.5), grainy, vary)
/** One of boards that are all of a length, each a third of it on from the last, as laminate and long tiles are laid. */
const even = (long: number, w: number, tones: string[], gap: number, gaps: string, grainy: number, vary = 0.03): Look => layers(long * 2, w * 12, laid(long, w, gap, gaps, 'third', tones, vary, 0.25), grain(burnt(tones[0], 0.38), 0.012, grainy), grain(lit(tones[0], 0.4), 0.02, grainy * 0.6))
/** One of blocks that turn as they go. Each side of the tile is a whole number of times round. */
const parquet = (w: number, h: number, bond: 'herringbone' | 'basket', tones: string[], side: number): Look => layers(side, side, laid(w, h, 0.0015, burnt(tones[0], 0.55), bond, tones, 0.06, 0.2), grain(burnt(tones[0], 0.38), 0.01, 0.42))
/** Boards that are painted, each over the one under it. */
const lapped = (c: string, w = 0.15): Look => ({ kind: 'boards', w, gap: 0.004, gaps: dim(c, 0.35), tones: [c], lap: true })
const sheet = (every: number, wide: number, form: 'box' | 'roll' | 'seam', deep = 0.6): Look => ({ kind: 'ribs', every, wide, form, up: true, deep })
/** What goes in and out as it goes across: a colour for each step of it, from the right to the left. */
const steps = (every: number, up: true | undefined, ...tones: string[]): Layer[] => tones.map((tone, i) => stripes(every, (every * (tones.length - i)) / tones.length, tone, 1, up))
/** Sheets of it, each as wide as `w` and as high as `h`, with nothing to be seen on them but the joints. */
const sheets = (c: string, w: number, h: number, joints: string): Look => ({ kind: 'units', w, h, joint: 0.008, joints, tones: [c], bond: 'stack', vary: 0, edge: 0 })
const grains = (many: number, min: number, max: number, ...colours: string[]): Look => ({ kind: 'grains', colours, many, min, max })

const TILED: SurfaceUse[] = ['roof', 'outside']
/** The shade that each row of a roof throws on the one under it. */
const shade = (h: number, deep = 1): Layer[] => [stripes(h, 0.024, '#17120e', 0.14 * deep), stripes(h, 0.011, '#17120e', 0.4 * deep)]
/** Small tiles and slates, each over the two under it: so much of each to be seen. `worn`: how much the weather has done to them. */
const plain = (tones: string[], vary = 0.05, w = 0.165, h = 0.1, worn = 0.2, bond: Bond = 'half'): Look =>
  layers(w * 2 * Math.round(1.6 / w), h * 2 * Math.round(1.5 / h), laid(w, h, 0.004, burnt(tones[0], 0.62), bond, tones, vary, 0.4), cloud(burnt(tones[0], 0.5), 0.3, worn), cloud(lit(tones[0], 0.35), 0.05, worn), specks(4000, 0.004, 0.012, worn * 1.5, burnt(tones[0], 0.5), lit(tones[0], 0.4)), ...shade(h))
/** Shingles, split from the log, so that no two are of a width. */
const shingles = (tones: string[]): Look => layers(2.8, 2.6, laid(0.14, 0.13, 0.005, burnt(tones[0], 0.65), 'random', tones, 0.06, 0.3), grain(burnt(tones[0], 0.45), 0.01, 0.5, true), cloud(burnt(tones[0], 0.4), 0.3, 0.2), ...shade(0.13))
/** Tiles with a roll to them: up one side of it and down the other, and each row over the one under it. */
const rolled = (c: string, w: number, h: number): Look => layers(w * 8, h * 4, ...steps(w, true, c, lit(c, 0.16), dim(c, 0.1), dim(c, 0.3), dim(c, 0.12)), stripes(h, 0.03, dim(c, 0.55), 0.35), stripes(h, 0.012, dim(c, 0.7), 0.7), cloud(dim(c, 0.5), 0.12, 0.12))
/** Sheets of soft metal, with a roll of it over each joint. */
const seamed = (c: string, dark: string, light: string): Look => layers(1.8, 2.4, cloud(dark, 0.6, 0.25), cloud(light, 0.15, 0.2), stripes(0.6, 0.055, dark, 0.45, true), stripes(0.6, 0.042, dim(dark, 0.45), 0.8, true), stripes(0.6, 0.028, light, 1, true), stripes(2.4, 0.0094, dim(dark, 0.4), 0.7))

/** Tiles with a glaze on them. `uneven`: how unlike each other they are, and how the glaze lies on each, which is much in those that are made by hand. */
const tiles = (w: number, h: number, c: string, joints = '#cfcec8', bond: Bond = 'stack', uneven = 0.005, joint = 0.003): Look => {
  // those that are not alike are to be seen to come again, unless there are many of them
  const side = uneven > 0.02 ? 2.4 : 1.2
  return layers(w * Math.max(6, 2 * Math.round(side / 2 / w)), h * Math.max(6, 6 * Math.round(side / 6 / h)), laid(w, h, joint, joints, bond, [c, lit(c, uneven * 1.6), dim(c, uneven * 1.6)], uneven, 0.55), cloud(lit(c, 0.35), 0.09, 0.04 + uneven * 4), cloud(dim(c, 0.35), 0.05, uneven * 6))
}
const metro = (c: string, joints?: string): Look => tiles(0.2, 0.1, c, joints, 'half')
/** Two colours, turn about. */
const check = (side: number, a: string, b: string, joints = '#8b8b88'): Look => ({ kind: 'units', w: side, h: side, joint: 0.003, joints, tones: [a, b], bond: 'stack', vary: 0.04, edge: 0.2, turns: true })
/** Small squares of three colours or more, turn about, so that each colour runs across the floor in steps. */
const geometric = (side: number, ...tones: string[]): Look => ({ kind: 'units', w: side, h: side, joint: 0.002, joints: '#a9a59a', tones, bond: 'stack', vary: 0.05, edge: 0.2, turns: true })
/** Marble: soft clouds, and veins through it that go two ways. Where they fall comes of the id and of which layer they are: where one came round upon itself, or left a spot by itself, the same layers are laid in another order. */
const marble = (c: string, cloudy: string, vein: string, fine = vein, deep = 0.55): Look => over(c, 2.7, 2.7, cloud(cloudy, 0.7, deep), veins(vein, 1.35, 0.018, 0.55), veins(fine, 0.54, 0.006, 0.5))

const FLOOR: SurfaceUse[] = ['floor']
const WET: SurfaceUse[] = ['inside']
/** Small squares, like those of a pool. */
const small = (tones: string[], joints: string): Look => ({ kind: 'units', w: 0.03, h: 0.03, joint: 0.003, joints, tones, bond: 'stack', vary: 0.2, edge: 0.3 })
/** Big tiles and slabs, a little clouded: `deep` for those that look like stone. */
const slab = (c: string, w: number, h: number, joints: string, deep = 0.12): Look => layers(w * 4, h * (h > 0.8 ? 2 : 4), laid(w, h, 0.003, joints, 'stack', [c], 0.006, 0.25), cloud(dim(c, 0.2), 0.35, deep), cloud(lit(c, 0.2), 0.1, deep))
const quarry = (tones: string[]): Extract<Look, { kind: 'units' }> => ({ kind: 'units', w: 0.15, h: 0.15, joint: 0.007, joints: '#8f8a82', tones, bond: 'stack', vary: 0.25, edge: 0.35 })
/** Squares of fired clay: no two came out of the kiln the same, and they wear. */
const fired = (side: number, joint: number, joints: string, tones: string[], worn = 0.25): Look => layers(side * 2 * Math.round(1.2 / side), side * 2 * Math.round(1.2 / side), laid(side, side, joint, joints, 'stack', tones, 0.04, 0.45), cloud(burnt(tones[0], 0.45), 0.09, worn), cloud(lit(tones[0], 0.3), 0.035, worn), specks(3500, 0.003, 0.009, worn, burnt(tones[0], 0.5), lit(tones[0], 0.35)))

/** Chips of stone in a floor, big ones and small. */
const terrazzo = (back: string, ...chips: string[]): Look => over(back, 1.6, 1.6, specks(2200, 0.008, 0.022, 0.95, ...chips), specks(5700, 0.003, 0.008, 0.95, ...chips))

/** Carpet, deep and soft, with `flecks` of other colours in it if it has any. */
const pile = (c: string, ...flecks: string[]): Look => over(c, 0.9, 0.9, cloud(dim(c, 0.24), 0.01, 0.5), cloud(lit(c, 0.2), 0.012, 0.45), cloud(dim(c, 0.14), 0.1, 0.12), ...(flecks.length ? [specks(3200, 0.004, 0.009, 0.75, ...flecks)] : []))
const striped = (...tones: string[]): Look => layers(0.72, 0.72, ...steps(0.24, true, ...tones), cloud(dim(tones[0], 0.6), 0.01, 0.3), cloud('#ffffff', 0.012, 0.2))
/** Carpet in squares of half a metre. They are laid a quarter turn from each other, or as they come out of the box, and so some look a little darker. */
const squares = (c: string): Look => layers(2, 2, laid(0.5, 0.5, 0.004, dim(c, 0.45), 'stack', [c, dim(c, 0.045), lit(c, 0.02)], 0.008, 0), cloud(dim(c, 0.4), 0.012, 0.4), cloud(lit(c, 0.25), 0.016, 0.45))
const sparkle = (c: string): Look => over(c, 0.7, 0.7, cloud(dim(c, 0.15), 0.03, 0.3), specks(4200, 0.0015, 0.004, 0.55, dim(c, 0.5), lit(c, 0.55), dim(c, 0.3), lit(c, 0.3)))
const lino = (c: string): Look => over(c, 1.2, 1, cloud(dim(c, 0.28), 0.03, 0.3), cloud(lit(c, 0.35), 0.045, 0.3), veins(lit(c, 0.55), 0.12, 0.009, 0.35), veins(dim(c, 0.35), 0.1, 0.007, 0.3))
const studs = (c: string): Look => layers(0.4, 0.4, laid(0.04, 0.04, 0.014, dim(c, 0.18), 'half', [lit(c, 0.05)], 0, 1), cloud(lit(c, 0.2), 0.06, 0.2))
/** Loose stones, chips and crumbs: those underneath are in the shade of the others. */
const gravel = (min: number, max: number, ...tones: string[]): Layer[] => [specks(3200, min, max, 1, ...tones.map((c) => dim(c, 0.35))), specks(2600, min, max, 1, ...tones), specks(700, min * 0.6, min, 1, ...tones.map((c) => lit(c, 0.2)))]
/** As much of them as those will cover. */
const loose = (min: number, max: number, ...tones: string[]): Look => layers(Math.round((min + max) * 27 * 20) / 20, Math.round((min + max) * 27 * 20) / 20, ...gravel(min, max, ...tones))
/** Grass, looked down on. */
const blades = (c: string): Layer[] => [cloud(dim(c, 0.35), 0.4, 0.14), cloud(dim(c, 0.45), 0.012, 0.5), cloud(lit(c, 0.25), 0.014, 0.45)]
const turf = (c: string): Look => over(c, 1.2, 1.2, ...blades(c), specks(2500, 0.003, 0.009, 0.35, lit(c, 0.3), dim(c, 0.4)))
const GROUND: SurfaceUse[] = ['ground']
const DRIVE: SurfaceUse[] = ['ground', 'floor']
const blockwork = (tones: string[], bond: Bond): Look => layers(3.2, 3.2, laid(0.2, 0.1, 0.004, burnt(tones[0], 0.6), bond, tones, 0.035, 0.45), cloud(burnt(tones[0], 0.45), 0.05, 0.25), specks(6000, 0.004, 0.01, 0.3, burnt(tones[0], 0.5), lit(tones[0], 0.4)))
const setts = (w: number, h: number, tones: string[]): Look => layers(w * 2 * Math.round(1.1 / w), h * 2 * Math.round(1.1 / h), laid(w, h, 0.02, mix(tones[0], '#3b352c', 0.65), 'half', tones, 0.06, 0.8), cloud(dim(tones[0], 0.4), 0.03, 0.35), specks(5000, 0.004, 0.01, 0.4, dim(tones[0], 0.5), lit(tones[0], 0.45)))
/** Flags of natural stone, all of one row as high as each other and no two of a length. */
const flags = (w: number, h: number, joint: number, joints: string, tones: string[], deep = 0.35): Look => layers(w * Math.round(3 / w), h * Math.round(3 / h), laid(w, h, joint, joints, 'random', tones, 0.035, 0.3), cloud(burnt(tones[0], 0.35), 0.2, deep), cloud(lit(tones[0], 0.35), 0.09, deep * 0.8), specks(3000, 0.004, 0.013, 0.25, burnt(tones[0], 0.45), lit(tones[0], 0.4)))
const slabs = (c: string, w: number, h: number): Look => layers(w * 3, h * 4, laid(w, h, 0.008, dim(c, 0.4), 'half', [c, dim(c, 0.05), lit(c, 0.07)], 0.025, 0.35), cloud(dim(c, 0.25), 0.2, 0.26), cloud(lit(c, 0.25), 0.06, 0.24), specks(2200, 0.004, 0.011, 0.25, dim(c, 0.4), lit(c, 0.4)))
/** Decking, with grooves along it if it has any. */
const deck = (tones: string[], gaps: string, grooves = false): Look => layers(3, 2.9, laid(3, 0.145, 0.007, gaps, 'random', tones, 0.03, 0.5), grain(burnt(tones[0], 0.45), 0.012, 0.4), ...(grooves ? [stripes(0.0145, 0.005, burnt(tones[0], 0.5), 0.4)] : []))
const CEILING: SurfaceUse[] = ['ceiling']
/** Tiles that lie in a hanging frame of thin metal. */
const hung = (w: number, h: number): Look => layers(1.2, 1.2, laid(w, h, 0.022, '#f6f6f3', 'stack', ['#e8e7e2', '#eae9e4'], 0.005, 0.35), cloud('#c2c1ba', 0.011, 0.4), cloud('#d9d8d2', 0.03, 0.35))
/** Beams with plaster between them. */
const beams = (c: string): Look => over('#ece8de', 2.4, 2.4, cloud('#d5cebf', 0.4, 0.2), stripes(0.6, 0.18, '#6f6757', 0.35, true), stripes(0.6, 0.15, dim(c, 0.35), 1, true), stripes(0.6, 0.135, c, 1, true), stripes(0.6, 0.012, lit(c, 0.2), 1, true))

const PAPER: SurfaceUse[] = ['inside']
const paints = (...list: [id: string, name: string, colour: string, words: string][]) => group('Paint', ...list.map(([id, name, c, words]): Parameters<typeof group>[1] => [`paint-${id}`, name, ['inside', 'ceiling', 'outside'], c, { kind: 'plain' }, `paint emulsion wall colour ${words}`]))
const linen = (c: string, slubs = 0.4): Look => over(c, 0.5, 0.5, weave(dim(c, 0.3), 0.004, 0.35), grain(lit(c, 0.35), 0.003, slubs), grain(dim(c, 0.28), 0.004, 0.35, true))
const tweed = (c: string, ...flecks: string[]): Look => over(c, 0.3, 0.3, weave(dim(c, 0.55), 0.005, 0.6), specks(2600, 0.0015, 0.005, 0.6, ...flecks), cloud(lit(c, 0.2), 0.02, 0.2))
/** Slats of wood that stand on black. */
const slats = (c: string): Look => over(c, 0.48, 1.2, grain(burnt(c, 0.4), 0.01, 0.5, true), grain(lit(c, 0.3), 0.016, 0.35, true), stripes(0.16, 0.08, burnt(c, 0.5), 0.12, true), stripes(0.12, 0.04, lit(c, 0.4), 0.12, true), stripes(0.04, 0.016, burnt(c, 0.6), 0.6, true), stripes(0.04, 0.013, '#19191a', 1, true))
/** Flat frames with a panel set back in each, half a metre apart: the shade of the frame first, then the frame over it, then its lit edge. */
const shaker = (c: string): Look => layers(1, 1, stripes(0.5, 0.1055, dim(c, 0.27), 1, true), stripes(1, 0.1055, dim(c, 0.27), 1), stripes(1, 0.0977, c, 1), stripes(1, 0.0039, lit(c, 0.35), 1), stripes(0.5, 0.0977, c, 1, true), stripes(0.5, 0.0039, lit(c, 0.35), 1, true))
const grooved = (c: string, deep = 0.32): Look => ({ kind: 'boards', w: 0.1, up: true, gap: 0.005, gaps: dim(c, deep), tones: [c] })
const felted = (c: string): Look => over(c, 1.2, 1.2, cloud(dim(c, 0.25), 0.012, 0.4), cloud(lit(c, 0.2), 0.02, 0.35), stripes(0.6, 0.005, dim(c, 0.5), 0.9, true), stripes(1.2, 0.005, dim(c, 0.5), 0.9))

const granite = (c: string, ...chips: string[]): Look => over(c, 0.7, 0.7, specks(3000, 0.005, 0.014, 0.75, ...chips), specks(3500, 0.002, 0.006, 0.8, ...chips))
const quartz = (c: string, ...chips: string[]): Look => over(c, 0.6, 0.6, specks(3500, 0.0012, 0.0035, 0.6, ...chips))
/** Staves glued side by side. */
const block = (tones: string[]): Look => layers(1.2, 0.64, laid(0.6, 0.04, 0.0008, burnt(tones[0], 0.45), 'random', tones, 0.05, 0.1), grain(burnt(tones[0], 0.38), 0.008, 0.4), grain(lit(tones[0], 0.4), 0.014, 0.25))
const brushed = (c: string): Look => over(c, 0.6, 0.6, grain(lit(c, 0.45), 0.002, 0.5), grain(dim(c, 0.35), 0.003, 0.4), cloud(lit(c, 0.25), 0.25, 0.25))
const leather = (c: string, creased = 0.3, grainy = 0.3): Look => over(c, 0.6, 0.6, cloud(dim(c, 0.35), 0.2, 0.16), cloud(lit(c, 0.25), 0.05, 0.12), cloud(dim(c, 0.45), 0.01, grainy), cloud(lit(c, 0.2), 0.012, 0.2), veins(dim(c, 0.5), 0.045, 0.0022, creased))
const velvet = (c: string): Look => over(c, 0.9, 0.9, cloud(lit(c, 0.28), 0.3, 0.14), cloud(dim(c, 0.35), 0.18, 0.1), cloud(dim(c, 0.35), 0.01, 0.12), specks(6000, 0.003, 0.006, 0.18, dim(c, 0.3), lit(c, 0.2)))
const wool = (c: string): Look => over(c, 0.3, 0.3, weave(dim(c, 0.45), 0.006, 0.45), specks(6000, 0.002, 0.005, 0.4, lit(c, 0.22), dim(c, 0.22)), cloud(lit(c, 0.3), 0.05, 0.12))

const REDS = ['#ab5c43', '#b5674c', '#a4553d', '#bb7055', '#b06249', '#99503b', '#b86a50']
const LIME = '#c2b19d'

export const SURFACES: LibThing[] = [
  ...group(
    'Brick',
    ['brick-red', 'Red brick', OUT, '#a76750', facing(['#ab5c43', '#a4553d', '#b5674c', '#99503b', '#b06249'], LIME), 'facing stretcher bond house new build slips exposed'],
    ['brick-flemish', 'Red brick, Flemish bond', OUT, '#ab6d57', bonded([...REDS, '#96503c'], LIME, 'flemish'), 'facing old garden wall georgian headers'],
    ['brick-english', 'Red brick, English bond', OUT, '#b0725a', bonded(REDS, LIME, 'english'), 'facing old victorian garden wall headers'],
    ['brick-stack', 'Red brick, stacked', OUT, '#aa6b54', facing(REDS, LIME, 0.06, 'stack'), 'facing modern stack bond grid'],
    ['brick-dark-joints', 'Red brick, dark joints', OUT, '#8e513f', facing(['#a65640', '#b0614a', '#9c4f3a', '#8f4836'], '#4b4745'), 'facing black mortar pointing victorian'],
    ['brick-multi', 'Mixed red brick', OUT, '#9a6453', facing(['#a65a44', '#8f4a3b', '#b26b50', '#7c4a47', '#9c5a4a', '#7b534f', '#ad6248'], '#b9ab9b', 0.07), 'facing multi heather purple house slips'],
    ['brick-reclaimed', 'Reclaimed brick', OUT, '#96644f', facing(['#a3563e', '#9a6550', '#74493b', '#a4785c', '#ad664a', '#93503a', '#7f4a38', '#8c4735'], '#b7ab99', 0.1), 'old second hand salvaged worn loft warehouse facing slips exposed'],
    ['brick-orange', 'Orange brick', OUT, '#be7a54', facing(['#c77246', '#bd683d', '#c9784d', '#cf7e4e', '#b8633b'], '#cabda9'), 'facing bright terracotta house'],
    ['brick-pink', 'Pink brick', OUT, '#be8e7d', facing(['#c98f7c', '#b97c6a', '#c08472', '#d09b88'], '#d3c8b9'), 'facing salmon pale red'],
    ['brick-sand', 'Sand brick', OUT, '#bd9c7c', facing(['#c7a27c', '#cfac87', '#caa684', '#b88d68', '#bd9670'], '#cdc1ae'), 'facing tan light brown'],
    ['brick-buff', 'Buff brick', OUT, '#c6b08b', facing(['#d2b98f', '#d9c39c', '#c4a878', '#c8ad80'], '#cfc6b4'), 'facing yellow light new build slips'],
    ['brick-cream', 'Cream brick', OUT, '#cfc4ac', facing(['#e0d5bb', '#d2c4a6', '#e6dcc6', '#d8cbae'], '#bfb5a2', 0.04), 'facing pale white gault'],
    ['brick-stock', 'London stock brick', OUT, '#ae9871', facing(['#bda478', '#b5995f', '#c6b080', '#a18a5e', '#b0906a', '#9a835f', '#c0aa80'], '#b3a994'), 'facing yellow old terrace'],
    ['brick-brown', 'Brown brick', OUT, '#7c5d4d', facing(['#7a5443', '#6b4838', '#835c49', '#634435', '#876250'], '#a2978a'), 'facing dark'],
    ['brick-grey', 'Grey brick', OUT, '#928e8a', facing(['#94918e', '#98928b', '#9f9c98', '#8a8784', '#827f7c'], '#b8b4ad'), 'facing modern slips'],
    ['brick-blue', 'Blue engineering brick', OUT, '#565a66', facing(['#4e5564', '#454b59', '#575e6e', '#414754'], '#8f9094', 0.05), 'facing dark grey plinth manhole'],
    ['brick-black', 'Black brick', OUT, '#404042', facing(['#3d3e41', '#353639', '#303134', '#444549'], '#55565a', 0.06), 'facing charcoal modern'],
    ['brick-long', 'Long thin brick, grey', OUT, '#7b766e', layers(3, 2.25, laid(0.3, 0.0625, 0.01, '#66625c', 'third', ['#8b867e', '#969189', '#8f877b', '#716c66', '#7d7871'], 0.07, 0.45), cloud('#4c4843', 0.05, 0.28), specks(6000, 0.002, 0.007, 0.3, '#45413c', '#c4beb4')), 'facing linear roman modern slim'],
    ['brick-white', 'Painted brick, white', OUT, '#e5e2da', coated(0.225, 0.075, '#ece9e2', '#d6d2c7'), 'facing masonry paint inside feature wall'],
    ['brick-painted-grey', 'Painted brick, grey', OUT, '#a4a8a9', coated(0.225, 0.075, '#aaaeaf', '#949899'), 'facing masonry paint'],
    ['brick-painted-black', 'Painted brick, black', OUT, '#333539', coated(0.225, 0.075, '#35373b', '#26282b', 0.4), 'facing masonry paint dark'],
    ['brick-limewash', 'Whitewashed brick', OUT, '#e1d5c8', layers(2.7, 2.4, laid(0.225, 0.075, 0.01, '#e1dbcf', 'half', ['#e6dfd3', '#e2d8ca', '#dfd2c5', '#e8e2d8', '#ddcdbf', '#e4dbce', '#d6bfae', '#e6dfd4'], 0.02, 0.35), cloud('#b58e78', 0.045, 0.24), cloud('#f6f2eb', 0.03, 0.4), specks(4000, 0.004, 0.012, 0.4, '#ac7f69', '#f8f5ef', '#f8f5ef')), 'limewash worn faded white old cottage feature wall'],
    ['brick-glazed-white', 'Glazed brick, white', OUT, '#d9d6cd', glazed('#e9e6dd', '#aaa69b', 0.012), 'shiny tile lightwell underground station cream'],
    ['brick-glazed-green', 'Glazed brick, green', OUT, '#466758', glazed('#2f5a49', '#8d8f83'), 'shiny pub tile victorian bottle'],
    ['brick-glazed-red', 'Glazed brick, dark red', OUT, '#6a3f3b', glazed('#5f2925', '#8a8078'), 'shiny pub tile oxblood burgundy'],
  ),
  ...group(
    'Block',
    ['block-grey', 'Blockwork', OUT, '#9f9e99', blocks(['#a7a6a0', '#aaa9a4', '#b0aea8', '#9f9e98'], '#bcbab3'), 'concrete breeze blocks grey garage bare'],
    ['block-light', 'Lightweight blocks', OUT, '#bfc0bc', blocks(['#c7c8c4', '#cbccc8', '#c2c3be'], '#b0afa9', 0.18), 'thermal aerated pale grey smooth inner leaf'],
    ['block-stack', 'Blockwork, stacked', OUT, '#a09e98', blocks(['#a7a6a0', '#aeaca6', '#a19f99'], '#bcbab3', 0.36, 'stack'), 'concrete blocks modern grid'],
    ['block-split', 'Split-faced blocks', OUT, '#b4a589', layers(2.7, 2.7, laid(0.45, 0.225, 0.012, '#8d8168', 'half', ['#bfae8f', '#c8b89c', '#b6a485', '#ab9a7c'], 0.05, 0.7), cloud('#5d4c36', 0.022, 0.26), cloud('#efe5cf', 0.03, 0.3), specks(6000, 0.004, 0.012, 0.35, '#5d4c36', '#e9dec6')), 'rough textured buff concrete garden wall'],
    ['block-painted', 'Painted blockwork, white', OUT, '#e6e4de', coated(0.45, 0.225, '#ebe9e3', '#d8d5cc'), 'concrete blocks warehouse workshop garage'],
    ['block-painted-cream', 'Painted blockwork, cream', OUT, '#e1d7bf', coated(0.45, 0.225, '#e6dcc3', '#d3c8ad'), 'concrete blocks magnolia school corridor'],
  ),
  ...group(
    'Render',
    ['render-white', 'White render', OUT, '#e9e7e2', render('#f0eee8'), 'rendered smooth cement painted'],
    ['render-cream', 'Cream render', OUT, '#e4dbc4', render('#e9dfc6'), 'rendered smooth cement ivory painted'],
    ['render-buff', 'Sand render', OUT, '#cfbd9d', render('#d3bf9c'), 'rendered smooth cement buff beige'],
    ['render-yellow', 'Yellow render', OUT, '#dcc385', render('#e2c783'), 'rendered smooth cement painted ochre cottage'],
    ['render-pink', 'Pink render', OUT, '#dab7a9', render('#dfb9a9'), 'rendered smooth cement painted cottage suffolk'],
    ['render-terracotta', 'Terracotta render', OUT, '#bb7e61', render('#bd7a5a'), 'rendered smooth cement painted orange'],
    ['render-green', 'Pale green render', OUT, '#bac5b1', render('#bcc8b2'), 'rendered smooth cement painted sage'],
    ['render-blue', 'Pale blue render', OUT, '#b1c2cb', render('#b3c5cf'), 'rendered smooth cement painted seaside'],
    ['render-grey', 'Grey render', OUT, '#b4b6b6', render('#b6b8b8'), 'rendered smooth cement'],
    ['render-charcoal', 'Dark grey render', OUT, '#5f6367', render('#5e6266', 0.18), 'rendered smooth cement charcoal anthracite modern'],
    ['pebbledash', 'Pebbledash', OUT, '#b0a28b', dash('#b5a78f', '#d9cfbb', '#8f7f69', '#c4a98a', '#e8e0cf', '#75695b', '#b98f6d', '#a59880'), 'stones render council house pebble dash'],
    ['pebbledash-white', 'Pebbledash, painted white', OUT, '#e0ddd3', dash('#e6e3da', '#f3f1ea', '#dcd8cd', '#eae7df', '#cfcabd'), 'stones render roughcast masonry paint'],
    ['pebbledash-spar', 'Pebbledash, white and grey', OUT, '#b1b1ad', dash('#b7b5ae', '#eeedea', '#d5d4d0', '#8b8c8c', '#5f6163', '#dedcd6', '#a5a4a0'), 'spar dash chippings render scotland'],
    ['roughcast', 'Roughcast, white', OUT, '#e9e6de', over('#ebe8df', 0.9, 0.9, cloud('#b3ae9f', 0.014, 0.35), cloud('#ffffff', 0.02, 0.5), specks(2600, 0.008, 0.018, 0.4, '#f8f6f0', '#d3cec1', '#f1eee6')), 'harling render lumpy cottage wet dash'],
    ['plaster-bare', 'Bare plaster, pink', ['inside', 'ceiling'], '#d8b09b', layers(3, 3, cloud('#c4937c', 0.75, 0.42), cloud('#e8cbb9', 0.3, 0.42), cloud('#c99b85', 0.05, 0.12)), 'fresh skim skimmed new unpainted wet plastered'],
    ['plaster-lime', 'Old lime plaster', ['inside', 'ceiling', 'outside'], '#e2d9c7', layers(2.4, 2.4, cloud('#cdbfa7', 0.6, 0.35), cloud('#f3eee2', 0.2, 0.45), cloud('#c9baa0', 0.03, 0.3), specks(500, 0.004, 0.009, 0.3, '#a8977a', '#fbf8f0')), 'cottage rough cream uneven'],
    ['plaster-polished', 'Polished plaster, grey', ['inside'], '#b9b7b2', layers(3, 3, cloud('#9c9993', 0.75, 0.42), cloud('#d3d1cc', 0.2, 0.42), cloud('#a19e98', 0.06, 0.2)), 'venetian microcement concrete effect feature wall'],
    ['render-timbered', 'Black timbers, white render', WALLS, '#ada8a0', over('#efebe1', 2.4, 2.4, cloud('#d6cfbf', 0.3, 0.3), stripes(0.8, 0.156, '#7d7668', 0.4, true), stripes(1.2, 0.156, '#7d7668', 0.4, true), stripes(1.2, 0.156, '#7d7668', 0.4), stripes(0.8, 0.14, '#2f2a26', 1, true), stripes(1.2, 0.14, '#2f2a26', 1, true), stripes(1.2, 0.14, '#2f2a26', 1)), 'tudor half timbered beams mock cottage'],
  ),
  ...group(
    'Stone',
    ['stone-ashlar', 'Smooth stone', OUT, '#ccbfa1', ashlar(0.6, 0.3, ['#d5c8aa', '#d2c4a6', '#d6c9ac', '#d0c2a3'], '#a99c80'), 'ashlar bath limestone blocks'],
    ['stone-limestone', 'Pale limestone', OUT, '#d7d3c7', ashlar(0.6, 0.3, ['#dfdbd0', '#e5e2d9', '#d8d4c7', '#dad5c6'], '#b7b2a4'), 'ashlar portland white blocks town hall'],
    ['stone-sandstone', 'Red sandstone', OUT, '#a26a52', ashlar(0.45, 0.225, ['#a96c52', '#b07259', '#a0644b', '#a5674d', '#ac735b'], '#7f5241', 0.28), 'ashlar blocks scottish tenement church'],
    ['stone-sandstone-buff', 'Golden sandstone', OUT, '#b89c70', ashlar(0.45, 0.225, ['#c5a777', '#c9ac7d', '#bc9d6b', '#c3a77c', '#bfa171'], '#96805a', 0.28), 'ashlar blocks york stone yellow brown terrace'],
    ['stone-granite', 'Granite blocks', OUT, '#898887', layers(2.7, 2.7, laid(0.45, 0.225, 0.008, '#6f6e6d', 'half', ['#949392', '#8e8d8c', '#8d8a87', '#999896'], 0.035, 0.45), cloud('#5f5f60', 0.012, 0.3), specks(6000, 0.005, 0.011, 0.55, '#3f3f41', '#cfccc6', '#b3aea7', '#6a6461')), 'grey aberdeen cornish speckled'],
    ['stone-rubble', 'Rough stone', OUT, '#a39a88', stones(0.32, 0.16, 0.018, '#8f8776', ['#b3aa97', '#bdb4a2', '#9c9280', '#8f8674', '#a89e8b', '#aaa392'], 0.4), 'rubble cottage field random grey'],
    ['stone-cotswold', 'Cotswold stone', OUT, '#c1ac82', stones(0.26, 0.1, 0.013, '#b7a37a', ['#cfb888', '#ccb78f', '#bfa572', '#c3aa77', '#c4b083', '#d3bf91'], 0.24, 0.045), 'rubble honey yellow limestone cottage'],
    ['stone-dry', 'Dry stone wall', OUT, '#7f796e', stones(0.28, 0.08, 0.012, '#35322c', ['#8f897b', '#7f7a6d', '#9b9587', '#857f72', '#a09a90', '#8b8675'], 0.4, 0.09), 'garden field farm walling no mortar grey'],
    ['stone-flint', 'Flint', OUT, '#8f8e89', stones(0.1, 0.075, 0.016, '#c9c3b4', ['#5a5e62', '#63676b', '#474b50', '#6b6f72', '#96958f', '#7c7e7e'], 0.3, 0.1), 'knapped cobbles norfolk sussex church'],
    ['stone-slate', 'Stacked slate', OUT, '#5c6066', stones(0.36, 0.045, 0.005, '#33363b', ['#626870', '#4b5057', '#555a62', '#5f6063', '#6d737b'], 0.25, 0.07), 'dark ledge stone fireplace split face'],
    ['stone-ledge', 'Stacked stone, honey', OUT, '#ad9576', stones(0.36, 0.045, 0.005, '#6d5940', ['#c4a982', '#a98f78', '#b3966e', '#a4875f', '#d1b993', '#bfa685'], 0.3, 0.06), 'ledge split face fireplace cladding panels'],
    ['stone-ledge-white', 'Stacked stone, white', OUT, '#ccc8c0', stones(0.36, 0.06, 0.007, '#a29e95', ['#dedbd4', '#d2cec6', '#e8e6e0', '#c9c5bc', '#dcd6ca'], 0.22, 0.04), 'ledge quartz split face fireplace cladding panels'],
  ),
  ...group(
    'Boards',
    ['timber-lap', 'Weatherboard, white', WALLS, '#e7e5dd', lapped('#f0eee7'), 'cladding shiplap timber wooden upvc painted'],
    ['timber-lap-cream', 'Weatherboard, cream', WALLS, '#e3d9c2', lapped('#ece2ca'), 'cladding shiplap timber wooden upvc painted'],
    ['timber-lap-pale-grey', 'Weatherboard, pale grey', WALLS, '#c2c4c3', lapped('#c9cccb'), 'cladding shiplap timber wooden fibre cement painted'],
    ['timber-lap-grey', 'Weatherboard, slate grey', WALLS, '#767d81', lapped('#7a8186'), 'cladding shiplap timber wooden fibre cement painted'],
    ['timber-lap-anthracite', 'Weatherboard, anthracite', WALLS, '#404548', lapped('#42484c'), 'cladding shiplap timber wooden fibre cement painted dark grey charcoal'],
    ['timber-lap-sage', 'Weatherboard, sage green', WALLS, '#9ca68f', lapped('#a1ac95'), 'cladding shiplap timber wooden fibre cement painted'],
    ['timber-lap-green', 'Weatherboard, dark green', WALLS, '#3e5143', lapped('#405647'), 'cladding shiplap timber wooden painted shed barn'],
    ['timber-lap-blue', 'Weatherboard, pale blue', WALLS, '#a5b9c3', lapped('#abc0cb'), 'cladding shiplap timber wooden painted seaside beach hut'],
    ['timber-lap-navy', 'Weatherboard, navy', WALLS, '#364359', lapped('#37465f'), 'cladding shiplap timber wooden painted dark blue'],
    ['timber-lap-red', 'Weatherboard, barn red', WALLS, '#7c3c33', lapped('#803d34'), 'cladding shiplap timber wooden painted swedish'],
    ['timber-black', 'Black featheredge boards', OUT, '#35322e', { kind: 'boards', w: 0.15, long: 3, gap: 0.004, gaps: '#191817', tones: ['#33312f', '#2f2d2b', '#363431'], grain: 0.7, lap: true }, 'cladding barn weatherboard timber wooden feather edge'],
    ['timber-shed', 'Shed boards', OUT, '#ad7c4d', { kind: 'boards', w: 0.13, long: 2.4, gap: 0.004, gaps: '#5c391d', tones: ['#b57e4a', '#ae7845', '#ba8450'], grain: 0.8, lap: true }, 'cladding shiplap overlap treated timber wooden fence orange'],
    ['timber-log', 'Log boards', WALLS, '#a67f55', layers(2.4, 1.2, laid(2.4, 0.12, 0, '#4d3220', 'random', ['#bd9160', '#b28655', '#c69c6c'], 0.05, 0), stripes(0.12, 0.1, '#f2d6ac', 0.12), stripes(0.12, 0.075, '#4d3220', 0.1), stripes(0.12, 0.05, '#4d3220', 0.1), stripes(0.12, 0.03, '#4d3220', 0.16), stripes(0.12, 0.012, '#2c1b10', 0.4), grain('#7d5632', 0.012, 0.35)), 'cabin lodge cladding timber wooden round half'],
    ['timber-cedar', 'Cedar boards', OUT, '#a67550', upright(3, 0.14, ['#b37a50', '#a06a43', '#96613d', '#bd875c', '#a8744c'], 0.006, '#4b2f1d'), 'cladding timber wooden vertical upright'],
    ['timber-larch', 'Larch boards', OUT, '#b7875a', cladding(0.14, ['#c8925e', '#d29f6d', '#ba8350', '#b17a49'], 0.006, '#5b3b22'), 'cladding timber wooden siberian orange new'],
    ['timber-larch-grey', 'Weathered larch boards', OUT, '#948d84', cladding(0.14, ['#9d9890', '#8f8a82', '#a19788', '#a8a39a', '#949087'], 0.006, '#46423d', 0.5, 0.04), 'cladding timber wooden silver grey old'],
    ['timber-oak', 'Oak featheredge boards', OUT, '#9b8363', { kind: 'boards', w: 0.17, long: 2.4, gap: 0.004, gaps: '#4c3b27', tones: ['#a98e6a', '#a28863', '#af9571', '#9d8566'], grain: 0.9, lap: true }, 'cladding barn garage timber wooden waney feather edge'],
    ['timber-burnt', 'Burnt timber boards', WALLS, '#2c2b2d', layers(1.4, 3, laid(0.14, 3, 0.009, '#0b0b0c', 'stack', ['#302f31', '#373638', '#2c2b2d', '#28272a'], 0.05, 0.5), grain('#0f0f10', 0.008, 0.5), grain('#646267', 0.012, 0.3)), 'charred black cladding wooden japanese'],
    ['timber-slats', 'Cedar slats, level', OUT, '#825839', battens(['#ad754b', '#9f6841', '#94603b', '#b98358']), 'horizontal battens screen fence timber wooden larch cladding'],
    ['timber-slats-up', 'Cedar slats, upright', OUT, '#815739', battens(['#ad754b', '#94603b', '#b98358', '#9f6841'], true), 'vertical battens screen fence timber wooden larch cladding'],
    ['timber-fence', 'Fence boards', ['ground', 'outside', 'inside'], '#998165', upright(1.8, 0.125, ['#a98d6b', '#a38a6d', '#9a7f5e', '#8f7556', '#b39877'], 0.008, '#3f3122', 0.5, 0.08), 'closeboard featheredge panel garden timber wooden rough sawn treated'],
    ['timber-composite', 'Composite boards, grey', OUT, '#6b6d70', cladding(0.16, ['#6f7275', '#6c6f72'], 0.006, '#3a3c3e', 0.22, 0.01), 'cladding decking plank anthracite'],
    ['panel-boards', 'Panelled boards', ['inside', 'ceiling'], '#dde1da', { kind: 'boards', w: 0.1, up: true, gap: 0.004, gaps: '#b9beb5', tones: ['#e1e5de'] }, 'tongue and groove matchboard panelling wainscot t&g'],
  ),
  ...group(
    'Metal',
    ['metal-box', 'Box profile sheet, grey', ['outside', 'inside', 'roof', 'ceiling'], '#7b8795', sheet(0.2, 0.06, 'box'), 'steel cladding warehouse unit industrial blue'],
    ['metal-box-pale', 'Box profile sheet, pale grey', ['outside', 'inside', 'roof', 'ceiling'], '#aab0b2', sheet(0.2, 0.06, 'box'), 'steel cladding warehouse unit industrial'],
    ['metal-box-dark', 'Box profile sheet, dark grey', ['outside', 'roof'], '#4a5056', sheet(0.2, 0.06, 'box'), 'steel cladding warehouse unit industrial anthracite'],
    ['metal-box-white', 'Box profile sheet, white', ['inside', 'ceiling', 'outside'], '#e4e7e6', sheet(0.2, 0.06, 'box', 0.45), 'steel liner cladding warehouse unit industrial'],
    ['metal-green', 'Box profile sheet, green', ['outside', 'roof'], '#4d6350', sheet(0.2, 0.06, 'box'), 'steel cladding barn farm shed'],
    ['metal-box-olive', 'Box profile sheet, olive', ['outside', 'roof'], '#6b6d53', sheet(0.2, 0.06, 'box'), 'steel cladding barn farm shed green'],
    ['metal-box-blue', 'Box profile sheet, blue', ['outside', 'roof'], '#39597d', sheet(0.2, 0.06, 'box'), 'steel cladding warehouse unit industrial'],
    ['metal-box-brown', 'Box profile sheet, brown', ['outside', 'roof'], '#54423a', sheet(0.2, 0.06, 'box'), 'steel cladding barn farm shed'],
    ['metal-box-red', 'Box profile sheet, dark red', ['roof', 'outside'], '#7a4036', sheet(0.2, 0.06, 'box'), 'steel cladding barn farm terracotta'],
    ['metal-box-black', 'Box profile sheet, black', ['outside', 'roof'], '#2f3134', sheet(0.2, 0.06, 'box', 0.7), 'steel cladding barn modern'],
    ['metal-corrugated', 'Corrugated sheet', ['outside', 'roof', 'inside', 'ground'], '#9aa1a6', sheet(0.076, 0.076, 'roll', 0.8), 'iron tin steel wriggly barn shed galvanised'],
    ['metal-corrugated-black', 'Corrugated sheet, black', ['outside', 'roof'], '#36393c', sheet(0.076, 0.076, 'roll', 0.6), 'iron tin steel wriggly barn shed painted'],
    ['metal-corrugated-rust', 'Corrugated sheet, rusty', ['outside', 'roof', 'inside', 'ground'], '#906447', layers(1.52, 2.4, ...steps(0.076, true, '#a7744f', '#bb8259', '#a0704c', '#77503a', '#694430'), cloud('#6a3b26', 0.18, 0.25), cloud('#a9a7a2', 0.5, 0.16), stripes(2.4, 0.0188, '#3d2417', 0.55)), 'iron tin steel wriggly barn shed old'],
    ['metal-seam', 'Standing seam, dark', ['outside', 'roof'], '#43484d', sheet(0.45, 0.025, 'seam'), 'zinc steel cladding anthracite modern'],
    ['metal-seam-zinc', 'Standing seam, zinc', ['roof', 'outside'], '#969da2', layers(1.8, 2.4, cloud('#7f868b', 0.5, 0.14), grain('#aab1b5', 0.006, 0.25, true), stripes(0.45, 0.046, '#6f767b', 0.55, true), stripes(0.45, 0.034, '#3f4549', 0.75, true), stripes(0.45, 0.02, '#c9d0d4', 1, true)), 'metal cladding pale grey modern'],
    ['metal-seam-red', 'Standing seam, red', ['roof', 'outside'], '#83403a', sheet(0.45, 0.025, 'seam'), 'steel metal cladding modern barn'],
    ['metal-panel', 'Flat panels, white', ['outside', 'inside', 'ceiling'], '#e5e8eb', sheets('#e6e9ec', 1, 3, '#9da5ad'), 'composite insulated cold store hygienic cladding metal'],
    ['metal-panel-dark', 'Flat panels, dark grey', ['outside', 'inside'], '#494f55', sheets('#4a5056', 1, 3, '#23272b'), 'composite insulated cladding metal anthracite office shop'],
    ['metal-planks', 'Metal planks, grey', WALLS, '#6e757b', { kind: 'boards', w: 0.3, long: 4, gap: 0.012, gaps: '#343a3f', tones: ['#71797f'] }, 'aluminium steel cladding horizontal fascia'],
    ['metal-brushed', 'Brushed aluminium', ['inside', 'outside'], '#b3b7ba', layers(1.2, 1.2, grain('#e2e5e7', 0.003, 0.5), grain('#868b8f', 0.004, 0.45), cloud('#cfd3d6', 0.4, 0.25)), 'silver metal lift shop'],
    ['metal-rusted', 'Rusted steel panels', OUT, '#8c5334', layers(3, 2, laid(1, 2, 0.008, '#3d2116', 'stack', ['#945a39', '#8e5535', '#99603d'], 0.02, 0.2), cloud('#5f3220', 0.6, 0.2), cloud('#6b3b25', 0.09, 0.22), cloud('#b9744a', 0.06, 0.3), specks(4000, 0.004, 0.012, 0.3, '#59301f', '#c5814f')), 'weathering orange brown modern'],
    ['metal-chequer', 'Chequer plate', ['floor', 'ground', 'inside'], '#a0a5a8', layers(0.48, 0.48, laid(0.06, 0.012, 0.0055, '#878d91', 'basket', ['#c9ced1'], 0, 1), cloud('#7d8387', 0.1, 0.2)), 'tread five bar steel aluminium ramp lorry van checker'],
    ['metal-raised', 'Raised access floor, steel', ['floor'], '#a3a7a9', layers(1.2, 1.2, laid(0.6, 0.6, 0.003, '#4f5356', 'stack', ['#a7abad', '#a1a5a7'], 0.01, 0.4), cloud('#c6cacc', 0.02, 0.3), cloud('#868b8e', 0.3, 0.15)), 'computer room data centre office void pedestal 600 galvanised'],
    ['metal-grating', 'Open steel grating', ['floor', 'ground'], '#4e5256', layers(0.4, 0.4, stripes(0.04, 0.04, '#2b2e31', 1, true), stripes(0.1, 0.007, '#8d9398', 1), stripes(0.04, 0.0115, '#6e747a', 1, true), stripes(0.04, 0.006, '#b4babf', 1, true)), 'walkway platform mesh flooring galvanised plant'],
  ),
  ...group(
    'Roofing',
    ['roof-clay', 'Clay tiles, red', TILED, '#96523d', plain(['#a9583f', '#a05039', '#b0614a', '#984b36', '#a45640']), 'plain hung small old'],
    ['roof-clay-orange', 'Clay tiles, orange', TILED, '#a66645', plain(['#bd7149', '#c27a51', '#ae6540', '#b56b44']), 'plain hung small new'],
    ['roof-clay-brown', 'Clay tiles, brown', TILED, '#70513f', plain(['#7a5541', '#805c48', '#725040', '#6d4a39']), 'plain hung small'],
    ['roof-clay-old', 'Old clay tiles, mixed', TILED, '#815a47', plain(['#96583f', '#8a6a50', '#7d5140', '#8b5a44', '#7d6150', '#9d654a'], 0.08, 0.165, 0.1, 0.4), 'plain hung small weathered reclaimed cottage moss'],
    ['roof-slate', 'Slates', TILED, '#575c63', plain(['#5a6068', '#535960', '#575d65', '#60666f'], 0.04, 0.25, 0.2), 'welsh tile blue grey natural'],
    ['roof-slate-purple', 'Slates, purple', TILED, '#665c66', plain(['#6b626e', '#625a66', '#726975', '#665d6a'], 0.04, 0.25, 0.2), 'welsh heather tile plum natural'],
    ['roof-slate-made', 'Man-made slates', TILED, '#4a4c50', plain(['#4b4f54', '#484c51'], 0.015, 0.3, 0.25, 0.08), 'fibre cement tile artificial dark grey'],
    ['roof-stone', 'Stone slates', TILED, '#9a8d79', plain(['#a6987f', '#9b8e76', '#ab9e86', '#958970', '#a19377'], 0.05, 0.3, 0.19, 0.26, 'random'), 'cotswold limestone tiles buff old cottage'],
    ['roof-tile-grey', 'Flat tiles, grey', TILED, '#5d5f63', plain(['#606468', '#5c6064'], 0.015, 0.3, 0.34, 0.12), 'concrete interlocking slate modern'],
    ['roof-tile-brown', 'Flat tiles, brown', TILED, '#655147', plain(['#6b564b', '#665147'], 0.02, 0.3, 0.34, 0.12), 'concrete interlocking modern'],
    ['roof-roman', 'Roll tiles, brown', TILED, '#715649', rolled('#80604f', 0.165, 0.34), 'double roman concrete interlocking estate house'],
    ['roof-roman-red', 'Roll tiles, red', TILED, '#894f3d', rolled('#9d5741', 0.165, 0.34), 'double roman concrete interlocking estate house'],
    ['roof-pantile', 'Pantiles, orange', TILED, '#a16342', rolled('#bb7047', 0.2, 0.3), 'clay wavy spanish curved norfolk'],
    ['roof-metal-tile', 'Metal tile sheets', TILED, '#494d51', rolled('#50555a', 0.18, 0.36), 'steel effect garden room lightweight dark grey'],
    ['roof-shingle', 'Cedar shingles', TILED, '#8f6f4f', shingles(['#ac855d', '#a88a69', '#96714d', '#a37d57', '#b8926b']), 'wooden shakes tiles timber hung'],
    ['roof-shingle-grey', 'Old cedar shingles', TILED, '#7b746c', shingles(['#928e87', '#968d80', '#9f9a92', '#807b74', '#8a857e']), 'wooden shakes tiles timber weathered silver'],
    ['roof-shingle-felt', 'Felt shingles', ['roof'], '#54575a', layers(2.664, 2.52, laid(0.333, 0.14, 0.007, '#26282b', 'half', ['#5a5d61', '#5e6165', '#55585c'], 0.03, 0.2), cloud('#2c2e31', 0.014, 0.4), cloud('#84878a', 0.016, 0.35), ...shade(0.14, 0.8)), 'bitumen tiles summerhouse shed gazebo grey'],
    ['roof-thatch', 'Thatch', ['roof'], '#917c59', over('#9c865f', 2.4, 2.4, cloud('#6f5a3a', 0.35, 0.3), grain('#54432b', 0.007, 0.5, true), grain('#dcc79c', 0.01, 0.45, true), cloud('#5f4c30', 0.02, 0.35), specks(6000, 0.006, 0.016, 0.5, '#e2d0a6', '#4f3f28', '#c2aa7c', '#6d5838')), 'straw reed cottage thatched'],
    ['roof-felt', 'Felt', ['roof'], '#4b4e52', grains(9000, 0.002, 0.005, '#575a5f', '#3f4246', '#6a6d71'), 'flat roof mineral shed bitumen black grey'],
    ['roof-felt-green', 'Green felt', ['roof'], '#4d5f4d', grains(9000, 0.002, 0.005, '#587059', '#3f4f40', '#6b8069'), 'flat roof mineral shed bitumen'],
    ['roof-chippings', 'Stone chippings', ['roof', 'ground'], '#b3b0a8', layers(0.9, 0.9, specks(6000, 0.008, 0.018, 1, '#c6c3bb', '#a5a29a', '#dad8d1', '#8f8c85', '#bdb6a8')), 'flat roof felt gravel white grey ballast'],
    ['roof-lead', 'Lead sheets', ['roof', 'outside'], '#8b9196', seamed('#8f959a', '#6f757b', '#aab0b4'), 'metal grey church bay dormer valley'],
    ['roof-copper', 'Copper sheets', ['roof', 'outside'], '#8a5a42', seamed('#92604a', '#5d3b2c', '#b97e5c'), 'metal brown new'],
    ['roof-copper-green', 'Old copper sheets, green', ['roof', 'outside'], '#7fa896', seamed('#83ad9b', '#5b8474', '#a9cbbb'), 'metal verdigris dome church'],
    ['roof-rubber', 'Rubber roof', ['roof'], '#35373a', layers(2.4, 2.4, cloud('#46484c', 0.8, 0.15), cloud('#2b2d30', 0.03, 0.25), stripes(2.4, 0.0375, '#26282b', 0.7)), 'flat black membrane garage extension epdm'],
    ['roof-fibreglass', 'Fibreglass roof', ['roof'], '#83888c', layers(2.4, 2.4, cloud('#777c80', 0.025, 0.35), cloud('#93989c', 0.8, 0.14)), 'flat grp grey garage extension dormer'],
    ['roof-single-ply', 'Single-ply roof, pale grey', ['roof'], '#c3c7c8', layers(2.1, 2.1, cloud('#b2b7b9', 0.5, 0.35), stripes(1.05, 0.05, '#aeb3b5', 0.6, true), stripes(1.05, 0.006, '#8c9294', 0.8, true)), 'flat plastic membrane office warehouse'],
    ['roof-cement', 'Corrugated cement sheets', ['roof', 'outside'], '#95948c', layers(1.46, 1.5, ...steps(0.146, true, '#9f9f97', '#a9a9a1', '#9b9a92', '#87867e', '#8d8c84'), cloud('#7b7b70', 0.3, 0.2), stripes(1.5, 0.0527, '#6d6c64', 0.14), stripes(1.5, 0.0117, '#504f49', 0.7)), 'fibre barn garage grey farm asbestos'],
    ['roof-sedum', 'Living roof', ['roof'], '#6e8146', layers(1, 1, specks(4200, 0.014, 0.04, 0.9, '#7d9a54', '#567238', '#8fab5e', '#49632f', '#688546'), specks(900, 0.01, 0.024, 0.85, '#a08a4e', '#96604c', '#b8a65e', '#c4c98a'), cloud('#3c5227', 0.12, 0.3)), 'green sedum plants eco'],
  ),
  ...group(
    'Glass',
    ['glass-clear', 'Glass', ['roof', 'outside', 'inside'], '#a8d3ee', { kind: 'plain' }, 'clear glazed conservatory lantern see through', 0.2],
    ['glass-blue', 'Blue tinted glass', ['roof', 'outside'], '#6f9fc0', { kind: 'plain' }, 'solar conservatory glazed see through', 0.35],
    ['glass-grey', 'Grey tinted glass', ['outside', 'roof', 'inside'], '#6c757c', { kind: 'plain' }, 'smoked privacy glazed office see through', 0.45],
    ['glass-bronze', 'Bronze tinted glass', ['outside', 'roof', 'inside'], '#8a6f55', { kind: 'plain' }, 'brown smoked glazed see through', 0.45],
    ['glass-green', 'Green tinted glass', ['outside', 'roof', 'inside'], '#8fb8a4', { kind: 'plain' }, 'glazed office shopfront see through', 0.35],
    ['glass-frosted', 'Frosted glass', ['inside', 'outside', 'roof'], '#dfe9ec', layers(0.6, 0.6, cloud('#f4f9fa', 0.01, 0.5), cloud('#cfdde1', 0.02, 0.25)), 'obscure etched satin privacy bathroom', 0.58],
    ['glass-reeded', 'Reeded glass', ['inside', 'outside'], '#cfdee3', layers(0.3, 0.3, ...steps(0.0125, true, '#d5e3e8', '#e6f0f3', '#cfdfe4', '#b2c6cd')), 'fluted ribbed obscure privacy screen', 0.5],
    ['glass-wired', 'Wired glass', ['inside', 'outside', 'roof'], '#abb9ba', over('#b7c5c6', 0.4, 0.4, stripes(0.0125, 0.0011, '#5c6769', 0.75, true), stripes(0.0125, 0.0011, '#5c6769', 0.75)), 'georgian fire door safety mesh', 0.42],
    ['glass-leaded', 'Leaded glass', ['outside', 'inside'], '#b0c5cc', layers(0.9, 1, laid(0.15, 0.2, 0.009, '#33373a', 'stack', ['#bfd6de', '#c8dee5', '#b6ced7'], 0.03, 0.2)), 'lattice cottage window lead squares', 0.45],
    ['glass-stained', 'Stained glass', ['outside', 'inside'], '#aaa9a4', layers(1.8, 1.8, laid(0.1, 0.15, 0.009, '#2b2e30', 'half', ['#d5dfd8', '#dcd8c0', '#cddcdc', '#e2d8b6', '#cfdcd2', '#d9dfd0', '#b9584b', '#5480a8'], 0.05, 0.15)), 'coloured leaded church porch pub', 0.55],
    ['glass-blocks', 'Glass blocks', ['inside', 'outside'], '#c3d5d8', layers(0.95, 0.95, laid(0.19, 0.19, 0.01, '#e8ecec', 'stack', ['#bcd1d5', '#c6d9dc', '#b3cad0'], 0.03, 0.9), cloud('#e6f1f3', 0.05, 0.5), cloud('#97b3ba', 0.08, 0.35)), 'bricks bathroom shower wall stairs', 0.55],
    ['poly', 'Polycarbonate', ['roof', 'outside'], '#dfe7e6', sheet(0.032, 0.006, 'seam', 0.25), 'plastic conservatory lean-to carport twin wall see through clear', 0.5],
    ['poly-opal', 'Polycarbonate, white', ['roof', 'outside'], '#eceeec', sheet(0.032, 0.006, 'seam', 0.2), 'plastic conservatory opal lean-to carport twin wall', 0.6],
    ['poly-bronze', 'Polycarbonate, bronze', ['roof', 'outside'], '#8e7459', sheet(0.032, 0.006, 'seam', 0.25), 'plastic conservatory lean-to carport twin wall brown see through', 0.55],
    ['poly-corrugated', 'Corrugated plastic, clear', ['roof', 'outside'], '#d0d8d6', sheet(0.076, 0.076, 'roll', 0.3), 'pvc sheet lean-to carport shed see through', 0.4],
  ),
  ...group(
    'Wood floors',
    ['floor-oak-light', 'Light oak boards', FLOOR, '#ccb38d', planks(1.8, 0.2, range('#ddc69f', '#c8aa7c')), 'engineered planks timber wooden'],
    ['floor-oak', 'Oak boards', FLOOR, '#b68f61', planks(1.8, 0.18, range('#b08552', '#cba270')), 'engineered planks timber wooden natural golden'],
    ['floor-oak-brown', 'Brown oak boards', FLOOR, '#8d6e52', planks(1.8, 0.2, range('#836346', '#9f7d5a')), 'engineered planks timber wooden smoked fumed'],
    ['floor-oak-dark', 'Dark oak boards', FLOOR, '#5d4939', planks(1.8, 0.18, range('#4d3a2b', '#69523e')), 'engineered planks timber wooden stained'],
    ['floor-oak-white', 'Whitewashed oak boards', FLOOR, '#d0c7b9', planks(1.8, 0.2, range('#d1c7b6', '#e5ddd0'), 0.35), 'engineered planks timber wooden limed pale scandinavian'],
    ['floor-oak-old', 'Old wide oak boards', FLOOR, '#806246', boards(2.4, 0.26, range('#7a5a3d', '#926e4b'), 0.005, '#2e1f14', 0.5, 0.05), 'cottage farmhouse reclaimed beams planks timber wooden'],
    ['floor-walnut', 'Walnut boards', FLOOR, '#6f503d', planks(1.2, 0.12, range('#5e3f2b', '#805b42'), 0.5, 0.06), 'dark planks timber wooden'],
    ['floor-pine', 'Pine boards', FLOOR, '#ca9f62', layers(2.4, 1.92, laid(2.4, 0.12, 0.003, '#7d5528', 'random', range('#cea05f', '#e0ba80'), 0.04, 0.25), grain('#a8743a', 0.012, 0.4), specks(37, 0.012, 0.028, 0.6, '#8a5526', '#74441c')), 'softwood planks timber wooden knots new'],
    ['floor-pine-old', 'Old pine boards', FLOOR, '#a67544', layers(2.4, 1.82, laid(2.4, 0.14, 0.005, '#3b2513', 'random', range('#a5713f', '#c29059'), 0.05, 0.3), grain('#744822', 0.012, 0.45), specks(32, 0.014, 0.03, 0.6, '#5c361a', '#6b4020')), 'stripped sanded victorian floorboards timber wooden knots bare'],
    ['floor-pine-dark', 'Dark stained boards', FLOOR, '#533b2a', layers(2.4, 1.82, laid(2.4, 0.14, 0.005, '#1c120c', 'random', range('#483123', '#604532'), 0.05, 0.3), grain('#2a1a11', 0.012, 0.5), grain('#8a6849', 0.02, 0.2)), 'pine victorian floorboards timber wooden varnished'],
    ['floor-white', 'Painted boards, white', FLOOR, '#e6e4dc', { kind: 'boards', w: 0.14, long: 3, gap: 0.004, gaps: '#a9a59b', tones: ['#e9e7e0'], grain: 0.12 }, 'floorboards timber wooden'],
    ['floor-painted-grey', 'Painted boards, grey', FLOOR, '#9da1a1', { kind: 'boards', w: 0.14, long: 3, gap: 0.004, gaps: '#5c6061', tones: ['#9fa3a3'], grain: 0.15 }, 'floorboards timber wooden'],
    ['floor-beech', 'Beech strips', FLOOR, '#cca87f', planks(0.6, 0.07, range('#cba275', '#e0bc92'), 0.25), 'office shop timber wooden pink'],
    ['floor-maple', 'Maple strips', FLOOR, '#d7bf96', planks(0.9, 0.06, range('#d6ba8b', '#ead4ac'), 0.22), 'sports hall gym basketball court pale timber wooden sprung dance'],
    ['floor-mahogany', 'Mahogany strips', FLOOR, '#754231', planks(0.6, 0.07, range('#672f20', '#884f39'), 0.4), 'red hardwood iroko jatoba timber wooden dark'],
    ['floor-teak', 'Teak strips, black lines', FLOOR, '#916741', layers(2.4, 1.8, laid(2.4, 0.06, 0.005, '#1d1b1a', 'random', range('#96673e', '#b08355'), 0.05, 0), grain('#6a4323', 0.01, 0.35)), 'yacht boat deck bathroom timber wooden'],
    ['floor-strip-oak', 'Three-strip oak laminate', FLOOR, '#bb9462', planks(0.42, 0.064, range('#b98d55', '#d3ab75'), 0.35), 'click flooring orange rented flat boards wooden'],
    ['floor-laminate', 'Grey laminate', FLOOR, '#9e978f', even(1.29, 0.19, range('#98918a', '#aca59c'), 0.002, '#5b564f', 0.45), 'oak vinyl plank lvt planks boards click flooring'],
    ['floor-herringbone', 'Oak herringbone', FLOOR, '#af8757', parquet(0.45, 0.09, 'herringbone', range('#ae834f', '#cda471'), 1.8), 'parquet blocks timber wooden zigzag'],
    ['floor-herringbone-light', 'Light oak herringbone', FLOOR, '#c7b08b', parquet(0.45, 0.09, 'herringbone', range('#c8ad82', '#e1cdab'), 1.8), 'parquet blocks timber wooden zigzag pale'],
    ['floor-herringbone-grey', 'Grey oak herringbone', FLOOR, '#999085', parquet(0.45, 0.09, 'herringbone', range('#958c81', '#b4aca1'), 1.8), 'parquet blocks timber wooden zigzag'],
    ['floor-herringbone-dark', 'Walnut herringbone', FLOOR, '#634532', parquet(0.45, 0.09, 'herringbone', range('#593c2a', '#7c5b43'), 1.8), 'parquet blocks timber wooden zigzag dark brown'],
    ['floor-parquet-old', 'Old parquet blocks', FLOOR, '#855535', parquet(0.28, 0.07, 'herringbone', range('#7c4c2d', '#a57047'), 1.68), 'herringbone zigzag school hall church victorian timber wooden reddish'],
    ['floor-basket', 'Parquet squares, oak', FLOOR, '#ac8353', parquet(0.3, 0.06, 'basket', range('#aa7d4a', '#caa06b'), 2.4), 'basket weave blocks timber wooden'],
    ['floor-finger', 'Mosaic parquet', FLOOR, '#a87b4a', parquet(0.12, 0.024, 'basket', range('#a67541', '#cb9a63'), 0.96), 'finger basket weave squares sixties flat timber wooden honey'],
    ['floor-plywood', 'Plywood sheets', ['floor', 'inside', 'ceiling'], '#d1b88d', layers(2.4, 2.4, laid(2.4, 1.2, 0.003, '#7f6a48', 'half', ['#d9c095', '#d3b98c'], 0.02, 0), grain('#b08f5e', 0.05, 0.4), grain('#eedcb9', 0.03, 0.35)), 'ply board birch workshop loft van bare'],
    ['floor-chipboard', 'Chipboard sheets', FLOOR, '#bfa478', layers(2.4, 1.2, laid(2.4, 0.6, 0.003, '#6f5b3c', 'half', ['#c8ad82', '#c1a67b'], 0.02, 0), cloud('#a78a5c', 0.012, 0.45), specks(5000, 0.004, 0.012, 0.35, '#e3cfa8', '#9a7b4e')), 'loft boards subfloor bare unfinished'],
    ['floor-strand', 'Strand board', ['floor', 'inside', 'outside', 'ground'], '#bd9b67', layers(1.8, 1.8, laid(0.12, 0.024, 0, '#8d6a3b', 'herringbone', range('#a57e4b', '#dab985'), 0.07, 0), specks(5800, 0.022, 0.05, 0.62, '#dcc08c', '#9d7a47', '#c8a468', '#b48d58', '#d2b17a', '#e6cf9e', '#a98350'), grain('#8a6636', 0.006, 0.2), specks(2600, 0.004, 0.012, 0.35, '#8f6c3c', '#e2c997')), 'osb sheets hoarding workshop chipboard flakes'],
  ),
  ...group(
    'Tiles',
    ['tile-metro', 'White metro tiles', WET, '#ebebe8', metro('#f2f2ef', '#bebeb9'), 'subway kitchen splashback bathroom ceramic brick'],
    ['tile-metro-dark-joints', 'White metro tiles, dark joints', WET, '#e6e6e4', metro('#f0f0ed', '#6b6d6f'), 'subway kitchen splashback bathroom ceramic brick grey grout'],
    ['tile-metro-cream', 'Cream metro tiles', WET, '#e7dfcc', metro('#ece3cf', '#cfc8b7'), 'subway kitchen splashback bathroom ceramic brick ivory'],
    ['tile-metro-grey', 'Grey metro tiles', WET, '#acb1b2', metro('#abb0b2', '#d3d5d4'), 'subway kitchen splashback bathroom ceramic brick'],
    ['tile-metro-black', 'Black metro tiles', WET, '#323437', metro('#2b2d30', '#6e7072'), 'subway kitchen splashback bathroom ceramic brick'],
    ['tile-metro-green', 'Bottle green metro tiles', WET, '#38594b', metro('#2d5142', '#a9aca3'), 'subway kitchen splashback bathroom ceramic brick dark pub'],
    ['tile-metro-sage', 'Sage metro tiles', WET, '#a7b39f', metro('#a5b39d', '#d9dbd3'), 'subway kitchen splashback bathroom ceramic brick green'],
    ['tile-metro-navy', 'Navy metro tiles', WET, '#35465f', metro('#2c3e5a', '#a7abb0'), 'subway kitchen splashback bathroom ceramic brick dark blue'],
    ['tile-metro-blue', 'Pale blue metro tiles', WET, '#b1c6cf', metro('#b0c8d2', '#dfe4e5'), 'subway kitchen splashback bathroom ceramic brick duck egg'],
    ['tile-metro-pink', 'Blush metro tiles', WET, '#dbbbb0', metro('#dfbdb1', '#e4ddd6'), 'subway kitchen splashback bathroom ceramic brick pink'],
    ['tile-stacked', 'White tiles, stacked', WET, '#ecece9', tiles(0.2, 0.1, '#f2f2ef', '#bebeb9'), 'metro subway grid kitchen splashback bathroom ceramic'],
    ['tile-long-white', 'Long thin tiles, white', WET, '#e7e6e3', tiles(0.3, 0.075, '#efeeea', '#c6c5bf', 'third', 0.012), 'kitchen splashback bathroom ceramic handmade'],
    ['tile-long-green', 'Long thin tiles, green', WET, '#517364', tiles(0.3, 0.075, '#48705f', '#a8aea6', 'third', 0.05), 'kitchen splashback bathroom ceramic handmade emerald'],
    ['tile-long-blue', 'Long thin tiles, blue', WET, '#4e6d83', tiles(0.3, 0.075, '#436882', '#aab2b6', 'third', 0.05), 'kitchen splashback bathroom ceramic handmade'],
    ['tile-long-clay', 'Long thin tiles, terracotta', WET, '#b27658', tiles(0.3, 0.075, '#ba7350', '#c9bcab', 'third', 0.05), 'kitchen splashback bathroom ceramic handmade orange zellige'],
    ['tile-finger', 'Finger tiles, white', WET, '#ddddd9', tiles(0.024, 0.144, '#eeeeea', '#b9b9b4', 'stack', 0.012), 'upright mosaic thin strips kitchen bathroom ceramic'],
    ['tile-finger-green', 'Finger tiles, green', WET, '#849c8c', tiles(0.024, 0.144, '#7d9c87', '#c3cbc3', 'stack', 0.05), 'upright mosaic thin strips kitchen bathroom ceramic sage'],
    ['tile-square-white', 'Small square tiles, white', WET, '#ebebe8', tiles(0.1, 0.1, '#f2f2ef', '#bfbfba'), 'kitchen splashback bathroom shower ceramic 100'],
    ['tile-square-cream', 'Handmade tiles, cream', WET, '#ddd4c0', tiles(0.1, 0.1, '#e8ddc7', '#cdc3b0', 'stack', 0.028, 0.004), 'rustic square farmhouse kitchen splashback ceramic zellige'],
    ['tile-square-blue', 'Handmade tiles, blue', WET, '#5c7c91', tiles(0.1, 0.1, '#507893', '#c0c6c8', 'stack', 0.065, 0.004), 'square kitchen splashback bathroom ceramic moroccan zellige'],
    ['tile-square-green', 'Handmade tiles, green', WET, '#61846f', tiles(0.1, 0.1, '#568268', '#c0c6bf', 'stack', 0.065, 0.004), 'square kitchen splashback bathroom ceramic moroccan zellige'],
    ['tile-bathroom-white', 'Square tiles, white', WET, '#ecece9', tiles(0.15, 0.15, '#f3f3f0', '#c2c2bd'), 'plain bathroom kitchen ceramic wall 150 old six inch'],
    ['tile-bathroom-blue', 'Square tiles, pale blue', WET, '#b5cbd3', tiles(0.15, 0.15, '#b5cdd6', '#e0e6e7'), 'bathroom kitchen ceramic wall fifties old'],
    ['tile-bathroom-pink', 'Square tiles, pink', WET, '#dfbfba', tiles(0.15, 0.15, '#e3c0bb', '#ece4e0'), 'bathroom kitchen ceramic wall fifties old'],
    ['tile-bathroom-avocado', 'Square tiles, avocado', WET, '#909569', tiles(0.15, 0.15, '#8d9363', '#c9caba'), 'bathroom kitchen ceramic wall seventies old green olive'],
    ['tile-bathroom-beige', 'Large wall tiles, beige', WET, '#dbcfbb', layers(1.6, 1.6, laid(0.4, 0.2, 0.003, '#b3a792', 'stack', ['#ddd1bd'], 0.008, 0.3), cloud('#c7b89d', 0.12, 0.22), cloud('#efe7d8', 0.07, 0.22)), 'bathroom kitchen ceramic cream stone look'],
    ['floor-mosaic', 'Mosaic, blue and green', ['inside', 'floor'], '#a0babd', small(['#96b7bb', '#6f979f', '#84a7ad', '#a6c4c7'], '#e4e8e7'), 'small bathroom shower wet room pool glass'],
    ['tile-mosaic-white', 'Mosaic, white', ['inside', 'floor'], '#dfdfdb', small(['#eeeeea', '#f3f3f0', '#e8e8e4'], '#c3c3be'), 'small bathroom shower wet room'],
    ['tile-mosaic-black', 'Mosaic, black', ['inside', 'floor'], '#444547', small(['#2e3033', '#27292c', '#3a3c3f'], '#77797b'), 'small bathroom shower wet room charcoal'],
    ['tile-mosaic-pool', 'Mosaic, swimming pool blue', ['inside', 'floor'], '#6fa5bf', small(['#3f8bb0', '#5a9fc0', '#2f7aa1', '#6fb0cb'], '#d5e2e6'), 'small bathroom shower wet room turquoise'],
    ['floor-tile-grey', 'Large grey tiles', ['floor', 'inside'], '#a7a9aa', slab('#a9abac', 0.6, 0.6, '#85878a'), 'porcelain ceramic bathroom kitchen 600'],
    ['floor-tile-white', 'Large white tiles', ['floor', 'inside'], '#e7e7e4', slab('#e9e9e6', 0.6, 0.6, '#bdbdb9'), 'porcelain ceramic bathroom kitchen gloss polished 600'],
    ['floor-tile-cream', 'Large cream tiles', ['floor', 'inside'], '#dcd2be', slab('#e0d6c1', 0.6, 0.6, '#b6ac98'), 'porcelain ceramic bathroom kitchen ivory beige 600'],
    ['floor-tile-dark', 'Large dark grey tiles', ['floor', 'inside'], '#54575a', slab('#54575a', 0.6, 0.6, '#7b7e80'), 'porcelain ceramic bathroom kitchen charcoal anthracite slate 600'],
    ['floor-tile-black', 'Large black tiles', ['floor', 'inside'], '#2f3032', slab('#2c2d2f', 0.6, 0.6, '#5a5b5d'), 'porcelain ceramic bathroom kitchen gloss polished 600'],
    ['floor-tile-stone', 'Stone effect tiles, beige', ['floor', 'inside', 'ground'], '#bdad95', slab('#c0af96', 0.6, 0.9, '#8d806c', 0.24), 'look porcelain ceramic large bathroom kitchen 900'],
    ['floor-tile-concrete', 'Concrete effect tiles', ['floor', 'inside', 'ground'], '#9e9d9a', slab('#a2a19e', 0.6, 1.2, '#6f6e6b', 0.26), 'look porcelain ceramic large bathroom kitchen grey 1200'],
    ['floor-tile-oak', 'Wood effect tiles, oak', ['floor', 'inside'], '#af8b64', even(1.2, 0.2, range('#aa8357', '#c09b71'), 0.003, '#8d7a63', 0.38), 'look porcelain ceramic planks bathroom kitchen timber'],
    ['floor-tile-ash', 'Wood effect tiles, grey', ['floor', 'inside'], '#a59d94', even(1.2, 0.2, range('#9d958c', '#b3aca3'), 0.003, '#7d776f', 0.38), 'look porcelain ceramic planks bathroom kitchen timber'],
    ['floor-terracotta', 'Terracotta tiles', ['floor'], '#b07459', fired(0.2, 0.008, '#a89c8c', range('#ab6445', '#c57f5f'), 0.32), 'clay red farmhouse mexican handmade'],
    ['floor-quarry', 'Quarry tiles, red', ['floor'], '#915341', fired(0.15, 0.007, '#8f8a82', range('#89432f', '#9a5340'), 0.22), 'clay old kitchen scullery pub porch dairy'],
    ['floor-quarry-black', 'Quarry tiles, black', ['floor'], '#464545', fired(0.15, 0.007, '#8f8a82', range('#343436', '#404042'), 0.2), 'clay old kitchen scullery pub porch'],
    ['floor-quarry-check', 'Quarry tiles, red and black', ['floor'], '#684840', { ...quarry(['#8e4634', '#353537']), turns: true }, 'clay old kitchen scullery hall porch chequered check'],
    ['floor-kitchen', 'Quarry tiles, brown', ['floor'], '#816151', fired(0.15, 0.007, '#7f776c', range('#7a5644', '#886552'), 0.2), 'clay catering commercial kitchen restaurant grip'],
    ['floor-check', 'Black and white tiles', ['floor'], '#8e8e8c', check(0.3, '#f0efea', '#2c2d2f'), 'chequered checkerboard hall ceramic chequerboard'],
    ['floor-check-small', 'Small black and white tiles', ['floor', 'ground'], '#8c8b87', check(0.1, '#e9e6dc', '#303133'), 'chequered checkerboard victorian hall path porch chequerboard'],
    ['floor-check-grey', 'Grey and white tiles', ['floor'], '#bfc1c0', check(0.3, '#ebebe7', '#979b9d', '#a5a6a4'), 'chequered checkerboard hall ceramic check chequerboard'],
    ['floor-check-green', 'Green and white tiles', ['floor'], '#a4b1a4', check(0.3, '#ebeae2', '#5d7a68', '#a3a79f'), 'chequered checkerboard hall ceramic check chequerboard'],
    ['floor-check-red', 'Red and cream tiles', ['floor'], '#b89281', check(0.3, '#e8dec7', '#8a463b', '#a4998a'), 'chequered checkerboard hall cafe diner ceramic check chequerboard'],
    ['floor-path', 'Victorian tiles, red, black and cream', ['floor', 'ground'], '#a4958a', geometric(0.075, '#e6e1d3', '#36373a', '#e6e1d3', '#8f4f3f'), 'geometric hall porch front path chequered patterned'],
    ['floor-pattern-blue', 'Victorian tiles, blue and white', ['floor', 'inside'], '#b1bdc0', geometric(0.1, '#ebe8dd', '#4c718c', '#ebe8dd', '#a9c0cb'), 'geometric patterned hall bathroom chequered encaustic'],
    ['floor-pattern-grey', 'Victorian tiles, grey and white', ['floor', 'inside'], '#b1b1ad', geometric(0.1, '#eceae4', '#54575a', '#eceae4', '#a3a6a7'), 'geometric patterned hall bathroom chequered black encaustic'],
    ['floor-basketweave', 'Basket weave tiles, white', ['floor', 'inside'], '#d4d5d3', layers(0.6, 0.6, laid(0.1, 0.05, 0.004, '#8c8e8f', 'basket', ['#e6e6e3', '#ececea', '#dededb'], 0.03, 0.35), cloud('#b9bbbd', 0.04, 0.35)), 'marble mosaic victorian bathroom small'],
    ['floor-herringbone-tile', 'Herringbone tiles, white', ['inside', 'floor'], '#e4e5e2', layers(0.8, 0.8, laid(0.2, 0.05, 0.003, '#a9aaa9', 'herringbone', ['#ebebe8', '#f0f0ed', '#e4e4e1'], 0.02, 0.5)), 'marble mosaic kitchen splashback bathroom zigzag'],
  ),
  ...group(
    'Marble and concrete',
    ['floor-marble', 'White marble', ['floor', 'inside'], '#ededec', over('#f1f1ef', 2.7, 2.7, veins('#8f959b', 1.35, 0.018, 0.6), cloud('#dadddf', 0.7, 0.55), veins('#a7abb0', 0.54, 0.006, 0.5)), 'carrara stone polished hotel bathroom grey veins'],
    ['floor-marble-tiles', 'White marble tiles', ['floor', 'inside'], '#e9e9e8', layers(2.4, 2.4, laid(0.6, 0.6, 0.003, '#b4b5b6', 'stack', ['#f0f0ee', '#efeeec', '#edeeed'], 0.006, 0.2), cloud('#d6d9db', 0.4, 0.5), veins('#8f949a', 0.8, 0.012, 0.5), veins('#a7abb0', 0.4, 0.004, 0.45)), 'carrara stone polished hotel bathroom grey veins'],
    ['floor-marble-gold', 'White marble, gold veins', ['floor', 'inside'], '#eeebe4', marble('#f2efe9', '#dedad2', '#b8935a', '#a19c94', 0.5), 'calacatta stone polished hotel bathroom'],
    ['floor-marble-cream', 'Cream marble', ['floor', 'inside'], '#e3d8c2', marble('#e8deca', '#d6c8ad', '#b2966a', '#f6f0e4', 0.55), 'crema stone polished hotel bathroom beige'],
    ['floor-marble-grey', 'Grey marble', ['floor', 'inside'], '#9ea1a5', marble('#a7a9ac', '#8c8f92', '#dfe1e2', '#76797c'), 'stone polished hotel bathroom'],
    ['floor-marble-black', 'Black marble', ['floor', 'inside'], '#2f3033', marble('#2a2b2e', '#3d3f43', '#d9d5cc', '#a5a39f'), 'nero stone polished hotel bathroom white veins'],
    ['floor-marble-green', 'Green marble', ['floor', 'inside'], '#446151', over('#456353', 2.7, 2.7, veins('#b3c8b7', 0.45, 0.008, 0.55), cloud('#5f806c', 0.24, 0.32), cloud('#25382e', 0.4, 0.28), veins('#dfe9e0', 0.9, 0.005, 0.5)), 'verde stone polished hotel bathroom'],
    ['floor-travertine', 'Travertine', ['floor', 'inside'], '#d1bfa0', layers(2.4, 2.4, laid(0.6, 0.4, 0.005, '#b3a385', 'half', ['#d8c8aa', '#dccdb1', '#d3c2a2'], 0.015, 0.2), cloud('#bba47d', 0.16, 0.35), cloud('#eadfc9', 0.05, 0.3), grain('#a88f68', 0.05, 0.16), specks(2600, 0.003, 0.011, 0.5, '#a48d68', '#94805a', '#eee5d2')), 'stone tiles bathroom beige cream holes'],
    ['floor-limestone', 'Limestone flags', ['floor', 'ground', 'inside'], '#cdc3ae', layers(2.7, 2.4, laid(0.9, 0.6, 0.005, '#a99f8a', 'half', ['#d1c7b2', '#c9bfa9', '#d8cfbc'], 0.02, 0.25), cloud('#b3a68c', 0.3, 0.4), cloud('#e2dac8', 0.09, 0.3), specks(1800, 0.003, 0.01, 0.25, '#94876c', '#efe9da')), 'flagstone stone farmhouse kitchen hall large tiles'],
    ['floor-slate', 'Slate tiles', ['floor', 'inside', 'ground'], '#565b5e', layers(2.4, 2.4, laid(0.6, 0.3, 0.005, '#8a8b89', 'half', ['#575b60', '#5d6266', '#51565b', '#595c5b', '#555b5e'], 0.045, 0.3), cloud('#363a3e', 0.14, 0.5), cloud('#74797b', 0.05, 0.35)), 'riven stone dark grey hall'],
    ['floor-slate-multi', 'Slate tiles, rusty', ['floor', 'inside', 'ground'], '#69635d', layers(2.4, 2.4, laid(0.4, 0.4, 0.006, '#8d8a84', 'stack', ['#64686a', '#5f6262', '#6b6d68', '#74675b'], 0.04, 0.3), cloud('#9a6a42', 0.2, 0.3), cloud('#454a4e', 0.08, 0.4)), 'riven stone multicolour brown orange indian kitchen hall'],
    ['floor-flagstone', 'Old stone flags', ['floor', 'ground'], '#8f8879', flags(0.9, 0.6, 0.012, '#5f594e', ['#968e80', '#8d8574', '#9e9688', '#908a7b'], 0.35), 'flagstone york farmhouse pub cellar cottage kitchen worn'],
    ['floor-granite', 'Granite floor, grey', ['floor', 'inside', 'ground'], '#919090', layers(1.2, 1.2, laid(0.6, 0.6, 0.002, '#6b6b6b', 'stack', ['#8f8f8f'], 0, 0.1), specks(6000, 0.004, 0.011, 0.7, '#c5c3bf', '#4a4b4d', '#a9a6a1', '#6c6b6a', '#dcdad6')), 'stone polished shop office lobby speckled tiles'],
    ['floor-granite-black', 'Granite floor, black', ['floor', 'inside'], '#393a3c', layers(0.9, 0.9, specks(5000, 0.003, 0.009, 0.6, '#3d3e41', '#1d1e20', '#56575b', '#2a2b2d', '#7b7c80')), 'stone polished shop office lobby'],
    ['floor-terrazzo', 'Terrazzo, white', ['floor', 'inside'], '#d7d2ca', terrazzo('#e2dfd8', '#b7b2a8', '#8c8b88', '#c9a989', '#f4f2ec', '#6e6d6b', '#a89d8d'), 'speckled chips polished cafe school station'],
    ['floor-terrazzo-grey', 'Terrazzo, grey', ['floor', 'inside'], '#9d9d9c', terrazzo('#9c9d9c', '#d3d2ce', '#6e7072', '#b9b7b1', '#4b4d4f', '#85878a', '#e6e4de'), 'speckled chips polished shop school station'],
    ['floor-terrazzo-pink', 'Terrazzo, pink', ['floor', 'inside'], '#d3b1a5', terrazzo('#dbb8ac', '#b5745f', '#f0e2da', '#8b8d8c', '#c89a86', '#6f4c40', '#e9cdbf'), 'speckled chips polished cafe bathroom'],
    ['floor-terrazzo-green', 'Terrazzo, green', ['floor', 'inside'], '#8fa290', terrazzo('#8fa593', '#d9ddd2', '#56705e', '#b5c3b4', '#3e4f45', '#c7b78f', '#73897a'), 'speckled chips polished cafe bathroom'],
    ['floor-concrete', 'Bare concrete', ['floor', 'inside', 'ceiling'], '#a19f98', layers(2.7, 2.7, cloud('#84827b', 0.45, 0.36), cloud('#b7b5ad', 0.1, 0.45), cloud('#8f8d86', 0.02, 0.35), specks(3600, 0.003, 0.012, 0.35, '#6f6d67', '#c9c7bf')), 'garage cellar basement rough grey slab'],
    ['floor-polished', 'Polished concrete', ['floor', 'inside'], '#a9a8a4', layers(2.4, 2.4, cloud('#8b8a86', 0.6, 0.55), cloud('#c6c5c1', 0.25, 0.5), cloud('#959490', 0.05, 0.25), specks(1600, 0.004, 0.012, 0.25, '#74736f', '#d2d1cd')), 'warehouse loft grey burnished floor'],
    ['floor-screed', 'Screed', FLOOR, '#b1aa9c', layers(2.7, 2.7, cloud('#9a9385', 0.45, 0.36), cloud('#c5bfb2', 0.12, 0.4), cloud('#a39c8e', 0.016, 0.4)), 'sand cement unfinished new build bare'],
    ['concrete-panels', 'Concrete panels', ['inside', 'outside', 'ceiling'], '#a5a4a0', layers(3.6, 3.6, laid(1.2, 1.2, 0.008, '#6f6e6a', 'stack', ['#aaa9a5', '#b0afab', '#a3a29e'], 0.02, 0.2), cloud('#8a8985', 0.35, 0.4), cloud('#c1c0bc', 0.12, 0.35), specks(900, 0.004, 0.014, 0.6, '#75746f', '#686762')), 'fair faced cast shuttered modern grey wall exposed'],
    ['concrete-boards', 'Board-marked concrete', ['inside', 'outside'], '#9e9c96', layers(3, 2.4, laid(3, 0.15, 0.004, '#74726c', 'random', ['#a3a19b', '#9f9d97', '#a8a6a0'], 0.025, 0.3), grain('#7d7b75', 0.012, 0.4), cloud('#b9b7b0', 0.2, 0.3), specks(900, 0.005, 0.014, 0.5, '#6d6b65')), 'cast shuttered brutalist modern grey wall exposed'],
    ['floor-epoxy', 'Painted floor, grey', FLOOR, '#8d9499', { kind: 'plain' }, 'epoxy resin paint garage factory workshop'],
    ['floor-epoxy-pale', 'Resin floor, pale grey', FLOOR, '#c5c9ca', { kind: 'plain' }, 'epoxy paint poured seamless showroom kitchen factory'],
    ['floor-epoxy-red', 'Painted floor, red', FLOOR, '#8c4236', { kind: 'plain' }, 'epoxy resin paint garage factory workshop'],
    ['floor-epoxy-green', 'Painted floor, green', FLOOR, '#4f7059', { kind: 'plain' }, 'epoxy resin paint factory workshop warehouse'],
    ['floor-flake', 'Resin floor, flecked grey', FLOOR, '#989b9d', layers(0.8, 0.8, specks(5500, 0.003, 0.009, 0.9, '#c9cbcb', '#6b6f73', '#eceded', '#4c5054', '#a5a8aa')), 'epoxy flake garage showroom paint chips'],
  ),
  ...group(
    'Carpet',
    ['carpet-cream', 'Cream carpet', FLOOR, '#d2c9b7', pile('#ded4c0'), 'twist pile fitted bedroom lounge ivory'],
    ['carpet-beige', 'Beige carpet', FLOOR, '#bcab94', pile('#c4b299'), 'twist pile fitted bedroom lounge hall fawn sand'],
    ['carpet-oatmeal', 'Oatmeal carpet, flecked', FLOOR, '#c0b39e', pile('#c9bca5', '#a08d70', '#e6dcc9', '#8d7b61'), 'berber wool loop fitted bedroom lounge'],
    ['carpet-brown', 'Brown carpet', FLOOR, '#6e5b4b', pile('#705b49'), 'twist pile fitted bedroom lounge chocolate'],
    ['carpet-silver', 'Pale grey carpet', FLOOR, '#b9b9b8', pile('#c0c1bf'), 'twist pile fitted bedroom lounge silver'],
    ['carpet-grey', 'Grey carpet', FLOOR, '#8a8c8d', pile('#8e9091'), 'twist pile fitted bedroom lounge stairs'],
    ['carpet-charcoal', 'Charcoal carpet', FLOOR, '#4f5054', pile('#4c4e52'), 'twist pile fitted bedroom office dark grey'],
    ['carpet-blue', 'Blue carpet', FLOOR, '#4e6077', pile('#4c6079'), 'twist pile fitted office contract bedroom'],
    ['carpet-navy', 'Navy carpet', FLOOR, '#343f53', pile('#303c52'), 'twist pile fitted hotel stairs dark blue'],
    ['carpet-green', 'Dark green carpet', FLOOR, '#425748', pile('#3f5645'), 'twist pile fitted bedroom lounge snooker bottle'],
    ['carpet-sage', 'Sage carpet', FLOOR, '#939c89', pile('#98a28d'), 'twist pile fitted bedroom lounge pale green'],
    ['carpet-red', 'Red carpet', FLOOR, '#8a3e39', pile('#8f3b36'), 'twist pile fitted hotel stairs theatre cinema'],
    ['carpet-burgundy', 'Burgundy carpet', FLOOR, '#5f343b', pile('#5f3037'), 'twist pile fitted hotel stairs church pub wine'],
    ['carpet-pink', 'Dusty pink carpet', FLOOR, '#bb9b93', pile('#c4a198'), 'twist pile fitted bedroom blush'],
    ['carpet-fleck-grey', 'Grey carpet, flecked', FLOOR, '#808386', pile('#7e8184', '#b9bcbe', '#4f5255', '#a2a5a8'), 'contract cord office school'],
    ['carpet-fleck-blue', 'Blue carpet, flecked', FLOOR, '#4e6076', pile('#475a72', '#8397b0', '#2c394c', '#6c8099'), 'contract cord office school'],
    ['carpet-stripe-grey', 'Striped carpet, greys', FLOOR, '#929494', striped('#a9abab', '#6f7274', '#c8c9c6', '#85888a', '#55585b', '#b5b6b4'), 'stairs hall landing runner modern'],
    ['carpet-stripe-blue', 'Striped carpet, blues', FLOOR, '#818f9b', striped('#c9cdcb', '#4a6079', '#8fa3b5', '#2f4058', '#b3bfc8', '#647b93'), 'stairs hall landing runner'],
    ['carpet-stripe-warm', 'Striped carpet, many colours', FLOOR, '#998269', striped('#d8c7a4', '#8f4a3c', '#c9983f', '#5d6b58', '#b87a55', '#4c5a6b'), 'stairs hall landing runner red mustard green blue'],
    ['carpet-tartan', 'Tartan carpet', FLOOR, '#4b3a34', over('#74403a', 0.8, 0.8, stripes(0.2, 0.09, '#2c4034', 0.55), stripes(0.2, 0.09, '#2c4034', 0.55, true), stripes(0.2, 0.045, '#1f2a3a', 0.55), stripes(0.2, 0.045, '#1f2a3a', 0.55, true), stripes(0.1, 0.004, '#d8b45a', 0.6), stripes(0.1, 0.004, '#d8b45a', 0.6, true), cloud('#1d1512', 0.01, 0.35)), 'plaid check hotel pub scottish red green'],
    ['carpet-tile-grey', 'Carpet tiles, grey', FLOOR, '#7d8082', squares('#7e8184'), 'office contract loop 500 quarter turned'],
    ['carpet-tile-dark', 'Carpet tiles, dark grey', FLOOR, '#4e5053', squares('#4c4e52'), 'office contract loop 500 quarter turned charcoal black'],
    ['carpet-tile-blue', 'Carpet tiles, blue', FLOOR, '#4a5d75', squares('#455b76'), 'office contract loop 500 quarter turned school'],
    ['carpet-tile-green', 'Carpet tiles, green', FLOOR, '#627564', squares('#5f7562'), 'office contract loop 500 quarter turned school'],
    ['carpet-cord', 'Brown cord carpet', FLOOR, '#73604c', layers(0.6, 0.6, laid(0.6, 0.6, 0, '#86715b', 'stack', ['#86715b'], 0, 0), stripes(0.012, 0.0055, '#3f3226', 0.75, true), cloud('#a58d73', 0.01, 0.35), cloud('#5a4838', 0.012, 0.3)), 'ribbed contract hardwearing cheap shed caravan'],
    ['carpet-sisal', 'Sisal', FLOOR, '#bba77e', layers(0.3, 0.3, weave('#8f7a52', 0.01, 0.6), grain('#e0cfa9', 0.004, 0.35), cloud('#a8925f', 0.05, 0.25)), 'natural woven carpet jute rug flooring'],
    ['carpet-seagrass', 'Seagrass', FLOOR, '#aba17d', over('#b3a883', 0.4, 0.4, weave('#7d7453', 0.02, 0.65), grain('#d6cca8', 0.003, 0.4), cloud('#97946a', 0.05, 0.14)), 'natural woven carpet rug flooring green'],
    ['carpet-coir', 'Coir matting', FLOOR, '#a17d4e', layers(0.6, 0.6, cloud('#6e5029', 0.01, 0.55), cloud('#c9a673', 0.013, 0.45), specks(2500, 0.002, 0.005, 0.6, '#d8b987', '#5a4020')), 'doormat entrance porch door mat well bristle'],
    ['carpet-mat', 'Ribbed entrance matting', FLOOR, '#56585b', layers(0.6, 0.6, stripes(0.03, 0.03, '#54565a', 1, true), cloud('#77797d', 0.01, 0.5), stripes(0.03, 0.007, '#1f2023', 0.85, true), stripes(0.03, 0.002, '#a9adb0', 0.8, true)), 'barrier door mat shop office lobby grey aluminium'],
  ),
  ...group(
    'Vinyl and rubber',
    ['vinyl-safety-grey', 'Safety floor, grey', FLOOR, '#898e92', sparkle('#8c9296'), 'non slip vinyl wet room shower kitchen hospital toilet anti'],
    ['vinyl-safety-blue', 'Safety floor, blue', FLOOR, '#5a7993', sparkle('#5b7b96'), 'non slip vinyl wet room shower kitchen hospital toilet anti'],
    ['vinyl-safety-green', 'Safety floor, green', FLOOR, '#7a9181', sparkle('#7b9583'), 'non slip vinyl wet room shower kitchen hospital toilet anti'],
    ['vinyl-white', 'White vinyl', FLOOR, '#e4e4e0', layers(0.8, 0.8, cloud('#d0d1ce', 0.02, 0.3), specks(1500, 0.002, 0.005, 0.35, '#b4b6b4', '#ffffff')), 'lino sheet clinic lab utility kitchen bathroom'],
    ['lino-green', 'Marbled lino, green', FLOOR, '#819a86', lino('#7f9a84'), 'linoleum sheet school hospital kitchen'],
    ['lino-blue', 'Marbled lino, blue', FLOOR, '#648096', lino('#5f7d96'), 'linoleum sheet school hospital kitchen'],
    ['lino-cream', 'Marbled lino, cream', FLOOR, '#cec2a8', lino('#d3c6a9'), 'linoleum sheet hospital kitchen beige'],
    ['lino-grey', 'Marbled lino, grey', FLOOR, '#8e8f8f', lino('#8d8f8f'), 'linoleum sheet school hospital kitchen'],
    ['floor-cork', 'Cork tiles', ['floor', 'inside'], '#b18554', layers(1.2, 1.2, laid(0.3, 0.3, 0.0015, '#7e5c37', 'half', ['#bd8f5d', '#bf9260'], 0.008, 0.1), cloud('#8d6438', 0.012, 0.5), specks(3500, 0.003, 0.012, 0.4, '#d9b283', '#7d5730', '#a77a49')), 'natural warm brown'],
    ['rubber-studs', 'Studded rubber, black', FLOOR, '#2e2f30', studs('#2b2c2e'), 'coin round stud gym airport station ramp garage'],
    ['rubber-gym', 'Gym floor, black with flecks', FLOOR, '#333538', layers(0.8, 0.8, specks(2600, 0.003, 0.009, 0.8, '#6d7a8a', '#8f9294', '#4c5a6c', '#1b1c1e'), cloud('#1c1d1f', 0.01, 0.4)), 'rubber mats weights fitness speckled'],
    ['rubber-play-red', 'Playground rubber, red', ['ground', 'floor'], '#8a473d', pile('#8a4338', '#7d3b31', '#a55a4b'), 'wet pour soft safety surface school sports'],
    ['rubber-play-green', 'Playground rubber, green', ['ground', 'floor'], '#537754', pile('#4f7550', '#456a47', '#6b916a'), 'wet pour soft safety surface school sports'],
  ),
  ...group(
    'Ceilings',
    ['ceiling-grid', 'Suspended ceiling, square tiles', CEILING, '#e2e1dc', hung(0.6, 0.6), 'false grid office 600 modular white'],
    ['ceiling-grid-long', 'Suspended ceiling, long tiles', CEILING, '#e1e0db', hung(1.2, 0.6), 'false grid office 600 1200 modular white old'],
    ['ceiling-grid-black', 'Suspended ceiling, black tiles', CEILING, '#2b2c2e', layers(1.2, 1.2, laid(0.6, 0.6, 0.022, '#3a3b3e', 'stack', ['#2a2b2d', '#292a2c'], 0.01, 0.3), specks(2500, 0.003, 0.006, 0.4, '#1b1c1e', '#3c3d40')), 'false grid cinema restaurant bar 600 dark'],
    ['ceiling-metal', 'Suspended ceiling, metal tiles', CEILING, '#d2d5d7', layers(0.6, 0.6, laid(0.6, 0.6, 0.006, '#9fa4a7', 'stack', ['#d9dcdd'], 0, 0.6), stripes(0.02, 0.003, '#a3a8ab', 0.35), stripes(0.02, 0.003, '#a3a8ab', 0.35, true)), 'false grid kitchen clean room perforated silver 600'],
    ['ceiling-strips', 'Metal strip ceiling', ['ceiling', 'inside'], '#d2d6d8', { kind: 'ribs', every: 0.1, wide: 0.012, form: 'seam', deep: 0.45 }, 'linear planks aluminium bathroom shop white'],
    ['ceiling-cells', 'Open cell ceiling, black', CEILING, '#212225', layers(0.6, 0.6, stripes(0.1, 0.1, '#141517', 1), stripes(0.1, 0.018, '#2c2e31', 1), stripes(0.1, 0.018, '#2c2e31', 1, true), stripes(0.1, 0.008, '#4a4d51', 1), stripes(0.1, 0.008, '#4a4d51', 1, true)), 'egg crate suspended false grid shop restaurant bar'],
    ['ceiling-boards', 'White painted boards', ['ceiling', 'inside'], '#e9e8e3', { kind: 'boards', w: 0.1, gap: 0.005, gaps: '#b3b1aa', tones: ['#ebeae5'] }, 'tongue and groove matchboard porch cottage bathroom t&g'],
    ['ceiling-boards-pine', 'Pine boards, varnished', ['ceiling', 'inside'], '#b9864d', layers(2.4, 2.4, laid(2.4, 0.1, 0.005, '#6d4520', 'random', range('#b98348', '#d0a05f'), 0.035, 0.4), grain('#8c5a28', 0.012, 0.45), specks(50, 0.012, 0.026, 0.6, '#74441c', '#8a5526')), 'tongue and groove matchboard sauna cabin seventies orange wooden'],
    ['ceiling-beams', 'Oak beams, white plaster', CEILING, '#cabeaf', beams('#7d5a3a'), 'cottage joists timber old farmhouse barn wooden exposed'],
    ['ceiling-beams-black', 'Black beams, white plaster', CEILING, '#b8b4ab', beams('#2d2926'), 'cottage joists timber tudor old farmhouse pub exposed'],
    ['ceiling-joists', 'Open joists and boards', CEILING, '#806241', layers(2.4, 2.34, laid(2.4, 0.13, 0.004, '#2c1f13', 'random', range('#7c5e3e', '#8a6a47'), 0.03, 0.2), grain('#543a22', 0.012, 0.35), stripes(0.4, 0.085, '#2c1f13', 0.5, true), stripes(0.4, 0.05, '#b38f63', 1, true), stripes(0.4, 0.008, '#d2b083', 1, true)), 'floor above bare timber garage cellar unfinished wooden'],
    ['ceiling-stipple', 'Stippled ceiling', ['ceiling', 'inside'], '#e8e7e2', layers(0.6, 0.6, cloud('#c4c3bd', 0.012, 0.5), cloud('#ffffff', 0.015, 0.6)), 'textured coating old white swirl pattern artex'],
    ['ceiling-plasterboard', 'Bare plasterboard, taped', ['ceiling', 'inside'], '#c3c0b8', over('#bfbcb4', 2.4, 2.4, cloud('#b2afa7', 0.5, 0.35), stripes(1.2, 0.14, '#e0ddd5', 0.9, true), stripes(2.4, 0.14, '#e0ddd5', 0.9), specks(60, 0.02, 0.034, 0.9, '#e0ddd5')), 'drywall unfinished dry lined board joints filled'],
    ['ceiling-foil', 'Foil insulation board', ['ceiling', 'inside'], '#bec2c3', layers(2.4, 2.4, laid(2.4, 1.2, 0.004, '#7f8486', 'stack', ['#bcc0c1', '#b7bbbc'], 0.01, 0.1), cloud('#d8dbdc', 0.04, 0.3), cloud('#979c9e', 0.5, 0.15), stripes(1.2, 0.05, '#d9dcdd', 0.8)), 'silver garage loft basement taped pir'],
    ['ceiling-deck', 'Steel deck', CEILING, '#a7acaf', sheet(0.3, 0.13, 'box', 0.7), 'composite profiled soffit galvanised plant room car park under concrete'],
    ['ceiling-plank', 'Concrete planks', CEILING, '#b1afa9', over('#b1afa9', 2.4, 2.4, cloud('#918f88', 0.45, 0.25), cloud('#c9c7c1', 0.08, 0.25), specks(900, 0.004, 0.012, 0.35, '#7b7973'), stripes(1.2, 0.034, '#8b8983', 0.7), stripes(1.2, 0.014, '#5d5b56', 1), stripes(1.2, 0.0035, '#cfcdc7', 0.8)), 'precast hollow core beam soffit flat car park'],
  ),
  ...group(
    'Paving',
    ['tarmac', 'Tarmac', GROUND, '#4f5154', loose(0.006, 0.013, '#555658', '#494a4c', '#616264', '#404143', '#6d6e6f'), 'asphalt road drive car park blacktop'],
    ['tarmac-old', 'Tarmac, old and grey', GROUND, '#7a7a78', loose(0.006, 0.014, '#848481', '#757572', '#91908d', '#696967', '#9e9c98'), 'asphalt road drive car park worn'],
    ['tarmac-red', 'Tarmac, red', GROUND, '#78483f', loose(0.006, 0.013, '#8a5146', '#7b463c', '#965e52', '#6b3d35'), 'asphalt road drive cycle lane'],
    ['paving-block', 'Block paving, brindle', DRIVE, '#956f60', blockwork(['#a57966', '#996c5b', '#8f6757', '#a08072', '#ab8170'], 'herringbone'), 'drive driveway brick pavers herringbone red brown monoblock'],
    ['paving-block-red', 'Block paving, red', DRIVE, '#8d5041', blockwork(['#9b5646', '#914e40', '#a35e4d', '#8a493b'], 'herringbone'), 'drive driveway brick pavers herringbone monoblock'],
    ['paving-block-grey', 'Block paving, charcoal', DRIVE, '#575859', blockwork(['#606265', '#66686b', '#5a5c5f', '#55575a'], 'herringbone'), 'drive driveway brick pavers herringbone dark grey monoblock'],
    ['paving-block-silver', 'Block paving, pale grey', DRIVE, '#9a9892', blockwork(['#a9a8a3', '#a3a29d', '#b0afaa', '#9d9c97'], 'half'), 'drive driveway brick pavers stretcher silver'],
    ['paving-block-buff', 'Block paving, buff', DRIVE, '#a9906f', blockwork(['#b99f7a', '#ad936e', '#b3986f', '#c0a783'], 'basket'), 'drive driveway brick pavers basket weave sand yellow'],
    ['paving-brick', 'Brick path', DRIVE, '#8a5f4c', layers(2.58, 2.58, laid(0.215, 0.1075, 0.008, '#85796a', 'basket', ['#97614d', '#9c6651', '#8f5b47', '#8b5743'], 0.045, 0.4), cloud('#4d3a2c', 0.05, 0.24), cloud('#6f7350', 0.12, 0.12)), 'old pavers garden basket weave cottage patio'],
    ['paving-sandstone', 'Sandstone paving', ['ground'], '#c0b091', flags(0.6, 0.45, 0.01, '#a1947c', ['#c9b692', '#c5b69a', '#cdbc9a', '#c3af8a', '#c0af90'], 0.26), 'patio slabs flags indian stone buff'],
    ['paving-sandstone-grey', 'Grey sandstone paving', ['ground'], '#9e9d95', flags(0.6, 0.45, 0.01, '#7b7b76', ['#a0a19c', '#97998f', '#a5a59f', '#a29e95', '#9a9b95'], 0.26), 'patio slabs flags indian stone'],
    ['paving-york', 'York stone paving', ['ground', 'floor'], '#a89981', flags(0.9, 0.6, 0.01, '#77694f', ['#ac9c81', '#b5a68c', '#a4967f', '#a29175'], 0.42), 'patio slabs flags flagstone reclaimed old yorkstone'],
    ['paving-slab', 'Paving slabs, grey', ['ground'], '#a5a39e', slabs('#a7a59f', 0.6, 0.6), 'concrete patio path pavement council flags 600'],
    ['paving-slab-buff', 'Paving slabs, buff', ['ground'], '#b9a88d', slabs('#c1af90', 0.45, 0.45), 'concrete patio path garden riven 450 yellow'],
    ['paving-slab-large', 'Pavement slabs', ['ground'], '#999893', slabs('#9a9892', 0.9, 0.6), 'paving concrete street footpath old council flags 900 grey'],
    ['paving-limestone', 'Black limestone paving', ['ground'], '#4f5254', layers(2.4, 1.8, laid(0.6, 0.6, 0.008, '#85837c', 'half', ['#4f5254', '#575a5b', '#494c4e'], 0.03, 0.3), cloud('#34373a', 0.16, 0.45), cloud('#6c6f70', 0.07, 0.3)), 'patio slabs dark grey charcoal modern'],
    ['paving-porcelain', 'Porcelain paving, grey', ['ground'], '#a3a4a2', layers(2.7, 2.4, laid(0.9, 0.6, 0.005, '#6d6e6c', 'half', ['#a5a6a4', '#abaca9', '#9fa09e'], 0.012, 0.25), cloud('#838482', 0.25, 0.4), cloud('#bfc0bd', 0.08, 0.35)), 'patio slabs modern outdoor tiles 900'],
    ['paving-setts', 'Granite setts, grey', DRIVE, '#777572', setts(0.11, 0.11, ['#8f8f8d', '#928d87', '#838381', '#7a7a77', '#9a9997']), 'cobbles drive edging courtyard street square'],
    ['paving-setts-black', 'Basalt setts, black', DRIVE, '#4c4c4c', setts(0.11, 0.11, ['#55575a', '#5d5f62', '#4d4f52', '#46484b']), 'cobbles drive edging courtyard street square dark'],
    ['paving-setts-long', 'Street setts', DRIVE, '#716a63', setts(0.2, 0.12, ['#807a73', '#8b847c', '#6f6963', '#83796e', '#77716a']), 'cobbles road old mill mews courtyard granite'],
    ['paving-cobbles', 'Cobbles', ['ground'], '#7e766a', layers(2, 1.95, laid(0.1, 0.075, 0.018, '#5d574c', 'random', ['#9b9284', '#a08c78', '#8b857c', '#aca190', '#847e76'], 0.08, 1), cloud('#5d574c', 0.04, 0.3), cloud('#c9beab', 0.06, 0.25)), 'pebbles rounded stones street courtyard old'],
    ['paving-printed', 'Printed concrete', DRIVE, '#897766', layers(2.4, 2.4, laid(0.3, 0.2, 0.012, '#5b4c40', 'random', ['#93806e', '#87745f', '#8b7765', '#998674'], 0.03, 0.8), cloud('#66543f', 0.07, 0.4), cloud('#b3a290', 0.1, 0.3)), 'pattern imprinted stamped drive driveway cobble brown'],
    ['paving-concrete', 'Brushed concrete', ['ground', 'floor'], '#a5a39c', layers(1.8, 1.8, cloud('#8f8d86', 0.4, 0.4), grain('#c6c4bd', 0.008, 0.35), grain('#888680', 0.01, 0.35), stripes(1.8, 0.0141, '#6a6862', 0.65)), 'path drive garage base yard slab tamped'],
    ['paving-tactile', 'Tactile paving, buff', ['ground'], '#bea777', layers(0.8, 0.8, laid(0.0667, 0.0667, 0.036, '#bda574', 'stack', ['#ccb685'], 0, 1), stripes(0.4, 0.004, '#7f6d49', 0.9), stripes(0.4, 0.004, '#7f6d49', 0.9, true), cloud('#9f885a', 0.1, 0.25)), 'blister studs bumps crossing kerb street platform'],
    ['paving-deck', 'Decking, new softwood', ['ground', 'floor'], '#a28860', deck(['#bb9e6f', '#c6ab7e', '#a48858', '#ae9162'], '#3d3120', true), 'boards timber wood treated grooved garden patio'],
    ['paving-deck-old', 'Decking, weathered', ['ground', 'floor'], '#847c72', deck(['#9b9489', '#a8a196', '#857d72', '#8d867b'], '#36322c', true), 'boards timber wood silver grey grooved garden patio old'],
    ['paving-deck-hardwood', 'Decking, hardwood', ['ground', 'floor'], '#7f5237', deck(['#8f5d3f', '#86573b', '#7f5136', '#976545'], '#2a1a10'), 'boards timber wood red brown ipe balau garden patio smooth'],
    ['paving-deck-grey', 'Decking, grey composite', ['ground', 'floor'], '#6d6f71', deck(['#797c7f', '#73767a'], '#2b2d2f'), 'boards plastic garden patio modern balcony'],
    ['paving-deck-brown', 'Decking, brown composite', ['ground', 'floor'], '#675041', deck(['#735a4a', '#6c5445'], '#2a201a'), 'boards plastic garden patio modern balcony'],
    ['resin', 'Resin bound gravel, gold', ['ground'], '#aa9475', loose(0.005, 0.011, '#c9b391', '#b39b78', '#d8c6a8', '#a18a67', '#b58c62'), 'drive driveway path stones'],
    ['resin-grey', 'Resin bound gravel, grey', ['ground'], '#858584', loose(0.005, 0.011, '#9a9b9b', '#868889', '#b4b4b1', '#74777a', '#8f8780'), 'drive driveway path stones silver'],
    ['gravel-gold', 'Gravel, golden', ['ground'], '#b19264', loose(0.01, 0.024, '#c9a56d', '#b88f55', '#dabd8b', '#a67d48', '#cbb38a'), 'stones shingle drive path flint yellow'],
    ['gravel-grey', 'Gravel, grey', ['ground'], '#828385', loose(0.01, 0.024, '#93969a', '#7f8286', '#aaadaf', '#6c6f73', '#9b958e'), 'stones shingle granite chippings drive path'],
    ['gravel-white', 'Gravel, white', ['ground'], '#d7d5cd', layers(0.9, 0.9, specks(3200, 0.01, 0.024, 1, '#bdbab2', '#b2afa7', '#c9c6be'), specks(3400, 0.01, 0.024, 1, '#e4e2dc', '#dbd9d2', '#eeede8', '#d3d0c8', '#dedacf'), specks(700, 0.006, 0.01, 1, '#f4f3ef')), 'stones shingle marble chippings drive path grave'],
    ['gravel-red', 'Gravel, red', ['ground'], '#8c6254', loose(0.01, 0.024, '#a06a57', '#8c5746', '#b58270', '#744637', '#a98d80'), 'stones shingle granite chippings drive path pink'],
    ['gravel-pea', 'Pea shingle, mixed', ['ground'], '#9a876e', loose(0.008, 0.016, '#b49a75', '#8d7a63', '#cbb795', '#a0764e', '#7b7468', '#c9bfae'), 'gravel stones beach pebbles drive path brown'],
    ['gravel-pebbles', 'Pebbles', ['ground'], '#968f85', loose(0.03, 0.065, '#a59d92', '#8a8785', '#bdb5a8', '#76736f', '#b09a84', '#cdc7bb'), 'beach cobbles stones round garden border river'],
    ['gravel-slate', 'Slate chips, blue', ['ground'], '#535b65', loose(0.016, 0.042, '#5b6570', '#4d555f', '#6e7883', '#424951', '#656a70'), 'stones chippings garden border grey dark'],
    ['gravel-grid', 'Gravel in a grid', ['ground'], '#957f5d', layers(0.8, 0.8, ...gravel(0.01, 0.022, '#b99c70', '#a5865a', '#cdb58c', '#96794f'), stripes(0.08, 0.005, '#2b2c2d', 0.8), stripes(0.08, 0.005, '#2b2c2d', 0.8, true)), 'plastic stabiliser cells drive car park honeycomb'],
    ['gravel-track', 'Hardcore track', ['ground'], '#8e8375', loose(0.02, 0.055, '#a59b8b', '#8f8575', '#b8ae9d', '#7f766a', '#a08b74'), 'mot type 1 crushed stone rubble farm site road'],
    ['ground-bark', 'Bark chippings', ['ground'], '#5d412c', loose(0.014, 0.04, '#6b4a32', '#573b27', '#7f5b3e', '#432c1d', '#8d6b4b'), 'mulch wood chips garden border playground'],
    ['ground-soil', 'Soil', ['ground'], '#534131', layers(1, 1, cloud('#35281d', 0.05, 0.6), cloud('#6a5340', 0.025, 0.5), specks(3000, 0.004, 0.014, 0.6, '#5f4a38', '#38291d', '#77604a', '#8b7a66')), 'earth mud flower bed garden border dirt'],
    ['ground-sand', 'Sand', ['ground'], '#d4bd8f', layers(2.4, 2.4, cloud('#bda475', 0.16, 0.35), cloud('#e8d6ae', 0.05, 0.45), cloud('#b59b6b', 0.012, 0.35)), 'beach play pit building yellow'],
    ['ground-lawn', 'Grass', ['ground'], '#5e7a46', turf('#5f7f42'), 'lawn garden turf field green'],
    ['ground-lawn-striped', 'Mown grass, striped', ['ground'], '#566f41', layers(1.2, 1.2, ...blades('#628445'), stripes(1.2, 0.6, '#2f4a1e', 0.22, true)), 'lawn garden turf stripes cricket football pitch'],
    ['ground-lawn-dry', 'Dry grass', ['ground'], '#99905f', turf('#a3985f'), 'lawn garden summer yellow parched hay'],
    ['ground-meadow', 'Meadow', ['ground'], '#7b8355', layers(2.4, 2.4, ...blades('#6b8246'), cloud('#a39a5c', 0.2, 0.4), specks(1700, 0.008, 0.02, 0.95, '#f2efe2', '#e8c84c', '#c9628a', '#f2efe2', '#8a7bc0', '#d9d18f')), 'wild flowers long grass field orchard'],
    ['ground-turf', 'Artificial grass', ['ground', 'floor'], '#628c46', layers(1, 1, cloud('#2f5522', 0.01, 0.55), cloud('#8ab563', 0.013, 0.5), specks(3500, 0.003, 0.008, 0.5, '#a9bf74', '#3b652a', '#79a854')), 'fake plastic lawn astroturf balcony roof play'],
    ['ground-hedge', 'Clipped hedge', ['ground'], '#3a5831', over('#263a20', 1.2, 1.2, specks(2600, 0.016, 0.034, 0.9, '#2b4425', '#314b2a', '#24381e'), specks(3600, 0.012, 0.026, 0.9, '#3d5f33', '#48703d', '#385730', '#527c44', '#436738'), specks(800, 0.008, 0.016, 0.55, '#7da065', '#8fae72')), 'box privet yew green leaves garden boundary'],
    ['ground-hedge-copper', 'Copper beech hedge', ['ground'], '#563026', over('#331b17', 1.2, 1.2, specks(2200, 0.018, 0.036, 0.9, '#40221d', '#4a2821', '#381d19'), specks(3000, 0.014, 0.03, 0.9, '#5f3229', '#71402f', '#532a23', '#7d4b38', '#663629'), specks(700, 0.008, 0.018, 0.5, '#a06a4e', '#6f6b40')), 'purple brown red leaves garden boundary clipped'],
    ['ground-sports', 'Sports pitch, green', ['ground', 'floor'], '#4d7a4b', { kind: 'plain' }, 'tennis court netball hard acrylic playground'],
    ['ground-leaves', 'Fallen leaves', ['ground'], '#8a5f34', loose(0.025, 0.06, '#a06c39', '#8a5a30', '#b38243', '#6e4828', '#a2532f', '#8a7740'), 'autumn woodland forest'],
    ['ground-grass-grid', 'Grass in concrete pavers', ['ground'], '#889078', over('#5f7f42', 1.2, 1.08, ...blades('#5f7f42').slice(1), stripes(0.12, 0.045, '#a5a39b', 1), stripes(0.12, 0.045, '#a5a39b', 1, true), stripes(0.36, 0.006, '#6b6a63', 0.9), stripes(0.6, 0.006, '#6b6a63', 0.9, true), cloud('#7f7d74', 0.2, 0.25)), 'car park overflow drive blocks cells green'],
  ),
  ...paints(
    ['brilliant-white', 'Brilliant white', '#f7f8f6', 'ceiling pure plain'],
    ['soft-white', 'Soft white', '#efeeea', 'off-white chalk'],
    ['warm-white', 'Warm white', '#f5ede0', 'off-white'],
    ['magnolia', 'Magnolia', '#efdfcd', 'off-white rented flat'],
    ['cream', 'Cream', '#eee0b9', 'off-white ivory'],
    ['pale-grey', 'Palest grey', '#dfe0df', 'off-white'],
    ['light-grey', 'Light grey', '#cacccb', 'pale silver'],
    ['dove-grey', 'Dove grey', '#b0b3b3', 'light mid'],
    ['mid-grey', 'Mid grey', '#93979a', 'pebble'],
    ['slate-grey', 'Slate grey', '#697178', 'dark'],
    ['charcoal', 'Charcoal', '#43474c', 'anthracite dark grey'],
    ['stone', 'Stone', '#d0c8ba', 'greige pale grey beige'],
    ['warm-grey', 'Warm grey', '#b7b0a6', 'greige'],
    ['ice-blue', 'Ice blue', '#d6e5ec', 'pale'],
    ['pale-blue', 'Pale blue', '#b7cddc', 'light baby'],
    ['sky-blue', 'Sky blue', '#8cb3d0', 'light'],
    ['blue-grey', 'Blue grey', '#8a9ba6', 'mid dusty'],
    ['denim', 'Denim blue', '#5d7a98', 'mid'],
    ['royal-blue', 'Royal blue', '#2f4f8a', 'bright deep'],
    ['ink-blue', 'Ink blue', '#3a5167', 'dark grey'],
    ['navy', 'Navy', '#27354f', 'dark blue'],
    ['duck-egg', 'Duck egg', '#b6d0ca', 'blue green pale'],
    ['aqua', 'Aqua', '#83c2c1', 'turquoise blue green bathroom'],
    ['teal', 'Teal', '#2f6a70', 'blue green peacock dark'],
    ['mint', 'Mint', '#cfe4d2', 'pale green'],
    ['pale-sage', 'Pale sage', '#c4ccb8', 'light grey green'],
    ['sage', 'Sage green', '#99a88b', 'grey'],
    ['grey-green', 'Grey green', '#73806f', 'mid muted'],
    ['apple-green', 'Apple green', '#9dbb6c', 'bright lime'],
    ['olive', 'Olive green', '#797b50', 'khaki moss'],
    ['emerald', 'Emerald green', '#237a5c', 'bright jewel'],
    ['forest', 'Forest green', '#3e5a47', 'dark racing'],
    ['bottle-green', 'Bottle green', '#223b31', 'dark deep'],
    ['primrose', 'Primrose', '#f3e9ae', 'pale yellow lemon'],
    ['butter', 'Butter yellow', '#edd38b', 'pale soft'],
    ['sunny-yellow', 'Sunny yellow', '#e8c654', 'bright'],
    ['mustard', 'Mustard', '#c49733', 'yellow ochre'],
    ['burnt-orange', 'Burnt orange', '#c7672f', 'rust'],
    ['terracotta', 'Terracotta', '#b56f58', 'orange clay pink brown'],
    ['coral', 'Coral', '#e08c76', 'pink orange salmon peach'],
    ['shell-pink', 'Shell pink', '#f0d4ce', 'pale blush'],
    ['plaster-pink', 'Plaster pink', '#dbbba8', 'beige blush nude'],
    ['dusty-pink', 'Dusty pink', '#d0a5a0', 'rose blush'],
    ['rose', 'Rose pink', '#c57f83', 'mid'],
    ['bright-pink', 'Bright pink', '#d5659a', 'hot fuchsia girls bedroom'],
    ['bright-red', 'Bright red', '#b32a2b', 'post box scarlet front door'],
    ['brick-red', 'Brick red', '#97473a', 'rust brown'],
    ['deep-red', 'Deep red', '#772a2e', 'burgundy crimson wine dining room'],
    ['plum', 'Plum', '#5a3244', 'aubergine purple dark'],
    ['lilac', 'Lilac', '#cbc0d7', 'pale purple lavender'],
    ['heather', 'Heather', '#988bab', 'purple mauve'],
    ['purple', 'Purple', '#6d528e', 'violet bright bedroom'],
    ['oatmeal', 'Oatmeal', '#dbcbb0', 'beige cream'],
    ['pale-sand', 'Pale sand', '#d3bb90', 'beige yellow'],
    ['mushroom', 'Mushroom', '#ac9d8e', 'taupe grey brown'],
    ['milk-coffee', 'Milk coffee', '#a18a75', 'latte brown taupe'],
    ['chocolate', 'Chocolate brown', '#553f37', 'dark'],
    ['blue-black', 'Blue black', '#212a37', 'dark midnight navy'],
    ['soft-black', 'Soft black', '#2e2f31', 'dark off'],
    ['black', 'Black', '#161718', 'jet pure front door'],
  ),
  ...group(
    'Wallpaper',
    ['paper-stripe-narrow', 'Narrow striped wallpaper, blue', PAPER, '#ced6da', over('#ecebe5', 0.4, 0.4, stripes(0.04, 0.02, '#a9bccb', 1, true), cloud('#ffffff', 0.01, 0.14)), 'stripes bedroom hall regency'],
    ['paper-stripe-wide', 'Wide striped wallpaper, grey', PAPER, '#d9d9d8', over('#ebeae6', 0.8, 0.8, stripes(0.2, 0.1, '#c2c4c4', 1, true), cloud('#ffffff', 0.01, 0.14)), 'stripes bedroom hall regency'],
    ['paper-stripe-pink', 'Wide striped wallpaper, pink', PAPER, '#edd9d2', over('#f5ebe5', 0.8, 0.8, stripes(0.2, 0.1, '#e2c3ba', 1, true), cloud('#ffffff', 0.01, 0.14)), 'stripes bedroom nursery white'],
    ['paper-stripe-gold', 'Wide striped wallpaper, cream and gold', PAPER, '#e5d6b3', over('#efe6cf', 0.8, 0.8, stripes(0.16, 0.08, '#d9c491', 1, true), stripes(0.16, 0.004, '#b8995a', 1, true), cloud('#ffffff', 0.01, 0.14)), 'stripes regency dining room hotel'],
    ['paper-stripe-pairs', 'Paired striped wallpaper, navy', PAPER, '#d8d7d2', over('#ebe8df', 0.8, 0.8, stripes(0.1, 0.022, '#4a5a74', 1, true), stripes(0.1, 0.016, '#ebe8df', 1, true), stripes(0.1, 0.006, '#4a5a74', 1, true)), 'stripes thin double lines cream blue'],
    ['paper-ticking', 'Ticking stripe wallpaper', PAPER, '#ceccc4', over('#ebe6da', 0.6, 0.6, stripes(0.06, 0.026, '#7d8894', 1, true), stripes(0.06, 0.023, '#ebe6da', 1, true), stripes(0.06, 0.013, '#7d8894', 1, true), stripes(0.06, 0.003, '#ebe6da', 1, true), weave('#b6b0a2', 0.003, 0.3)), 'thin lines mattress blue grey cream cottage'],
    ['paper-check', 'Small check wallpaper, blue', PAPER, '#cad6db', over('#f1f1ec', 0.4, 0.4, stripes(0.04, 0.02, '#8fadc2', 0.45), stripes(0.04, 0.02, '#8fadc2', 0.45, true)), 'gingham squares kitchen nursery white'],
    ['paper-tartan', 'Tartan wallpaper, green', PAPER, '#3f4e49', over('#4d5f50', 0.6, 0.6, stripes(0.2, 0.08, '#22324a', 0.5), stripes(0.2, 0.08, '#22324a', 0.5, true), stripes(0.2, 0.03, '#1c2624', 0.5), stripes(0.2, 0.03, '#1c2624', 0.5, true), stripes(0.1, 0.003, '#c9b25d', 0.6), stripes(0.1, 0.003, '#c9b25d', 0.6, true)), 'plaid check squares pub study scottish blue'],
    ['paper-tweed', 'Tweed wallpaper, grey', PAPER, '#827f78', tweed('#8d8b85', '#5d5c58', '#c3c0b7', '#a48f6f'), 'woven wool cloth study pub'],
    ['paper-linen', 'Linen wallpaper, cream', PAPER, '#d3ccba', linen('#e3dac6'), 'woven cloth texture plain natural'],
    ['paper-linen-grey', 'Linen wallpaper, grey', PAPER, '#b1b1ad', linen('#bcbcb8'), 'woven cloth texture plain'],
    ['paper-linen-blue', 'Linen wallpaper, blue', PAPER, '#8093a2', linen('#8298a9'), 'woven cloth texture plain'],
    ['paper-grasscloth', 'Grasscloth wallpaper', PAPER, '#c5b38a', layers(0.9, 0.9, grain('#94804f', 0.005, 0.5), grain('#e8dcbb', 0.007, 0.45), stripes(0.9, 0.0025, '#a4906a', 0.4, true), cloud('#ab965f', 0.2, 0.2)), 'woven natural reed straw texture beige'],
    ['paper-clouded', 'Clouded wallpaper, grey', PAPER, '#c4c5c3', layers(3.2, 2.8, cloud('#a9abaa', 0.36, 0.22), cloud('#e0e0dd', 0.16, 0.3), cloud('#b3b5b4', 0.035, 0.2)), 'suede plaster effect mottled sponged plain'],
    ['paper-clouded-green', 'Clouded wallpaper, green', PAPER, '#8fa08e', layers(3.2, 2.8, cloud('#6f8371', 0.36, 0.24), cloud('#aebcab', 0.16, 0.3), cloud('#7b8f7c', 0.035, 0.2)), 'suede plaster effect mottled sponged plain sage'],
    ['paper-clouded-terracotta', 'Clouded wallpaper, terracotta', PAPER, '#c28e73', layers(3.2, 2.8, cloud('#a56c50', 0.36, 0.24), cloud('#dbb39c', 0.16, 0.3), cloud('#b07a5f', 0.035, 0.2)), 'suede plaster effect mottled sponged plain orange'],
    ['paper-wood', 'Wood wallpaper', PAPER, '#c9bead', layers(1.68, 3, laid(0.14, 3, 0, '#8c7f6c', 'stack', range('#c4b8a5', '#d8cec0'), 0.03, 0), grain('#917f66', 0.012, 0.4), grain('#eee8dd', 0.02, 0.3), stripes(0.14, 0.0035, '#857864', 0.8, true)), 'effect look planks boards timber pale grey driftwood'],
    ['paper-brick', 'White brick wallpaper', PAPER, '#dedad2', layers(1.8, 1.8, laid(0.225, 0.075, 0.01, '#c6c1b6', 'half', ['#e6e3dc', '#e3e0d8', '#e9e6e0'], 0.008, 0.45), cloud('#cdc8bd', 0.03, 0.25)), 'effect look painted feature wall loft'],
    ['paper-brick-red', 'Red brick wallpaper', PAPER, '#9f6450', facing(['#a65c45', '#98523d', '#b06a52', '#8b4a38'], '#bfae9b', 0.06), 'effect look feature wall loft exposed'],
    ['paper-woodchip', 'Woodchip wallpaper', ['inside', 'ceiling'], '#e8e6df', layers(0.6, 0.6, specks(1500, 0.003, 0.009, 0.45, '#bfbcb3'), specks(1500, 0.003, 0.009, 0.75, '#f6f5f0')), 'painted magnolia white bumpy old rented flat'],
  ),
  ...group(
    'Wall panels',
    ['panel-slat-oak', 'Oak slat panels', ['inside', 'ceiling'], '#7d6347', slats('#bd925f'), 'acoustic slatted wooden battens feature wall black gaps'],
    ['panel-slat-walnut', 'Walnut slat panels', ['inside', 'ceiling'], '#544132', slats('#74543b'), 'acoustic slatted wooden battens feature wall dark'],
    ['panel-slat-black', 'Black slat panels', ['inside', 'ceiling'], '#333131', slats('#38383a'), 'acoustic slatted wooden battens feature wall charcoal'],
    ['panel-slat-white', 'White slat panels', ['inside', 'ceiling'], '#c2bfb9', over('#e6e4de', 0.48, 1.2, stripes(0.04, 0.017, '#bdbab2', 1, true), stripes(0.04, 0.013, '#85827b', 1, true)), 'acoustic slatted wooden battens feature wall painted fluted'],
    ['panel-shaker-white', 'Shaker panels, white', WET, '#e6e4dd', shaker('#e9e7e1'), 'wainscot wall panelling hall bedroom painted mdf'],
    ['panel-shaker-grey', 'Shaker panels, grey', WET, '#a4a8a9', shaker('#a8acad'), 'wainscot wall panelling hall bedroom painted mdf'],
    ['panel-shaker-sage', 'Shaker panels, sage', WET, '#949f88', shaker('#98a38c'), 'wainscot wall panelling hall bedroom painted mdf green'],
    ['panel-shaker-navy', 'Shaker panels, navy', WET, '#354259', shaker('#37445c'), 'wainscot wall panelling hall bedroom painted mdf dark blue'],
    ['panel-shaker-green', 'Shaker panels, dark green', WET, '#3a5044', shaker('#3c5346'), 'wainscot wall panelling hall bedroom painted mdf'],
    ['panel-oak', 'Old oak panelling', WET, '#7b5738', layers(1.35, 1.8, laid(0.45, 0.9, 0.05, '#6b482c', 'stack', range('#7c5637', '#8f6644'), 0.04, 1), grain('#4a301b', 0.012, 0.45), grain('#a67c54', 0.02, 0.25)), 'wainscot jacobean manor study pub library dark wooden'],
    ['panel-tongue-white', 'Tongue and groove, white', WET, '#e9e8e3', grooved('#ecebe6'), 'matchboard boards wainscot bathroom painted t&g'],
    ['panel-tongue-cream', 'Tongue and groove, cream', WET, '#e5dbc3', grooved('#e8dec6'), 'matchboard boards wainscot bathroom kitchen painted t&g'],
    ['panel-tongue-sage', 'Tongue and groove, sage', WET, '#a4af99', grooved('#a6b19b'), 'matchboard boards wainscot bathroom painted green t&g'],
    ['panel-tongue-blue', 'Tongue and groove, pale blue', WET, '#b0c0ca', grooved('#b2c3cd'), 'matchboard boards wainscot bathroom painted seaside t&g'],
    ['panel-tongue-navy', 'Tongue and groove, navy', WET, '#34435b', grooved('#36455e', 0.5), 'matchboard boards wainscot bathroom painted dark blue t&g'],
    ['panel-tongue-green', 'Tongue and groove, dark green', WET, '#3b5145', grooved('#3d5447', 0.5), 'matchboard boards wainscot bathroom boot room painted t&g'],
    ['panel-shower-marble', 'Shower board, white marble', WET, '#e0e2e2', layers(2.4, 2.4, cloud('#cdd1d3', 0.5, 0.5), veins('#9aa0a5', 0.8, 0.012, 0.55), veins('#b5babd', 0.4, 0.005, 0.5), stripes(1.2, 0.004, '#c3c6c7', 1, true)), 'bathroom wet wall panel splashback room carrara'],
    ['panel-shower-black', 'Shower board, black marble', WET, '#323336', layers(2.4, 2.4, cloud('#3e4044', 0.5, 0.5), veins('#d5d2ca', 0.8, 0.01, 0.65), veins('#93928e', 0.4, 0.004, 0.5), stripes(1.2, 0.004, '#17181a', 1, true)), 'bathroom wet wall panel splashback room'],
    ['panel-shower-stone', 'Shower board, grey stone', WET, '#a3a29d', layers(2.4, 2.4, cloud('#868580', 0.6, 0.35), cloud('#bfbeb9', 0.2, 0.3), cloud('#8f8e89', 0.03, 0.25), stripes(1.2, 0.004, '#75746f', 1, true)), 'bathroom wet wall panel splashback room concrete'],
    ['panel-shower-tile', 'Shower board, white tile effect', WET, '#ecedeb', layers(1.2, 1.2, laid(0.2, 0.1, 0.004, '#d0d2d1', 'half', ['#eff0ee'], 0, 0.5), stripes(1.2, 0.004, '#b9bcbb', 1, true)), 'bathroom wet wall panel splashback room metro'],
    ['panel-shower-sparkle', 'Shower board, white sparkle', WET, '#e3e5e6', layers(1, 1, specks(5600, 0.0018, 0.0046, 0.7, '#ffffff', '#c9cdd1', '#d9dde0', '#b4bac0'), stripes(1, 0.004, '#c9cccd', 1, true)), 'bathroom wall ceiling panel pvc cladding glitter'],
    ['panel-steel', 'Stainless steel sheets', WET, '#b2b6b9', layers(1.2, 2.4, grain('#d6dadc', 0.006, 0.5, true), grain('#8b9094', 0.008, 0.4, true), stripes(1.2, 0.005, '#6f7478', 1, true)), 'catering kitchen splashback wall cladding commercial brushed'],
    ['panel-hygienic', 'White hygienic sheets', ['inside', 'ceiling'], '#eceeed', layers(1.22, 2.44, stripes(1.22, 0.0381, '#b9bebd', 0.5, true), stripes(1.22, 0.0286, '#e6e9e8', 1, true), stripes(1.22, 0.0095, '#b9bebd', 0.5, true)), 'plastic pvc wall cladding catering kitchen surgery wash room'],
    ['panel-cork', 'Cork wall', WET, '#a77c50', layers(1.2, 1.2, laid(0.6, 0.3, 0.001, '#6d4b2b', 'half', ['#b08253', '#aa7c4d'], 0.02, 0.1), cloud('#76522f', 0.02, 0.6), cloud('#cfa472', 0.012, 0.4), specks(1500, 0.004, 0.014, 0.5, '#5f4025', '#d3aa79')), 'pin board notice bark tiles natural'],
    ['panel-felt', 'Felt panels, grey', WET, '#787b7e', felted('#797c7f'), 'acoustic wall soft office studio pin board'],
    ['panel-felt-green', 'Felt panels, green', WET, '#5e7464', felted('#5d7564'), 'acoustic wall soft office studio pin board'],
    ['panel-foam', 'Acoustic foam', WET, '#3f4144', layers(0.6, 0.6, laid(0.05, 0.05, 0.007, '#1f2023', 'stack', ['#45474a'], 0, 1), cloud('#5d6064', 0.012, 0.3), stripes(0.3, 0.004, '#101113', 1), stripes(0.3, 0.004, '#101113', 1, true)), 'studio sound proofing pyramid wedges charcoal music room'],
    ['panel-peg', 'Pegboard sheets', WET, '#c5a77d', layers(0.4, 0.4, laid(0.025, 0.025, 0.0185, '#cdae83', 'stack', ['#4b3a26'], 0, 0), cloud('#b8986c', 0.05, 0.3)), 'tool board holes workshop garage hardboard shop display'],
    ['panel-slatwall', 'Slatwall, white', WET, '#d9dad9', over('#e6e7e5', 0.8, 0.8, stripes(0.1, 0.016, '#b4b7b6', 1), stripes(0.1, 0.009, '#7d8181', 1)), 'shop display grooved panel fittings retail'],
    ['panel-padded', 'Padded panels, blue', WET, '#485c75', layers(1.2, 1.2, laid(0.6, 0.3, 0.012, '#253347', 'stack', ['#4a5f79'], 0, 1), cloud('#31435a', 0.01, 0.3), cloud('#6d829b', 0.3, 0.2)), 'upholstered cushion soft bench back restaurant cinema'],
    ['panel-living', 'Living wall', ['outside', 'inside', 'ground'], '#5d7f48', layers(2, 2, specks(3000, 0.03, 0.07, 1, '#33502b', '#2a4326', '#3f6034'), specks(3600, 0.025, 0.06, 1, '#4f7a3f', '#6b9450', '#416a37', '#86a75f', '#5a8447'), specks(440, 0.02, 0.04, 0.9, '#a9bf7a', '#c9d6a0', '#8f5a6a')), 'green plants vertical garden leaves ferns eco'],
    ['panel-ivy', 'Wall of ivy', ['outside', 'ground'], '#446538', layers(2, 2, specks(3600, 0.03, 0.06, 1, '#243a20', '#1f331d', '#2f4a29'), specks(4200, 0.025, 0.05, 1, '#3f6235', '#4f7540', '#36562f', '#5f8549'), specks(1400, 0.008, 0.02, 0.5, '#9db57c')), 'climber creeper covered green leaves old house'],
  ),
  ...group(
    'Fabrics and worktops',
    ['top-granite-grey', 'Granite, grey', WET, '#93918f', granite('#8d8c8b', '#c4c1bb', '#4c4d4f', '#a5a19b', '#686766', '#dbd8d2'), 'worktop kitchen counter stone speckled'],
    ['top-granite-black', 'Granite, black', WET, '#313235', granite('#28292b', '#3c3e41', '#1a1b1d', '#4f5256', '#6f7277', '#232426'), 'worktop kitchen counter stone speckled'],
    ['top-granite-white', 'Granite, white', WET, '#c5c2bc', granite('#d3d0ca', '#eeece7', '#8f8d8a', '#b5b0a7', '#5f5e5d', '#e0dcd3'), 'worktop kitchen counter stone speckled pale'],
    ['top-quartz-white', 'Quartz, white', WET, '#e8e8e5', quartz('#eaeae7', '#ffffff', '#c6c7c6', '#d8d8d5'), 'worktop kitchen counter stone sparkle composite'],
    ['top-quartz-grey', 'Quartz, grey', WET, '#a4a5a5', quartz('#a3a4a4', '#c9caca', '#7d7f80', '#b7b8b8'), 'worktop kitchen counter stone sparkle composite concrete'],
    ['top-quartz-black', 'Quartz, black sparkle', WET, '#27282b', quartz('#242528', '#8d929a', '#111214', '#4d5157'), 'worktop kitchen counter stone composite'],
    ['top-quartz-marble', 'Quartz, marble effect', WET, '#e8e7e4', over('#ebeae7', 2.4, 2.4, veins('#bdb8b0', 0.48, 0.004, 0.5), veins('#a09c96', 1.2, 0.012, 0.5), cloud('#dfdedb', 0.4, 0.4), specks(4000, 0.002, 0.005, 0.2, '#ffffff', '#c9c8c5')), 'look worktop kitchen counter stone white grey veins'],
    ['top-oak-block', 'Oak block', WET, '#b48f61', block(range('#ac8350', '#cba473')), 'worktop kitchen counter butcher solid wooden staves timber'],
    ['top-beech-block', 'Beech block', WET, '#c8a37b', block(range('#c69b6d', '#dbb78e')), 'worktop kitchen counter butcher solid wooden staves timber workbench'],
    ['top-walnut-block', 'Walnut block', WET, '#6c4f3c', block(range('#634431', '#775641')), 'worktop kitchen counter butcher solid wooden staves timber dark'],
    ['top-laminate-white', 'Laminate, white', WET, '#ececea', { kind: 'plain' }, 'worktop kitchen desk table top melamine gloss'],
    ['top-laminate-oak', 'Laminate, oak', WET, '#b28e5e', layers(1.2, 1.2, grain('#96703f', 0.02, 0.45), grain('#dcbd90', 0.03, 0.35), grain('#86622f', 0.006, 0.2)), 'worktop kitchen desk table top melamine wood effect'],
    ['top-laminate-stone', 'Laminate, dark stone', WET, '#55575a', layers(0.8, 0.8, cloud('#3e4043', 0.1, 0.18), cloud('#727477', 0.04, 0.16), specks(5000, 0.0015, 0.006, 0.4, '#7f8285', '#36383b')), 'worktop kitchen counter slate effect grey'],
    ['top-steel', 'Brushed steel', WET, '#adb0b3', brushed('#b0b4b7'), 'metal stainless catering kitchen worktop appliance'],
    ['top-brass', 'Brushed brass', WET, '#b0945c', brushed('#b3924f'), 'metal gold bar top handles'],
    ['top-copper', 'Brushed copper', WET, '#b27a5c', brushed('#b3724f'), 'metal orange bar top'],
    ['top-black-steel', 'Black steel', WET, '#3c3e42', layers(1.6, 1.6, cloud('#4c4f53', 0.27, 0.22), cloud('#26282b', 0.08, 0.2), grain('#54575b', 0.007, 0.25)), 'metal raw blackened industrial table frame'],
    ['cloth-leather-tan', 'Leather, tan', WET, '#9c6c44', leather('#a47045'), 'hide sofa chair seat upholstery brown'],
    ['cloth-leather-brown', 'Leather, brown', WET, '#5f4133', leather('#624232'), 'hide sofa chair seat upholstery chesterfield'],
    ['cloth-leather-black', 'Leather, black', WET, '#2d2c2d', leather('#2c2b2c'), 'hide sofa chair seat upholstery office'],
    ['cloth-leather-cream', 'Leather, cream', WET, '#d0c5b0', leather('#d8ccb6', 0.14, 0.13), 'hide sofa chair seat upholstery white'],
    ['cloth-vinyl-blue', 'Wipe-clean vinyl, blue', WET, '#3f5f82', layers(0.4, 0.4, cloud('#5a7c9f', 0.2, 0.14), specks(6000, 0.003, 0.006, 0.22, '#2f4a68', '#557699')), 'plastic seat waiting room couch hospital gym leather look'],
    ['cloth-linen', 'Linen cloth, natural', WET, '#c5bba6', linen('#d4c8b0'), 'fabric upholstery curtain sofa beige woven'],
    ['cloth-linen-navy', 'Linen cloth, navy', WET, '#3d495e', linen('#3d4b62', 0.2), 'fabric upholstery curtain sofa woven dark blue'],
    ['cloth-velvet-green', 'Velvet, green', WET, '#325445', velvet('#2f5444'), 'fabric upholstery curtain sofa emerald plush'],
    ['cloth-velvet-blue', 'Velvet, blue', WET, '#314462', velvet('#2f4465'), 'fabric upholstery curtain sofa navy plush'],
    ['cloth-velvet-pink', 'Velvet, blush', WET, '#ba9187', velvet('#c0948a'), 'fabric upholstery curtain sofa pink plush'],
    ['cloth-velvet-mustard', 'Velvet, mustard', WET, '#a98232', velvet('#b0862f'), 'fabric upholstery curtain sofa yellow plush'],
    ['cloth-velvet-red', 'Velvet, deep red', WET, '#76272b', velvet('#7a2529'), 'fabric upholstery curtain theatre cinema plush'],
    ['cloth-wool-grey', 'Wool, grey', WET, '#7d7e81', wool('#838588'), 'fabric upholstery blanket sofa felt woven'],
    ['cloth-wool-oatmeal', 'Wool, oatmeal', WET, '#baae99', wool('#cabca3'), 'fabric upholstery blanket sofa beige woven'],
    ['cloth-wool-blue', 'Wool, blue', WET, '#50647c', wool('#4e6581'), 'fabric upholstery office chair seat contract woven'],
    ['cloth-tweed', 'Tweed, brown', WET, '#756652', tweed('#80705a', '#4c3f30', '#b9a27c', '#8f5a3a', '#6d7a5c'), 'fabric upholstery armchair country wool woven'],
    ['cloth-tartan', 'Tartan cloth, red', WET, '#673b34', over('#97302c', 0.4, 0.4, stripes(0.1, 0.042, '#1f3a2c', 0.55), stripes(0.1, 0.042, '#1f3a2c', 0.55, true), stripes(0.1, 0.014, '#1b2434', 0.6), stripes(0.1, 0.014, '#1b2434', 0.6, true), stripes(0.05, 0.002, '#e4d9a6', 0.7), stripes(0.05, 0.002, '#e4d9a6', 0.7, true)), 'fabric plaid check blanket upholstery scottish wool'],
    ['cloth-gingham', 'Gingham cloth, blue', WET, '#a9bdcb', over('#f0efea', 0.3, 0.3, stripes(0.02, 0.01, '#4d7da3', 0.5), stripes(0.02, 0.01, '#4d7da3', 0.5, true)), 'fabric check tablecloth curtain kitchen white cotton'],
    ['cloth-stripe', 'Deckchair stripe, blue', WET, '#a3afb0', over('#efece2', 0.4, 0.4, stripes(0.1, 0.05, '#4e7593', 1, true), stripes(0.1, 0.006, '#c9a24f', 1, true), weave('#8f8b80', 0.003, 0.25)), 'fabric canvas awning garden seat cushion white'],
    ['cloth-corduroy', 'Corduroy, brown', WET, '#6e5038', over('#7d5b3f', 0.48, 0.48, stripes(0.008, 0.0055, '#94704f', 0.7, true), stripes(0.008, 0.0028, '#5d4230', 1, true), stripes(0.008, 0.0012, '#38261a', 1, true), cloud('#3f2b1d', 0.16, 0.12)), 'fabric cord upholstery sofa ribbed'],
    ['cloth-boucle', 'Bouclé, cream', WET, '#d8cfbe', layers(0.4, 0.4, cloud('#b3a790', 0.01, 0.6), specks(1700, 0.005, 0.012, 0.55, '#f3eee3', '#e9e2d3', '#cfc5b1')), 'boucle fabric upholstery teddy loop armchair white wool'],
    ['cloth-denim', 'Denim', WET, '#46597a', layers(0.2, 0.2, weave('#26344c', 0.002, 0.5), grain('#8b9db8', 0.0015, 0.4, true), grain('#2f3f5b', 0.002, 0.3)), 'fabric jeans cotton cushion blue'],
    ['cloth-hessian', 'Hessian', WET, '#ab8d5f', layers(0.25, 0.25, weave('#634b28', 0.004, 0.7), grain('#d6bb8b', 0.003, 0.4), grain('#d6bb8b', 0.003, 0.35, true)), 'fabric jute sack burlap natural notice board'],
    ['cloth-mesh', 'Chair mesh, black', WET, '#303235', over('#1b1c1e', 0.15, 0.15, stripes(0.005, 0.0024, '#35373a', 1), stripes(0.005, 0.0024, '#313336', 1, true), stripes(0.005, 0.001, '#55585c', 0.6)), 'fabric office seat back net'],
    ['cloth-sheepskin', 'Sheepskin', WET, '#e1d9c8', over('#e6dece', 0.5, 0.5, cloud('#bfb29a', 0.022, 0.45), cloud('#fbf8f0', 0.016, 0.5), cloud('#c9bca5', 0.01, 0.3)), 'fur fleece rug throw faux cream'],
    ['cloth-rattan', 'Rattan', WET, '#9c784b', over('#b99360', 0.24, 0.24, weave('#5f411f', 0.012, 0.8), grain('#d9b888', 0.003, 0.2), cloud('#8a6536', 0.03, 0.3)), 'cane wicker basket chair garden furniture woven natural'],
  ),
]
