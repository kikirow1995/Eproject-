// Couches, trolleys and chairs for a surgery, a ward, a care home or a salon.

import type { LibThing } from '../library'
import type { P2, Shape } from '../look3'
import { arc, bent, carcass, castors, GAP, lying, oblong, plan, side, star, times } from './office'
import { wrote } from './shaped'
import { folds, lean, pleats } from './shop'
import { fronted } from './storage'
import { BLACK, BRASS, CHARCOAL, CHROME, GREEN, GREY, LIGHT_GREY, OAK, RED, RUBBER, STAINLESS, STEEL, WHITE, WHITE_GOODS, YELLOW } from './tones'
import { ball, box, cut, family, four, lathe, rod, row } from './write'

const med = family('item', 'Health and beauty', 'MED')
const salon = family('item', 'Health and beauty', 'SAL')
const stool = family('item', 'Seating', 'STL')
const chair = family('item', 'Seating', 'CHR')

const COVER = { name: 'Cover', tone: '#3f6180' }
const LEATHER = { name: 'Cover', tone: '#2c2a2a' }
const CURTAIN = { name: 'Curtain', tone: '#7fa3ad' }

/** The track of a curtain round a bed, from above: out from the wall, round a corner, along the foot of the bed and back. */
const TRACK = bent([[-1.06, -1.11], [-1.06, 0.88], ...arc(0.2, -72, -18, 2, [-0.86, 0.86]), [-0.88, 1.06], [0.88, 1.06], ...arc(0.2, 18, 72, 2, [0.86, 0.86]), [1.06, 0.88], [1.06, -1.11]], 0.024)

/** A tyre or a rim: how far out it goes, how wide it is, and how thick. */
const tyre = (r: number, wide: number, thick: number): P2[] => [[r - thick, -wide / 2], [r, -wide / 2], [r, wide / 2], [r - thick, wide / 2], [r - thick, -wide / 2]]

/** Half of a saddle, on the right or, with -1, on the left: high along the middle, falling away to the side, and a little higher behind. A second one, `k` as big and so far `up` on the first, takes the hardness off its edge. */
const saddle = (s: number, k: number, thick: number, up: number): Shape => {
  const half: P2[] = [[0.004, -0.15], [0.05, -0.175], [0.12, -0.175], [0.17, -0.145], [0.19, -0.085], [0.175, -0.01], [0.135, 0.06], [0.095, 0.125], [0.065, 0.165], [0.03, 0.175], [0.004, 0.155]]
  return cut(half.map(([x, z]): P2 => [s * (0.095 + (x - 0.095) * k), z * k - 0.02 * (1 - k)]), thick, [s * 0.24 * up, 0.6 + 0.965 * up, 0.1 * up], 't1', { turn: [96, 0, s * -14] })
}

/** Five legs on wheels round a pole. The one in front reaches further than the two behind, so the pole stands a little back from the middle: `z` gives how far. */
const five = (r: number, tone: string, z = -0.021): Shape[] =>
  [0, 72, 144, 216, 288].flatMap((a): Shape[] => {
    const [x, y] = [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)]
    return [
      box([0.04, 0.03, r - 0.02], [x * r * 0.5, 0.085, y * r * 0.5 + z], tone, { r: 0.011, turn: [6, a, 0] }),
      rod(0.03, 0.045, [x * (r - 0.03), 0.03, y * (r - 0.03) + z], BLACK, { turn: [90, a - 90, 0] }),
    ]
  })

export const HEALTH: LibThing[] = [
  // ───────────────────────── The surgery and the ward ─────────────────────────
  med('treatment-couch', 'Treatment couch', 'doctor surgery examination bed clinic physio medical gp paper roll', [1.87, 0.64, 0.949], { solid: true, tints: [COVER, { name: 'Frame', tone: '#d5d8d9' }] }, [
    box([1.24, 0.08, 0.64], [0.315, 0.69, 0], 't1', { r: 0.024 }),
    box([0.64, 0.08, 0.64], [-0.6, 0.795, 0], 't1', { r: 0.024, turn: [0, 0, -22] }),
    // paper, off a roll at the head
    cut(bent([[-0.862, 0.946], [-0.332, 0.732], [0.92, 0.732]], 0.006), 0.5, [0, 0, 0], WHITE),
    rod(0.045, 0.52, [-0.89, 0.855, 0], WHITE, { turn: [90, 0, 0] }),
    box([1.7, 0.05, 0.04], [0.035, 0.625, 0.25], 't2', row(2, 0, 0, -0.5)),
    box([0.04, 0.05, 0.46], [-0.735, 0.625, 0], 't2', row(2, 1.54)),
    box([0.04, 0.56, 0.04], [-0.735, 0.34, 0.25], 't2', four(1.54, -0.5)),
    box([0.04, 0.03, 0.46], [-0.735, 0.16, 0], 't2', row(2, 1.54)),
    box([1.5, 0.03, 0.03], [0.035, 0.16, 0], 't2'),
    box([0.024, 0.14, 0.024], [-0.6, 0.7, 0.25], 't2', { turn: [0, 0, 14], ...row(2, 0, 0, -0.5) }),
    { ...castors(0, 0.25, 0.036), at: [-0.735, 0.036, 0.25], ...four(1.54, -0.5) },
  ]),
  med('dressing-trolley', 'Dressing trolley', 'nurse hospital surgery steel instruments clinic treatment medical', [0.624, 0.47, 0.98], {}, [
    box([0.024, 0.76, 0.024], [-0.3, 0.46, 0.2], CHROME, four(0.6, -0.4)),
    box([0.6, 0.02, 0.42], [0, 0.8, 0], STAINLESS, { r: 0.004 }),
    box([0.6, 0.02, 0.42], [0, 0.32, 0], STAINLESS, { r: 0.004 }),
    // a rail round three sides of each shelf
    box([0.6, 0.014, 0.014], [0, 0.836, -0.2], CHROME, row(2, 0, -0.48)),
    box([0.014, 0.014, 0.4], [-0.3, 0.836, 0], CHROME, times(row(2, 0.6), row(2, 0, -0.48))),
    lathe([[0, 0], [0.07, 0], [0.085, 0.045], [0.078, 0.045], [0.064, 0.008], [0, 0.008]], CHROME, { at: [-0.17, 0.81, 0.06] }),
    box([0.22, 0.1, 0.12], [0.12, 0.861, -0.08], '#8fb7c4', { r: 0.004 }),
    box([0.09, 0.008, 0.05], [0.12, 0.914, -0.08], WHITE),
    lathe([[0.032, 0], [0.032, 0.11], [0.013, 0.13], [0.013, 0.17], [0, 0.17]], '#4a7d9a', { at: [-0.2, 0.81, -0.11], ...row(2, 0.085) }),
    box([0.24, 0.02, 0.16], [0.14, 0.82, 0.1], WHITE, { r: 0.006 }),
    box([0.012, 0.01, 0.13], [0.08, 0.834, 0.1], CHROME, { turn: [0, 12, 0], ...row(3, 0.05) }),
    box([0.42, 0.14, 0.3], [0, 0.4, 0], '#dfe3e2', { r: 0.014 }),
    castors(0.29, 0.19, 0.045),
  ]),
  med('drip-stand', 'Drip stand', 'iv pole infusion hospital ward bag fluid saline nurse', [0.565, 0.537, 1.97], {}, [
    ...five(0.29, CHARCOAL),
    rod(0.04, 0.07, [0, 0.11, -0.021], CHARCOAL, { top: 0.026 }),
    rod(0.014, 1.84, [0, 1.05, -0.021], CHROME),
    rod(0.022, 0.06, [0, 1.1, -0.021], BLACK),
    cut(bent([[-0.13, 1.97], [-0.13, 1.93], [-0.1, 1.915], [0.1, 1.915], [0.13, 1.93], [0.13, 1.97]], 0.01), 0.01, [0, 0, -0.021], CHROME),
    box([0.12, 0.19, 0.036], [-0.125, 1.8, -0.021], '#dce8ec', { r: 0.014 }),
    box([0.08, 0.09, 0.006], [-0.125, 1.8, -0.003], '#4a7d9a'),
    box([0.006, 0.05, 0.006], [-0.125, 1.91, -0.021], CHROME),
    rod(0.012, 0.07, [-0.125, 1.672, -0.021], '#dce8ec', { top: 0.014 }),
    cut(bent([[-0.125, 1.65], [-0.12, 1.36], [-0.07, 1.14], [0.02, 1.08], [0.1, 1.16], [0.11, 1.3]], 0.006), 0.008, [0, 0, -0.007], '#e4ecee'),
  ]),
  med('privacy-curtain', 'Privacy curtain round a bed', 'hospital ward cubicle bay track screen clinic drape blind', [2.22, 2.22, 2.02], { stands: 'wall', h: 0.3, tints: [CURTAIN], above: plan([
    TRACK, folds(-1.04, 0.86, 15, 0.09).map(([a, b]): P2 => [b + 1.06, a]), folds(0.22, 0.86, 7, 0.09).map(([a, b]): P2 => [a, b + 1.06]), folds(-1.04, -0.76, 8, 0.084).map(([a, b]): P2 => [b - 1.06, a]),
  ]) }, [
    lying(TRACK, 0.03, 2.0, WHITE),
    ...[-0.72, 0.72].map((x) => rod(0.008, 0.02, [x, 2.01, 1.06], WHITE)),
    // drawn all along one side and part of the way along the foot; the top of it is net, to let the air through
    ...([[0, 1.5, 't1'], [1.5, 1.986, '#dfe6e6']] as const).flatMap(([foot, head, tone]) => [
      ...pleats([1.06, -1.04], [1.06, 0.86], 11, 0.036, [foot, head], tone, foot > 0),
      ...pleats([0.22, 1.06], [0.86, 1.06], 5, 0.036, [foot, head], tone, foot > 0),
      ...pleats([-1.06, -1.04], [-1.06, -0.76], 5, 0.036, [foot, head], tone, foot > 0),
    ]),
  ]),
  med('wheelchair-ramp', 'Ramp for a wheelchair', 'portable disabled access door step threshold scooter aluminium', [0.86, 1.2, 0.19], { above: plan([oblong(0, 0, 0.86, 1.2), oblong(0, 0, 0.77, 1.2), ...[0, 1, 2, 3, 4, 5, 6].map((i) => oblong(0, 0.49 - i * 0.16, 0.74, 0.05))]) }, [
    side([[0.6, 0], [0.6, 0.012], [-0.6, 0.15], [-0.6, 0.12], [0.45, 0]], 0.8, [0, 0, 0], STAINLESS),
    side([[0.56, 0], [0.56, 0.04], [-0.6, 0.19], [-0.6, 0]], 0.03, [-0.415, 0, 0], STEEL, row(2, 0.83)),
    // strips across it that a foot does not slip on
    box([0.74, 0.006, 0.05], [0, 0.0275, 0.49], CHARCOAL, { turn: [6.56, 0, 0], ...row(7, 0, 0.0184, -0.16) }),
  ]),
  med('screen-on-wheels', 'Screen on wheels, three panels', 'folding privacy hospital ward surgery medical divider curtain', [1.719, 0.282, 1.75], { tints: [CURTAIN] }, [
    ...([[-0.575, 0, 22], [0, 0, -22], [0.575, 0, 22]] as const).flatMap(([x, z, a]): Shape[] => [
      cut(bent([[-0.29, 0.06], [-0.29, 1.72], [-0.27, 1.738], [0.27, 1.738], [0.29, 1.72], [0.29, 0.06]], 0.024), 0.024, [x, 0, z], CHROME, { turn: [0, a, 0] }),
      box([0.56, 0.02, 0.02], [x, 0.24, z], CHROME, { turn: [0, a, 0] }),
      box([0.54, 1.44, 0.01], [x, 0.98, z], 't1', { turn: [0, a, 0] }),
    ]),
    ...[-0.86, -0.3, 0.3, 0.86].map((x, i) => rod(0.034, 0.024, [x * 0.985, 0.034, i % 2 ? -0.107 : 0.107], BLACK, { turn: [0, 0, 90] })),
  ]),

  med('wheelchair', 'Wheelchair', 'folding hospital mobility disabled self propelled attendant airport', [0.634, 0.965, 0.915], { tints: [{ name: 'Cover', tone: '#2b2d33' }, { name: 'Frame', tone: '#5b6269' }] }, [
    // the big wheels, each with a rim to push it by, and spokes right across
    lathe(tyre(0.3, 0.03, 0.026), RUBBER, { at: [-0.285, 0.3, -0.182], turn: [0, 0, 90], ...row(2, 0.57) }),
    lathe(tyre(0.255, 0.028, 0.01), CHROME, { at: [-0.303, 0.3, -0.182], turn: [0, 0, 90], ...row(2, 0.606) }),
    ...[60, 120, 180].map((a) => box([0.008, 0.56, 0.008], [-0.286, 0.3, -0.182], CHROME, { turn: [a, 0, 0], ...row(2, 0.572) })),
    rod(0.028, 0.09, [-0.265, 0.3, -0.182], '#4a4f55', { turn: [0, 0, 90], ...row(2, 0.53) }),
    // each side: a post with a handle, a rail that turns down to the foot plate, and an arm
    side(bent([[-0.22, 0.28], [-0.22, 0.86], [-0.26, 0.9], [-0.4, 0.9]], 0.022), 0.022, [-0.225, 0, -0.042], 't2', row(2, 0.45)),
    side(bent([[-0.22, 0.46], [0.24, 0.46], [0.3, 0.42], [0.4, 0.13]], 0.022), 0.022, [-0.225, 0, -0.042], 't2', row(2, 0.45)),
    side(bent([[-0.22, 0.7], [0.12, 0.7], [0.17, 0.66], [0.17, 0.2]], 0.022), 0.022, [-0.225, 0, -0.042], 't2', row(2, 0.45)),
    box([0.03, 0.03, 0.12], [-0.225, 0.9, -0.402], BLACK, { r: 0.008, ...row(2, 0.45) }),
    box([0.05, 0.03, 0.27], [-0.225, 0.72, -0.092], BLACK, { r: 0.01, ...row(2, 0.45) }),
    box([0.008, 0.2, 0.34], [-0.225, 0.58, -0.072], '#33363b', row(2, 0.45)),
    box([0.43, 0.05, 0.43], [0, 0.49, -0.022], 't1', { r: 0.018 }),
    box([0.43, 0.42, 0.034], [0, 0.69, -0.254], 't1', { r: 0.014 }),
    box([0.48, 0.02, 0.02], [0, 0.378, -0.172], 't2', { turn: [0, 0, 19] }),
    box([0.48, 0.02, 0.02], [0, 0.378, -0.194], 't2', { turn: [0, 0, -19] }),
    rod(0.085, 0.03, [-0.225, 0.085, 0.148], RUBBER, { turn: [0, 0, 90], ...row(2, 0.45) }),
    box([0.044, 0.06, 0.03], [-0.225, 0.2, 0.138], 't2', row(2, 0.45)),
    box([0.18, 0.016, 0.15], [-0.128, 0.125, 0.408], BLACK, { r: 0.004, turn: [-10, 0, 0], ...row(2, 0.256) }),
  ]),
  med('commode', 'Commode chair', 'toilet bedside elderly care home disabled pan hospital ward', [0.545, 0.497, 0.931], { tints: [COVER] }, [
    side(bent([[0.22, 0.012], [0.22, 0.64], [0.2, 0.66], [-0.2, 0.66]], 0.024), 0.024, [-0.25, 0, 0.009], CHROME, row(2, 0.5)),
    side(bent([[-0.24, 0.012], [-0.2, 0.46], [-0.24, 0.93]], 0.024), 0.024, [-0.25, 0, 0.009], CHROME, row(2, 0.5)),
    box([0.5, 0.02, 0.02], [0, 0.42, 0.229], CHROME, row(2, 0, 0, -0.42)),
    box([0.476, 0.06, 0.45], [0, 0.46, 0.024], 't1', { r: 0.02 }),
    box([0.476, 0.3, 0.05], [0, 0.77, -0.196], 't1', { r: 0.02, turn: [-5, 0, 0] }),
    box([0.045, 0.03, 0.32], [-0.25, 0.68, 0.039], BLACK, { r: 0.01, ...row(2, 0.5) }),
    // the pan, that slides out from under the seat
    lathe([[0, 0.24], [0.11, 0.24], [0.145, 0.4], [0.165, 0.404], [0.165, 0.436], [0, 0.436]], '#dfe3e2', { at: [0, 0, 0.029] }),
    box([0.12, 0.02, 0.05], [0, 0.395, 0.209], '#dfe3e2', { r: 0.006 }),
    rod(0.018, 0.034, [-0.25, 0.017, 0.229], BLACK, row(2, 0.5)),
    rod(0.018, 0.034, [-0.25, 0.017, -0.23], BLACK, row(2, 0.5)),
  ]),
  med('walking-frame', 'Walking frame', 'zimmer mobility elderly care home aid hospital physio', [0.65, 0.511, 0.821], {}, [
    side(bent([[0.2, 0.05], [0.16, 0.72], [0.1, 0.8], [-0.1, 0.8], [-0.17, 0.72], [-0.23, 0.01]], 0.026), 0.026, [-0.29, 0, -0.006], CHROME, row(2, 0.58)),
    box([0.038, 0.038, 0.15], [-0.29, 0.802, -0.006], BLACK, { r: 0.012, ...row(2, 0.58) }),
    box([0.56, 0.024, 0.024], [0, 0.66, 0.157], CHROME, { r: 0.007 }),
    box([0.56, 0.024, 0.024], [0, 0.34, 0.176], CHROME, { r: 0.007 }),
    box([0.022, 0.022, 0.38], [-0.29, 0.34, -0.014], CHROME, { r: 0.006, ...row(2, 0.58) }),
    // wheels in front, and rubber feet behind that stop it
    rod(0.062, 0.022, [-0.314, 0.062, 0.194], BLACK, { turn: [0, 0, 90], ...row(2, 0.628) }),
    rod(0.021, 0.05, [-0.29, 0.025, -0.234], BLACK, row(2, 0.58)),
  ]),
  stool('perching-stool', 'Perching stool with arms', 'elderly care home kitchen disabled high sloping seat aid', [0.526, 0.522, 0.99], { tints: [COVER] }, [
    side(bent([[0.24, 0.012], [0.16, 0.6], [0.14, 0.86], [-0.14, 0.86], [-0.16, 0.6], [-0.24, 0.012]], 0.024), 0.024, [-0.24, 0, 0], CHROME, row(2, 0.48)),
    box([0.46, 0.022, 0.022], [0, 0.32, 0.19], CHROME, row(2, 0, 0, -0.38)),
    box([0.46, 0.022, 0.022], [0, 0.58, 0.155], CHROME, row(2, 0, 0.05, -0.31)),
    box([0.42, 0.06, 0.38], [0, 0.645, 0.01], 't1', { r: 0.024, turn: [8, 0, 0] }),
    box([0.42, 0.2, 0.05], [0, 0.89, -0.15], 't1', { r: 0.022, turn: [-6, 0, 0] }),
    box([0.022, 0.24, 0.022], [-0.15, 0.76, -0.17], CHROME, row(2, 0.3)),
    box([0.046, 0.036, 0.26], [-0.24, 0.876, 0], BLACK, { r: 0.012, ...row(2, 0.48) }),
    rod(0.021, 0.04, [-0.24, 0.02, 0.24], BLACK, four(0.48, -0.48)),
  ]),
  chair('shower-chair', 'Shower chair on wheels', 'commode wet room bathroom disabled carer hospital toilet hygiene', [0.53, 0.816, 0.963], { tints: [{ name: 'Back', tone: '#4f86a6' }] }, [
    side(bent([[0.2, 0.16], [0.2, 0.5], [-0.24, 0.5], [-0.24, 0.16]], 0.028), 0.028, [-0.24, 0, -0.062], WHITE_GOODS, row(2, 0.48)),
    side(bent([[-0.2, 0.5], [-0.24, 0.9], [-0.34, 0.95]], 0.028), 0.028, [-0.24, 0, -0.062], WHITE_GOODS, row(2, 0.48)),
    side(bent([[-0.22, 0.72], [0.1, 0.72], [0.14, 0.68], [0.14, 0.5]], 0.026), 0.026, [-0.24, 0, -0.062], WHITE_GOODS, row(2, 0.48)),
    box([0.46, 0.026, 0.026], [0, 0.22, -0.302], WHITE_GOODS),
    // open in front, for washing
    lying([[-0.22, -0.292], [0.22, -0.292], [0.22, 0.178], [0.08, 0.178], [0.07, -0.042], [0, -0.092], [-0.07, -0.042], [-0.08, 0.178], [-0.22, 0.178]], 0.04, 0.53, '#e4e7e8'),
    box([0.45, 0.36, 0.014], [0, 0.73, -0.294], 't1', { r: 0.005, turn: [-5, 0, 0] }),
    side(bent([[0.2, 0.3], [0.32, 0.12], [0.44, 0.12]], 0.022), 0.022, [-0.15, 0, -0.062], WHITE_GOODS, row(2, 0.3)),
    box([0.46, 0.026, 0.026], [0, 0.3, 0.138], WHITE_GOODS),
    box([0.36, 0.016, 0.14], [0, 0.138, 0.338], '#e4e7e8', { r: 0.004 }),
    box([0.05, 0.03, 0.22], [-0.24, 0.735, -0.102], CHARCOAL, { r: 0.01, ...row(2, 0.48) }),
    rod(0.062, 0.026, [-0.24, 0.062, 0.138], CHARCOAL, { turn: [0, 0, 90], ...four(0.48, -0.44) }),
    box([0.038, 0.09, 0.038], [-0.24, 0.125, 0.138], STEEL, four(0.48, -0.44)),
  ]),
  med('rollator', 'Walking frame with four wheels and a seat', 'rollator mobility elderly care walker aid basket brakes', [0.61, 0.69, 0.918], { tints: [{ name: 'Frame', tone: '#8d3a35' }] }, [
    side(bent([[0.27, 0.1], [0.06, 0.86], [-0.02, 0.9], [-0.2, 0.9]], 0.026), 0.026, [-0.27, 0, -0.005], 't1', row(2, 0.54)),
    side(bent([[-0.27, 0.1], [-0.12, 0.54], [0.15, 0.54]], 0.026), 0.026, [-0.27, 0, -0.005], 't1', row(2, 0.54)),
    box([0.036, 0.036, 0.13], [-0.27, 0.9, -0.155], BLACK, { r: 0.01, ...row(2, 0.54) }),
    side(bent([[-0.05, 0.88], [-0.09, 0.84], [-0.2, 0.84]], 0.012), 0.016, [-0.27, 0, -0.005], BLACK, row(2, 0.54)),
    box([0.53, 0.035, 0.24], [0, 0.56, -0.005], BLACK, { r: 0.014 }),
    box([0.53, 0.05, 0.02], [0, 0.78, 0.085], BLACK, { r: 0.009 }),
    // a basket under the seat, for shopping
    box([0.42, 0.012, 0.24], [0, 0.31, 0.055], '#3a3d42'),
    box([0.42, 0.2, 0.012], [0, 0.41, 0.181], '#4a4e54'),
    box([0.42, 0.2, 0.012], [0, 0.41, -0.061], '#4a4e54'),
    box([0.012, 0.2, 0.24], [-0.211, 0.41, 0.06], '#4a4e54', row(2, 0.422)),
    box([0.54, 0.024, 0.024], [0, 0.42, 0.178], 't1'),
    rod(0.09, 0.03, [-0.29, 0.09, 0.255], RUBBER, { turn: [0, 0, 90], ...four(0.58, -0.51) }),
  ]),
  med('medicine-cabinet', 'Medicine cabinet, with a lock', 'drugs tablets controlled surgery hospital school care home steel pharmacy wall', [0.4, 0.258, 0.55], { stands: 'wall', h: 1.2, tints: [{ name: 'Cabinet', tone: WHITE_GOODS }] }, [
    ...carcass(0.4, 0.256, 0.55),
    box([0.384, 0.534, 0.018], [0, 0.275, 0.11], 't1', { r: 0.004 }),
    box([0.15, 0.05, 0.005], [0, 0.31, 0.12], GREEN),
    box([0.05, 0.15, 0.006], [0, 0.31, 0.12], GREEN),
    rod(0.014, 0.014, [0.155, 0.275, 0.123], CHROME, { turn: [90, 0, 0] }),
    box([0.2, 0.012, 0.004], [0, 0.15, 0.12], '#7d8489', row(2, 0, -0.03)),
    box([0.014, 0.06, 0.02], [-0.192, 0.12, 0.112], STEEL, row(2, 0, 0.31)),
  ]),
  med('clinical-waste-bin', 'Clinical waste bin', 'hospital surgery orange bag sack pedal rubbish infectious', [0.412, 0.423, 0.68], {}, [
    box([0.34, 0.05, 0.3], [0, 0.025, -0.023], CHARCOAL),
    box([0.4, 0.58, 0.36], [0, 0.33, -0.023], WHITE_GOODS, { r: 0.02 }),
    // the edge of the sack, caught under the lid
    box([0.408, 0.04, 0.368], [0, 0.614, -0.023], '#e08a4a'),
    box([0.412, 0.056, 0.376], [0, 0.652, -0.023], '#d9702b', { r: 0.02 }),
    box([0.13, 0.018, 0.09], [0, 0.036, 0.167], BLACK, { r: 0.004 }),
    box([0.2, 0.13, 0.006], [0, 0.43, 0.158], '#d9702b'),
    box([0.15, 0.014, 0.006], [0, 0.46, 0.16], BLACK, row(3, 0, -0.03)),
  ]),
  med('sharps-bin', 'Sharps bin', 'needles syringes clinical waste surgery tattoo yellow tub', [0.2, 0.16, 0.238], { stands: 'top' }, [
    cut([[-0.08, 0], [0.08, 0], [0.092, 0.19], [-0.092, 0.19]], 0.14, [0, 0, 0], YELLOW),
    box([0.2, 0.034, 0.16], [0, 0.2, 0], '#d9702b', { r: 0.01 }),
    box([0.1, 0.024, 0.07], [0, 0.224, -0.01], '#d9702b', { r: 0.008 }),
    box([0.07, 0.004, 0.028], [0, 0.236, -0.01], BLACK),
    box([0.1, 0.09, 0.006], [0, 0.095, 0.07], WHITE),
    box([0.08, 0.01, 0.006], [0, 0.12, 0.072], CHARCOAL, row(3, 0, -0.022)),
  ]),
  stool('dentist-stool', "Dentist's stool", 'surgery doctor nurse hygienist wheels swivel round back rest', [0.55, 0.564, 0.825], { tints: [COVER] }, [
    ...star(0.282, 0.46, CHROME),
    lathe([[0, 0.45], [0.17, 0.45], [0.195, 0.47], [0.195, 0.505], [0.17, 0.53], [0, 0.535]], 't1'),
    // a pad that goes round behind, to lean the back or an arm on
    side(bent([[-0.05, 0.44], [-0.25, 0.44], [-0.27, 0.72]], 0.024), 0.03, [0, 0, 0], CHROME),
    lying(bent(arc(0.25, 125, 235, 6), 0.045), 0.13, 0.76, 't1'),
    side(bent([[0, 0.448], [0.17, 0.448], [0.24, 0.43]], 0.012), 0.014, [0.1, 0, 0], BLACK),
  ]),
  med('pharmacy-shelves', 'Pharmacy shelving', 'chemist dispensary medicine tablets boxes packs drawers shelf bay', [1, 0.4, 2.1], { solid: true, tints: [{ name: 'Shelves', tone: WHITE_GOODS }], above: fronted(1, 0.4, 3) }, [
    ...carcass(1, 0.4, 0.68, 0.06),
    box([0.96, 0.06, 0.33], [0, 0.03, -0.02], CHARCOAL),
    box([0.316, 0.292, 0.018], [-0.324, 0.221, 0.182], 't1', { r: 0.004, ...times(row(3, 0.324), row(2, 0, 0.302)) }),
    box([0.2, 0.02, 0.016], [-0.324, 0.32, 0.192], GREY, { r: 0.004, ...times(row(3, 0.324), row(2, 0, 0.302)) }),
    box([0.99, 1.4, 0.02], [0, 1.38, -0.17], '#cfd6d8'),
    box([0.02, 1.42, 0.3], [-0.49, 1.39, -0.012], 't1', row(2, 0.98)),
    // the shelves turn up in front, so that nothing slides off
    side([[-0.162, 0], [0.142, -0.02], [0.142, 0.026], [0.132, 0.026], [0.132, -0.006], [-0.162, 0.014]], 0.962, [0, 0.92, 0], 't1', row(4, 0, 0.29)),
    box([1, 0.06, 0.326], [0, 2.07, -0.021], 't1', { r: 0.006 }),
    ...[0, 1, 2, 3, 4].flatMap((i): Shape[] => {
      const y = i ? 0.63 + i * 0.29 : 0.676
      const tone = (k: number) => ['#e4e8e8', '#8fb3c9', '#cf8f63', '#93b58c', '#d3bd6a', '#b393ad'][(i * 2 + k) % 6]
      return [
        box([0.215, 0.13 + (i % 2) * 0.03, 0.22], [-0.36, y + 0.068 + (i % 2) * 0.015, 0], tone(0), { r: 0.003, ...row(2, 0.48) }),
        box([0.215, 0.18 - (i % 3) * 0.03, 0.22], [-0.12, y + 0.093 - (i % 3) * 0.015, 0], tone(3), { r: 0.003, ...row(2, 0.48) }),
      ]
    }),
  ]),

  med('overbed-table', 'Overbed table, on wheels', 'over bed hospital ward care home tray meal height adjustable', [0.8, 0.444, 0.95], { tints: [{ name: 'Top', tone: '#d9cbb0' }] }, [
    lying(bent([[0.36, 0.19], [-0.34, 0.19], [-0.34, -0.19], [0.36, -0.19]], 0.05), 0.036, 0.078, LIGHT_GREY),
    castors(0.34, 0.19, 0.032),
    box([0.07, 0.5, 0.08], [-0.34, 0.33, 0], LIGHT_GREY, { r: 0.01 }),
    box([0.05, 0.3, 0.056], [-0.34, 0.68, 0], CHROME, { r: 0.008 }),
    box([0.46, 0.03, 0.08], [-0.15, 0.825, 0], LIGHT_GREY, { r: 0.006 }),
    box([0.8, 0.026, 0.42], [0, 0.85, 0], 't1', { r: 0.012 }),
    lathe([[0, 0.86], [0.03, 0.86], [0.036, 0.95], [0.031, 0.95], [0.026, 0.868], [0, 0.868]], '#a9c6d3', { at: [0.26, 0, -0.08] }),
    box([0.2, 0.012, 0.27], [-0.03, 0.868, 0.03], WHITE, { turn: [0, 14, 0] }),
    box([0.16, 0.012, 0.11], [-0.03, 0.872, -0.03], '#6d93a6', { turn: [0, 14, 0] }),
  ]),
  med('hospital-locker', 'Bedside cabinet for a ward', 'hospital locker patient care home drawer cupboard', [0.48, 0.46, 1.06], { tints: [{ name: 'Fronts', tone: '#cdb58e' }] }, [
    ...carcass(0.46, 0.44, 0.86, 0.09, [0.015, 0.015], WHITE_GOODS),
    castors(0.19, 0.17, 0.047),
    box([0.436, 0.15, 0.018], [0, 0.77, 0.2], 't1', { r: 0.004 }),
    // an open shelf between the drawer and the door
    box([0.436, 0.43, 0.018], [0, 0.32, 0.2], 't1', { r: 0.004 }),
    box([0.3, 0.05, 0.16], [-0.04, 0.565, 0.123], '#7f9fb0', { r: 0.004 }),
    box([0.436, 0.012, 0.18], [0, 0.536, 0.117], WHITE_GOODS),
    box([0.12, 0.016, 0.02], [0, 0.785, 0.215], STEEL, { r: 0.005 }),
    box([0.016, 0.12, 0.02], [0.17, 0.42, 0.215], STEEL, { r: 0.005 }),
    box([0.48, 0.028, 0.46], [0, 0.874, 0], WHITE_GOODS, { r: 0.008 }),
    box([0.48, 0.05, 0.016], [0, 0.908, -0.222], WHITE_GOODS, { r: 0.004 }),
    lathe([[0, 0.886], [0.045, 0.886], [0.05, 1.04], [0, 1.04]], '#a9c6d3', { at: [-0.12, 0, -0.08] }),
    lathe([[0, 1.036], [0.054, 1.036], [0.05, 1.06], [0, 1.06]], '#3f77a3', { at: [-0.12, 0, -0.08] }),
    lathe([[0, 0.886], [0.028, 0.886], [0.034, 0.98], [0.029, 0.98], [0.024, 0.895], [0, 0.895]], '#a9c6d3', { at: [0.02, 0, -0.05] }),
  ]),
  med('hospital-trolley', 'Hospital trolley', 'stretcher patient bed wheels emergency theatre ward transfer', [2.116, 0.74, 1.043], { solid: true, tints: [COVER] }, [
    box([1.3, 0.1, 0.62], [0.35, 0.72, 0], 't1', { r: 0.03 }),
    box([0.72, 0.1, 0.62], [-0.6, 0.83, 0], 't1', { r: 0.03, turn: [0, 0, -20] }),
    box([0.34, 0.09, 0.46], [-0.78, 0.955, 0], WHITE, { r: 0.036, turn: [0, 0, -20] }),
    box([2.02, 0.05, 0.64], [0, 0.645, 0], LIGHT_GREY, { r: 0.01 }),
    // rails up at both sides, and a bar to push it by at each end
    cut(bent([[-0.42, 0.65], [-0.36, 0.94], [0.56, 0.94], [0.62, 0.65]], 0.026), 0.026, [0, 0, 0.331], CHROME, row(2, 0, 0, -0.662)),
    box([0.93, 0.02, 0.018], [0.1, 0.84, 0.331], CHROME, row(2, 0, 0, -0.662)),
    lying(bent([[-1, 0.26], [-1.045, 0.22], [-1.045, -0.22], [-1, -0.26]], 0.026), 0.026, 0.66, CHROME),
    lying(bent([[1, 0.26], [1.045, 0.22], [1.045, -0.22], [1, -0.26]], 0.026), 0.026, 0.66, CHROME),
    box([0.15, 0.36, 0.2], [-0.45, 0.45, 0], '#5b6269', { r: 0.02, ...row(2, 0.9) }),
    box([1.5, 0.09, 0.42], [0, 0.26, 0], LIGHT_GREY, { r: 0.03 }),
    box([0.06, 0.1, 0.6], [-0.68, 0.224, 0], '#5b6269', { r: 0.01, ...row(2, 1.36) }),
    rod(0.09, 0.036, [-0.68, 0.09, 0.28], BLACK, { turn: [0, 0, 90], ...times(row(2, 1.36), row(2, 0, 0, -0.56)) }),
    rod(0.05, 0.4, [0.3, 0.355, 0], '#4d7f57', { turn: [0, 0, 90] }),
  ]),
  chair('high-seat-chair', 'High-backed chair with wings', 'care home elderly orthopaedic hospital lounge wipe clean arms', [0.662, 0.742, 1.133], { tints: [{ name: 'Cover', tone: '#5f7a6c' }, { name: 'Wood', tone: OAK }] }, [
    box([0.52, 0.16, 0.56], [0, 0.424, 0.091], 't1', { r: 0.045 }),
    box([0.52, 0.7, 0.13], [0, 0.784, -0.219], 't1', { r: 0.045, turn: [-9, 0, 0] }),
    box([0.42, 0.2, 0.07], [0, 0.994, -0.179], 't1', { r: 0.03, turn: [-9, 0, 0] }),
    box([0.075, 0.44, 0.2], [-0.262, 0.904, -0.169], 't1', { r: 0.034, turn: [-9, 0, 0], ...row(2, 0.524) }),
    // each side is one bent piece: the leg in front, the arm, and the leg behind
    side(bent([[0.3, 0], [0.28, 0.6], [0.24, 0.65], [-0.24, 0.62], [-0.3, 0.4], [-0.38, 0]], 0.045), 0.05, [-0.3, 0.004, 0.031], 't2', row(2, 0.6)),
    box([0.062, 0.03, 0.36], [-0.3, 0.672, 0.061], 't2', { r: 0.012, turn: [-3, 0, 0], ...row(2, 0.6) }),
    box([0.6, 0.06, 0.03], [0, 0.344, 0.291], 't2', { r: 0.004 }),
    box([0.6, 0.06, 0.03], [0, 0.344, -0.229], 't2', { r: 0.004 }),
  ]),
  med('couch-step', 'Step stool, two steps', 'couch surgery hospital nursery bathroom kitchen non-slip climb up', [0.42, 0.458, 0.401], { tints: [{ name: 'Frame', tone: LIGHT_GREY }] }, [
    side(bent([[0.21, 0], [0.2, 0.18], [-0.01, 0.18], [-0.02, 0.378], [-0.19, 0.378], [-0.22, 0]], 0.026), 0.026, [-0.19, 0.001, 0.004], 't1', row(2, 0.38)),
    box([0.42, 0.026, 0.22], [0, 0.199, 0.114], BLACK, { r: 0.006 }),
    box([0.42, 0.026, 0.22], [0, 0.388, -0.096], BLACK, { r: 0.006 }),
    box([0.42, 0.03, 0.008], [0, 0.197, 0.225], '#d8dbdc'),
    box([0.42, 0.03, 0.008], [0, 0.386, 0.015], '#d8dbdc'),
    box([0.36, 0.022, 0.022], [0, 0.081, -0.206], 't1'),
  ]),
  med('linen-skip', 'Laundry skip, two bags on wheels', 'linen hospital hotel care home sacks sorting washing trolley', [0.94, 0.534, 0.994], { tints: [{ name: 'Bag', tone: '#dfe2df' }, { name: 'Other bag', tone: '#a8443c' }] }, [
    // the bags hang from hoops and bulge at the foot
    lathe([[0, 0.17], [0.12, 0.17], [0.185, 0.24], [0.195, 0.5], [0.18, 0.84], [0.207, 0.862], [0.207, 0.9], [0.17, 0.9], [0.16, 0.7], [0, 0.7]], 't1', { at: [-0.225, 0, 0] }),
    lathe([[0, 0.17], [0.12, 0.17], [0.185, 0.24], [0.195, 0.5], [0.18, 0.84], [0.207, 0.862], [0.207, 0.9], [0.17, 0.9], [0.16, 0.7], [0, 0.7]], 't2', { at: [0.225, 0, 0] }),
    box([0.94, 0.026, 0.026], [0, 0.87, 0.215], CHROME, { r: 0.006, ...row(2, 0, 0, -0.43) }),
    box([0.94, 0.026, 0.026], [0, 0.12, 0.215], CHROME, { r: 0.006, ...row(2, 0, 0, -0.43) }),
    box([0.026, 0.026, 0.44], [-0.456, 0.87, 0], CHROME, { r: 0.006, ...row(3, 0.456) }),
    box([0.026, 0.026, 0.44], [-0.456, 0.12, 0], CHROME, { r: 0.006, ...row(3, 0.456) }),
    box([0.026, 0.8, 0.026], [-0.456, 0.48, 0.215], CHROME, { r: 0.006, ...four(0.912, -0.43) }),
    box([0.42, 0.014, 0.42], [-0.225, 0.938, -0.026], '#cfd4d6', { r: 0.005, turn: [-14, 0, 0] }),
    castors(0.44, 0.215, 0.052),
  ]),
  med('hand-gel-stand', 'Hand gel stand', 'sanitiser hygiene dispenser hospital surgery entrance reception alcohol', [0.32, 0.32, 1.418], {}, [
    lathe([[0, 0], [0.16, 0], [0.16, 0.01], [0.03, 0.022], [0, 0.022]], STEEL),
    rod(0.018, 1.26, [0, 0.65, 0], STAINLESS),
    box([0.12, 0.23, 0.1], [0, 1.0, 0.05], WHITE_GOODS, { r: 0.018 }),
    box([0.07, 0.09, 0.006], [0, 1.03, 0.1], '#8fc3c9', { r: 0.002 }),
    box([0.09, 0.03, 0.03], [0, 0.915, 0.105], '#3f77a3', { r: 0.008 }),
    box([0.14, 0.014, 0.13], [0, 0.78, 0.07], STAINLESS, { r: 0.005 }),
    box([0.21, 0.297, 0.01], [0, 1.27, 0.022], '#3f77a3', { r: 0.004 }),
    // on the board: a hand and a drop
    box([0.07, 0.08, 0.006], [-0.01, 1.24, 0.028], WHITE, { r: 0.002 }),
    box([0.013, 0.06, 0.006], [-0.038, 1.3, 0.028], WHITE, { r: 0.002, ...row(4, 0.019) }),
    cut([[0, 0], [0.012, 0.005], [0.015, 0.017], [0, 0.05], [-0.015, 0.017], [-0.012, 0.005]], 0.006, [0.055, 1.29, 0.028], WHITE),
    box([0.15, 0.012, 0.006], [0, 1.16, 0.028], WHITE, row(2, 0, 0.022)),
  ]),
  // ───────────────────────── The salon and the barber ─────────────────────────
  salon('styling-chair', 'Styling chair', 'hairdresser hair salon cutting hydraulic', [0.586, 0.768, 0.899], { tints: [LEATHER] }, [
    lathe([[0, 0], [0.28, 0], [0.285, 0.012], [0.07, 0.035], [0.036, 0.06], [0.036, 0.39], [0, 0.39]], CHROME, { at: [0, 0, -0.071] }),
    box([0.34, 0.03, 0.34], [0, 0.4, -0.071], BLACK, { r: 0.006 }),
    box([0.5, 0.12, 0.5], [0, 0.47, -0.051], 't1', { r: 0.036 }),
    box([0.5, 0.4, 0.09], [0, 0.7, -0.301], 't1', { r: 0.036, turn: [-9, 0, 0] }),
    side(bent([[-0.2, 0.46], [-0.19, 0.67], [0.2, 0.67], [0.22, 0.46]], 0.022), 0.03, [-0.262, 0, -0.071], CHROME, row(2, 0.524)),
    box([0.062, 0.032, 0.34], [-0.262, 0.69, -0.061], 't1', { r: 0.013, ...row(2, 0.524) }),
    side(bent([[0.1, 0.41], [0.27, 0.36], [0.35, 0.16]], 0.03), 0.034, [0, 0, -0.071], CHROME),
    box([0.36, 0.022, 0.15], [0, 0.15, 0.309], CHROME, { r: 0.007, turn: [-8, 0, 0] }),
    box([0.3, 0.006, 0.1], [0, 0.163, 0.309], BLACK, { turn: [-8, 0, 0] }),
    side(bent([[0, 0.12], [-0.22, 0.09], [-0.31, 0.12]], 0.018), 0.03, [0.06, 0, -0.071], CHROME),
  ]),
  salon('hair-wash-basin', 'Hair wash basin with a chair', 'backwash salon hairdresser shampoo sink unit', [0.69, 1.18, 1.013], { tints: [LEATHER, { name: 'Basin', tone: '#f2f3f1' }] }, [
    box([0.32, 0.7, 0.28], [0, 0.35, -0.37], WHITE_GOODS, { r: 0.03 }),
    lathe([[0, 0], [0.1, 0], [0.2, 0.05], [0.265, 0.17], [0.275, 0.2], [0.25, 0.2], [0.24, 0.17], [0.18, 0.07], [0.08, 0.035], [0, 0.035]], 't2', { at: [0, 0.68, -0.33], turn: [9, 0, 0] }),
    rod(0.026, 0.012, [0, 0.72, -0.324], STEEL, { turn: [9, 0, 0] }),
    // where the neck lies
    box([0.24, 0.07, 0.07], [0, 0.872, -0.085], BLACK, { r: 0.028 }),
    side(bent([[-0.56, 0.86], [-0.56, 1.0], [-0.44, 1.0], [-0.42, 0.95]], 0.026), 0.03, [-0.07, 0, 0], CHROME),
    box([0.2, 0.06, 0.05], [0, 0.915, -0.565], CHROME, { r: 0.012 }),
    rod(0.02, 0.14, [0.07, 0.96, -0.5], CHROME, { top: 0.03, turn: [70, 0, 0] }),
    box([0.52, 0.14, 0.56], [0, 0.42, 0.31], 't1', { r: 0.042 }),
    box([0.52, 0.56, 0.11], [0, 0.64, 0.0], 't1', { r: 0.042, turn: [-20, 0, 0] }),
    box([0.09, 0.32, 0.56], [-0.3, 0.45, 0.28], 't1', { r: 0.036, ...row(2, 0.6) }),
    box([0.52, 0.3, 0.44], [0, 0.21, 0.27], CHARCOAL, { r: 0.01 }),
    box([0.44, 0.07, 0.36], [0, 0.035, 0.27], BLACK),
  ]),
  salon('mirror-station', 'Mirror station for a salon', 'hairdresser styling unit barber dressing shelf wall vanity', [0.9, 0.325, 2], { tints: [{ name: 'Panel', tone: '#4a3a30' }, { name: 'Shelf', tone: '#e8e6e0' }] }, [
    box([0.9, 2, 0.03], [0, 1, -0.148], 't1', { r: 0.004 }),
    box([0.66, 1.12, 0.012], [0, 1.36, -0.13], BRASS),
    box([0.63, 1.09, 0.012], [0, 1.36, -0.125], '#c0ced5'),
    cut([[-0.2, 0.86], [-0.12, 0.86], [0.12, 1.86], [0.04, 1.86]], 0.004, [0, 0, -0.118], '#d6e1e6'),
    cut([[-0.08, 0.86], [-0.05, 0.86], [0.19, 1.86], [0.16, 1.86]], 0.004, [0, 0, -0.118], '#d6e1e6'),
    box([0.9, 0.04, 0.3], [0, 0.75, 0.012], 't2', { r: 0.006 }),
    box([0.44, 0.13, 0.24], [0, 0.67, -0.018], 't1'),
    box([0.42, 0.11, 0.016], [0, 0.67, 0.106], 't2', { r: 0.003 }),
    box([0.1, 0.012, 0.018], [0, 0.69, 0.119], BRASS, { r: 0.004 }),
    // what stands on the shelf: bottles, and combs in a jar
    lathe([[0, 0.768], [0.03, 0.768], [0.03, 0.9], [0.012, 0.915], [0.012, 0.95], [0, 0.95]], '#c98f6b', { at: [-0.38, 0, -0.028], ...row(2, 0.075) }),
    lathe([[0, 0.768], [0.028, 0.768], [0.028, 0.86], [0.014, 0.87], [0.014, 0.89], [0, 0.89]], '#7fa3ad', { at: [-0.22, 0, -0.038] }),
    lathe([[0, 0.768], [0.036, 0.768], [0.036, 0.88], [0.03, 0.88], [0.03, 0.78], [0, 0.78]], '#5b7f93', { at: [0.32, 0, -0.028] }),
    box([0.012, 0.2, 0.006], [0.31, 0.88, -0.028], BLACK, { turn: [6, 0, 7] }),
    box([0.012, 0.21, 0.006], [0.33, 0.88, -0.018], '#c4554a', { turn: [-6, 0, -8] }),
    rod(0.018, 0.6, [0, 0.15, 0.072], BRASS, { turn: [0, 0, 90] }),
    box([0.02, 0.02, 0.22], [-0.24, 0.15, -0.033], BRASS, row(2, 0.48)),
  ]),
  salon('barber-chair', "Barber's chair", 'hairdresser salon shaving tattoo recline headrest hydraulic', [0.7, 1.036, 1.195], { tints: [{ name: 'Leather', tone: '#5a2b2a' }] }, [
    lathe([[0, 0], [0.31, 0], [0.32, 0.02], [0.29, 0.045], [0.11, 0.075], [0.07, 0.11], [0.07, 0.36], [0, 0.36]], CHROME, { at: [-0.015, 0, -0.151] }),
    box([0.52, 0.06, 0.48], [-0.015, 0.385, -0.151], CHROME, { r: 0.012 }),
    box([0.52, 0.14, 0.54], [-0.015, 0.48, -0.121], 't1', { r: 0.045 }),
    box([0.52, 0.52, 0.12], [-0.015, 0.77, -0.401], 't1', { r: 0.045, turn: [-11, 0, 0] }),
    box([0.09, 0.14, 0.02], [-0.015, 1.04, -0.461], CHROME, { turn: [-11, 0, 0] }),
    box([0.29, 0.15, 0.09], [-0.015, 1.12, -0.466], 't1', { r: 0.036, turn: [-11, 0, 0] }),
    // solid arms, that the whole chair hangs from
    side([[-0.26, 0.36], [0.22, 0.36], [0.27, 0.5], [0.26, 0.66], [-0.27, 0.66], [-0.3, 0.5]], 0.05, [-0.305, 0, -0.151], '#e3e0d8', row(2, 0.58)),
    box([0.09, 0.05, 0.5], [-0.305, 0.68, -0.151], 't1', { r: 0.02, ...row(2, 0.58) }),
    box([0.4, 0.26, 0.06], [-0.015, 0.31, 0.199], 't1', { r: 0.024, turn: [-28, 0, 0] }),
    side(bent([[0.24, 0.38], [0.48, 0.16], [0.6, 0.13]], 0.034), 0.034, [-0.185, 0, -0.151], CHROME, row(2, 0.34)),
    box([0.42, 0.024, 0.2], [-0.015, 0.145, 0.419], CHROME, { r: 0.008, turn: [10, 0, 0] }),
    box([0.34, 0.01, 0.022], [-0.015, 0.168, 0.359], BLACK, { turn: [10, 0, 0], ...row(3, 0, -0.0095, 0.054) }),
    side(bent([[0, 0.2], [-0.1, 0.24], [-0.16, 0.5]], 0.02), 0.024, [0.33, 0, -0.151], CHROME),
    rod(0.02, 0.08, [0.33, 0.53, -0.318], BLACK, { turn: [-13, 0, 0] }),
    box([0.1, 0.024, 0.024], [0.295, 0.385, -0.151], CHROME),
  ]),
  salon('manicure-table', 'Manicure table', 'nails nail bar salon technician desk varnish polish', [1, 0.45, 0.83], { tints: [{ name: 'Table', tone: '#ece9e4' }, { name: 'Drawers and cushion', tone: '#d8b8ae' }] }, [
    box([1, 0.03, 0.45], [0, 0.745, 0], 't1', { r: 0.01 }),
    box([0.34, 0.69, 0.39], [-0.31, 0.385, -0.01], 't1', { r: 0.004 }),
    box([0.316, 0.64, 0.006], [-0.31, 0.385, 0.187], GAP),
    box([0.316, 0.152, 0.02], [-0.31, 0.146, 0.196], 't2', { r: 0.004, ...row(4, 0, 0.1595) }),
    box([0.1, 0.014, 0.02], [-0.31, 0.176, 0.212], CHROME, { r: 0.004, ...row(4, 0, 0.1595) }),
    side(bent([[0.18, 0.74], [0.18, 0.02], [-0.18, 0.02], [-0.18, 0.74]], 0.04), 0.04, [0.45, 0, 0], CHROME),
    { ...castors(0, 0, 0.022), at: [-0.44, 0.022, 0.13], ...four(0.26, -0.28) },
    // a cushion for the hand, on a towel, and the varnish
    box([0.36, 0.012, 0.28], [0.1, 0.763, 0.07], WHITE, { r: 0.004 }),
    box([0.28, 0.06, 0.11], [0.1, 0.793, 0.05], 't2', { r: 0.028 }),
    ...[['#b8404a', 0], ['#d98a94', 1], ['#7d3f5c', 2], ['#d8703f', 3], ['#4f6f8f', 4]].flatMap(([tone, i]): Shape[] => [
      box([0.026, 0.036, 0.026], [-0.42 + Number(i) * 0.045, 0.777, -0.15], String(tone), { r: 0.005 }),
      box([0.013, 0.036, 0.013], [-0.42 + Number(i) * 0.045, 0.812, -0.15], BLACK),
    ]),
  ]),
  salon('massage-table', 'Massage table', 'folding therapist physio spa couch bed portable face cradle', [2.163, 0.7, 0.748], { solid: true, tints: [{ name: 'Cover', tone: '#4b6663' }, { name: 'Wood', tone: '#c69a66' }] }, [
    // two halves, that fold up on one another
    box([0.92, 0.08, 0.7], [-0.3035, 0.703, 0], 't1', { r: 0.028, ...row(2, 0.925) }),
    box([0.88, 0.055, 0.022], [-0.3035, 0.643, 0.31], 't2', four(0.925, -0.62)),
    box([0.022, 0.055, 0.61], [-0.741, 0.643, 0], 't2', row(2, 1.8)),
    box([0.045, 0.66, 0.024], [-0.631, 0.329, 0.29], 't2', { turn: [0, 0, -9], ...row(2, 0, 0, -0.58) }),
    box([0.045, 0.66, 0.024], [0.949, 0.329, 0.29], 't2', { turn: [0, 0, 9], ...row(2, 0, 0, -0.58) }),
    box([0.045, 0.656, 0.024], [0.109, 0.328, 0.29], 't2', four(0.1, -0.58)),
    box([0.022, 0.04, 0.58], [-0.666, 0.163, 0], 't2', row(2, 1.65)),
    box([0.022, 0.04, 0.58], [0.109, 0.163, 0], 't2', row(2, 0.1)),
    box([0.86, 0.008, 0.008], [-0.261, 0.363, 0.28], STEEL, { turn: [0, 0, 32], ...row(2, 0, 0, -0.56) }),
    box([0.86, 0.008, 0.008], [0.579, 0.363, 0.28], STEEL, { turn: [0, 0, -32], ...row(2, 0, 0, -0.56) }),
    // a ring at the head, for the face
    lathe([[0.065, 0], [0.13, 0], [0.15, 0.02], [0.14, 0.055], [0.075, 0.06], [0.065, 0]], 't1', { at: [-0.931, 0.688, 0] }),
    box([0.1, 0.016, 0.016], [-0.786, 0.703, 0.05], CHROME, row(2, 0, 0, -0.1)),
  ]),
  salon('salon-trolley', 'Trolley for a salon, five trays', 'hairdresser nails brushes rollers drawers barber wheels', [0.37, 0.372, 0.95], { tints: [{ name: 'Trays', tone: '#2f3135' }, { name: 'Frame', tone: CHROME }] }, [
    box([0.02, 0.74, 0.02], [-0.172, 0.44, 0.15], 't2', { r: 0.004, ...four(0.344, -0.3) }),
    box([0.324, 0.085, 0.33], [0, 0.17, 0], 't1', { r: 0.01, ...row(5, 0, 0.132) }),
    box([0.12, 0.018, 0.018], [0, 0.19, 0.17], 't2', { r: 0.004, ...row(5, 0, 0.132) }),
    box([0.37, 0.02, 0.36], [0, 0.81, 0], 't1', { r: 0.008 }),
    rod(0.02, 0.1, [-0.1, 0.839, 0.05], '#c98f6b', { turn: [0, 0, 90], ...row(3, 0, 0, -0.045) }),
    lathe([[0, 0.816], [0.034, 0.816], [0.034, 0.91], [0.028, 0.91], [0.028, 0.83], [0, 0.83]], '#7fa3ad', { at: [0.1, 0, -0.08] }),
    box([0.012, 0.13, 0.006], [0.09, 0.885, -0.08], BLACK, { turn: [5, 0, 7] }),
    box([0.012, 0.13, 0.006], [0.11, 0.885, -0.075], '#c4554a', { turn: [-5, 0, -7] }),
    castors(0.165, 0.15, 0.036),
  ]),
  stool('saddle-stool', 'Saddle stool', 'salon dentist therapist tattoo wheels swivel', [0.565, 0.537, 0.65], { tints: [LEATHER] }, [
    ...five(0.29, CHROME),
    rod(0.045, 0.06, [0, 0.105, -0.021], CHROME, { top: 0.032 }),
    rod(0.024, 0.43, [0, 0.335, -0.021], CHROME),
    box([0.15, 0.034, 0.2], [0, 0.556, -0.02], BLACK, { r: 0.008 }),
    ...[-1, 1].flatMap((s) => [saddle(s, 1, 0.05, 0), saddle(s, 0.9, 0.016, 0.033)]),
  ]),

  med('eye-chart', 'Eye test chart', 'optician sight letters surgery doctor school wall', [0.3, 0.012, 0.72], { stands: 'wall', h: 1.2 }, [
    box([0.3, 0.72, 0.008], [0, 0.36, -0.002], WHITE, { r: 0.003 }),
    // rows of letters, each smaller than the one above it, and the last of them too small to be told apart
    ...wrote('E', 0.11, [0, 0.565, 0.004], BLACK),
    ...wrote('H N', 0.08, [0, 0.45, 0.004], BLACK),
    ...wrote('C O A', 0.058, [0, 0.36, 0.004], BLACK),
    ...([[4, 0.036, 0.308], [5, 0.024, 0.242]] as const).map(([n, big, y]) => box([big, big, 0.004], [(-(n - 1) * big * 1.7) / 2, y, 0.004], BLACK, row(n, big * 1.7))),
    box([0.24, 0.006, 0.004], [0, 0.272, 0.004], RED),
    box([0.24, 0.006, 0.004], [0, 0.212, 0.004], GREEN),
    box([0.2, 0.008, 0.004], [0, 0.14, 0.004], GREY, row(2, 0, -0.03)),
  ]),
  // ───────────────────────── Keeping fit, with nothing to plug in ─────────────────────────
  med('weights-bench', 'Weights bench with a bar', 'gym fitness barbell press lifting home garage training plates', [1.8, 1.345, 1.156], { tints: [LEATHER, { name: 'Frame', tone: '#4a5056' }] }, [
    box([0.27, 0.07, 0.86], [0, 0.44, 0.242], 't1', { r: 0.024 }),
    box([0.27, 0.07, 0.34], [0, 0.45, -0.378], 't1', { r: 0.024, turn: [-4, 0, 0] }),
    box([0.06, 0.06, 1.2], [0, 0.375, 0.022], 't2', { r: 0.006 }),
    box([0.06, 0.36, 0.06], [0, 0.19, 0.542], 't2', { r: 0.006 }),
    box([0.5, 0.05, 0.06], [0, 0.025, 0.542], 't2', { r: 0.008 }),
    // two posts behind the head with hooks for the bar
    box([0.06, 1.02, 0.06], [-0.49, 0.51, -0.558], 't2', { r: 0.006, ...row(2, 0.98) }),
    box([0.06, 0.05, 0.5], [-0.49, 0.025, -0.398], 't2', { r: 0.008, ...row(2, 0.98) }),
    box([0.98, 0.06, 0.05], [0, 0.375, -0.558], 't2', { r: 0.006 }),
    side(bent([[-0.6, 0.94], [-0.5, 0.94], [-0.48, 1.02]], 0.022), 0.05, [-0.49, 0, 0.042], CHROME, row(2, 0.98)),
    rod(0.014, 1.8, [0, 0.966, -0.483], CHROME, { turn: [0, 0, 90] }),
    rod(0.19, 0.045, [-0.64, 0.966, -0.483], BLACK, { turn: [0, 0, 90], ...row(2, 1.28) }),
    rod(0.13, 0.04, [-0.69, 0.966, -0.483], '#8a3a36', { turn: [0, 0, 90], ...row(2, 1.38) }),
    rod(0.028, 0.03, [-0.725, 0.966, -0.483], CHROME, { turn: [0, 0, 90], ...row(2, 1.45) }),
  ]),
  med('squat-rack', 'Squat rack with a bar', 'gym power weights barbell cage lifting plates fitness strength', [2.2, 1.32, 2.2], { solid: true, tints: [{ name: 'Frame', tone: CHARCOAL }] }, [
    box([0.07, 2.13, 0.07], [-0.56, 1.065, 0.36], 't1', { r: 0.008, ...four(1.12, -0.8) }),
    box([0.07, 0.07, 1.24], [-0.56, 0.035, -0.04], 't1', { r: 0.008, ...row(2, 1.12) }),
    box([0.07, 0.07, 0.87], [-0.56, 2.165, -0.04], 't1', { r: 0.008, ...row(2, 1.12) }),
    box([1.12, 0.07, 0.07], [0, 2.165, 0.36], 't1', { r: 0.008, ...row(2, 0, 0, -0.8) }),
    box([1.12, 0.07, 0.05], [0, 0.12, -0.44], 't1', { r: 0.008 }),
    // hooks for the bar, and a rail each side that would catch it
    side([[0.43, 1.36], [0.53, 1.36], [0.53, 1.46], [0.51, 1.46], [0.51, 1.4], [0.43, 1.4]], 0.05, [-0.56, 0, -0.04], '#a83a32', row(2, 1.12)),
    box([0.04, 0.05, 0.8], [-0.56, 0.72, -0.04], '#a83a32', row(2, 1.12)),
    rod(0.014, 2.2, [0, 1.414, 0.435], CHROME, { turn: [0, 0, 90] }),
    rod(0.225, 0.045, [-0.78, 1.414, 0.435], BLACK, { turn: [0, 0, 90], ...row(2, 1.56) }),
    rod(0.17, 0.035, [-0.823, 1.414, 0.435], '#a83a32', { turn: [0, 0, 90], ...row(2, 1.646) }),
    rod(0.028, 0.24, [-0.98, 1.414, 0.435], CHROME, { turn: [0, 0, 90], ...row(2, 1.96) }),
  ]),
  med('dumbbell-rack', 'Dumbbells on a rack', 'gym fitness weights hand lifting home garage training', [1.16, 0.46, 0.817], { tints: [{ name: 'Rack', tone: '#4a5056' }] }, [
    side([[-0.22, 0], [0.24, 0], [0.24, 0.05], [0.14, 0.05], [-0.1, 0.8], [-0.2, 0.8], [-0.2, 0.05], [-0.22, 0.05]], 0.04, [-0.56, 0, -0.01], 't1', row(2, 1.12)),
    ...[0, 1].flatMap((i): Shape[] => {
      const at = (x: number, y: number, z: number) => lean(20, [x, 0.36 + i * 0.32, 0.05 - i * 0.1], [0, y, z])
      const [n, big] = [4 - i, 0.12 - i * 0.02]
      return [
        box([1.09, 0.02, 0.26], at(0, 0, 0), 't1', { turn: [20, 0, 0] }),
        // each has two heads and a grip between them
        ...[-0.09, 0.09].map((z) => box([big, big, 0.07], at(-0.44, big / 2 + 0.009, z), BLACK, { r: 0.022, turn: [20, 0, 0], ...row(n + 1, 0.88 / n) })),
        box([0.03, 0.03, 0.13], at(-0.44, big / 2 + 0.009, 0), CHROME, { r: 0.01, turn: [20, 0, 0], ...row(n + 1, 0.88 / n) }),
      ]
    }),
  ]),
  med('punch-bag', 'Punch bag on a stand', 'gym fitness boxing heavy kick home garage training', [1.02, 1.182, 2.13], { tints: [{ name: 'Bag', tone: '#8a3230' }, { name: 'Stand', tone: BLACK }] }, [
    side(bent([[-0.6, 0.03], [-0.6, 1.9], [-0.45, 2.1], [0.12, 2.1]], 0.06), 0.06, [0, 0, 0.039], 't2'),
    side(bent([[-0.6, 1.62], [-0.2, 2.09]], 0.04), 0.04, [0, 0, 0.039], 't2'),
    lying(bent([[0.48, 0.589], [0.42, -0.261], [0.1, -0.561], [-0.1, -0.561], [-0.42, -0.261], [-0.48, 0.589]], 0.06), 0.05, 0.025, 't2'),
    lathe([[0, 0.72], [0.15, 0.72], [0.175, 0.75], [0.175, 1.68], [0.15, 1.71], [0, 1.71]], 't1', { at: [0, 0, 0.139] }),
    lathe([[0.172, 1.52], [0.178, 1.52], [0.178, 1.56], [0.172, 1.56]], '#e4ddd0', { at: [0, 0, 0.139] }),
    lathe([[0.172, 0.86], [0.178, 0.86], [0.178, 0.9], [0.172, 0.9]], '#e4ddd0', { at: [0, 0, 0.139] }),
    // chains, from a hook under the arm
    rod(0.014, 0.06, [0, 2.045, 0.139], CHROME),
    box([0.012, 0.35, 0.012], [-0.07, 1.87, 0.139], CHROME, { turn: [0, 0, -24] }),
    box([0.012, 0.35, 0.012], [0.07, 1.87, 0.139], CHROME, { turn: [0, 0, 24] }),
  ]),
  med('exercise-ball', 'Exercise balls and a mat', 'gym fitness yoga pilates physio swiss birth roll', [1.8, 1.067, 0.65], { tints: [{ name: 'Ball', tone: '#5f7fa3' }, { name: 'Mat', tone: '#6d5a7d' }] }, [
    box([1.8, 0.012, 0.6], [0, 0.006, 0.233], 't2', { r: 0.004 }),
    ball([0.65, 0.65, 0.65], [-0.45, 0.325, -0.217], 't1'),
    ball([0.28, 0.28, 0.28], [0.05, 0.14, -0.317], '#a8575a'),
    rod(0.075, 0.6, [0.55, 0.087, 0.103], '#4a5056', { turn: [0, 0, 90] }),
  ]),
]
