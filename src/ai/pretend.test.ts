// The AI where everything is tried out. It is asked here as it is on the page, by chat.ts and the made-up account, and what it has done
// is done by the same tools: only the page itself is left out.

import { freeze } from 'immer'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// what is seen has to be drawn, and there is nothing to draw on here
vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
vi.mock('../features/camera', async (real) => ({ ...(await real<typeof import('../features/camera')>()), pictureOf: async () => ({ data: 'data:image/jpeg;base64,/9j/AAAA', w: 4, h: 3 }), lookingFrom: () => undefined }))
vi.mock('../features/explaining', async (real) => ({ ...(await real<typeof import('../features/explaining')>()), lookFrom: () => {} }))

import { ask, db, pretend } from '../account/api'
import { MADE_UP, type Standing, useAccount } from '../account/state'
import { calcAll } from '../elec/calc'
import { roomForItem } from '../geom/geom'
import { buildDemo } from '../model/demo'
import type { ModelSpec } from '../model/library'
import { newProject } from '../model/ops'
import { litOf, showsOf } from '../model/scenes'
import { type Aside, readOnly, stepAside, useStore } from '../model/store'
import type { Project, Room } from '../model/types'
import { wishesOf } from '../model/wishes'
import { storage } from '../platform/storage'
import { type Account, madeAccount } from '../tour/account'
import { CHAIR } from '../tour/aChair'
import { openServer, shutServer, type Ways } from '../tour/server'
import { type PersonId, useTry } from '../try/state'
import * as chat from './chat'
import { openAi, pace } from './pretend'
import { answerTo } from './pretendDoes'
import { canAsk, useAi } from './state'
import { openingsIn, wallsOf } from './where'

const S = () => useStore.getState()
const A = () => useAi.getState()
const job = () => S().project!
const until = async (is: () => unknown, what: string) => {
  for (let i = 0; i < 400; i++) {
    if (is()) return
    await new Promise((ok) => setTimeout(ok, 5))
  }
  throw new Error(`Waited too long for ${what}.`)
}

let table: Aside
let made: Account
const asked = vi.fn(() => Promise.reject(new Error('Something was asked for over the internet.')))
const small = new Map<string, string>()

/** This is who is there now, in the same lists as the last. */
async function be(id: string, on?: PersonId): Promise<void> {
  const ways: Ways = {
    ...{ up: async () => {}, pay: async () => true, card: async () => undefined, give: async () => undefined, back: () => {}, leave: async () => {} },
    ai: { ask: (b) => openAi(made.tables, useAccount.getState().me!).ask(b), live: (...a) => openAi(made.tables, useAccount.getState().me!).live(...a) },
  }
  pretend(openServer(made.tables, made.files, id, on && ways))
  const { data } = await db.rpc('standing')
  useAi.setState(useAi.getInitialState(), true)
  useAccount.setState({ me: data as Standing, phase: 'in' })
  useTry.setState({ on })
}
/** As the app opens one: nothing in it can be written over, and what is worked out from it is kept. */
const open = (p: Project | null) => useStore.setState({ project: p && freeze(p, true), own: null, past: [], future: [], undone: [], index: [], locked: false })
/** Say something, wait for all of it, and give back what it said last. */
async function say(words: string): Promise<string> {
  useAi.setState((s) => ({ draft: { ...s.draft, words } }))
  await chat.send()
  expect(A().trouble, words).toBeUndefined()
  expect(A().busy, words).toBeUndefined()
  return A().said.findLast((m) => m.who === 'ai')?.words ?? ''
}
/** There is no drawing here to take the picture of a scene that comes up: it is put by all the same, as it would be. */
const filming = () =>
  useStore.subscribe((s) => {
    const t = s.ui.through
    const x = t && s.project?.explains?.find((e) => e.id === t.id)?.steps[t.i]
    if (x && !x.pic) setTimeout(() => s.quietly((d) => void Object.assign(d.explains!.find((e) => e.id === t.id)!.steps.find((q) => q.id === x.id)!, { pic: `of-${x.id}`, shows: showsOf(x) })), 2)
  })
const did = () => A().said.filter((m) => m.who === 'did').map((m) => m.more!.name)
const roomOf = (p: Project, name: string): Room => p.buildings.flatMap((b) => b.levels).flatMap((l) => l.rooms).find((r) => r.name === name)!

beforeEach(async () => {
  Object.assign(pace, { thinks: 0, words: 0 })
  small.clear()
  asked.mockClear()
  await S().init()
  table = await stepAside()
  // as much of a page as the chat asks after
  vi.stubGlobal('fetch', asked)
  vi.stubGlobal('window', { setTimeout: (...a: Parameters<typeof setTimeout>) => setTimeout(...a), clearTimeout, matchMedia: () => ({ matches: true }), innerWidth: 1280, innerHeight: 800, addEventListener: () => {}, removeEventListener: () => {} })
  vi.stubGlobal('document', { hidden: false, activeElement: null, documentElement: { classList: { contains: () => false } }, addEventListener: () => {}, removeEventListener: () => {}, querySelector: () => null })
  vi.stubGlobal('localStorage', { getItem: (k: string) => small.get(k) ?? null, setItem: (k: string, v: string) => small.set(k, v), removeItem: (k: string) => small.delete(k) })
  made = madeAccount('creator')
  await be(made.me, 'boss')
  open(buildDemo())
  // the first time, the made-up company has to be built
}, 60_000)
afterEach(async () => {
  // nothing that was said went to anybody
  expect(asked).not.toHaveBeenCalled()
  useTry.setState({ on: undefined })
  pretend()
  useAccount.setState({ me: undefined, phase: 'out' })
  vi.unstubAllGlobals()
  table.clear()
  await table.back()
})

describe('something that is asked for', () => {
  it('is put in the room that was named, wired, and can be taken out again', async () => {
    const was = job()
    const said = await say('Put a double socket in the kitchen')
    const added = job().points.filter((x) => !was.points.some((y) => y.id === x.id))
    expect(added).toHaveLength(1)
    expect(added[0].kind).toBe('socket2')
    const l = job().buildings.flatMap((b) => b.levels).find((x) => x.id === added[0].levelId)!
    const room = roomForItem(l, added[0])!
    expect(room.name).toMatch(/kitchen/i)
    const c = job().circuits.find((x) => x.id === added[0].circuitId)!
    expect(said).toContain(`**${room.name}**`)
    expect(said).toContain(`**${c.name}**`)
    // it looked at the floor before it put anything on it, as the real one does
    expect(did()).toEqual(['read_build', 'build'])
    expect(chat.canUndo()).toBe(true)
    chat.undoAll()
    expect(job().points).toHaveLength(was.points.length)
  })
  it('goes on either side of a bed, clear of the doors and with room for one between', async () => {
    const was = job()
    const said = await say('Put a double socket each side of the bed in bedroom 1')
    const [a, b, ...more] = job().points.filter((x) => !was.points.some((y) => y.id === x.id))
    expect(more).toEqual([])
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1.9)
    const room = roomOf(job(), 'Bedroom 1')
    const level = job().buildings.flatMap((x) => x.levels).find((l) => l.rooms.some((r) => r.id === room.id))!
    expect([a.levelId, b.levelId]).toEqual([level.id, level.id])
    // both on the one wall, and neither where a door is
    const wall = wallsOf(room).find((f) => [a, b].every((q) => Math.abs((q.x - f.a.x) * f.n.x + (q.y - f.a.y) * f.n.y) < 0.2))
    expect(wall).toBeTruthy()
    for (const { o, s } of openingsIn(level, wall!).filter((x) => x.o.kind !== 'window')) for (const q of [a, b]) expect(Math.abs((q.x - wall!.a.x) * wall!.d.x + (q.y - wall!.a.y) * wall!.d.y - s)).toBeGreaterThan(o.width / 2)
    expect(said).toContain('**Bedroom 1**')
    expect(said).toContain('Undo')
    // and that is the floor they are looking at when it has finished
    expect(S().ui).toMatchObject({ screen: 'project', tab: 'model', levelId: level.id })
  })
  it('is as many as were asked for, of what was asked for', async () => {
    const was = job()
    await say('Add two smoke alarms on the landing')
    const added = job().points.filter((x) => !was.points.some((y) => y.id === x.id))
    expect(added.map((x) => x.kind)).toEqual(['smoke', 'smoke'])
  })
  it('is not taken for a room, or a question for something to put in', async () => {
    const was = job()
    expect(await say('I want another socket for the telly in the living room')).toContain('**Living room**')
    expect(await say('Put a single socket for the kettle in the kitchen')).toContain('single socket')
    expect(job().points).toHaveLength(was.points.length + 2)
    const now = job()
    for (const q of ['What is wrong with the lights circuit?', 'Do I need another socket in the kitchen?', 'Are there any notes?', 'What do the notes say?']) await say(q)
    expect(job()).toBe(now)
    await say('Put a couple of double sockets in the study')
    await say('Fit 3 downlights in the kitchen')
    expect(job().points.filter((x) => !now.points.some((y) => y.id === x.id)).map((x) => x.kind)).toEqual(['socket2', 'socket2', 'downlight', 'downlight', 'downlight'])
  })
  it('is not put in a bathroom, nor in a room that there is none of', async () => {
    const was = job().points.length
    expect(await say('Put a double socket in the bathroom')).toMatch(/2\.5 m/)
    expect(await say('Put a double socket in the ballroom')).toMatch(/no room called ballroom/)
    expect(job().points).toHaveLength(was)
    expect(did()).toEqual([])
  })
  it('is left alone where the job cannot be changed, or there is none open', async () => {
    useStore.setState({ locked: true })
    expect(readOnly(S())).toBe(true)
    const was = job()
    expect(await say('Put a double socket in the kitchen')).toMatch(/cannot|not changed/)
    expect(await say('Make a note that the loft is boarded')).toMatch(/not changed/)
    expect(job()).toBe(was)
    open(null)
    for (const q of ['Put a double socket in the kitchen', 'What is still to be done on this build?', 'Check the circuits on this build against BS 7671', 'Look at it']) expect(await say(q), q).toMatch(/no build open/)
  })
})

describe('a job to be done on the build', () => {
  it('is made scene by scene, by what is there, and can be gone to from what was said about it', async () => {
    const was = job()
    const off = filming()
    const said = await say('Make a job for putting a double socket in bedroom 1')
    off()
    expect(did()).toEqual(['read_build', 'read_build', 'jobs'])
    const [e, ...more] = job().explains!
    expect(more).toEqual(was.explains ?? [])
    expect(said).toContain(e.name)
    expect(e).toMatchObject({ name: 'A new double socket in Bedroom 1' })
    // the board that it is fed from, what is nearest to it, and where it is to go
    const board = was.boards.find((b) => litOf(e.steps[0]).some((x) => x.t === 'thing' && x.on.id === b.id))
    expect(board).toBeTruthy()
    const near = was.points.find((x) => litOf(e.steps[1]).some((y) => y.t === 'thing' && y.on.id === x.id))!
    expect(was.circuits.find((c) => c.id === near.circuitId)!.boardId).toBe(board!.id)
    for (const s of e.steps.slice(1)) expect(litOf(s).filter((x) => x.t === 'place')).toMatchObject([{ letter: 'A', kind: 'socket2' }])
    expect(e.steps.map((s) => s.view)).toEqual(['walk', 'plan', 'walk', 'plan'])
    // none of the wiring was touched: it is what there is to do, and not what has been done
    expect(job().points).toBe(was.points)
    expect(A().said.filter((m) => m.more?.made).map((m) => m.more!.made)).toEqual([`job_${e.id}`])
    chat.undoAll()
    expect(job().explains).toEqual(was.explains)
  })
  it('is not made for a room that there is none of', async () => {
    const was = job()
    expect(await say('Make a job for a socket in the swimming pool')).toContain('Say which room it is in')
    expect(job()).toBe(was)
  })
})

describe('a job that is asked about', () => {
  it('has what the design checks find said of each circuit, and nothing that they do not', async () => {
    const all = job().circuits.map((c) => ({ c, bad: (calcAll(job()).get(c.id)?.issues ?? []).filter((x) => x.level !== 'info') }))
    for (const { c, bad } of all) {
      const said = await say(`What is wrong with ${c.name}?`)
      expect(said, c.name).toContain(`**${c.name}**`)
      if (bad.length) for (const x of bad) expect(said, c.name).toContain(x.text)
      else expect(said, c.name).toContain('nothing wrong')
    }
    expect(new Set(did())).toEqual(new Set(['read_build']))
    const said = await say('Check the circuits on this build against BS 7671')
    expect(said).toContain(`${all.length} circuits`)
    for (const { c, bad } of all.filter((x) => x.bad.length).slice(0, 3)) expect(said).toContain(`**${c.name}**: ${bad.toSorted((a, z) => Number(z.level === 'fail') - Number(a.level === 'fail'))[0].text}`)
  })
  it('has a cable that is too small spoken of once it has been made so', async () => {
    const c = job().circuits.find((x) => x.kind === 'ring' || x.kind === 'radial')!
    S().mutate((d) => void (d.circuits.find((x) => x.id === c.id)!.ocpd.rating = 63))
    const said = await say(`What is wrong with ${c.name}?`)
    expect(said).not.toContain('nothing wrong')
    expect(said).toMatch(/^- /m)
  })
  it('has what is left to do said', async () => {
    await say('Make a note that the loft is boarded')
    const said = await say('What is still to be done on this build?')
    expect(said).toContain('This is what I can see that is left')
    expect(said).toMatch(/Test |Finish and issue|Start a certificate/)
  })
  it('has a note made on it, and one to do', async () => {
    const said = await say('Make a note that the loft is boarded')
    expect(job().notebook![0]).toMatchObject({ text: 'The loft is boarded', kind: 'note' })
    expect(said).toContain('“The loft is boarded”')
    await say('Remind me to order the isolator')
    expect(job().notebook![0]).toMatchObject({ text: 'Order the isolator', kind: 'todo' })
    expect(await say('Undo that')).toContain('taken back')
    expect(job().notebook![0]).toMatchObject({ text: 'The loft is boarded' })
  })
  it('has something found on it, and shown', async () => {
    const said = await say('Where is the fuse board?')
    expect(did()).toEqual(['find', 'show'])
    expect(said).toContain('on your screen now')
    // with another in the garage, it is the one that all of it comes from
    const main = job().boards.find((b) => b.fedBy === 'origin')!
    expect(job().boards.length).toBeGreaterThan(1)
    expect(said).toContain(main.name)
    expect(S().ui.selection).toEqual({ t: 'board', id: main.id })
    expect(await say('Where is the flux capacitor?')).toContain('could not find')
  })
})

describe('what needs no job', () => {
  beforeEach(() => open(null))
  it('is a cable worked out by the app', async () => {
    const said = await say('What cable does a 9.5 kW shower need, 18 m from the board?')
    expect(did()).toEqual(['work_out'])
    expect(said).toContain('6/2.5 mm²')
    expect(said).not.toContain('You did not say')
    expect(await say('What size of cable for a cooker?')).toContain('You did not say, so I took it to be 10 kW and 15 m from the board')
  })
  it('is how something is done, from the demos', async () => {
    expect(await say('How do I send a build to another engineer?')).toMatch(/This is in the demos, under .+:\n- \*\*/)
    expect(await say('What do I need to put right before I can issue an EICR?')).toContain('This is in the demos')
    // nothing in it that was meant for the AI
    expect(A().said.filter((m) => m.who === 'ai').map((m) => m.words).join('\n')).not.toMatch(/open_page|\{ /)
  })
  it('is a house put up on a new job, and only on one with nothing drawn on it', async () => {
    open(newProject('A new job'))
    const said = await say('Build this property for me from the pictures.\n\n- Draw it to scale.\n- Put in every socket, light, switch and appliance, and wire it all.')
    expect(job().buildings[0].levels[0].rooms.map((r) => r.name)).toEqual(expect.arrayContaining(['Living room', 'Hall', 'Bedroom', 'Kitchen', 'Bathroom']))
    expect(job().points.length).toBeGreaterThan(20)
    expect(job().circuits.length).toBeGreaterThan(3)
    expect(calcAll(job()).size).toBe(job().circuits.length)
    expect(said).toContain('5 rooms')
    expect(said).toContain('I am made up')
    const was = job()
    expect(await say('Build me a house')).toContain('already')
    expect(job()).toBe(was)
    // with none open it begins one, as it would for anybody
    open(null)
    expect(await say('Build me a house')).toContain('There it is')
    expect(did().slice(-3)).toEqual(['builds', 'build', 'look'])
    expect(job().name).toBe('A small bungalow')
    expect(job().buildings[0].levels[0].rooms).toHaveLength(5)
  })
  it('has what the design checks find on it said, and does not put that down to a socket that goes in afterwards', async () => {
    // at the far end of a long line, where no breaker is quick enough without its RCD
    const far = newProject('A new job')
    far.supply.ze = 6
    open(far)
    const said = await say('Build me a house')
    const wrong = [...calcAll(job()).values()].flatMap((x) => x.issues.filter((i) => i.level !== 'info').map((i) => i.text))
    expect(wrong.length).toBeGreaterThan(0)
    for (const x of wrong) expect(said).toContain(x)
    expect(await say('Put a double socket in the kitchen')).toContain('something to say about that circuit, as they had before')
  })
  it('is not wired where that was said, and has no roof where that was', async () => {
    open(newProject('A new job'))
    await say('Build this property for me.\n\n- Put every socket, light, switch and appliance in its place, but do not wire it.\n- Leave the roof off.')
    expect(job().points.length).toBeGreaterThan(20)
    expect(job().points.every((x) => !x.circuitId)).toBe(true)
    expect(job().buildings[0].roof).toBeFalsy()
    open(newProject('Another'))
    await say('Build this property for me.\n\n- Just the building, with nothing electrical in it.')
    expect(job().points).toEqual([])
  })
  it('is a lesson, which waits for the creator and is seen by nobody else', async () => {
    const theirs = () => made.tables.lessons.map((x) => [x.by_name, x.state, x.data.title])
    const robin = made.tables.profiles.find((p) => p.name === 'Robin Shaw')!.id as string
    await be(robin, 'trade')
    open(buildDemo())
    const was = job()
    expect(await say('Which lessons are there?')).toContain('no lessons yet')
    const said = await say('Write a lesson on the chart at a board')
    expect(said).toContain('9 slides. Only you have it')
    // it is told what is not right in the first go, and puts that right
    expect(did().slice(1)).toEqual(Array.from({ length: 5 }, () => 'lesson'))
    expect(A().said.filter((m) => m.who === 'did').map((m) => m.words).filter(Boolean)).toEqual(['Wrote “A chart for the board”'])
    expect(theirs()).toEqual([['Robin Shaw', 'draft', 'A chart for the board']])
    expect(await say('Write me a lesson about something else')).toContain('there already')
    expect(await say('Which lessons are there?')).toContain('There is one lesson')
    expect(await say('Send the lesson')).toContain('to nobody else')
    expect(theirs()).toEqual([['Robin Shaw', 'sent', 'A chart for the board']])
    expect(await say('Send the lesson')).toContain('sent already')
    // nothing was done to the job for it, so there is nothing to take back
    expect(job()).toBe(was)
    expect(chat.canUndo()).toBe(false)
    // of the creator’s own it is sent at once, as it is theirs to say yes to
    made.tables.lessons = []
    await be(made.me, 'boss')
    expect(await say('a lesson on the chart at a board, and send it')).toContain('waits for you under **Learning**')
    expect(theirs()).toEqual([['Alex Carter', 'sent', 'A chart for the board']])
    // and nobody else is told that there are any
    made.tables.lessons = []
    for (const [name, on] of [['Sam Reed', 'owner'], ['Dee Walsh', 'customer']] as const) {
      await be(made.tables.profiles.find((p) => p.name === name)!.id as string, on)
      const answer = JSON.stringify(answerTo({ words: 'Write a lesson on the chart at a board', pics: 0, role: useAccount.getState().me!.role }).next().value)
      expect(answer).toContain('there is not much that I know')
      expect(answer).not.toMatch(/lesson|learning/i)
    }
    expect(theirs()).toEqual([])
  }, 60_000)
  it('is anything that the page offers to ask', async () => {
    const { readFileSync } = await import('node:fs')
    const page = readFileSync(new URL('./Chat.tsx', import.meta.url), 'utf8')
    // beside some of them is which of the things it does that is, where the creator can switch it off
    const offered = [...page.slice(page.indexOf('const asks = ('), page.indexOf('const builds', page.indexOf('const asks = ('))).matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((x) => x.includes(' '))
    expect(offered).toHaveLength(16)
    // one of them has a job made, which waits for a picture of each of its scenes
    const off = filming()
    for (const [i, q] of offered.entries()) {
      open([0, 1, 2, 3, 4, 9, 10, 11, 12].includes(i) ? buildDemo() : null)
      expect(await say(q), q).not.toContain('there is not much that I know')
    }
    // and what it says that it knows itself
    open(buildDemo())
    const knows = [...(await say('Sing me a song')).matchAll(/^- (.+)$/gm)].map((m) => m[1])
    expect(knows.length).toBeGreaterThan(4)
    for (const q of knows) expect(await say(q), q).not.toContain('there is not much that I know')
    off()
  }, 60_000)
  it('is something for the library: made, looked at, put right, and shown where that was said', async () => {
    // it is kept with their settings, which the page is dressed by
    vi.stubGlobal('document', { ...document, documentElement: { ...document.documentElement, dataset: {} } })
    const was = job()
    const said = await say('Make me an office chair like this one')
    expect(did()).toEqual(['make', 'make', 'make'])
    expect(said).toContain('in your library now, under **Items**')
    const [t, ...more] = S().settings.myThings!
    expect(more).toEqual([])
    expect(t).toMatchObject({ name: CHAIR.name, kind: 'item', group: 'Seating', made: 'ai', v: 2 })
    // the second go at it is what is there, and it is as high as it was to be
    expect((t.spec as ModelSpec).parts).toHaveLength(CHAIR.spec.parts.length + 3)
    expect((t.spec as ModelSpec).ht).toBeGreaterThan(1.2)
    // the chat has which one it is about, to show it
    expect(A().said.filter((m) => m.more?.made).map((m) => [m.words, m.more!.made])).toEqual([[`Made ${CHAIR.name}`, t.id], [`Changed ${CHAIR.name}`, t.id]])
    // nothing was done to the job by it, and there is only ever the one
    expect(job()).toBe(was)
    expect(chat.canUndo()).toBe(false)
    open(null)
    expect(await say('Make a gaming chair')).toContain('in your library already')
    expect(S().settings.myThings).toEqual([t])
  })
  it('is a picture, which it says that it cannot see', async () => {
    await (await storage()).set('ai-pic:one', 'data:image/jpeg;base64,/9j/AAAA')
    useAi.setState({ draft: { words: '', pics: [{ key: 'one', kind: 'photo', name: 'board.jpg', label: 'Hall', note: '', read: '', thumb: '', w: 4, h: 3 } as never] } })
    await chat.send()
    expect(A().said[0]).toMatchObject({ who: 'you', more: { files: [{ name: 'board.jpg', label: 'Hall' }] } })
    expect(A().said.at(-1)!.words).toContain('cannot see what is in it')
    expect(A().draft.pics).toEqual([])
    // that is all there is to say about it when they ask what it is, too
    const n = A().said.length
    await (await storage()).set('ai-pic:two', 'data:image/jpeg;base64,/9j/AAAA')
    useAi.setState({ draft: { words: 'What is this?', pics: [{ key: 'two', kind: 'photo', name: 'board.jpg', label: '', note: '', read: '', thumb: '', w: 4, h: 3 } as never] } })
    await chat.send()
    expect(A().said.slice(n).map((m) => m.who)).toEqual(['you', 'ai'])
  })
})

describe('a customer who has it', () => {
  it('has things marked on their build, and nothing changed or sent', async () => {
    Object.assign(made.tables.ai_settings[0], { customers: true })
    Object.assign(made.tables.profiles.find((p) => p.name === 'Pat Lowe')!, { free: true })
    made.tables.ai_credit.push({ id: 99, at: new Date().toISOString(), firm_id: null, customer_id: made.tables.profiles.find((p) => p.name === 'Pat Lowe')!.id, what: 'bought', pence: 500, by_id: null, said: '', chat_id: null, board_id: null, cents: 0 })
    await be(made.tables.profiles.find((p) => p.name === 'Pat Lowe')!.id, 'home')
    const p = buildDemo()
    p.shared = { at: '2026-01-01', by: 'Carter Electrical' } as never
    open(p)
    expect(await say('I would like another double socket in the kitchen')).toContain('Nothing has been sent yet')
    expect(wishesOf(job()).map((w) => w.kind)).toEqual(['socket2'])
    expect(await say('Make a note that the loft is boarded')).toContain('there is not much that I know')
    // and they can show somebody a job of their own, which waits for them to send it
    const [points, theirs] = [job().points, job().explains]
    const off = filming()
    expect(await say('Make a job that shows where I want a light in the hall')).toContain('Nobody has been sent it yet')
    off()
    const [e, ...rest] = job().explains!
    expect(rest).toEqual(theirs ?? [])
    expect(e).toMatchObject({ own: true, name: 'A new ceiling light in the hall' })
    expect(e.sent).toBeUndefined()
    expect(e.steps.map((s) => [s.view, litOf(s).map((x) => x.t)])).toEqual([['plan', ['place']], ['walk', ['place']]])
    expect(job().points).toBe(points)
    expect(await say('What is each fuse for?')).toContain(`**${job().circuits[0].name}**`)
    // neither that something is wrong with it nor that nothing is, and not what is still to be done to it
    const cooker = job().circuits.find((c) => c.kind === 'cooker')!
    useStore.setState({ project: { ...job(), circuits: job().circuits.map((c) => (c.id === cooker.id ? { ...c, ocpd: { ...c.ocpd, rating: 80 }, test: {} } : c)) } })
    for (const ask of [`Is anything wrong with the ${cooker.name} circuit?`, 'Check my electrics', 'Does it all meet BS 7671?']) {
      const said = await say(ask)
      expect(said, ask).toContain('for your electrician to say')
      expect(said, ask).not.toMatch(/design checks|nothing wrong|\bmet\b|tested yet/)
    }
    expect(await say('What is still to be done?')).not.toMatch(/Wire \d|\bTest \d|Test all|Finish and issue|Start a certificate|nothing left to do/)
  })
})

describe('the chat', () => {
  const chats = () => made.tables.ai_chats
  it('is kept in the made-up account, with nothing paid by whoever runs the app, and can be gone back to', async () => {
    await say('Make a note that the loft is boarded')
    await say('What is still to be done on this build?')
    expect(chats()).toHaveLength(1)
    expect(chats()[0]).toMatchObject({ owner_id: made.me, side: 'eproject', title: 'Make a note that the loft is boarded', status: 'idle', pence: 0, job_id: job().id })
    expect(chats()[0].id).toMatch(new RegExp(`^${MADE_UP}[0-9a-f]{12}$`))
    // it is put down, for them to see what it comes to
    expect(made.tables.ai_credit.map((x) => [x.what, x.pence, x.by_id, x.chat_id === chats()[0].id, x.cents > 0])).toEqual(Array(2).fill(['used', 0, made.me, true, true]))
    const [first, second] = made.tables.ai_credit.map((x) => x.cents * 0.8)
    expect(A().spent).toEqual({ all: expect.closeTo(first + second, 2), last: expect.closeTo(second, 2) })
    const { chat: id, said } = A()
    chat.newChat()
    expect(A().said).toEqual([])
    // one that was had on the other side of the app is listed there, and not here
    chats().push({ ...chats()[0], id: `${MADE_UP}0000000000cc`, side: 'certiphase' })
    await chat.lookForChats()
    expect(A().list?.map((c) => c.id)).toEqual([id])
    chats().pop()
    await chat.openChat(id!)
    expect(A().said).toEqual(said)
    await chat.renameChat(id!, 'The loft')
    expect(chats()[0].title).toBe('The loft')
    await chat.deleteChat(id!)
    expect(chats()).toEqual([])
    expect(made.tables.ai_said).toEqual([])
  })
  it('is stopped when that is asked for, and then does as it is told again', async () => {
    Object.assign(pace, { thinks: 40 })
    const was = job()
    useAi.setState({ draft: { words: 'Put a double socket in the kitchen', pics: [] } })
    const going = chat.send()
    await until(() => A().chat && A().busy === 'thinking', 'it to begin')
    await chat.stop()
    await going
    expect(A().busy).toBeUndefined()
    await new Promise((ok) => setTimeout(ok, 120))
    expect(job()).toBe(was)
    Object.assign(pace, { thinks: 0 })
    await say('Put a double socket in the kitchen')
    expect(job().points.length).toBe(was.points.length + 1)
  })
  it('is seen by nobody else', async () => {
    await say('Make a note that the loft is boarded')
    await be(made.tables.profiles.find((p) => p.name === 'Robin Shaw')!.id, 'trade')
    await chat.lookForChats()
    expect(A().list).toEqual([])
    await expect(ask('chat', { do: 'delete', id: chats()[0].id })).rejects.toThrow('could not be found')
  })
})

describe('whoever has gone', () => {
  it('has nothing more done for them, whichever job is open by then', async () => {
    // left at every point of it, a little later each time
    for (const ms of [0, 5, 15, 30, 45, 60, 80, 110]) {
      Object.assign(pace, { thinks: 15, words: 1 })
      await be(made.me, 'boss')
      open(buildDemo())
      useAi.setState({ draft: { words: 'Put a double socket in the kitchen', pics: [] } })
      const going = chat.send()
      await new Promise((ok) => setTimeout(ok, ms))
      pretend(shutServer())
      const theirs = newProject('Somebody else’s own')
      open(theirs)
      useAi.setState(useAi.getInitialState(), true)
      pretend()
      await going
      await new Promise((ok) => setTimeout(ok, 60))
      expect(job(), String(ms)).toBe(theirs)
      expect(S().past, String(ms)).toEqual([])
      expect(A(), String(ms)).toMatchObject({ said: [], title: '' })
      expect(A().busy, String(ms)).toBeUndefined()
    }
  })
  it('can ask again when they are back, even as the same person', async () => {
    Object.assign(pace, { thinks: 60 })
    useAi.setState({ draft: { words: 'Put a double socket in the kitchen', pics: [] } })
    void chat.send()
    await until(() => A().busy === 'thinking', 'it to begin')
    pretend(shutServer())
    made = madeAccount('creator')
    await be(made.me, 'boss')
    open(buildDemo())
    Object.assign(pace, { thinks: 0 })
    expect(chat.atWork()).toBe(false)
    expect(await say('Make a note that the loft is boarded')).toContain('I have put it down')
  })
  it('is not told of what they can have as if it were for the next one', async () => {
    const { lookForAi } = await import('./ask')
    // asked over a poor line, and answered once somebody else is there
    const { ask: soon, ...rest } = openServer(made.tables, made.files, made.me)
    pretend({ ...rest, ask: async (...a: Parameters<typeof soon>) => new Promise((ok) => setTimeout(() => ok(soon(...a)), 20)) as ReturnType<typeof soon> })
    const answer = lookForAi()
    pretend(shutServer())
    useAi.setState(useAi.getInitialState(), true)
    pretend()
    expect(await answer).toBeUndefined()
    expect(A().can).toBeUndefined()
  })
  it('has nothing done by itself to what is the creator’s own', async () => {
    const { AI_TASKS } = await import('./tries')
    const asIs = async () => [S().project, S().index, S().bin, A().said, made.tables.ai_said.length]
    const all = async () => {
      const was = await asIs()
      const how = await Promise.all(AI_TASKS.map((t) => t.run!().then(() => `${t.id} was done`, (e: Error) => e.message)))
      expect(new Set(how)).toEqual(new Set(['The one who does that is not there.']))
      expect(await asIs()).toEqual(was)
    }
    // somebody made up, but not one of those that it is for
    await be(made.tables.profiles.find((p) => p.name === 'Jo Marsh')!.id, 'free')
    await all()
    // one of them, with what is the creator's still there
    await be(made.me, 'boss')
    vi.stubGlobal('document', { ...document, documentElement: { ...document.documentElement, dataset: {} } })
    await table.back()
    await all()
    // and what is theirs put by, with the creator still there
    useAccount.setState({ me: { ...useAccount.getState().me!, madeUp: undefined } })
    table = await stepAside()
    await all()
  })
  it('leaves nothing behind on the device', async () => {
    chat.pick({ model: 'claude-haiku-5-5' })
    await say('Make a note that the loft is boarded')
    expect([...small.keys()].filter((k) => /ai-(pick|chat|now)|ai:/.test(k))).toEqual([])
  })
})

describe('who it is there for', () => {
  it('is whoever is being tried out and may have it, and nobody in a demo', async () => {
    expect(canAsk()).toBe(true)
    // the same person in one of the demos, where there is nobody to answer
    await be(made.me)
    expect(canAsk()).toBe(false)
    const jo = made.tables.profiles.find((p) => p.name === 'Jo Marsh')!.id
    await be(jo)
    expect(canAsk()).toBe(false)
    // another company has it once it has been switched on for them: it is asked as they come in, with nothing pressed
    await be(jo, 'free')
    await until(() => A().can, 'what they can have')
    expect(canAsk()).toBe(false)
    made.tables.ai_settings[0].engineers = true
    await be(jo, 'free')
    await until(() => A().can?.may, 'what they can have')
    expect(canAsk()).toBe(true)
  })
  it('says so where it is not, in the words of the real one', async () => {
    await be(made.tables.profiles.find((p) => p.name === 'Jo Marsh')!.id, 'free')
    useAi.setState({ draft: { words: 'Make a note that the loft is boarded', pics: [] } })
    await chat.send()
    expect(A().trouble).toBe('The AI has not been switched on for you.')
    // what they wrote is still there
    expect(A().draft.words).toBe('Make a note that the loft is boarded')
    // and so it is with nothing left to pay for it with
    made.tables.ai_settings[0].engineers = true
    await chat.send()
    expect(A().trouble).toBe('The AI is paid for as it is used, so it needs a card. Add one on the Account page.')
    expect(job().notebook ?? []).toEqual([])
  })
})
