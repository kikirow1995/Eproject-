// The jobs on a build as the AI makes them: all of one in a single step to undo, with what was said lit up in each scene and that in sight
// from where it is looked at. And what it may not do: to a job that is not theirs, or with what is not for them.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAccount } from '../account/state'
import { buildDemo } from '../model/demo'
import { pointKind } from '../model/catalog'
import { isDone } from '../model/explain'
import { newProject, today } from '../model/ops'
import { cablesOf, litOf, showsOf } from '../model/scenes'
import { useStore } from '../model/store'
import { pointInPoly, v } from '../geom/geom'
import type { Explain, ExplainStep, Lit, Project } from '../model/types'
import { storage } from '../platform/storage'
import { useTry } from '../try/state'
import { clearDraft, sentLately } from './attach'
import { doingOf, makesScenes } from './doing'
import { refsOf } from './refs'
import { appSays } from './say'
import { useAi, type Att } from './state'
import { runTool } from './tools'
import { sees } from './views'

const pictures = new Map<string, string>()
vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
vi.mock('../platform/pictures', async (real) => ({ ...(await real<typeof import('../platform/pictures')>()), putPicture: async (id: string, data: string) => void pictures.set(id, data), getPicture: async (id: string) => pictures.get(id) }))
// there is nothing to draw on here: how many sheets there are is what matters, and how many pictures by themselves
vi.mock('./sheet', async (real) => {
  const was = await real<typeof import('./sheet')>()
  const pic = { data: 'data:image/jpeg;base64,AAAA', w: 4, h: 3 }
  return { ...was, loaded: async () => ({ naturalWidth: 800, naturalHeight: 600 }), canvas: () => [{ width: 0, height: 0 }, {}], put: () => {}, jpeg: () => pic, sheetsOf: (f: unknown[]) => Array.from({ length: Math.ceil(f.length / 9) }, () => pic) }
})
vi.stubGlobal('document', { hidden: false, documentElement: { classList: { contains: () => false } } })
vi.stubGlobal('window', { setTimeout: () => 0, matchMedia: () => ({ matches: false }), innerWidth: 1200, innerHeight: 800 })

const st = () => useStore.getState()
const now = () => st().project!
const all = (): Explain[] => now().explains ?? []
const freeze = <T>(x: T): T => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.freeze(x)
    for (const y of Object.values(x)) freeze(y)
  }
  return x
}
function open(p = buildDemo(), more: (p: Project) => void = () => undefined): Project {
  p.explains = []
  more(p)
  const b = p.buildings[0]
  useStore.setState({ project: freeze(p), own: null, past: [], future: [], undone: [], index: [], locked: false } as never)
  st().setUi({ screen: 'project', tab: 'model', mode: '2d', face: 'plan', buildingId: b?.id, levelId: b?.levels[0]?.id, tool: 'select', through: undefined, lighting: undefined, legFrom: undefined, only: undefined, explainId: undefined, explaining: undefined, selection: null } as never)
  return p
}
const ref = (kind: Parameters<ReturnType<typeof refsOf>>[0], id: string) => refsOf(now())(kind, id)
const jobs = (x: Record<string, unknown>) => runTool('jobs', x)
const scenes = (): ExplainStep[] => all()[0].steps

beforeEach(async () => {
  pictures.clear()
  useTry.setState({ busy: 'x' })
  useAccount.setState({ me: undefined })
  await (await storage()).del('ai-sent')
  open()
})

describe('a job that the AI makes', () => {
  it('has in each scene what was said, in sight, and is all of it one step to undo', async () => {
    const p = now()
    const kitchen = p.circuits.find((c) => c.name === 'Sockets — ground floor')!
    const [socket] = p.points.filter((x) => x.circuitId === kitchen.id && x.kind === 'socket2')
    const r = await jobs({
      do: 'new', name: 'Move the study socket', say: 'The client is in on Tuesdays.', who: 'Sam', due: '2027-02-01', urgent: true, folder: 'First fix',
      scenes: [
        { words: 'Turn off the sockets here, and lock them off.', view: 'walk', light: [{ id: ref('board', p.boards[0].id) }] },
        { words: 'This one goes to A.', light: [{ id: ref('item', socket.id) }, { kind: 'socket2', room: 'Living room', wall: 'top', along: 1.2, say: 'the same height' }] },
        { words: 'A is a metre and a bit from the corner.', view: 'wall', light: [{ kind: 'socket2', room: 'Living room', wall: 'top', along: 1.2 }] },
        { words: 'All of it from above.', view: '3d', light: [{ id: ref('item', socket.id) }, { kind: 'socket2', room: 'Living room', wall: 'top', along: 1.2 }] },
      ],
    })
    expect(r).toMatchObject({ changed: true, did: 'Made the job “Move the study socket”, 4 scenes' })
    expect(r.wrong).toBeFalsy()
    expect(r.text).toMatch(/^Made: j:\w+ “Move the study socket”, 4 scenes\. It is on the Jobs page/)
    expect(all()).toHaveLength(1)
    expect(all()[0]).toMatchObject({ name: 'Move the study socket', say: 'The client is in on Tuesdays.', who: 'Sam', due: '2027-02-01', urgent: true, folder: 'First fix' })
    expect(all()[0].own).toBeUndefined()
    expect(scenes().map((s) => s.view)).toEqual(['walk', 'plan', 'wall', '3d'])
    expect(scenes().map((s) => s.words)).toEqual(['Turn off the sockets here, and lock them off.', 'This one goes to A.', 'A is a metre and a bit from the corner.', 'All of it from above.'])
    const [, two] = scenes()
    expect(litOf(two)).toMatchObject([{ t: 'thing', on: { t: 'point', id: socket.id } }, { t: 'place', letter: 'A', kind: 'socket2', say: 'the same height', at: { h: pointKind('socket2').h } }])
    for (const s of scenes()) if (s.from) expect(sees(now(), s.from, litOf(s)), s.words).toBe(true)
    // it is on the wall, as far along it as was said
    const at = litOf(two)[1] as Extract<ReturnType<typeof litOf>[number], { t: 'place' }>
    expect([at.at.x, at.at.y].map((x) => Math.round(x * 10) / 10)).toEqual([1.2, 0])
    // and on the side of it that was said, where there is a room on both
    for (const [room, view, what] of ['Study', 'Cloakroom'].flatMap((r) => ['wall', 'walk'].flatMap((w) => [{ kind: 'socket2' }, { say: 'here', h: 1 }].map((x) => [r, w, x] as const)))) {
      await jobs({ do: 'new', scenes: [{ view, light: [{ ...what, room, wall: room === 'Study' ? 'bottom' : 'top' }] }] })
      const { from, lit } = scenes()[0]
      const [x] = lit as [Extract<Lit, { t: 'place' }>]
      const r = now().buildings[0].levels[0].rooms.find((q) => q.name === room)!
      expect(pointInPoly(v(x.at.x, x.at.y), r.poly), `${view} ${room}`).toBe(true)
      if (from?.mode === 'wall') expect(from.wall.roomId, room).toBe(r.id)
      else if (from?.mode === 'walk') expect(pointInPoly(v(from.eye[0], from.eye[2]), r.poly), room).toBe(true)
      st().undo()
    }
    expect(st().past).toHaveLength(1)
    st().undo()
    expect(all()).toEqual([])
  })

  it('lights a cable between two things, a circuit and a reading, and says what it could not light', async () => {
    const p = now()
    const light = p.circuits.find((c) => c.name === 'Cooker')!
    const [sw, outlet] = p.points.filter((x) => x.circuitId === light.id)
    const board = p.boards.find((b) => b.id === light.boardId)!
    const r = await jobs({
      do: 'new',
      scenes: [
        { words: 'The feed to the switch', light: [{ id: ref('board', board.id), to: ref('item', sw.id) }, { id: ref('circuit', light.id) }] },
        { words: 'Test it', light: [{ id: ref('circuit', light.id), reading: 'Zs' }, ref('item', outlet.id)] },
        { words: 'Nothing that is there', light: [{ id: 'i:none' }, { id: ref('item', sw.id), to: 'i:none' }, { id: ref('item', sw.id), to: ref('room', p.buildings[0].levels[0].rooms[0].id) }, { id: ref('item', sw.id), reading: 'the weather' }, { kind: 'socket2', room: 'Sauna' }, { say: 'somewhere' }] },
      ],
    })
    const [one, two, three] = scenes()
    const [leg, circuit] = litOf(one)
    expect(leg).toMatchObject({ t: 'leg', a: { t: 'b', id: board.id }, b: { t: 'p', id: sw.id } })
    expect(cablesOf(now(), leg as never)).toHaveLength(1)
    expect(circuit).toMatchObject({ t: 'thing', on: { t: 'circuit', id: light.id } })
    expect(litOf(two)).toMatchObject([{ t: 'reading', on: { t: 'circuit', id: light.id }, say: expect.stringMatching(/^Zs/) }, { t: 'thing', on: { id: outlet.id } }])
    expect(litOf(three)).toEqual([])
    const said = r.text.split('\n').filter((x) => x.startsWith('New scene 3: '))
    expect(said.map((x) => x.slice(13))).toEqual([
      'there is nothing on the build with the reference i:none, so that is not lit up.',
      'there is nothing on the build with the reference i:none, so that is not lit up.',
      expect.stringMatching(/^a cable goes between accessories and boards, and r:\w+ is neither, so that is not lit up\.$/),
      expect.stringMatching(/has no reading called the weather \(it has .*\), so that is not lit up\.$|there is no reading at/),
      expect.stringMatching(/^there is no room called "Sauna" \(Ground floor has Living room, .*\), so that is not lit up\.$/),
      expect.stringMatching(/^say where it is/),
    ])
    expect(r.wrong).toBeFalsy()
  })

  it('is called A, B and C in the order that they were said in, and what is not in the catalogue is said beside the letter', async () => {
    await jobs({ do: 'new', scenes: [{ light: [{ kind: 'socket2', room: 'Study' }, { kind: 'a bell push', room: 'Hall', wall: 'top', along: 0.3, h: 1.1 }, { room: 'Utility', at: [7, 5], say: 'cut the floor here' }] }] })
    expect(litOf(scenes()[0]).map((x) => (x.t === 'place' ? [x.letter, x.kind, x.say, x.at.h] : x.t))).toEqual([['A', 'socket2', undefined, pointKind('socket2').h], ['B', undefined, 'a bell push', 1.1], ['C', undefined, 'cut the floor here', undefined]])
  })

  it('can be changed: in its words alone, in what it shows, in its order, and with more or fewer scenes', async () => {
    const [a, b] = now().points.filter((x) => x.kind === 'socket2')
    await jobs({ do: 'new', name: 'One', scenes: [{ words: '1', light: [ref('item', a.id)] }, { words: '2', light: [ref('item', b.id)] }, { words: '3', view: 'walk', room: 'Hall', towards: 'top' }] })
    const was = scenes()
    const id = ref('job', all()[0].id)
    // as if each had been gone to, and the second had been drawn on
    st().quietly((d) => {
      for (const s of d.explains![0].steps) Object.assign(s, { pic: `pic-${s.words}`, shows: showsOf(s) })
      d.explains![0].steps[1].marks = [{ t: 'arrow', a: [0, 0], b: [1, 1] } as never]
    })
    const r = await jobs({ do: 'change', id, name: 'Two', scenes: [{ n: 1, words: 'First of all' }, { n: 2, only: true }, { n: 3, to: 1 }, { after: 1, words: 'Put in' }, { after: 1, words: 'and after that' }, { words: 'Last' }] })
    expect(r).toMatchObject({ changed: true, did: 'Changed the job “Two”: 3 scenes added, 3 scenes changed' })
    expect(scenes().map((s) => s.words)).toEqual(['3', 'First of all', 'Put in', 'and after that', '2', 'Last'])
    const [three, one, , , two] = scenes()
    expect([one.id, two.id, three.id]).toEqual(was.map((s) => s.id))
    // what nothing is different about to look at keeps its picture. The other has it taken again, and what was drawn on goes with it
    expect([one.pic, three.pic]).toEqual(['pic-1', 'pic-3'])
    expect(two).toMatchObject({ pic: '', marks: [], alone: true, photos: [{ id: 'pic-2', marks: [{ t: 'arrow' }] }] })
    expect(st().past).toHaveLength(2)
    const cut = await jobs({ do: 'change', id, scenes: [{ n: 9, words: 'x' }, { n: 2, delete: true }] })
    expect(cut.text).toContain('There is no scene 9: it has 6.')
    expect(cut.did).toBe('Changed the job “Two”: 1 scene taken out')
    expect(scenes()).toHaveLength(5)
    expect((await jobs({ do: 'change', id })).wrong).toBe(true)
  })

  it('goes on being looked at from where it was, where all that is lit up is in sight from there', async () => {
    const [a] = now().points.filter((x) => x.kind === 'socket2')
    await jobs({ do: 'new', scenes: [{ words: '1', light: [ref('item', a.id)] }] })
    const from = { ...scenes()[0].from!, w: 9, h: 7 } as never
    st().quietly((d) => void (d.explains![0].steps[0].from = from))
    await jobs({ do: 'change', scenes: [{ n: 1, light: [{ id: ref('item', a.id) }, { kind: 'socket2', room: 'Study' }] }] })
    expect(scenes()[0].from).toEqual(from)
    // another floor is not in sight from there
    const up = now().points.find((x) => x.kind === 'socket2' && x.levelId !== a.levelId)!
    await jobs({ do: 'change', scenes: [{ n: 1, light: [ref('item', up.id)] }] })
    expect(scenes()[0].from).toMatchObject({ mode: '2d', levelId: up.levelId })
  })

  it('is found by what it is called, and by being the one on the screen or the only one', async () => {
    await jobs({ do: 'new', name: 'Move the sockets', scenes: [{ words: 'a', room: 'Hall' }] })
    expect((await jobs({ do: 'look' })).wrong).toBeFalsy()
    await jobs({ do: 'new', name: 'Move the lights', scenes: [{ words: 'b', room: 'Hall' }] })
    expect((await jobs({ do: 'look' })).text).toMatch(/^Say which job, by its reference\. There are: j:\w+ "Move the lights"/)
    st().setUi({ explainId: all().find((e) => e.name === 'Move the sockets')!.id })
    await jobs({ do: 'change', name: 'Moved' })
    expect(all().map((e) => e.name).sort()).toEqual(['Move the lights', 'Moved'])
    await jobs({ do: 'change', id: 'the lights', folder: 'Kitchen' })
    expect(all().find((e) => e.name === 'Move the lights')!.folder).toBe('Kitchen')
    expect((await jobs({ do: 'go', id: 'roof' })).text).toContain('No one job here goes by "roof"')
    expect((await jobs({ do: 'dance' })).wrong).toBe(true)
  })

  it('is done, not done after all, and deleted, a scene at a time or all of it', async () => {
    await jobs({ do: 'new', name: 'Two things', scenes: [{ words: 'a', room: 'Hall' }, { words: 'b', room: 'Study' }] })
    expect((await jobs({ do: 'done', scene: 2 })).text).toBe('Scene 2 of “Two things” is down as done.')
    expect(scenes().map((s) => s.done)).toEqual([undefined, today()])
    expect((await jobs({ do: 'done', scene: 7 })).wrong).toBe(true)
    await jobs({ do: 'done' })
    expect(isDone(all()[0])).toBe(true)
    await jobs({ do: 'undone' })
    expect(isDone(all()[0])).toBe(false)
    expect((await jobs({ do: 'delete', scene: 1 })).did).toBe('Took scene 1 out of “Two things”')
    expect(scenes().map((s) => s.words)).toEqual(['b'])
    expect((await jobs({ do: 'delete', scene: 1 })).did).toBe('Deleted the job “Two things”')
    expect(all()).toEqual([])
    st().undo()
    expect(all()).toHaveLength(1)
  })

  it('is told of what is wrong with it, and is not made of nothing', async () => {
    for (const x of [{}, { scenes: [] }, { scenes: 'one' }]) expect(await jobs({ do: 'new', name: 'Empty', ...x })).toMatchObject({ wrong: true })
    expect(all()).toEqual([])
    const r = await jobs({ do: 'new', due: 'Tuesday', scenes: [{ words: 'a', view: 'sideways', light: [{ kind: 'socket2', room: 'Hall' }] }, { words: 'b', view: 'wall' }, { words: 'c', view: 'walk', room: 'Hall' }] })
    expect(r.text).toContain('New scene 1: sideways is not one of the views: plan, wall, 3d, walk.')
    expect(r.text).toMatch(/New scene 2: .*It is on the plan instead\./)
    expect(r.text).toContain('Tuesday is not a date')
    expect(scenes().map((s) => s.view)).toEqual(['plan', 'plan', 'walk'])
    expect(scenes()[2]).toMatchObject({ name: 'Hall', on: { t: 'room' } })
    expect(all()[0].due).toBeUndefined()
  })

  it('takes photos that were sent lately by their number, and puts them on the build as well', async () => {
    const pic = (key: string, label: string): Att => ({ key, label, note: '', read: '', thumb: '', w: 800, h: 600, kind: 'photo', name: `${key}.jpg` })
    for (const k of ['k1', 'k2']) await (await storage()).set(`ai-pic:${k}`, `data:${k}`)
    useAi.setState({ draft: { words: '', pics: [pic('k1', 'The board'), pic('k2', '')] } })
    await clearDraft()
    expect((await sentLately()).map((m) => m.map((x) => x.n))).toEqual([[1, 2]])
    const [a] = now().points.filter((x) => x.kind === 'socket2')
    const r = await jobs({ do: 'new', scenes: [{ words: 'As it is now', light: [ref('item', a.id)], photos: [2, 'the board', 5] }] })
    expect(r.text).toContain('New scene 1: there is no picture 5 in the last message that had any (it had 2 pictures).')
    const [two, one] = scenes()[0].photos!
    expect([pictures.get(two.id), pictures.get(one.id)]).toEqual(['data:k2', 'data:k1'])
    expect(now().photos?.map((x) => x.id)).toEqual(expect.arrayContaining([one.id, two.id]))
    st().undo()
    expect(now().photos ?? []).not.toContainEqual(expect.objectContaining({ id: one.id }))
  })

  it('is a photo where nothing is drawn', async () => {
    open(newProject('Certificates'), (p) => void (p.only = 'certs'))
    expect((await jobs({ do: 'new', scenes: [{ words: 'No photo' }] })).text).toContain('say which with photos')
    expect(all()).toEqual([])
    await (await storage()).set('ai-pic:k1', 'data:k1')
    useAi.setState({ draft: { words: '', pics: [{ key: 'k1', label: '', note: '', read: '', thumb: '', w: 8, h: 6, kind: 'photo', name: 'a.jpg' }] } })
    await clearDraft()
    await jobs({ do: 'new', scenes: [{ words: 'This one', photos: [1] }] })
    expect(scenes()).toMatchObject([{ view: 'photo', w: 8, h: 6, words: 'This one' }])
  })
})

describe('the pictures of its scenes', () => {
  /** What the panel on the drawing does: whichever scene is up has its picture taken once the view has come to rest. */
  const watch = (stop?: string) =>
    useStore.subscribe((s) => {
      const t = s.ui.through
      const e = t && s.project?.explains?.find((q) => q.id === t.id)
      const x = e?.steps[t!.i]
      if (!x || x.pic || x.words === stop) return
      pictures.set(`of-${x.words}`, 'data:image/jpeg;base64,AAAA')
      setTimeout(() => s.quietly((d) => void Object.assign(d.explains!.find((q) => q.id === e!.id)!.steps.find((q) => q.id === x.id)!, { pic: `of-${x.words}`, shows: showsOf(x) })), 5)
    })
  beforeEach(() => void useTry.setState({ busy: undefined }))

  it('are taken by going to each of them, and go back for it to look at, with the first on the screen afterwards', async () => {
    const off = watch()
    const r = await jobs({ do: 'new', scenes: ['a', 'b', 'c'].map((words) => ({ words, room: 'Hall' })) })
    expect(r.pics).toHaveLength(3)
    expect(r.text).toContain('It is on their screen, at scene 1')
    expect(r.text).toContain('The pictures are scenes 1, 2 and 3: look whether each shows what its words are about')
    expect(st().ui.through).toMatchObject({ id: all()[0].id, i: 0 })
    expect(st().ui.through!.edit).toBeFalsy()
    // the pictures are no steps of their own
    expect(st().past).toHaveLength(1)
    // more than a few go on sheets
    const more = await jobs({ do: 'change', scenes: ['d', 'e', 'f', 'g', 'h'].map((words) => ({ words, room: 'Study' })) })
    expect(more.pics).toHaveLength(1)
    expect(more.text).toContain('The sheets show scenes 4, 5, 6, 7 and 8')
    expect(st().ui.through!.i).toBe(3)
    // words alone need no looking at
    expect((await jobs({ do: 'change', scenes: [{ n: 1, words: 'z' }] })).pics).toBeUndefined()
    const seen = await jobs({ do: 'look' })
    expect([seen.pics!.length, seen.changed]).toEqual([1, undefined])
    expect((await jobs({ do: 'look', scene: 2 })).pics).toHaveLength(1)
    off()
  }, 30_000)

  it('are done without where they have gone somewhere else', async () => {
    const off = watch('b')
    setTimeout(() => st().setUi({ through: undefined }), 400)
    const r = await jobs({ do: 'new', scenes: ['a', 'b'].map((words) => ({ words, room: 'Hall' })) })
    expect(r.pics).toHaveLength(1)
    expect(r.text).toContain('They have gone somewhere else on the screen since.')
    expect(r.text).toContain('1 scene has no picture yet')
    expect(st().ui.through).toBeUndefined()
    off()
  }, 30_000)

  it('are gone to, and looked at without that', async () => {
    useTry.setState({ busy: 'x' })
    await jobs({ do: 'new', name: 'Gone to', scenes: [{ words: 'a', room: 'Hall' }, { words: 'b', room: 'Study' }] })
    expect((await jobs({ do: 'look' })).text).toMatch(/There are no pictures of j:\w+ yet/)
    expect((await jobs({ do: 'look', scene: 2 })).text).toMatch(/There is no picture of scene 2 yet/)
    expect((await jobs({ do: 'go', scene: 2 })).text).toBe('They are at scene 2 of 2 of “Gone to” on their screen now, and go through it with Next and Back.')
    expect(st().ui.through).toMatchObject({ i: 1 })
    expect((await jobs({ do: 'go', scene: 3 })).wrong).toBe(true)
  })
})

describe('on the copy that a customer was sent', () => {
  const copy = (more: (p: Project) => void = () => undefined) => {
    useAccount.setState({ me: { role: 'customer', id: 'c' } as never })
    return open(buildDemo(), (p) => {
      p.shared = { at: '2027-01-01', by: { name: 'Carter Electrical' } } as never
      more(p)
    })
  }
  it('is theirs, waits to be sent, and has nothing in it that is for the trade', async () => {
    const p = copy()
    const [a, b] = p.points.filter((x) => x.kind === 'socket2')
    const r = await jobs({ do: 'new', name: 'A light in the hall', who: 'Sam', urgent: true, scenes: [{ words: 'One here', light: [{ kind: 'light', room: 'Hall' }, { id: ref('item', a.id), reading: 'Zs' }] }, { words: 'Like this one', light: [ref('item', b.id)] }] })
    expect(r.wrong).toBeFalsy()
    expect(all()).toMatchObject([{ name: 'A light in the hall', own: true }])
    expect([all()[0].who, all()[0].urgent, all()[0].sent]).toEqual([undefined, undefined, undefined])
    expect(r.text).toContain('Who and urgent: that is not theirs to put on it')
    expect(r.text).toContain('the readings are for the trade, so that is not lit up')
    expect(r.text).toContain('it goes when they press Send on it')
    expect((await jobs({ do: 'done' })).text).toMatch(/Whoever does the work says when it is done/)
    expect((await jobs({ do: 'delete' })).changed).toBe(true)
    expect(all()).toEqual([])
  })
  it('is left alone where it came from their electrician, or has gone to them', async () => {
    const mine = (x: Partial<Explain>): Explain => ({ id: 'e1', name: 'Theirs', created: '', steps: [{ id: 's1', pic: '', w: 4, h: 3, view: 'plan', marks: [], words: 'x' }], ...x })
    for (const x of [{}, { own: true, sent: 'r1' }] as Partial<Explain>[]) {
      copy((p) => void (p.explains = [mine(x)]))
      for (const how of [{ do: 'change', name: 'Mine' }, { do: 'delete' }]) expect((await jobs(how)).text).toMatch(/^NOT done: that job is not theirs to change/)
      expect(all()[0].name).toBe('Theirs')
      expect((await jobs({ do: 'go' })).wrong).toBeFalsy()
    }
  })
})

describe('what the AI is told of the jobs', () => {
  it('is each of them in a line, those to do first, and all of one scene by scene, in the references that it can use', async () => {
    const [a, b] = now().points.filter((x) => x.kind === 'socket2')
    await jobs({ do: 'new', name: 'Done with', scenes: [{ words: 'x', room: 'Hall' }] })
    await jobs({ do: 'done' })
    await jobs({ do: 'new', name: 'To do', who: 'Sam', due: '2027-03-01', urgent: true, say: 'Mind the cat', scenes: [{ words: 'Here', light: [{ id: ref('item', a.id) }, { kind: 'socket2', room: 'Study', say: 'low' }], only: true }, { words: 'And there', light: [ref('item', b.id)] }, { words: '', room: 'Hall' }] })
    const list = (await runTool('read_build', { part: 'jobs' })).text.split('\n')
    expect(list[0]).toMatch(/^JOB j:\w+ "To do", 3 scenes, for Sam, wanted by 2027-03-01, urgent$/)
    expect(list.slice(1).join('\n')).toMatch(/j:\w+ "Done with", 1 scene, done/)
    const one = (await runTool('read_build', { part: 'jobs', id: ref('job', all()[0].id) })).text
    expect(one).toContain('Else to know: Mind the cat')
    expect(one).toMatch(/SCENE 1: the plan, Ground floor, with the rest left out of sight\n {2}.*i:\w+\n {2}the place A: double socket, low, at \[.*\] 0\.45 m up in Study\n {2}"Here"/)
    expect(one).toMatch(/SCENE 3: the plan, Ground floor\n {2}Hall\n {2}with no words yet/)
    expect((await runTool('read_build', { part: 'overview' })).text).toContain('"To do", 3 scenes')
    for (const x of one.matchAll(/\b[a-z]:\w+/g)) expect((await runTool('show', { id: x[0] })).wrong, x[0]).toBeFalsy()
  })
  it('is which of them is on the screen, as what is most likely meant by “this”', async () => {
    await jobs({ do: 'new', name: 'On the screen', scenes: [{ words: 'a', room: 'Hall' }, { words: 'b', room: 'Hall' }] })
    const { id } = all()[0]
    st().setUi({ through: { id, i: 1 } })
    expect(appSays()).toMatch(/They are going through the job j:\w+ “On the screen”, and have scene 2 of 2 up/)
    st().setUi({ through: { id, i: 0, edit: true } })
    expect(appSays()).toMatch(/They are making the job/)
    st().setUi({ tab: 'jobs', explainId: id })
    expect(appSays()).toMatch(/The page of the job j:\w+ “On the screen” is open/)
    st().setUi({ tab: 'notes', explainId: undefined })
    expect(appSays()).not.toContain('On the screen”')
  })
})

describe('one thing shown by itself', () => {
  it('is a thing or the cable between two, with the job that was up put down for it', async () => {
    await jobs({ do: 'new', name: 'Up', scenes: [{ words: 'a', room: 'Hall' }] })
    await jobs({ do: 'go' })
    const cooker = now().circuits.find((c) => c.name === 'Cooker')!
    const [sw] = now().points.filter((x) => x.circuitId === cooker.id)
    const [from, to] = [ref('board', cooker.boardId), ref('item', sw.id)]
    const leg = await runTool('show', { id: from, to })
    expect(leg).toMatchObject({ did: 'Showed you', text: expect.stringMatching(/^Only this is showing on their screen now: .*“Show all”/) })
    expect(st().ui.only?.lit).toMatchObject([{ t: 'leg', a: { t: 'b' }, b: { t: 'p', id: sw.id } }])
    expect(st().ui.through).toBeUndefined()
    await runTool('show', { id: to, only: true })
    expect(st().ui.only?.lit).toMatchObject([{ t: 'thing', on: { t: 'point', id: sw.id } }])
    // and all of it is back once something else is shown
    await runTool('show', { id: from })
    expect(st().ui.only).toBeUndefined()
    const ui = st().ui
    for (const x of [{ id: from, to: 'i:none' }, { id: from, to: ref('room', now().buildings[0].levels[0].rooms[0].id) }]) expect((await runTool('show', x)).wrong).toBe(true)
    expect(st().ui).toBe(ui)
  })
  it('is a thing and no cable on a copy that a customer was sent', async () => {
    useAccount.setState({ me: { role: 'customer', id: 'c' } as never })
    const p = open(buildDemo(), (d) => void (d.shared = { at: '2027-01-01', by: { name: 'Carter Electrical' } } as never))
    const [sw] = p.points
    expect((await runTool('show', { id: ref('board', p.boards[0].id), to: ref('item', sw.id) })).text).toContain('Where each cable goes is for the trade')
    expect((await runTool('show', { id: ref('item', sw.id), only: true })).wrong).toBeFalsy()
    expect(st().ui.only?.lit).toHaveLength(1)
  })
  it('is a job, at the first scene of it that is not done', async () => {
    await jobs({ do: 'new', name: 'Half done', scenes: [{ words: 'a', room: 'Hall' }, { words: 'b', room: 'Study' }] })
    await jobs({ do: 'done', scene: 1 })
    expect((await runTool('show', { id: ref('job', all()[0].id) })).text).toContain('They are at scene 2 of it')
    expect(st().ui.through).toMatchObject({ i: 1 })
  })
})

describe('what was asked for of a job', () => {
  it('goes by more than one word, and is done in front of them only where scenes are made or look different', () => {
    expect(['new', 'Create', 'edit', 'see', 'open', 'finish', 'remove', 'undone', 'sing', undefined].map((x) => doingOf({ do: x }))).toEqual(['new', 'new', 'change', 'look', 'go', 'done', 'delete', 'undone', undefined, undefined])
    expect([{ do: 'new' }, { do: 'change', name: 'x' }, { do: 'change', scenes: [{ n: 1, words: 'x' }] }, { do: 'change', scenes: [{ n: 1, only: true }] }, { do: 'change', scenes: [{ words: 'x' }] }, { do: 'change', scenes: [{ n: 2, delete: true }, { n: 1, to: 3 }] }, { do: 'look' }, null].map(makesScenes)).toEqual([true, false, false, true, true, false, false, false])
  })
})
