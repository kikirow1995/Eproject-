import { describe, expect, it } from 'vitest'
import { addStep, beginning, bringExplain, editStep, explainName, isDone, nextLetter, notSent, partOf, putWith, readExplain, removeStep, sayIt, settleExplains, shiftStep, soundsWrong, stepName, stillTheirs, toSend } from './explain'
import { buildDemo } from './demo'
import { pictureIds } from './photos'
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
