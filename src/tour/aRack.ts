// A rack for drums of cable, as an electrician at another company has made it and would have everybody have: what is waiting for a yes in the
// demo for whoever runs the app.

import type { Row } from './server'

const STEEL = '#b9bec6'
const DARK = '#2b2d33'
const FRAME = 't1'

export const RACK = {
  kind: 'item',
  name: 'Rack for cable drums',
  words: 'Eight drums on two bars, to pull the cable off. For a workshop or a store.',
  filed: 'Workshop',
  spec: {
    t: 'model',
    stands: 'floor',
    code: 'RCK',
    solid: true,
    w: 1.13,
    d: 0.5,
    ht: 1.25,
    tints: [{ name: 'Frame', tone: '#2f6fb0' }],
    parts: [
      // a frame at either end, on feet
      { s: 'box', size: [0.04, 1.23, 0.04], at: [-0.54, 0.635, -0.2], tone: FRAME, again: [{ n: 2, by: [1.08, 0, 0] }, { n: 2, by: [0, 0, 0.4] }] },
      { s: 'box', size: [0.04, 0.04, 0.44], at: [-0.54, 0.4, 0], tone: FRAME, again: [{ n: 2, by: [1.08, 0, 0] }, { n: 2, by: [0, 0.54, 0] }] },
      { s: 'box', size: [0.05, 0.02, 0.5], at: [-0.54, 0.01, 0], tone: DARK, again: [{ n: 2, by: [1.08, 0, 0] }] },
      { s: 'box', size: [1.04, 0.04, 0.03], at: [0, 1.22, -0.2], tone: FRAME },
      // the bars, and the drums on them
      { s: 'rod', r: 0.012, h: 1.08, at: [0, 0.4, 0], turn: [0, 0, 90], tone: STEEL, again: [{ n: 2, by: [0, 0.54, 0] }] },
      { s: 'rod', r: 0.17, h: 0.012, at: [-0.46, 0.4, 0], turn: [0, 0, 90], tone: DARK, again: [{ n: 4, by: [0.25, 0, 0] }, { n: 2, by: [0.17, 0, 0] }, { n: 2, by: [0, 0.54, 0] }] },
      { s: 'rod', r: 0.13, h: 0.16, at: [-0.375, 0.4, 0], turn: [0, 0, 90], tone: '#a9adb3', again: [{ n: 4, by: [0.25, 0, 0] }] },
      { s: 'rod', r: 0.115, h: 0.16, at: [-0.375, 0.94, 0], turn: [0, 0, 90], tone: '#8a5a3c', again: [{ n: 2, by: [0.25, 0, 0] }] },
      { s: 'rod', r: 0.14, h: 0.16, at: [0.125, 0.94, 0], turn: [0, 0, 90], tone: '#3f8f4f', again: [{ n: 2, by: [0.25, 0, 0] }] },
    ],
  },
} satisfies Row
