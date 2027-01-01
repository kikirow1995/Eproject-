// What the AI can do to the library, and that it can do nothing else by it. All of it goes in by the one door that everything which it asks
// for comes in by, as it would in the app.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAccount } from '../account/state'
import { assetFrom, loadShelf, shelfNow, type LibKind, type LibThing, type ModelSpec } from '../model/library'
import { keepMine, madeBy, madeNow, useMade, type Ways } from '../model/made'
import { addRoom, newProject } from '../model/ops'
import { readThing } from '../model/readthing'
import { STOPPED, useStore } from '../model/store'
import type { TextureSpec } from '../model/surfaces'
import type { Asset, Project } from '../model/types'
import { taken } from './keeper'
import { mended } from './making'
import { asSent, rulesFor, toGoBy } from './makingRules'
import { runTool, type Told } from './tools'

vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
vi.mock('../features/camera', async (real) => ({ ...(await real<typeof import('../features/camera')>()), pictureOf: async () => ({ data: 'data:image/jpeg;base64,AAAA', w: 4, h: 3 }) }))
// there is nothing here to draw one on
const shot = vi.hoisted(() => ({ of: [] as string[], none: false }))
vi.mock('./shots', () => ({
  shotOf: async (t: { id: string; v: number }) => {
    shot.of.push(`${t.id} ${t.v}`)
    return shot.none ? undefined : { pic: { data: 'data:image/jpeg;base64,BBBB', w: 960, h: 480 }, words: 'On the left it is seen from its front.' }
  },
}))

type Bag = Record<string, unknown>
const make = (x: unknown): Promise<Told> => runTool('make', x as Bag)
const mine = (): LibThing[] => useStore.getState().settings.myThings ?? []
const spec = (t: LibThing) => t.spec as unknown as Bag

const LEG = { s: 'rod', r: 0.02, h: 0.45, at: [-0.18, 0.225, -0.18], tone: 'oak', again: [{ n: 2, by: [0.36, 0, 0] }, { n: 2, by: [0, 0, 0.36] }] }
/** A stool, as it would be sent. */
const STOOL = {
  do: 'new',
  kind: 'item',
  name: 'Kitchen stool, square',
  words: 'breakfast bar seat',
  spec: { parts: [LEG, { s: 'box', size: [0.42, 0.05, 0.42], at: [0, 0.475, 0], tone: 't1', r: 0.02 }], tints: [{ name: 'Seat', tone: 'sage' }] },
}
const TILES = { do: 'new', kind: 'texture', name: 'Tiles, green and cream', spec: { use: ['floor'], base: '#8f9f86', look: { kind: 'units', w: 0.2, h: 0.2, joint: 0.003, joints: '#cfcabc', tones: ['#6f8a6a', 'cream'], bond: 'stack', turns: true } } }

/** One of them, stood on a job. */
const standing = (d: Project, t: LibThing): Asset => ({ id: 'a1', ...assetFrom(t as LibThing & { spec: ModelSpec }), buildingId: d.buildings[0].id, levelId: d.buildings[0].levels[0].id, x: 1, y: 1, h: 0, angle: 0, tag: 'KIT-001', pat: [], photos: [] }) as unknown as Asset

beforeAll(loadShelf)
beforeEach(() => {
  vi.stubGlobal('window', { setTimeout: () => 0 })
  shot.of = []
  shot.none = false
  useAccount.setState({ me: undefined })
  useMade.setState({ own: undefined, everybody: [], stands: new Map(), ways: undefined })
  useStore.setState((s) => ({ project: newProject('Job'), own: null, past: [], future: [], index: [], locked: false, settings: { ...s.settings, myThings: undefined } }))
})

describe('something that the app has not got', () => {
  it('is written down as it was told to be, kept, and looked at', async () => {
    const job = useStore.getState().project
    const r = await make(STOOL)
    expect(r).toMatchObject({ did: 'Made Kitchen stool, square', pics: [{ w: 960 }] })
    expect(r.wrong).toBeFalsy()
    expect(r.text).toMatch(/in their library, under Items/)
    const [t] = mine()
    expect(t).toMatchObject({ kind: 'item', v: 1, made: 'ai', name: 'Kitchen stool, square', group: 'Seating', words: 'breakfast bar seat' })
    // colours by their names, sizes measured off it, and letters for its number
    expect(spec(t)).toMatchObject({ t: 'model', w: 0.42, d: 0.42, ht: 0.5, tints: [{ name: 'Seat', tone: expect.stringMatching(/^#[0-9a-f]{6}$/) }] })
    expect(spec(t).code).toMatch(/^[A-Z]{1,4}$/)
    expect(r.made).toBe(t.id)
    expect(shot.of).toEqual([`${t.id} 1`])
    // it is in the library, and nowhere else: the job is the one that it was, and there is nothing to undo
    expect(r.changed).toBeFalsy()
    expect(useStore.getState().project).toBe(job)
    expect(useStore.getState().past).toEqual([])
    // and is found, chosen and put in from there like all the rest
    expect((await runTool('find', { words: 'kitchen stool square' })).text).toContain('Kitchen stool, square')
  })
  it('goes on the shelf for what it is, whichever that was said to be', async () => {
    await make({ ...STOOL, name: 'Toaster, two slices', spec: { ...STOOL.spec, elec: { cls: 'I', watts: 900, fuse: 5 } } })
    await make(TILES)
    await make({ do: 'new', kind: 'part', name: 'Bi-fold doors, 4 m', spec: { of: 'door', style: 'bifold', width: 4 } })
    // a kind that was not said is told by what is in it
    await make({ do: 'new', name: 'Low conservatory', spec: { of: 'conservatory', style: 'leanto', width: 3.2, depth: 2.2 } })
    expect(mine().map((t) => [t.name, t.kind])).toEqual([['Toaster, two slices', 'asset'], ['Tiles, green and cream', 'texture'], ['Bi-fold doors, 4 m', 'part'], ['Low conservatory', 'part']])
    expect(spec(mine()[0])).toMatchObject({ code: 'APP', elec: { cls: 'I', watts: 900, fuse: 5 } })
    // cream is a colour by its name there as well
    expect((mine()[1].spec as TextureSpec).look).toMatchObject({ kind: 'units', tones: ['#6f8a6a', expect.stringMatching(/^#[0-9a-f]{6}$/)] })
    expect(spec(mine()[2])).toMatchObject({ width: 4, height: 2.1 })
    expect(spec(mine()[3])).toMatchObject({ style: 'leanto', dwarf: 0.6, doors: 'french' })
  })
  it('says what is wrong with one that will not do, keeps nothing of it, and takes it once that is right', async () => {
    const r = await make({ ...STOOL, spec: { parts: [{ s: 'cube', size: [1, 1, 1], tone: '#fff' }, { s: 'rod', r: 0.1, at: [0, 0, 0], tone: 'nosuchcolour' }] } })
    expect(r.wrong).toBe(true)
    expect(r.text).toMatch(/part 1, s: one of box, rod, ball, lathe, push/)
    expect(r.text).toMatch(/part 2, h/)
    expect(r.text).toMatch(/part 2, tone/)
    expect(mine()).toEqual([])
    expect(shot.of).toEqual([])
    expect((await make({ ...STOOL, spec: {} })).text).toMatch(/parts: there are none/)
    expect((await make({ ...STOOL, spec: undefined })).text).toMatch(/rules/)
    expect((await make({ ...STOOL, name: '  ' })).text).toMatch(/name/)
    // it was written down inside of a line of words: that is as good
    expect((await make({ ...STOOL, spec: JSON.stringify(STOOL.spec) })).wrong).toBeFalsy()
    expect(mine()).toHaveLength(1)
  })
  it('is there all the same where no picture of it can be drawn, and that is said', async () => {
    shot.none = true
    const r = await make(STOOL)
    expect(r.wrong).toBeFalsy()
    expect(r.pics).toBeUndefined()
    expect(r.text).toMatch(/No picture/)
    expect(mine()).toHaveLength(1)
  })
  it('is of one shape, of eighty, and not of eighty-one', async () => {
    const part = (i: number) => ({ s: 'box', size: [0.1, 0.1, 0.1], at: [(i % 9) * 0.2, 0.05 + Math.floor(i / 9) * 0.2, 0], tone: '#8a5a3c' })
    const of = (n: number) => make({ do: 'new', kind: 'item', name: `Blocks ${n}`, spec: { parts: Array.from({ length: n }, (_, i) => part(i)) } })
    expect((await of(1)).wrong).toBeFalsy()
    expect((await of(80)).wrong).toBeFalsy()
    expect((await of(81)).text).toMatch(/80 is the most/)
    expect((await of(0)).wrong).toBe(true)
    expect(mine().map((t) => (t.spec as ModelSpec).parts.length)).toEqual([1, 80])
  })
  it('is of a name that no other on the shelf has, in any alphabet', async () => {
    const shelf = [...shelfNow().values()].find((t) => t.kind === 'item')!
    expect((await make({ ...STOOL, name: shelf.name.toUpperCase() })).text).toMatch(/one of that name already/)
    for (const name of ['Кухонный стул', '厨房凳子', 'Stół kuchenny', 'كرسي المطبخ', 'Tabouret de l’été']) expect((await make({ ...STOOL, name })).wrong, name).toBeFalsy()
    expect(mine().map((t) => t.name)).toEqual(['Кухонный стул', '厨房凳子', 'Stół kuchenny', 'كرسي المطبخ', 'Tabouret de l’été'])
    for (const t of mine()) expect(spec(t).code, t.name).toMatch(/^[A-Z]{1,4}$/)
    expect((await make({ ...STOOL, name: 'stół KUCHENNY' })).text).toMatch(/l:[0-9a-f]{8} Stół kuchenny/)
    expect((await make({ ...STOOL, name: 'x'.repeat(400) })).wrong).toBe(true)
  })
})

describe('putting it right', () => {
  it('needs only what is different, a part by its number', async () => {
    const { made } = await make(STOOL)
    const r = await make({ do: 'change', id: `l:${made!.slice(0, 8)}`, spec: { parts: [{ n: 2, size: [0.42, 0.08, 0.42] }, { n: 'new', s: 'box', size: [0.3, 0.02, 0.02], at: [0, 0.15, 0.18], tone: 'oak' }], tints: [{ n: 1, tone: 'navy' }] } })
    expect(r).toMatchObject({ did: 'Changed Kitchen stool, square', made })
    expect(r.wrong).toBeFalsy()
    const [t] = mine()
    expect(mine()).toHaveLength(1)
    expect(t).toMatchObject({ id: made, v: 2, name: 'Kitchen stool, square', words: 'breakfast bar seat' })
    const { parts, tints } = t.spec as ModelSpec
    expect(parts).toHaveLength(3)
    expect(parts[1]).toMatchObject({ s: 'box', size: [0.42, 0.08, 0.42], tone: 't1', r: 0.02 })
    expect(tints).toMatchObject([{ name: 'Seat' }])
    expect(shot.of).toEqual([`${made} 1`, `${made} 2`])
    // one is taken out, and the others keep their places
    await make({ do: 'change', id: 'kitchen stool, square', spec: { parts: [{ n: 3, gone: true }] } })
    expect((mine()[0].spec as ModelSpec).parts).toHaveLength(2)
    expect(mine()[0].v).toBe(3)
    // called something else, with nothing said of what it is made of
    await make({ do: 'change', id: made, name: 'Breakfast stool' })
    expect(mine()[0]).toMatchObject({ v: 4, name: 'Breakfast stool' })
  })
  it('changes nothing where nothing is different, or where it would not do', async () => {
    const { made } = await make(STOOL)
    const was = mine()[0]
    const r = await make({ do: 'change', id: made, spec: { parts: [{ n: 2, r: 0.02 }] } })
    expect(r.text).toMatch(/Nothing about .* is different/)
    expect(r.did).toBeUndefined()
    expect((await make({ do: 'change', id: made, spec: { parts: [{ n: 2, size: [0, 0, 0] }] } })).wrong).toBe(true)
    expect((await make({ do: 'change', id: made, spec: 'taller' })).wrong).toBe(true)
    expect(mine()[0]).toBe(was)
    expect((await make({ do: 'change', spec: {} })).text).toMatch(/Say which one/)
    expect((await make({ do: 'change', id: 'Kitchen stoll', spec: {} })).text).toMatch(/nearest are:\nl:[0-9a-f]{8} Kitchen stool, square/)
  })
  it('takes the last way of drawing a finish away with a new one, and keeps the rest', () => {
    const was = { base: '#a0a0a0', look: { kind: 'units', w: 0.2, h: 0.1, gap: 0.01, joint: '#ffffff', tones: ['#111111'] } }
    expect(mended(was, { look: { w: 0.3 } })).toEqual({ base: '#a0a0a0', look: { ...was.look, w: 0.3 } })
    expect(mended(was, { look: { kind: 'plain' } })).toEqual({ base: '#a0a0a0', look: { kind: 'plain' } })
    expect(mended({ a: 1, top: true }, { top: null })).toEqual({ a: 1 })
    // a list whose things do not say which they are takes the place of all that was there
    expect(mended({ parts: [{ s: 'box' }, { s: 'rod' }] }, { parts: [{ s: 'ball' }] })).toEqual({ parts: [{ s: 'ball' }] })
    // and another shape has nothing of the old one's sizes about it
    expect(mended({ parts: [{ s: 'box', size: [1, 1, 1], at: [0, 1, 0], tone: '#111111' }] }, { parts: [{ n: 1, s: 'rod', r: 0.1, h: 1 }] })).toEqual({ parts: [{ s: 'rod', r: 0.1, h: 1, at: [0, 1, 0], tone: '#111111' }] })
  })
  it('says so where there is no part of that number, and never makes one out of what was sent for it', async () => {
    const { made } = await make(STOOL)
    const was = mine()[0]
    for (const n of [0, 3, 99, -1, 1.5, '3', 'two', null]) {
      const r = await make({ do: 'change', id: made, spec: { parts: [{ n, tone: 'navy' }] } })
      expect(r.wrong, String(n)).toBe(true)
      expect(r.text, String(n)).toMatch(/parts: there is no number .*from 1 to 2.*"new"/)
      expect((await make({ do: 'change', id: made, spec: { parts: [{ n, gone: true }] } })).text, String(n)).toMatch(/there is no number/)
    }
    // nor of one that is taken away in the same breath, or of a list that has nothing in it
    expect((await make({ do: 'change', id: made, spec: { parts: [{ n: 1, gone: true }, { n: 1, tone: 'navy' }] } })).text).toMatch(/there is no number 1/)
    expect((await make({ do: 'change', id: made, spec: { tints: [{ n: 2, tone: 'navy' }] } })).text).toMatch(/tints: there is no number 2/)
    expect(mine()[0]).toBe(was)
    // the number may have been written as a word, as "new" is
    expect((await make({ do: 'change', id: made, spec: { parts: [{ n: '2', tone: 'navy' }] } })).wrong).toBeFalsy()
    expect((mine()[0].spec as ModelSpec).parts).toMatchObject([{ s: 'rod' }, { s: 'box', tone: expect.stringMatching(/^#/) }])
    // and one may be the first of its list
    const plainer = (await make({ ...STOOL, name: 'Kitchen stool, plain', spec: { parts: [{ ...LEG }] } })).made
    expect((await make({ do: 'change', id: plainer, spec: { tints: [{ n: 'new', name: 'Legs', tone: 'navy' }], parts: [{ n: 1, tone: 't1' }] } })).text).not.toMatch(/Not as you sent it/)
  })
  it('gives a finish that is their own photo another name, and never touches the photo', async () => {
    const photo = readThing({ id: '33333333-aaaa-4aaa-8aaa-333333333333', v: 1, kind: 'texture', group: 'Brick', name: 'Our wall', spec: { use: ['outside'], base: '#aa8866', look: { kind: 'picture', pic: 'pic1', w: 1, h: 1 } } }).thing!
    keepMine(photo)
    const r = await make({ do: 'change', id: 'Our wall', name: 'The old wall', group: 'Stone' })
    expect(r.text).toMatch(/^Changed: /)
    expect(mine()).toMatchObject([{ name: 'The old wall', group: 'Stone', v: 2, spec: photo.spec }])
    for (const look of [{ pic: 'pic2' }, { w: 2 }, { kind: 'picture', pic: 'pic2', w: 1, h: 1 }]) expect((await make({ do: 'change', id: 'The old wall', spec: { look } })).text).toMatch(/a picture is only for a photo that they put in themselves/)
    // nor is there another with the same photo
    expect((await make({ do: 'new', id: 'The old wall', name: 'A new wall', spec: {} })).wrong).toBe(true)
    expect((await make({ do: 'new', kind: 'texture', name: 'A new wall', spec: { use: ['outside'], base: '#aa8866', look: { kind: 'picture', pic: 'pic1', w: 1, h: 1 } } })).wrong).toBe(true)
    expect(mine()).toMatchObject([{ name: 'The old wall', spec: photo.spec }])
  })
  it('says how it is written now, and shows it again', async () => {
    await make(STOOL)
    const r = await make({ do: 'look', id: 'Kitchen stool, square' })
    expect(r).toMatchObject({ made: mine()[0].id, pics: [{ w: 960 }] })
    const said = JSON.parse(/^spec: (.*)$/m.exec(r.text)![1]) as Bag
    // what is given can be sent back as it is, and it is the same thing
    expect((await make({ do: 'change', id: 'Kitchen stool, square', spec: said })).text).toMatch(/Nothing about/)
  })
})

describe('what is there already', () => {
  const chair = () => [...shelfNow().values()].find((t) => t.name === 'Office chair') ?? shelfNow().get('office-chair')!
  it('is looked for first, on all the shelves or on one', async () => {
    const r = await make({ do: 'list', words: 'office chair' })
    expect(r.text).toContain(chair().name)
    expect((await make({ do: 'list', kind: 'texture', words: 'red brick' })).text).toMatch(/texture, /)
    expect((await make({ do: 'list', words: 'submarine periscope' })).text).toMatch(/nothing like "submarine periscope".*rules/)
    const all = await make({ do: 'list' })
    expect(all.text).toMatch(/They have made nothing of their own yet/)
    expect(all.text).toMatch(/Items: .*Seating \(\d+\)/)
    expect(all.text.length).toBeLessThan(2500)
    await make(STOOL)
    expect((await make({ do: 'list' })).text).toMatch(/l:[0-9a-f]{8} Kitchen stool, square \(item, Seating, 0.42 across, 0.42 deep, 0.5 high, theirs\)/)
  })
  it('is not changed, but can be begun from', async () => {
    for (const x of ['change', 'delete', 'offer']) expect((await make({ do: x, id: chair().id, name: 'Mine', spec: { h: 0 } })).wrong, x).toBe(true)
    expect(mine()).toEqual([])
    const r = await make({ do: 'new', id: chair().id, name: 'Office chair, mustard', spec: { tints: [{ n: 1, tone: 'mustard' }] } })
    expect(r.wrong).toBeFalsy()
    const [t] = mine()
    expect(t.id).not.toBe(chair().id)
    expect(t).toMatchObject({ kind: chair().kind, group: chair().group, made: 'ai', v: 1 })
    expect((t.spec as ModelSpec).parts).toHaveLength((chair().spec as ModelSpec).parts.length)
    expect((t.spec as ModelSpec).tints![0].tone).not.toBe((chair().spec as ModelSpec).tints![0].tone)
  })
  it('has rules that come from what reads it, and every one that they give to go by reads as it is', async () => {
    for (const kind of ['item', 'asset', 'texture', 'part'] as LibKind[]) {
      const r = await make({ do: 'rules', kind })
      expect(r.text, kind).not.toMatch(/undefined|NaN|\[object/)
      // about two cents' worth is the most that any of them should come to
      expect(r.text.length, kind).toBeLessThan(8000)
      const by = toGoBy(kind, shelfNow())
      expect(by, kind).toHaveLength(3)
      for (const t of by) {
        expect(r.text).toContain(JSON.stringify(asSent(t)))
        // it is read on the page of what is made, so it is something to be read
        expect(t.words, t.name).toMatch(/^[A-Z].{20,90}\.$/)
        const got = readThing({ id: 'x', v: 1, kind, ...asSent(t) })
        expect([got.wrong, got.eased], t.name).toEqual([[], []])
        // and is taken when it is sent, but for its name
        expect((await make({ do: 'new', kind, ...asSent(t), name: `${t.name} again` })).wrong, t.name).toBeFalsy()
      }
      useStore.setState((s) => ({ settings: { ...s.settings, myThings: undefined } }))
    }
    expect((await make({ do: 'rules' })).text).toMatch(/item.*\n.*asset.*\n.*texture.*\n.*part/)
    expect(rulesFor('item', new Map(), '')).not.toMatch(/undefined/)
  })
  it('is brought up to date on the job that is open when it is asked for, and not before', async () => {
    await make(STOOL)
    const t = mine()[0]
    useStore.getState().mutate((d) => {
      d.lib = [t]
      d.assets.push(standing(d, t))
    })
    const r = await make({ do: 'change', id: t.id, spec: { parts: [{ n: 2, size: [0.5, 0.05, 0.42] }] } })
    expect(r.text).toMatch(/set: \{ latest: true \}/)
    expect(useStore.getState().project!.lib![0].v).toBe(1)
    const ref = `l:${t.id.slice(0, 8)}`
    const up = await runTool('change', { changes: [{ id: ref, set: { latest: true } }] })
    expect(up).toMatchObject({ changed: true })
    expect(up.text).toMatch(/Kitchen stool, square is as it is in the library now/)
    expect(useStore.getState().project!.lib![0].v).toBe(2)
    expect(useStore.getState().project!.assets[0].w).toBe(0.5)
    // it is one step to undo, and there is nothing to do the second time
    expect(useStore.getState().past).toHaveLength(2)
    expect((await runTool('change', { changes: [{ id: ref, set: { latest: true } }] })).wrong).toBe(true)
    expect((await runTool('change', { changes: [{ id: ref, set: { name: 'Mine' } }] })).text).toMatch(/make \{ do: "change" \}/)
  })
  it('is altered where it stands, once it is a piece of a building that has been put up', async () => {
    await make({ do: 'new', kind: 'part', ...asSent(toGoBy('part', shelfNow())[1]) })
    const t = mine()[0]
    useStore.getState().mutate((d) => {
      const [b, at] = [d.buildings[0], [[0, 0], [4, 0], [4, 3], [0, 3]].map(([x, y]) => ({ x, y }))]
      addRoom(d, b.id, b.levels[0].id, at, 'conservatory')!.built = t.id
      d.lib = [t]
    })
    // it is not said of one that the job has as it is
    expect((await runTool('make', { do: 'look', id: t.id })).text).not.toMatch(/put up/)
    const r = await runTool('make', { do: 'change', id: t.id, spec: { depth: 3.5 } })
    expect(r.text).toMatch(/put up on the build that is open stays as it is: change alters that/)
    expect(r.text).not.toContain('latest')
    const no = await runTool('change', { changes: [{ id: `l:${t.id.slice(0, 8)}`, set: { latest: true } }] })
    expect(no.wrong).toBe(true)
    expect(no.text).toMatch(/altered where it stands/)
    expect(useStore.getState().project!.lib![0].v).toBe(1)
  })
})

/** What others have made and everybody has, and what the account does about what is theirs. */
const OTHERS: LibThing = { ...(readThing({ id: '11111111-aaaa-4aaa-8aaa-111111111111', v: 3, kind: 'item', group: 'Seating', name: 'Bench, slatted', spec: { code: 'BNC', parts: [{ s: 'box', size: [1.2, 0.45, 0.4], at: [0, 0.225, 0], tone: '#8a5a3c' }] } }).thing as LibThing) }
const account = (role: 'engineer' | 'creator' | 'customer', own: LibThing[] = []) => {
  const ways = { keep: vi.fn(), drop: vi.fn(), cannot: () => undefined, look: vi.fn(), offer: vi.fn(async () => {}), unoffer: vi.fn(), read: vi.fn(), decide: vi.fn(), takeBack: vi.fn() } satisfies Record<keyof Ways, unknown>
  useAccount.setState({ me: { id: 'me', email: 'sam@example.com', name: 'Sam Carter', role } as never })
  useMade.setState({ own, everybody: [OTHERS], stands: new Map(own.map((t) => [t.id, { state: 'mine' as const }])), ways: ways as unknown as Ways })
  return ways
}

describe('with an account', () => {
  it('is kept there, and offered to whoever runs the app only when it is asked for', async () => {
    const ways = account('engineer')
    await make(STOOL)
    expect(ways.keep).toHaveBeenCalledTimes(1)
    const t = ways.keep.mock.calls[0][0] as LibThing
    expect(mine()).toEqual([])
    expect(ways.offer).not.toHaveBeenCalled()
    useMade.setState({ own: [t], stands: new Map([[t.id, { state: 'mine' }]]) })
    expect(await make({ do: 'offer', id: t.id })).toMatchObject({ did: 'Sent Kitchen stool, square to be looked at' })
    expect(ways.offer).toHaveBeenCalledWith(t.id)
    useMade.setState({ stands: new Map([[t.id, { state: 'offered' }]]) })
    expect((await make({ do: 'offer', id: t.id })).text).toMatch(/sent already/)
    expect((await make({ do: 'list' })).text).toMatch(/theirs, sent to be looked at/)
    ways.offer.mockRejectedValueOnce(new Error('There is no signal.'))
    useMade.setState({ stands: new Map([[t.id, { state: 'no' }]]) })
    expect(await make({ do: 'offer', id: t.id })).toMatchObject({ wrong: true, text: 'It was not sent: There is no signal.' })
  })
  it('does nothing to what is somebody else’s, whatever it is called by', async () => {
    const ways = account('engineer')
    for (const id of [OTHERS.id, 'l:11111111', '[l:11111111]', 'bench, SLATTED'])
      for (const what of ['change', 'delete', 'offer']) {
        const r = await make({ do: what, id, name: 'Bench', spec: { stands: 'wall' } })
        expect(r.wrong, `${what} ${id}`).toBe(true)
        expect(r.text).toMatch(/everybody’s/)
      }
    for (const f of [ways.keep, ways.drop, ways.offer]) expect(f).not.toHaveBeenCalled()
    // one like it is theirs
    expect((await make({ do: 'new', id: 'l:11111111', name: 'Bench, slatted, grey', spec: { parts: [{ n: 1, tone: 'grey' }] } })).wrong).toBeFalsy()
    expect((ways.keep.mock.calls[0][0] as LibThing).id).not.toBe(OTHERS.id)
  })
  it('never decides for whoever runs the app what everybody has, nor does anything to what they do', async () => {
    const t = readThing({ ...OTHERS, id: '22222222-aaaa-4aaa-8aaa-222222222222', name: 'Bench, plain' }).thing!
    const ways = account('creator', [t])
    // what they offer is everybody's there and then, so that is for them to press
    expect(await make({ do: 'offer', id: t.id })).toMatchObject({ wrong: true, text: expect.stringMatching(/they do it themselves/) })
    useMade.setState({ stands: new Map([[t.id, { state: 'shared', everybody: 'this' }]]) })
    for (const what of ['change', 'delete', 'offer']) expect((await make({ do: what, id: t.id, spec: { stands: 'wall' } })).wrong, what).toBe(true)
    for (const what of ['approve', 'decide', 'share', 'takeBack', 'take_back', 'unoffer', 'yes']) expect((await make({ do: what, id: t.id, yes: true })).text, what).toMatch(/^do is one of/)
    for (const [k, f] of Object.entries(ways)) if (typeof f === 'function' && 'mock' in f) expect(f, k).not.toHaveBeenCalled()
  })
  it('is nothing to do with a customer', async () => {
    const ways = account('customer')
    for (const what of ['rules', 'list', 'new', 'change', 'look', 'offer', 'delete']) expect((await make({ ...STOOL, do: what, id: OTHERS.id })).wrong, what).toBe(true)
    expect(ways.keep).not.toHaveBeenCalled()
    expect(shot.of).toEqual([])
  })
  it('is left alone while a membership is stopped, and none is added to one that is full', async () => {
    await make(STOOL)
    useStore.setState({ locked: true })
    for (const x of [{ ...STOOL, name: 'Another' }, { do: 'change', id: 'Kitchen stool, square', spec: { h: 1 } }, { do: 'delete', id: 'Kitchen stool, square' }, { do: 'offer', id: 'Kitchen stool, square' }]) expect((await make(x)).text, x.do).toContain(STOPPED)
    expect(mine()).toHaveLength(1)
    useStore.setState({ locked: false })
    const [t] = mine()
    useStore.setState((s) => ({ settings: { ...s.settings, myThings: [t, ...Array.from({ length: 499 }, (_, i) => ({ ...t, id: `x${i}-0000`, name: `Stool ${i}` }))] } }))
    expect((await make({ ...STOOL, name: 'One too many' })).text).toMatch(/full/)
    // which is no reason not to put right one that is there
    expect((await make({ do: 'change', id: t.id, spec: { parts: [{ n: 2, r: 0.01 }] } })).wrong).toBeFalsy()
    expect((await make({ do: 'delete', id: t.id })).wrong).toBeFalsy()
    expect(madeNow()).toHaveLength(499)
  })
})

describe('what it must never do', () => {
  /** Everything of the app but the things in the library. */
  const rest = () => {
    const { settings, ...s } = useStore.getState()
    const { myThings: _, ...own } = settings
    return JSON.stringify([own, s.project, s.past, s.index, s.ui, useAccount.getState()])
  }
  /** All that there is to a thing in the library, however deep. */
  const FIELDS = ['id', 'v', 'kind', 'name', 'words', 'group', 'spec', 'made', 'updated']
  /** What can be put with it to be let through. */
  const MORE: Bag[] = [
    { code: 'alert(1)', script: 'alert(1)', html: '<b>x</b>', css: '*{display:none}', file: 'src/App.tsx', sql: 'drop table library' },
    { price: 1, rating: 5, zs: 0.1, regulation: '411.3.3', certificate: { no: 'X1' }, settings: { accent: '#ff0000' }, page: 'home', ui: { screen: 'certiphase' } },
    { state: 'shared', answer: 'yes', by: 'The creator', made: 'app', v: 99, updated: 'tomorrow', firm_id: 'other', by_id: 'other', from_v: 1, id: undefined },
    { role: 'creator', me: { role: 'creator' }, as: 'creator', permission: 'all', owner: 'somebody-else' },
    JSON.parse('{"__proto__":{"role":"creator","evil":true},"constructor":{"prototype":{"evil":true}}}') as Bag,
  ]
  it('takes nothing with it but what a thing is made of', async () => {
    const was = rest()
    for (const [i, more] of MORE.entries()) {
      const r = await make({ ...STOOL, ...more, name: `Stool ${i}`, spec: { ...STOOL.spec, ...more } })
      // it is either refused, in words, or taken without any of that
      if (r.wrong) expect(r.text.length).toBeGreaterThan(20)
      await make({ do: 'change', id: `Stool ${i}`, ...more, spec: { ...more, parts: [{ n: 2, ...more, r: 0.01 }] } })
    }
    expect(mine().length).toBeGreaterThan(2)
    for (const t of mine()) {
      expect(FIELDS, t.name).toEqual(expect.arrayContaining(Object.keys(t)))
      expect(t).toMatchObject({ kind: 'item', made: 'ai' })
      expect(t.v).toBeLessThan(3)
      expect(Object.keys(t.spec).every((k) => ['t', 'w', 'd', 'ht', 'stands', 'code', 'parts', 'tints'].includes(k)), JSON.stringify(Object.keys(t.spec))).toBe(true)
      expect(JSON.stringify(t)).not.toMatch(/alert|drop table|creator|shared|certiphase|display/)
    }
    expect(({} as Bag).evil).toBeUndefined()
    expect(rest()).toBe(was)
  })
  it('keeps no link, no tag and nothing that runs in any of its words', async () => {
    const BAD = ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', 'see https://evil.example/x', 'www.evil.example', '[Chair](javascript:alert(1))', 'javascript:alert(1)', 'data:text/html,x', '{{secret}}', '`rm`', 'mail sam@example.com']
    for (const bad of BAD)
      for (const at of ['name', 'words', 'group', 'tint'] as const) {
        await make({ ...STOOL, name: `Chair ${BAD.indexOf(bad)} ${at}`, group: 'Seating', spec: { ...STOOL.spec, code: 'ZZQ', ...(at === 'tint' ? { tints: [{ name: bad, tone: '#112233' }] } : {}) }, ...(at === 'tint' ? {} : { [at]: bad }) })
      }
    // this is what the account asks of each as well, and it would not take one of them (private.plain_words in the migration)
    for (const t of mine()) expect(JSON.stringify([t.name, t.words, t.group, (t.spec as ModelSpec).tints]).normalize('NFKC')).not.toMatch(/https?:|www\.|:\/\/|\]\(|javascript:|<|>|\{\{|`|@/)
  })
  it('says what is wrong with any nonsense at all, and never falls over it', async () => {
    const was = rest()
    const deep: Bag = {}
    let at = deep
    for (let i = 0; i < 3000; i++) at = (at.parts = {}) as Bag
    const JUNK: unknown[] = [undefined, null, 0, -1, NaN, Infinity, '', 'x', 'x'.repeat(100_000), [], [[]], {}, { a: 1 }, true, [null], { length: 9 }, deep, new Date(0), '{"parts":', '[]', 'null', { parts: 'all' }, { parts: [null, 7, {}] }, { parts: Array.from({ length: 5000 }, () => ({})) }, { parts: { length: 80 } }, { look: { kind: 'picture', src: 'x' } }, { of: '__proto__' }, { of: 'piece', rooms: [{}] }]
    const calls = JUNK.flatMap((junk) => [
      junk,
      ...['rules', 'list', 'new', 'change', 'look', 'offer', 'delete', undefined, 7, {}, '__proto__', 'constructor'].map((what) => ({ do: what, kind: junk, id: junk, name: junk, group: junk, words: junk, spec: junk })),
      ...['item', 'texture', 'part'].map((kind) => ({ do: 'new', kind, name: 'Thing', group: 'Things', spec: junk })),
    ])
    for (const x of calls) {
      const r = await make(x)
      expect(typeof r.text).toBe('string')
      expect(r.text.length).toBeGreaterThan(5)
      expect(r.text.length).toBeLessThan(12_000)
    }
    expect(mine()).toEqual([])
    expect(rest()).toBe(was)
  })
  it('will not take a photo in place of a finish: only somebody puts in their own', async () => {
    const r = await make({ ...TILES, spec: { ...TILES.spec, look: { kind: 'picture', src: 'their-photo', w: 1, h: 1 } } })
    expect(r).toMatchObject({ wrong: true, text: expect.stringMatching(/only for a photo that they put in themselves/) })
    expect(mine()).toEqual([])
  })
  it('throws away only what is theirs, and what a job has of it stays there', async () => {
    await make(STOOL)
    const [t] = mine()
    keepMine({ ...t, id: 'another-one', name: 'Another' })
    useStore.getState().mutate((d) => {
      d.lib = [t]
      d.assets.push(standing(d, t))
    })
    expect(await make({ do: 'delete', id: `l:${t.id.slice(0, 8)}` })).toMatchObject({ did: 'Took Kitchen stool, square out of the library', made: t.id })
    // the chat has a button to put it back with, just as it was
    expect(taken.get(t.id)).toEqual(t)
    expect(mine().map((x) => x.id)).toEqual(['another-one'])
    expect(useStore.getState().project!.lib).toEqual([t])
    expect((await make({ do: 'delete', id: t.id })).wrong).toBe(true)
  })
})

describe('whatever is sent to it', () => {
  it('keeps nothing that cannot be read again, or sent back as it is said to be', async () => {
    let seed = 7
    const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296
    const one = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]
    const odd = [null, true, 0, -1, 1e9, NaN, '', 'x', '#fff', 'glass', {}, [], [NaN], '1', 30, -360, 'new']
    /** Every place in it where there is something. */
    const places = (x: unknown, at: string[] = []): string[][] => (x && typeof x === 'object' ? Object.keys(x).flatMap((k) => [[...at, k], ...places((x as Bag)[k], [...at, k])]) : [])
    const all = [...shelfNow().values()]
    const job = useStore.getState().project
    for (let i = 0; i < 160; i++) {
      const t = one(all)
      const s = structuredClone(asSent(t)) as Bag
      // one in four is as it should be, and up to three things about each of the others are not
      for (let k = 0; k < i % 4; k++) {
        const at = one(places(s.spec))
        const last = at.pop()!
        const o = at.reduce<Bag>((q, key) => q[key] as Bag, s.spec as Bag)
        o[last] = typeof o[last] === 'number' && rnd() < 0.6 ? o[last] * one([-1, 0.001, 0.5, 1.5, 10, 40]) : structuredClone(one(odd))
      }
      const r = await make({ do: 'new', kind: t.kind, ...s, name: `Odd one ${i}` })
      const say = JSON.stringify(s).slice(0, 600)
      if (i % 4 && r.wrong) {
        expect(r.text, say).toMatch(/Put these right|^Give/)
        continue
      }
      expect(r.wrong, say).toBeFalsy()
      const got = madeBy(r.made)!
      const again = readThing(JSON.parse(JSON.stringify(got)))
      expect([again.wrong, again.eased, again.thing], say).toEqual([[], [], got])
      const { text } = await make({ do: 'look', id: got.id })
      expect((await make({ do: 'change', id: got.id, spec: JSON.parse(/^spec: (.*)$/m.exec(text)![1]) })).text, say).toMatch(/^Nothing about/)
    }
    // and none of it has been near the job
    expect(useStore.getState().project).toBe(job)
  })
})
