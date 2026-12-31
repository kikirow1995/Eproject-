import { describe, expect, it } from 'vitest'
import { SURFACES } from './surfaceList'
import { nearestFinish, type SurfaceUse, type TextureSpec } from './surfaces'
import { findThings } from './thingsearch'

const all = SURFACES.map((s) => ({ id: s.id, name: s.name, words: s.words ?? '', group: s.group, ...(s.spec as TextureSpec) }))
const of = (group: string) => all.filter((s) => s.group === group)
const ids = (list: { id: string }[]) => list.map((s) => s.id)

/** Each sort of them, in the order that they are shown in: how many there are at the least, and where every one of that sort is offered. */
const SORTS: Record<string, [least: number, use: SurfaceUse[]]> = {
  Brick: [20, ['outside', 'inside']],
  Block: [5, ['outside', 'inside']],
  Render: [15, ['inside']],
  Stone: [10, ['outside', 'inside']],
  Boards: [20, ['inside']],
  Metal: [20, []],
  Roofing: [25, ['roof']],
  Glass: [12, ['outside']],
  'Wood floors': [20, ['floor']],
  Tiles: [45, []],
  'Marble and concrete': [25, []],
  Carpet: [20, ['floor']],
  'Vinyl and rubber': [10, ['floor']],
  Ceilings: [12, ['ceiling']],
  Paving: [45, ['ground']],
  Paint: [60, ['inside', 'outside', 'ceiling']],
  Wallpaper: [15, ['inside']],
  'Wall panels': [25, []],
  'Fabrics and worktops': [35, ['inside']],
}

/** What people type, and the one of them that they are after. */
const ASKED: Record<string, string> = {
  'red brick': 'brick-red',
  'brick wall': 'brick-red',
  'london stock': 'brick-stock',
  'breeze block': 'block-grey',
  'white render': 'render-white',
  'pebble dash': 'pebbledash',
  'dry stone wall': 'stone-dry',
  'cedar cladding': 'timber-cedar',
  'tin roof': 'metal-corrugated',
  'slate roof': 'roof-slate',
  'thatched roof': 'roof-thatch',
  'felt shingles': 'roof-shingle-felt',
  'frosted glass': 'glass-frosted',
  'dark oak floor': 'floor-oak-dark',
  herringbone: 'floor-herringbone',
  'grey laminate': 'floor-laminate',
  'metro tiles': 'tile-metro',
  'quarry tiles': 'floor-quarry',
  'slate floor': 'floor-slate',
  'polished concrete': 'floor-polished',
  'suspended ceiling': 'ceiling-grid',
  tarmac: 'tarmac',
  'block paving': 'paving-block',
  'artificial grass': 'ground-turf',
  hedge: 'ground-hedge',
  magnolia: 'paint-magnolia',
  'duck egg': 'paint-duck-egg',
  woodchip: 'paper-woodchip',
  'black marble': 'floor-marble-black',
  'tan leather': 'cloth-leather-tan',
}

/** The first that there were. */
const FIRST =
  'brick-flemish brick-english brick-stack brick-stock brick-buff brick-brown brick-blue brick-white block-grey block-painted render-white render-grey pebbledash stone-ashlar stone-rubble stone-slate timber-lap timber-black timber-cedar timber-composite panel-boards metal-box metal-green metal-corrugated metal-seam metal-panel roof-clay roof-slate roof-felt roof-sedum glass-clear poly floor-oak-light floor-walnut floor-laminate floor-herringbone floor-check floor-terracotta floor-tile-grey floor-mosaic tile-metro floor-marble floor-polished floor-epoxy carpet-blue ceiling-grid tarmac paving-block paving-sandstone resin'

describe('the finishes that come with the app', () => {
  it('are a good many of every sort, and each of a sort is offered where that sort goes', () => {
    expect([...new Set(all.map((s) => s.group))]).toEqual(Object.keys(SORTS))
    for (const [group, [least, use]] of Object.entries(SORTS)) {
      expect(of(group).length, group).toBeGreaterThanOrEqual(least)
      expect(ids(of(group).filter((s) => !use.every((u) => s.use.includes(u)))), group).toEqual([])
    }
  })

  it('are still there under the ids that jobs were first saved with', () => {
    expect(FIRST.split(' ').filter((id) => !all.some((s) => s.id === id))).toEqual([])
  })

  it('are none of them the same thing again under another name', () => {
    const drawn = all.map((s) => JSON.stringify([s.base, s.look, s.clear]))
    expect(all.filter((_, i) => drawn.indexOf(drawn[i]) !== i).map((s) => s.id)).toEqual([])
  })

  it('are found by words that are not in the name already, and each word is there once', () => {
    const split = (text: string) => text.toLowerCase().split(/[^\p{L}\d-]+/u).filter(Boolean)
    for (const s of all) {
      const words = split(s.words)
      expect(words.length, s.id).toBeGreaterThan(1)
      expect(words.filter((w, i) => split(s.name).includes(w) || words.indexOf(w) !== i), s.id).toEqual([])
    }
  })

  it('are found by what a builder or a customer types, the one that is meant before any other', () => {
    for (const [typed, id] of Object.entries(ASKED)) expect(findThings(SURFACES, typed)[0]?.id, typed).toBe(id)
  })

  it('are there for a garden wall, a fence and a hedge as well, which are a part of the ground', () => {
    const ground = (id: string) => all.find((s) => s.id === id)!.use.includes('ground')
    expect(['brick-red', 'block-painted', 'render-white', 'pebbledash', 'stone-dry', 'timber-fence', 'timber-slats', 'panel-ivy', 'ground-hedge'].filter((id) => !ground(id))).toEqual([])
  })

  it('are paints that nobody would take one for another', () => {
    const parts = (c: string) => [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16))
    const paints = of('Paint').map((s) => ({ id: s.id, c: parts(s.base) }))
    const alike = paints.flatMap((a, i) => paints.slice(0, i).filter((b) => Math.hypot(...a.c.map((x, k) => x - b.c[k])) < 10).map((b) => `${a.id} ${b.id}`))
    expect(alike).toEqual([])
  })

  it('are seen through where they are glass or clear plastic, and nowhere else', () => {
    expect(ids(all.filter((s) => s.clear))).toEqual(ids(of('Glass')))
  })

  it('are as big as they are when they are delivered, with the joint that they are laid with', () => {
    const size = (id: string) => {
      const look = all.find((s) => s.id === id)!.look
      const one = look.kind === 'layers' ? look.layers.find((l) => l.l === 'units') : look.kind === 'units' ? look : undefined
      return one ? [one.w, one.h] : []
    }
    for (const s of of('Brick')) if (s.id !== 'brick-long') expect(size(s.id), s.id).toEqual([0.225, 0.075])
    for (const s of of('Block')) expect(size(s.id), s.id).toEqual([0.45, 0.225])
    expect(['tile-metro', 'floor-tile-grey', 'floor-quarry', 'ceiling-grid', 'paving-block', 'paving-slab'].map(size)).toEqual([[0.2, 0.1], [0.6, 0.6], [0.15, 0.15], [0.6, 0.6], [0.2, 0.1], [0.6, 0.6]])
  })

  it('have a whole number of their bricks, boards or stripes to the tile, or each would come out bigger or smaller than it says', () => {
    const off = all.flatMap((s) => {
      if (s.look.kind !== 'layers') return []
      const [W, H] = s.look.tile
      return s.look.layers.flatMap((l) => {
        const turns = l.l === 'units' && (l.bond === 'herringbone' || l.bond === 'basket')
        const fits = l.l === 'units' ? [[W, turns ? l.h : l.w], [H, l.h]] : l.l === 'stripes' ? [[l.up ? W : H, l.every]] : []
        return fits.filter(([side, one]) => Math.abs(side / one / Math.max(1, Math.round(side / one)) - 1) > 0.012).map(([side, one]) => `${s.id}: ${one} into ${side}`)
      })
    })
    expect(off).toEqual([])
  })

  it('are nearest to what they are in an old copy of the app, which knows five of them', () => {
    const like = (group: string) => [...new Set(of(group).map((s) => nearestFinish(s)))]
    expect(['Brick', 'Block', 'Render', 'Boards', 'Paint'].map(like)).toEqual([['brick'], ['stone'], ['render'], ['timber'], ['render']])
  })
})
