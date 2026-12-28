import { describe, expect, it } from 'vitest'
import { buildDemo } from './demo'
import {
  aboutAt,
  addNote,
  ago,
  allNotes,
  editNote,
  guessKind,
  isOpen,
  isWritten,
  itemBeside,
  keepNotes,
  noteToObs,
  noteAt,
  notesOn,
  obsFromPlan,
  onCable,
  obsToNote,
  obsWhere,
  openCount,
  openWords,
  remarkOn,
  remarkToNote,
  removeNote,
  setDone,
  setNotePlace,
  setObsPlace,
  setRemark,
  shiftItem,
  spotBeside,
  subjectOf,
  waitingOn,
} from './notes'
import { cablePath, worldPos } from '../elec/routes'
import { addObservation, removePoint } from './ops'
import { ensureGrounds } from './site'
import { addGround } from './ground'
import { projectObservations } from '../certs/autofill'
import { assetRows } from './assets'
import { clientCopy, defaultShare } from './share'
import { logDay, startProgress } from './progress'

describe('notes', () => {
  it('is pinned to what it is about, and listed newest first', () => {
    const p = buildDemo()
    const pt = p.points.find((x) => x.label === 'Hall light')!
    const a = addNote(p, { text: 'First', on: { t: 'point', id: pt.id } })
    const b = addNote(p, { text: 'Second', kind: 'todo', on: { t: 'point', id: pt.id } })
    expect(notesOn(p, { t: 'point', id: pt.id }).map((n) => n.id)).toEqual([b.id, a.id])
    const s = subjectOf(p, { t: 'point', id: pt.id })!
    expect(s.name).toBe('Hall light')
    expect(s.where).toContain('Hall')
    expect(s.target).toEqual({ t: 'point', id: pt.id })
  })

  it('counts what is still to be done: not plain notes, and not what is finished', () => {
    const p = buildDemo()
    const before = openCount(p)
    addNote(p, { text: 'For reference' })
    const t = addNote(p, { text: 'Fit the last socket', kind: 'todo' })
    addNote(p, { text: 'Scratched plate', kind: 'snag' })
    expect(openCount(p)).toBe(before + 2)
    setDone(p, t.id, true)
    expect(isOpen(p.notebook!.find((n) => n.id === t.id)!)).toBe(false)
    expect(p.notebook!.find((n) => n.id === t.id)!.doneAt).toBeTruthy()
    expect(openCount(p)).toBe(before + 1)
    setDone(p, t.id, false)
    expect(p.notebook!.find((n) => n.id === t.id)!.doneAt).toBeUndefined()
    removeNote(p, t.id)
    expect(openCount(p)).toBe(before + 1)
  })

  it('changes a note and says when', () => {
    const p = buildDemo()
    const n = addNote(p, { text: 'Old' })
    editNote(p, n.id, (x) => (x.text = 'New'))
    expect(p.notebook![0].text).toBe('New')
    expect(p.notebook![0].updated).toBeTruthy()
  })

  it('outlives the thing it was pinned to', () => {
    const p = buildDemo()
    const pt = p.points.find((x) => x.label === 'Hall light')!
    addNote(p, { text: 'Rose is loose', kind: 'snag', on: { t: 'point', id: pt.id } })
    removePoint(p, pt.id)
    keepNotes(p)
    const n = p.notebook!.find((x) => x.text === 'Rose is loose')!
    expect(n.on.t).toBe('job')
    expect(isOpen(n)).toBe(true)
  })

  it('gathers remarks typed against items with everything else', () => {
    const p = buildDemo()
    const c = p.circuits[0]
    setRemark(p, { t: 'circuit', id: c.id }, 'Shared neutral found and put right')
    const v = allNotes(p).find((x) => x.text.startsWith('Shared neutral'))!
    expect(v.source).toBe('remark')
    expect(v.about).toContain(c.name)
    expect(v.open).toBe(false)
    setRemark(p, { t: 'circuit', id: c.id }, '')
    expect(allNotes(p).some((x) => x.text.startsWith('Shared neutral'))).toBe(false)
  })

  it('says of a remark whether the client is to see it, and makes a private note of it', () => {
    const p = buildDemo()
    const on = { t: 'point', id: p.points[0].id } as const
    setRemark(p, on, 'Box is full: ask for more next time')
    const said = () => allNotes(p).find((x) => x.text.startsWith('Box is full'))!
    expect(said()).toMatchObject({ source: 'remark', client: true })
    p.share = { ...defaultShare(), remarks: false }
    expect(said().client).toBe(false)

    remarkToNote(p, on, 'Alex Carter')
    expect(remarkOn(p, on)).toBe('')
    expect(said()).toMatchObject({ source: 'notebook', client: false, on, by: 'Alex Carter' })
    // with nothing there to move, nothing is made
    const n = p.notebook!.length
    remarkToNote(p, on)
    expect(p.notebook).toHaveLength(n)
  })

  it('gives what anybody may read about a thing: its remarks and the notes marked for the client', () => {
    const p = buildDemo()
    const on = { t: 'asset', id: p.assets[0].id } as const
    setRemark(p, on, 'Under guarantee')
    addNote(p, { text: 'Filter to be cleaned each spring', on, client: true })
    addNote(p, { text: 'Bought at a discount', on })
    expect(openWords(p, on)).toBe('Under guarantee; Filter to be cleaned each spring')
    const rows = assetRows(p, () => '')
    expect(rows.find((r) => r[0] === p.assets[0].tag)!.at(-1)).toBe('Under guarantee; Filter to be cleaned each spring')
  })

  it('takes only the last day’s hold-up as still holding the job up', () => {
    const p = buildDemo()
    const pr = startProgress(p, 'install')
    const stages = Object.fromEntries(pr.stages.map((s) => [s.id, 0]))
    for (const [date, holdUps] of [['2026-03-02', 'No power on site'], ['2026-03-04', 'Waiting on the plasterer'], ['2026-03-03', '']]) logDay(p, { date, engineer: 'A', hours: 8, people: 1, notes: '', holdUps, stages })
    const held = allNotes(p).filter((x) => x.source === 'day')
    expect(held.map((x) => [x.text, x.open])).toEqual([
      ['Waiting on the plasterer', true],
      ['No power on site', false],
    ])
  })

  it('reads what kind of note a line is', () => {
    expect(guessKind('Waiting for the plumber to move the pipework')).toEqual({ kind: 'waiting', who: 'Plumber' })
    expect(guessKind('waiting on kitchen fitter - worktops')).toEqual({ kind: 'waiting', who: 'Kitchen fitter' })
    expect(guessKind('Need to label the board')).toEqual({ kind: 'todo' })
    expect(guessKind('Snag: cracked plate')).toEqual({ kind: 'snag' })
    expect(guessKind('Torch is on the shelf')).toBeUndefined()
  })

  it('says who the job is waiting on, most first', () => {
    const p = buildDemo()
    p.notebook = []
    addNote(p, { text: 'a', kind: 'waiting', who: 'Plumber' })
    addNote(p, { text: 'b', kind: 'waiting', who: 'Plasterer' })
    addNote(p, { text: 'c', kind: 'waiting', who: 'Plasterer' })
    addNote(p, { text: 'd', kind: 'waiting', who: 'Roofer', done: true })
    expect(waitingOn(p)).toEqual([
      { who: 'Plasterer', n: 2 },
      { who: 'Plumber', n: 1 },
    ])
  })

  it('says how long ago', () => {
    const now = Date.parse('2026-06-15T12:00:00Z')
    const back = (h: number) => new Date(now - h * 3600000).toISOString()
    expect(ago(back(0.2), now)).toBe('just now')
    expect(ago(back(1), now)).toBe('an hour ago')
    expect(ago(back(26), now)).toBe('yesterday')
    expect(ago(back(24 * 5), now)).toBe('5 days ago')
    expect(ago(back(24 * 21), now)).toBe('3 weeks ago')
    expect(ago('not a date', now)).toBe('')
  })

  it('counts the same things as are listed as still to deal with', () => {
    const p = buildDemo()
    addNote(p, { text: 'Order cable', kind: 'todo' })
    addNote(p, { text: 'Just a note' })
    p.progress = { stages: [], days: [{ date: '2026-02-01', holdUps: 'Old one' }, { date: '2026-02-03', holdUps: 'No key' }, { date: '2026-02-02', holdUps: '' }].map((d, i) => ({ id: `d${i}`, engineer: '', hours: 8, people: 1, notes: '', stages: {}, overall: 0, ...d })) }
    expect(p.observations.some((o) => o.code !== 'NOTE' && !o.resolved)).toBe(true)
    expect(openCount(p)).toBe(allNotes(p).filter((v) => v.open).length)
    p.progress.days[1].holdUps = ' '
    expect(openCount(p)).toBe(allNotes(p).filter((v) => v.open).length)
  })

  it('lists what is overdue first, then what is due, then the rest', () => {
    const p = buildDemo()
    p.observations = []
    p.notebook = []
    p.progress = undefined
    addNote(p, { text: 'late', kind: 'todo', due: '2026-01-05', created: '2026-01-01T09:00:00Z' })
    addNote(p, { text: 'plain', created: '2026-01-09T09:00:00Z' })
    addNote(p, { text: 'no date', kind: 'snag', created: '2026-01-08T09:00:00Z' })
    addNote(p, { text: 'later', kind: 'todo', due: '2026-03-05', created: '2026-01-07T09:00:00Z' })
    addNote(p, { text: 'done', kind: 'todo', done: true, due: '2026-01-02', created: '2026-01-02T09:00:00Z' })
    expect(allNotes(p).filter((v) => v.source === 'notebook').map((v) => v.text)).toEqual(['late', 'later', 'no date', 'plain', 'done'])
  })
})

describe('a note about a cable', () => {
  const run = (p: ReturnType<typeof buildDemo>, id: string) => cablePath(p, p.cables.find((c) => c.id === id)!, p.circuits.find((c) => c.id === p.cables.find((x) => x.id === id)!.circuitId))
  const off = (p: ReturnType<typeof buildDemo>, id: string, q: { x: number; y: number; z: number }) => {
    const path = run(p, id)
    let best = Infinity
    for (let i = 1; i < path.length; i++)
      for (let t = 0; t <= 1; t += 0.01) {
        const [a, b] = [path[i - 1], path[i]]
        best = Math.min(best, Math.hypot(a.x + (b.x - a.x) * t - q.x, a.y + (b.y - a.y) * t - q.y, a.z + (b.z - a.z) * t - q.z))
      }
    return best
  }

  it('is marked on the cable, with nowhere given: every cable of a house, a garage and a garden has a place, on it', () => {
    const p = buildDemo()
    expect(p.cables.length).toBeGreaterThan(20)
    for (const c of p.cables) {
      const at = onCable(p, c.id)!
      expect(at, c.id).toBeTruthy()
      expect(p.buildings.find((b) => b.id === at.buildingId)?.levels.some((l) => l.id === at.levelId)).toBe(true)
      expect(off(p, c.id, worldPos(p, { ...at, h: at.h!, angle: 0 })), c.id).toBeLessThan(0.05)
      const mark = noteAt(p, { on: { t: 'cable', id: c.id } })!
      expect(mark.h, c.id).toBeGreaterThanOrEqual(0.05)
    }
  })
  it('is marked at the part of it that was tapped, on the storey it was tapped on', () => {
    const p = buildDemo()
    const c = p.cables[4]
    const path = run(p, c.id)
    const q = path[path.length - 2]
    const at = onCable(p, c.id, { ...q, x: q.x + 0.1 })!
    expect(Math.hypot(worldPos(p, { ...at, h: at.h!, angle: 0 }).x - q.x, worldPos(p, { ...at, h: at.h!, angle: 0 }).z - q.z)).toBeLessThan(0.15)
    for (const l of p.buildings[0].levels) {
      const on = onCable(p, c.id, { x: q.x, z: q.z }, { levelId: l.id })!
      if (Math.abs(q.y - l.elevation) < 0.5) expect(on.levelId).toBe(l.id)
    }
  })
  it('goes with the cable when that is moved, slides along it when it is dragged, and stays where it was once the cable has gone', () => {
    const p = buildDemo()
    const c = p.cables.find((x) => x.a.t === 'p' && x.b.t === 'p')!
    const n = addNote(p, { text: 'Behind the tiles', on: { t: 'cable', id: c.id } })
    expect(n.at).toBeUndefined()
    const before = noteAt(p, n)!
    const end = p.points.find((x) => x.id === c.b.id)!
    shiftItem(p, 'point', end, { x: end.x + 1, y: end.y })
    const after = noteAt(p, n)!
    expect([after.x, after.y]).not.toEqual([before.x, before.y])
    setNotePlace(p, n, { x: after.x + 0.4, y: after.y + 3 })
    const slid = noteAt(p, n)!
    expect(off(p, c.id, { ...worldPos(p, { ...slid, h: onCable(p, c.id, worldPos(p, { ...n.at!, h: n.at!.h!, angle: 0 }), n.at)!.h!, angle: 0 }) })).toBeLessThan(0.05)
    expect(n.on).toEqual({ t: 'cable', id: c.id })
    const last = { ...n.at! }
    p.cables = p.cables.filter((x) => x.id !== c.id)
    keepNotes(p)
    // about whatever is there now
    expect(n.on.t).not.toBe('cable')
    expect(subjectOf(p, n.on)).toBeDefined()
    expect(noteAt(p, n)).toEqual(last)
  })
})

describe('what is put down on the plan', () => {
  const started = () => {
    const p = buildDemo()
    p.observations = []
    p.notebook = []
    const pt = p.points.find((x) => x.label === 'Hall light')!
    const place = { buildingId: pt.buildingId, levelId: pt.levelId, x: pt.x + 0.3, y: pt.y }
    return { p, pt, place }
  }

  it('takes its place and its circuit from the item it is put beside', () => {
    const { p, pt, place } = started()
    expect(itemBeside(p, place)).toEqual({ t: 'point', id: pt.id })
    const o = addObservation(p, { ...place, h: 1.2 })
    expect(o.code).toBe('')
    setObsPlace(p, o, place)
    expect(o).toMatchObject({ on: { t: 'point', id: pt.id }, circuitId: pt.circuitId })
    expect(obsWhere(p, o)).toMatch(/^Hall light, /)
    // what is typed is what counts
    o.where = 'Over the front door'
    expect(obsWhere(p, o)).toBe('Over the front door')
  })

  it('keeps the height it was put at in 3D, and goes to another storey when it is taken to one', () => {
    const { p, pt, place } = started()
    const b = p.buildings.find((x) => x.id === pt.buildingId)!
    const up = b.levels.find((x) => x.id !== pt.levelId)!
    const n = addNote(p, { text: 'Crack over the door', on: aboutAt(p, place), at: { ...place, h: 2.1 } })
    expect(p.notebook!.find((x) => x.id === n.id)?.at).toMatchObject({ h: 2.1, levelId: pt.levelId })
    // moved on the plan, it stays as high up as it was
    const mine = () => p.notebook!.find((x) => x.id === n.id)!
    setNotePlace(p, mine(), { x: place.x + 0.5, y: place.y })
    expect(mine().at).toMatchObject({ x: place.x + 0.5, h: 2.1 })
    setNotePlace(p, mine(), { x: 1, y: 1, h: 0.4, buildingId: b.id, levelId: up.id })
    expect(mine().at).toEqual({ x: 1, y: 1, h: 0.4, buildingId: b.id, levelId: up.id })
    // and as an observation, and as a note again
    noteToObs(p, n.id)
    expect(p.observations.find((o) => o.id === n.id)).toMatchObject({ h: 0.4, levelId: up.id })
    obsToNote(p, n.id)
    expect(mine().at).toMatchObject({ h: 0.4, levelId: up.id })
  })

  it('is about the place where there is no item in reach, and not about one through the wall', () => {
    const { p, pt, place } = started()
    const l = p.buildings.find((b) => b.id === pt.buildingId)!.levels.find((x) => x.id === pt.levelId)!
    const wall = p.points.find((x) => x.levelId === l.id && x.h < 1 && x.angle !== undefined && itemBeside(p, x)?.id === x.id)!
    const behind = { ...place, x: wall.x - Math.cos(wall.angle) * 0.15, y: wall.y - Math.sin(wall.angle) * 0.15 }
    expect(itemBeside(p, behind)?.id).not.toBe(wall.id)
    const r = l.rooms.find((x) => x.name === 'Living room')!
    const free = { ...place, x: r.poly.reduce((a, q) => a + q.x, 0) / r.poly.length + 0.9, y: r.poly.reduce((a, q) => a + q.y, 0) / r.poly.length + 0.9 }
    if (!itemBeside(p, free)) {
      const o = addObservation(p, free)
      setObsPlace(p, o, free)
      expect(o.on).toBeUndefined()
      expect(obsFromPlan(p, o)).toMatch(/^Living room, /)
      expect(aboutAt(p, free)).toEqual({ t: 'room', id: r.id })
    }
  })

  it('goes on to the circuit of where it is moved to, unless a circuit was chosen for it', () => {
    const { p, pt, place } = started()
    const other = p.points.find((x) => x.levelId === pt.levelId && x.circuitId && x.circuitId !== pt.circuitId)!
    const o = addObservation(p, place)
    setObsPlace(p, o, place)
    setObsPlace(p, o, { x: other.x, y: other.y }, { t: 'point', id: other.id })
    expect(o.circuitId).toBe(other.circuitId)
    o.circuitId = p.circuits.find((c) => c.id !== other.circuitId && c.id !== pt.circuitId)!.id
    const chosen = o.circuitId
    setObsPlace(p, o, place)
    expect(o.on?.id).toBe(pt.id)
    expect(o.circuitId).toBe(chosen)
  })

  it('is on no report and in no copy until it has a code and some words', () => {
    const { p, place } = started()
    const o = addObservation(p, place)
    const by = { name: 'Carter Electrical', phone: '', email: '', website: '', logo: '' }
    const goes = () => [projectObservations(p).length, clientCopy(p, by).observations.length]
    expect(goes()).toEqual([0, 0])
    o.text = 'Rose is loose'
    expect(isWritten(o)).toBe(false)
    expect(goes()).toEqual([0, 0])
    o.code = 'C3'
    expect(goes()).toEqual([1, 1])
    // but it is there to be dealt with all along
    o.code = ''
    expect(allNotes(p).find((v) => v.id === o.id)).toMatchObject({ open: true, client: false })
  })

  it('goes along with its item, and stays where it was when the item has gone', () => {
    const { p, pt, place } = started()
    const o = addObservation(p, place)
    setObsPlace(p, o, place)
    const n = addNote(p, { text: 'Dimmer wanted', on: { t: 'point', id: pt.id }, at: { ...place } })
    const to = { x: pt.x + 1, y: pt.y - 0.5 }
    shiftItem(p, 'point', pt, to)
    expect(pt).toMatchObject(to)
    expect(o).toMatchObject({ x: place.x + 1, y: place.y - 0.5 })
    expect(n.at).toMatchObject({ x: place.x + 1, y: place.y - 0.5 })
    removePoint(p, pt.id)
    keepNotes(p)
    expect(o.on).toBeUndefined()
    expect(o.x).toBe(place.x + 1)
    expect(p.notebook![0]).toMatchObject({ on: { t: 'room' }, at: { x: place.x + 1 } })
  })

  it('leads to where it was put down, and is about the garden when it is out there', () => {
    const { p, place } = started()
    const g = ensureGrounds(p)
    const lawn = addGround(p, 'lawn', [{ x: 40, y: 40 }, { x: 50, y: 40 }, { x: 50, y: 50 }, { x: 40, y: 50 }])
    expect(aboutAt(p, { buildingId: g.id, levelId: g.levels[0].id, x: 45, y: 45 })).toEqual({ t: 'ground', id: lawn.id })
    expect(aboutAt(p, { buildingId: g.id, levelId: g.levels[0].id, x: 70, y: 70 })).toEqual({ t: 'building', id: g.id })
    const n = addNote(p, { text: 'Ask about the tree', on: { t: 'ground', id: lawn.id }, at: { buildingId: g.id, levelId: g.levels[0].id, x: 45, y: 45 } })
    expect(allNotes(p).find((v) => v.id === n.id)).toMatchObject({ target: { t: 'note', id: n.id }, about: lawn.name })
    setNotePlace(p, n, { x: 70, y: 70 })
    expect(n.on).toEqual({ t: 'building', id: g.id })
    // pinned to something else on purpose, it stays pinned to that
    n.on = { t: 'job' }
    setNotePlace(p, n, { x: 45, y: 45 })
    expect(n.on).toEqual({ t: 'job' })
    expect(place.levelId).not.toBe(g.levels[0].id)
  })

  it('stands beside its item, and beside any mark there already', () => {
    const { p, pt } = started()
    const wall = { ...pt, angle: Math.PI / 2 }
    const a = spotBeside(p, wall, true, 0.5)
    expect(a.x).toBeCloseTo(pt.x)
    expect(a.y).toBeCloseTo(pt.y + 0.5)
    addObservation(p, { buildingId: pt.buildingId, levelId: pt.levelId, ...a })
    const b = spotBeside(p, wall, true, 0.5)
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(0.3)
    addNote(p, { text: 'x', at: { buildingId: pt.buildingId, levelId: pt.levelId, ...b } })
    const c = spotBeside(p, wall, true, 0.5)
    expect(Math.hypot(c.x - a.x, c.y - a.y)).toBeCloseTo(0.3)
    expect(Math.hypot(c.x - b.x, c.y - b.y)).toBeCloseTo(0.6)
  })

  it('can be moved from the report to the notes and back, with its place and its photos', () => {
    const { p, pt, place } = started()
    const o = addObservation(p, { ...place, code: 'C2', text: 'Rose is loose' })
    setObsPlace(p, o, place)
    p.photos = [{ id: 'ph', on: { t: 'obs', id: o.id }, created: '', w: 1, h: 1 }]
    obsToNote(p, o.id)
    expect(p.observations).toEqual([])
    expect(p.notebook![0]).toMatchObject({ id: o.id, kind: 'note', text: 'Rose is loose', on: { t: 'point', id: pt.id }, at: { x: place.x, y: place.y } })
    expect(p.notebook![0].client).toBeUndefined()
    expect(p.photos[0].on).toEqual({ t: 'note', id: o.id })
    noteToObs(p, o.id)
    expect(p.notebook).toEqual([])
    expect(p.observations[0]).toMatchObject({ id: o.id, code: '', text: 'Rose is loose', on: { t: 'point', id: pt.id }, circuitId: pt.circuitId, x: place.x })
    expect(p.photos[0].on).toEqual({ t: 'obs', id: o.id })
    // one that was never on the plan says what it was about
    const c = p.circuits[0]
    const n = addNote(p, { text: 'Borrowed neutral', kind: 'snag', on: { t: 'circuit', id: c.id } })
    noteToObs(p, n.id)
    expect(p.observations[1]).toMatchObject({ circuitId: c.id, text: 'Borrowed neutral' })
    expect(p.observations[1].where).toContain(c.name)
  })
})
