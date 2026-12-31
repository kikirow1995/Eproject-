// A chair that nobody makes, as Claude would write one down that was asked for: how it would first send it, and what it would put right once
// it had seen it. For trying out how the app makes things, without having one made.

const BLACK = '#26272b'
const DARK = '#3a3c42'
const RED = 't1'

export const CHAIR = {
  do: 'new',
  kind: 'item',
  name: 'Gaming chair, red and black',
  words: 'A racing seat on wheels, for a desk and for games. Computer chair.',
  spec: {
    stands: 'floor',
    tints: [{ name: 'Stripes', tone: '#b3262b' }],
    parts: [
      // its foot, with five wheels
      { s: 'box', size: [0.055, 0.035, 0.3], at: [0, 0.08, 0.15], tone: DARK, r: 0.01, again: [{ n: 5, round: true }] },
      { s: 'ball', size: [0.06, 0.06, 0.06], at: [0, 0.03, 0.29], tone: BLACK, again: [{ n: 5, round: true }] },
      { s: 'rod', r: 0.028, h: 0.32, at: [0, 0.25, 0], tone: 'steel' },
      // the seat, with a raised side to it on either hand
      { s: 'box', size: [0.44, 0.1, 0.5], at: [0, 0.46, 0.02], tone: BLACK, r: 0.035 },
      { s: 'box', size: [0.1, 0.13, 0.48], at: [-0.22, 0.485, 0.02], tone: RED, r: 0.04, again: [{ n: 2, by: [0.44, 0, 0] }] },
      // its back, which was made too low to begin with
      { s: 'push', pts: [[-0.17, 0], [0.17, 0], [0.24, 0.16], [0.21, 0.32], [0.15, 0.42], [-0.15, 0.42], [-0.21, 0.32], [-0.24, 0.16]], d: 0.09, at: [0, 0.46, -0.255], turn: [-10, 0, 0], tone: BLACK },
      // arms
      { s: 'box', size: [0.09, 0.035, 0.27], at: [-0.32, 0.7, -0.01], tone: BLACK, r: 0.015, again: [{ n: 2, by: [0.64, 0, 0] }] },
      { s: 'box', size: [0.035, 0.27, 0.06], at: [-0.32, 0.55, -0.02], tone: DARK, again: [{ n: 2, by: [0.64, 0, 0] }] },
      { s: 'box', size: [0.7, 0.03, 0.07], at: [0, 0.42, -0.02], tone: DARK },
    ],
  },
}

/** What it puts right: the back is as high as a head, and there are stripes down it and two cushions on it. */
export const CHAIR_RIGHT = {
  do: 'change',
  id: CHAIR.name,
  spec: {
    parts: [
      { n: 6, pts: [[-0.17, 0], [0.17, 0], [0.25, 0.22], [0.26, 0.5], [0.17, 0.62], [0.17, 0.84], [0.1, 0.9], [-0.1, 0.9], [-0.17, 0.84], [-0.17, 0.62], [-0.26, 0.5], [-0.25, 0.22]] },
      { n: 'new', s: 'box', size: [0.05, 0.6, 0.02], at: [-0.13, 0.86, -0.27], turn: [-10, 0, 0], tone: RED, again: [{ n: 2, by: [0.26, 0, 0] }] },
      { n: 'new', s: 'box', size: [0.3, 0.16, 0.09], at: [0, 0.65, -0.2], turn: [-10, 0, 0], tone: RED, r: 0.04 },
      { n: 'new', s: 'box', size: [0.25, 0.12, 0.08], at: [0, 1.24, -0.34], turn: [-10, 0, 0], tone: RED, r: 0.035 },
    ],
  },
}
