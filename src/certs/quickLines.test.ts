import { describe, expect, it } from 'vitest'
import { PICKS, pickId } from './forms'
import { another, asBefore, asksOn, downs, isBad, isBare, likeThat, lineCame, linesOf, lineWords, more, putDown, unitIn } from './quickLines'
import { gapsOn } from './quickSteps'
import { blank, tblKey, type Row } from './schema'
import { boxesOf, isNumber, isResult, newLine, type Table } from './tables'

const table = (pick: string, id: string): Table => PICKS.find((f) => pickId(f) === pick)!.sections.find((x): x is Table => x.kind === 'table' && x.id === id)!
const TABLES = PICKS.flatMap((f) => f.sections.flatMap((x) => (x.kind === 'table' ? [[`${pickId(f)} ${x.id}`, x] as const] : [])))
const pat = table('pat', 'items')
const lights = table('el-monthly', 'fittings')
const ext = table('extinguishers', 'extinguishers')
const works = table('remedial', 'works')
const ids = (list: readonly { id: string }[]) => list.map((c) => c.id)

describe('the lines of every table there is', () => {
  it.each(TABLES)('%s: what is put down at one press is a result, where there was none', (_, t) => {
    const line = newLine(t)
    const all = downs(t, [line])
    const cols = new Set(all.flatMap((x) => x.cols))
    for (const id of cols) expect(isResult(boxesOf(t).find((c) => c.id === id)!), id).toBe(true)
    const done = putDown(t, line, [...cols])
    expect(Object.keys(done).filter((k) => done[k] !== (line[k] ?? '')).sort()).toEqual([...cols].filter((k) => blank(line[k])).sort())
    // what was found on it is left as it was
    const crossed = Object.fromEntries([...cols].map((k) => [k, '✗']))
    expect(putDown(t, { ...line, ...crossed }, [...cols])).toMatchObject(crossed)
    // and nothing that was read is ever among them
    expect([...cols].filter((id) => !boxesOf(t).find((c) => c.id === id)!.type)).toEqual([])
  })
  it.each(TABLES)('%s: every box of a line is asked for or is among the rest of them', (_, t) => {
    const { ask, rest } = asksOn(t, [], newLine(t))
    expect([...ids(ask), ...ids(rest)].sort()).toEqual(ids(boxesOf(t)).sort())
    // nothing it is not finished without is among the rest
    if (!t.fixed) expect(ids(rest).filter((id) => gapsOn(t, newLine(t)).some((c) => c.id === id))).toEqual([])
  })
  it.each(TABLES.filter(([, t]) => !t.fixed))('%s: one more like the last has nothing on it that was found', (_, t) => {
    const last: Row = Object.fromEntries(boxesOf(t).map((c) => [c.id, c.type === 'tick' ? '✓' : c.type === 'select' ? c.options!.find(Boolean)! : c.type === 'date' ? '2026-12-29' : isNumber(c) ? '9' : 'Something']))
    const got = more(t, [last], 3)
    if (!got) return
    expect(got.rows).toHaveLength(4)
    for (const r of got.rows.slice(1)) for (const c of boxesOf(t)) if (isResult(c)) expect(blank(r[c.id]) || r[c.id] === c.usual, c.id).toBe(true)
    const no = boxesOf(t).find(isNumber)
    if (no) expect(got.rows.map((r) => r[no.id])).toEqual(['9', '10', '11', '12'])
  })
})

describe('what is asked of a line', () => {
  it('is what it cannot do without, and whatever has been filled in on the ones before', () => {
    const line = newLine(pat)
    const first = asksOn(pat, [], line)
    expect(ids(first.ask)).toContain('desc')
    expect(ids(first.rest)).toContain('make')
    expect(ids(asksOn(pat, [{ ...line, desc: 'Kettle', make: 'Swan' }], line).ask)).toContain('make')
    // what the job knew by itself is no sign that somebody writes it down
    expect(ids(asksOn(pat, [{ ...line, rid: 'x', desc: 'Kettle', serial: '7' }], line).ask)).not.toContain('serial')
  })
  it('is no earth reading on something that has no earth', () => {
    expect(ids(asksOn(pat, [], { cls: 'I' }).ask)).toContain('earth')
    expect(ids(asksOn(pat, [], { cls: 'II' }).ask)).not.toContain('earth')
    // unless somebody has written one down
    expect(ids(asksOn(pat, [], { cls: 'II', earth: '0.1' }).ask)).toContain('earth')
  })
  it('is what there is to say about it once something was wrong', () => {
    expect(isBad(pat, { visual: '✗' })).toBe(true)
    expect(isBad(pat, { visual: '✓' })).toBe(false)
    expect(ids(asksOn(pat, [], { visual: '✗' }).ask)).toContain('notes')
    expect(ids(asksOn(pat, [], { visual: '✓' }).ask)).not.toContain('notes')
  })
})

describe('a line in a few words', () => {
  it('is its number, what it is, and what else there is to know it by', () => {
    expect(lineWords(pat, { tag: '014', desc: 'Kettle', location: 'Staff kitchen', cls: 'I', earth: '0.08' }, 0)).toEqual({ no: '014', title: 'Kettle', more: 'Staff kitchen · Class I · 0.08 Ω' })
    expect(lineWords(pat, {}, 0)).toEqual({ no: '', title: '', more: '' })
  })
  it('is each figure by the name of its column, where the lines are the form’s own', () => {
    const limits = table('pat', 'passLimits')
    expect(limits.starts!.map((r, i) => lineWords(limits, r, i).more)).toEqual(['Class I 0.1 Ω + R', 'Class I 1.0 MΩ (0.3 MΩ for heating or cooking of 3 kW and over) · Class II and II FE 2.0 MΩ · Class III 0.25 MΩ', 'Class I 5 mA · Class II and II FE 5 mA'])
  })
  it('is what was wrong and how bad, where it is about that', () => {
    expect(lineWords(works, { code: 'C2', fault: 'No bonding to the gas', how: 'Bond fitted' }, 0)).toEqual({ code: 'C2', no: '', title: 'No bonding to the gas', more: 'Bond fitted' })
  })
  it('comes to what is left on it, its result, or what was wrong with it', () => {
    const good = putDown(pat, { desc: 'Kettle', cls: 'I', location: 'Office' }, ids(boxesOf(pat)))
    expect(lineCame(pat, { desc: 'Kettle' })).toMatchObject({ tone: 'warn', says: expect.stringMatching(/^\d+ to fill in$/) })
    expect(lineCame(pat, good)).toEqual({ says: 'Pass', tone: 'ok' })
    expect(lineCame(pat, { ...good, result: 'Fail' })).toMatchObject({ says: 'Fail', tone: 'bad' })
    expect(lineCame(pat, { ...good, polarity: '✗' }).tone).toBe('bad')
  })
  it('has the unit of a reading after it', () => {
    expect(unitIn('Earth continuity (Ω)')).toEqual(['Earth continuity', 'Ω'])
    expect(unitIn('Model (or type)')).toEqual(['Model (or type)', undefined])
  })
})

describe('what is put down for a line, or for all of them', () => {
  it('says how many it is for, all together and one column at a time', () => {
    const rows: Row[] = [{ ref: '1', normal: '✓' }, { ref: '2' }, { ref: '3', normal: '✗' }]
    const all = downs(lights, rows)
    expect(all.find((x) => x.id === 'normal')).toMatchObject({ n: 1, cols: ['normal'] })
    expect(all.find((x) => x.id === 'charge')).toMatchObject({ n: 3 })
    expect(all[0]).toMatchObject({ id: 'all', n: 3 })
    expect(downs(lights, rows.map((r) => putDown(lights, r, all[0].cols)))).toEqual([])
  })
  it('is what was done to the one before, where there is no answer that is the good one', () => {
    const rows: Row[] = [
      { type: 'CO2', codes: 'Basic service', result: 'Pass' },
      { type: 'Water', codes: 'Replaced', result: 'Fail' },
      { type: 'Water' },
    ]
    const col = boxesOf(ext).find((c) => c.id === 'codes')!
    expect(isResult(col) && col.type === 'select').toBe(true)
    // it goes by the last that had nothing wrong with it
    expect(asBefore(ext, rows, 2)).toEqual({ codes: 'Basic service' })
    expect(asBefore(ext, rows, 0)).toEqual({})
    expect(putDown(ext, rows[2], ['codes', 'result'], asBefore(ext, rows, 2))).toEqual({ type: 'Water', codes: 'Basic service', result: 'Pass' })
    // the one after is not given it by the press that is for the good answers alone
    expect(putDown(ext, rows[2], ['codes', 'result'])).toEqual({ type: 'Water', result: 'Pass' })
  })
})

describe('another line', () => {
  it('has the next number and the same place, and is nothing until something is put on it', () => {
    const got = another(pat, [{ tag: 'A007', desc: 'Kettle', location: 'Office', cls: 'I', result: 'Pass' }])
    expect(got.at).toBe(1)
    expect(got.rows[1]).toMatchObject({ tag: 'A008', location: 'Office' })
    expect([got.rows[1].desc ?? '', got.rows[1].cls ?? '', got.rows[1].result ?? '']).toEqual(['', '', ''])
    expect(isBare(pat, got.rows[1], got.rows[1])).toBe(true)
    expect(isBare(pat, { ...got.rows[1], desc: 'Fan' }, got.rows[1])).toBe(false)
  })
  it('takes the first of the empty lines that a form begins with', () => {
    const many = table('meiwc-many', 'works')
    const got = another(many, many.starts!.map((x) => ({ ...x })))
    expect([got.at, got.rows.length]).toEqual([0, many.starts!.length])
    // and those with nothing on them are not lines
    expect(linesOf(many, { [tblKey('works')]: got.rows })).toEqual([])
  })
  it('that is called what one before it was has the rest of what that one is', () => {
    const rows: Row[] = [{ tag: '1', desc: 'Kettle', cls: 'I', sort: 'Portable', earth: '0.08', result: 'Pass' }, { tag: '2' }]
    const desc = boxesOf(pat).find((c) => c.id === 'desc')!
    const got = likeThat(pat, rows, rows[1], desc, 'Kettle')
    expect(got).toMatchObject({ tag: '2', desc: 'Kettle', cls: 'I' })
    // but nothing that was read on it, or what it came to
    expect([got.earth ?? '', got.result ?? '']).toEqual(['', ''])
    expect(likeThat(pat, rows, { tag: '2', cls: 'II' }, desc, 'Kettle').cls).toBe('II')
  })
})
