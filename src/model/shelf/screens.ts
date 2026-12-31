// Televisions and monitors. What is said of how one is wired is what is usual for its size, to start a test from: what is on its plate
// is what counts.

import type { LibThing } from '../library'
import { onLegs, works } from './shaped'
import { box, family } from './write'

const screen = family('asset', 'Screens', 'APP')

const CASE = '#141416'
const FOOT = '#1c1c1f'

export const SCREENS: LibThing[] = [
  screen('tv-43', 'TV, 43 inch', 'television telly smart flat panel flatscreen screen set led lcd lounge living bedroom kitchen', [0.97, 0.24, 0.62], { stands: 'top', elec: { cls: 'II', fuse: 5, watts: 80, sort: 'movable', lead: { detachable: true } } }, onLegs(0.97, 0.56, 0.24)),
  screen('tv-55', 'TV, 55 inch', 'television telly smart flat panel flatscreen screen set led lcd large lounge living', [1.24, 0.28, 0.77], { stands: 'top', elec: { cls: 'II', fuse: 5, watts: 120, sort: 'movable', lead: { detachable: true } } }, onLegs(1.24, 0.71, 0.28)),
  screen('monitor', 'Monitor, 24 inch', 'computer display screen vdu desk office', [0.54, 0.2, 0.46], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 40, sort: 'IT', lead: { detachable: true } } }, [
    box([0.54, 0.32, 0.035], [0, 0.3, 0], CASE, { r: 0.008 }),
    ...works(0.54, 0.32, 0.14, -0.0175),
    box([0.51, 0.29, 0.004], [0, 0.305, 0.018], '#10202c', { glow: 0.5 }),
    box([0.26, 0.012, 0.2], [0, 0.006, 0], FOOT, { r: 0.005 }),
    box([0.1, 0.16, 0.03], [0, 0.085, -0.03], FOOT),
  ]),
]
