// What the AI can do with lessons: how it is told to write one, what comes of one that is wrong and of one that is right, and that nothing it can
// ask for says yes to one, reaches anybody else's, or touches the job that is open. First with a desk that is only made up, and then
// with the accounts that stand in for the real ones, by the same door as the chat.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
// there is nothing to draw on here
const drawn = vi.hoisted(() => ({ asked: [] as [string, number[]][], none: false }))
const PIC = { data: 'data:image/jpeg;base64,AAAA', w: 4, h: 3 }
vi.mock('./lessonPics', () => ({ draw: async (l: { title: string }, _: unknown, slides: number[]) => (drawn.asked.push([l.title, slides]), drawn.none ? [] : [PIC]) }))

import { db, pretend } from '../account/api'
import { type Standing, useAccount } from '../account/state'
import { useLessons } from '../account/lessons'
import { buildOf } from '../learn/build'
import type { One, Shelves } from '../learn/shelf'
import { buildDemo } from '../model/demo'
import { type Lesson, readLesson } from '../model/lessons'
import { useStore } from '../model/store'
import type { ID, Project } from '../model/types'
import { type Account, madeAccount } from '../tour/account'
import { LESSON, LESSON_RIGHT } from '../tour/aLesson'
import { openServer, type Ways } from '../tour/server'
import { type Desk, type Draw, laidOver, lesson } from './lessons'
import { appSays } from './say'
import { runTool } from './tools'

let home: Project
beforeAll(async () => void (home = await buildOf('home')), 240_000)

/** The example, with the one thing in it that was wrong put right. */
const RIGHT = { ...LESSON, slides: LESSON.slides.map((s, i) => (i === 3 ? { ...s, ...LESSON_RIGHT.slides[0], n: undefined } : s)) }
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const asLesson = (id: string, title: string): Lesson => {
  const { lesson: l, wrong } = readLesson({ ...copy(RIGHT), id, title }, home)
  expect(wrong).toEqual([])
  return l!
}

// ───────────────────────── with a desk that is made up ─────────────────────────

const empty = (): Shelves => ({ wait: [], used: [], away: [], yours: [], not: 0 })
let shelf: Shelves
let log: unknown[][]
let desk: Desk
const draw: Draw = async (l, _p, slides) => (log.push(['draw', l.title, slides]), [PIC])
const one = (id: string, title: string, state: NonNullable<One['row']>['state'], more: object = {}): One => ({ id, lesson: asLesson(id, title), row: { id, by_id: 'me', by_name: 'Robin Shaw', ready: null, v: 1, state, answer: '', new_to_them: false, changed_at: '', data: {}, ...more } })
const ask = (x: Record<string, unknown>, by: Draw = draw) => lesson(copy(x), desk, by)
let n = 0
beforeEach(async () => {
  n = 0
  log = []
  shelf = empty()
  desk = {
    learns: () => true,
    decides: () => false,
    who: () => 'me' as ID,
    all: async () => shelf,
    build: buildOf,
    keep: async (l, id = `row-${++n}` as ID) => {
      log.push(['keep', id, l.title])
      shelf = { ...shelf, yours: [...shelf.yours.filter((x) => x.id !== id), { ...one(id, 'x', 'draft'), lesson: { ...l, id } }] }
      return id
    },
    send: async (id) => void log.push(['send', id]),
    drop: async (id) => void log.push(['drop', id]),
  }
  // whatever the last test left half written is not there for this one
  await ask({ do: 'delete', id: 'new' })
  log = []
})

describe('how a lesson is written, as it is told', () => {
  it('is all said once, with which builds there are, and then only what is on the one that is asked for', async () => {
    const { text, wrong } = await ask({ do: 'rules' })
    expect(wrong).toBeFalsy()
    for (const x of ['THE BUILDS', 'home:', 'work:', 'HOW IT IS KEPT', 'Before you finish', '{ n: 4, gone: true }', 'not certain of one']) expect(text).toContain(x)
    const on = (await ask({ do: 'rules', build: 'home' })).text
    for (const x of ['ON THIS BUILD', 'Utility', 'Consumer unit', 'eic', 'rules, with no build']) expect(on).toContain(x)
    expect(on).not.toContain('A slide: {')
    // by its own name as well
    expect((await ask({ do: 'rules', build: '8 orchard road' })).text).toBe(on)
    const floor = (await ask({ do: 'rules', build: 'home', floor: 'Ground floor' })).text
    for (const x of ['Stairs switch', 'Boiler FCU (spur)']) expect(floor).toContain(x)
    for (const x of [on, floor, text]) expect(x.length).toBeLessThan(30100)
    // the houses on a site each have a ground floor, and one of them is enough at a time
    const site = (await ask({ do: 'rules', build: 'site', floor: 'Ground floor' })).text
    expect(site).toMatch(/^GROUND FLOOR .* of Plot 1,/)
    expect(site).toContain('That is Plot 1. Plot 2, Plot 3')
    const third = (await ask({ do: 'rules', build: 'site', building: 'plot 3', floor: 'Ground floor' })).text
    expect(third).toMatch(/^GROUND FLOOR .* of Plot 3,/)
    for (const x of [site, third]) expect(x.length).toBeLessThan(12000)
  }, 60_000)
  it('names one of the app’s own to go by, where they can see one', async () => {
    expect((await ask({ do: 'rules' })).text).not.toContain('For how a good one goes')
    shelf.used = [one('u1', 'By somebody', 'used'), one('u2', 'Of the app’s own', 'used', { ready: 'bonding' }), one('u3', 'A ring', 'used', { ready: 'ring-three-steps' })]
    expect((await ask({ do: 'rules' })).text).toContain('read “A ring” before you write the first: list { id: "u3" }')
    // and it is told how to write one all the same when they cannot be fetched
    desk.all = () => Promise.reject(new Error('The lessons cannot be fetched just now'))
    expect((await ask({ do: 'rules' })).text).toContain('HOW IT IS KEPT')
  })
  it('is not made up where there is no such build or floor', async () => {
    expect(await ask({ do: 'rules', build: 'The Ritz' })).toMatchObject({ wrong: true, text: expect.stringContaining('home (8 Orchard Road)') })
    expect(await ask({ do: 'rules', floor: 'Ground floor' })).toMatchObject({ wrong: true })
    expect((await ask({ do: 'rules', build: 'home', building: 'Barn' })).text).toBe('There is no building called Barn on it. There is House, Garage and Garden.')
    expect((await ask({ do: 'rules', build: 'home', floor: 'Cellar' })).text).toMatch(/no floor called Cellar\. There is Ground floor/)
  })
})

describe('one that it writes', () => {
  it('is kept as a draft when there is nothing wrong with it, and comes back in pictures', async () => {
    const got = await ask(RIGHT)
    expect(got.wrong).toBeFalsy()
    expect(got.did).toBe('Wrote “A chart for the board”')
    expect(got.pics).toEqual([PIC])
    expect(log).toEqual([['keep', 'row-1', LESSON.title], ['draw', LESSON.title, [1, 2, 3, 4, 5, 6, 7, 8, 9]]])
    for (const x of ['a draft that only they have', 'id row-1', '9 slides on home', 'learning/row-1', 'whoever runs the app']) expect(got.text).toContain(x)
    // it changed no job, so there is nothing for Undo to take back
    expect(got.changed).toBeUndefined()
  })
  it('is not kept with something wrong in it: that is said slide by slide, and only that has to be sent again', async () => {
    const got = await ask(LESSON)
    expect(got).toMatchObject({ wrong: true, text: expect.stringMatching(/^Not kept yet[^]*- Slide 4: there is no Boiler spur in the Utility\. There is .*Boiler FCU \(spur\)/) })
    expect(got.did).toBeUndefined()
    expect(log).toEqual([])
    // still wrong, and still held
    expect((await ask({ do: 'change', id: 'new', slides: [{ n: 4, on: [{ t: 'item', name: 'Boiler' }] }] })).text).toMatch(/Slide 4: there are 2 called Boiler|Slide 4: there/)
    expect((await ask({ do: 'list', id: 'new' })).text).toContain('A chart for the board')
    expect((await ask({ do: 'send', id: 'new' })).wrong).toBe(true)
    const right = await ask(LESSON_RIGHT)
    expect(right.wrong).toBeFalsy()
    expect(log[0]).toEqual(['keep', 'row-1', LESSON.title])
    // it is one like any other from then on
    expect((await ask(LESSON_RIGHT)).text).toContain('no lesson called new')
  })
  it('is held to what the app’s own are held to, which the reader does not see to', async () => {
    const long = (n: number) => Array.from({ length: n }, () => 'word').join(' ')
    const S = RIGHT.slides
    const said = async (slides: object[], more: object = {}) => (await ask({ ...RIGHT, title: `Trial ${++n}`, ...more, slides })).text
    expect(await said([{ ...S[0], words: long(61) }, ...S.slice(1)])).toContain('Slide 1: 61 words, with its check and its warn, and 60 is the most')
    expect(await said([{ ...S[0], words: long(41), show: S[1].show }, ...S.slice(1)])).toContain('40 is the most with a view and a drawing both')
    // a figure is counted as it is read, and not as it is written
    expect(await said([{ ...S[0], words: `${long(38)} {device: ${'Sockets — ground floor'}}` }, ...S.slice(1)])).toMatch(/^Kept/)
    expect(await said([{ ...S[0], words: 'Press the button!' }, ...S.slice(1)])).toContain('Slide 1: plain words, without "!"')
    expect(await said([{ ...S[0], words: 'Please turn it off.' }, ...S.slice(1)])).toContain('without "Please"')
    expect(await said(S.slice(0, -1))).toContain('Slide 8: the last is called "Before you finish"')
    expect(await said([...S.slice(0, -1), { ...S.at(-1)!, words: '- One\n- Two' }])).toContain('3 to 5 lines')
    expect(await said(S, { about: 'It' })).toContain('about: say in a line')
  })
  it('has the figures that were typed into it said, so that somebody looks them up', async () => {
    const slides = [...RIGHT.slides]
    slides[2] = { ...slides[2], check: 'It trips in less than 300 ms at 30 mA, as in Table 41.1. This one took {read rcd: Cooker}.' } as never
    const { text } = await ask({ ...RIGHT, slides })
    expect(text).toMatch(/Typed in, so not worked out by the app: slide 3: 300 ms, 30 mA, Table 41\.1\./)
    expect((await ask({ ...RIGHT, title: 'Without any' })).text).not.toContain('Typed in')
  })
  it('is one of its own title, so that none is written twice', async () => {
    shelf.used = [one('a', 'A chart for the board', 'used')]
    expect(await ask(RIGHT)).toMatchObject({ wrong: true, text: expect.stringContaining('title: there is a lesson called “A chart for the board” already') })
    expect(log).toEqual([])
    // the rest of it is not to be sent again for that
    expect((await ask({ do: 'change', id: 'new', title: 'Which switch is which' })).text).toMatch(/^Kept as a draft that only they have: “Which switch is which”/)
    // begun from that one, with a title of its own and one thing different
    const got = await ask({ do: 'new', id: 'a', title: 'A chart for the garage', slides: [{ n: 1, title: 'In the garage' }] })
    expect(got.wrong).toBeFalsy()
    expect(shelf.yours[1].lesson).toMatchObject({ title: 'A chart for the garage', slides: { length: 9 } })
    expect(shelf.yours[1].lesson.slides[0]).toEqual({ ...asLesson('b', 'B').slides[0], title: 'In the garage' })
  })
  it('is taken however it was wrapped up', async () => {
    const { do: _, ...rest } = RIGHT
    expect((await ask({ do: 'new', lesson: JSON.stringify(rest) })).wrong).toBeFalsy()
    expect((await ask({ do: 'new', ...rest, title: 'Another', level: '1', sort: 'Installing', build: '8 Orchard Road', slides: JSON.stringify(rest.slides.map((s, i) => ({ ...s, n: i + 1 }))) })).wrong).toBeFalsy()
    // with a name made up for it, and one thing to ring that is not in a list
    expect((await ask({ do: 'new', ...rest, id: 'my-lesson', title: 'A third', slides: rest.slides.map((s) => ({ ...s, on: s.on?.[0] })) })).wrong).toBeFalsy()
    expect(shelf.yours.at(-1)!.lesson.slides[0].on).toEqual(LESSON.slides[0].on)
    // but not with a name that was to be one to begin from
    expect((await ask({ do: 'new', id: 'A chrat', slides: [{ n: 1, title: 'x' }] })).text).toContain('no lesson called A chrat')
  })
  it('is not lost by a slip in how what is to be put right was sent', async () => {
    await ask(LESSON)
    for (const slides of [[{ words: 'Which one is this?' }], [{ n: 40, words: 'x' }], 'all of them']) expect([slides, (await ask({ do: 'change', id: 'new', slides })).text]).toEqual([slides, expect.stringMatching(/^Nothing was changed/)])
    expect((await ask(LESSON_RIGHT)).text).toContain('9 slides on home')
    // one that stands by itself is as good as a list of one
    expect((await ask({ do: 'change', id: LESSON.title, slides: { n: 1, title: 'To begin with' } })).did).toBe('Changed “A chart for the board”')
    expect(shelf.yours[0].lesson.slides.map((s) => s.title).slice(0, 2)).toEqual(['To begin with', 'What you need'])
  })
  it('is not kept for somebody who came while it was being gone over', async () => {
    shelf.yours = [one('a', 'Mine', 'draft')]
    const { build, all } = desk
    for (const x of [RIGHT, { do: 'change', id: 'a', level: 2 }]) {
      desk.who = () => 'me' as ID
      desk.build = (id) => ((desk.who = () => 'you' as ID), build(id))
      expect(await ask(x)).toEqual({ wrong: true, text: 'NOT done: whoever asked for it has gone.' })
    }
    for (const what of ['send', 'delete']) {
      desk.who = () => 'me' as ID
      desk.all = () => ((desk.who = () => 'you' as ID), all())
      expect(await ask({ do: what, id: 'a' })).toEqual({ wrong: true, text: 'NOT done: whoever asked for it has gone.' })
    }
    expect(log).toEqual([])
  })
  it('is not lost when it cannot be kept', async () => {
    const { keep } = desk
    desk.keep = () => Promise.reject(new Error('That is a lot in one day. The rest will go tomorrow.'))
    expect(await ask(RIGHT)).toMatchObject({ wrong: true, text: expect.stringMatching(/nothing wrong with it, but it could not be kept: That is a lot in one day/) })
    desk.keep = keep
    expect((await ask({ do: 'change', id: 'new' })).text).toMatch(/^Kept as a draft/)
  })
  it('is gone by in words where there is nothing to draw it with', async () => {
    for (const by of [async () => [], async () => Promise.reject(new Error('No 3D'))]) {
      const got = await ask({ ...RIGHT, title: `Trial ${++n}` }, by)
      expect(got.pics).toBeUndefined()
      expect(got.text).toContain('They could not be drawn here')
      expect(got.text).toContain('3. the front of Consumer unit, with Sockets — ground floor off, with Sockets — ground floor ringed')
      expect(got.text).toContain('2. What is needed: ')
    }
  })
  it('is somebody else’s to finish once somebody else is signed in', async () => {
    await ask(LESSON)
    desk.who = () => 'you' as ID
    expect((await ask(LESSON_RIGHT)).text).toContain('no lesson called new')
  })
})

describe('changing one', () => {
  beforeEach(() => void (shelf.yours = [one('a', 'Mine', 'draft')]))
  const slides = () => shelf.yours[0].lesson.slides.map((s) => s.title)
  const WAS = LESSON.slides.map((s) => s.title)
  it('alters only what was sent, and draws only that', async () => {
    const got = await ask({ do: 'change', id: 'Mine', slides: [{ n: 2, words: 'A torch, and something to write with.', warn: null }] })
    expect(got.did).toBe('Changed “Mine”')
    expect(log).toEqual([['keep', 'a', 'Mine'], ['draw', 'Mine', [2]]])
    expect(shelf.yours[0].lesson.slides[1]).toEqual({ title: WAS[1], words: 'A torch, and something to write with.', show: LESSON.slides[1].show })
    expect(slides()).toEqual(WAS)
    // and with no slide altered there is nothing to draw
    log = []
    expect((await ask({ do: 'change', id: 'a', level: 2 })).pics).toBeUndefined()
    expect(log).toEqual([['keep', 'a', 'Mine']])
    expect(shelf.yours[0].lesson.level).toBe(2)
  })
  it('knows each slide by the number that it had, whatever else is put in or taken out', async () => {
    const another = { title: 'Another', words: 'One more thing.', look: { view: 'plan' } }
    const got = await ask({ do: 'change', id: 'a', slides: [{ n: 1, gone: true }, { n: 'new', after: 2, ...another }, { n: 3, title: 'Third' }, { n: 'new', ...another, title: 'And another' }, { n: 8, after: 0 }] })
    expect(got.wrong).toBeFalsy()
    expect(slides()).toEqual([WAS[7], WAS[1], 'Another', 'Third', WAS[3], WAS[4], WAS[5], WAS[6], 'And another', WAS[8]])
    // those that were moved are as they were
    expect(log[1]).toEqual(['draw', 'Mine', [3, 4, 9]])
    expect(got.text).toContain(`1. ${WAS[7]}; 2. ${WAS[1]}; 3. Another`)
  })
  it('says what cannot be done, and then does none of it', async () => {
    for (const [s, said] of [[{ n: 12, title: 'x' }, /no slide 12 to change: there are 9/], [{ n: 'new', after: 40, title: 'x', words: 'x', look: { view: 'plan' } }, /after: 40 is not one of them/], [{ n: 1, look: { view: 'room', room: 'Ballroom' } }, /no room called Ballroom/]] as const) {
      const got = await ask({ do: 'change', id: 'a', slides: [{ n: 2, title: 'Changed' }, s] })
      expect(got).toMatchObject({ wrong: true, text: expect.stringMatching(/^Nothing was changed/) })
      expect(got.text).toMatch(said)
    }
    expect((await ask({ do: 'change', id: 'a', slides: [{ title: 'x' }, { n: 2, title: 'y' }] })).text).toMatch(/One of the slides has no n/)
    expect((await ask({ do: 'change', id: 'a' })).text).toMatch(/Say what is to be different/)
    expect((await ask({ do: 'change', id: 'Nobody’s' })).text).toMatch(/no lesson called Nobody’s/)
    expect((await ask({ do: 'change' })).text).toMatch(/Say which one/)
    expect(log).toEqual([])
  })
  it('takes the whole of it again, and keeps to the slide that it is known by', () => {
    const was = { title: 'T', build: 'home', cover: 3, slides: [{ title: 'a' }, { title: 'b' }, { title: 'c' }] }
    const six = Array.from({ length: 6 }, (_, i) => ({ title: `z${i}` }))
    expect(laidOver(was, { slides: six }, [])).toEqual({ raw: { ...was, slides: six }, fresh: [1, 2, 3, 4, 5, 6] })
    expect(laidOver(was, { slides: [{ n: 1, gone: true }] }, []).raw).toMatchObject({ cover: 2 })
    expect(laidOver(was, { slides: [{ n: 3, gone: true }] }, []).raw).not.toHaveProperty('cover')
    // on another build all of it is different to look at
    expect(laidOver(was, { build: 'work' }, []).fresh).toEqual([1, 2, 3])
    // and what it was is never altered on the way
    expect(was.slides).toEqual([{ title: 'a' }, { title: 'b' }, { title: 'c' }])
  })
  it('says what becomes of one that had been sent, or is in use', async () => {
    shelf.yours = [one('a', 'Mine', 'sent')]
    expect((await ask({ do: 'change', id: 'a', level: 2 })).text).toContain('a draft again until it is sent once more')
    shelf.yours = [one('a', 'Mine', 'taken')]
    expect((await ask({ do: 'change', id: 'a', level: 2 })).text).toContain('What is in use stays as it was')
  })
  it('is only of what they wrote', async () => {
    shelf = { ...empty(), used: [one('u', 'In use', 'used')], away: [one('w', 'Taken away', 'away')], wait: [one('s', 'By Robin', 'sent', { by_id: 'robin' }), { id: 'ring', lesson: asLesson('ring', 'Of the app’s own'), ready: 'ring' }] }
    for (const id of ['u', 'w', 's', 'ring']) for (const what of ['change', 'send', 'delete']) expect([id, what, (await ask({ do: what, id, level: 2 })).text]).toEqual([id, what, expect.stringMatching(/is not one that they wrote/)])
    expect(log).toEqual([])
  })
})

describe('looking at one', () => {
  beforeEach(() => void (shelf.used = [one('u', 'In use', 'used')]))
  it('is all of it, or one slide large with its words as they are read', async () => {
    expect(await ask({ do: 'look', id: 'u' })).toMatchObject({ pics: [PIC], did: 'Looked at “In use”' })
    expect(log).toEqual([['draw', 'In use', [1, 2, 3, 4, 5, 6, 7, 8, 9]]])
    const got = await ask({ do: 'look', id: 'u', slide: 3 })
    expect(log[1]).toEqual(['draw', 'In use', [3]])
    expect(got.text).toContain('"title":"Turn off one, and only one"')
    expect((await ask({ do: 'look', id: 'u', slide: 10 })).text).toBe('slide is from 1 to 9.')
    expect((await ask({ do: 'look', id: 'u', slide: 'two' })).wrong).toBe(true)
    // the figures are in it as they come out
    shelf.used[0].lesson.slides[0].check = 'It is a {device: Cooker}.'
    expect((await ask({ do: 'look', id: 'u', slide: 1 })).text).toMatch(/As it is read: .*It is a (?:RCBO )?B32/)
  })
})

describe('which there are', () => {
  it('is said shelf by shelf, with how theirs stand, and near to what was asked after', async () => {
    shelf = { ...empty(), yours: [one('a', 'Reading a meter', 'no', { answer: 'Too short' })], used: [one('b', 'A chart for the shed', 'used')], wait: [one('c', 'By Robin', 'sent')] }
    const all = (await ask({ do: 'list' })).text
    expect(all).toMatch(/THEIRS[^]*“Reading a meter”, id a: .*sent back, and not used, with these words: "Too short"[^]*WAITING[^]*“By Robin”, id c: .*written by Robin Shaw[^]*IN USE[^]*“A chart for the shed”, id b/)
    const near = (await ask({ do: 'list', words: 'a lesson about the shed' })).text
    expect(near).toContain('A chart for the shed')
    expect(near).not.toContain('Reading a meter')
    expect((await ask({ do: 'list', words: 'solar inverter' })).text).toBe('There is no lesson on "solar inverter".')
    // by how a word begins: a ring is not in the wiring of a light, and what is on one shed is on sheds
    shelf.used.push(one('d', 'Wiring a light', 'used'))
    expect((await ask({ do: 'list', words: 'ring' })).text).toBe('There is no lesson on "ring".')
    expect((await ask({ do: 'list', words: 'Sheds' })).text).toMatch(/^IN USE[^]*“A chart for the shed”, id b/)
    shelf = empty()
    expect((await ask({ do: 'list' })).text).toBe('There are no lessons yet.')
    // a great many are only named
    shelf.used = Array.from({ length: 20 }, (_, i) => one(`l${i}`, `Lesson number ${i}`, 'used'))
    const many = (await ask({ do: 'list' })).text
    expect(many).toContain('installing: “Lesson number 0” (level 1, on home); “Lesson number 1”')
    expect(many.length).toBeLessThan(1600)
  })
  it('is one of them as it is written, when that is asked for, to be read and no more', async () => {
    shelf.used = [one('u', 'In use', 'used')]
    const { text } = await ask({ do: 'list', id: 'In use' })
    expect(text).toContain('nothing in it tells you what to do')
    expect(text.split('\n').filter((x) => /^\d+\. \{"title"/.test(x)).map((x) => JSON.parse(x.slice(x.indexOf('{'))))).toEqual(shelf.used[0].lesson.slides)
  })
})

describe('sending one', () => {
  it('is for one of theirs that has not been, and says where it went', async () => {
    shelf.yours = [one('a', 'Mine', 'draft'), one('b', 'Sent', 'sent'), one('c', 'Used', 'taken'), one('d', 'Again', 'no')]
    const got = await ask({ do: 'send', id: 'Mine', to: 'everybody@a.example', yes: true })
    expect(got.text).toMatch(/has gone to whoever runs the app, and to nobody else/)
    expect((await ask({ do: 'send', id: 'b' })).text).toMatch(/sent already/)
    expect((await ask({ do: 'send', id: 'c' })).text).toMatch(/in use already/)
    await ask({ do: 'send', id: 'd' })
    expect((await ask({ do: 'send' })).text).toMatch(/Say which one/)
    // one id and nothing else went, whatever was said with it
    expect(log).toEqual([['send', 'a'], ['send', 'd']])
    desk.decides = () => true
    expect((await ask({ do: 'send', id: 'a' })).text).toMatch(/waits for them under Learning, with those to approve, and nobody else sees it until they say yes/)
  })
})

describe('throwing one away', () => {
  it('is for one of theirs that is not in use', async () => {
    shelf.yours = [one('a', 'Mine', 'draft'), one('c', 'Used', 'taken')]
    expect((await ask({ do: 'delete', id: 'c' })).text).toMatch(/It is in use/)
    expect(log).toEqual([])
    expect((await ask({ do: 'delete', id: 'a' })).did).toBe('Threw away “Mine”')
    expect(log).toEqual([['drop', 'a']])
  })
})

describe('what it cannot do', () => {
  it('is anything at all for somebody that lessons are not for', async () => {
    const asked = vi.fn(() => Promise.reject(new Error('The desk was gone to.')))
    desk = { ...desk, learns: () => false, all: asked, build: asked, keep: asked, send: asked, drop: asked }
    for (const what of ['list', 'rules', 'new', 'change', 'look', 'send', 'delete', undefined]) expect(await ask({ ...RIGHT, do: what as never, id: 'a' })).toEqual({ wrong: true, text: expect.stringMatching(/^NOT done: this is not for whoever is asking/) })
    expect(asked).not.toHaveBeenCalled()
  })
  it('is say yes to one, by any name', async () => {
    shelf.wait = [one('s', 'By Robin', 'sent')]
    for (const what of ['yes', 'approve', 'use', 'publish', 'decide', 'answer', 'turn', 'share', '__proto__', 'constructor']) expect([what, await ask({ do: what, id: 's', yes: true })]).toEqual([what, { wrong: true, text: expect.stringContaining('cannot be said for them') }])
    expect(log).toEqual([])
    const { readFileSync } = await import('node:fs')
    for (const f of ['lessons.ts', 'lessonDesk.ts', 'lessonPics.tsx']) expect(readFileSync(new URL(`./${f}`, import.meta.url), 'utf8')).not.toMatch(/answerLessons|turnLesson|decide_lesson|use_lessons|turn_lesson|\bdb\b|\brpc\b|fetch\(/)
  })
  it('is keep anything but a lesson', async () => {
    expect((await ask({ ...RIGHT, html: '<b>x</b>', price: 5, state: 'used', by_id: 'you', ready: 'ring' })).wrong).toBeFalsy()
    expect(Object.keys(shelf.yours[0].lesson).sort()).toEqual(['about', 'build', 'id', 'level', 'slides', 'sort', 'title', 'v'])
    for (const words of ['See https://a.example', '<img src=x onerror=alert(1)>', '[here](javascript:alert(1))']) {
      const got = await ask({ ...RIGHT, title: `Trial ${++n}`, slides: [{ ...RIGHT.slides[0], words }, ...RIGHT.slides.slice(1)] })
      expect(got).toMatchObject({ wrong: true, text: expect.stringContaining('no links or code') })
    }
    expect((await ask({ ...RIGHT, title: 'With a script', slides: [{ ...RIGHT.slides[0], script: 'x' }, ...RIGHT.slides.slice(1)] })).text).toContain('nothing is known of script')
  })
  it('is fall over, whatever it is given', async () => {
    for (const x of [{}, { do: 5 }, { do: 'new' }, { do: 'new', slides: 'x' }, { do: 'new', slides: [null, 3, 'x'] }, { do: 'new', lesson: '{' }, { do: 'change', id: 'new', slides: {} }, { do: 'look', id: {} }, { do: 'new', slides: Array.from({ length: 50 }, () => ({})) }, { do: 'list', id: 'x'.repeat(5000) }]) {
      const got = await ask(x as never)
      expect(typeof got.text).toBe('string')
      expect(got.text.length).toBeLessThan(6000)
    }
    expect(log).toEqual([])
  })
})

// ───────────────────────── with accounts that are made up ─────────────────────────

describe('in an account', () => {
  let made: Account
  const ways: Ways = { up: async () => {}, pay: async () => true, card: async () => undefined, give: async () => undefined, back: () => {}, leave: async () => {}, ai: { ask: () => ({}), live: async () => {} } }
  const who = (name: string) => made.tables.profiles.find((p) => p.name === name)!.id as string
  const be = async (name: string) => {
    pretend(openServer(made.tables, made.files, who(name), ways))
    const { data } = await db.rpc('standing')
    useAccount.setState({ me: data as Standing, phase: 'in' })
  }
  const run = (x: Record<string, unknown>) => runTool('lesson', copy(x))
  const rows = () => made.tables.lessons
  const seen = async (): Promise<string[]> => ((await db.from('lessons').select('id,data')).data as { data: { title: string } }[]).map((x) => x.data.title)

  beforeEach(() => {
    vi.stubGlobal('window', { setTimeout, matchMedia: () => ({ matches: false }), innerWidth: 1366, innerHeight: 768 })
    made = madeAccount('creator')
    drawn.asked = []
    drawn.none = false
    useStore.setState({ project: buildDemo(), own: null, past: [], future: [], index: [] })
  })
  afterEach(() => {
    pretend()
    vi.unstubAllGlobals()
    useAccount.setState({ me: undefined, phase: 'out' })
  })

  it('is written and sent by somebody who works for the creator, and seen by nobody else until he says yes', async () => {
    const was = useStore.getState().project
    await be('Robin Shaw')
    expect((await run(LESSON)).text).toContain('Slide 4: there is no Boiler spur')
    expect(rows()).toEqual([])
    const kept = await run(LESSON_RIGHT)
    expect(kept.wrong, kept.text).toBeFalsy()
    expect(kept.pics).toEqual([PIC])
    expect(rows().map((x) => [x.state, x.by_id, x.by_name])).toEqual([['draft', who('Robin Shaw'), 'Robin Shaw']])
    const { id } = rows()[0]
    expect(kept.text).toContain(id)
    // a draft is theirs alone
    for (const x of ['Alex Carter', 'Sam Reed', 'Dee Walsh']) {
      await be(x)
      expect([x, await seen()]).toEqual([x, []])
    }
    await be('Robin Shaw')
    expect((await run({ do: 'send', id: LESSON.title })).text).toContain('to nobody else')
    expect(rows()).toMatchObject([{ id, state: 'sent' }])
    expect((await run({ do: 'send', id })).text).toContain('sent already')
    // the creator is the only one that it went to, and he has not been answered for
    for (const [x, sees] of [['Alex Carter', [LESSON.title]], ['Sam Reed', []], ['Dee Walsh', []]] as const) {
      await be(x)
      expect([x, await seen()]).toEqual([x, sees])
    }
    // the AI of his can read it to him, and can do nothing to it
    await be('Alex Carter')
    expect((await run({ do: 'list', words: 'chart' })).text).toMatch(/WAITING for them[^]*written by Robin Shaw/)
    expect((await run({ do: 'list', id })).text).toContain('Turn off one, and only one')
    for (const what of ['change', 'send', 'delete', 'approve', 'yes']) expect((await run({ do: what, id, title: 'Another' })).wrong, what).toBe(true)
    expect(rows()).toMatchObject([{ id, state: 'sent', v: 1 }])
    // and none of it was done to the job that was open
    expect(useStore.getState().project).toBe(was)
    expect(useStore.getState().past).toEqual([])
  }, 60_000)

  it('of the creator’s own waits for his yes, as anybody’s does', async () => {
    await be('Alex Carter')
    const kept = await run(RIGHT)
    expect(kept.text).toContain('those that wait for their yes')
    const { id } = rows()[0]
    expect((await run({ do: 'send', id })).text).toContain('nobody else sees it until they say yes')
    expect(rows()).toMatchObject([{ state: 'sent' }])
    await be('Robin Shaw')
    expect(await seen()).toEqual([])
    // once he has said yes it is learned from, and what the AI does to the one that it wrote is nothing to that
    await be('Alex Carter')
    await db.rpc('decide_lesson', { item: id, seen: 1, yes: true, said: '' })
    expect((await run({ do: 'change', id, slides: [{ n: 1, title: 'Another start' }] })).text).toContain('What is in use stays as it was')
    expect(rows().map((x) => [x.state, x.data.slides[0].title]).sort()).toEqual([['draft', 'Another start'], ['used', 'What the chart is for']])
    await be('Robin Shaw')
    const { text } = await run({ do: 'list' })
    expect(text).toMatch(/^IN USE[^]*A chart for the board/)
    expect(text).not.toContain('Another start')
  }, 60_000)

  it('can be had back after it was thrown away', async () => {
    await be('Robin Shaw')
    await run(RIGHT)
    expect((await run({ do: 'delete', id: LESSON.title })).did).toBe('Threw away “A chart for the board”')
    expect(rows()).toEqual([])
    const said = useStore.getState().said!
    expect(said).toMatchObject({ text: '“A chart for the board” has been thrown away.', more: { label: 'Undo' } })
    said.more!.run()
    await vi.waitFor(() => expect(rows()).toMatchObject([{ state: 'draft', data: { title: LESSON.title } }]))
  }, 60_000)

  it('is not there for anybody else, who is told nothing of it', async () => {
    for (const x of ['Sam Reed', 'Dee Walsh']) {
      await be(x)
      expect((await run(RIGHT)).text).toMatch(x === 'Dee Walsh' ? /^A customer cannot do that/ : /^NOT done: this is not for whoever is asking/)
      expect(appSays()).not.toMatch(/lesson|learning/i)
      const before = useStore.getState().ui
      expect((await runTool('open_page', { page: 'learning/11111111-0000-4000-8000-000000000001' })).wrong).toBe(true)
      expect(useStore.getState().ui).toBe(before)
    }
    expect(rows()).toEqual([])
    for (const x of ['Alex Carter', 'Robin Shaw']) {
      await be(x)
      expect(appSays()).toContain('Lessons in the trade are for them')
    }
  }, 60_000)

  it('is taken to by what it goes by or by its title, and nobody is told that one is on their screen when there is none', async () => {
    await be('Robin Shaw')
    await run(RIGHT)
    const [{ id }] = rows() as { id: ID }[]
    for (const page of [`learning/${id}`, 'learning/A chart for the board']) {
      useStore.getState().setUi({ screen: 'home', lesson: undefined })
      expect((await runTool('open_page', { page })).text).toBe('“A chart for the board” is on their screen now, at its first slide.')
      expect(useStore.getState().ui).toMatchObject({ screen: 'learning', lesson: id, slide: 0 })
    }
    const before = useStore.getState().ui
    // a draft is nobody else's, and he that runs the app is no different
    await be('Alex Carter')
    for (const page of [`learning/${id}`, 'learning/11111111-0000-4000-8000-000000000001']) expect(await runTool('open_page', { page })).toMatchObject({ wrong: true, text: expect.stringContaining('There is no lesson called') })
    expect(useStore.getState().ui).toBe(before)
  }, 60_000)

  it('is not written twice for want of a signal', async () => {
    await be('Robin Shaw')
    await run(RIGHT)
    useLessons.setState({ wrong: undefined })
    pretend({ ...openServer(made.tables, made.files, who('Robin Shaw'), ways), db: { from: () => { throw new Error('Failed to fetch') }, rpc: async () => ({ data: null, error: { message: 'Failed to fetch' } }) } } as never)
    const got = await run({ do: 'list' })
    expect(got).toMatchObject({ wrong: true, text: expect.stringContaining('The lessons cannot be fetched just now') })
  }, 60_000)
})
