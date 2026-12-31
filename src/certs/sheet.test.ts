// A page taken apart by what is drawn on it. The forms in here are made up, and drawn the way EasyCert draws its own.

import { describe, expect, it } from 'vitest'
import { fakeSheet } from './fakeSheet'
import { linesOf, sheetOf, textOf, wide, type Answer } from './sheet'

const answers = (all: readonly Answer[]) => all.map((a) => [a.label, a.side, textOf(a.words)])

describe('a page of a form', () => {
  it('comes apart into its title and its panels, with what is written beside each box', () => {
    const s = fakeSheet('RECORD OF A VISIT')
    s.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 80, 20, 180, 'Pat Lowe').box('Telephone:', 380, 20, 120, '01632 960102')
    s.panel('2', 'DETAILS OF THE VISIT', 80).box('Date:', 80, 20, 80, '01/06/2026').box('What for:', 80, 40, 300, 'A look round')
    const got = sheetOf(s.page)
    expect(got.title).toBe('RECORD OF A VISIT')
    expect(got.panels.map((p) => [p.no, p.title])).toEqual([['1', 'DETAILS OF THE CLIENT'], ['2', 'DETAILS OF THE VISIT']])
    expect(answers(got.panels[0].answers)).toEqual([['Client', 'left', 'Pat Lowe'], ['Telephone', 'left', '01632 960102']])
    expect(answers(got.panels[1].answers)).toEqual([['Date', 'left', '01/06/2026'], ['What for', 'left', 'A look round']])
    expect(got.lost).toEqual([])
  })

  it('comes apart just the same where its colours came out a step or two off, and has nothing on it where they are other ones', () => {
    const off = (by: number) => {
      const s = fakeSheet('RECORD')
      s.panel('4', 'DETAILS', 90).box('Client:', 80, 20, 180, 'Pat Lowe').table(10, 40, [[['No'], 40], [['What'], 200, true]], [['1', 'Lamp']])
      const out = (c: string) => `#${[1, 3, 5].map((i) => { const n = parseInt(c.slice(i, i + 2), 16); return (n < by ? n + by : n - by).toString(16).padStart(2, '0') }).join('')}`
      for (const b of s.page.boxes) Object.assign(b, { fill: out(b.fill), ...(b.edge ? { edge: out(b.edge) } : {}) })
      for (const l of s.page.lines) l.ink = out(l.ink)
      return sheetOf(s.page).panels.map((q) => [q.no, q.title, answers(q.answers), q.tables.map((t) => t.cells.map((c) => textOf(c.words)))])
    }
    expect(off(0)).toEqual([['4', 'DETAILS', [['Client', 'left', 'Pat Lowe']], [['Lamp']]]])
    expect(off(2)).toEqual(off(0))
    expect(off(30)).toEqual([])
  })

  it('has a label that is over its box or after it, and one that goes on over two lines', () => {
    const s = fakeSheet('RECORD')
    s.panel('1', 'WORK', 140).box('What was done:', 10, 36, 500, 'New lamp', { side: 'over' }).box('It was left working', 10, 60, 12, '✓', { h: 12, side: 'right' }).box('It was left off', 10, 80, 12, 'N/A', { h: 12, side: 'right' })
    s.say('How long the lamp', 30, 168)
    s.say('is said to last:', 30, 178)
    s.box('', 120, 100, 100, '5 years', { h: 22 })
    const [q] = sheetOf(s.page).panels
    expect(answers(q.answers)).toEqual([['What was done', 'over', 'New lamp'], ['It was left working', 'right', '✓'], ['It was left off', 'right', 'N/A'], ['How long the lamp is said to last', 'left', '5 years']])
    expect(q.answers[1].words[0].tick).toBe(true)
  })

  it('says under which small heading a box is, and what the line over it says', () => {
    const s = fakeSheet('RECORD')
    s.panel('1', 'SUPPLY', 100)
    s.say('Main switch', 24, 88, 7)
    s.box('Type:', 60, 32, 60, 'A')
    s.say('Bonding', 24, 118, 7)
    s.box('Type:', 60, 62, 60, 'B')
    const [q] = sheetOf(s.page).panels
    expect(q.answers.map((a) => [a.label, a.under, textOf(a.words)])).toEqual([['Type', 'Main switch', 'A'], ['Type', 'Bonding', 'B']])
  })

  it('keeps an answer whole that runs over the edge of its box, and what was written on several lines in order', () => {
    const s = fakeSheet('RECORD')
    s.panel('1', 'PLACE', 100).box('Address:', 80, 20, 60, '7 Example Terrace\nSampleton\nZZ1 2AB', { h: 44 }).box('By:', 300, 20, 30, 'Somebody with a long name')
    const [q] = sheetOf(s.page).panels
    expect(linesOf(q.answers[0].words).map((l) => textOf(l))).toEqual(['7 Example Terrace', 'Sampleton', 'ZZ1 2AB'])
    expect(textOf(q.answers[1].words)).toBe('Somebody with a long name')
  })

  it('keeps an answer whole that has more lines than its box has room for, and the title or the next box that they run over', () => {
    const s = fakeSheet('RECORD')
    s.panel('1', 'PLACE', 76).box('Client:', 80, 20, 200, 'Pat Lowe\n7 Example Terrace\nSampleton').box('Of:', 80, 36, 200, 'A house').box('For:', 80, 58, 200, 'One\nTwo\nThree')
    s.panel('2', 'THE WORK', 60).box('What:', 80, 20, 200, 'New lamp')
    const [a, b] = sheetOf(s.page).panels
    expect(a.answers.map((x) => linesOf(x.words).map((l) => textOf(l)))).toEqual([['Pat Lowe', '7 Example Terrace', 'Sampleton'], ['A house'], ['One', 'Two', 'Three']])
    expect([b.no, b.title, answers(b.answers)]).toEqual(['2', 'THE WORK', [['What', 'left', 'New lamp']]])
  })

  it('has a tick in the box that it is in, where that lies under the numbered corner', () => {
    const s = fakeSheet('RECORD')
    s.panel('3', 'CHECKS', 60).box('It works', 10, 17, 20, '✓', { side: 'right' }).box('It is clean', 10, 36, 20, '✓', { side: 'right' })
    const [q] = sheetOf(s.page).panels
    expect([q.no, q.title, answers(q.answers)]).toEqual(['3', 'CHECKS', [['It works', 'right', '✓'], ['It is clean', 'right', '✓']]])
  })

  it('has what is close up against a little box as its words, before the end of something far off, and keeps the second line of what is in it', () => {
    const s = fakeSheet('RECORD')
    s.panel('3', 'CHECKS', 60).box('The name is on show', 10, 20, 26, '', { h: 14, side: 'right' }).box('Faults are written down', 300, 20, 26, '', { h: 14, side: 'right' })
    // a number that is longer than its box, in the middle of it, over what is printed beside that
    s.say('01632', 30.5, 91, 10)
    s.say('960101', 28, 102.6, 10)
    s.say('at the panel', 60, 100.4, 9)
    s.say('see over', 180, 90, 9)
    const [q] = sheetOf(s.page).panels
    expect(answers(q.answers)).toEqual([['The name is on show at the panel', 'right', '01632 960101'], ['Faults are written down', 'right', '']])
    expect(q.loose).toEqual(['see over'])
  })

  it('has every line that is printed on a panel, with nothing in it of what was filled in', () => {
    const s = fakeSheet('RECORD')
    s.panel('3', 'DECLARATION', 90).words('I have looked at all of it,\nand it was as it should be.', 4, 28).box('Name:', 60, 54, 120, 'Alex Stone').box('Date:', 260, 54, 80, '01/06/2026')
    const [q] = sheetOf(s.page).panels
    expect(q.printed.map((x) => x.said)).toEqual(['I have looked at all of it,', 'and it was as it should be.', 'Name: Date:'])
    expect(q.printed.map((x) => x.y)).toEqual([...q.printed.map((x) => x.y)].sort((a, b) => a - b))
  })

  it('has a picture in the box that it stands in, a little bigger than that or not, and any other by itself', () => {
    const s = fakeSheet('RECORD')
    s.panel('1', 'SIGNED', 60).box('Signature:', 80, 20, 100, '', { h: 22 }).pic('signature').pic('signature', { x: 90, y: 66, w: 120, h: 50 }).pic('photo', { x: 300, y: 300, w: 200, h: 150 }).pic('paper', { x: 0, y: 0, w: 300, h: 190 })
    const got = sheetOf(s.page)
    expect(got.panels[0].answers[0].pics.map((p) => p.w)).toEqual([50, 120])
    expect(got.pics.map((p) => p.w)).toEqual([200, 300])
  })

  it('has a figure that is too long for its box in that box, and not in the one before it or with what is printed there', () => {
    const s = fakeSheet('RECORD')
    s.panel('1', 'READINGS', 60).box('Fault current:', 100, 20, 34).box('Loop:', 240, 20, 34).box('', 276, 20, 34, '').box('Name:', 370, 20, 60, 'Somebody with a long name')
    // each stands in the middle of its box, the first of them before the unit that is printed there
    s.say('kA', 142, 90, 10)
    s.say('123.45', 115.7, 90, 10)
    s.say('123456.7', 292.1, 90, 10)
    const [q] = sheetOf(s.page).panels
    expect(answers(q.answers)).toEqual([['Fault current', 'left', '123.45 kA'], ['Loop', 'left', ''], ['Loop', 'left', '123456.7'], ['Name', 'left', 'Somebody with a long name']])
    expect(q.loose).toEqual([])
  })

  it('knows how wide words are in the letters that these forms are set in', async () => {
    const { jsPDF } = await import('jspdf')
    const doc = new jsPDF().setFont('helvetica', 'normal')
    // it has them to a hundredth of their size
    const all = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i))
    expect(all.filter((c) => Math.abs(wide(c) - doc.getStringUnitWidth(c)) > 0.0075)).toEqual([])
    expect(wide('2.5 mm²')).toBeCloseTo(0.556 * 2 + 0.278 * 2 + 0.833 * 2 + 0.333)
  })
})

describe('a ruled table', () => {
  const drawn = () => {
    const s = fakeSheet('RECORD')
    s.panel('1', 'CIRCUITS', 160).table(10, 24, [[['No.'], 30, true], [['Breaker', 'BS'], 60, true], [['Breaker', 'Type'], 40, true], [['RCD', 'Type'], 40, true]], [['1', '61009', 'B', 'A'], ['2', '60898', 'C', ''], 'Upstairs', ['3', '', '', 'AC']])
    return sheetOf(s.page).panels[0]
  }
  it('has every heading over a column, so that two called the same are told apart', () => {
    const [t] = drawn().tables
    expect(t.cols).toEqual([['No.'], ['Breaker', 'BS'], ['Breaker', 'Type'], ['RCD', 'Type']])
    expect(t.lines).toBe(3)
    expect(t.rows.map((r) => r.cells.map((c) => textOf(c.words)))).toEqual([['1', '61009', 'B', 'A'], ['2', '60898', 'C', ''], [], ['3', '', '', 'AC']])
  })
  it('has a figure in the narrow column that it stands in the middle of, however long it is, and what is written in the wide one before that', () => {
    const s = fakeSheet('RECORD')
    s.panel('1', 'CIRCUITS', 120).table(10, 24, [[['What'], 120, true], [['Kind'], 20, true], [['How many'], 30, true]], [['Cooker', '', '2'], ['A cupboard-by-cupboard', '', '']])
    s.say('A/F/D', 147.2, 108, 10)
    expect(sheetOf(s.page).panels[0].tables[0].rows.map((r) => r.cells.map((c) => textOf(c.words)))).toEqual([['Cooker', 'A/F/D', '2'], ['A cupboard-by-cupboard', '', '']])
  })
  it('knows a heading across the whole of it from a line to be filled in', () => {
    const [t] = drawn().tables
    expect(t.rows[2].said).toEqual(['Upstairs'])
    expect(t.cells.at(-1)).toMatchObject({ over: 'Upstairs', heads: ['RCD', 'Type'] })
  })
  it('says what is printed on a line beside the boxes to fill in', () => {
    const s = fakeSheet('RECORD')
    s.panel('1', 'CHECKS', 100).table(10, 24, [[['Item'], 30], [['What to look at'], 200], [['Outcome'], 60, true]], [['1.1', 'The panel is on', '✓'], ['1.2', 'Nothing is in the way', 'N/A']])
    const [q] = sheetOf(s.page).panels
    expect(q.tables[0].rows.map((r) => [r.said, textOf(r.cells[0].words)])).toEqual([[['1.1', 'The panel is on'], '✓'], [['1.2', 'Nothing is in the way'], 'N/A']])
    // none of it is taken for a box by itself as well
    expect(q.answers).toEqual([])
    expect(q.loose).toEqual([])
  })
})
