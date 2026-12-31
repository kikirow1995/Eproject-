// Televisions on a wall or a stand, projectors, music and games.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { arc, bar, face, moved, onLegs, patch, plugged, side, slab, stacked, telly, tripod, wrote } from './shaped'
import { BLACK, BLUE, BRASS, CHARCOAL, CHROME, CREAM, DARK_WOOD, GREY, IRON, LIGHT_GREY, MUSTARD, NAVY, NAVY_PAINT, OAK, ORANGE, RED, SAGE, STAINLESS, STEEL, TAN, TEAL, TERRACOTTA, WALNUT, WHITE, WHITE_GOODS } from './tones'
import { ball, box, cut, family, four, lathe, rod, row } from './write'

const screen = family('asset', 'Screens', 'APP')
const play = family('asset', 'Sound and games', 'APP')
/** What has no plug of its own, but a wire from something that has. */
const music = family('item', 'Play and music', 'MUS')

const CASE = '#141416'
const FOOT = '#1c1c1f'
const TELLY = 'television telly smart flat panel flatscreen screen set led lcd'

/** One that hangs on a wall, by the inch. */
const hung = (inch: number, w: number, h: number, watts: number, up: number) =>
  screen(`tv-wall-${inch}`, `TV, ${inch} inch, on a wall`, `${TELLY} mounted hung bracket lounge living bedroom office`, [w, 0.075, h], { stands: 'wall', h: up, elec: { cls: 'II', fuse: inch > 40 ? 5 : 3, watts, sort: 'fixed', lead: { detachable: true } } }, [
    box([w * 0.4, h * 0.4, 0.028], [0, h * 0.4, -0.0235], '#0e0e10'),
    ...telly(w, h, 0, 0.0375),
  ])

/** One on two feet of its own, by the inch: the sizes that are not in screens.ts. */
const stood = (inch: number, w: number, h: number, deep: number, watts: number) =>
  screen(`tv-${inch}`, `TV, ${inch} inch`, `${TELLY} lounge living bedroom kitchen`, [w, deep, mm(h + 0.06)], { stands: 'top', elec: { cls: 'II', fuse: inch > 40 ? 5 : 3, watts, sort: 'movable', lead: { detachable: true } } }, onLegs(w, h, deep))

/** A picture of hills with the sun over them, so wide and so high, with the middle of its foot at a place on a face: the sky, the hills and the field meet at their edges, so that it is one flat picture from the side as well. */
const view = (f: ReturnType<typeof face>, w: number, h: number, up: number, out: number): Shape[] => {
  const at = (...pts: P2[]) => pts.map(([a, b]): P2 => [mm((a - 0.5) * w), mm(b * h)])
  const hills: P2[] = [[0, 0.5], [0.14, 0.42], [0.36, 0.66], [0.62, 0.36], [0.82, 0.52], [1, 0.34]]
  const field: P2[] = [[1, 0.2], [0.7, 0.3], [0.35, 0.16], [0, 0.28]]
  return [
    f.cut(at(...hills, [1, 1], [0, 1]), 0.002, [0, up, out], '#7fa6bd', { glow: 0.6 }),
    f.cut(at(...hills, ...field), 0.002, [0, up, out], '#5e7f86', { glow: 0.5 }),
    f.cut(at(...field, [0, 0], [1, 0]), 0.002, [0, up, out], '#6f8f55', { glow: 0.5 }),
    f.knob(h * 0.11, 0.002, [w * 0.2, up + h * 0.74, out + 0.002], '#f3d9a0', { glow: 0.7 }),
  ]
}

/** A projector, the way up that it stands on a table, or the other way up as it hangs. */
const projector = (y: number, up: 1 | -1): Shape[] => [
  box([0.32, 0.084, 0.25], [0, y, -0.006], WHITE_GOODS, { r: 0.018 }),
  rod(0.044, 0.024, [0.082, y, 0.115], CHARCOAL, { turn: [90, 0, 0] }),
  rod(0.031, 0.026, [0.082, y, 0.118], '#9fc3d6', { turn: [90, 0, 0], glow: 0.7 }),
  box([0.1, 0.005, 0.006], [-0.07, y - up * 0.024, 0.119], GREY, row(5, 0, up * 0.0125)),
  box([0.12, 0.004, 0.05], [0, y + up * 0.042, -0.05], LIGHT_GREY),
]

/** A screen for a projector, by how wide the picture is, with its cloth down. */
const cloth = (w: number, up: number) => {
  const h = (w * 9) / 16
  const all = Math.round((h + 0.34) * 1000) / 1000
  return screen(`projector-screen-${w}`, `Projector screen, electric, ${w} m wide`, 'motor drop down pull roller home cinema film meeting room hall presentation white cloth', [w + 0.26, 0.1, all], { stands: 'wall', h: up, elec: { cls: 'I', fuse: 3, watts: 120, sort: 'fixed' } }, [
    box([w + 0.26, 0.1, 0.1], [0, all - 0.05, 0], WHITE, { r: 0.022 }),
    box([w + 0.1, h + 0.23, 0.003], [0, all - 0.1 - (h + 0.23) / 2, 0.01], BLACK),
    box([w, h, 0.003], [0, 0.055 + h / 2, 0.013], '#f4f5f3', { glow: 0.15 }),
    rod(0.014, w + 0.16, [0, 0.014, 0.01], CHARCOAL, { turn: [0, 0, 90] }),
  ])
}

/** The round of a loudspeaker, on the front of something: its rim, what moves, and the cap in the middle of it. */
const driver = (r: number, [x, y, z]: V3, more: Pick<Shape, 'again'> = {}, rim = STEEL): Shape[] => [
  rod(r, 0.012, [x, y, z], rim, { turn: [90, 0, 0], ...more }),
  rod(Math.round(r * 860) / 1000, 0.012, [x, y, z + 0.003], '#2b2d31', { turn: [90, 0, 0], ...more }),
  ball([r * 0.7, r * 0.7, r * 0.36], [x, y, z + 0.007], '#4a4e54', more),
]

/** Where the wire of a loudspeaker goes in, on the back of it. */
const posts = (y: number, z: number, more: Pick<Shape, 'again'> = {}): Shape[] => [
  box([0.075, 0.05, 0.004], [0, y, z - 0.001], '#0e0f10', more),
  rod(0.008, 0.01, [-0.016, y, z - 0.005], RED, { turn: [90, 0, 0], ...more }),
  rod(0.008, 0.01, [0.016, y, z - 0.005], '#4a4e54', { turn: [90, 0, 0], ...more }),
]

/** What a record is played on, with the record on it. The middle of the record is a little to the left. */
const deck = (tone: string, more: Pick<Shape, 'again'> = {}): Shape[] => [
  box([0.36, 0.018, 0.28], [0, 0.009, 0], '#101113', more),
  box([0.43, 0.07, 0.35], [0, 0.053, 0], tone, { r: 0.008, ...more }),
  box([0.41, 0.006, 0.33], [0, 0.09, 0], CHARCOAL, more),
  rod(0.151, 0.012, [-0.045, 0.098, 0], '#0f1011', more),
  rod(0.04, 0.004, [-0.045, 0.105, 0], RED, more),
  rod(0.026, 0.024, [0.155, 0.104, -0.11], STEEL, more),
  bar(0.005, [0.155, 0.119, -0.13], [0.075, 0.117, 0.075], CHROME, more),
  box([0.018, 0.012, 0.036], [0.069, 0.114, 0.088], BLACK, { turn: [0, -21, 0], ...more }),
  rod(0.016, 0.018, [0.165, 0.101, 0.125], CHROME, more),
]

/** The outline of an arch as wide as two of `r`, from one height to the round of it. */
const arch = (r: number, foot: number, spring: number): P2[] => [[-r, foot], [r, foot], ...arc(r, 0, 180, 8, [0, spring])]
/** A band that goes up, over and down again. */
const band = (r: number, wide: number, foot: number, spring: number): P2[] => [[r - wide, foot], [r, foot], ...arc(r, 0, 180, 8, [0, spring]), [-r, foot], [wide - r, foot], ...arc(r - wide, 180, 0, 8, [0, spring])]

/** The keys of a piano or an organ, so many eights of them across so much, with the front of them at `z`. */
const keys = (eights: number, w: number, deep: number, y: number, z: number): Shape[] => {
  const one = w / (eights * 7)
  const black = (from: number, n: number) => box([one * 0.56, 0.012, deep * 0.62], [one * from - w / 2, y + 0.009, z - deep * 0.66], '#17181a', { again: [{ n: eights, by: [Math.round(one * 7000) / 1000, 0, 0] }, { n, by: [Math.round(one * 1000) / 1000, 0, 0] }] })
  return [box([w, 0.012, deep], [0, y, z - deep / 2], '#f0efea'), black(1, 2), black(4, 3)]
}

/** A pad to play with, held in two hands, with its middle at a place. */
const pad = (x: number, z: number, y: number): Shape[] => {
  const half: P2[] = [[0.046, -0.04], [0.068, -0.026], [0.078, 0.02], [0.072, 0.05], [0.057, 0.054], [0.038, 0.022]]
  return moved([x, 0, z], [
    slab([...half, ...half.map(([a, b]): P2 => [-a, b]).reverse()], 0.026, y, '#3a3d42'),
    rod(0.01, 0.014, [-0.024, y + 0.018, 0.006], BLACK, row(2, 0.048)),
    box([0.022, 0.004, 0.022], [-0.05, y + 0.014, -0.016], GREY),
    box([0.009, 0.006, 0.009], [0.042, y + 0.015, -0.016], MUSTARD, { again: [{ n: 2, by: [0.014, 0, 0] }] }),
  ])
}

/** What is on a mixing desk, for the plan, since its slope would hide it there. */
const MIXER = [patch(0.5, 0.48, 0, 0), patch(0.468, 0.48, 0, 0), patch(0.42, 0.03, 0, -0.208), patch(0.044, 0.14, 0.201, 0.042), ...[0.166, 0.144, 0.122, 0.121, 0.141, 0.161].flatMap((y, i) => [patch(0.01, 0.14, i * 0.062 - 0.18, 0.141), ...[y, 0.022, -0.032].map((q) => patch(0.028, 0.028, i * 0.062 - 0.18, q))])]

// The face of each of them that things are put on: how far it is tipped back, and how far up and forward its foot is.
const lean = face(12, 0.004, 0.05) // photo frame
const glass = face(13.45, 0.97, 0.155) // arcade machine and jukebox, what is behind the glass
const desk = face(71.2, 0.895, 0.375) // arcade machine, its sticks and buttons
const chooser = face(50, 0.72, 0.31) // jukebox, where a song is chosen
const reels = face(3.2, 0.93, 0.17) // fruit machine, its reels
const press = face(63.4, 0.87, 0.29) // fruit machine, its buttons
const table = face(79.8, 0.88, 0.64) // pinball
const claw = face(60, 0.76, 0.41) // grabber, where it is worked from
const faders = face(81.9, 0.05, 0.24) // mixing desk
const front = face(16.9, 0.008, 0.05) // clock radio
const track = face(11.8, 0.92, -0.238) // racing game, its screen
const wedge = face(-11, 0.012, 0.013) // speaker on a wall
const boom = face(6.34, 0.022, 0.112) // CD player that is carried about

/** A pinball table from above: its board, what the ball runs on between the two rails, what it meets there, and the two flippers. */
const onTable = (pts: P2[]): P2[] => pts.map(([x, up]) => [mm(x), mm(table.at([x, up, 0.03])[2])])
const PINBALL = [
  patch(0.58, 1.38, 0, 0.01),
  table.above(0.52, 1.02, 0, 0.55),
  table.above(0.026, 1.08, -0.273, 0.54),
  table.above(0.026, 1.08, 0.273, 0.54),
  table.above(0.022, 0.8, 0.225, 0.42),
  ...[[-0.12, 0.78], [0.08, 0.78], [-0.02, 0.62]].map(([x, up]) => onTable(arc(0.05, 0, 330, 11, [x, up]))),
  onTable([[-0.24, 0.2], [-0.24, 0.34], [-0.215, 0.34], [-0.215, 0.24], [-0.1, 0.17], [-0.12, 0.13]]),
  onTable([[0.2, 0.2], [0.2, 0.34], [0.175, 0.34], [0.175, 0.24], [0.06, 0.17], [0.08, 0.13]]),
  onTable([[-0.09, 0.15], [-0.1, 0.125], [-0.025, 0.09], [-0.02, 0.1]]),
  onTable([[0.054, 0.15], [0.064, 0.125], [-0.011, 0.09], [-0.016, 0.1]]),
  patch(0.58, 0.06, 0, 0.67),
  patch(0.72, 0.2, 0, -0.6),
]

/** What is on the front of a clock radio. */
const clock: Shape[] = [
  front.box([0.176, 0.05, 0.006], [0, 0.038, 0.001], '#0d0e10', { r: 0.002 }),
  ...['7', '4', '5'].flatMap((n, i) => wrote(n, 0.032, front.at([[-0.052, 0.012, 0.042][i], 0.022, 0.005]), '#e0523f', { glow: 1, turn: [-16.9, 0, 0] })),
  front.box([0.006, 0.006, 0.004], [-0.02, 0.03, 0.005], '#e0523f', { glow: 1, ...front.row(2, 0, 0.014) }),
  box([0.09, 0.006, 0.03], [0, 0.081, -0.012], GREY, { r: 0.002 }),
  box([0.018, 0.006, 0.014], [-0.07, 0.081, -0.012], GREY, row(2, 0.14)),
]

export const SOUND: LibThing[] = [
  stood(24, 0.55, 0.33, 0.16, 25),
  stood(32, 0.72, 0.43, 0.19, 40),
  stood(50, 1.12, 0.65, 0.26, 100),
  stood(65, 1.45, 0.83, 0.32, 160),
  stood(75, 1.68, 0.96, 0.36, 220),
  hung(32, 0.72, 0.43, 40, 1.1),
  hung(43, 0.97, 0.56, 80, 1),
  hung(50, 1.12, 0.65, 100, 0.95),
  hung(55, 1.24, 0.71, 120, 0.9),
  hung(65, 1.45, 0.83, 160, 0.85),
  hung(75, 1.68, 0.96, 220, 0.8),
  hung(85, 1.9, 1.09, 280, 0.7),
  screen('tv-stand-55', 'TV, 55 inch, on a floor stand', `${TELLY} standing column shelf lounge living`, [1.24, 0.42, 1.44], { tints: [{ name: 'Stand', tone: OAK }], elec: { cls: 'II', fuse: 5, watts: 120, sort: 'movable', lead: { detachable: true } } }, [
    box([0.74, 0.022, 0.42], [0, 0.011, 0], 't1', { r: 0.008 }),
    box([0.1, 1.16, 0.05], [0, 0.6, -0.11], 't1', { r: 0.008 }),
    box([0.52, 0.018, 0.3], [0, 0.46, 0.03], 't1', { r: 0.006 }),
    box([0.3, 0.05, 0.2], [0, 0.493, 0.04], CASE, { r: 0.006 }),
    box([0.05, 0.008, 0.004], [0.09, 0.494, 0.141], '#5fb0c9', { glow: 1 }),
    ...telly(1.24, 0.71, 0.73, -0.036),
  ]),
  screen('tv-trolley-65', 'TV, 65 inch, on a trolley', `${TELLY} stand wheels castors mobile school office meeting training room exhibition`, [1.45, 0.66, 1.86], { elec: { cls: 'II', fuse: 5, watts: 160, sort: 'movable', lead: { detachable: true } } }, [
    rod(0.046, 0.03, [-0.5, 0.046, 0.28], BLACK, { turn: [0, 0, 90], ...four(1, -0.56) }),
    box([0.06, 0.045, 0.66], [-0.5, 0.112, 0], FOOT, { r: 0.01, ...row(2, 1) }),
    box([0.96, 0.045, 0.07], [0, 0.112, -0.1], FOOT),
    box([0.05, 1.6, 0.05], [-0.17, 0.93, -0.1], FOOT, row(2, 0.34)),
    box([0.56, 0.02, 0.36], [0, 0.78, 0.04], STEEL, { r: 0.006 }),
    ...telly(1.45, 0.83, 1.03, -0.026),
  ]),
  screen('tv-tube', 'TV, old and deep, with a tube', 'television telly crt set retro square fat back', [0.76, 0.5, 0.58], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 90, sort: 'movable' } }, [
    box([0.6, 0.022, 0.36], [0, 0.011, 0], FOOT),
    box([0.76, 0.56, 0.13], [0, 0.3, 0.175], '#8f9498', { r: 0.018 }),
    slab([[-0.34, 0.12], [0.34, 0.12], [0.31, -0.06], [0.19, -0.25], [-0.19, -0.25], [-0.31, -0.06]], 0.48, 0.3, '#5d6267'),
    box([0.57, 0.45, 0.02], [0, 0.325, 0.234], BLACK, { r: 0.006 }),
    box([0.53, 0.41, 0.032], [0, 0.325, 0.234], '#1f3340', { r: 0.015, glow: 0.4 }),
    box([0.055, 0.42, 0.008], [-0.332, 0.325, 0.239], '#4a4e52', row(2, 0.664)),
    box([0.5, 0.036, 0.008], [0, 0.062, 0.239], '#74797d'),
    box([0.028, 0.012, 0.006], [0.1, 0.062, 0.244], FOOT, row(4, 0.04)),
  ]),
  screen('video-wall', 'Video wall, two screens by two', 'television telly large big display shop pub control room reception advert four panels', [2.46, 0.12, 1.4], { stands: 'wall', h: 0.9, elec: { cls: 'I', fuse: 5, watts: 600, sort: 'fixed' } }, [
    box([2.2, 1.2, 0.068], [0, 0.7, -0.026], FOOT),
    box([2.46, 1.4, 0.05], [0, 0.7, 0.03], CASE),
    ...view(face(0, 0.012, 0.056), 2.436, 1.376, 0, 0),
    box([0.01, 1.4, 0.005], [0, 0.7, 0.0575], CASE),
    box([2.46, 0.01, 0.004], [0, 0.7, 0.0575], CASE),
  ]),
  screen('projector', 'Projector, on a table', 'video data beamer film home cinema meeting presentation office school', [0.32, 0.262, 0.105], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 250, sort: 'portable', lead: { detachable: true } } }, [
    rod(0.012, 0.022, [-0.12, 0.011, 0.07], BLACK, { again: [{ n: 2, by: [0.24, 0, 0] }, { n: 2, by: [0, 0, -0.16] }] }),
    ...projector(0.061, 1),
  ]),
  screen('projector-ceiling', 'Projector, hung from the ceiling', 'beamer film home cinema meeting presentation office school bracket pole', [0.32, 0.262, 0.402], { stands: 'ceiling', elec: { cls: 'I', fuse: 5, watts: 250, sort: 'fixed', lead: { detachable: true } } }, [
    ...projector(0.044, -1),
    box([0.2, 0.014, 0.16], [0, 0.091, -0.006], STEEL, { r: 0.004 }),
    rod(0.018, 0.3, [0, 0.247, -0.006], WHITE),
    rod(0.07, 0.012, [0, 0.396, -0.006], WHITE),
  ]),
  screen('projector-arm', 'Projector on an arm over a board', 'short throw whiteboard classroom school meeting presentation wall bracket', [0.36, 1.023, 0.285], { stands: 'wall', h: 2.15, elec: { cls: 'I', fuse: 5, watts: 250, sort: 'fixed', lead: { detachable: true } } }, moved([0, -0.015, -0.002], [
    box([0.2, 0.26, 0.02], [0, 0.17, -0.5], WHITE_GOODS, { r: 0.004 }),
    box([0.07, 0.05, 0.8], [0, 0.22, -0.1], WHITE_GOODS, { r: 0.006 }),
    box([0.1, 0.09, 0.06], [0, 0.203, -0.465], LIGHT_GREY, { r: 0.006 }),
    box([0.16, 0.03, 0.16], [0, 0.183, 0.34], LIGHT_GREY, { r: 0.004 }),
    // it looks back at the wall that it hangs on
    box([0.36, 0.12, 0.34], [0, 0.11, 0.34], WHITE_GOODS, { r: 0.018 }),
    box([0.2, 0.05, 0.1], [0, 0.04, 0.24], CHARCOAL, { r: 0.012 }),
    box([0.1, 0.034, 0.012], [0, 0.04, 0.187], '#9fc3d6', { glow: 0.7 }),
    box([0.24, 0.005, 0.006], [0, 0.085, 0.51], GREY, row(5, 0, 0.0125)),
  ])),
  cloth(2, 0.95),
  cloth(3, 0.5),
  screen('overhead-projector', 'Overhead projector', 'ohp acetate transparency sheets school classroom teacher church hall', [0.38, 0.364, 0.704], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 300, sort: 'portable', lead: { detachable: true } } }, moved([0, 0, -0.002], [
    box([0.03, 0.014, 0.03], [-0.15, 0.007, 0.14], BLACK, four(0.3, -0.28)),
    box([0.38, 0.19, 0.36], [0, 0.108, 0], '#5d646b', { r: 0.01 }),
    box([0.16, 0.008, 0.006], [-0.07, 0.07, 0.18], '#2b2d31', row(4, 0, 0.02)),
    box([0.034, 0.02, 0.008], [0.12, 0.1, 0.18], '#d8523f', { glow: 0.7 }),
    box([0.33, 0.01, 0.32], [0, 0.205, 0], CHARCOAL),
    box([0.285, 0.004, 0.285], [0, 0.211, 0], '#f3fbff', { glow: 1 }),
    // the sheet on the glass, with what is written on it
    box([0.17, 0.003, 0.014], [-0.03, 0.2135, -0.1], '#b5453a'),
    box([0.21, 0.003, 0.008], [-0.01, 0.2135, -0.06], '#2c5a94', row(4, 0, 0, 0.035)),
    box([0.022, 0.44, 0.022], [-0.165, 0.43, -0.15], STEEL),
    box([0.046, 0.05, 0.046], [-0.165, 0.56, -0.15], CHARCOAL, { r: 0.006 }),
    rod(0.018, 0.03, [-0.165, 0.56, -0.114], BLACK, { turn: [90, 0, 0] }),
    bar(0.011, [-0.165, 0.56, -0.15], [0, 0.56, 0], STEEL),
    rod(0.052, 0.06, [0, 0.56, 0], CHARCOAL),
    rod(0.042, 0.01, [0, 0.527, 0], '#9fc3d6', { glow: 0.6 }),
    // the mirror over the lens, and what holds it
    box([0.1, 0.034, 0.012], [0, 0.602, 0.042], CHARCOAL),
    box([0.12, 0.008, 0.13], [0, 0.655, -0.005], STEEL, { turn: [45, 0, 0] }),
    box([0.11, 0.004, 0.12], [0, 0.6515, -0.0085], '#cfe3ec', { turn: [45, 0, 0], glow: 0.4 }),
  ])),
  screen('digital-sign', 'Digital sign, standing', 'signage advert display totem poster screen shop reception foyer exhibition portrait', [0.78, 0.5, 1.9], { elec: { cls: 'I', fuse: 5, watts: 150, sort: 'movable' } }, [
    box([0.78, 0.02, 0.5], [0, 0.01, 0], CHARCOAL, { r: 0.006 }),
    box([0.76, 1.88, 0.07], [0, 0.96, 0], BLACK, { r: 0.01 }),
    box([0.69, 1.24, 0.004], [0, 1.2, 0.035], TEAL, { glow: 0.6 }),
    rod(0.22, 0.004, [0, 1.36, 0.037], '#e7c987', { turn: [90, 0, 0], glow: 0.6 }),
    rod(0.13, 0.004, [0.05, 1.31, 0.039], TERRACOTTA, { turn: [90, 0, 0], glow: 0.6 }),
    box([0.5, 0.05, 0.004], [0, 0.98, 0.037], '#f1efe8', { glow: 0.6 }),
    box([0.36, 0.024, 0.004], [0, 0.9, 0.037], '#f1efe8', { glow: 0.5, ...row(2, 0, -0.05) }),
    box([0.24, 0.07, 0.004], [0, 0.7, 0.037], '#e7c987', { glow: 0.6 }),
  ]),
  screen('photo-frame', 'Photo frame, digital', 'picture photograph display screen shelf sideboard family', [0.27, 0.104, 0.19], { stands: 'top', tints: [{ name: 'Frame', tone: WALNUT }], elec: { cls: 'II', fuse: 3, watts: 10, sort: 'portable' } }, moved([0, 0, 0.002], [
    lean.box([0.24, 0.17, 0.006], [0, 0.095, -0.01], DARK_WOOD),
    lean.box([0.02, 0.19, 0.016], [-0.125, 0.095, -0.008], 't1', lean.row(2, 0.25)),
    lean.box([0.23, 0.018, 0.014], [0, 0.011, -0.009], 't1', lean.row(2, 0, 0.168)),
    lean.box([0.23, 0.15, 0.004], [0, 0.095, -0.007], CREAM, { glow: 0.2 }),
    ...view(lean, 0.206, 0.126, 0.032, -0.004),
    lean.box([0.034, 0.018, 0.012], [0, 0.118, -0.016], CHARCOAL),
    bar(0.006, [0, 0.115, 0.007], [0, 0.006, -0.049], CHARCOAL),
  ])),
  screen('menu-boards', 'Menu boards, three screens', 'signage digital display takeaway cafe canteen restaurant bar counter prices food drink', [2.94, 0.105, 0.56], { stands: 'wall', h: 2, elec: { cls: 'I', fuse: 5, watts: 240, sort: 'fixed' } }, moved([0, 0, -0.002], [
    box([2.6, 0.2, 0.05], [0, 0.28, -0.025], FOOT),
    box([0.97, 0.56, 0.046], [-0.985, 0.28, 0.023], CASE, { r: 0.006, ...row(3, 0.985) }),
    box([0.946, 0.532, 0.004], [-0.985, 0.281, 0.046], '#33291f', { glow: 0.6, ...row(3, 0.985) }),
    box([0.52, 0.055, 0.004], [-1.1, 0.475, 0.049], '#e2b65c', { glow: 0.7, ...row(2, 1.97) }),
    box([0.56, 0.022, 0.004], [-1.08, 0.375, 0.049], '#efe8da', { glow: 0.6, again: [{ n: 2, by: [1.97, 0, 0] }, { n: 4, by: [0, -0.085, 0] }] }),
    box([0.1, 0.022, 0.004], [-0.63, 0.375, 0.049], '#e2b65c', { glow: 0.6, again: [{ n: 2, by: [1.97, 0, 0] }, { n: 4, by: [0, -0.085, 0] }] }),
    // a plate of something on the one in the middle
    rod(0.2, 0.004, [0, 0.27, 0.049], '#e9e6dd', { turn: [90, 0, 0], glow: 0.6 }),
    rod(0.13, 0.004, [-0.02, 0.27, 0.051], TERRACOTTA, { turn: [90, 0, 0], glow: 0.6 }),
    rod(0.05, 0.004, [0.1, 0.33, 0.053], '#7f9a56', { turn: [90, 0, 0], glow: 0.6, ...row(2, 0.012, -0.09) }),
  ])),

  screen('clock-digital-wall', 'Clock, digital, on a wall', 'large led numbers time gym factory school hall station', [0.46, 0.051, 0.17], { stands: 'wall', h: 2.1, elec: { cls: 'II', fuse: 3, watts: 8, sort: 'fixed' } }, [
    box([0.46, 0.17, 0.046], [0, 0.085, -0.002], CHARCOAL, { r: 0.006 }),
    box([0.436, 0.146, 0.004], [0, 0.085, 0.0215], '#0d0e10'),
    ...wrote('10:42', 0.1, [0, 0.035, 0.0235], '#e0523f', { glow: 1 }),
  ]),
  screen('scoreboard', 'Scoreboard, electric', 'sports hall gym court match score timer clock basketball school leisure', [1.3, 0.087, 0.76], { stands: 'wall', h: 2.4, elec: { cls: 'I', fuse: 3, watts: 60, sort: 'fixed' } }, moved([0, 0, 0.002], [
    box([1.3, 0.76, 0.08], [0, 0.38, -0.005], NAVY_PAINT, { r: 0.006 }),
    box([0.6, 0.24, 0.006], [0, 0.6, 0.036], '#0d0e10'),
    ...wrote('07:45', 0.14, [0, 0.53, 0.04], '#f0b03c', { glow: 1 }),
    box([0.36, 0.3, 0.006], [-0.42, 0.22, 0.036], '#0d0e10', row(2, 0.84)),
    ...wrote('21', 0.2, [-0.42, 0.12, 0.04], '#e0523f', { glow: 1 }),
    ...wrote('14', 0.2, [0.42, 0.12, 0.04], '#e0523f', { glow: 1 }),
    box([0.26, 0.034, 0.005], [-0.42, 0.415, 0.036], '#e9e6dd', row(2, 0.84)),
    box([0.034, 0.034, 0.006], [-0.1, 0.22, 0.036], '#8fe06a', { glow: 1, r: 0.01, ...row(2, 0.2) }),
    box([0.16, 0.024, 0.005], [0, 0.3, 0.036], '#e9e6dd'),
  ])),

  play('sound-bar', 'Sound bar', 'tv speaker soundbar surround cinema audio lounge', [0.95, 0.101, 0.065], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 60, sort: 'movable', lead: { detachable: true } } }, [
    box([0.95, 0.064, 0.094], [0, 0.032, -0.003], BLACK, { r: 0.018 }),
    box([0.9, 0.04, 0.008], [0, 0.032, 0.046], CHARCOAL),
    box([0.2, 0.004, 0.03], [0, 0.063, 0], CHARCOAL),
    box([0.012, 0.006, 0.004], [-0.02, 0.032, 0.049], '#cfe4ea', { glow: 0.8, ...row(3, 0.02) }),
  ]),
  play('subwoofer', 'Subwoofer', 'bass speaker sub box audio cinema music', [0.36, 0.415, 0.4], { tints: [{ name: 'Case', tone: BLACK }], elec: { cls: 'II', fuse: 3, watts: 80, sort: 'movable', lead: { detachable: true } } }, moved([0, 0, 0.005], [
    box([0.3, 0.02, 0.32], [0, 0.01, -0.01], FOOT),
    box([0.36, 0.38, 0.37], [0, 0.21, -0.018], 't1', { r: 0.008 }),
    ...driver(0.152, [0, 0.21, 0.168]),
    // the works at the back, with what keeps them cool
    box([0.2, 0.28, 0.004], [0, 0.21, -0.204], '#4a4f55'),
    box([0.17, 0.006, 0.007], [0, 0.13, -0.209], '#2b2d31', row(5, 0, 0.018)),
    rod(0.013, 0.006, [-0.05, 0.3, -0.2085], BLACK, { turn: [90, 0, 0], ...row(3, 0.05) }),
  ])),
  music('speaker-tall', 'Speaker, tall, on the floor', 'loudspeaker hi-fi hifi stereo audio cinema wired no plug', [0.25, 0.35, 1.02], { tints: [{ name: 'Case', tone: WALNUT }], stands: 'floor' }, [
    box([0.25, 0.024, 0.35], [0, 0.012, 0], BLACK, { r: 0.006 }),
    box([0.21, 0.996, 0.31], [0, 0.522, -0.01], 't1', { r: 0.006 }),
    box([0.19, 0.96, 0.006], [0, 0.522, 0.147], CHARCOAL),
    ...driver(0.076, [0, 0.46, 0.152], row(2, 0, 0.19)),
    ...driver(0.034, [0, 0.83, 0.152]),
    ...posts(0.16, -0.165),
  ]),
  music('speaker-small', 'Speaker, small, for a shelf', 'loudspeaker bookshelf hi-fi hifi stereo audio wired no plug', [0.18, 0.26, 0.29], { tints: [{ name: 'Case', tone: WALNUT }], stands: 'top' }, [
    box([0.18, 0.29, 0.226], [0, 0.145, -0.007], 't1', { r: 0.006 }),
    box([0.162, 0.272, 0.006], [0, 0.145, 0.107], CHARCOAL),
    ...driver(0.062, [0, 0.1, 0.112]),
    ...driver(0.028, [0, 0.215, 0.112]),
    ...posts(0.06, -0.12),
  ]),
  music('speaker-wall', 'Speaker on a wall', 'loudspeaker bracket background music shop pub bar restaurant hall public address wired no plug', [0.2, 0.253, 0.304], { tints: [{ name: 'Case', tone: WHITE }], stands: 'wall', h: 2.1 }, moved([0, 0, -0.016], [
    box([0.07, 0.13, 0.014], [0, 0.18, -0.103], STEEL, { r: 0.004 }),
    box([0.03, 0.03, 0.1], [0, 0.18, -0.05], STEEL),
    rod(0.023, 0.042, [0, 0.18, -0.045], CHARCOAL),
    wedge.box([0.2, 0.29, 0.13], [0, 0.145, 0.01], 't1', { r: 0.014 }),
    wedge.box([0.176, 0.266, 0.006], [0, 0.145, 0.076], CHARCOAL, { r: 0.002 }),
  ])),
  play('speaker-stand', 'Speaker on a stand, powered', 'loudspeaker pa active party disco band stage hall event tripod public address', [0.798, 0.694, 1.86], { elec: { cls: 'I', fuse: 5, watts: 150, sort: 'movable', lead: { detachable: true } } }, moved([0, 0, 0.112], [
    ...tripod(0.011, 0.45, 0.62, BLACK),
    rod(0.02, 1.02, [0, 0.79, 0], BLACK),
    rod(0.028, 0.06, [0, 0.62, 0], CHARCOAL),
    slab([[-0.19, 0.17], [0.19, 0.17], [0.13, -0.16], [-0.13, -0.16]], 0.62, 1.55, CHARCOAL),
    box([0.35, 0.58, 0.012], [0, 1.55, 0.171], BLACK, { r: 0.004 }),
    rod(0.13, 0.006, [0, 1.42, 0.178], '#33363b', { turn: [90, 0, 0] }),
    box([0.24, 0.11, 0.006], [0, 1.72, 0.178], '#33363b'),
    box([0.012, 0.012, 0.004], [0, 1.6, 0.178], '#5fb0e0', { glow: 1 }),
  ])),
  play('speaker-stack', 'Speaker stack for a stage', 'loudspeakers pa sound system rig bass bins concert band disco club event', [0.666, 0.764, 2.102], { solid: true, elec: { cls: 'I', fuse: 13, watts: 800, sort: 'movable', lead: { detachable: true } } }, [
    box([0.09, 0.03, 0.09], [-0.25, 0.015, 0.27], BLACK, four(0.5, -0.56)),
    box([0.66, 0.58, 0.75], [0, 0.32, -0.007], CHARCOAL, { r: 0.012, ...row(2, 0, 0.59) }),
    box([0.56, 0.02, 0.6], [0, 0.615, -0.01], BLACK, row(2, 0, 0.59)),
    box([0.6, 0.52, 0.016], [0, 0.32, 0.37], BLACK, { r: 0.004, ...row(2, 0, 0.59) }),
    rod(0.2, 0.01, [0, 0.32, 0.377], '#33363b', { turn: [90, 0, 0], ...row(2, 0, 0.59) }),
    box([0.012, 0.05, 0.16], [-0.327, 0.36, 0], '#0e0f10', { again: [{ n: 2, by: [0.654, 0, 0] }, { n: 2, by: [0, 0.59, 0] }] }),
    slab([[-0.27, 0.33], [0.27, 0.33], [0.17, -0.2], [-0.17, -0.2]], 0.89, 1.657, CHARCOAL),
    box([0.5, 0.84, 0.016], [0, 1.657, 0.332], BLACK, { r: 0.004 }),
    rod(0.17, 0.01, [0, 1.44, 0.339], '#33363b', { turn: [90, 0, 0] }),
    box([0.36, 0.2, 0.01], [0, 1.88, 0.339], '#33363b'),
  ]),
  play('sound-cabinet', 'Sound system in a cabinet', 'pa amplifier rack hall church school club microphone receiver mixer background music', [0.56, 0.5, 0.92], { solid: true, elec: { cls: 'I', fuse: 13, watts: 300, sort: 'movable' } }, moved([0, 0, 0.01], [
    box([0.03, 0.06, 0.05], [-0.22, 0.03, 0.18], BLACK, { r: 0.012, ...four(0.44, -0.38) }),
    box([0.56, 0.02, 0.5], [0, 0.07, -0.01], '#2b2d31'),
    box([0.02, 0.82, 0.5], [-0.27, 0.49, -0.01], '#2b2d31', row(2, 0.54)),
    box([0.56, 0.02, 0.5], [0, 0.91, -0.01], '#2b2d31', { r: 0.004 }),
    box([0.52, 0.82, 0.38], [0, 0.49, -0.06], '#141518'),
    // from the foot up: what makes it loud, what plays, what mixes, and what the microphones talk to
    box([0.48, 0.17, 0.012], [0, 0.19, 0.135], '#4a4f55'),
    box([0.05, 0.1, 0.006], [-0.03, 0.19, 0.142], '#6fbf6a', { glow: 0.7, ...row(2, 0.06) }),
    rod(0.022, 0.02, [-0.17, 0.19, 0.149], CHROME, { turn: [90, 0, 0], ...row(2, 0.34) }),
    box([0.48, 0.085, 0.012], [0, 0.34, 0.135], '#33363b'),
    box([0.17, 0.02, 0.006], [-0.13, 0.35, 0.142], BLACK),
    box([0.1, 0.03, 0.006], [0.05, 0.35, 0.142], '#7fc4e0', { glow: 0.8 }),
    box([0.024, 0.014, 0.006], [0.15, 0.35, 0.142], LIGHT_GREY, row(2, 0.04)),
    box([0.48, 0.13, 0.012], [0, 0.47, 0.135], '#4a4f55'),
    rod(0.014, 0.016, [-0.18, 0.47, 0.147], WHITE, { turn: [90, 0, 0], ...row(3, 0.08) }),
    box([0.1, 0.05, 0.006], [0.15, 0.47, 0.142], '#7fc4e0', { glow: 0.8 }),
    box([0.23, 0.07, 0.012], [-0.125, 0.6, 0.135], '#33363b', { again: [{ n: 2, by: [0.25, 0, 0] }, { n: 2, by: [0, 0.08, 0] }] }),
    box([0.07, 0.03, 0.006], [-0.16, 0.6, 0.142], '#f0b03c', { glow: 0.8, again: [{ n: 2, by: [0.25, 0, 0] }, { n: 2, by: [0, 0.08, 0] }] }),
    box([0.48, 0.13, 0.012], [0, 0.81, 0.135], '#2b2d31'),
    box([0.4, 0.012, 0.005], [0, 0.785, 0.141], '#6b7177', row(2, 0, 0.05)),
  ])),
  play('hi-fi', 'Hi-fi with two speakers', 'hifi stereo mini micro system cd radio music centre compact', [0.62, 0.273, 0.24], { stands: 'top', tints: [{ name: 'Speakers', tone: WALNUT }], elec: { cls: 'II', fuse: 3, watts: 30, sort: 'movable' } }, moved([0, 0, -0.003], [
    box([0.24, 0.14, 0.25], [0, 0.078, -0.005], '#3a3d42', { r: 0.008 }),
    ...plugged(0.16, [0, 0.05, -0.13], 3),
    box([0.2, 0.012, 0.2], [0, 0.006, 0], BLACK),
    box([0.224, 0.12, 0.006], [0, 0.079, 0.121], BLACK),
    box([0.12, 0.036, 0.004], [-0.04, 0.108, 0.125], '#7fc4d2', { glow: 0.6 }),
    box([0.12, 0.004, 0.004], [-0.04, 0.074, 0.125], GREY),
    rod(0.022, 0.018, [0.07, 0.092, 0.13], CHROME, { turn: [90, 0, 0] }),
    box([0.018, 0.01, 0.006], [-0.088, 0.044, 0.126], CHROME, row(5, 0.024)),
    box([0.16, 0.24, 0.23], [-0.23, 0.12, -0.012], 't1', { r: 0.006, ...row(2, 0.46) }),
    box([0.144, 0.224, 0.006], [-0.23, 0.12, 0.105], CHARCOAL, row(2, 0.46)),
    ...driver(0.05, [-0.23, 0.085, 0.112], row(2, 0.46)),
    rod(0.024, 0.01, [-0.23, 0.185, 0.111], STEEL, { turn: [90, 0, 0], ...row(2, 0.46) }),
  ])),
  play('hi-fi-separates', 'Hi-fi separates, in a stack', 'hifi stereo amplifier amp tuner cd player receiver music system', [0.43, 0.352, 0.354], { stands: 'top', tints: [{ name: 'Fronts', tone: STAINLESS }], elec: { cls: 'II', fuse: 3, watts: 60, sort: 'movable' } }, [
    box([0.38, 0.012, 0.28], [0, 0.006, -0.01], BLACK, row(3, 0, 0.118)),
    box([0.43, 0.106, 0.32], [0, 0.065, -0.012], '#33363a', { r: 0.004, ...row(3, 0, 0.118) }),
    box([0.43, 0.1, 0.008], [0, 0.065, 0.152], 't1', { r: 0.002, ...row(3, 0, 0.118) }),
    ...[0.056, 0.174, 0.292].flatMap((y) => plugged(0.2, [-0.06, y, -0.172], 2)),
    // an amplifier at the foot, a tuner on it, and a player on top
    rod(0.032, 0.022, [0.13, 0.068, 0.165], CHROME, { turn: [90, 0, 0] }),
    rod(0.012, 0.016, [-0.15, 0.06, 0.162], CHROME, { turn: [90, 0, 0], ...row(4, 0.052) }),
    box([0.22, 0.046, 0.005], [-0.06, 0.187, 0.157], '#e2c98a', { glow: 0.5 }),
    box([0.004, 0.046, 0.005], [-0.03, 0.187, 0.16], RED, { glow: 0.5 }),
    rod(0.024, 0.02, [0.14, 0.183, 0.164], CHROME, { turn: [90, 0, 0] }),
    box([0.15, 0.028, 0.006], [-0.1, 0.314, 0.157], CHROME),
    box([0.1, 0.028, 0.005], [0.05, 0.314, 0.157], '#1f4a55', { glow: 0.9 }),
    box([0.02, 0.012, 0.006], [0.03, 0.276, 0.157], CHARCOAL, row(5, 0.032)),
  ]),
  play('record-player', 'Record player', 'turntable vinyl deck gramophone hi-fi hifi music lp', [0.43, 0.35, 0.124], { stands: 'top', tints: [{ name: 'Case', tone: WALNUT }], elec: { cls: 'II', fuse: 3, watts: 10, sort: 'movable' } }, deck('t1')),
  play('dj-decks', 'DJ decks with a mixer', 'disc jockey turntables records disco club party vinyl mixing', [1.18, 0.35, 0.124], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 40, sort: 'portable' } }, [
    ...moved([-0.375, 0, 0], deck('#3a3d42', row(2, 0.75))),
    box([0.3, 0.084, 0.35], [0, 0.042, 0], '#24262a', { r: 0.006 }),
    // a slide and two knobs for each of the decks, and one slide across from the one to the other
    box([0.004, 0.004, 0.09], [-0.06, 0.085, 0.05], GREY, row(2, 0.12)),
    box([0.022, 0.012, 0.014], [-0.06, 0.09, 0.03], WHITE, row(2, 0.12, 0, 0.04)),
    box([0.1, 0.004, 0.004], [0, 0.085, 0.145], GREY),
    box([0.014, 0.012, 0.022], [0.02, 0.09, 0.145], WHITE),
    box([0.022, 0.014, 0.022], [-0.06, 0.089, -0.11], CHROME, { r: 0.007, ...four(0.12, 0.06) }),
  ]),
  play('radio', 'Radio', 'wireless digital dab fm kitchen portable transistor music news', [0.28, 0.115, 0.192], { stands: 'top', tints: [{ name: 'Case', tone: SAGE }], elec: { cls: 'II', fuse: 3, watts: 8, sort: 'portable' } }, moved([0, 0, -0.002], [
    box([0.22, 0.01, 0.07], [0, 0.005, 0], BLACK),
    box([0.28, 0.15, 0.1], [0, 0.081, -0.005], 't1', { r: 0.024 }),
    box([0.236, 0.108, 0.01], [0, 0.081, 0.044], CREAM, { r: 0.003 }),
    rod(0.046, 0.008, [-0.063, 0.081, 0.051], '#5a5147', { turn: [90, 0, 0] }),
    rod(0.03, 0.01, [-0.063, 0.081, 0.051], '#75695b', { turn: [90, 0, 0] }),
    box([0.1, 0.034, 0.005], [0.058, 0.108, 0.05], '#e7d08f', { glow: 0.5 }),
    box([0.003, 0.03, 0.004], [0.076, 0.108, 0.053], RED),
    rod(0.014, 0.014, [0.034, 0.056, 0.053], BRASS, { turn: [90, 0, 0], ...row(2, 0.05) }),
    box([0.016, 0.03, 0.02], [-0.1, 0.168, -0.005], BRASS, row(2, 0.2)),
    rod(0.009, 0.23, [0, 0.183, -0.005], TAN, { turn: [0, 0, 90] }),
  ])),
  play('cd-portable', 'CD player, portable', 'boombox compact disc cassette radio stereo school classroom kitchen music dance', [0.4, 0.234, 0.263], { stands: 'top', tints: [{ name: 'Case', tone: '#8f9aa5' }], elec: { cls: 'II', fuse: 3, watts: 15, sort: 'portable', lead: { detachable: true } } }, moved([0, 0, -0.005], [
    box([0.03, 0.01, 0.03], [-0.16, 0.005, 0.06], BLACK, four(0.32, -0.13)),
    side([[-0.1, 0.006], [0.09, 0.006], [0.112, 0.022], [0.1, 0.13], [0.078, 0.148], [-0.085, 0.152], [-0.112, 0.125], [-0.112, 0.022]], 0.4, 0, 't1'),
    boom.knob(0.056, 0.01, [-0.135, 0.056, 0.003], STEEL, boom.row(2, 0.27)),
    boom.knob(0.049, 0.01, [-0.135, 0.056, 0.006], '#2b2d31', boom.row(2, 0.27)),
    boom.knob(0.019, 0.01, [-0.135, 0.056, 0.01], '#4a4e54', { top: 0.012, ...boom.row(2, 0.27) }),
    boom.box([0.11, 0.034, 0.006], [0, 0.085, 0.001], '#0d0e10'),
    boom.box([0.09, 0.02, 0.004], [0, 0.085, 0.005], '#7fc4e0', { glow: 0.9 }),
    boom.box([0.016, 0.014, 0.008], [-0.044, 0.042, 0.002], LIGHT_GREY, boom.row(5, 0.022)),
    // the lid over the disc, the handle and the aerial
    rod(0.074, 0.012, [0, 0.154, -0.004], CHARCOAL),
    rod(0.056, 0.004, [0, 0.161, -0.004], '#9fb4bd'),
    rod(0.012, 0.004, [0, 0.164, -0.004], STEEL),
    box([0.018, 0.076, 0.018], [-0.182, 0.184, -0.06], BLACK, row(2, 0.364)),
    box([0.382, 0.018, 0.024], [0, 0.222, -0.06], BLACK, { r: 0.006 }),
    bar(0.003, [0.17, 0.141, -0.093], [0.03, 0.26, -0.098], CHROME),
  ])),
  play('clock-radio', 'Clock radio', 'alarm bedside digital bedroom time wake', [0.2, 0.1, 0.084], { stands: 'top', tints: [{ name: 'Case', tone: BLACK }], elec: { cls: 'II', fuse: 3, watts: 5, sort: 'portable' } }, [
    side([[-0.05, 0], [0.044, 0], [0.05, 0.008], [0.03, 0.074], [0.022, 0.08], [-0.044, 0.08], [-0.05, 0.072]], 0.2, 0, 't1'),
    ...clock,
  ]),
  play('smart-speaker', 'Smart speaker', 'voice assistant wireless home hub listening music talking', [0.112, 0.112, 0.118], { stands: 'top', tints: [{ name: 'Cloth', tone: GREY }], elec: { cls: 'II', fuse: 3, watts: 15, sort: 'movable' } }, [
    lathe([[0, 0], [0.044, 0], [0.053, 0.01], [0.056, 0.05], [0.052, 0.09], [0.044, 0.108], [0, 0.112]], 't1'),
    lathe([[0, 0.1], [0.04, 0.1], [0.04, 0.115], [0.036, 0.118], [0, 0.118]], CHARCOAL),
    lathe([[0.04, 0.106], [0.0455, 0.106], [0.044, 0.115], [0.04, 0.115], [0.04, 0.106]], '#7fd0e6', { glow: 1 }),
  ]),
  play('party-speaker', 'Party speaker with lights', 'loudspeaker karaoke disco wireless wheels portable battery garden music', [0.36, 0.367, 0.9], { elec: { cls: 'II', fuse: 3, watts: 60, sort: 'portable', lead: { detachable: true } } }, moved([0, 0, -0.013], [
    rod(0.05, 0.03, [-0.15, 0.05, -0.12], FOOT, { turn: [0, 0, 90], ...row(2, 0.3) }),
    box([0.28, 0.03, 0.05], [0, 0.015, 0.1], FOOT),
    box([0.36, 0.76, 0.32], [0, 0.41, 0], '#24262a', { r: 0.03 }),
    box([0.31, 0.7, 0.016], [0, 0.41, 0.158], BLACK, { r: 0.006 }),
    rod(0.128, 0.012, [0, 0.24, 0.166], '#c14f9a', { turn: [90, 0, 0], glow: 0.9 }),
    ...driver(0.112, [0, 0.24, 0.17], {}, CHARCOAL),
    rod(0.128, 0.012, [0, 0.55, 0.166], '#4f8fd0', { turn: [90, 0, 0], glow: 0.9 }),
    ...driver(0.112, [0, 0.55, 0.17], {}, CHARCOAL),
    box([0.2, 0.006, 0.14], [0, 0.791, 0.02], '#3a3d42'),
    box([0.02, 0.11, 0.02], [-0.12, 0.835, -0.11], FOOT, row(2, 0.24)),
    box([0.26, 0.026, 0.03], [0, 0.887, -0.11], FOOT, { r: 0.008 }),
  ])),
  play('set-top-box', 'Set-top box with its remote', 'satellite cable aerial recorder tv receiver digital streaming', [0.36, 0.199, 0.05], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 20, sort: 'movable', lead: { detachable: true } } }, moved([0, 0, 0.005], [
    box([0.24, 0.006, 0.16], [-0.04, 0.003, -0.01], FOOT),
    box([0.28, 0.044, 0.19], [-0.04, 0.028, -0.005], BLACK, { r: 0.006 }),
    box([0.264, 0.028, 0.004], [-0.04, 0.027, 0.091], '#1f2226'),
    ...plugged(0.18, [-0.04, 0.026, -0.1], 4),
    box([0.05, 0.012, 0.004], [-0.04, 0.027, 0.093], '#8fd3e2', { glow: 0.9 }),
    box([0.008, 0.008, 0.004], [0.05, 0.027, 0.093], '#7fbf7a', { glow: 1 }),
    box([0.044, 0.016, 0.17], [0.158, 0.008, 0.01], '#24262a', { r: 0.006 }),
    rod(0.012, 0.004, [0.158, 0.017, -0.03], GREY),
    box([0.007, 0.004, 0.007], [0.147, 0.016, 0.02], LIGHT_GREY, { again: [{ n: 3, by: [0.011, 0, 0] }, { n: 3, by: [0, 0, 0.018] }] }),
  ])),
  play('dvd-player', 'DVD player with its tray out', 'disc film video cd recorder television lounge', [0.38, 0.344, 0.05], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 15, sort: 'movable' } }, moved([0, 0, -0.068], [
    box([0.33, 0.006, 0.17], [0, 0.003, 0], FOOT),
    box([0.38, 0.044, 0.2], [0, 0.028, 0], '#3a3d42', { r: 0.004 }),
    box([0.37, 0.036, 0.006], [0, 0.028, 0.101], BLACK),
    ...plugged(0.18, [0.05, 0.026, -0.1], 3),
    box([0.14, 0.01, 0.15], [-0.08, 0.03, 0.165], STEEL, { r: 0.002 }),
    rod(0.06, 0.004, [-0.08, 0.036, 0.17], '#cfdfe6', { glow: 0.2 }),
    rod(0.012, 0.004, [-0.08, 0.038, 0.17], CHARCOAL),
    box([0.08, 0.016, 0.004], [0.06, 0.03, 0.105], '#6fbfd0', { glow: 0.7 }),
    rod(0.008, 0.008, [0.13, 0.03, 0.106], CHROME, { turn: [90, 0, 0], ...row(2, 0.028) }),
  ])),
  play('games-console', 'Games console with two pads', 'video gaming controllers playing television lounge bedroom', [0.352, 0.334, 0.066], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 160, sort: 'movable', lead: { detachable: true } } }, moved([0, 0, 0.002], [
    box([0.26, 0.006, 0.18], [0, 0.003, -0.06], FOOT),
    box([0.3, 0.026, 0.21], [0, 0.019, -0.06], BLACK, { r: 0.004 }),
    box([0.29, 0.006, 0.2], [0, 0.034, -0.06], '#5fb0e0', { glow: 0.7 }),
    box([0.3, 0.03, 0.21], [0, 0.051, -0.06], '#2b2d31', { r: 0.004 }),
    box([0.11, 0.004, 0.004], [-0.06, 0.051, 0.045], GREY),
    ...plugged(0.2, [0, 0.051, -0.165], 3),
    rod(0.007, 0.004, [0.12, 0.051, 0.045], WHITE, { turn: [90, 0, 0] }),
    ...pad(-0.098, 0.111, 0.013),
    ...pad(0.098, 0.111, 0.013),
  ])),
  play('arcade-machine', 'Arcade machine', 'video game cabinet retro upright joystick buttons coin amusement games room', [0.67, 0.78, 1.76], { solid: true, tints: [{ name: 'Sides', tone: NAVY_PAINT }, { name: 'Stripe', tone: MUSTARD }], elec: { cls: 'I', fuse: 5, watts: 150, sort: 'stationary' } }, [
    side([[-0.39, 0], [0.24, 0], [0.24, 0.74], [0.39, 0.84], [0.39, 0.915], [0.17, 0.99], [0.06, 1.44], [0.25, 1.53], [0.25, 1.76], [-0.3, 1.76], [-0.39, 1.6]], 0.022, -0.32, 't1', row(2, 0.64)),
    side([[-0.3, 0.12], [-0.12, 0.12], [0.12, 1.02], [0.02, 1.45], [-0.02, 1.45], [0.03, 1.02]], 0.004, -0.333, 't2', row(2, 0.666)),
    ...stacked([[-0.38, 0.01], [0.2, 0.01], [0.2, 0.09], [0.225, 0.09], [0.225, 0.745], [0.375, 0.845], [0.375, 0.895], [0.155, 0.97], [0.045, 1.43], [0.235, 1.52], [0.235, 1.745], [-0.3, 1.745], [-0.38, 1.6]], [0.745, 1, 1.43], 0.618, BLACK),
    // what is played with, one set each for two
    desk.box([0.59, 0.21, 0.008], [0, 0.116, 0.002], CHARCOAL),
    desk.knob(0.005, 0.05, [-0.23, 0.11, 0.03], CHROME, desk.row(2, 0.29)),
    ball([0.036, 0.036, 0.036], desk.at([-0.23, 0.11, 0.065]), RED, desk.row(2, 0.29)),
    desk.box([0.034, 0.034, 0.018], [-0.155, 0.1, 0.012], MUSTARD, { r: 0.01, again: [...desk.row(2, 0.29).again, ...desk.row(3, 0.047, 0.012).again] }),
    glass.box([0.54, 0.41, 0.006], [0, 0.235, 0.001], '#0d1a26', { glow: 0.6 }),
    glass.box([0.46, 0.022, 0.004], [0, 0.38, 0.005], RED, { glow: 0.7 }),
    glass.box([0.46, 0.022, 0.004], [0, 0.35, 0.005], ORANGE, { glow: 0.7 }),
    glass.box([0.09, 0.014, 0.004], [0.07, 0.07, 0.005], '#dfe7ea', { glow: 0.7 }),
    glass.box([0.016, 0.016, 0.004], [-0.04, 0.2, 0.005], '#dfe7ea', { glow: 0.7 }),
    box([0.59, 0.19, 0.012], [0, 1.633, 0.238], '#f0d9a0', { glow: 0.6 }),
    box([0.59, 0.03, 0.006], [0, 1.578, 0.244], TEAL, { glow: 0.5 }),
    box([0.59, 0.03, 0.006], [0, 1.688, 0.244], RED, { glow: 0.5 }),
    box([0.27, 0.32, 0.012], [0, 0.4, 0.23], STEEL, { r: 0.004 }),
    box([0.035, 0.06, 0.008], [-0.05, 0.47, 0.239], ORANGE, { glow: 0.6, ...row(2, 0.1) }),
    box([0.12, 0.08, 0.008], [0, 0.32, 0.239], IRON),
  ]),
  play('jukebox', 'Jukebox', 'music machine records songs coin retro diner pub bar games room', [0.84, 0.637, 1.52], { solid: true, tints: [{ name: 'Case', tone: WALNUT }], elec: { cls: 'I', fuse: 5, watts: 250, sort: 'stationary' } }, moved([0, 0, 0.012], [
    cut(arch(0.42, 0.06, 1.1), 0.5, [0, 0, -0.08], 't1'),
    box([0.8, 0.06, 0.52], [0, 0.03, -0.05], BLACK),
    cut(band(0.4, 0.07, 0.12, 1.1), 0.07, [0, 0, 0.2], '#e9a63f', { glow: 0.7 }),
    cut(band(0.315, 0.06, 0.12, 1.1), 0.07, [0, 0, 0.2], '#c8463c', { glow: 0.7 }),
    // the records behind glass, and what is on them
    cut(arch(0.255, 0.84, 1.1), 0.03, [0, 0, 0.18], '#1d2a33'),
    rod(0.15, 0.012, [0, 1.1, 0.2], '#101113', { turn: [90, 0, 0] }),
    rod(0.055, 0.016, [0, 1.1, 0.202], '#d9b25a', { turn: [90, 0, 0], glow: 0.3 }),
    box([0.22, 0.014, 0.004], [-0.125, 0.903, 0.197], '#efe6cf', { glow: 0.5, again: [{ n: 2, by: [0.25, 0, 0] }, { n: 2, by: [0, -0.024, 0] }] }),
    // where a song is chosen
    chooser.box([0.51, 0.13, 0.03], [0, 0.065, -0.015], CHROME, { r: 0.006 }),
    chooser.box([0.05, 0.034, 0.012], [-0.19, 0.048, 0.004], '#f0ead9', { glow: 0.2, ...chooser.row(6, 0.076) }),
    chooser.box([0.43, 0.018, 0.008], [0, 0.098, 0.002], '#5b2a24'),
    box([0.5, 0.56, 0.05], [0, 0.42, 0.19], '#5b2a24'),
    box([0.02, 0.56, 0.02], [-0.18, 0.42, 0.222], BRASS, row(4, 0.12)),
    rod(0.1, 0.03, [0, 0.42, 0.23], CHROME, { turn: [90, 0, 0] }),
    rod(0.075, 0.036, [0, 0.42, 0.233], '#e9a63f', { turn: [90, 0, 0], glow: 0.6 }),
  ])),
  play('fruit-machine', 'Fruit machine', 'one arm bandit slot gambling reels coin pub club arcade amusement', [0.68, 0.58, 1.86], { solid: true, tints: [{ name: 'Case', tone: '#7a2f34' }], elec: { cls: 'I', fuse: 5, watts: 200, sort: 'stationary' } }, [
    ...stacked([[-0.29, 0], [0.22, 0], [0.24, 0.02], [0.24, 0.8], [0.29, 0.84], [0.29, 0.87], [0.17, 0.93], [0.12, 1.82], [-0.29, 1.82]], [0.8, 0.93, 1.25], 0.66, 't1'),
    side([[-0.28, 0.02], [0.25, 0.02], [0.25, 0.8], [0.29, 0.85], [0.18, 0.92], [0.13, 1.86], [-0.28, 1.86]], 0.02, -0.33, '#2b2d31', row(2, 0.66)),
    // the reels, and what they have stopped at
    reels.box([0.52, 0.2, 0.012], [0, 0.17, 0.002], BLACK),
    reels.box([0.15, 0.17, 0.01], [-0.165, 0.17, 0.008], '#efe9db', { glow: 0.4, ...reels.row(3, 0.165) }),
    ...[-0.165, 0, 0.165].flatMap((x) => wrote('7', 0.1, reels.at([x, 0.12, 0.014]), RED, { glow: 0.4, turn: [-3.2, 0, 0] })),
    // the board over them
    reels.box([0.58, 0.5, 0.012], [0, 0.58, 0.002], NAVY, { glow: 0.6 }),
    reels.knob(0.151, 0.008, [0, 0.58, 0.01], MUSTARD, { glow: 0.6 }),
    reels.knob(0.11, 0.008, [0, 0.58, 0.014], '#7a2f34', { glow: 0.6 }),
    reels.box([0.07, 0.05, 0.008], [-0.235, 0.39, 0.01], ORANGE, { glow: 0.7, again: [...reels.row(2, 0.47).again, ...reels.row(3, 0, 0.19).again] }),
    reels.box([0.58, 0.07, 0.014], [0, 0.875, 0.002], '#f0d9a0', { glow: 0.7 }),
    press.box([0.6, 0.12, 0.01], [0, 0.067, 0.001], CHARCOAL),
    press.box([0.075, 0.05, 0.016], [-0.22, 0.067, 0.009], '#f0d9a0', { glow: 0.5, r: 0.005, ...press.row(5, 0.11) }),
    box([0.56, 0.42, 0.01], [0, 0.54, 0.24], TEAL, { glow: 0.5 }),
    box([0.42, 0.07, 0.008], [0, 0.66, 0.244], '#f0d9a0', { glow: 0.5 }),
    box([0.42, 0.022, 0.008], [0, 0.55, 0.244], '#e7ecec', { glow: 0.5, ...row(3, 0, -0.065) }),
    // where the money comes out
    box([0.4, 0.13, 0.012], [0, 0.18, 0.241], BLACK),
    box([0.42, 0.05, 0.05], [0, 0.12, 0.26], STAINLESS, { r: 0.008 }),
  ]),
  play('pinball', 'Pinball machine', 'table flipper arcade amusement games room pub retro', [0.72, 1.4, 1.92], { solid: true, above: PINBALL, tints: [{ name: 'Case', tone: NAVY_PAINT }], elec: { cls: 'I', fuse: 5, watts: 250, sort: 'stationary' } }, [
    ...[-1, 1].flatMap((s) => [bar(0.02, [s * 0.24, 0.72, 0.61], [s * 0.265, 0.001, 0.67], CHROME), bar(0.02, [s * 0.24, 0.72, -0.59], [s * 0.265, 0.001, -0.65], CHROME)]),
    side([[-0.68, 0.68], [0.7, 0.63], [0.7, 0.86], [0.66, 0.87], [-0.44, 1.06], [-0.68, 1.06]], 0.58, 0, 't1'),
    table.box([0.52, 1.02, 0.02], [0, 0.55, 0], '#1f4a55', { glow: 0.5 }),
    table.box([0.026, 1.08, 0.04], [-0.273, 0.54, 0.006], CHROME, { r: 0.008, ...table.row(2, 0.546) }),
    box([0.58, 0.045, 0.06], [0, 0.878, 0.67], CHROME, { r: 0.014 }),
    // what the ball meets on its way down
    table.knob(0.05, 0.03, [-0.12, 0.78, 0.02], RED, { glow: 0.4, ...table.row(2, 0.2) }),
    table.knob(0.05, 0.03, [-0.02, 0.62, 0.02], MUSTARD, { glow: 0.4 }),
    table.cut([[-0.24, 0.2], [-0.24, 0.34], [-0.215, 0.34], [-0.215, 0.24], [-0.1, 0.17], [-0.12, 0.13]], 0.022, [0, 0, 0.02], ORANGE, { glow: 0.3 }),
    table.cut([[0.2, 0.2], [0.2, 0.34], [0.175, 0.34], [0.175, 0.24], [0.06, 0.17], [0.08, 0.13]], 0.022, [0, 0, 0.02], ORANGE, { glow: 0.3 }),
    table.cut([[-0.09, 0.15], [-0.1, 0.125], [-0.025, 0.09], [-0.02, 0.1]], 0.02, [0, 0, 0.02], '#f1efe8', { glow: 0.3 }),
    table.cut([[0.054, 0.15], [0.064, 0.125], [-0.011, 0.09], [-0.016, 0.1]], 0.02, [0, 0, 0.02], '#f1efe8', { glow: 0.3 }),
    table.box([0.026, 0.026, 0.008], [-0.11, 0.42, 0.012], '#f0d9a0', { glow: 0.9, r: 0.004, ...table.row(4, 0.06, 0.012) }),
    table.box([0.022, 0.8, 0.02], [0.225, 0.42, 0.016], STEEL),
    // the board at the back, with the score
    box([0.72, 0.82, 0.2], [0, 1.51, -0.6], 't1', { r: 0.008 }),
    box([0.52, 0.1, 0.23], [0, 1.075, -0.56], BLACK),
    box([0.64, 0.54, 0.01], [0, 1.6, -0.498], '#5c3a66', { glow: 0.6 }),
    rod(0.17, 0.006, [-0.08, 1.62, -0.491], MUSTARD, { turn: [90, 0, 0], glow: 0.6 }),
    cut([[-0.24, 0], [0.3, 0.06], [0.05, 0.12], [0.3, 0.26], [-0.02, 0.18], [-0.1, 0.36], [-0.12, 0.16], [-0.3, 0.14]], 0.006, [0, 1.43, -0.486], TEAL, { glow: 0.6 }),
    box([0.64, 0.14, 0.01], [0, 1.21, -0.498], '#16181b'),
    ...wrote('750', 0.09, [0, 1.165, -0.491], ORANGE, { glow: 1 }),
  ]),
  play('grabber', 'Grabber machine with prizes', 'claw crane toy teddy arcade amusement coin seaside shop', [0.8, 0.835, 1.96], { solid: true, tints: [{ name: 'Case', tone: '#a8466b' }], elec: { cls: 'I', fuse: 5, watts: 150, sort: 'stationary' } }, moved([0, 0, 0.002], [
    box([0.8, 0.76, 0.78], [0, 0.38, -0.03], 't1', { r: 0.012 }),
    box([0.8, 0.26, 0.78], [0, 1.83, -0.03], 't1', { r: 0.012 }),
    box([0.045, 1, 0.045], [-0.373, 1.23, 0.333], CHROME, four(0.746, -0.726)),
    box([0.72, 0.96, 0.02], [0, 1.23, -0.39], '#a9cfe0', { glow: 0.3 }),
    box([0.66, 0.16, 0.012], [0, 1.83, 0.362], '#f0d9a0', { glow: 0.7 }),
    cut([[0, 0.055], [-0.016, 0.018], [-0.055, 0.016], [-0.025, -0.01], [-0.036, -0.05], [0, -0.026], [0.036, -0.05], [0.025, -0.01], [0.055, 0.016], [0.016, 0.018]], 0.008, [-0.22, 1.83, 0.369], RED, { glow: 0.5, ...row(3, 0.22) }),
    // what there is to win
    ball([0.19, 0.19, 0.19], [-0.24, 0.83, 0.2], '#d8a95b', row(3, 0.21, 0.01, -0.03)),
    ball([0.19, 0.18, 0.19], [-0.15, 0.84, -0.02], '#6fa0b8', row(2, 0.21, 0, 0.02)),
    ball([0.19, 0.19, 0.19], [-0.25, 0.84, -0.22], '#c77f94', row(2, 0.44, 0.01)),
    box([0.17, 0.17, 0.17], [-0.05, 0.862, -0.16], SAGE, { r: 0.06, turn: [20, 30, 10], ...row(2, 0.26, 0.02, 0.12) }),
    // and what it is won with
    box([0.68, 0.03, 0.05], [0, 1.69, -0.02], STEEL),
    rod(0.008, 0.3, [0.06, 1.53, -0.02], CHROME),
    rod(0.045, 0.07, [0.06, 1.36, -0.02], CHROME),
    ...[90, 210, 330].map((a) => bar(0.009, [0.06 + 0.04 * Math.cos((a * Math.PI) / 180), 1.33, -0.02 + 0.04 * Math.sin((a * Math.PI) / 180)], [0.06 + 0.1 * Math.cos((a * Math.PI) / 180), 1.2, -0.02 + 0.1 * Math.sin((a * Math.PI) / 180)], CHROME)),
    side([[0.35, 0.66], [0.385, 0.7], [0.399, 0.753], [0.323, 0.797], [0.323, 0.75], [0.35, 0.75]], 0.46, 0, 't1'),
    claw.box([0.5, 0.1, 0.02], [0, 0.05, -0.006], CHARCOAL, { r: 0.004 }),
    claw.knob(0.006, 0.05, [-0.12, 0.05, 0.025], CHROME),
    ball([0.036, 0.036, 0.036], claw.at([-0.12, 0.05, 0.06]), BLACK),
    claw.knob(0.022, 0.016, [0.08, 0.05, 0.01], RED, { glow: 0.4 }),
    box([0.26, 0.24, 0.012], [-0.2, 0.3, 0.361], BLACK),
    box([0.16, 0.2, 0.012], [0.2, 0.32, 0.361], STEEL, { r: 0.003 }),
  ])),
  play('air-hockey', 'Air hockey table', 'puck arcade amusement games room youth club', [2.14, 1.2, 1.32], { solid: true, tints: [{ name: 'Case', tone: NAVY_PAINT }], elec: { cls: 'I', fuse: 5, watts: 200, sort: 'stationary' } }, [
    box([0.36, 0.56, 0.78], [-0.66, 0.28, 0], '#2b2d31', { r: 0.01, ...row(2, 1.32) }),
    box([2.14, 0.24, 1.2], [0, 0.66, 0], 't1', { r: 0.03 }),
    box([1.94, 0.02, 1], [0, 0.775, 0], '#eef1f1'),
    box([2.02, 0.05, 0.05], [0, 0.795, 0.515], STAINLESS, { r: 0.012, ...row(2, 0, 0, -1.03) }),
    box([0.05, 0.05, 0.36], [-0.99, 0.795, 0.34], STAINLESS, { r: 0.012, again: [{ n: 2, by: [1.98, 0, 0] }, { n: 2, by: [0, 0, -0.68] }] }),
    box([0.014, 0.004, 1], [0, 0.786, 0], RED),
    box([0.014, 0.004, 1], [-0.45, 0.786, 0], BLUE, row(2, 0.9)),
    lathe([[0.17, 0.784], [0.184, 0.784], [0.184, 0.788], [0.17, 0.788], [0.17, 0.784]], RED),
    lathe([[0, 0], [0.05, 0], [0.05, 0.02], [0.02, 0.026], [0.018, 0.06], [0, 0.064]], RED, { at: [-0.7, 0.785, 0.12] }),
    lathe([[0, 0], [0.05, 0], [0.05, 0.02], [0.02, 0.026], [0.018, 0.06], [0, 0.064]], BLUE, { at: [0.72, 0.785, -0.14] }),
    rod(0.032, 0.01, [-0.24, 0.79, -0.2], ORANGE),
    // the score, over the middle
    rod(0.02, 0.38, [0, 0.97, -0.555], CHROME, row(2, 0, 0, 1.11)),
    box([0.1, 0.18, 1.2], [0, 1.23, 0], 't1', { r: 0.02 }),
  ]),
  play('racing-game', 'Racing game with a seat', 'driving simulator arcade amusement car steering wheel sit down', [0.78, 1.748, 1.92], { solid: true, tints: [{ name: 'Case', tone: '#7a2f34' }], elec: { cls: 'I', fuse: 5, watts: 300, sort: 'stationary' } }, moved([0, 0, -0.014], [
    ...stacked([[-0.86, 0], [0.86, 0], [0.86, 0.1], [0.06, 0.14], [0.02, 0.3], [-0.12, 0.34], [-0.24, 0.92], [-0.34, 1.4], [-0.2, 1.62], [-0.2, 1.92], [-0.86, 1.92]], [0.14, 0.96, 1.4], 0.7, BLACK),
    side([[-0.86, 0], [0, 0], [0, 0.32], [-0.1, 0.98], [-0.24, 1.42], [-0.16, 1.66], [-0.16, 1.9], [-0.86, 1.9]], 0.03, -0.375, 't1', row(2, 0.75)),
    track.box([0.66, 0.44, 0.01], [0, 0.26, 0.002], '#7fa6bd', { glow: 0.6 }),
    track.cut([[-0.33, 0], [0.33, 0], [0.33, 0.2], [-0.33, 0.24]], 0.006, [0, 0.04, 0.009], '#6f8f55', { glow: 0.5 }),
    track.cut([[-0.24, 0], [0.24, 0], [0.02, 0.21], [-0.02, 0.21]], 0.006, [0, 0.04, 0.014], '#4a4e54', { glow: 0.5 }),
    track.cut([[-0.012, 0], [0.012, 0], [0.004, 0.16], [-0.004, 0.16]], 0.006, [0, 0.04, 0.019], '#f1efe8', { glow: 0.5 }),
    track.box([0.15, 0.06, 0.012], [0.03, 0.09, 0.022], RED, { glow: 0.4, r: 0.004 }),
    box([0.66, 0.2, 0.012], [0, 1.77, -0.198], '#f0d9a0', { glow: 0.7 }),
    box([0.66, 0.035, 0.008], [0, 1.72, -0.19], RED, { glow: 0.5 }),
    // the wheel, and the seat that faces it
    box([0.62, 0.1, 0.22], [0, 0.8, -0.12], CHARCOAL, { r: 0.02 }),
    bar(0.026, [0, 0.82, -0.08], [0, 0.867, 0.043], STEEL),
    lathe([[0.135, -0.014], [0.151, -0.008], [0.151, 0.008], [0.135, 0.014], [0.127, 0], [0.135, -0.014]], '#1b1c1e', { at: [0, 0.868, 0.045], turn: [70, 0, 0] }),
    box([0.25, 0.02, 0.03], [0, 0.868, 0.043], STEEL, { turn: [70, 0, 0] }),
    box([0.5, 0.24, 0.5], [0, 0.24, 0.5], CHARCOAL, { r: 0.03 }),
    box([0.46, 0.13, 0.5], [0, 0.38, 0.48], 't1', { r: 0.05 }),
    box([0.46, 0.72, 0.13], [0, 0.76, 0.76], 't1', { r: 0.05, turn: [12, 0, 0] }),
    box([0.09, 0.5, 0.2], [-0.2, 0.7, 0.68], BLACK, { r: 0.04, turn: [12, 0, 0], ...row(2, 0.4) }),
  ])),
  play('music-keyboard', 'Keyboard on a stand', 'electric piano organ synthesiser music keys band school', [0.98, 0.36, 1.003], { elec: { cls: 'II', fuse: 3, watts: 15, sort: 'portable' } }, [
    bar(0.017, [-0.3, 0.017, -0.018], [0.3, 0.742, -0.018], BLACK),
    bar(0.017, [0.3, 0.017, 0.018], [-0.3, 0.742, 0.018], BLACK),
    rod(0.017, 0.36, [-0.3, 0.017, 0], BLACK, { turn: [90, 0, 0], ...row(2, 0.6) }),
    rod(0.017, 0.28, [-0.3, 0.742, 0], BLACK, { turn: [90, 0, 0], ...row(2, 0.6) }),
    box([0.98, 0.07, 0.3], [0, 0.794, 0], '#2b2d31', { r: 0.01 }),
    ...keys(4, 0.9, 0.14, 0.83, 0.142),
    box([0.94, 0.014, 0.13], [0, 0.832, -0.075], CHARCOAL),
    box([0.16, 0.006, 0.05], [0, 0.839, -0.08], '#7fc4d2', { glow: 0.6 }),
    box([0.016, 0.008, 0.012], [-0.32, 0.841, -0.06], LIGHT_GREY, row(6, 0.036)),
    box([0.1, 0.004, 0.09], [0.36, 0.839, -0.08], GREY),
    face(18, 0.83, -0.12).box([0.5, 0.18, 0.006], [0, 0.09, 0], CHARCOAL),
  ]),
  play('digital-piano', 'Piano, digital', 'electric keyboard music keys pedals school lounge', [1.379, 0.41, 1.046], { solid: true, top: true, tints: [{ name: 'Case', tone: DARK_WOOD }], elec: { cls: 'II', fuse: 3, watts: 30, sort: 'stationary' } }, moved([0, 0, 0.005], [
    side([[-0.2, 0], [0.18, 0], [0.18, 0.05], [-0.06, 0.07], [-0.06, 0.56], [0.2, 0.6], [0.2, 0.74], [-0.02, 0.76], [-0.02, 0.86], [-0.2, 0.86]], 0.035, -0.672, 't1', row(2, 1.344)),
    box([1.31, 0.09, 0.36], [0, 0.64, 0.01], 't1'),
    box([1.31, 0.152, 0.17], [0, 0.761, -0.1], 't1'),
    box([1.31, 0.022, 0.2], [0, 0.845, -0.11], 't1', { r: 0.004 }),
    box([1.31, 0.46, 0.02], [0, 0.37, -0.13], 't1'),
    ...keys(5, 1.24, 0.15, 0.69, 0.18),
    box([1.24, 0.03, 0.006], [0, 0.7, 0.026], RED),
    box([1.31, 0.07, 0.05], [0, 0.05, -0.05], 't1'),
    box([0.03, 0.012, 0.09], [-0.07, 0.05, 0.01], BRASS, row(3, 0.07)),
    face(20, 0.856, -0.09).box([0.6, 0.2, 0.01], [0, 0.1, 0], 't1'),
  ])),
  play('guitar-amp', 'Guitar amplifier', 'amp speaker combo electric bass music band practice', [0.6, 0.279, 0.516], { elec: { cls: 'I', fuse: 5, watts: 100, sort: 'portable', lead: { detachable: true } } }, moved([0, 0, 0.002], [
    box([0.05, 0.016, 0.05], [-0.24, 0.008, 0.08], BLACK, four(0.48, -0.18)),
    box([0.6, 0.47, 0.25], [0, 0.251, -0.008], '#26282b', { r: 0.014 }),
    box([0.55, 0.32, 0.01], [0, 0.2, 0.118], CREAM, { r: 0.003 }),
    box([0.53, 0.3, 0.01], [0, 0.2, 0.122], '#7a6a4f', { r: 0.003 }),
    box([0.55, 0.075, 0.01], [0, 0.42, 0.118], BRASS),
    rod(0.014, 0.018, [-0.22, 0.42, 0.128], BLACK, { turn: [90, 0, 0], ...row(6, 0.065) }),
    box([0.02, 0.02, 0.006], [0.2, 0.42, 0.125], '#d8523f', { glow: 0.9 }),
    box([0.03, 0.02, 0.03], [-0.11, 0.494, -0.01], BRASS, row(2, 0.22)),
    box([0.24, 0.014, 0.028], [0, 0.509, -0.01], BLACK, { r: 0.006 }),
    // open at the back, so that the loudspeaker is seen in it
    box([0.54, 0.22, 0.004], [0, 0.21, -0.134], '#0b0b0c'),
    rod(0.098, 0.004, [0, 0.21, -0.1365], '#4a4e54', { turn: [90, 0, 0] }),
    rod(0.046, 0.006, [0, 0.21, -0.1395], LIGHT_GREY, { turn: [90, 0, 0] }),
  ])),
  play('mixing-desk', 'Mixing desk', 'sound mixer audio console faders band stage hall church studio', [0.5, 0.48, 0.12], { stands: 'top', above: MIXER, elec: { cls: 'I', fuse: 5, watts: 40, sort: 'movable', lead: { detachable: true } } }, [
    side([[-0.236, 0.004], [0.236, 0.004], [0.236, 0.049], [-0.18, 0.108], [-0.236, 0.108]], 0.47, 0, '#33363b'),
    side([[-0.24, 0], [0.24, 0], [0.24, 0.056], [-0.18, 0.12], [-0.24, 0.12]], 0.016, -0.242, WALNUT, row(2, 0.484)),
    faders.box([0.006, 0.14, 0.004], [-0.18, 0.1, 0], BLACK, faders.row(6, 0.062)),
    faders.box([0.026, 0.032, 0.018], [-0.18, 0.075, 0.007], WHITE, faders.row(3, 0.062, 0.022)),
    faders.box([0.026, 0.032, 0.018], [0.006, 0.12, 0.007], WHITE, faders.row(3, 0.062, -0.02)),
    faders.box([0.026, 0.026, 0.018], [-0.18, 0.22, 0.007], TEAL, { r: 0.008, ...faders.row(6, 0.062) }),
    faders.box([0.026, 0.026, 0.018], [-0.18, 0.275, 0.007], MUSTARD, { r: 0.008, ...faders.row(6, 0.062) }),
    faders.box([0.014, 0.14, 0.004], [0.19, 0.2, 0], '#6fbf6a', { glow: 0.8, ...faders.row(2, 0.022) }),
    box([0.42, 0.006, 0.03], [0, 0.109, -0.208], BLACK),
  ]),
  play('smoke-machine', 'Smoke machine', 'fog haze disco party stage theatre band dj effect halloween', [0.216, 0.361, 0.256], { elec: { cls: 'I', fuse: 5, watts: 400, sort: 'portable', lead: { detachable: true } } }, moved([0, 0, 0.018], [
    box([0.03, 0.034, 0.03], [-0.06, 0.017, 0.09], BLACK, four(0.12, -0.18)),
    box([0.17, 0.14, 0.25], [0, 0.1, 0], '#2b2d31', { r: 0.006 }),
    box([0.156, 0.126, 0.006], [0, 0.1, 0.126], '#4a4f55'),
    box([0.1, 0.006, 0.005], [0, 0.052, 0.13], BLACK, row(3, 0, 0.012)),
    rod(0.03, 0.012, [0, 0.12, 0.134], CHROME, { turn: [90, 0, 0] }),
    rod(0.013, 0.03, [0, 0.12, 0.146], BRASS, { turn: [90, 0, 0] }),
    box([0.014, 0.014, 0.006], [-0.056, 0.144, 0.13], '#d8523f', { glow: 1 }),
    box([0.014, 0.014, 0.006], [0.056, 0.144, 0.13], '#6fbf6a', { glow: 1 }),
    // what it is carried or hung by
    box([0.012, 0.16, 0.034], [-0.091, 0.17, 0.02], STEEL, row(2, 0.182)),
    box([0.194, 0.012, 0.034], [0, 0.25, 0.02], STEEL),
    rod(0.018, 0.012, [-0.102, 0.11, 0.02], BLACK, { turn: [0, 0, 90], ...row(2, 0.204) }),
    // the tank at the back, half full
    box([0.15, 0.01, 0.1], [0, 0.034, -0.15], '#2b2d31'),
    box([0.13, 0.055, 0.07], [0, 0.066, -0.16], '#6fb3c4', { glow: 0.2 }),
    box([0.126, 0.05, 0.066], [0, 0.116, -0.16], '#dfe9ec', { r: 0.004 }),
    rod(0.018, 0.014, [0, 0.147, -0.16], BLACK),
  ])),
  play('moving-light', 'Moving light for a stage', 'head disco beam wash club theatre band dj colour dmx', [0.305, 0.306, 0.457], { elec: { cls: 'I', fuse: 5, watts: 200, sort: 'portable', lead: { detachable: true } } }, [
    box([0.04, 0.012, 0.04], [-0.12, 0.006, 0.09], IRON, four(0.24, -0.18)),
    box([0.3, 0.09, 0.25], [0, 0.055, 0], BLACK, { r: 0.01 }),
    box([0.08, 0.034, 0.005], [-0.07, 0.058, 0.125], '#7fc4e0', { glow: 0.9 }),
    box([0.016, 0.014, 0.006], [0.01, 0.058, 0.125], LIGHT_GREY, row(4, 0.028)),
    rod(0.08, 0.016, [0, 0.106, 0], CHARCOAL),
    box([0.3, 0.036, 0.1], [0, 0.13, 0], '#33363b', { r: 0.01 }),
    side([[-0.05, 0.13], [0.05, 0.13], [0.046, 0.3], [0.022, 0.36], [-0.022, 0.36], [-0.046, 0.3]], 0.035, -0.135, '#33363b', row(2, 0.27)),
    rod(0.03, 0.036, [-0.101, 0.31, 0], STEEL, { turn: [0, 0, 90], ...row(2, 0.202) }),
    // the head, looking up and out
    ...([[-0.12, 0.05, 0.06, 0.085, CHARCOAL], [0, 0.2, 0.085, 0.085, CHARCOAL], [0.107, 0.03, 0.093, 0.093, '#26282c']] as const).map(([out, long, r, top, tone]) => rod(r, long, [0, 0.31 + out * 0.6, out * 0.8], tone, { turn: [53.13, 0, 0], top })),
    rod(0.078, 0.008, [0, 0.384, 0.0984], '#8a6cff', { turn: [53.13, 0, 0], glow: 1 }),
  ]),
  play('microphone', 'Microphone on a stand, with its receiver', 'mic wireless singing karaoke speech stage hall church radio band', [0.636, 0.302, 1.573], { elec: { cls: 'II', fuse: 3, watts: 10, sort: 'portable' } }, moved([-0.167, 0, 0], [
    lathe([[0, 0], [0.146, 0], [0.151, 0.008], [0.146, 0.018], [0.03, 0.03], [0, 0.03]], '#2b2d31'),
    rod(0.011, 0.86, [0, 0.45, 0], BLACK),
    rod(0.016, 0.05, [0, 0.88, 0], CHARCOAL),
    rod(0.007, 0.62, [0, 1.2, 0], CHROME),
    bar(0.013, [0, 1.44, -0.05], [0, 1.53, 0.06], BLACK, { top: 0.018 }),
    ball([0.056, 0.056, 0.056], [0, 1.545, 0.078], '#8d9297'),
    box([0.03, 0.05, 0.03], [0, 1.49, 0], BLACK, { r: 0.006 }),
    box([0.22, 0.05, 0.17], [0.36, 0.025, 0], '#2b2d31', { r: 0.004 }),
    box([0.07, 0.024, 0.004], [0.33, 0.027, 0.086], '#7fc4d2', { glow: 0.7 }),
    rod(0.009, 0.01, [0.43, 0.027, 0.089], CHROME, { turn: [90, 0, 0] }),
    bar(0.005, [0.27, 0.03, -0.09], [0.24, 0.22, -0.09], BLACK),
    bar(0.005, [0.45, 0.03, -0.09], [0.48, 0.22, -0.09], BLACK),
  ])),
  play('electronic-drums', 'Drum kit, electronic', 'electric drumkit drummer pads practice music band percussion quiet', [1.36, 0.715, 1.159], { elec: { cls: 'II', fuse: 3, watts: 20, sort: 'movable' } }, moved([0.05, 0, -0.066], [
    rod(0.019, 0.7, [-0.55, 0.35, -0.12], CHARCOAL, row(2, 1.1)),
    rod(0.019, 0.8, [-0.3, 0.4, 0.26], CHARCOAL, row(2, 0.6)),
    bar(0.016, [-0.55, 0.68, -0.12], [-0.3, 0.74, 0.26], CHARCOAL),
    bar(0.016, [0.55, 0.68, -0.12], [0.3, 0.74, 0.26], CHARCOAL),
    rod(0.016, 0.6, [0, 0.74, 0.26], CHARCOAL, { turn: [0, 0, 90] }),
    // what is hit, each on an arm of its own: small ones over it, large ones at the sides, and thin ones up on rods
    bar(0.012, [-0.28, 0.745, 0.255], [-0.28, 0.795, 0.145], CHROME, row(3, 0.28)),
    rod(0.13, 0.045, [-0.28, 0.81, 0.14], '#c3c7ca', { turn: [-20, 0, 0], ...row(3, 0.28) }),
    bar(0.012, [-0.55, 0.64, -0.12], [-0.33, 0.672, -0.14], CHROME),
    rod(0.15, 0.045, [-0.32, 0.7, -0.14], '#c3c7ca', { turn: [-6, 0, 0] }),
    rod(0.15, 0.045, [0.46, 0.72, -0.12], '#c3c7ca', { turn: [-12, 0, 0] }),
    rod(0.13, 0.016, [-0.6, 0.86, -0.1], '#3a3d42', { turn: [-6, 0, 0] }),
    bar(0.01, [-0.55, 0.69, -0.12], [-0.6, 0.86, -0.1], CHROME),
    rod(0.17, 0.014, [-0.46, 1.1, 0.26], '#3a3d42', { turn: [-18, 0, 0], ...row(2, 0.92) }),
    bar(0.01, [-0.3, 0.78, 0.27], [-0.46, 1.1, 0.26], CHROME),
    bar(0.01, [0.3, 0.78, 0.27], [0.46, 1.1, 0.26], CHROME),
    rod(0.15, 0.05, [0, 0.31, 0.16], '#c3c7ca', { turn: [90, 0, 0] }),
    box([0.3, 0.02, 0.36], [0, 0.01, 0.02], CHARCOAL, { r: 0.006 }),
    box([0.05, 0.3, 0.04], [0, 0.16, 0.19], CHARCOAL),
    bar(0.012, [-0.44, 0.707, 0.05], [-0.5, 0.75, 0.055], CHROME),
    box([0.2, 0.05, 0.14], [-0.52, 0.76, 0.06], BLACK, { r: 0.008, turn: [-22, 0, 0] }),
  ])),
]
