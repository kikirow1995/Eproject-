import { describe, expect, it } from 'vitest'
import { buildDemo } from './demo'
import { addLib, assetFrom, libOf, loadShelf, shelfNow, type LibThing, type ModelSpec } from './library'
import { nowIso } from './ops'
import { defaultShare, makePack, readPack, clientCopy } from './share'
import { lookCopy } from './shown'
import { migrate } from './store'
import type { Asset, Project } from './types'

const BY = { name: 'Carter Electrical', phone: '', email: '', website: '', logo: '' }
/** One that was made for the job, by somebody whose name is on it. */
const STOOL = {
  id: 'my-stool', v: 2, kind: 'item', name: 'Round stool', words: 'seat', group: 'Seating',
  spec: { t: 'model', w: 0.4, d: 0.4, ht: 0.5, stands: 'floor', code: 'STL', parts: [{ s: 'box', at: [0, 0.25, 0], size: [0.4, 0.5, 0.4], tone: '#334455' }] },
  made: 'you', by: 'Sam Carter',
} satisfies LibThing & { spec: ModelSpec } as LibThing & { spec: ModelSpec }

/** The example house with a table, a lamp on it, a stool made for the job, a boiler with its front to the room, and a wired fitting that has looks of its own. */
async function furnished(): Promise<Project> {
  await loadShelf()
  const p = buildDemo()
  const [b, l] = [p.buildings[0], p.buildings[0].levels[0]]
  addLib(p, STOOL, [])
  const known = (id: string) => shelfNow().get(id) as typeof STOOL
  const put = (id: string, thing: typeof STOOL, x: Partial<Asset>) => p.assets.push({ id, tag: `H1-T-00${p.assets.length}`, ...assetFrom(thing), pat: [], buildingId: b.id, levelId: l.id, x: 2, y: 2, angle: 0.3, h: 0, ...x } as Asset)
  put('table', known('coffee-table'), { w: 1.4, tints: ['#8a5a2b'], notes: 'Scratched: take care' })
  put('lamp', known('table-lamp'), { h: 0.42 })
  put('stool', STOOL, {})
  Object.assign(p.points.find((x) => x.kind === 'light')!, { lib: 'chandelier' })
  return p
}
/** Of each thing, all that it is drawn and found by. */
const looks = (p: Pick<Project, 'assets' | 'points' | 'lib'>) => ({
  assets: p.assets.map(({ id, tag, name, lib, tints, plain, elec, front, kind, category, x, y, h, w, d, ht, angle, buildingId, levelId }) => ({ id, tag, name, lib, tints, plain, elec, front, kind, category, x, y, h, w, d, ht, angle, buildingId, levelId })),
  points: p.points.map(({ id, lib }) => ({ id, lib })),
  specs: p.assets.map((a) => libOf(p, a.lib)?.spec),
})

describe('furniture in a copy of a job', () => {
  it('is all in what a customer is given, with the numbers on it and nobody’s name', async () => {
    const p = await furnished()
    const copy = clientCopy(p, BY)
    expect(looks(copy)).toEqual(looks(p))
    expect(looks(p).specs.filter(Boolean)).toHaveLength(3)
    expect(JSON.stringify(copy.lib)).not.toContain('Sam Carter')
    // what was typed about it goes only with the other remarks
    expect(copy.assets.find((a) => a.id === 'table')!.notes).toBe('Scratched: take care')
    expect(clientCopy(p, BY, { ...defaultShare(), remarks: false }).assets.find((a) => a.id === 'table')!.notes).toBe('')
  })

  it('is in the file for a customer, and in one note that is shared with another engineer', async () => {
    const p = await furnished()
    const file = readPack(JSON.parse(JSON.stringify(makePack([p], BY))))!
    expect(looks(migrate(file.projects[0]))).toEqual(looks(JSON.parse(JSON.stringify(p))))
    p.notebook = [{ id: 'n1', text: 'Behind this', on: { t: 'asset', id: 'table' }, created: nowIso() }] as unknown as Project['notebook']
    const look = lookCopy(p, { kind: 'note', id: 'n1' }, BY)!
    expect(looks(look)).toEqual(looks(p))
    expect(JSON.stringify(look)).not.toMatch(/Sam Carter|Scratched/)
  })

  it('is as it was when a job is saved and opened again', async () => {
    const p = await furnished()
    expect(looks(migrate(JSON.parse(JSON.stringify(p))))).toEqual(looks(JSON.parse(JSON.stringify(p))))
  })
})
