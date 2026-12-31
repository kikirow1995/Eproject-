import { describe, expect, it } from 'vitest'
import { CIRCUIT_COLS, type ColumnDef } from './schema'
import { boxesOf, goOn, headsOver, isReading, isResult, newLine, isTight, leastsOf, nextAfter, offers, sameAgain, saysMore, sentencesIn, slides, twoToALine, wideOf, widthsOf, type Table } from './tables'

const LIGHTS: Pick<Table, 'columns' | 'numbered' | 'groups'> = {
  columns: [
    { id: 'ref', label: 'Ref.' },
    { id: 'location', label: 'Location' },
    { id: 'type', label: 'Type', type: 'select', options: ['Exit sign', 'Bulkhead'] },
    { id: 'zone', label: 'Zone' },
    { id: 'serial', label: 'Serial number' },
    { id: 'fitted', label: 'Fitted', type: 'date' },
    { id: 'date', label: 'Tested', type: 'date' },
    { id: 'func', label: 'Functional test', type: 'tick' },
    { id: 'duration', label: 'Full duration', type: 'tick' },
    { id: 'notes', label: 'Defects' },
  ],
}
const LAST = { ref: 'EL09', location: 'Stairs', type: 'Bulkhead', zone: '2', serial: 'B-7', fitted: '2025-02-01', date: '2026-03-05', func: '✓', duration: 'N/A', notes: 'Cracked', rid: 'p1' }

describe('the last line once more', () => {
  it('is the same thing with the next number, and none of what was found on the last', () => {
    expect(sameAgain(LIGHTS, [LAST])).toEqual([{ ref: 'EL10', location: 'Stairs', type: 'Bulkhead', zone: '2', serial: '', fitted: '2025-02-01', date: '', func: '', duration: 'N/A', notes: '' }])
  })

  it('goes on counting, past the numbers that are in use', () => {
    expect(sameAgain(LIGHTS, [{ ...LAST, ref: 'EL11' }, LAST], 3).map((r) => r.ref)).toEqual(['EL10', 'EL12', 'EL13'])
    expect(nextAfter('007', new Set())).toBe('008')
    expect(nextAfter('Kettle', new Set())).toBe('')
  })

  it('counts the place on where that comes first, and leaves a size alone', () => {
    const rooms = { columns: [{ id: 'location', label: 'Location' }, { id: 'make', label: 'Make' }] as ColumnDef[] }
    expect(sameAgain(rooms, [{ location: 'Bedroom 1', make: 'Acme 21' }])).toEqual([{ location: 'Bedroom 2', make: 'Acme 21' }])
    expect(sameAgain(rooms, [{ location: 'Hall', make: 'Acme 21' }])[0].location).toBe('Hall')
    const stuff = { columns: [{ id: 'item', label: 'Item' }, { id: 'qty', label: 'Qty' }] as ColumnDef[] }
    expect(sameAgain(stuff, [{ item: 'Cable 2.5', qty: '10' }])).toEqual([{ item: 'Cable 2.5', qty: '10' }])
  })

  it('goes on to the next way of a board, with the same device and cable and no readings', () => {
    const [r] = sameAgain({ columns: CIRCUIT_COLS }, [{ no: '3', desc: 'Lights', bs: '60898', rating: '6', live: '1.5', points: '9', r1: 'N/A', r1r2: '0.42', zs: '0.8', pol: '✓', remarks: 'Loft', cid: 'c3' }], 1, isReading)
    expect(r).toMatchObject({ no: '4', desc: 'Lights', bs: '60898', rating: '6', live: '1.5', points: '', r1: 'N/A', r1r2: '', zs: '', pol: '', remarks: '' })
    expect(r.cid).toBeUndefined()
    expect(sameAgain({ columns: CIRCUIT_COLS }, [{ no: '3L2' }], 3, isReading).map((x) => x.no)).toEqual(['3L3', '4L1', '4L2'])
  })

  it('goes in the first of the empty lines that a form begins with, and at the end where there is none', () => {
    const t: Pick<Table, 'columns' | 'numbered'> = { numbered: 'n', columns: [{ id: 'n', label: 'No.' }, { id: 'what', label: 'What was done' }, { id: 'where', label: 'Where' }] }
    const five = [{ what: 'New socket', where: 'Kitchen' }, { what: '', where: '' }, { what: '', where: '' }]
    expect(goOn(t, five)).toEqual({ at: 1, rows: [five[0], { what: 'New socket', where: 'Kitchen' }, five[2]] })
    expect(goOn(t, [five[0]])?.at).toBe(1)
    expect(goOn(t, [five[0]])?.rows).toHaveLength(2)
    expect(goOn(t, [five[1], five[2]])).toBeUndefined()
    expect(goOn(t, [])).toBeUndefined()
  })

  it('is not there where there is no line to go by', () => {
    expect(sameAgain(LIGHTS, [])).toEqual([])
  })

  it('leaves the column that counts by itself out', () => {
    const t = { columns: [{ id: 'n', label: 'No.' }, ...LIGHTS.columns.slice(1, 3)], numbered: 'n' }
    expect(boxesOf(t).map((c) => c.id)).toEqual(['location', 'type'])
    expect(newLine(t)).toEqual({ location: '', type: '' })
    expect(sameAgain(t, [{ location: 'Hall 1', type: 'Exit sign' }])).toEqual([{ location: 'Hall 2', type: 'Exit sign' }])
  })
})

describe('what is offered for a box of a table', () => {
  const rows = [{ make: 'Acme' }, { make: 'Bright' }, { make: 'Acme' }]
  it('has what it nearly always says first, and then what the other lines say, the last of them first', () => {
    expect(offers({ id: 'make', label: 'Make', usual: 'None' }, rows)).toEqual(['None', 'Acme', 'Bright'])
    expect(offers({ id: 'kind', label: 'Kind', type: 'select', options: ['', 'A', 'B'], usual: 'B' }, [])).toEqual(['B', 'A'])
  })
  it('never has the number of another line, nor what was read on it', () => {
    expect(offers({ id: 'ref', label: 'Ref.' }, [{ ref: 'EL1' }])).toEqual([])
    expect(offers({ id: 'lux', label: 'Light level' }, [{ lux: '1.4' }])).toEqual([])
    expect(isResult({ id: 'lux', label: 'Light level' })).toBe(true)
  })
  it('never has what was read on another circuit of a board', () => {
    const line = Object.fromEntries(CIRCUIT_COLS.map((c) => [c.id, '0.42']))
    // the voltage a test was made at and a remark are not readings, and are offered as they always were
    const given = CIRCUIT_COLS.filter((c) => isReading(c) && offers(c, [line], [], {}).includes('0.42')).map((c) => c.id)
    expect(given).toEqual(['irV', 'remarks'])
    expect(offers(CIRCUIT_COLS.find((c) => c.id === 'desc')!, [{ desc: 'Lights' }], [], {})).toContain('Lights')
  })
  it('has the highest Zs of another circuit only where the device is the same', () => {
    const [maxZs, was] = [CIRCUIT_COLS.find((c) => c.id === 'maxZs')!, { bs: 'BS EN 60898', type: 'B', rating: '6', maxT: '0.4', maxZs: '7.28' }]
    expect(offers(maxZs, [was], [], { ...was, maxZs: '' })).toContain('7.28')
    expect(offers(maxZs, [was], [], { ...was, rating: '32', maxZs: '' })).not.toContain('7.28')
  })
  it('leaves out what is in the box already', () => {
    expect(offers({ id: 'make', label: 'Make' }, [rows[1]], [], rows[1])).toEqual([])
  })
})

describe('headings over several columns', () => {
  it('stand over the first box of each, but for the one that counts by itself', () => {
    const t: Pick<Table, 'columns' | 'numbered' | 'groups'> = { columns: ['n', 'where', 'make', 'voc', 'isc', 'rem'].map((id) => ({ id, label: id })), numbered: 'n', groups: [['Panels', 3], ['Test', 2], ['', 1]] }
    expect([...headsOver(t)]).toEqual([['where', 'Panels'], ['voc', 'Test'], ['rem', '']])
  })
})

describe('the boxes of a line on a phone', () => {
  const at = (cols: ColumnDef[], heads: [string, string][] = []) => twoToALine(cols, new Map(heads)).map((x) => [x.full, x.last])
  it('are two beside each other, but for a long one that begins a line', () => {
    expect(at([{ id: 'a', label: 'a', w: 3 }, { id: 'b', label: 'b', w: 9 }, { id: 'c', label: 'c', w: 9 }, { id: 'd', label: 'd', w: 3 }, { id: 'e', label: 'e', w: 3 }])).toEqual([[false, 1], [false, 1], [true, 2], [false, 4], [false, 4]])
    // the widths are only of use against each other: on a form that gives its columns big ones, none of these is long
    expect(at([{ id: 'a', label: 'a', w: 14 }, { id: 'b', label: 'b', w: 15 }, { id: 'c', label: 'c', w: 13 }, { id: 'd', label: 'd', w: 13 }])).toEqual([[false, 1], [false, 1], [false, 3], [false, 3]])
  })
  it('have the whole width for a sentence, and where one would stand alone in half of it', () => {
    expect(at([{ id: 'item', label: 'Item', w: 3 }, { id: 'fault', label: 'What was wrong', w: 12 }, { id: 'done', label: 'Put right', type: 'tick', w: 3 }, { id: 'how', label: 'How', w: 6 }, { id: 'cert', label: 'Certificate', w: 4 }])).toEqual([[true, 0], [true, 1], [false, 3], [false, 3], [true, 4]])
    // a mark to tap is no better for being as wide as the page
    expect(at([{ id: 'done', label: 'Put right', type: 'tick' }])).toEqual([[false, 0]])
  })
  it('grow with what is typed where more than a word or two goes in them', () => {
    const grows = twoToALine([{ id: 'n', label: 'Ref.', w: 3 }, { id: 'where', label: 'Where', w: 9 }, { id: 'on', label: 'Tested', type: 'date', w: 9 }, { id: 'zs', label: 'Zs', w: 3 }], new Map()).map((x) => !!x.grows)
    expect(grows).toEqual([false, true, false, false])
  })
  it('begin a line of their own after a heading, and where there are many answers to press', () => {
    const answers: ColumnDef = { id: 'c', label: 'c', type: 'select', options: ['Visual only', 'Full test', 'Not tested'] }
    expect(at([{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }, answers, { id: 'd', label: 'd' }], [['b', 'Test']])).toEqual([[true, 0], [true, 1], [true, 2], [true, 3]])
    expect(twoToALine([{ id: 'b', label: 'b' }], new Map([['b', 'Test']]))[0].head).toBe('Test')
  })
  it('have the whole width for a list with an answer that half of it would cut short', () => {
    const kinds = (...options: string[]): ColumnDef => ({ id: 'type', label: 'Type', type: 'select', options })
    const line = (type: ColumnDef): ColumnDef[] => [{ id: 'no', label: 'No.', w: 3 }, { id: 'zone', label: 'Zone', w: 3 }, type, { id: 'where', label: 'Where', w: 4 }]
    expect(at(line(kinds('Smoke detector', 'Heat detector', 'Sounder', 'Beacon', 'Call point')))).toEqual([[false, 1], [false, 1], [false, 3], [false, 3]])
    expect(at(line(kinds('Smoke detector', 'Heat detector', 'Sounder', 'Beacon', 'Optical beam smoke detector')))).toEqual([[false, 1], [false, 1], [true, 2], [true, 3]])
  })
})

describe('the room a box has in a table on a wide screen', () => {
  const least = (cols: ColumnDef[], rows?: Record<string, string>[]) => widthsOf(cols, rows).map(Math.round)
  const written = (n: number, w: number): ColumnDef[] => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, label: `x${i}`, w }))
  it('goes by how wide its column is said to be', () => {
    expect(least([{ id: 'no', label: 'No.', w: 3 }, { id: 'where', label: 'Where', w: 8 }, { id: 'ok', label: 'Works', type: 'tick', w: 9 }])).toEqual([46, 120, 46])
    expect(slides(CIRCUIT_COLS)).toBe(true)
    expect(widthsOf(CIRCUIT_COLS)[CIRCUIT_COLS.findIndex((c) => c.id === 'desc')]).toBe(165)
  })
  it('is no wider for a form that gives all of its columns big ones, where there are more than fit', () => {
    const many: ColumnDef[] = [{ id: 'id', label: 'ID', w: 12 }, { id: 'what', label: 'What', w: 24 }, ...written(9, 14), { id: 'ohms', label: 'Ω', w: 6 }]
    expect(least(many)).toEqual([86, 171, ...Array(9).fill(100), 46])
    // the same few of them have the room that they ask for
    expect(least(written(3, 14))).toEqual([210, 210, 210])
  })
  it('is enough for what is in it already, up to a point', () => {
    const cols: ColumnDef[] = [{ id: 'ref', label: 'Ref.', w: 3 }, { id: 'notes', label: 'Notes', w: 4 }, { id: 'on', label: 'Tested', type: 'date' }]
    expect(least(cols, [{ ref: 'EL-1', notes: '' }, { ref: 'B01-LUM-014', notes: 'Behind the shelving at the far end of the store room' }])).toEqual([113, 250, 136])
    // a figure with its end cut off is another figure
    for (const v of ['500', '1000', '0.49', '12.5', '>999', 'N/A']) expect(widthsOf([{ id: 'v', label: 'v', w: 3 }], [{ v }])[0], v).toBeGreaterThanOrEqual(wideOf(v))
  })
  it('is enough for the longest answer of a list, and for less of it where there are more boxes than fit', () => {
    const type: ColumnDef = { id: 'type', label: 'Type', type: 'select', options: ['Heat detector', 'Sounder and visual alarm device'] }
    expect(least([type, ...written(3, 3)])[0]).toBe(255)
    expect(least([type, ...written(9, 3)])[0]).toBe(170)
  })
  it('gives way, where there are few boxes, before the end of a line is out of sight, but never cuts a number short', () => {
    const cols: ColumnDef[] = [{ id: 'no', label: 'No.', w: 3 }, { id: 'type', label: 'Type', type: 'select', options: ['Heat detector', 'Sounder and visual alarm device'] }, { id: 'where', label: 'Where', w: 4 }, { id: 'ok', label: 'Works', type: 'tick' }]
    const rows = [{ no: 'B01-AL-001', where: 'Behind the shelving at the far end of the store room' }]
    expect(least(cols, rows)).toEqual([104, 255, 250, 46])
    expect(leastsOf(cols, rows).map(Math.round)).toEqual([104, 255, 120, 46])
    expect(leastsOf(cols)).toEqual([46, 255, 60, 46])
  })
  it('gives way last of all with what a line is known by, and first with a wide box that has nothing in it', () => {
    const cols: ColumnDef[] = [{ id: 'what', label: 'Circuit', w: 4 }, { id: 'notes', label: 'Observations', w: 15 }]
    const rows = [{ what: 'Socket-outlets downstairs', notes: '' }]
    expect(least(cols, rows)).toEqual([195, 225])
    expect(leastsOf(cols, rows).map(Math.round)).toEqual([195, 120])
  })
  it('is made more once something that is put in it does not fit, and for no more than a few words', () => {
    expect(isTight(46, '1000')).toBe(true)
    expect(isTight(46, '32')).toBe(false)
    expect(isTight(250, 'Behind the shelving at the far end of the store room')).toBe(false)
  })
  it('lets a sentence of a line that is always there go on to the next line of its box', () => {
    const cols: ColumnDef[] = [{ id: 'reading', label: 'Reading' }, { id: 'one', label: 'Class I' }, { id: 'how', label: 'How', type: 'select', options: ['By measurement, or by calculation'] }]
    const rows = [{ reading: 'Insulation resistance', one: '1.0', how: '' }, { reading: 'Earth continuity, for a lead of up to 5 metres', one: '0.1', how: 'By measurement, or by calculation' }]
    expect([...sentencesIn(cols, rows)]).toEqual(['reading'])
  })
})

describe('whether a line has been filled in', () => {
  it('goes by what is on it besides what it began with', () => {
    expect(saysMore(LIGHTS, { ref: 'A' }, { ref: 'A' })).toBe(false)
    expect(saysMore(LIGHTS, { ref: 'A', func: '✓' }, { ref: 'A' })).toBe(true)
  })
})
