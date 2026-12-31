// Tables and desks.

import type { LibThing } from '../library'
import { box, family, four, row } from './write'

const table = family('item', 'Tables and desks', 'TBL')
const desk = family('item', 'Tables and desks', 'DSK')

const OAK = '#b98d5b'
const FRAME = '#3b3f45'

export const TABLES: LibThing[] = [
  table('dining-table', 'Dining table', 'kitchen table wooden 6 seater seats six meals', [1.6, 0.9, 0.75], { top: true, tints: [{ name: 'Top', tone: OAK }, { name: 'Legs', tone: '#a87d4e' }] }, [
    box([1.6, 0.036, 0.9], [0, 0.732, 0], 't1', { r: 0.008 }),
    box([0.07, 0.714, 0.07], [-0.725, 0.357, 0.375], 't2', { r: 0.006, ...four(1.45, -0.75) }),
    box([1.38, 0.084, 0.022], [0, 0.672, 0.375], 't2', row(2, 0, 0, -0.75)),
    box([0.022, 0.084, 0.68], [-0.725, 0.672, 0], 't2', row(2, 1.45)),
  ]),
  table('coffee-table', 'Coffee table', 'low lounge living front room occasional side', [1.1, 0.6, 0.42], { top: true, tints: [{ name: 'Wood', tone: OAK }] }, [
    box([1.1, 0.03, 0.6], [0, 0.405, 0], 't1', { r: 0.008 }),
    box([0.05, 0.39, 0.05], [-0.505, 0.195, 0.255], 't1', { r: 0.005, ...four(1.01, -0.51) }),
    box([0.96, 0.05, 0.02], [0, 0.365, 0.255], 't1', row(2, 0, 0, -0.51)),
    box([0.02, 0.05, 0.46], [-0.505, 0.365, 0], 't1', row(2, 1.01)),
    box([1, 0.018, 0.5], [0, 0.13, 0], 't1'),
  ]),
  desk('desk', 'Desk', 'office writing work table computer drawers pedestal', [1.6, 0.8, 0.73], { top: true, tints: [{ name: 'Top', tone: '#d9cbb0' }, { name: 'Frame', tone: FRAME }] }, [
    box([1.6, 0.026, 0.8], [0, 0.717, 0], 't1', { r: 0.004 }),
    // a leg to each side, on a foot that runs from back to front
    box([0.06, 0.03, 0.7], [-0.72, 0.015, 0], 't2', { r: 0.006, ...row(2, 1.44) }),
    box([0.05, 0.66, 0.1], [-0.72, 0.36, -0.12], 't2', { r: 0.006, ...row(2, 1.44) }),
    box([0.05, 0.03, 0.66], [-0.72, 0.69, 0], 't2', row(2, 1.44)),
    box([1.39, 0.34, 0.018], [0, 0.53, -0.24], 't1'),
    // drawers under it, that open towards whoever sits at it
    box([0.4, 0.56, 0.56], [0.47, 0.33, 0.06], '#e4e3de', { r: 0.005 }),
    box([0.39, 0.17, 0.014], [0.47, 0.515, 0.346], '#f0efeb', { r: 0.003, ...row(3, 0, -0.182) }),
    box([0.12, 0.012, 0.018], [0.47, 0.56, 0.36], '#8b9096', row(3, 0, -0.182)),
    box([0.03, 0.05, 0.03], [0.31, 0.025, 0.29], '#1d1d1f', four(0.32, -0.46)),
  ]),
]
