import { describe, expect, it } from 'vitest'
import { buildDemo } from './demo'
import { billExtras, keepExtras, newExtra, orderWords, usedToBill } from './extras'
import { count, includedIn, several } from './included'
import { takeOff } from './materials'
import { newProject } from './ops'
import { addPaper, addPart, billHours, billOf, dropPaper, hoursToBill, linesOf, owing, paperId, paperRows, setInvoiceStep, setPaid, setQuoteStep, sumsFor, usedTwice } from './papers'
import { cellsOf, costOf, findLines, listCsv, listLines, ownKey, pricesFrom } from './pricelist'
import { logDay } from './progress'
import { goesOn, included, makeInvoice, newQuote, priceUp, standsFor, tradeOf } from './quote'
import type { Project, ProjectMeta, Quote, Trade } from './types'

const T = (more: Partial<Trade> = {}): Trade => ({ ...tradeOf({} as never), ...more })
const line = (price: number, text = 'Work') => ({ id: text, text, qty: 1, price })
/** A quote for this much before VAT, on a job with nothing drawn. */
function quoted(net: number, more: Partial<Quote> = {}): { p: Project; q: Quote; t: Trade } {
  const p = newProject('Garage')
  const t = T({ vat: 20 })
  const q = addPaper(p, 'quote', t)
  Object.assign(q, { lines: [line(net)] }, more)
  return { p, q, t }
}
const sent = (p: Project, q: Quote, t: Trade, to: 'sent' | 'paid') => setInvoiceStep(p, q, to, sumsFor(p, q, 'invoice', t.prices), t, '2027-02-01')
const rows = (p: Project, t: Trade) => paperRows([{ id: p.id, name: p.name, clientName: '', siteAddress: '', ref: '', papers: linesOf(p, t) } as unknown as ProjectMeta], '2027-02-02')

describe('money asked for before the end', () => {
  it('is taken off the last invoice, so that all of them come to the quote to the penny', () => {
    const { p, q, t } = quoted(1000.01)
    const whole = priceUp(p, q, {}).total
    const a = addPart(p, q, 'deposit', 333.33, 'Deposit, a third of quote Q0001', t)
    const b = addPart(p, q, 'part', 200, 'First fix', t)
    makeInvoice(q, t)
    const last = billOf(p, q, priceUp(p, q, {}), {})
    expect(last.less.map((x) => [x.part, x.net])).toEqual([['deposit', 333.33], ['part', 200]])
    expect(last.net).toBe(466.68)
    expect(Math.round((last.total + [a, b].reduce((n, x) => n + priceUp(p, x, {}).total, 0)) * 100) / 100).toBe(whole)
    expect(rows(p, t).find((r) => r.kind === 'invoice' && r.line.id === paperId(q))?.total).toBe(last.total)
    // the quote itself is still for the whole of it
    expect(rows(p, t).find((r) => r.kind === 'quote')?.total).toBe(whole)
  })
  it('has the figure before VAT in its line in the list, for the whole quote and for each invoice', () => {
    const { p, q, t } = quoted(1240)
    addPart(p, q, 'deposit', 400, 'Deposit', t)
    makeInvoice(q, t)
    const [first, deposit] = linesOf(p, t)
    expect([first.net, first.total, first.invoice?.net, first.invoice?.total]).toEqual([1240, 1488, 840, 1008])
    // one that is for all of it says so once
    expect([deposit.net, deposit.total, deposit.invoice?.net]).toEqual([400, 480, undefined])
    // with the customer accounting for the VAT, what they are asked for is the figure before it
    const other = quoted(1000, { reverse: true })
    expect(linesOf(other.p, other.t)[0]).toMatchObject({ net: 1000, total: 1000 })
  })
  it('does not say that the job is invoiced, or paid for', () => {
    const { p, q, t } = quoted(1000)
    setQuoteStep(p, q, 'accepted', priceUp(p, q, {}), t)
    const a = addPart(p, q, 'deposit', 300, 'Deposit', t)
    sent(p, a, t, 'paid')
    expect(p.status).toBe('booked')
    makeInvoice(q, t)
    sent(p, q, t, 'sent')
    expect(p.status).toBe('invoiced')
    expect(q.invoice!.total).toBe(840)
    sent(p, q, t, 'paid')
    expect(p.status).toBe('paid')
    expect(owing(rows(p, t)).owed).toBe(0)
  })
  it('keeps the job from being paid for while a deposit is still owed', () => {
    const { p, q, t } = quoted(1000)
    const a = addPart(p, q, 'deposit', 300, 'Deposit', t)
    sent(p, a, t, 'sent')
    makeInvoice(q, t)
    sent(p, q, t, 'paid')
    expect(p.status).toBe('invoiced')
    setPaid(p, a, 360, sumsFor(p, a, 'invoice', {}), t)
    expect(p.status).toBe('paid')
  })
  it('goes back on the last invoice when the first is deleted', () => {
    const { p, q, t } = quoted(1000)
    const a = addPart(p, q, 'deposit', 300, 'Deposit', t)
    makeInvoice(q, t)
    expect(sumsFor(p, q, 'invoice', {}).net).toBe(700)
    dropPaper(p, paperId(a))
    expect(sumsFor(p, q, 'invoice', {}).net).toBe(1000)
  })
})

describe('the date on it', () => {
  it('is the day it goes, unless one was put on by hand', () => {
    const { p, q, t } = quoted(100, { date: '2027-01-04' })
    expect(goesOn(q, 'quote', '2027-01-20').date).toBe('2027-01-20')
    setQuoteStep(p, q, 'sent', priceUp(p, q, {}), t, '2027-01-20')
    expect(q.date).toBe('2027-01-20')
    // sent again later: the date is still the day it was given
    expect(goesOn(q, 'quote', '2027-02-20').date).toBe('2027-01-20')
    makeInvoice(q, t)
    Object.assign(q.invoice!, { date: '2027-01-31', dated: true })
    setInvoiceStep(p, q, 'sent', sumsFor(p, q, 'invoice', {}), t, '2027-02-09')
    expect(q.invoice!.date).toBe('2027-01-31')
  })
  it('lets one that has run out stand for longer', () => {
    const { p, q, t } = quoted(100, { date: '2027-01-04', dated: true })
    setQuoteStep(p, q, 'sent', priceUp(p, q, {}), t, '2027-01-04')
    standsFor(q, 30, '2027-03-01')
    expect(linesOf(p, t)[0]).toMatchObject({ date: '2027-01-04', until: '2027-03-31' })
  })
  it('counts a quote that has run out as still waited for, and finds a number used twice', () => {
    const { p, q, t } = quoted(100, { date: '2026-01-04', dated: true })
    setQuoteStep(p, q, 'sent', priceUp(p, q, {}), t, '2026-01-04')
    const b = addPaper(p, 'quote', t, 'Another')
    expect(b.number).toBe(q.number)
    const all = rows(p, t)
    expect(all.find((r) => r.line.id === paperId(q))?.state).toBe('old')
    expect(owing(all).waiting).toBe(120)
    expect(usedTwice(all).size).toBe(2)
    b.number = 'Q0099'
    expect(usedTwice(rows(p, t)).size).toBe(0)
  })
})

describe('what is in the daily log goes on the invoice', () => {
  const worked = () => {
    const p = newProject('Day work')
    for (const [date, hours] of [['2027-01-04', 8], ['2027-01-05', 7.5]] as const) logDay(p, { date, engineer: 'Alex Carter', hours, people: 1, notes: '', holdUps: '', stages: {} })
    return p
  }
  it('the hours, once, and the ones of the days after that when there are some', () => {
    const p = worked()
    const q = addPaper(p, 'invoice', T())
    expect(hoursToBill(p)).toBe(15.5)
    billHours(p, q)
    expect([q.hours, hoursToBill(p)]).toEqual([15.5, 0])
    logDay(p, { date: '2027-01-06', engineer: 'Alex Carter', hours: 4, people: 1, notes: '', holdUps: '', stages: {} })
    expect(hoursToBill(p)).toBe(4)
    billHours(p, q, false)
    expect([q.hours, hoursToBill(p)]).toEqual([15.5, 0])
    dropPaper(p, paperId(q))
    expect(hoursToBill(p)).toBe(19.5)
  })
  it('stays with the day when what the day says is put right', () => {
    const p = worked()
    const q = addPaper(p, 'invoice', T())
    billHours(p, q)
    const d = p.progress!.days[0]
    logDay(p, { date: d.date, engineer: d.engineer, hours: 9, people: 1, notes: 'Second fix', holdUps: '', stages: {} }, d.id)
    expect(hoursToBill(p)).toBe(0)
  })
  it('what was used, with the price and mark-up where there is one, until the line is taken off again', () => {
    const p = worked()
    keepExtras(p, [{ ...newExtra('used'), text: ' MK blank plate ', qty: 3 }, { ...newExtra('used'), text: 'Fixings' }, { ...newExtra('order'), text: 'Trunking, 3 m', qty: 2 }, newExtra('used')])
    expect(p.extras!.map((x) => x.text)).toEqual(['MK blank plate', 'Fixings', 'Trunking, 3 m'])
    const t = T({ prices: { [ownKey('MK Blank Plate')]: { cost: 2 } }, markup: 50 })
    const q = addPaper(p, 'invoice', t)
    billExtras(p, q, t)
    expect(q.lines.map((l) => [l.text, l.qty, l.price])).toEqual([['MK blank plate', 3, 3], ['Fixings', 1, 0]])
    expect(usedToBill(p)).toEqual([])
    q.lines = q.lines.slice(1)
    expect(usedToBill(p).map((x) => x.text)).toEqual(['MK blank plate'])
    expect(orderWords(p, [])).toContain('2 × Trunking, 3 m')
  })
})

describe('what a price takes in, in words', () => {
  const p = buildDemo()
  const t = T()
  it('names the rooms, counts the points by what people call them, and says that it is tested', () => {
    const q = newQuote(t)
    const words = included(p, q, priceUp(p, q, {}))
    const heads = words.split('\n').map((x) => x.split(':')[0])
    expect(heads[0]).toBe('Rooms')
    expect(heads).toContain('Sockets and power')
    expect(heads[heads.length - 1]).toBe('Testing')
    expect(words).toMatch(/Rooms: .*Kitchen/)
    expect(words).toMatch(/\d+ double sockets/)
    expect(words).toMatch(/consumer unit, \d+ way/)
    expect(words).not.toMatch(/undefined|£/)
  })
  it('leaves out what has been taken out of the price', () => {
    const q = { ...newQuote(t), skip: takeOff(p).filter((r) => r.group === 'board' || r.kind?.startsWith('socket')).map((r) => r.key) }
    const words = included(p, q, priceUp(p, q, {}))
    expect(words).not.toMatch(/consumer unit|double socket/)
  })
  it('says only where, and that it is tested, when every line is on the page', () => {
    const q: Quote = { ...newQuote(t), detail: 'lines' }
    expect(included(p, q, priceUp(p, q, {})).split('\n').map((x) => x.split(':')[0])).toEqual(['Rooms', 'Testing'])
  })
  it('has nothing to say where nothing is counted, and keeps what was typed in its place', () => {
    const q: Quote = { ...newQuote(t), plain: true, lines: [line(80)] }
    expect(included(p, q, priceUp(p, q, {}))).toBe('')
    expect(included(p, { ...q, includes: 'One new light' }, priceUp(p, q, {}))).toBe('One new light')
  })
  it('keeps the rooms it was sent with', () => {
    const own = structuredClone(p)
    const q = addPaper(own, 'quote', t)
    setQuoteStep(own, q, 'sent', priceUp(own, q, {}), t)
    const was = included(own, q, priceUp(own, q, {}))
    for (const b of own.buildings) for (const l of b.levels) for (const r of l.rooms) r.name = 'Something else'
    expect(included(own, q, priceUp(own, q, {}))).toBe(was)
  })
  it('has the plural of things as it is said', () => {
    expect(['light switch', 'double socket', 'ceiling fan with light', '3-pole switch (fan isolator)', 'junction box', 'underfloor heating'].map(several)).toEqual(['light switches', 'double sockets', 'ceiling fans with light', '3-pole switches (fan isolator)', 'junction boxes', 'underfloor heating'])
    expect(includedIn('total', [{ group: 'item', kind: 'ev', label: 'EV charge point', qty: 1 }, { group: 'item', kind: 'tv', label: 'TV', qty: 2 }])).toMatch(/2 TV outlets[^]*1 EV charger/)
    expect(includedIn('total', [{ group: 'item', kind: 'batten', label: 'LED batten / linear', qty: 2 }, { group: 'item', kind: 'hob', label: 'Hob / oven', qty: 1 }])).toMatch(/Lights: 2 LED battens\n[^]*1 hob or oven/)
    expect([count(2, 'Hob or oven'), count(2, 'Gate or barrier'), count(2, 'Boiler supply'), count(1, 'Underfloor heating'), count(2, 'Battery storage')]).toEqual(['2 hobs or ovens', '2 gates or barriers', '2 boiler supplies', 'underfloor heating', 'battery storage in 2 places'])
    expect([count(1, '3-pole switch'), count(2, '3-pole switch'), count(12, '3-pole switch'), count(1, 'Dimmer')]).toEqual(['one 3-pole switch', 'two 3-pole switches', '12 3-pole switches', '1 dimmer'])
  })
})

describe('the price list', () => {
  it('has everything that can go on a drawing, and what is priced already', () => {
    const lines = listLines({ [ownKey('Skip')]: { cost: 240 }, 'cable:Twin and earth — 2.5/1.5 mm²': { cost: 0.9 } })
    expect(lines.find((l) => l.key === 'item:socket2')).toMatchObject({ group: 'item', guess: true })
    expect(lines.find((l) => l.label === 'Skip')).toMatchObject({ group: 'own', cost: 240 })
    expect(lines.find((l) => l.group === 'cable')?.metre).toBe(true)
    expect(new Set(lines.map((l) => l.key)).size).toBe(lines.length)
  })
  it('finds a thing by what it is called on site', () => {
    const keys = findLines(listLines({}), 'twin sock').map((l) => l.key)
    expect(keys).toContain('item:socket2')
    expect(keys).not.toContain('item:downlight')
  })
  it('comes back from a spreadsheet as it went out', () => {
    const prices = { 'item:socket2': { cost: 4.2, mins: 30 }, 'item:switch2:two-way': { cost: 6 }, 'cable:Twin and earth, brown — 2.5/1.5 mm²': { cost: 0.91 }, [ownKey('Skip, 6 yards')]: { cost: 240 } }
    const csv = listCsv(listLines(prices)).map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(',')).join('\r\n')
    const got = pricesFrom(cellsOf(csv))!
    expect(got.prices).toEqual(prices)
    expect([got.known, got.own]).toEqual([3, 1])
  })
  it('takes anybody’s list with a column for what it is and one for what it costs', () => {
    const got = pricesFrom(cellsOf('Trade list January\nCode;Description;Net price\nA1;Downlight;£7.40\nB2;"Blank plate; white";1,250.5\nC3;No price;\n'))!
    expect(got.prices).toEqual({ 'item:downlight': { cost: 7.4 }, 'own:Blank plate; white': { cost: 1250.5 } })
    expect(pricesFrom(cellsOf('some words\nand some more'))).toBeUndefined()
  })
  it('reads the list that Materials makes, and does not take what they all come to for the price of one', () => {
    const got = pricesFrom(cellsOf('Section,Item,Quantity,Unit,Cost each £,Cost £\nProtective devices,RCBO B32 A 30 mA type A,3,no.,18.5,55.5'))!
    expect(got.prices).toEqual({ 'device:RCBO B32 A 30 mA type A': { cost: 18.5 } })
  })
  it('reads boxes with quotes and new lines in them', () => {
    expect(cellsOf('a,"b ""c"" d","e\nf"\n\n1,2,3')).toEqual([['a', 'b "c" d', 'e\nf'], ['1', '2', '3']])
  })
  it('knows what something typed in costs', () => {
    expect(costOf({ 'item:socket2': { cost: 4 }, [ownKey('Skip')]: { cost: 240 } }, 'double socket')).toBeUndefined()
    expect(costOf({ 'item:socket2': { cost: 4 }, [ownKey('Skip')]: { cost: 240 } }, 'skip')).toBe(240)
    expect(costOf({}, '')).toBeUndefined()
  })
})
