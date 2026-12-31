import type { jsPDF } from 'jspdf'
import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { assetFrom, loadShelf, shelfNow, type LibThing, type ModelSpec } from '../model/library'
import { defaultSettings } from '../model/store'
import type { Asset, Project } from '../model/types'
import { buildPlanPdf } from './planPdf'
import { defaultPlanOpts, sheets } from './sheets'

const s = defaultSettings()
type Thing = LibThing & { spec: ModelSpec }
/** Everything that is put on the paper, line by line. */
const lines = (doc: jsPDF): string[] => doc.internal.pages.flatMap((x) => (x as unknown as string[] | undefined) ?? []).map((x) => String(x).trim())
/** How many outlines there are that are closed. */
const closed = (all: string[]) => all.filter((x) => x === 'h').length

async function withThings(...ids: string[]): Promise<Project> {
  await loadShelf()
  const p = buildDemo()
  const b = p.buildings[0]
  for (const [i, id] of ids.entries()) {
    const t = shelfNow().get(id) as Thing
    p.assets.push({ id: `t${i}`, tag: `H1-THG-00${i + 1}`, ...assetFrom(t), buildingId: b.id, levelId: b.levels[0].id, x: 1.5 + i, y: 2, angle: 0.4, h: 0 } as Asset)
  }
  return p
}
const ground = (p: Project) => ({ ...defaultPlanOpts(), levels: [p.buildings[0].levels[0].id] })
/** The words on it. */
const words = (all: string[]) => all.flatMap((x) => [...x.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1]))

describe('furniture on the drawings', () => {
  it('is drawn in outline before the walls and the wiring, so that nothing is under it', async () => {
    const [bare, p] = [await withThings(), await withThings('sofa-3', 'coffee-table')]
    const [without, with_] = [lines(await buildPlanPdf(bare, s, ground(bare))), lines(await buildPlanPdf(p, s, ground(p)))]
    expect(closed(with_)).toBeGreaterThan(closed(without) + 6)
    expect(with_.join('\n')).not.toMatch(/NaN|undefined|Infinity/)
    // what is after it is the drawing as it was, to the last line
    const first = without.findIndex((x, i) => x !== with_[i])
    const rest = without.slice(first)
    expect(with_.slice(-rest.length)).toEqual(rest)
    const wall = without.findIndex((x) => x === '2 J')
    expect(first).toBeLessThanOrEqual(wall)
  })

  it('can be left out, and is never on what goes in with a quote', async () => {
    const [bare, p] = [await withThings(), await withThings('sofa-3', 'coffee-table')]
    const plain = lines(await buildPlanPdf(bare, s, { ...ground(bare), furniture: false }))
    expect(lines(await buildPlanPdf(p, s, { ...ground(p), furniture: false }))).toEqual(plain)
    expect(lines(await buildPlanPdf(p, s, { paper: 'a3', cables: true, sizes: true, numbers: true, levels: ground(p).levels }))).toEqual(plain)
  })

  it('has a plain outline of the right size for one that nobody knows the look of', async () => {
    const [bare, p] = [await withThings(), await withThings('sofa-3')]
    p.assets.at(-1)!.lib = 'not-on-any-shelf'
    const [without, with_] = [lines(await buildPlanPdf(bare, s, ground(bare))), lines(await buildPlanPdf(p, s, ground(p)))]
    expect(closed(with_)).toBe(closed(without) + 1)
  })

  it('has a boiler on it as it stands and with its name, and nothing that is only the record of something wired', async () => {
    const p = await withThings()
    const l = p.buildings[0].levels[0]
    const at = { buildingId: p.buildings[0].id, levelId: l.id, h: 1.2, name: 'Boiler by the stairs', w: 0.4, d: 0.3, ht: 0.7 }
    const other = p.assets.find((x) => !x.lib)!
    p.assets = []
    const bare = lines(await buildPlanPdf(p, s, ground(p)))
    p.assets = [{ ...other, ...at, id: 'e1', pointId: undefined, boardId: undefined, x: 3, y: 2, angle: Math.PI / 4, front: true }]
    const with_ = lines(await buildPlanPdf(p, s, ground(p)))
    expect(closed(with_)).toBe(closed(bare) + 1)
    expect(words(with_).filter((x) => x === 'Boiler by the stairs').length).toBe(2)
    expect(with_.join('\n')).not.toMatch(/NaN|undefined|Infinity/)
    expect(lines(await buildPlanPdf(p, s, { ...ground(p), furniture: false }))).toEqual(bare)
    p.assets[0].pointId = p.points[0].id
    expect(lines(await buildPlanPdf(p, s, ground(p)))).toEqual(bare)
  })

  it('has all of a car on the sheet, however far out on the drive it stands', async () => {
    await loadShelf()
    const p = buildDemo()
    const g = p.buildings.find((b) => b.grounds)!
    const l = g.levels[0]
    const car = shelfNow().get('car-hatchback') as Thing
    const far = Math.max(...(p.ground ?? []).flatMap((x) => x.pts.map((q) => q.y))) - g.origin.y
    p.assets = [{ id: 'c', tag: 'S-CAR-001', ...assetFrom(car), buildingId: g.id, levelId: l.id, x: 4, y: 0, angle: 0, h: 0 } as Asset]
    for (let out = 1; out <= 10; out++) {
      p.assets[0].y = far + out
      const all = lines(await buildPlanPdf(p, s, { ...defaultPlanOpts(), levels: [l.id] }))
      // whatever would come out past the frame is cut off at it: the box that is made for that is the last thing before the cut
      const cut = all.findIndex((x) => /^W\b/.test(x))
      const [, y, , h] = all.slice(0, cut).findLast((x) => / re$/.test(x))!.split(' ').map(Number)
      const ys = all.slice(cut, all.indexOf('Q', cut)).flatMap((x) => (/^-?[\d.]+ -?[\d.]+ [ml]$/.test(x) ? [Number(x.split(' ')[1])] : []))
      expect(ys.length).toBeGreaterThan(100)
      expect(Math.min(...ys)).toBeGreaterThan(Math.min(y, y + h))
    }
  })

  it('gives a garden a sheet for a bench and nothing else', async () => {
    await loadShelf()
    const p = buildDemo()
    const g = p.buildings.find((b) => b.grounds)!
    Object.assign(p, { ground: [], roads: [], points: p.points.filter((x) => x.buildingId !== g.id), boards: p.boards.filter((x) => x.buildingId !== g.id) })
    p.assets = p.assets.filter((x) => x.buildingId !== g.id)
    expect(sheets(p).some((x) => x.b === g)).toBe(false)
    const bench = [...shelfNow().values()].find((t) => /bench/.test(t.id) && t.spec.t === 'model') as Thing
    p.assets.push({ id: 'b', tag: 'S-BEN-001', ...assetFrom(bench), buildingId: g.id, levelId: g.levels[0].id, x: 3, y: -4, angle: 0, h: 0 } as Asset)
    expect(sheets(p).at(-1)!.b).toBe(g)
    expect(lines(await buildPlanPdf(p, s, { ...defaultPlanOpts(), levels: [g.levels[0].id] })).join('\n')).not.toMatch(/NaN|undefined|Infinity/)
  })
})
