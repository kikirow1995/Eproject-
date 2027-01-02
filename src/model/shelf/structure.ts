// Parts of a building that go in one at a time and can be of any size. What they are drawn as here is for the menu and for the drawing of
// a wall: in 3D they are in real brick, stone or wood (three/pieces.ts). What each of them is, is in fabric.ts, by its id.

import type { LibThing } from '../library'
import { box, family, rod, row } from './write'

const GROUP = 'Pillars, beams and walls'
const pillar = family('item', GROUP, 'PLR')
const beam = family('item', GROUP, 'BEM')
const wall = family('item', GROUP, 'WLS')
const ceiling = family('item', GROUP, 'OCL')

const BRICK = '#a5614b'
const JOINT = '#c9beb0'
const RENDER = '#e9e6de'
const STEEL = '#6f7780'
const OAK = '#a5743f'

export const STRUCTURE: LibThing[] = [
  pillar('pillar-square', 'Square pillar', 'column pier support brick block stone render post prop hold up extension overhang porch concrete leg stilts', [0.33, 0.33, 2.4], { solid: true, tints: [{ name: 'Colour', tone: BRICK }] }, [
    box([0.33, 2.4, 0.326], [0, 1.2, 0], 't1'),
    box([0.322, 0.008, 0.33], [0, 0.075, 0], JOINT, row(31, 0, 0.075)),
  ]),
  pillar('pillar-round', 'Round pillar', 'column circular support pole concrete stone render post prop hold up porch portico', [0.3, 0.3, 2.4], { solid: true, tints: [{ name: 'Colour', tone: RENDER }] }, [rod(0.15, 2.4, [0, 1.2, 0], 't1')]),
  pillar('pillar-steel', 'Steel column', 'pillar support post stanchion universal column uc rsj h beam girder prop hold up iron metal', [0.152, 0.152, 2.4], { solid: true, tints: [{ name: 'Colour', tone: STEEL }] }, [
    box([0.152, 2.4, 0.012], [0, 1.2, 0.07], 't1', row(2, 0, 0, -0.14)),
    box([0.01, 2.4, 0.128], [0, 1.2, 0], 't1'),
  ]),
  pillar('post-timber', 'Timber post', 'pillar support wooden oak column prop hold up porch veranda carport pergola leg', [0.1, 0.1, 2.4], { solid: true, tints: [{ name: 'Colour', tone: OAK }] }, [box([0.1, 2.4, 0.1], [0, 1.2, 0], 't1', { r: 0.004 })]),
  beam('beam-timber', 'Timber beam', 'wooden oak joist exposed ceiling rafter lintel support cottage character feature', [3, 0.15, 0.2], { stands: 'ceiling', tints: [{ name: 'Colour', tone: OAK }] }, [box([3, 0.2, 0.15], [0, 0.1, 0], 't1', { r: 0.006 })]),
  beam('beam-steel', 'Steel beam', 'rsj girder i beam universal beam ub joist lintel support exposed industrial iron metal', [3, 0.102, 0.203], { stands: 'ceiling', tints: [{ name: 'Colour', tone: STEEL }] }, [
    box([3, 0.01, 0.102], [0, 0.005, 0], 't1', row(2, 0, 0.193)),
    box([3, 0.183, 0.008], [0, 0.1015, 0], 't1'),
  ]),
  beam('beam-plastered', 'Boxed-in beam', 'downstand plastered boxing rsj steel lintel bulkhead support knocked through', [3, 0.2, 0.25], { stands: 'ceiling', tints: [{ name: 'Colour', tone: RENDER }] }, [box([3, 0.25, 0.2], [0, 0.125, 0], 't1')]),
  wall('wall-section', 'Section of wall', 'brick render panel patch area part of a wall feature different cladding stone slips band plinth strip quoins chimney breast pier buttress', [1.2, 0.02, 1.2], { stands: 'wall', h: 0, tints: [{ name: 'Colour', tone: BRICK }] }, [
    box([1.2, 1.2, 0.018], [0, 0.6, -0.001], 't1'),
    box([1.2, 0.01, 0.002], [0, 0.07, 0.009], JOINT, row(15, 0, 0.075)),
  ]),
  wall('wall-frame', 'Wall frame', 'frame that stands out of the wall surround border projecting brick two bricks out picture frame box render reveal feature gable', [2.4, 0.215, 2.4], { stands: 'wall', h: 0, tints: [{ name: 'Colour', tone: BRICK }] }, [
    box([2.4, 0.214, 0.215], [0, 0.107, 0], 't1', row(2, 0, 2.186)),
    box([0.214, 1.972, 0.215], [-1.093, 1.2, 0], 't1', row(2, 2.186)),
  ]),
  ceiling('open-ceiling', 'Open ceiling', 'joists on show exposed beams see through the ceiling no plaster bare timber floor above feature cottage industrial', [1.8, 1.8, 0.15], { stands: 'ceiling', tints: [{ name: 'Colour', tone: OAK }] }, [
    box([0.047, 0.14, 1.8], [-0.8, 0.07, 0], 't1', row(5, 0.4)),
    box([1.8, 0.01, 1.8], [0, 0.145, 0], '#c8a574'),
    box([1.8, 0.03, 0.02], [0, 0.015, -0.89], '#f3f1ec', row(2, 0, 0, 1.78)),
    box([0.02, 0.03, 1.8], [-0.89, 0.015, 0], '#f3f1ec', row(2, 1.78)),
  ]),
]
