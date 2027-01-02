import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CABLE_TYPE, OCPD_TYPE } from '../elec/bs7671'
import { CIRCUIT_KIND_LABEL, CIRCUIT_TEMPLATES, POINT_KIND } from '../model/catalog'
import { CONSERVATORIES, DOORS_OUT, GLASS_ROOFS } from '../model/conservatory'
import { buildDemo } from '../model/demo'
import { loadShelf, shelfNow } from '../model/library'
import { pointInPoly, v } from '../geom/geom'
import { useTelling } from '../features/feedback'
import { obsWhere } from '../model/notes'
import { newProject } from '../model/ops'
import { addPaper, paperId, papersOf } from '../model/papers'
import { tradeOf } from '../model/quote'
import { STYLES } from '../model/openstyles'
import { ASSET_TYPES } from '../model/site'
import { useStore } from '../model/store'
import { FORM, pickId, PICKS } from '../certs/forms'
import { useAccount } from '../account/state'
import type { Project } from '../model/types'
import { ARCHES } from '../geom/arch'
import { STRUCTURE } from '../model/shelf/structure'
import { kindOf, readPlan } from './plan'
import { refsOf } from './refs'
import { DOING, TOOLS, runTool } from './tools'
import { SUMS } from './sums'

// what is seen has to be drawn, and there is nothing to draw on here
vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
vi.mock('../features/camera', async (real) => ({ ...(await real<typeof import('../features/camera')>()), pictureOf: async () => ({ data: 'data:image/jpeg;base64,AAAA', w: 4, h: 3 }) }))

type Schema = { type?: string; enum?: string[]; properties?: Record<string, Schema>; items?: Schema; required?: string[]; description?: string; anyOf?: Schema[] }
type Tool = { name: string; description: string; input_schema: Schema }
// @ts-expect-error it is for the server, and has no types
const said = (await import('../../supabase/ai/tools.mjs')) as { TRADE: Tool[]; CUSTOMER: Tool[]; ITEM_KINDS: Record<string, string[]>; FINISHES: Record<string, string>; ASSET_KINDS: string[]; GROUND_KINDS: string[]; PARTS_OF_IT: string[]; ARCHES: string[]; DOOR_STYLES: string[]; WINDOW_STYLES: string[]; GLASS: Record<string, string[]>; CIRCUIT_TYPES: string[]; DEVICES: string[]; CABLES: string[] }
const toolNamed = (n: string) => said.TRADE.find((t) => t.name === n)!.input_schema

const open = (p: Project) => useStore.setState({ project: p, own: null, past: [], future: [], index: [] })
const now = () => useStore.getState().project!

describe('what the AI is told it can do, and what the app can', () => {
  it('is the same list on both sides', () => {
    const told = new Set([...said.TRADE, ...said.CUSTOMER].map((t) => t.name))
    expect([...told].sort()).toEqual(Object.keys(TOOLS).sort())
    expect(Object.keys(DOING).sort()).toEqual(Object.keys(TOOLS).sort())
  })
  it('a customer is told of nothing that changes a job', () => {
    const names = said.CUSTOMER.map((t) => t.name)
    for (const n of ['build', 'change', 'make', 'note', 'undo', 'certificate', 'quote', 'work_out', 'lesson']) expect(names).not.toContain(n)
    expect(JSON.stringify(said.CUSTOMER)).not.toMatch(/materials|price|invoice/i)
  })
  it('names only things that there are', async () => {
    await loadShelf()
    for (const k of Object.values(said.ITEM_KINDS).flat()) expect(POINT_KIND[k], k).toBeTruthy()
    // and every one that there is, so that it never says there is none
    expect(Object.keys(POINT_KIND).filter((k) => !Object.values(said.ITEM_KINDS).flat().includes(k))).toEqual([])
    expect([...said.ASSET_KINDS].sort()).toEqual(ASSET_TYPES.map((t) => t.id).sort())
    expect([...said.CIRCUIT_TYPES].sort()).toEqual(CIRCUIT_TEMPLATES.map((t) => t.id).sort())
    for (const d of said.DEVICES) expect(OCPD_TYPE[d as keyof typeof OCPD_TYPE], d).toBeTruthy()
    for (const c of said.CABLES) expect(CABLE_TYPE[c as keyof typeof CABLE_TYPE], c).toBeTruthy()
    for (const f of ['eic', 'eicr', 'meiwc']) expect([toolNamed('certificate').properties!.form.description!.includes(` ${f} `), !!FORM[f]], f).toEqual([true, true])
    expect(toolNamed('work_out').properties!.sum.enum).toEqual([...SUMS])
    for (const k of toolNamed('work_out').properties!.kind.enum!) expect(CIRCUIT_KIND_LABEL[k as keyof typeof CIRCUIT_KIND_LABEL], k).toBeTruthy()
    for (const g of said.GROUND_KINDS) expect(readPlan({ outside: [{ kind: g, box: [0, 0, 4, 3] }] }).wrong, g).toEqual([])
    for (const [of, ids] of [['door', said.DOOR_STYLES], ['window', said.WINDOW_STYLES]] as const) expect([...ids].sort()).toEqual(STYLES.filter((s) => s.of === of).map((s) => s.id).sort())
    expect(said.PARTS_OF_IT).toEqual(STRUCTURE.map((t) => t.id))
    expect(said.ARCHES).toEqual([...ARCHES.map((a) => a.id), 'none'])
    for (const k of said.PARTS_OF_IT) expect(readPlan({ buildings: [{ floors: [{ name: 'Ground floor', structure: [{ kind: k, at: [1, 1] }] }] }] }), k).toMatchObject({ wrong: [], plan: { buildings: [{ floors: [{ structure: [{ lib: k }] }] }] } })
    const floor = toolNamed('build').properties!.buildings.items!.properties!.floors.items!.properties!
    for (const k of floor.doors.items!.properties!.kind.enum!) expect(readPlan({ buildings: [{ floors: [{ name: 'Ground floor', doors: [{ between: ['Hall', 'Kitchen'], kind: k }] }] }] }).plan.buildings[0].floors[0].doors[0].kind, k).toBeTruthy()
    expect(kindOf('socket2')).toBe('socket2')
    // a finish of each sort, by the very name that it has in the library, and meant for that
    for (const [use, name] of Object.entries(said.FINISHES)) expect([...shelfNow().values()].filter((t) => t.name === name && t.spec.t === 'texture' && (t.spec.use as string[]).includes(use)), name).toHaveLength(1)
  })
  it('has the conservatories that the app has', () => {
    expect(said.GLASS).toEqual({ styles: CONSERVATORIES.map((x) => x.id), roofs: GLASS_ROOFS.map((x) => x.id), doors: DOORS_OUT.map((x) => x.id) })
  })
  it('is in the form that the API takes', () => {
    const walk = (s: Schema, at: string) => {
      for (const r of s.required ?? []) expect(Object.keys(s.properties ?? {}), at).toContain(r)
      for (const [k, v] of Object.entries(s.properties ?? {})) walk(v, `${at}.${k}`)
      if (s.items) walk(s.items, `${at}[]`)
      if (s.type === 'array') expect(s.items, at).toBeTruthy()
    }
    for (const t of [...said.TRADE, ...said.CUSTOMER]) {
      expect(t.name).toMatch(/^[a-z_]{1,64}$/)
      expect(t.description.length, t.name).toBeGreaterThan(40)
      expect(t.input_schema.type).toBe('object')
      walk(t.input_schema, t.name)
    }
  })
})

describe('the tools, on a job', () => {
  beforeEach(() => {
    // it says what it did at the foot of the page, a moment later
    vi.stubGlobal('window', { setTimeout: () => 0 })
    open(buildDemo())
    useAccount.setState({ me: undefined })
  })

  it('build in one step, which is undone in one, and send back the drawing', async () => {
    open(newProject('New'))
    const r = await runTool('build', { wiring: 'wired', buildings: [{ floors: [{ name: 'Ground floor', rooms: [{ name: 'Kitchen', box: [0, 0, 4, 3] }, { name: 'Hall', box: [4.1, 0, 1.5, 3] }], doors: [{ between: ['Hall', 'Kitchen'] }, { between: ['Hall', 'outside'], wall: 'right' }], usual: 'all' }] }] })
    expect(r.wrong).toBeFalsy()
    expect(r.changed).toBe(true)
    // what they are told is how much there is of it, not wall by wall
    expect(r.did).toMatch(/^Built 2 rooms, \d+ items and \d+ circuits$/)
    expect(r.pics).toHaveLength(1)
    expect(now().buildings[0].levels[0].rooms.map((x) => x.name).sort()).toEqual(['Hall', 'Kitchen'])
    expect(now().points.length).toBeGreaterThan(8)
    expect(useStore.getState().past).toHaveLength(1)
    expect((await runTool('undo', {})).wrong).toBeFalsy()
    expect(now().points).toHaveLength(0)
    expect((await runTool('undo', {})).wrong).toBe(true)
  })
  it('put up what is ready-made by the names that find gives, and a conservatory in a line', async () => {
    const found = (await runTool('find', { words: 'front door' })).text
    expect(found).toMatch(/Ready-made, to put in with build under parts: .*Red front door/)
    const [b, l] = [now().buildings[0].name, now().buildings[0].levels[0].name]
    const r = await runTool('build', { wiring: 'none', buildings: [{ name: b, floors: [{ name: l, conservatories: [{ style: 'leanto', width: 2.4, depth: 1.8 }], parts: ['Garden shed'] }] }] })
    expect(r.did).toMatch(/a conservatory/)
    expect(now().buildings[0].levels[0].rooms.filter((x) => x.make)).toHaveLength(1)
    expect(now().buildings.some((x) => x.name === 'Garden shed')).toBe(true)
    expect(useStore.getState().past).toHaveLength(1)
    // a customer is told of nothing to put in
    useAccount.setState({ me: { role: 'customer' } as never })
    expect((await runTool('find', { words: 'front door' })).text).not.toContain('Ready-made')
  })
  it('read, find and change it by the same references', async () => {
    const floor = await runTool('read_build', { part: 'floor', floor: 'Ground floor' })
    const ref = /\b(i:\w+)[^\n]*(?:double socket|socket2)/i.exec(floor.text)?.[1] ?? /\b(i:\w+)/.exec(floor.text)![1]
    const was = now().points.length
    const r = await runTool('change', { changes: [{ id: ref, delete: true }] })
    expect(r.did).toBeTruthy()
    expect(now().points).toHaveLength(was - 1)
    const got = await runTool('find', { words: 'kitchen' })
    expect(got.text).toMatch(/r:\w+/)
    expect((await runTool('change', { changes: [{ id: 'i:zzzz', delete: true }] })).wrong).toBe(true)
  })
  it('put finishes on by their names, in one step that is undone in one, and say what there is to those who can', async () => {
    const [house, room] = [/\b(h:\w+)/.exec((await runTool('read_build', { part: 'overview' })).text)![1], /\b(r:\w+) Living room/.exec((await runTool('read_build', { part: 'floor', floor: 'Ground floor' })).text)![1]]
    // but for when it was last changed
    const saved = () => JSON.stringify({ ...now(), updated: '' })
    const [was, steps] = [saved(), useStore.getState().past.length]
    const r = await runTool('change', { changes: [{ id: house, set: { walls: 'white render', roof: { cover: 'slates' } } }, { id: room, set: { floor: 'grey carpet' } }] })
    expect(r.wrong).toBeFalsy()
    expect(now().buildings[0]).toMatchObject({ clad: 'render-white', roof: { cover: 'roof-slate' } })
    expect((await runTool('read_build', { part: 'floor', floor: 'Ground floor' })).text).toMatch(/Living room.*floor Grey carpet/)
    expect(useStore.getState().past).toHaveLength(steps + 1)
    await runTool('undo', {})
    expect(saved()).toBe(was)
    expect((await runTool('find', { words: 'grey carpet' })).text).toContain('Finishes, each with what it is meant for: Grey carpet (floor)')
    useAccount.setState({ me: { role: 'customer' } as never })
    expect((await runTool('find', { words: 'grey carpet' })).text).not.toContain('Finishes')
  })
  it('read the panel of everything there is, and change the level of a drive by what that says', async () => {
    const p = now()
    const of = refsOf(p)
    const b = p.buildings[0]
    const ids = [
      'supply', 'build', of('building', b.id), ...b.levels.map((l) => of('floor', l.id)), ...b.levels.flatMap((l) => [...l.rooms.map((r) => of('room', r.id)), ...l.openings.map((o) => of('opening', o.id)), ...l.stairs.map((x) => of('stairs', x.id)), ...l.walls.map((w) => of('wall', w.id))]),
      ...p.points.map((x) => of('item', x.id)), ...p.boards.map((x) => of('board', x.id)), ...p.circuits.map((x) => of('circuit', x.id)), ...p.cables.map((x) => of('cable', x.id)), ...p.assets.map((x) => of('asset', x.id)),
    ]
    for (const id of ids.filter((_, i) => i % 7 === 0 || i < 30)) {
      const r = await runTool('read_build', { part: 'panel', id })
      expect([id, r.wrong, /undefined|NaN|\[object/.exec(r.text)?.[0]]).toEqual([id, undefined, undefined])
    }
    expect((await runTool('read_build', { part: 'panel', id: 'r:zzzz' })).wrong).toBe(true)
    await runTool('build', { outside: [{ kind: 'parking', name: 'Driveway', box: [20, 20, 5, 6] }] })
    const drive = refsOf(now())('road', now().roads!.at(-1)!.id)
    expect((await runTool('read_build', { part: 'panel', id: drive })).text).toMatch(/level: 0 \(metres, minus for below/)
    const to = await runTool('change', { changes: [{ id: drive, set: { level: -0.2, slope_to: 0.1, towards: 'top' } }] })
    expect(to.wrong).toBeFalsy()
    expect(now().ground!.at(-1)).toMatchObject({ name: 'Driveway', road: 'parking', level: -0.2, to: 0.1, dir: 0 })
    useStore.getState().undo()
    expect(now().roads!.at(-1)).toMatchObject({ name: 'Driveway' })
  })
  it('say every part of it without a hole in it', async () => {
    for (const part of toolNamed('read_build').properties!.part.enum!) {
      if (part === 'circuit' || part === 'panel') continue
      const r = await runTool('read_build', { part })
      expect(r.wrong, part).toBeFalsy()
      expect(r.text, part).not.toMatch(/undefined|NaN|\[object/)
    }
    const c = /\b(c:\w+)/.exec((await runTool('read_build', { part: 'electrics' })).text)![1]
    const { text } = await runTool('read_build', { part: 'circuit', id: c })
    expect(text).not.toMatch(/undefined|NaN/)
    // by its name as well, where only one is called that
    const p = useStore.getState().project!
    const [one, other] = p.circuits
    expect(text).toContain(one.name)
    expect(await runTool('read_build', { part: 'circuit', id: ` ${one.name.toUpperCase()}` })).toEqual({ text })
    useStore.getState().mutate((d) => void (d.circuits[1].name = one.name))
    const ref = refsOf(useStore.getState().project!)
    expect(await runTool('read_build', { part: 'circuit', id: one.name })).toEqual({
      wrong: true,
      text: `Say which circuit, by its reference: ${[one, other].map((q) => `${ref('circuit', q.id)} on way ${q.way} of ${p.boards.find((b) => b.id === q.boardId)!.name}`).join('; ')}.`,
    })
    // a sub-main has nothing on it but the board that it goes to, and that is said
    const far = p.boards.find((b) => p.circuits.some((q) => q.id === b.fedBy))!
    const feed = p.circuits.find((q) => q.id === far.fedBy)!
    expect((await runTool('read_build', { part: 'circuit', id: ref('circuit', feed.id) })).text).toContain(`\nOn it: the board ${far.name} (${ref('board', far.id)}), with all that is on that`)
    expect((await runTool('read_build', { part: 'electrics' })).text).toMatch(new RegExp(`${ref('circuit', feed.id)} way .*mm², goes to ${far.name}, [\\d.]+ m`))
    for (const id of [undefined, '', 'Sauna']) expect((await runTool('read_build', { part: 'circuit', id })).text, id).toBe('Say which circuit, by its reference: read_build { part: "electrics" } lists them.')
  })
  it('look at it, and take whoever is asking there', async () => {
    for (const x of [{ view: 'plan' }, { view: 'plan', room: 'Kitchen', ceiling: true }, { view: '3d', whole: true }, { view: 'room', room: 'Kitchen', towards: 'left' }]) {
      const r = await runTool('look', x)
      expect(r.pics, JSON.stringify(x)).toHaveLength(1)
    }
    expect(useStore.getState().ui.mode).toBe('walk')
    expect((await runTool('look', { view: 'room', room: 'Ballroom' })).text).toContain('no room called')
    const ref = /\b(i:\w+)/.exec((await runTool('read_build', { part: 'floor' })).text)![1]
    expect((await runTool('show', { id: ref, view: 'plan' })).wrong).toBeFalsy()
    expect(useStore.getState().ui.mode).toBe('2d')
  })
  it('put a note and an observation on something', async () => {
    const ref = /\b(i:\w+)/.exec((await runTool('read_build', { part: 'floor' })).text)![1]
    const [n, o] = [(now().notebook ?? []).length, now().observations.length]
    await runTool('note', { text: 'A pipe runs behind this', id: ref })
    await runTool('note', { text: 'Cracked front plate', id: ref, code: 'c2' })
    expect(now().notebook).toHaveLength(n + 1)
    expect(now().observations).toHaveLength(o + 1)
    expect(now().observations.at(-1)).toMatchObject({ code: 'C2', text: 'Cracked front plate' })
  })
  it('put them on whatever they are about, and an observation says where that is', async () => {
    await runTool('build', { outside: [{ kind: 'road', box: [0, 60, 20, 5] }] })
    useStore.getState().mutate((d) => void d.buildings[0].levels[0].walls.push({ id: 'wall001', a: v(1, 1), b: v(3, 1) } as never))
    const p = now()
    const l = p.buildings[0].levels[0]
    const ref = refsOf(p)
    const [door, room] = [l.openings.find((o) => o.kind === 'door')!, l.rooms.find((r) => r.type === 'kitchen')!]
    const about = [
      [ref('opening', door.id), { t: 'opening', id: door.id }], [ref('room', room.id), { t: 'room', id: room.id }], [ref('stairs', l.stairs[0].id), { t: 'stair', id: l.stairs[0].id }], [ref('wall', l.walls[0].id), { t: 'wall', id: l.walls[0].id }],
      [ref('ground', p.ground![0].id), { t: 'ground', id: p.ground![0].id }], [ref('road', p.roads!.at(-1)!.id), { t: 'road', id: p.roads!.at(-1)!.id }],
    ] as const
    for (const [id, on] of about) {
      const said = (await runTool('note', { text: 'Sticks', id })).text
      const n = now().notebook!.find((x) => x.on.id === on.id)!
      expect([n.on, n.at?.x !== undefined], id).toEqual([on, true])
      expect(said).toMatch(/^Put down on \S/)
      await runTool('note', { text: 'No bonding', id, code: 'C2' })
      const o = now().observations.at(-1)!
      expect([obsWhere(now(), o).length > 3, !!o.buildingId, !!o.levelId, o.x !== undefined, o.y !== undefined], id).toEqual([true, true, true, true, true])
    }
    await runTool('note', { text: 'No bonding', id: ref('room', room.id), code: 'C2' })
    const o = now().observations.at(-1)!
    expect(o).toMatchObject({ levelId: l.id, where: expect.stringContaining(room.name) })
    expect(pointInPoly(o as { x: number; y: number }, room.poly)).toBe(true)
    // an item is where the plan says, and what they say themselves goes before what the plan says
    const c = p.circuits[0]
    await runTool('note', { text: 'Loose', id: ref('item', p.points[0].id), code: 'C3' })
    expect(now().observations.at(-1)).toMatchObject({ on: { t: 'point', id: p.points[0].id }, where: '' })
    await runTool('note', { text: 'Loose', id: ref('circuit', c.id), code: 'C3' })
    expect(now().observations.at(-1)).toMatchObject({ circuitId: c.id, where: expect.stringContaining(c.name) })
    await runTool('note', { text: 'Loose', id: ref('room', room.id), code: 'C3', where: 'Behind the fridge' })
    expect(now().observations.at(-1)!.where).toBe('Behind the fridge')
  })
  it('do not put down what goes nowhere without saying so, nor what is about nothing that there is', async () => {
    const was = now()
    for (const x of [{ text: 'Sticks', id: 'o:zzzz' }, { text: 'Bad', code: 'C4' }, { text: 'Bad', id: 'r:zzzz', code: 'C2' }]) {
      const r = await runTool('note', x)
      expect(r).toMatchObject({ wrong: true, text: expect.stringMatching(/[Nn]othing was put down/) })
      expect(r.changed).toBeFalsy()
    }
    expect(now()).toBe(was)
    const r = await runTool('note', { text: 'No bonding', code: 'C2' })
    const id = /id: "(x:\w+)"/.exec(r.text)![1]
    expect(r.text).toContain('It does not say where yet')
    await runTool('change', { changes: [{ id, set: { where: 'Bathroom' } }] })
    expect(now().observations.at(-1)).toMatchObject({ text: 'No bonding', where: 'Bathroom' })
  })
  it('say so where what is to be shown is not there, and open a quote as they do a certificate', async () => {
    useStore.getState().mutate((d) => void addPaper(d, 'quote', tradeOf(useStore.getState().settings), 'New board'))
    const q = papersOf(now()).at(-1)!
    const at = () => useStore.getState().ui
    expect(await runTool('show', { id: refsOf(now())('quote', paperId(q)) })).toMatchObject({ text: 'The quote is open.', did: 'Showed you' })
    expect(at()).toMatchObject({ screen: 'project', tab: 'more', moreView: 'prices', pricePage: 'quote', paperId: paperId(q) })
    const ui = at()
    for (const x of [{ id: 'i:zzzz' }, { floor: 'Basement' }]) {
      const r = await runTool('show', x)
      expect(r.wrong).toBe(true)
      expect(r.did).toBeUndefined()
    }
    expect(at()).toBe(ui)
  })
  it('open a page by its name, and none in its place where there is no such page', async () => {
    const [go, ui] = [async (page: string) => await runTool('open_page', { page }), () => useStore.getState().ui]
    expect(await go('Faults')).toMatchObject({ text: 'Faults is on their screen now.', did: 'Opened Faults' })
    expect(ui()).toMatchObject({ tab: 'notes', noteShow: 'fault' })
    expect((await go('New job')).did).toBe('Opened New job')
    expect(ui()).toMatchObject({ tab: 'model', tool: 'explain' })
    // by what is in the name of one and of no other
    expect((await go('volt drop')).did).toBe('Opened Volt drop and longest run')
    expect(ui()).toMatchObject({ screen: 'tools' })
    const was = ui()
    const r = await go('max zs')
    expect(r).toMatchObject({ wrong: true, text: expect.stringMatching(/^There is no page called "max zs" .*so none was opened\. The nearest: .*calc-zs: Highest Zs/) })
    expect((await go('Circuit breakers of the moon')).text).not.toContain('nearest')
    expect(ui()).toBe(was)
    expect((await go('calc-zs')).did).toBe('Opened Highest Zs')
    useAccount.setState({ me: { role: 'creator' } as never })
    expect((await go('To look at')).did).toBe('Opened To look at')
    await vi.waitFor(() => expect(ui()).toMatchObject({ screen: 'things' }))
    // a build is begun from the first page
    expect((await go('New build')).did).toBe('Opened Home')
  })
  it('write feedback under what somebody has begun to write themselves', async () => {
    const draft = () => useTelling.getState().draft!
    useTelling.setState({ up: false, draft: { kind: 'idea', words: 'Ten lines about the certificates', place: 'Certificates', pics: ['data:x'] } })
    const r = await runTool('feedback', { words: 'It cannot turn the page round.', kind: 'problem' })
    expect(draft()).toEqual({ kind: 'idea', words: 'Ten lines about the certificates\n\nIt cannot turn the page round.', place: 'Certificates', pics: ['data:x'] })
    expect(r.text).toContain('under what they had begun to write there themselves')
    // said again in other words, it is not there twice
    await runTool('feedback', { words: 'It cannot turn a drawing round.' })
    expect(draft().words).toBe('Ten lines about the certificates\n\nIt cannot turn a drawing round.')
    // with nothing begun it is about the page that they are on, whatever the last one was about
    useTelling.setState({ draft: { kind: 'idea', words: ' ', place: 'Certificates', pics: [] } })
    useStore.getState().setUi({ screen: 'things' })
    expect((await runTool('feedback', { words: 'The chairs are small.', kind: 'idea' })).text).not.toContain('begun')
    expect(draft()).toEqual({ kind: 'idea', words: 'The chairs are small.', place: 'Library', pics: [] })
    useTelling.setState({ up: false, draft: undefined })
  })
  it('say what was done by then, where something goes wrong with the rest of it', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { mutate } = useStore.getState()
    const circuit = refsOf(now())('circuit', now().circuits[0].id)
    useStore.setState({ mutate: (...a) => { mutate(...a); throw new TypeError('x is not a function') } })
    const r = await runTool('change', { changes: [{ id: circuit, set: { name: 'Something else' } }] })
    expect(r).toMatchObject({ wrong: true, changed: true, text: expect.stringContaining('the build was changed before that') })
    expect(now().circuits[0].name).toBe('Something else')
    useStore.setState({ mutate: () => { throw new TypeError('x is not a function') } })
    const none = await runTool('change', { changes: [{ id: circuit, set: { name: 'Another' } }] })
    expect(none.text).toContain('Nothing was changed by it.')
    expect(none.changed).toBeUndefined()
    useStore.setState({ mutate })
    err.mockRestore()
  })
  it('start a certificate and fill in its boxes, and never sign or issue it', async () => {
    const r = await runTool('certificate', { do: 'start', form: 'eicr' })
    const c = now().certificates.at(-1)!
    expect(c).toMatchObject({ formId: 'eicr', status: 'draft' })
    const id = /\b(t:\w+)/.exec(r.text)![1]
    const s = await runTool('certificate', { do: 'set', id, set: { extent: 'The whole installation', insp: { '1.1': 'OK' }, 'sig:inspector:signature': 'x', status: 'issued', nothing: 1 } })
    expect(now().certificates.at(-1)).toMatchObject({ status: 'draft', data: { extent: 'The whole installation' } })
    expect(s.text).toMatch(/for the person to do themselves/)
    expect(s.text).toMatch(/no box called nothing/)
    expect(now().certificates.at(-1)!.data['sig:inspector:signature']).toBeFalsy()
    useStore.getState().mutate((d) => void (d.certificates.at(-1)!.status = 'issued'))
    expect((await runTool('certificate', { do: 'set', id, set: { extent: 'Something else' } })).text).toContain('has been issued')
    expect(now().certificates.at(-1)!.data.extent).toBe('The whole installation')
    // there are too many sorts to be told of in every chat: with none said they are all listed
    const all = (await runTool('certificate', { do: 'start' })).text
    for (const f of PICKS) expect(all).toContain(pickId(f))
    expect(now().certificates.at(-1)!.data.extent).toBe('The whole installation')
  })
  it('stand in front of one thing, and light it up for the picture and no longer', async () => {
    const ref = /\b(i:\w+)/.exec((await runTool('read_build', { part: 'floor' })).text)![1]
    const r = await runTool('look', { id: ref })
    expect(r.pics).toHaveLength(1)
    expect(r.text).toMatch(/lit up/)
    expect(useStore.getState().ui).toMatchObject({ mode: 'walk', selection: null })
    expect((await runTool('look', { id: 'i:nope' })).text).toMatch(/nothing on the build with the reference i:nope/)
    const circuit = /\b(c:\w+)/.exec((await runTool('read_build', { part: 'electrics' })).text)![1]
    expect((await runTool('look', { id: circuit })).text).toMatch(/not one thing that can be stood in front of/)
  })
  it('move a lawn and a road as they are, and say what is needed for it', async () => {
    await runTool('build', { outside: [{ kind: 'road', box: [0, 30, 20, 5] }] })
    const said = (await runTool('read_build', { part: 'garden' })).text
    const [lawn, road] = [/\b(g:\w+) Lawn/, /\b(d:\w+)/].map((x) => x.exec(said)![1])
    const r = await runTool('change', { changes: [{ id: lawn, move: { at: [2, 10] } }, { id: road, move: { at: [5, 40] } }] })
    expect(r.wrong).toBeFalsy()
    // it was 9 by 5.4, and is
    expect(now().ground!.find((g) => g.name === 'Lawn')!.pts).toEqual([[2, 10], [11, 10], [11, 15.4], [2, 15.4]].map(([x, y]) => ({ x: expect.closeTo(x), y: expect.closeTo(y) })))
    expect(now().roads![0].pts).toEqual([{ x: 5, y: 40 }, { x: 25, y: 40 }])
    expect((await runTool('change', { changes: [{ id: lawn, move: { towards: 'left' } }] })).text).toMatch(/top left corner/)
  })
  it('say what was not put down of a note, and leave starting a job to whoever has them', async () => {
    expect((await runTool('note', { text: 'Order the cooker', kind: 'todo', due: 'Friday' })).text).toBe('Put down, but not when it is due: Friday is not a date. Dates are yyyy-mm-dd.')
    expect((await runTool('note', { text: 'Order the hob', kind: 'todo', due: '2027-01-08' })).text).toBe('Put down.')
    expect(now().notebook!.filter((x) => /^Order the/.test(x.text)).map((x) => [x.text, x.due]).sort()).toEqual([['Order the cooker', undefined], ['Order the hob', '2027-01-08']])
    useAccount.setState({ me: { role: 'customer' } as never })
    const was = now()
    expect((await runTool('builds', { do: 'new', name: 'Mine' })).text).toMatch(/ask_for_job asks for work to be done/)
    expect(now()).toBe(was)
    // so with none open they are not told to start one
    useStore.setState({ project: null })
    expect((await runTool('look', { view: 'plan' })).text).toMatch(/^There is no build open\. Open the one that they mean/)
    useAccount.setState({ me: { role: 'engineer' } as never })
    expect((await runTool('look', { view: 'plan' })).text).toMatch(/^There is no build open\. Start one/)
  })
  it('fill in the form for asking again where it is up, and leave what it is about besides as it is', async () => {
    useAccount.setState({ me: { role: 'customer' } as never, asking: undefined })
    const up = () => useAccount.getState().asking
    // with nothing up it is for some work, and nothing is said of one that was sent
    expect((await runTool('ask_for_job', { what: 'A light over the stairs', where: 'Landing', details: 'The old one flickers' })).text).not.toMatch(/asked for before/)
    expect(up()).toEqual({ kind: 'work', title: 'A light over the stairs', place: 'Landing', details: 'The old one flickers' })
    // what it said before is on the form by then, so it is only told what is different. Which sort it is stays as they have it
    const about = { kind: 'fault', firm: 'f1', copy: 'k1', wants: [{ id: 'w1' }], explain: { steps: [] }, was: { id: 'r1', kind: 'fault', status: 'sent' } } as never
    useAccount.setState({ asking: about })
    expect((await runTool('ask_for_job', { what: 'The landing light flickers' })).text).toMatch(/to change what they have asked for before/)
    expect(up()).toEqual({ ...(about as object), title: 'The landing light flickers' })
    await runTool('ask_for_job', { what: 'Have all of it tested', kind: 'test' })
    expect(up()).toEqual({ ...(about as object), kind: 'test', title: 'Have all of it tested' })
    // and where it is only up for them to say which sort it is, it is not said for them
    useAccount.setState({ asking: {} })
    await runTool('ask_for_job', { what: 'The landing light flickers' })
    expect(up()).toEqual({ title: 'The landing light flickers' })
    useAccount.setState({ asking: undefined })
  })
  it('work out sums from the app’s own tables', async () => {
    const z = await runTool('work_out', { sum: 'max_zs', device: 'MCB', curve: 'B', rating: 32 })
    expect(z.text).toMatch(/1\.37 Ω/)
    const c = await runTool('work_out', { sum: 'circuit', kind: 'cooker', kw: 9, length: 18, ze: 0.35, earthing: 'TN-C-S (PME)' })
    expect(c.text).toMatch(/smallest that will do is \d/)
    for (const x of [{ sum: 'ring', length: 60 }, { sum: 'length', ohms: 0.5, csa: 2.5, cpc: 1.5 }, { sum: 'fault', ze: 0.35, length: 20, csa: 10 }, { sum: 'electrode' }, { sum: 'containment', cables: [{ csa: 2.5, count: 12 }], length: 6, bends: 2 }, { sum: 'battery', watts: 20 }, { sum: 'power', kw: 7 }, { sum: 'demand', loads: [{ sort: 'cooking', kw: 9, socket: true }, { sort: 'sockets', amps: 32, count: 2 }] }]) {
      const r = await runTool('work_out', x)
      expect(r.text, x.sum).toMatch(/\d/)
      expect(r.text, x.sum).not.toMatch(/undefined|NaN|Infinity/)
    }
  })
  it('leave a copy they were sent alone, and what a customer cannot do undone', async () => {
    open({ ...buildDemo(), shared: { by: { name: 'Somebody' }, at: '2026-01-01' } as never })
    const was = now()
    for (const [n, x] of [['build', { buildings: [{ floors: [{ name: 'Ground floor', rooms: [{ name: 'New', box: [0, 0, 2, 2] }] }] }] }], ['change', { changes: [{ id: 'build', set: { name: 'Mine' } }] }], ['note', { text: 'x' }], ['certificate', { do: 'start', form: 'eic' }]] as const) {
      expect((await runTool(n, x)).text, n).toMatch(/can only be looked at|cannot be started|looked at but not changed/)
    }
    expect(now()).toBe(was)
    useAccount.setState({ me: { role: 'customer' } as never })
    expect((await runTool('quote', { do: 'start' })).text).toContain('A customer cannot do that')
  })
  it('say so when it is asked for something an older copy of the app has not got', async () => {
    expect((await runTool('teleport', {})).text).toContain('older than that')
    for (const n of Object.keys(TOOLS)) for (const x of [undefined, null, 'x', [], {}]) expect(typeof (await runTool(n, x)).text, n).toBe('string')
  })
})
