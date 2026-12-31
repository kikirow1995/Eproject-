// Sofas, chairs and stools.

import type { LibThing } from '../library'
import type { V3 } from '../look3'
import { ball, box, family, lathe, ring, rod, row, four } from './write'

const sofa = family('item', 'Seating', 'SOF')
const armchair = family('item', 'Seating', 'ARM')
const chair = family('item', 'Seating', 'CHR')
const office = family('item', 'Seating', 'OCH')
const stool = family('item', 'Seating', 'STL')

const LEG = '#3a2a1c'
const BLACK = '#2a2a2c'
const STEEL = '#55585c'
const COVER = { name: 'Cover', tone: '#7d8f86' }
const CUSHIONS = { name: 'Cushions', tone: '#94a39b' }

/** One with so many seats between its arms, each with a cushion to sit on and one to lean on. */
const seats = (n: number, w: number, arm: number, back: number) => {
  const each = (w - arm * 2) / n
  const first = (x: number, y: number, z: number): V3 => [-(each * (n - 1)) / 2 + x, y, z]
  const all = n > 1 ? row(n, each) : {}
  return [
    rod(0.022, 0.12, [-w / 2 + 0.1, 0.06, 0.35], LEG, { top: 0.028, ...four(w - 0.2, -0.7) }),
    box([w - arm, 0.2, 0.84], [0, 0.225, 0.02], 't1', { r: 0.025 }),
    // down to the foot of it, so that it is all of one piece from behind
    box([w - 0.02, back - 0.12, 0.2], [0, (back + 0.12) / 2, -0.35], 't1', { r: 0.06 }),
    box([arm, 0.5, 0.88], [-(w - arm) / 2, 0.37, 0.01], 't1', { r: 0.055, ...row(2, w - arm) }),
    box([each - 0.01, 0.17, 0.67], first(0, 0.4, 0.115), 't2', { r: 0.05, ...all }),
    box([each - 0.03, back - 0.42, 0.17], first(0, (back + 0.42) / 2, -0.19), 't2', { r: 0.07, turn: [-9, 0, 0], ...all }),
  ]
}

export const SEATING: LibThing[] = [
  sofa('sofa-2', 'Sofa, two seats', 'settee couch 2 seater love seat small living lounge front room soft fabric', [1.6, 0.9, 0.85], { tints: [COVER, CUSHIONS] }, seats(2, 1.6, 0.2, 0.85)),
  sofa('sofa-3', 'Sofa, three seats', 'settee couch 3 seater large living lounge front room soft fabric', [2.1, 0.9, 0.85], { tints: [COVER, CUSHIONS] }, seats(3, 2.1, 0.2, 0.85)),
  armchair('armchair', 'Armchair', 'arm chair easy chair lounge living front room soft one single seat', [0.9, 0.9, 0.95], { tints: [COVER, CUSHIONS] }, seats(1, 0.9, 0.18, 0.95)),
  chair('dining-chair', 'Dining chair', 'kitchen wooden upright table seat', [0.45, 0.5, 0.9], { tints: [{ name: 'Wood', tone: '#8a6238' }, { name: 'Seat', tone: '#cbbd9f' }] }, [
    box([0.036, 0.42, 0.036], [-0.197, 0.21, 0.222], 't1', { r: 0.004, ...row(2, 0.394) }),
    box([0.036, 0.9, 0.034], [-0.197, 0.45, -0.233], 't1', { r: 0.006, ...row(2, 0.394) }),
    box([0.45, 0.03, 0.466], [0, 0.435, 0.017], 't1', { r: 0.01 }),
    box([0.42, 0.04, 0.42], [0, 0.468, 0.025], 't2', { r: 0.018 }),
    box([0.36, 0.05, 0.018], [0, 0.395, 0.222], 't1'),
    box([0.016, 0.05, 0.42], [-0.197, 0.395, 0], 't1', row(2, 0.394)),
    box([0.36, 0.075, 0.02], [0, 0.835, -0.236], 't1', { r: 0.006, ...row(3, 0, -0.14) }),
  ]),
  office('office-chair', 'Office chair', 'desk swivel computer task typist chair five wheels castors arms', [0.62, 0.639, 1.113], { tints: [{ name: 'Seat', tone: '#3f5a7a' }] }, [
    box([0.05, 0.04, 0.3], [0, 0.07, 0.15], BLACK, ring(5)),
    ball([0.06, 0.06, 0.06], [0, 0.03, 0.29], '#151515', ring(5)),
    rod(0.025, 0.36, [0, 0.26, 0], STEEL),
    box([0.5, 0.08, 0.48], [0, 0.47, 0.02], 't1', { r: 0.035 }),
    box([0.46, 0.55, 0.07], [0, 0.84, -0.25], 't1', { r: 0.03, turn: [-8, 0, 0] }),
    // the back is held by a flat bar that comes out from under the seat and goes up behind it, leaning as it does
    box([0.07, 0.4, 0.02], [0, 0.609, -0.257], BLACK, { turn: [-8, 0, 0] }),
    box([0.07, 0.024, 0.3], [0, 0.422, -0.092], BLACK),
    box([0.06, 0.03, 0.26], [-0.28, 0.68, 0], BLACK, { r: 0.012, ...row(2, 0.56) }),
    box([0.03, 0.24, 0.05], [-0.265, 0.56, 0], BLACK, row(2, 0.53)),
  ]),
  stool('stool', 'Stool', 'low round kitchen seat workshop', [0.35, 0.35, 0.45], { top: true, tints: [{ name: 'Seat', tone: '#b98a5a' }, { name: 'Legs', tone: '#3b3f45' }] }, [
    lathe([[0, 0.405], [0.15, 0.405], [0.165, 0.42], [0.165, 0.438], [0.155, 0.45], [0, 0.45]], 't1'),
    rod(0.012, 0.415, [0, 0.207, 0.134], 't2', { turn: [-8, 0, 0], ...ring(4) }),
    lathe([[0.134, 0.13], [0.146, 0.13], [0.146, 0.146], [0.134, 0.146], [0.134, 0.13]], 't2'),
  ]),
]
