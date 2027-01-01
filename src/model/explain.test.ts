import { describe, expect, it } from 'vitest'
import { addStep, allNotSent, alsoShown, askedJob, beginning, bringExplain, dropAsked, editStep, explainName, finishAsked, finishIt, foldersOf, isBare, isDone, isOnIt, jobLines, jobsToDo, light, nextLetter, notSent, partOf, picturesOf, putOnIt, putWith, readExplain, removeStep, renameFolder, sayIt, settleExplains, shiftStep, soundsWrong, stepName, stepsOf, stillTheirs, toSend, untied } from './explain'
import { buildDemo } from './demo'
import { pictureIds } from './photos'
import { lookCopy } from './shown'
import { clientCopy } from './share'
import type { Explain, ExplainStep, Project } from './types'

const BY = { name: 'A Company', phone: '', email: '', website: '', logo: '' }
const step = (id: string, more: Partial<ExplainStep> = {}): ExplainStep => ({ id, pic: `pic-${id}`, w: 1200, h: 900, view: 'photo', marks: [], words: '', ...more })
const told = (id: string, steps: ExplainStep[], more: Partial<Explain> = {}): Explain => ({ id, name: '', created: '2026-01-05T09:00:00.000Z', steps, ...more })
const only = (explains?: Explain[]) => ({ explains }) as Project

describe('explaining a job step by step', () => {
  it('begins with its first step, goes on, and is gone with its last', () => {
    const p = only()
    addStep(p, 'e', step('a', { words: 'Replace this cable' }), { by: 'Jo' })
    addStep(p, 'e', step('c'))
    addStep(p, 'e', step('b'), { at: 1 })
    expect(p.explains).toHaveLength(1)
    expect(p.explains![0].by).toBe('Jo')
    expect(p.explains![0].steps.map((s) => s.id)).toEqual(['a', 'b', 'c'])
    shiftStep(p, 'e', 'c', -1)
    expect(p.explains![0].steps.map((s) => s.id)).toEqual(['a', 'c', 'b'])
    shiftStep(p, 'e', 'a', -1)
    expect(p.explains![0].steps.map((s) => s.id)).toEqual(['a', 'c', 'b'])
    editStep(p, 'e', 'c', (s) => sayIt(s, { marks: [{ t: 'pin', x: 0.5, y: 0.5, name: 'A' }], words: 'To here', name: 'Kitchen wall' }))
    expect(stepName(p.explains![0].steps[1])).toBe('Kitchen wall')
    for (const id of ['a', 'b', 'c']) removeStep(p, 'e', id)
    expect(p.explains).toBeUndefined()
  })

  it('goes by the first thing it says until it is given a name', () => {
    expect(explainName(told('e', [step('a'), step('b', { words: 'Move this socket. It is behind the fridge' })]))).toBe('Move this socket')
    expect(explainName(told('e', [step('a', { name: 'Kitchen wall' })]))).toBe('Work to Kitchen wall')
    expect(explainName(told('e', [step('a')]))).toBe('Work to be done')
    expect(explainName({ name: ' Rewire ', steps: [] })).toBe('Rewire')
    expect(explainName(told('e', [step('a', { words: 'x'.repeat(200) })])).length).toBeLessThanOrEqual(70)
  })

  it('is done once every step of it is', () => {
    expect(isDone(told('e', [step('a', { done: '2026-01-06' }), step('b')]))).toBe(false)
    expect(isDone(told('e', [step('a', { done: '2026-01-06' })]))).toBe(true)
    expect(isDone(told('e', []))).toBe(false)
  })

  it('gives each place marked a letter of its own', () => {
    expect(nextLetter([])).toBe('A')
    expect(nextLetter([{ t: 'pin', x: 0, y: 0, name: 'A' }, { t: 'pin', x: 0, y: 0, name: 'C' }])).toBe('B')
  })

  it('knows what it is about well enough to begin the words', () => {
    const p = buildDemo()
    expect(beginning(p, 'Replace', { t: 'cable', id: p.cables[0].id })).toBe('Replace this cable ')
    expect(beginning(p, 'Move', { t: 'board', id: p.boards[0].id })).toBe('Move this board to ')
    expect(beginning(p, 'Repair', { t: 'room', id: p.buildings[0].levels[0].rooms[0].id, side: 'ceiling' })).toBe('Repair this ceiling ')
    expect(beginning(p, 'Add', { t: 'wall', id: 'x' })).toBe('Add ')
    const door = p.buildings[0].levels[0].openings.find((o) => o.kind === 'door')!
    expect(beginning(p, 'Repair', { t: 'opening', id: door.id })).toBe('Repair this door ')
    door.style = 'sidehung'
    expect(beginning(p, 'Repair', { t: 'opening', id: door.id })).toBe('Repair this garage door ')
    door.style = 'roller'
    expect(beginning(p, 'Replace', { t: 'opening', id: door.id })).toBe('Replace this roller shutter ')
    expect(beginning(null, 'Check', undefined)).toBe('Check this ')
  })
})

describe('how much of the view goes in the picture', () => {
  const within = (r: { x: number; y: number; w: number; h: number }) => {
    expect(r.x).toBeGreaterThanOrEqual(0)
    expect(r.y).toBeGreaterThanOrEqual(0)
    expect(r.x + r.w).toBeLessThanOrEqual(1.000001)
    expect(r.y + r.h).toBeLessThanOrEqual(1.000001)
    return r
  }
  it('is all of one that is neither tall nor wide', () => {
    expect(within(partOf(600, 400, { x: 0.1, y: 0.9 }))).toEqual({ x: 0, y: 0, w: 1, h: 1 })
  })
  it('is trimmed above and below on a phone held upright, round what was tapped', () => {
    const r = within(partOf(382, 470, { x: 0.5, y: 0.2 }))
    expect(r.w).toBe(1)
    expect((382 * r.w) / (470 * r.h)).toBeCloseTo(1.2, 5)
    expect(r.y).toBe(0)
    const mid = within(partOf(382, 470))
    expect(mid.y + mid.h / 2).toBeCloseTo(0.5, 5)
  })
  it('is trimmed at the sides on a wide screen', () => {
    const r = within(partOf(1300, 650, { x: 0.95, y: 0.5 }))
    expect((1300 * r.w) / (650 * r.h)).toBeCloseTo(1.75, 5)
    expect(r.x + r.w).toBeCloseTo(1, 5)
  })
  it('keeps the whole length of a cable in', () => {
    const r = within(partOf(1300, 650, { x: 0.9, y: 0.5 }, { x: 0.02, y: 0.4, w: 0.9, h: 0.1 }))
    expect(r.x).toBeLessThanOrEqual(0.02)
    expect(r.x + r.w).toBeGreaterThanOrEqual(0.92)
    // and one that runs off the edge of the view goes to that edge
    within(partOf(382, 470, { x: 0.5, y: 0.5 }, { x: -0.4, y: -0.2, w: 2, h: 0.3 }))
  })
})

describe('one that a customer has sent', () => {
  const sent = {
    id: 'e1',
    name: 'Kitchen',
    created: '2026-01-05T09:00:00.000Z',
    steps: [
      { id: 's1', pic: 'p1', w: 800, h: 600, view: '3d', on: { t: 'wall', id: 'w1' }, name: 'Kitchen wall', marks: [{ t: 'ring', x: 0.5, y: 0.5, r: 0.1 }], words: 'A socket here', from: { mode: '3d', eye: [1, 2, 3], to: [0, 0, 0] } },
      { id: 's2', pic: 'p2', w: 800, h: 600, view: 'photo', marks: [], words: 'The old one is here' },
    ],
  }
  it('is read as far as it is what it should be', () => {
    expect(readExplain(sent)?.steps.map((s) => s.id)).toEqual(['s1', 's2'])
    expect(readExplain(null)).toBeUndefined()
    expect(readExplain({ id: 'e', steps: [] })).toBeUndefined()
    expect(readExplain({ id: '../x', steps: sent.steps })).toBeUndefined()
    const odd = readExplain({ ...sent, steps: [{ ...sent.steps[0], on: { t: 'nothing', id: 'x' }, from: { mode: '3d', eye: [1, 2], to: 'x' }, marks: [{ t: 'ring', x: 99, y: 0, r: 0.1 }, { t: 'line', pts: [0, 0, 'x', 1] }, { t: 'pin', x: 0.1, y: 0.1, name: 'LONGNAME' }] }, { id: 's', pic: '../../secret', w: 1, h: 1, view: 'photo' }] })!
    expect(odd.steps).toHaveLength(1)
    expect(odd.steps[0].on).toBeUndefined()
    expect(odd.steps[0].from).toBeUndefined()
    expect(odd.steps[0].marks).toEqual([{ t: 'pin', x: 0.1, y: 0.1, name: 'LON' }])
  })

  it('goes on the job once, keeps what has been ticked off, and is brought up to date', () => {
    const p = only()
    expect(bringExplain(p, 'r1', sent, 'Pat')).toBe(true)
    expect(p.explains![0]).toMatchObject({ ask: 'r1', by: 'Pat', name: 'Kitchen' })
    editStep(p, 'e1', 's1', (s) => ({ ...s, done: '2026-01-07' }))
    expect(bringExplain(p, 'r1', { ...sent, steps: [sent.steps[1], sent.steps[0]] }, 'Pat')).toBe(false)
    expect(p.explains).toHaveLength(1)
    expect(p.explains![0].steps.map((s) => [s.id, s.done])).toEqual([
      ['s2', undefined],
      ['s1', '2026-01-07'],
    ])
    expect(bringExplain(p, 'r2', undefined, 'Pat')).toBe(false)
  })

  it('is theirs on their own copy, and goes by how the request stands', () => {
    const p = only([told('e1', [step('s1')], { own: true })])
    expect(notSent(p)?.id).toBe('e1')
    putWith(p, 'r1', toSend(p.explains![0]))
    expect(p.explains![0]).toMatchObject({ own: true, sent: 'r1' })
    expect(notSent(p)).toBeUndefined()
    // being put right, it can be changed again
    expect(notSent(p, 'r1')?.id).toBe('e1')
    // on another of their devices it is not there until it is seen among what they have asked for
    const other = only()
    settleExplains(other, [{ id: 'r1', explain: sent, gone: false }])
    expect(other.explains![0]).toMatchObject({ id: 'e1', own: true, sent: 'r1' })
    // taken back, it is theirs again; and done with, or turned down, it is gone
    settleExplains(p, [])
    expect(p.explains![0].sent).toBeUndefined()
    settleExplains(other, [{ id: 'r1', explain: sent, gone: true }])
    expect(other.explains).toBeUndefined()
  })

  it('stays theirs when a newer copy comes, unless it comes with it', () => {
    const had = [told('mine', [step('a')], { own: true }), told('old', [step('b')])]
    expect(stillTheirs(had, only())?.map((e) => e.id)).toEqual(['mine'])
    expect(stillTheirs(had, only([told('mine', [step('a', { done: '2026-02-01' })], { client: true })]))?.map((e) => [e.id, e.own])).toEqual([['mine', undefined]])
    expect(stillTheirs(undefined, only())).toBeUndefined()
  })
})

describe('something gone wrong, or something wanted', () => {
  const said = (...words: string[]) => soundsWrong({ steps: words.map((w) => ({ words: w })) })
  it('is told from what has been said', () => {
    for (const x of ['This light has failed.', 'The socket is broken', 'This one doesn’t work', "The heater won't come on", 'It is not charging', 'The breaker keeps tripping', 'This cable is damaged and needs replacing', 'Flickers when it rains', 'There is a burning smell', 'It stopped working on Friday', 'The switch is loose', 'No power down this side', 'It keeps going off'])
      expect([x, said(x)]).toEqual([x, true])
    for (const x of ['A double socket here please', 'Move this under the window', 'Another light over the table', 'I would like a car charger here', 'Take this cable from the fuse board to the shed', 'Not too high please', 'Turn this round to face the door', '', 'A light that comes on by itself'])
      expect([x, said(x)]).toEqual([x, false])
  })
  it('looks at every step, and at what it has been called', () => {
    expect(said('A double socket here please', 'And this one is dead')).toBe(true)
    expect(soundsWrong({ name: 'Damaged cable', steps: [] })).toBe(true)
    expect(soundsWrong({})).toBe(false)
  })
})

describe('where it goes with the job', () => {
  it('goes in the client’s copy only where it is said to', () => {
    const p = buildDemo()
    p.explains = [told('a', [step('1')]), told('b', [step('2')], { client: true })]
    expect(clientCopy(p, BY).explains?.map((e) => e.id)).toEqual(['b'])
    p.explains = [told('a', [step('1')])]
    expect(clientCopy(p, BY).explains).toBeUndefined()
  })
  it('has its pictures kept and sent with the job', () => {
    const p = buildDemo()
    p.explains = [told('a', [step('1'), step('2')])]
    expect(pictureIds(p)).toEqual(expect.arrayContaining(['pic-1', 'pic-2']))
  })
})

describe('a job on a build', () => {
  const jobs = () =>
    only([
      told('a', [step('1')], { name: 'Sockets in the loft', folder: 'Loft', due: '2026-03-02', urgent: true, who: 'Jo' }),
      told('b', [step('1', { done: '2026-02-01' })], { folder: 'Loft' }),
      told('c', [step('1'), step('2')], { folder: 'Kitchen', closed: '2026-02-02' }),
      told('d', [step('1', { words: 'Move the switch. It is behind the door' })]),
    ])

  it('is one of those still to do until every scene is ticked, or it is closed', () => {
    const p = jobs()
    expect(jobsToDo(p)).toBe(2)
    expect(jobLines(p)).toEqual([{ id: 'a', name: 'Sockets in the loft', due: '2026-03-02', urgent: true, who: 'Jo' }, { id: 'd', name: 'Move the switch' }])
    expect(jobsToDo({})).toBe(0)
    expect(stepsOf(p.explains![0])).toBe('1 scene')
    expect(stepsOf(p.explains![2])).toBe('2 scenes')
  })

  it('is closed whatever has been ticked, and none of it is done once that is taken back', () => {
    const e = told('a', [step('1', { done: '2026-02-01' }), step('2')])
    finishIt(e, true)
    expect(isDone(e)).toBe(true)
    // what had been ticked before is as it was
    finishIt(e, false)
    expect([isDone(e), e.closed, e.steps[0].done]).toEqual([false, undefined, '2026-02-01'])
    // with all of it ticked it would only be done again
    const all = told('b', [step('1', { done: '2026-02-01' })])
    finishIt(all, false)
    expect([isDone(all), all.steps[0].done]).toEqual([false, undefined])
  })

  it('is in a folder by its name, and stays when that goes', () => {
    const p = jobs()
    expect(foldersOf(p)).toEqual(['Kitchen', 'Loft'])
    renameFolder(p, 'Loft', ' Upstairs ')
    expect(foldersOf(p)).toEqual(['Kitchen', 'Upstairs'])
    expect(p.explains!.filter((e) => e.folder === 'Upstairs').map((e) => e.id)).toEqual(['a', 'b'])
    renameFolder(p, 'Kitchen', '')
    expect(p.explains!.find((e) => e.id === 'c')).not.toHaveProperty('folder')
    expect(p.explains).toHaveLength(4)
  })

  it('has nothing in it until something is said, lit or added', () => {
    const empty = step('1', { pic: '', view: 'plan' })
    expect(isBare(told('a', [empty]))).toBe(true)
    expect(isBare(told('a', [empty], { name: 'Loft' }))).toBe(false)
    expect(isBare(told('a', [{ ...empty, words: 'Here' }]))).toBe(false)
    expect(isBare(told('a', [{ ...empty, lit: [{ id: 'x', t: 'thing', on: { t: 'point', id: 'p' } }] }]))).toBe(false)
    expect(isBare(told('a', [{ ...empty, photos: [{ id: 'x', w: 4, h: 3 }] }]))).toBe(false)
    expect(isBare(told('a', [step('1')]))).toBe(false)
    // one from before was about what had been tapped
    expect(isBare(told('a', [{ ...empty, on: { t: 'point', id: 'p' } }]))).toBe(false)
  })

  it('has the pictures of all its scenes, and the photos in them, each of them once', () => {
    expect(picturesOf(told('a', [step('1', { photos: [{ id: 'x', w: 4, h: 3 }, { id: 'pic-1', w: 4, h: 3 }] }), step('2', { pic: '' })]))).toEqual(['pic-1', 'x'])
  })

  it('calls a scene by what it is about, and says so where it is only words', () => {
    expect(stepName(step('1', { view: 'plan', name: 'Hall light' }))).toBe('Hall light')
    expect(stepName(step('1', { view: 'plan' }))).toBe('On the plan')
    expect(stepName(step('1', { view: 'wall' }))).toBe('On the wall')
    expect(stepName(step('1', { view: '3d' }))).toBe('In 3D')
    expect(stepName(step('1', { view: 'walk' }))).toBe('On foot')
    expect(stepName(step('1', { view: 'plan', pic: '', words: 'Ring first' }))).toBe('In words')
    expect(stepName(step('1', { view: 'plan', pic: '' }))).toBe('On the plan')
    expect(stepName(step('1', { view: 'photo' }))).toBe('Photo')
  })
})

describe('who is to do a job', () => {
  const all = ['Sam Carter', 'Jo Bright', 'Sam Reed', 'Anderson Lee']
  it('is put on it and taken off it by name, with whoever else is on it left as they are', () => {
    expect(putOnIt(undefined, 'Jo Bright', all)).toBe('Jo Bright')
    expect(putOnIt('Jo Bright', 'Sam Carter', all)).toBe('Jo Bright, Sam Carter')
    expect(putOnIt('jo bright and Sam Carter', 'Jo Bright', all)).toBe('Sam Carter')
    expect(putOnIt('Jo Bright', 'Jo Bright', all)).toBeUndefined()
    // somebody who does not work here stays on it too
    expect(putOnIt('The plasterer', 'Jo Bright', all)).toBe('The plasterer, Jo Bright')
  })
  it('is known by a first name only where nobody else has the same', () => {
    expect([isOnIt('jo', 'Jo Bright', all), isOnIt('Sam', 'Sam Carter', all), isOnIt(' sam   carter ', 'Sam Carter', all)]).toEqual([true, false, true])
    expect(putOnIt('Jo', 'Jo Bright', all)).toBeUndefined()
    // "and" within a name is part of it
    expect(isOnIt('Anderson Lee and Jo', 'Anderson Lee', all)).toBe(true)
  })
})

describe('what is pointed out in a scene', () => {
  const p = buildDemo()
  const [a, b] = p.points.filter((x) => x.kind === 'socket2')
  it('gives it its name and what it is about, and takes them away again', () => {
    const s = light(p, step('1', { view: 'plan' }), [
      { id: 'x', t: 'thing', on: { t: 'point', id: a.id } },
      { id: 'y', t: 'thing', on: { t: 'point', id: b.id } },
    ])
    expect(s.on).toEqual({ t: 'point', id: a.id })
    expect(s.name).toBeTruthy()
    expect(s.lit).toHaveLength(2)
    expect(s).not.toHaveProperty('alone')
    expect(light(p, s, s.lit!, true).alone).toBe(true)
    const none = light(p, { ...s, alone: true }, [])
    for (const k of ['on', 'name', 'at', 'alone']) expect(none).not.toHaveProperty(k)
    expect(none.lit).toEqual([])
  })
  it('keeps what each was called, for a copy that has not got it', () => {
    const s = light(p, step('1', { view: 'plan' }), [{ id: 'x', t: 'reading', on: { t: 'point', id: a.id }, say: 'Zs 0.72 Ω' }])
    expect(s.lit![0]).toMatchObject({ say: 'Zs 0.72 Ω' })
    expect((s.lit![0] as { name: string }).name).not.toContain('Zs')
    expect(s.name).toMatch(/^Zs 0\.72 Ω, /)
  })
})

describe('what is said to be shown in a scene', () => {
  const at = { buildingId: 'b', levelId: 'l', x: 1, y: 1 }
  const lit = [{ id: '1', t: 'place' as const, letter: 'A', say: 'by the door', at }, { id: '2', t: 'place' as const, letter: 'B', at }]
  it('is what its name does not say already', () => {
    const s = light(buildDemo(), step('1', { view: 'plan' }), lit)
    expect(s.name).toBe('A: by the door · B')
    expect(alsoShown(undefined, s)).toEqual([])
    expect(alsoShown(undefined, { ...s, name: 'The hall' })).toHaveLength(2)
  })
})

describe('what a customer has asked for in words', () => {
  const at = (levelId: string, x = 1) => ({ buildingId: 'b', levelId, x, y: 1 })
  const photo = (id: string) => ({ id, w: 4, h: 3 })
  const drawn = () => ({ ...buildDemo(), explains: undefined, wishes: undefined }) as Project

  it('is a job with a scene of the building as a whole, with their photos in it', () => {
    const p = drawn()
    askedJob(p, 'r1', 'Pat', { name: 'A light in the porch', say: 'One that comes on by itself.', due: '2026-03-04' }, [], [photo('f1'), photo('f2')])
    expect(p.explains).toHaveLength(1)
    expect(p.explains![0]).toMatchObject({ name: 'A light in the porch', by: 'Pat', ask: 'r1', due: '2026-03-04' })
    expect(p.explains![0].steps).toMatchObject([{ view: 'plan', pic: '', words: 'One that comes on by itself.', photos: [photo('f1'), photo('f2')] }])
    // the day may be changed. It is never put on twice
    askedJob(p, 'r1', 'Pat', { name: 'A light in the porch', due: '2026-03-09' })
    expect(p.explains!.map((e) => e.due)).toEqual(['2026-03-09'])
  })
  it('is called nothing of its own where that is all there is to say', () => {
    const p = drawn()
    askedJob(p, 'r1', '', { name: 'A light in the porch' })
    expect(p.explains![0].name).toBe('')
    expect(explainName(p.explains![0])).toBe('A light in the porch')
  })
  it('has a scene for each storey that they have put something on, each place with its letter', () => {
    const p = drawn()
    askedJob(p, 'r1', 'Pat', { name: 'Outdoor socket and 2 more' }, [{ at: at('l1'), kind: 'socket2', say: 'by the door' }, { at: at('l2') }, { at: at('l1', 4) }], [photo('f1')])
    const [one, two] = p.explains![0].steps
    expect(p.explains![0].steps).toHaveLength(2)
    expect(one.lit).toMatchObject([{ t: 'place', letter: 'A', kind: 'socket2', say: 'by the door' }, { t: 'place', letter: 'B' }])
    expect(two.lit).toMatchObject([{ t: 'place', letter: 'A' }])
    // what they said, and their photos, are in the first of them
    expect([one.words, two.words]).toEqual(['Outdoor socket and 2 more', ''])
    expect([one.photos?.length, two.photos]).toEqual([1, undefined])
  })
  it('is looked at by their photo on a build with nothing drawn', () => {
    const p = { points: [], buildings: [], boards: [], assets: [], cables: [], circuits: [] } as unknown as Project
    askedJob(p, 'r1', 'Pat', { name: 'Fuse board', say: 'It buzzes.' }, [], [photo('f1'), photo('f2')])
    expect(p.explains![0].steps).toMatchObject([{ view: 'photo', pic: 'f1', words: 'It buzzes.', photos: [photo('f2')] }])
    const q = { points: [], buildings: [], boards: [], assets: [], cables: [], circuits: [] } as unknown as Project
    askedJob(q, 'r1', 'Pat', { name: 'Fuse board', say: 'It buzzes.' })
    expect(q.explains![0].steps).toMatchObject([{ view: 'plan', pic: '' }])
    expect(stepName(q.explains![0].steps[0])).toBe('In words')
  })
  it('is done, and not done after all, as the request is', () => {
    const p = only([told('a', [step('1')], { ask: 'r1' }), told('b', [step('1')], { ask: 'r2' })])
    finishAsked(p, 'r1', true)
    expect(p.explains!.map(isDone)).toEqual([true, false])
    const closed = p.explains![0].closed
    finishAsked(p, 'r1', true)
    expect(p.explains![0].closed).toBe(closed)
    finishAsked(p, 'r1', false)
    expect(p.explains!.map(isDone)).toEqual([false, false])
    finishAsked(p, 'nobody', true)
  })
  it('goes again when it is turned down, unless something has been made of it here', () => {
    const came = (more: Partial<ExplainStep> = {}) => step('1', { came: 'x', ...more })
    const p = only([told('a', [came()], { ask: 'r1' }), told('b', [came({ done: '2026-02-01' })], { ask: 'r2' }), told('c', [came(), step('2')], { ask: 'r3' })])
    for (const r of ['r1', 'r2', 'r3']) dropAsked(p, r)
    expect(p.explains!.map((e) => e.id)).toEqual(['b', 'c'])
  })
})

describe('a customer’s job that they have changed since', () => {
  const sent = (words: string[]) => ({ id: 'e1', name: '', created: '2026-01-05T09:00:00.000Z', steps: words.map((w, i) => ({ id: `s${i}`, pic: `p${i}`, w: 8, h: 6, view: 'photo', marks: [], words: w })) })
  it('is brought up to date with what was put in here left where it was', () => {
    const p = only()
    bringExplain(p, 'r1', sent(['One', 'Two']), 'Pat', { name: 'Their name for it', say: 'All of it', due: '2026-03-01' })
    expect(p.explains![0]).toMatchObject({ name: 'Their name for it', say: 'All of it', due: '2026-03-01' })
    // one of our own after the first of theirs, and words of theirs put another way
    addStep(p, 'e1', step('ours', { words: 'Isolate first' }), { at: 1 })
    editStep(p, 'e1', 's1', (s) => ({ ...s, words: 'Two, by the sink' }))
    // the same thing again changes nothing, and neither does a new day
    expect(bringExplain(p, 'r1', sent(['One', 'Two']), 'Pat', { due: '2026-03-08' })).toBe(false)
    expect(p.explains![0].steps.map((s) => s.words)).toEqual(['One', 'Isolate first', 'Two, by the sink'])
    expect(p.explains![0].due).toBe('2026-03-08')
    // they have changed their first one and put another on the end: the second is as it was put here
    bringExplain(p, 'r1', sent(['One, and its box', 'Two', 'Three']), 'Pat')
    expect(p.explains![0].steps.map((s) => s.words)).toEqual(['One, and its box', 'Isolate first', 'Two, by the sink', 'Three'])
  })
  it('is called nothing of its own where the request says no more than it does itself', () => {
    const p = only()
    bringExplain(p, 'r1', sent(['Move the switch']), 'Pat', { name: 'Move the switch' })
    expect(p.explains![0].name).toBe('')
  })
  it('goes by itself: each of those not sent is there to be sent', () => {
    const p = only([told('a', [step('1')], { own: true }), told('b', [step('1')], { own: true, sent: 'r1' }), told('c', [step('1')], { own: true }), told('d', [step('1')])])
    expect(allNotSent(p).map((e) => e.id)).toEqual(['a', 'c'])
    expect(notSent(p)?.id).toBe('a')
    expect(notSent(p, 'r1')?.id).toBe('b')
  })
  it('goes with its words and its scenes, and without what was ticked', () => {
    const e = toSend(told('a', [step('1', { done: '2026-02-01', words: 'Here', lit: [{ id: 'x', t: 'place', letter: 'A', at: { buildingId: 'b', levelId: 'l', x: 1, y: 2 } }], alone: true, photos: [{ id: 'f', w: 4, h: 3 }], panel: { wide: { x: 1, y: 0, w: 0.3, h: 0.3 } }, shows: 'abc' })], { name: ' Mine ', folder: 'Loft', who: 'Jo' }))
    expect(e).not.toHaveProperty('folder')
    expect(e).not.toHaveProperty('who')
    expect(e.name).toBe('Mine')
    expect(e.steps[0]).not.toHaveProperty('done')
    // and it is read at the other end just as it went
    expect(readExplain(JSON.parse(JSON.stringify(e)))!.steps).toEqual(e.steps)
  })
})

describe('a job that is in Certiphase as well', () => {
  const at = '2026-02-01T09:00:00Z'
  const BY = { name: 'Jo', phone: '', email: '', website: '' } as Parameters<typeof clientCopy>[1]
  const tied = () => told('a', [step('1', { done: '2026-02-01', told: { at, done: true } }), step('2')], { over: 'c1', within: 'c2', told: { at, done: false }, client: true, who: 'Jo' })
  it('is none of those there on a copy of the build that somebody else has', () => {
    const e = untied(tied())
    for (const x of ['over', 'within', 'told']) expect(e).not.toHaveProperty(x)
    expect(e).toMatchObject({ id: 'a', who: 'Jo', steps: [{ id: '1', done: '2026-02-01' }, { id: '2' }] })
    expect(e.steps[0]).not.toHaveProperty('told')
    // one that is in no other place is the very same
    const plain = told('b', [step('1')])
    expect(untied(plain)).toBe(plain)
  })
  it('says nothing of it to a customer or to another engineer', () => {
    const p = { ...buildDemo(), explains: [tied()] }
    for (const copy of [clientCopy(p, BY), lookCopy(p, { kind: 'steps', id: 'a' }, BY)!]) {
      const [e] = copy.explains!
      expect([e.over, e.within, e.told, e.steps[0].told]).toEqual([undefined, undefined, undefined, undefined])
    }
    expect(JSON.stringify(toSend(tied()))).not.toContain('told')
  })
})
