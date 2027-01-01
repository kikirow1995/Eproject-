// Every door that a job comes in or goes out by. What it uses out of somebody's own library goes along with it, so that it looks the same
// wherever it is opened, and nothing that came with it from outside is let near the screen unless it reads.

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice, openApp, settle } from '../platform/fakeDevice'
import { startAgain } from './again'
import { copyBuilding, copyFloor, copyRoom } from './copying'
import { finishPictures, loadShelf, type LibThing } from './library'
import { addNote } from './notes'
import { newProject } from './ops'
import { pictureIds } from './photos'
import { clientCopy, makePack } from './share'
import { lookCopy } from './shown'
import type { Asset, Building, Level, Opening, Point, Project, Room } from './types'

const by = { name: 'Bright Sparks', phone: '', email: '', website: '', logo: '' }
const jpg = (s: string) => `data:image/jpeg;base64,${s}`

const chair = (id = 'chair', more: object = {}, spec: object = {}): LibThing =>
  ({ id, v: 2, kind: 'item', name: 'Our chair', group: 'Seating', made: 'ai', by: 'Sam Carter', spec: { t: 'model', w: 0.4, d: 0.4, ht: 0.5, stands: 'floor', code: 'CHR', parts: [{ s: 'box', size: [0.4, 0.5, 0.4], at: [0, 0.25, 0], tone: 't1', skin: 'cloth' }], tints: [{ name: 'Seat', tone: '#b98a5a' }], ...spec }, ...more }) as LibThing
const finish = (id: string, look: object): LibThing => ({ id, v: 1, kind: 'texture', name: `Our ${id}`, group: 'Cloth', made: 'you', by: 'Sam Carter', spec: { t: 'texture', use: ['floor'], base: '#a0b0c0', look } }) as LibThing
const GOOD = [chair(), finish('cloth', { kind: 'plain' }), finish('stone', { kind: 'picture', pic: 'pic-stone', w: 1, h: 1 })]

/** What somebody could have put in a file by hand, each of them used by something on the job. */
const HARM: unknown[] = [
  null,
  7,
  'words',
  [],
  chair('script', { name: '<script>alert(1)</script>' }),
  chair('link', { words: 'Look at https://example.com' }),
  chair('nan', {}, { parts: [{ s: 'rod', r: NaN, h: 0.4, at: [0, 0.2, 0], tone: '#111111' }] }),
  chair('text', {}, { parts: [{ s: 'rod', r: '0.2', h: 0.4, at: [0, 0.2, 0], tone: '#111111' }] }),
  chair('many', {}, { parts: Array.from({ length: 10_000 }, () => ({ s: 'rod', r: 0.2, h: 0.4, at: [0, 0.2, 0], tone: '#111111' })) }),
  chair('huge', {}, { parts: [{ s: 'box', size: [4000, 1, 1], at: [0, 0.5, 0], tone: '#111111' }] }),
  JSON.parse('{ "id": "proto", "v": 1, "kind": "item", "name": "x", "group": "x", "__proto__": { "lib": "taken" }, "constructor": 1, "spec": { "t": "model", "parts": [] } }'),
]
const HARMED = ['script', 'link', 'nan', 'text', 'many', 'huge', 'proto']

const asset = (p: Project, more: Partial<Asset>): Asset => ({ id: `a-${more.lib}`, name: 'Our chair', tag: '', category: 'other', kind: 'other', make: '', model: '', serial: '', installed: '', lastService: '', nextDue: '', condition: 'good', notes: '', w: 0.4, d: 0.4, ht: 0.5, pat: [], buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x: 1, y: 1, h: 0, angle: 0, ...more }) as Asset

/** A lounge with a chair of somebody's own in it, a television out of the app's library, and floor, walls, doors and roof all chosen. `lib`: what the job has with it. */
function furnished(lib: unknown[] = structuredClone(GOOD)): Project {
  const p = newProject('Furnished')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = [{ id: 'lounge', name: 'Lounge', type: 'living', poly: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 4 }, { x: 0, y: 4 }], floor: 'stone', walls: 'render-white', ceiling: 'plaster', make: { glass: true, dwarf: 0.6 }, built: 'conservatory' } as Room]
  l.openings = [{ id: 'door', kind: 'door', x: 2, y: 4, angle: 0, width: 2.4, height: 2.1, sill: 0, style: 'bifold', open: 0, panels: 3, colour: '#383e42', frosted: true, lib: 'garden-doors' } as Opening]
  Object.assign(b, { finish: 'brick', clad: 'brick-flemish', roof: { kind: 'hip', pitch: 30, overhang: 0.3, cover: 'slate', facets: true } })
  p.assets = [asset(p, { lib: 'chair', plain: true, tints: ['#224466'], tag: 'B01-CHR-001', angle: Math.PI / 2 }), asset(p, { lib: 'tv-43', kind: 'appliance', category: 'appliance', elec: { cls: 'II', fuse: 3 }, tag: 'B01-APP-001', x: 3 })]
  p.points = [{ id: 'lamp', kind: 'light', label: '', lib: 'chair', buildingId: b.id, levelId: l.id, x: 2, y: 2, h: 2.4, angle: 0, test: {} } as unknown as Point]
  p.lib = lib as LibThing[]
  return p
}
/** The same, with all that could be wrong with what came with it. */
function harmed(): Project {
  const p = furnished([...structuredClone(HARM), ...structuredClone(GOOD), chair('spare')])
  p.assets.push(...HARMED.map((lib) => asset(p, { lib, plain: true })))
  return p
}

/** What anybody drawing the job would be given for each thing on it. */
async function drawn(p: Project | null | undefined) {
  const { libOf, loadShelf } = await import('./library')
  await loadShelf()
  return Object.fromEntries((p?.assets ?? []).map((a) => [a.lib!, libOf(p!, a.lib)?.name]))
}
const DRAWN = { chair: 'Our chair', 'tv-43': 'TV, 43 inch', ...Object.fromEntries(HARMED.map((x) => [x, undefined])) }

let d: ReturnType<typeof fakeDevice>
// A window that was opened in one test is still there in the next, and tidies its device a second and a half after it was opened. It keeps
// to its own for as long as there is one: with nothing there for a moment in between, it would look again and find that of the next test.
afterAll(() => vi.unstubAllGlobals())

describe('coming in', () => {
  let sent: Blob[]
  beforeEach(() => {
    d = fakeDevice()
    sent = []
    vi.doMock('../platform/send', () => ({ sendFile: async (blob: Blob) => (sent.push(blob), 'saved') }))
  })
  afterEach(() => vi.doUnmock('../platform/send'))
  /** The app, with nobody having looked at the library yet, or with it here already. */
  const app = async (ready = false) => {
    const store = await openApp()
    if (ready) await (await import('./library')).loadShelf()
    return { S: () => store.getState(), ...(await import('./backup')), ...(await import('./store')) }
  }
  /** It is all there to be drawn that ought to be, what nothing uses is gone, what does not read is as it came and nobody has it, and nothing has got in anywhere else. */
  const sound = async (a: Awaited<ReturnType<typeof app>>) => {
    expect(await drawn(a.S().project)).toEqual(DRAWN)
    a.S().mutate((p) => void (p.notes = 'Changed'))
    expect(a.S().project!.lib?.map((t) => t.id)).toEqual([...HARMED, 'chair', 'cloth', 'stone'])
    expect(await drawn(a.S().project)).toEqual(DRAWN)
    expect(a.S().project!.assets).toHaveLength(2 + HARMED.length)
    expect(({} as Record<string, unknown>).lib).toBeUndefined()
  }

  for (const ready of [false, true])
    describe(ready ? 'with the library here already' : 'before the library is here', () => {
      it('from the device', async () => {
        const p = harmed()
        d.kept.set(`project:${p.id}`, p)
        // it comes when it is let come here, and not when the machine has a moment
        let come = () => {}
        const here = new Promise<void>((done) => (come = done))
        const asked = vi.fn(async () => (await here, vi.importActual<typeof import('./shelf')>('./shelf')))
        if (!ready) vi.doMock('./shelf', asked)
        const a = await app(ready)
        await a.S().openProject(p.id)
        // it is fetched for a job that wants it without anybody waiting for it, and until then what is on the job is drawn plain
        const { libOf, shelfNow } = await import('./library')
        expect(shelfNow().size > 0).toBe(ready)
        expect(!!libOf(a.S().project!, 'chair')).toBe(ready)
        await vi.waitFor(() => expect(asked).toHaveBeenCalledTimes(ready ? 0 : 1))
        come()
        await sound(a)
        vi.doUnmock('./shelf')
      })

      it('in a file of one job, in a backup, and in what an electrician has shared', async () => {
        const text = (raw: object) => JSON.stringify(raw)
        const one = await app(ready)
        expect(await one.takeIn(text({ app: 'eproject', version: 1, project: harmed() }))).toBe('Build brought in.')
        await sound(one)
        const all = await app(ready)
        const p = harmed()
        expect(await all.takeIn(text({ app: 'eproject', kind: 'backup', version: 1, projects: [p] }))).toBe('Backup restored: 1 build added.')
        await all.S().openProject(p.id)
        await sound(all)
        const theirs = await app(ready)
        const pack = { ...makePack([furnished()], by), projects: [{ ...harmed(), shared: { by, at: '2027-01-01T00:00:00Z' } }] }
        await theirs.takeIn(text(pack))
        expect(theirs.S().project?.shared).toBeTruthy()
        expect(await drawn(theirs.S().project)).toEqual(DRAWN)
      })

      it('from the account, from another window, and out of the bin', async () => {
        const a = await app(ready)
        const p = harmed()
        await a.takeFromAccount(p)
        await a.S().openProject(p.id)
        await sound(a)
        // a newer copy of it comes while it is open
        await a.S().save()
        await a.takeFromAccount({ ...harmed(), id: p.id, updated: '2099-01-01T00:00:00Z' })
        await sound(a)
        await a.S().binProject(p.id)
        await a.S().openProject((await a.S().unbin(a.S().bin[0].key))!)
        await sound(a)
      })
    })

  /** The app on a device with nothing on it, with a library that comes when it is let come here, and not when the machine has a moment. */
  const waiting = async () => {
    d = fakeDevice()
    const real = await vi.importActual<typeof import('./shelf')>('./shelf')
    let come = () => {}
    const here = new Promise<void>((done) => (come = done))
    const asked = vi.fn(async () => (await here, real))
    vi.doMock('./shelf', asked)
    const a = await app()
    const { libOf } = await import('./library')
    return { a, come: () => come(), onTheWay: () => vi.waitFor(() => expect(asked).toHaveBeenCalledTimes(1), { interval: 5 }), looks: () => a.S().project?.assets.map((x) => libOf(a.S().project!, x.lib)?.name) }
  }

  it('lets the library come first, where it is on the device, so that nothing on the job is a plain box for a blink', async () => {
    for (const door of ['opened', 'brought in', 'looked at']) {
      const { a, come, onTheWay, looks } = await waiting()
      const p = furnished()
      if (door === 'opened') await a.takeFromAccount(p)
      const first: unknown[] = []
      const stop = a.useStore.subscribe((s, was) => void (s.project && !was.project && first.push(looks())))
      const going = door === 'opened' ? a.S().openProject(p.id) : door === 'brought in' ? a.S().importProject(p) : a.S().lookAt(p)
      await onTheWay()
      expect(a.S().project, door).toBeNull()
      come()
      await going
      stop()
      expect(first, door).toEqual([['Our chair', 'TV, 43 inch']])
    }
    vi.doUnmock('./shelf')
  })

  it('has what is done while the library is on its way, and what comes in then', async () => {
    for (const typed of [false, true]) {
      const { a, come, onTheWay } = await waiting()
      await a.S().createProject('Plain')
      const plain = a.S().project!.id
      const p = furnished()
      await a.takeFromAccount(p)
      const going = a.S().openProject(p.id)
      await onTheWay()
      if (typed) a.S().mutate((x) => void (x.ref = 'typed meanwhile'))
      await a.takeFromAccount({ ...furnished(), id: p.id, name: 'Furnished, and painted', updated: '2099-01-01T00:00:00Z' })
      expect(a.S().project?.id).toBe(plain)
      come()
      await going
      expect(a.S().project?.name).toBe('Furnished, and painted')
      expect((d.kept.get(`project:${plain}`) as Project).ref).toBe(typed ? 'typed meanwhile' : '')
    }
    vi.doUnmock('./shelf')
  })

  it('does not fetch the library for a job with nothing out of it', async () => {
    const asked = vi.fn(async () => vi.importActual<typeof import('./shelf')>('./shelf'))
    vi.doMock('./shelf', asked)
    const a = await app()
    await a.S().createProject('Plain')
    await settle()
    expect(asked).not.toHaveBeenCalled()
    await a.S().importProject(furnished())
    await vi.waitFor(() => expect(asked).toHaveBeenCalledTimes(1))
    vi.doUnmock('./shelf')
    await drawn(a.S().project)
  })

  it('goes into a backup, and into a file, with the pictures that its finishes are made of, and comes back the same', async () => {
    const a = await app(true)
    const { putPicture, getPicture } = await import('../platform/pictures')
    await putPicture('pic-stone', jpg('stone'))
    await putPicture('pic-mine', jpg('mine'))
    a.S().setSettings((s) => void (s.myThings = [finish('mine', { kind: 'picture', pic: 'pic-mine', w: 1, h: 1 })]))
    const p = furnished()
    await a.S().importProject(p)
    expect(a.S().index[0].pictures).toEqual(['pic-stone'])
    await a.exportProject(p.id)
    await a.backupAll()
    const [one, all] = await Promise.all(sent.map((x) => x.text()))
    expect(Object.keys(JSON.parse(one).pictures)).toEqual(['pic-stone'])
    expect(Object.keys(JSON.parse(all).pictures).sort()).toEqual(['pic-mine', 'pic-stone'])
    expect(await getPicture('pic-stone')).toBe(jpg('stone'))

    for (const text of [one, all]) {
      d = fakeDevice()
      const b = await app(true)
      await b.takeIn(text)
      await b.S().openProject(p.id)
      const got = b.S().project!
      expect({ assets: got.assets, points: got.points, lib: got.lib, buildings: got.buildings }).toEqual({ assets: p.assets, points: p.points, lib: GOOD, buildings: p.buildings })
      expect(await (await import('../platform/pictures')).getPicture('pic-stone')).toBe(jpg('stone'))
      expect(b.S().settings.myThings?.map((t) => t.id)).toEqual(text === all ? ['mine'] : undefined)
    }
  })
})

describe('going out', () => {
  const offered = () => furnished(structuredClone(GOOD).map((t) => ({ ...t, state: 'offered', answer: 'Not this one' })))
  /** Everything that is out of the library, or was chosen from it, wherever it is on the job. */
  const chosen = (p: Pick<Project, 'assets' | 'points' | 'buildings' | 'lib'>) => {
    const l = p.buildings[0].levels[0]
    return { assets: p.assets.map(({ lib, plain, tints, elec, tag, angle }) => ({ lib, plain, tints, elec, tag, angle })), points: p.points.map((x) => x.lib), rooms: l.rooms.map(({ notes: _notes, ...r }) => r), openings: l.openings, clad: p.buildings[0].clad, roof: p.buildings[0].roof, specs: p.lib?.map((t) => ({ id: t.id, v: t.v, name: t.name, spec: t.spec })) }
  }

  it('goes to a customer as it looks, and without who made it or what was said of it', () => {
    const p = offered()
    const before = JSON.stringify(p)
    const c = clientCopy(p, by)
    expect(chosen(c)).toEqual(chosen(p))
    expect(pictureIds(c)).toEqual(['pic-stone'])
    for (const t of c.lib!) expect(Object.keys(t).filter((k) => ['made', 'by', 'state', 'answer'].includes(k)), t.id).toEqual([])
    for (const word of ['Sam Carter', 'Not this one', 'offered']) expect(JSON.stringify(c)).not.toContain(word)
    expect(JSON.stringify(p)).toBe(before)
    // a job with nothing of the kind has nothing put on it
    expect(clientCopy(newProject('Plain'), by)).not.toHaveProperty('lib')
    // nor does it matter what else is in there
    for (const lib of [null, 7, 'words', {}, [null, 7, 'words', [], ...offered().lib!]]) expect(JSON.stringify(clientCopy({ ...p, lib: lib as LibThing[] }, by))).not.toContain('Sam Carter')
  })

  it('goes with one note that is shared with another engineer', () => {
    const p = offered()
    const n = addNote(p, { text: 'Behind this chair', on: { t: 'asset', id: p.assets[0].id } })
    const c = lookCopy(p, { kind: 'note', id: n.id }, by)!
    expect(chosen(c)).toEqual(chosen(p))
    expect(JSON.stringify(c)).not.toContain('Sam Carter')
  })

  it('stays when the job is done again at another place, without what was found of it at the first', () => {
    const p = furnished()
    p.assets[1].pat = [{ date: '2027-01-01', cls: 'II', visual: true, result: 'pass', by: 'Sam Carter', note: '' }]
    const q = structuredClone(p)
    startAgain(q, {})
    expect(chosen(q)).toEqual(chosen(p))
    expect(q.assets[1].pat).toEqual([])
    expect(q.lib).toEqual(p.lib)
  })
})

describe('copied on the job', () => {
  beforeEach(loadShelf)
  const like = (a: Asset) => ({ lib: a.lib, plain: a.plain, tints: a.tints, elec: a.elec, name: a.name })
  const chair2 = (p: Project) => p.assets.filter((a) => a.lib === 'chair')[1]
  /** Which way the front of it looks. */
  const front = (a: Asset) => [Math.cos(a.angle + Math.PI / 2), Math.sin(a.angle + Math.PI / 2)].map((n) => Math.round(n * 1000) / 1000 + 0)
  const storey = (b: Building, id?: string): Level => b.levels.find((l) => l.id === id)!

  it('is the same thing in the same colours, numbered on with the same letters', () => {
    const p = furnished()
    const was = structuredClone(p.assets)
    const l = p.buildings[0].levels[0]
    const id = copyRoom(p, 'lounge', { wiring: 'none' })
    // told apart by their numbers, and not by what they are called
    expect(p.assets.slice(2).map(like)).toEqual(was.map(like))
    expect(p.assets.map((a) => a.tag)).toEqual(['B01-CHR-001', 'B01-APP-001', 'B01-CHR-002', 'B01-APP-002'])
    expect(p.assets.slice(0, 2)).toEqual(was)
    expect(l.rooms.find((r) => r.id === id)).toMatchObject({ floor: 'stone', walls: 'render-white', ceiling: 'plaster', make: { glass: true, dwarf: 0.6 }, built: 'conservatory' })
    expect(l.openings[1]).toMatchObject({ style: 'bifold', open: 0, panels: 3, colour: '#383e42', frosted: true, lib: 'garden-doors' })
  })

  it('goes on to another storey, and to another building, with a number that nothing else on the job has', () => {
    const p = furnished()
    const [b] = p.buildings
    const up = storey(b, copyFloor(p, b.id, b.levels[0].id, { wiring: 'none' }))
    expect(up.rooms[0]).toMatchObject({ floor: 'stone', make: { glass: true, dwarf: 0.6 } })
    expect(up.openings[0]).toMatchObject({ style: 'bifold', panels: 3 })
    expect([like(p.assets[2]).lib, p.assets[2].levelId, p.assets[2].tag]).toEqual(['chair', up.id, 'B01-CHR-002'])
    const q = furnished()
    copyBuilding(q, q.buildings[0].id, { wiring: 'none' })
    expect(q.buildings[1]).toMatchObject({ clad: 'brick-flemish', roof: { cover: 'slate', facets: true } })
    // one run of numbers for the whole job, so that "chair 2" is one chair and not one in each building
    expect(q.assets.map((a) => a.tag)).toEqual(['B01-CHR-001', 'B01-APP-001', 'B02-CHR-002', 'B02-APP-002'])
  })

  it('looks the right way in a mirror image', () => {
    for (const [turn, was, over] of [
      [0, [0, 1], [0, 1]],
      [Math.PI / 2, [-1, 0], [1, 0]],
      [Math.PI, [0, -1], [0, -1]],
      [Math.PI / 6, [-0.5, 0.866], [0.5, 0.866]],
    ] as const) {
      const p = furnished()
      p.assets[0].angle = turn
      expect(front(p.assets[0])).toEqual(was)
      copyRoom(p, 'lounge', { mirror: true, wiring: 'none' })
      expect(front(chair2(p))).toEqual(over)
    }
  })
})

describe('taken off the job', () => {
  beforeEach(() => void (d = fakeDevice()))

  it('goes with the last thing that used it, and comes back with Undo', async () => {
    const store = await openApp()
    const S = () => store.getState()
    await S().importProject(furnished())
    await drawn(S().project)
    const lib = () => S().project!.lib?.map((t) => t.id)
    const off = (id: string) => S().mutate((p) => void (p.assets = p.assets.filter((a) => a.lib !== id)))
    off('tv-43')
    expect(lib()).toEqual(['chair', 'cloth', 'stone'])
    const all = S().project!.lib
    // there is a light like it still
    off('chair')
    expect(S().project!.lib).toBe(all)
    S().mutate((p) => void (p.points = []))
    expect(lib()).toEqual(['stone'])
    S().mutate((p) => void delete p.buildings[0].levels[0].rooms[0].floor)
    expect(S().project).not.toHaveProperty('lib')
    S().undo()
    S().undo()
    expect(S().project!.lib).toEqual(all)
    S().redo()
    expect(lib()).toEqual(['stone'])
  })

  it('keeps the picture that a finish is made of for as long as Undo can bring it back, and for as long as somebody has it for the next job', async () => {
    const store = await openApp()
    const S = () => store.getState()
    const { tidy } = await import('./store')
    const { putPicture } = await import('../platform/pictures')
    const { storage } = await import('../platform/storage')
    for (const id of ['pic-stone', 'pic-mine', 'pic-stray']) await putPicture(id, jpg(id))
    await S().importProject(furnished())
    await drawn(S().project)
    S().setSettings((s) => void (s.myThings = [finish('mine', { kind: 'picture', pic: 'pic-mine', w: 1, h: 1 })]))
    S().mutate((p) => void delete p.buildings[0].levels[0].rooms[0].floor)
    await S().save()
    expect(S().index[0].pictures).toEqual([])
    const pictures = () => [...d.kept.keys()].filter((k) => k.startsWith('photo:')).sort()
    const sweep = async () => {
      // nothing has had them for a long time
      d.kept.set('loose', { 'pic-stone': 0, 'pic-mine': 0, 'pic-stray': 0 })
      await tidy(await storage(), { index: S().index, old: [], gone: 0 })
    }
    await sweep()
    expect(pictures()).toEqual(['photo:pic-mine', 'photo:pic-stone'])
    await S().closeProject()
    await sweep()
    expect(pictures()).toEqual(['photo:pic-mine'])
    expect(finishPictures(S().settings.myThings)).toEqual(['pic-mine'])
  })
})
