// Which box of ours each box of theirs is, and what comes of reading one. The forms in here are made up, with only as much on
// them as each test is about: their titles are theirs, as that is how a form is known.

import { describe, expect, it } from 'vitest'
import { asItWas } from './device'
import { copyEasyCert, isEasyCert, MADE_THERE, StaysPdf, type Copied } from './easycert'
import { broken, fakeSheet, type FakeColumn } from './fakeSheet'
import { pickOf } from './forms'
import { isSheet } from './names'
import { allItems, BOARD_FIELDS, boards, chkKey, itemLabel, listKey, observations, sigKey, tblKey, type FormDef, type SectionDef } from './schema'
import { sheetOf, wide, type Answer, type Panel } from './sheet'
import { declaresTheSame, itemFor, lineFor, nearness, r, saysTheSame, type Grid, type Line } from './theirs'
import { THEIRS, titled } from './theirsAll'

type Sheet = ReturnType<typeof fakeSheet>
const read = (...all: Sheet[]): Promise<Copied> => copyEasyCert(all.map((s) => s.page))

// ───────────────────────── the tables ─────────────────────────

const part = <K extends SectionDef['kind']>(f: FormDef, kind: K, id?: string) => f.sections.find((s): s is Extract<SectionDef, { kind: K }> => s.kind === kind && (id === undefined || s.id === id))
const boxOf = (f: FormDef, id: string) => f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).find((x) => x.id === id)
/** Whether there is such a place on a form. */
function isThere(f: FormDef, id: string): boolean {
  const [what, a, b] = id.split(':')
  if (id === 'number') return true
  if (what === 'firm') return ['name', 'address', 'postcode', 'registration', 'phone'].includes(a)
  if (what === 'sig') return a.split('+').every((role) => f.sections.some((s) => s.kind === 'signatures' && s.roles.some((x) => x.id === role))) && ['name', 'position', 'signature', 'date', 'company', 'firmAddress', 'firmPostcode', 'firmReg', 'firmPhone'].includes(b)
  if (what === 'boards' || id === 'board:again') return !!part(f, 'boards')
  if (what === 'board') return !!part(f, 'boards') && BOARD_FIELDS.some((x) => x.id === a)
  if (what === 'obs') return !!part(f, 'observations')
  if (what === 'tbl') {
    const [, sec, n] = /^(.*?)#(\d+)$/.exec(a) ?? ['', a, '0']
    const t = part(f, 'table', sec)
    return !!t?.columns.some((c) => c.id === b) && (!t.fixed || Number(n) < (t.starts ?? []).length)
  }
  if (/^(chk|ask|rem|say)$/.test(what)) {
    const x = part(f, 'checklist', a)?.items.find((y) => y.no === b)
    return !!x && (what !== 'ask' || !!x.asks || !!x.unit)
  }
  return id === 'u/u0' ? !!boxOf(f, 'u') && !!boxOf(f, 'u0') : id.split('+').every((x) => !!boxOf(f, x))
}

describe('where each box of theirs goes', () => {
  it('is on the form that it becomes, for every line there is', () => {
    const wrong: string[] = []
    for (const k of THEIRS) {
      expect(pickOf(k.form), k.form).toBeDefined()
      // two that go by one title have the same lines: which it is goes by what else is on it
      const forms = THEIRS.filter((x) => String(x.title) === String(k.title)).map((x) => pickOf(x.form)!)
      for (const l of k.lines) {
        if (!l.id) expect(l.why, `${k.form}: ${l.label}`).toBeTruthy()
        else if (!forms.some((f) => isThere(f, l.id))) wrong.push(`${k.form}: ${l.label} -> ${l.id}`)
        // the answer that a tick stands for is one of those that ours has, but for an earthing that the older ones have and no longer say
        const has = l.is === undefined || l.is === 'TN-C-S' ? undefined : l.id.startsWith('board:') ? BOARD_FIELDS.find((x) => x.id === l.id.slice(6)) : forms.map((f) => boxOf(f, l.id)).find(Boolean)
        if (has?.options && !has.options.includes(l.is!)) wrong.push(`${k.form}: ${l.id} has no “${l.is}”`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('is a list, a table or the circuits of that form, for everything that is ruled', () => {
    const wrong: string[] = []
    for (const k of THEIRS) {
      const f = pickOf(k.form)!
      for (const g of k.grids ?? []) {
        const [what, id] = [g.to.split(':')[0], g.to.slice(4)]
        const cols = (g.cols ?? []).map(([, c]) => c)
        const lists = what === 'chk' ? id.split('+').map((x) => part(f, 'checklist', x)) : []
        const ok =
          g.to === '' ? !!g.why
          : g.to === 'circuits' || what === 'board' ? !!part(f, 'boards')
          : g.to === 'observations' || g.to === 'codes' ? !!part(f, 'observations')
          : what === 'chk' ? lists.every(Boolean) && cols.every((c) => /^(chk|ask|rem|say)$/.test(c)) && (g.lines ?? []).every(([, no]) => lists.some((l) => l!.items.some((x) => x.no === no)))
          : what === 'tbl' && cols.every((c) => part(f, 'table', id)?.columns.some((x) => x.id === c))
        if (!ok) wrong.push(`${k.form}: ${g.sec} -> ${g.to}`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('has every form among those that are said to come from there, and each of those can be filed under who and where it is for', () => {
    expect([...new Set(THEIRS.map((k) => k.form.split(':')[0]))].sort()).toEqual([...MADE_THERE].sort())
    for (const id of MADE_THERE.filter((x) => !isSheet(x))) expect([id, !!boxOf(pickOf(id)!, 'clientName'), !!boxOf(pickOf(id)!, 'siteAddress')]).toEqual([id, true, true])
  })
})

describe('telling which line a box is', () => {
  const box = (label: string, more: Partial<Answer> = {}): Answer => ({ x: 0, y: 0, w: 80, h: 14, label, side: 'left', under: '', lead: '', words: [], pics: [], id: 1, ...more })
  const panel = (...answers: Answer[]): Panel => ({ x: 0, y: 0, w: 500, h: 100, no: '1', title: 'SUPPLY', answers, tables: [], printed: [], loose: [] })
  const is = (lines: Line[], q: Panel) => [...lineFor(lines, q).values()].map((l) => l.id)

  it('goes by its panel, what is beside it and, where that is there twice, by what it is under or which of them it is', () => {
    const q = panel(box('Type', { under: 'Main switch' }), box('Type', { under: 'Fuse' }), box('Rating'), box('Rating'))
    expect(is([r(/^supply/, /^type/, 'fuse', 'text', { under: /^fuse/ }), r(/^supply/, /^type/, 'switch'), r(/^supply/, /^rating/, 'first', 'unit', { nth: 0 }), r(/^supply/, /^rating/, 'second', 'unit', { nth: 1 })], q).sort()).toEqual(['first', 'fuse', 'second', 'switch'])
    expect(is([r(/^another panel/, /^type/, 'x')], q)).toEqual([])
  })
  it('knows a line of a list by its number or by near enough the same words, and never one twice', () => {
    const items = [{ no: '1', text: 'The panel is easy to get to' }, { no: '2', text: 'Nothing is stored in front of it' }, { no: '3', text: 'The panel is easy to get to' }]
    const g: Pick<Grid, 'lines'> = { lines: [[/^keep clear/, '2']] }
    expect(itemFor(items, ['1', 'Something'], g, new Set())?.no).toBe('1')
    expect(itemFor(items, ['Panel easy to get to'], g, new Set(['1']))?.no).toBe('3')
    expect(itemFor(items, ['Keep clear'], g, new Set())?.no).toBe('2')
    expect(itemFor(items, ['Quite another thing'], g, new Set())).toBeUndefined()
    expect(nearness('The panel is easy to get to', 'the PANEL, is easy to get to.')).toBe(1)
  })
  it('knows whether two lines say the same: not how it is spelt or put, but what was done, and how far', () => {
    expect(saysTheSame('AC isolator can be locked off', 'A.c. isolator that can be locked off')).toBe(true)
    expect(saysTheSame('Weather proof glands on all openings of 8 m2', 'Weatherproof glands on all openings of 8 m²')).toBe(true)
    expect(saysTheSame('Guarded against unauthorized use', 'Guarded against unauthorised use')).toBe(true)
    // ours says that more was done, or less, or that it was as far from something else
    expect(saysTheSame('Buttons pressed', 'Every alarm tried with its button and with smoke')).toBe(false)
    expect(saysTheSame('Every alarm tried with its button and with smoke', 'Buttons pressed')).toBe(false)
    expect(saysTheSame('No shelf or cupboard stands within 300mm of the front of any of the panels', 'No shelf or cupboard stands within 500 mm of the front of any of the panels')).toBe(false)
    // theirs is cut short by the box that stands in the middle of it, and ours asks for what goes in that beside it
    expect(saysTheSame('The wiring was put in by', 'The wiring was put in to the drawing, and I have a copy', 'Who put it in by')).toBe(true)
  })
  it('knows whether two declarations are one: whatever the edition, and wherever on the page the rest of it is', () => {
    const ours = 'I certify that the work described above has been tested to BS 7671:2018+A4:2026, except for the departures detailed above.'
    expect(declaresTheSame('I CERTIFY that the work described above has been tested to BS 7671:2018, amended to 2026 except for the departures detailed as follows.', ours)).toBe(true)
    expect(declaresTheSame('I CERTIFY that the work described above has been tested to BS 7671:2018+A3.', ours)).toBe(false)
    expect(declaresTheSame('I have received this.', 'I have received this, and have been told what will happen if I do nothing about it.')).toBe(false)
    expect(declaresTheSame('', ours)).toBe(false)
  })
})

// ───────────────────────── one of them read ─────────────────────────

const [NUMBER, DAY] = ['000100200300', '04/03/2026']
const ACCEPT = 'FIRE DETECTION AND ALARM SYSTEM ACCEPTANCE CERTIFICATE'
/** How far apart the lines of its list are, as some of what they say goes over two or three. */
const APART = 32
const wrapped = (s: string) => s.replace(/(.{1,100})(\s+|$)/g, '$1\n').trim()
/** The acceptance of a fire alarm, with as much on it as is given. */
function accepted(o: { signed?: boolean; work?: string[]; more?: (s: Sheet) => void; said?: (s: string) => string; without?: string[]; site?: string; signs?: string; /** Nothing is numbered on it. */ bald?: boolean } = {}): Sheet {
  const s = fakeSheet(ACCEPT, 1000)
  s.box('Certificate Number:', 430, -24, 110, NUMBER)
  s.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 20, 200, 'Pat Lowe').box('Address:', 100, 38, 200, '7 Example Terrace, Sampleton, ZZ1 2AB')
  s.panel('2', 'DETAILS OF THE FIRE DETECTION AND ALARM SYSTEM', 80).box('Installation address:', 140, 20, 300, o.site ?? 'The Mill, Sampleton, ZZ1 3CD')
  const work = o.work ?? ['✓', '', '']
  ;['New', 'An addition', 'An alteration'].forEach((t, i) => s.box(t, 40 + i * 120, 50, 12, work[i], { h: 12, side: 'right' }))
  const list = part(pickOf('fire-accept')!, 'checklist', 'accepted')!.items.filter((x) => !x.head && !o.without?.includes(x.no))
  s.panel('3', 'ACCEPTANCE PROCEDURES', 34 + (list.length + 1) * APART)
  list.forEach((x, i) => s.box(wrapped(`${o.bald ? '' : `${x.no} `}${o.said?.(x.text) ?? x.text}`), 10, 30 + i * APART, 12, i ? 'N/A' : '✓', { h: 12, side: 'right' }))
  o.more?.(s)
  const signs = o.signs ? wrapped(o.signs) : ''
  const down = signs ? 14 + signs.split('\n').length * 10.4 : 0
  s.panel('4', 'CERTIFICATE OF ACCEPTANCE', 80 + down)
  if (signs) s.words(`${signs}\nFor the ACCEPTANCE of the system:`, 4, 28)
  s.box('Name:', 80, 20 + down, 150, o.signed === false ? '' : 'Alex Stone').box('Position:', 340, 20 + down, 150, o.signed === false ? '' : 'Owner')
  s.box('Signature:', 80, 40 + down, 150, '', { h: 22 })
  if (o.signed !== false) s.pic('data:image/png;base64,AAAA')
  s.box('Date:', 340, 40 + down, 80, o.signed === false ? '' : DAY)
  s.panel('5', 'DETAILS OF THE CONTRACTOR', 80).box('Trading Title:', 100, 20, 200, 'Carter Electrical').box('Address:', 100, 38, 200, '3 Trade Yard, Sampleton').box('Postcode:', 380, 38, 80, 'ZZ9 9ZZ').box('Telephone number:', 420, 20, 100, '01632 960101')
  s.say('This form was made in Tysoft EasyCert', 30, 980, 7)
  return s
}

describe('one of theirs, read', () => {
  it('has every box where it belongs, and says who it is by and for', async () => {
    const x = await read(accepted())
    expect(isEasyCert([accepted().page.words])).toBe(true)
    expect(x).toMatchObject({
      formId: 'fire-accept',
      number: NUMBER,
      issued: '2026-03-04',
      company: { name: 'Carter Electrical', address: '3 Trade Yard, Sampleton', postcode: 'ZZ9 9ZZ', phone: '01632 960101' },
      by: { name: 'Alex Stone', position: 'Owner' },
      right: [],
      see: [],
      data: { clientName: 'Pat Lowe', clientAddress: '7 Example Terrace, Sampleton, ZZ1 2AB', siteAddress: 'The Mill, Sampleton, ZZ1 3CD', workIs: 'New', [sigKey('customer', 'name')]: 'Alex Stone', [sigKey('customer', 'date')]: '2026-03-04', [sigKey('customer', 'signature')]: 'data:image/png;base64,AAAA' },
    })
    const items = part(pickOf('fire-accept')!, 'checklist', 'accepted')!.items.filter((i) => !i.head)
    expect(items.map((i) => x.data[chkKey('accepted', i.no)])).toEqual(['✓', ...items.slice(1).map(() => 'N/A')])
    expect(x.data.also).toBeUndefined()
  })

  it('has a line in the words of theirs where that goes by another standard or clause, and leaves the rest of the list as it is here', async () => {
    const own = part(pickOf('fire-accept')!, 'checklist', 'accepted')!.items
    const [to, plan] = [own.find((x) => /BS 7671:/.test(x.text))!, own.find((x) => /zone plan/.test(x.text))!]
    const said = (s: string) => (s === plan.text ? 'A suitable zone plan of the premises is provided on or beside all equipment. (Clause 23.2)' : s.replace(/BS 7671:\S+/, 'BS 7671:2018+A3'))
    const x = await read(accepted({ said }))
    expect(x.data[listKey('accepted')]).toEqual(own.map((i) => (i === to ? { ...to, text: said(to.text) } : i === plan ? { no: plan.no, text: 'A suitable zone plan of the premises is provided on or beside all equipment', ref: 'Clause 23.2' } : i.no)))
    expect(x.data[chkKey('accepted', to.no)]).toBe('N/A')
    expect((await read(accepted())).data[listKey('accepted')]).toBeUndefined()
  })

  it('never says that more was done than what was ticked, or less: such a line is in the words of theirs', async () => {
    const own = part(pickOf('fire-accept')!, 'checklist', 'accepted')!.items
    const plan = own.find((x) => /zone plan/.test(x.text))!
    const list = async (s: string) => (await read(accepted({ said: (x) => (x === plan.text ? s : x) }))).data[listKey('accepted')]
    expect(await list('Zone plan')).toEqual(own.map((i) => (i === plan ? { no: plan.no, text: 'Zone plan' } : i.no)))
    // the same thing, put another way, is ours
    expect(await list(plan.text.replace(/^A /, 'The ').toUpperCase())).toBeUndefined()
  })

  it('has no number of ours beside a line that has none there', async () => {
    const own = part(pickOf('fire-accept')!, 'checklist', 'accepted')!.items
    const x = await read(accepted({ bald: true }))
    const list = allItems({ id: 'accepted', items: own }, x.data)
    expect(list.map((i) => [i.no, i.text])).toEqual(own.map((i) => [i.no, i.text]))
    expect(list.map((i) => itemLabel(i.no, list)).filter(Boolean)).toEqual([])
    expect(own.filter((i) => !i.head).map((i) => x.data[chkKey('accepted', i.no)])[0]).toBe('✓')
  })

  it('has over a signature what was signed there: in our words if those say the same, in its own if not, and nothing where nothing was', async () => {
    const own = pickOf('fire-accept')!.sections.flatMap((s) => (s.kind === 'signatures' ? s.roles : [])).find((x) => x.id === 'customer')!.declaration!
    const says = async (signs?: string) => (await read(accepted({ signs }))).from.says
    expect(await says(own)).toBeUndefined()
    expect(await says(own.replace('certif', 'CERTIF').replace(/\bsignature\b/, 'signatures'))).toBeUndefined()
    expect(await says('I have been shown how it works, and confirm that I have what goes with it.')).toEqual({ 'sig:customer': 'I have been shown how it works, and confirm that I have what goes with it.' })
    // this one is nothing but a declaration, so one that has none has not been read whole
    expect(await says()).toBeUndefined()
    const devices = fakeSheet('FIRE DETECTION AND ALARM SYSTEM DEVICE LIST')
    devices.box('Certificate Number:', 430, -24, 110, NUMBER).panel('5', 'DETAILS OF THE CONTRACTOR', 80).words('For the Testing and Inspection of the fire alarm system:', 4, 28)
    devices.box('Name:', 60, 40, 120, 'Alex Stone').box('Position:', 240, 40, 80, 'Engineer').box('Date:', 400, 40, 80, DAY).box('Signature:', 60, 58, 120)
    expect((await read(devices)).from.says).toEqual({ 'sig:engineer': '' })
  })

  it('has the lines that theirs has, in the order they are in here and under their headings', async () => {
    const own = part(pickOf('fire-accept')!, 'checklist', 'accepted')!.items
    const docs = own.findIndex((x) => x.head)
    const x = await read(accepted({ without: ['2'], more: (s) => s.box('The lift comes down', 10, 30 + (own.filter((i) => !i.head).length - 1) * APART, 12, '✓', { h: 12, side: 'right' }) }))
    const list = x.data[listKey('accepted')] as (string | { no: string; text: string })[]
    expect(list.slice(0, -1)).toEqual(own.filter((i) => i.no !== '2').map((i) => i.no))
    expect(list.at(-1)).toMatchObject({ text: 'The lift comes down' })
    // a heading with nothing left under it has gone too
    const under = own.slice(docs + 1, own.findIndex((i, k) => k > docs && i.head) < 0 ? own.length : own.findIndex((i, k) => k > docs && i.head)).map((i) => i.no)
    expect((await read(accepted({ without: under }))).data[listKey('accepted')]).toEqual(own.filter((i) => i !== own[docs] && !under.includes(i.no)).map((i) => i.no))
  })

  it('names each standard in the edition that is printed on it, and in none where there is none', async () => {
    const of = async (...words: string[]) => (await read(accepted({ more: (s) => words.forEach((w, i) => s.say(w, 30, 950 + i * 10, 7)) }))).from
    expect(await of('This form is based on Annex G of BS 5839-1:2017.')).toMatchObject({ standard: 'BS 5839-1:2017', model: 'This form is based on Annex G of BS 5839-1:2017.' })
    expect((await of()).standard).toBe('BS 5839-1')
    expect((await of()).title).toBeUndefined()
  })

  it('takes several ticks for all that they say, none for nothing, and N/A in every one for N/A', async () => {
    const work = async (...w: string[]) => (await read(accepted({ work: w }))).data.workIs
    expect(await work('', '✓', '✓')).toBe('An addition; An alteration')
    expect(await work('', '', '')).toBe('')
    expect(await work('N/A', 'N/A', 'N/A')).toBe('N/A')
  })

  it('keeps what has no box here, in the words that are beside it, and says that there is some', async () => {
    const x = await read(accepted({ more: (s) => s.panel('9', 'SOMETHING NEW', 40).box('Colour of the panel:', 140, 18, 100, 'Red') }))
    expect(x.data.also).toBe('Colour of the panel: Red')
    expect(x.see).toEqual(['One thing on it has no place on the form here. What it says is at the end, under “Also on the original”.'])
  })

  it('keeps a word that is in a box to be ticked, or a cross, as that may stand for either, and does not take a no for one', async () => {
    const of = async (...work: string[]) => {
      const { data } = await read(accepted({ work }))
      return [data.workIs, data.also]
    }
    const asks = boxOf(pickOf('fire-accept')!, 'workIs')!.label
    expect(await of('✓', 'Later', 'No')).toEqual(['New', `${asks}, An addition: Later`])
    expect(await of('', 'X', '')).toEqual(['', `${asks}, An addition: X`])
    // beside one that is ticked it is a no
    expect(await of('✓', 'X', '✗')).toEqual(['New', undefined])
  })

  it('has the lines of a box as they were typed, and never a postcode in two', async () => {
    expect((await read(accepted({ site: 'The Mill\nSampleton, ZZ1\n3CD' }))).data.siteAddress).toBe('The Mill\nSampleton, ZZ1 3CD')
    // a box of one line here has a comma between two things, and none in the middle of what is being said
    const at = async (said: string) => {
      const s = board('DB 1', [['1', 'Shed', '60898', 'B', '16', '', '']])
      s.panel('', 'DISTRIBUTION BOARD DETAILS', 60).box('DB reference:', 100, 20, 120, 'DB 2').box('Location:', 320, 20, 200, said, { h: 34 })
      s.panel('', 'SCHEDULE OF CIRCUIT DETAILS', 200).table(10, 24, COLS, [['1', 'Barn', '60898', 'B', '16', '', '']])
      return boards((await read(s)).data)[1].f.location
    }
    expect(await at('Under the stairs\nGround floor')).toBe('Under the stairs, Ground floor')
    expect(await at('In the cupboard under the\nStairs, to the left\nof the door')).toBe('In the cupboard under the Stairs, to the left of the door')
  })

  it('knows a line that ran on from one that was ended there, whatever letters are in it', async () => {
    const said = 'Illuminated signs still flickering in the hall: will still flicker, till it is filled.\nWomen’s WC: MMMM wwww MMMM wwww mmmm WWWW MMMM wwww mmmm WWWW mmmm.\nItem 1.\nIt is left. Mr Low will fit it'
    for (let w = 150; w < 420; w += 9) {
      const s = fakeSheet('CONTINUATION FOR GENERAL COMMENTS')
      s.panel('', 'GENERAL COMMENTS', 300).box('General comments:', 10, 34, w, broken(said, w), { h: 250, side: 'over' })
      // one that was ended where there was no room for the next word anyway looks no different from one that ran on
      const all = said.split('\n').reduce((sum, line, i, typed) => `${sum}${wide(`${broken(typed[i - 1], w).split('\n').at(-1)!} ${line.split(' ')[0]}`) * 10 > w - 5.7 ? ' ' : '\n'}${line}`)
      expect([w, (await read(s)).data.comments]).toEqual([w, all])
    }
  })

  it('has both of two answers that cannot both be, and says so', async () => {
    const earth = async (...on: string[]) => {
      const s = certificate()
      s.panel('4', 'SUPPLY CHARACTERISTICS AND EARTHING ARRANGEMENTS', 60)
      ;['TN-S', 'TT'].forEach((t, i) => s.box(t, 100 + i * 100, 20, 12, on.includes(t) ? '✓' : '', { h: 12 }))
      const x = await read(s)
      return [x.data.earthing, x.see]
    }
    expect(await earth('TT')).toEqual(['TT', []])
    expect(await earth('TN-S', 'TT')).toEqual(['TN-S and TT', ['More than one answer is ticked under “Earthing arrangement”: TN-S and TT.']])
  })

  it('has what is written where none of the answers will do, says that there is something where only a tick is, and has a figure without what it is measured in', async () => {
    const design = async (one: string, two: string, mins: string) => {
      const s = fakeSheet('FIRE DETECTION AND ALARM SYSTEM DESIGN CERTIFICATE')
      s.panel('1', 'DETAILS OF THE CLIENT', 40).box('Client:', 100, 18, 200, 'Pat Lowe')
      s.panel('2', 'TYPE OF PREMISES, SYSTEM CATEGORY AND EQUIPMENT', 60).box('L1', 60, 30, 28, '✓').box('L2', 120, 30, 28, 'N/A').box('M', 180, 30, 28, 'N/A').box('Combined systems', 300, 30, 28, one, { side: 'over' }).box('', 330, 30, 28, two)
      const says = 'Fire alarm signals from automatic fire detectors result initially in a staff alarm'
      s.panel('3', 'LIMITATIONS OF FALSE ALARMS', 60).box(says, 10, 20, 28, '✓', { side: 'right' }).box('', 50 + wide(says) * 9, 20, 28, mins).words('minutes', 94 + wide(says) * 9, 30)
      const x = await read(s)
      return [x.data.fireCategory, x.data.also, x.data['ask:limits:6']]
    }
    expect(await design('L5', 'P2', '3')).toEqual(['L1; L5; P2', undefined, '3'])
    expect(await design('✓', 'N/A', '3 min')).toEqual(['L1', 'System category, other: ticked', '3'])
  })

  it('says the voltage from line to line and from line to earth, whichever is first, and only the one that a single figure can be', async () => {
    const volts = async (said: string, ...phases: string[]) => {
      const s = certificate()
      s.panel('4', 'SUPPLY CHARACTERISTICS AND EARTHING ARRANGEMENTS', 80).box('Nominal voltage, U/U 0:', 160, 20, 80, said)
      ;['1-phase, 2-wire', '3-phase, 4-wire'].forEach((t, i) => s.box(t, 60 + i * 150, 50, 12, phases.includes(t) ? '✓' : '', { h: 12, side: 'right' }))
      const { data } = await read(s)
      return [data.u, data.u0]
    }
    expect(await volts('400/230 V', '3-phase, 4-wire')).toEqual(['400', '230'])
    expect(await volts('230/400', '3-phase, 4-wire')).toEqual(['400', '230'])
    expect(await volts('230 V', '1-phase, 2-wire')).toEqual(['230', '230'])
    expect(await volts('400 V', '3-phase, 4-wire')).toEqual(['400', undefined])
    expect(await volts('400 V', '1-phase, 2-wire')).toEqual(['400', undefined])
    expect(await volts('N/A', '1-phase, 2-wire')).toEqual(['N/A', 'N/A'])
  })

  it('is empty where nothing has been filled in, and says only that', async () => {
    const s = fakeSheet(ACCEPT)
    s.box('Certificate Number:', 430, -24, 110)
    s.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 20, 200).box('Address:', 100, 38, 200)
    const x = await read(s)
    expect(x).toMatchObject({ number: '', right: [], see: ['Nothing has been filled in on it.'] })
    expect([x.issued, x.data.also]).toEqual([undefined, undefined])
    expect(Object.values(x.data).filter((v) => typeof v === 'string' && v)).toEqual([])
  })

  it('takes a sentence that is printed on all of them for an answer only where somebody has written on the one', async () => {
    const solar = async (title: string, printed: string, client: string, ids: string[]) => {
      const s = fakeSheet(title)
      s.say(printed, 30, 400)
      s.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 20, 200, client).box('Address:', 100, 38, 200)
      // the lines of it are numbered, whether there is anything on them or not
      if (/HANDOVER/.test(title)) s.panel('4', 'PRODUCT INSTALLED, COMMISSIONED AND TESTED', 80).table(10, 24, [[['Item'], 40, true], [['Description'], 200, true], [['Make'], 100, true], [['Quantity'], 60, true]], [['1', '', '', ''], ['2', '', '', '']])
      const x = await read(s)
      return [...ids.map((id) => x.data[id]), x.see]
    }
    const EMPTY = ['Nothing has been filled in on it.']
    for (const [title, printed, answers] of [
      ['SOLAR PV CLIENT HANDOVER CERTIFICATE', 'Installed to MIS 3002, with its performance using the MCS Method', { mcsIs: 'Yes', pvYieldBy: 'The MCS method' }],
      ['SOLAR PV SYSTEM INSPECTION REPORT', 'The a.c. side was inspected to the requirements of IEC 60364-6', { acInspected: 'Yes' }],
      ['G83 SSEG INSTALLATION COMMISSIONING CONFIRMATION', 'Connected under G83/2. I enclose a copy of the circuit diagram', { gUnder: 'G83/2', diagramSent: 'Yes' }],
    ] as const) {
      const ids = Object.keys(answers)
      expect([title, ...(await solar(title, printed, 'Pat Lowe', ids))]).toEqual([title, ...Object.values(answers), []])
      expect([title, ...(await solar(title, printed, '', ids))]).toEqual([title, ...ids.map(() => undefined), EMPTY])
    }
  })

  it('is known by its title where the name of a firm stands beside that, or over it', async () => {
    const x = await read(accepted({ more: (s) => (s.say('Carter Electrical', 30, 30, 12), s.say('Registered in Sampleton', 30, 44, 10)) }))
    expect(x).toMatchObject({ formId: 'fire-accept', number: NUMBER, see: [] })
    expect(x.data.also).toBeUndefined()
  })

  it('is known by its title where another edition has the standard under that, or has no word for what it is', () => {
    for (const [by, form] of [
      ['ELECTRICAL INSTALLATION CERTIFICATE\n(BS 7671:2008 as amended)', 'eic:one'],
      ['DOMESTIC ELECTRICAL INSTALLATION CERTIFICATE', 'eic:one'],
      ['ELECTRICAL INSTALLATION CONDITION REPORT\nRequirements for Electrical Installations - BS 7671', 'eicr:full'],
      ['DOMESTIC ELECTRICAL INSTALLATION CONDITION REPORT', 'eicr'],
      ['MINOR ELECTRICAL INSTALLATION WORKS CERTIFICATE', 'meiwc'],
      ['EMERGENCY LIGHTING COMPLETION', 'el-completion'],
      ['EMERGENCY LIGHTING COMPLETION CERTIFICATE\nto BS 5266-1:2011', 'el-completion'],
      ['ELECTRICAL INSTALLATION CERTIFICATE\nGUIDANCE FOR RECIPIENTS', undefined],
    ]) {
      const s = fakeSheet('')
      by!.split('\n').forEach((t, i) => s.say(t, 300, 24 + i * 12, 11))
      s.panel('1', 'DETAILS OF THE CLIENT', 60).panel('3', 'DESIGN, CONSTRUCTION, INSPECTION AND TESTING', 60)
      expect([by, titled(sheetOf(s.page))?.kind.form]).toEqual([by, form])
    }
  })

  it('stays a PDF where there is another certificate after it, and not where its own title is over another of its pages', async () => {
    const why = (...all: Sheet[]) => read(...all).then((x) => x.formId, (e: unknown) => (e instanceof StaysPdf ? e.why : String(e)))
    const next = fakeSheet('ELECTRICAL ISOLATION CERTIFICATE')
    next.box('Certificate Number:', 430, -24, 110, '000100200301').panel('1', 'DETAILS OF THE CLIENT ADDRESS', 60).box('Client:', 100, 20, 200, 'Alex Stone')
    expect(await why(accepted(), next)).toBe('several')
    expect(await why(accepted(), accepted())).toBe('fire-accept')
    const more = fakeSheet(ACCEPT)
    more.panel('9', 'SOMETHING NEW', 40).box('Colour of the panel:', 140, 18, 100, 'Red')
    expect(await why(accepted(), more)).toBe('fire-accept')
  })

  it('stays a PDF where it is of a kind that is not known, or nothing on it is where it is looked for', async () => {
    const why = (...all: Sheet[]) => read(...all).then(() => 'read', (e: unknown) => (e instanceof StaysPdf ? e.why : String(e)))
    expect(await why(fakeSheet('CERTIFICATE OF QUITE ANOTHER KIND'))).toBe('kind')
    const s = fakeSheet(ACCEPT)
    s.panel('1', 'ONE', 60).box('A:', 60, 20, 80, 'one').box('B:', 260, 20, 80, 'two')
    expect(await why(s)).toBe('laid')
    // in letters that say nothing of what they are, as some programs leave them, with nothing else in a box
    const strange = (says: string) => {
      const x = accepted()
      x.panel('9', 'COMMENTS', 40).box('Comments:', 100, 18, 300, says)
      return x
    }
    expect(await why(strange('\ue004'))).toBe('laid')
    expect((await read(strange('About 5 \ue004 long'))).see).toContain('There is a letter or a sign on it that could not be read. Look for it in what is written.')
    expect((await read(strange('About 5 m long'))).see.join()).not.toContain('could not be read')
    const plainly = fakeSheet(ACCEPT)
    plainly.say('Client: Pat Lowe', 40, 90, 10)
    plainly.say('Installation address: The Mill, Sampleton, ZZ1 3CD', 40, 104, 10)
    expect(await why(plainly)).toBe('laid')
  })
})

// ───────────────────────── circuits, and the sheets that go on from one ─────────────────────────

const COLS: FakeColumn[] = [[['Circuit number'], 40, true], [['Circuit description'], 120, true], [['Overcurrent protective device', 'BS (EN)'], 60, true], [['Overcurrent protective device', 'Type'], 40, true], [['Overcurrent protective device', 'Rating (A)'], 60, true], [['RCD', 'BS (EN)'], 60, true], [['RCD', 'Type'], 40, true]]
/** The page of a board. */
function board(name: string, ways: string[][], cols = COLS): Sheet {
  const s = fakeSheet('')
  s.panel('', 'DISTRIBUTION BOARD DETAILS', 40).box('DB reference:', 100, 20, 120, name).box('Location:', 320, 20, 120, name && 'Hall')
  return s.panel('', 'SCHEDULE OF CIRCUIT DETAILS', 260).table(10, 24, cols, ways)
}
function certificate(): Sheet {
  const s = fakeSheet('ELECTRICAL INSTALLATION CERTIFICATE')
  s.box('Certificate Number:', 430, -24, 110, NUMBER)
  s.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 20, 200, 'Pat Lowe')
  s.panel('2', 'DETAILS OF THE INSTALLATION', 60).box('Installation address:', 140, 20, 300, '7 Example Terrace, Sampleton, ZZ1 2AB')
  return s.panel('3', 'DESIGN, CONSTRUCTION, INSPECTION AND TESTING', 60).box('Name:', 80, 20, 150, 'Sam Carter').box('Date:', 340, 20, 80, DAY)
}

describe('one that is called something else here, and has its own headings', () => {
  const isolation = (site: string, code: string): Sheet => {
    const s = fakeSheet('ELECTRICAL ISOLATION CERTIFICATE')
    s.box('Certificate Number:', 430, -24, 110, NUMBER)
    s.panel('1', 'DETAILS OF THE CLIENT ADDRESS', 60).box('Client:', 100, 20, 200, 'Pat Lowe')
    s.panel('2', 'DETAILS OF THE INSTALLATION ADDRESS', 60).box('Installation Address:', 140, 20, 300, site)
    if (code) s.box('Postcode:', 480, 20, 60, code)
    return s
  }
  it('goes by its own title', async () => {
    expect((await read(isolation('The Mill, Sampleton', ''))).from.title).toBe('Electrical Isolation Certificate')
  })

  it('has the heading of a list known by the number in its words, and none twice where ours is a list by itself', async () => {
    const s = fakeSheet('EMERGENCY LIGHTING COMPLETION CERTIFICATE')
    s.box('Certificate Number:', 430, -24, 110, NUMBER)
    s.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 20, 200, 'Pat Lowe').box('Address:', 100, 38, 200, '7 Example Terrace')
    const form = pickOf('el-completion')!
    const all = (id: string) => part(form, 'checklist', id)!.items.map((x): string[] => (x.head ? [x.ref ?? '9.9', `${x.no} ${x.text}`] : [x.ref ?? '9.9', `${x.no} ${x.text}`, '✓']))
    const cols: FakeColumn[] = [[['Clause reference'], 70], [['Recommendations'], 380], [['System Conforms'], 60, true]]
    s.panel('8', 'DESIGN - DECLARATION OF CONFORMITY', 700).table(10, 24, cols, all('design'))
    const next = fakeSheet('')
    next.panel('12', 'VERIFICATION - DECLARATION OF CONFORMITY', 560).table(10, 24, cols, [...all('verify'), ['', part(form, 'checklist', 'existing')!.title], ...all('existing')])
    const x = await read(s, next)
    expect([x.data[listKey('design')], x.data[listKey('verify')], x.data[listKey('existing')]]).toEqual([undefined, undefined, undefined])
    expect([x.data[chkKey('design', 'D1')], x.data[chkKey('existing', 'V13')]]).toEqual(['✓', '✓'])
  })
})

describe('a visual report', () => {
  const COLUMNS: FakeColumn[] = [[[''], 110, true], [['Satisfactory'], 60, true], [['Urgent attention required'], 60, true], [['Observations'], 240, true]]
  const visual = (lines: string[][], items: Record<string, string> = {}, codes: string[] = []): Sheet => {
    const s = fakeSheet('DOMESTIC VISUAL CONDITION REPORT', 1000)
    s.box('Certificate Number:', 430, -24, 110, NUMBER)
    s.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 20, 200, 'Pat Lowe')
    s.panel('4', 'OBSERVATIONS AND RECOMMENDATIONS FOR ACTIONS TO BE TAKEN', 240).table(10, 24, [[['Item No'], 50, true], [['Observations'], 340, true], [['Code'], 100, true]], codes.map((c, i) => [String(i + 1), 'A thing', c]))
    ;['Immediate remedial action required for items:', 'Urgent remedial action required for items:', 'Improvement recommended for items:', 'Further investigation required for items:'].forEach((t, i) => s.box(t, 260, 150 + i * 18, 200, items[t.split(' ')[0]] ?? ''))
    s.panel('10', 'FINAL CIRCUITS', 200).table(10, 24, COLUMNS, lines)
    return s
  }
  const finals = async (...lines: string[][]) => (await read(visual(lines))).data[tblKey('finals')]

  it('has the final circuits by the names they have there, and none that is not on it', async () => {
    expect(await finals(['Cooker', '✓', '', ''], ['Garden room', '', '✓', 'Loose'], ['Shower unit', '', '', ''])).toEqual([{ what: 'Cooker', result: 'Satisfactory' }, { what: 'Garden room', result: 'Urgent attention required', notes: 'Loose' }, { what: 'Shower unit' }])
    expect(await finals(['', '', '', ''], ['Cooker', '✓', '', ''], ['', '', '', ''], ['', '', '', ''])).toEqual([{ what: 'Cooker', result: 'Satisfactory' }])
    expect(await finals(['', '', '', ''])).toEqual([])
  })

  it('says which observations are to have what done only where that is not what their codes say, however their numbers are written', async () => {
    const said = async (items: Record<string, string>, ...codes: string[]) => {
      const x = await read(visual([], items, codes))
      return [x.data.also, x.see]
    }
    for (const list of ['', '1, 2 and 4', '4,2 & 1', '1-2, 4', 'Items 1 to 2; no. 4']) expect([list, ...(await said({ Urgent: list, Immediate: 'None' }, 'C2', 'C2', 'C3', 'C2'))]).toEqual([list, undefined, []])
    expect(await said({ Urgent: '1' }, 'C2', 'C2')).toEqual(['Urgent remedial action required for items: 1', ['Urgent remedial action required for items: it says 1, and the observations with C2 are 1, 2.']])
    expect(await said({ Urgent: 'None' }, 'C2')).toEqual(['Urgent remedial action required for items: None', ['Urgent remedial action required for items: it says None, and the observations with C2 are 1.']])
    // what else is written there is kept, and is no reason to look at it again
    expect(await said({ Urgent: '1 (done on the day)' }, 'C2')).toEqual(['Urgent remedial action required for items: 1 (done on the day)', []])
  })
})

describe('a report with no observations on it', () => {
  const report = async (none: string, some: string, found: string[][] = []) => {
    const s = fakeSheet('ELECTRICAL INSTALLATION CONDITION REPORT', 1000)
    s.box('Certificate Number:', 430, -24, 110, NUMBER)
    s.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 20, 200, 'Pat Lowe').box('Address:', 100, 38, 200, '7 Example Terrace')
    s.panel('7', 'OBSERVATIONS', 160).box('No remedial action is required', 20, 20, 16, none, { side: 'right' }).box('The following observations are made', 280, 20, 16, some, { side: 'right' })
    s.table(10, 60, [[['Item No'], 50, true], [['Observations'], 340, true], [['Classification code'], 100, true]], [...found, ['', '', '']])
    const { see, from } = await read(s)
    return [see, from.says?.['obs:none']]
  }
  it('says that there is nothing to put right only where that is ticked', async () => {
    expect(await report('✓', 'N/A')).toEqual([[], undefined])
    expect(await report('N/A', '✓', [['1', 'Cracked socket', 'C2']])).toEqual([[], undefined])
    expect(await report('N/A', 'N/A')).toEqual([['It does not say whether anything has to be put right, and there are no observations on it.'], 'The original does not say whether there is anything to put right.'])
    expect(await report('N/A', '✓')).toEqual([['It is ticked that there are observations, and none are listed on it.'], 'The original says that there are some, and none are listed on it.'])
    expect(await report('✓', 'N/A', [['1', 'Cracked socket', 'C2']])).toEqual([['It is ticked that there is nothing to put right, and there are observations under it.'], undefined])
  })
})

describe('RCBOs with the type of the RCD where the type of the breaker goes', () => {
  const cols: FakeColumn[] = [...COLS.slice(0, 5), [['Overcurrent protective device', 'Maximum permitted Zs (Ω)'], 100, true], ...COLS.slice(5)]
  const unit = (...ways: string[][]) => read(certificate(), board('DB 1', ways, cols))
  const letters = (x: Copied) => boards(x.data)[0].circuits.map((c) => `${c.type}/${c.rcdType}`)

  it('are type B, C or D by the maximum Zs beside each on every line of a consumer unit, with the RCD as it was printed', async () => {
    const ways = [
      // the last is what it has to be
      ['1', 'Lights down', '61009', 'A', '6', '7.28', '61009', 'A', 'B/A'],
      ['2', 'Lights up', '61009', 'A', '10', '3.50', '61009', 'A', 'B/A'],
      ['3', 'Boiler', '61009', 'A', '16', '2.73', '61009', 'A', 'B/A'],
      ['4', 'Cooker', '61009', 'A', '32', '1.10', '61009', 'A', 'B/A'],
      ['5', 'Sockets down', '61009', 'A', '32', '1.37', '61009', 'A', 'B/A'],
      ['6', 'Shower', '61009', 'A', '40', '1.09', '61009', 'A', 'B/A'],
      ['7', 'Hot tub', '61009', 'A', '32', '0.68', '61009', 'A', 'C/A'],
      ['8', 'Workshop', '61009', 'AC', '20', '1.09', '61009', 'AC', 'C/AC'],
      ['9', 'Pump', '61009', 'A', '16', '0.68', '61009', 'A', 'D/A'],
      // from the table that was there before 2015
      ['10', 'Sockets up', '61009', 'A', '32', '1.44', '61009', 'A', 'B/A'],
      ['11', 'Compressor', '61009', 'A', '32A', '.72', '61009', 'A', 'C/A'],
      ['12', 'Spare', '61009', 'A', '6', '3.6', '61009', 'A', 'C/A'],
    ]
    const x = await unit(...ways.map((w) => w.slice(0, 8)))
    expect(letters(x)).toEqual(ways.map((w) => w[8]))
    expect(x.right).toEqual([
      'The certificate has a type of RCD as the type of the breaker: A for circuits 1 to 7 and 9 to 12, and AC for circuit 8. A breaker or an RCBO is B, C or D. By the maximum Zs beside each, it is down here as type B for circuits 1 to 6 and 10, type C for circuits 7, 8, 11 and 12, and type D for circuit 9, with the type of its RCD in the box for that. Change it if that is not what is fitted.',
    ])
    expect(x.see).toEqual([])
    // and each of them can be had as it was
    expect(x.from.fixed?.map((f) => `${f.at} ${f.was} ${f.now}`)).toEqual(ways.map((w, i) => `b0:r${i}:type ${w[3]} ${w[8][0]}`))
    expect(boards(asItWas(x.data, x.from.fixed!))[0].circuits.map((c) => `${c.type}/${c.rcdType}`)).toEqual(ways.map((w) => `${w[3]}/${w[7]}`))
  })

  it('are said to be what they are down as with how that is known, or that it is not', async () => {
    const [a, b] = [['1', 'Lights', '61009', 'A', '6'], ['2', 'Sockets', '61009', 'A', '32']]
    const says = async (...ways: string[][]) => (await unit(...ways)).right.map((s) => s.replace(/^.*B, C or D\. /, '').replace(' Change it if that is not what is fitted.', ''))
    expect((await unit([...a, '1667', '61009', 'A'], [...b, '', '61009', 'A'])).right).toEqual(['The certificate has A as the type of the breaker for circuits 1 and 2. A is a type of RCD: a breaker or an RCBO is B, C or D. Nothing on it says which, so it is down here as type B, the usual one, with A as the type of its RCD. Change it if that is not what is fitted.'])
    expect(await says([...a, '3.64', '61009', 'A'])).toEqual(['By the maximum Zs beside it, it is down here as type C, with A as the type of its RCD.'])
    expect(await says([...a, '3.64', '61009', 'C'])).toEqual(['The two letters were in each other’s place: it is down here as type C, with A as the type of its RCD.'])
    expect(await says([...a, '7.28', '61009', 'A'], [...b, 'N/A', '61009', 'A'])).toEqual(['It is down here as type B, with A as the type of its RCD. Nothing on it says which for circuit 2, and B is the usual one.'])
    // a breaker that has no RCD has none said of it
    const mcb = (rcd: string) => unit(['1', 'Lights', '60898', 'A', '6', '', '', rcd]).then((x) => [letters(x)[0], x.right[0].replace(/^.*B, C or D\. /, '')])
    for (const rcd of ['N/A', '-', 'None']) expect(await mcb(rcd)).toEqual([`B/${rcd}`, 'Nothing on it says which, so it is down here as type B, the usual one. Change it if that is not what is fitted.'])
    // by the numbers of the ways, and by their phases where there is more than one
    const ways = async (...nos: string[]) => /for (circuits .*?)\. A is/.exec((await unit(...nos.map((no) => [no, 'Lights', '61009', 'A', '6', '', '61009', 'A']))).right[0])?.[1]
    expect([await ways('1 L1', '2 L1', '3 L1', '4 L1'), await ways('1 L1', '1 L2', '1 L3', '2 L1'), await ways('', '')]).toEqual(['circuits 1 to 4', 'circuits 1 L1 to 2 L1', 'circuits 1 and 2'])
    // on the form for one circuit, which has nothing of the maximum Zs
    const minor = async (type: string, rcd: string) => {
      const s = fakeSheet('MINOR ELECTRICAL INSTALLATION WORKS CERTIFICATE')
      s.box('Certificate Number:', 430, -24, 110, NUMBER)
      s.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 20, 200, 'Pat Lowe').box('Address:', 100, 38, 200, '7 Example Terrace')
      s.panel('4', 'CIRCUIT DETAILS', 90).box('BS (EN):', 80, 20, 70, '61009').box('Type:', 220, 20, 40, type).box('Rating:', 330, 20, 40, '32')
      s.box('RCD: BS (EN):', 80, 44, 70, '61009').box('Type:', 220, 44, 40, rcd).box('Rating:', 330, 44, 40, '32')
      const x = await read(s)
      return [`${x.data.devType}/${x.data.rcdType}`, ...x.right.map((t) => t.replace(/^.*B, C or D\. /, ''))]
    }
    expect(await minor('A', 'A')).toEqual(['B/A', 'Nothing on it says which, so it is down here as type B, the usual one, with A as the type of its RCD. Change it if that is not what is fitted.'])
    expect(await minor('A', 'C')).toEqual(['C/A', 'The two letters were in each other’s place: it is down here as type C, with A as the type of its RCD. Change it if that is not what is fitted.'])
    expect(await minor('B', 'A')).toEqual(['B/A'])
    // one that is only known by its RCD, or by its name
    expect(letters(await unit(['1', 'Lights', '', 'A', '6', '3.64', '61009', ''], ['2', 'Sockets', 'RCBO', 'A', '32', '1.37', 'N/A', 'N/A']))).toEqual(['C/A', 'B/A'])
  })
})

describe('what is written after a figure', () => {
  it('is left out where ours has it printed, and stays where it is anything else: 1200 A is not 1200 kA', async () => {
    const supply = async (ipf: string, ze: string) => {
      const s = certificate()
      s.panel('4', 'SUPPLY CHARACTERISTICS AND EARTHING ARRANGEMENTS', 80).box('Prospective fault current, Ipf:', 200, 20, 80, ipf).words('kA', 265, 30).box('External earth fault loop impedance, Ze:', 200, 40, 80, ze).words('Ω', 268, 50)
      const { data } = await read(s)
      return [data.ipf, data.ze]
    }
    expect(await supply('1.2', '0.35')).toEqual(['1.2', '0.35'])
    expect(await supply('1.2kA', '0.35 Ω')).toEqual(['1.2', '0.35'])
    expect(await supply('1200A', '350mΩ')).toEqual(['1200A', '350mΩ'])
    expect(await supply('1200 A', '0.35 ohms')).toEqual(['1200 A', '0.35'])
    expect(await supply('LIM', 'N/V')).toEqual(['LIM', 'N/V'])
    const x = await read(certificate(), board('DB 1', [['1', 'Lights', '60898', 'B', '6A', '', ''], ['2', 'Sockets', '60898', 'B', '32 amps', '', ''], ['3', 'Sign', '60898', 'B', '2000mA', '', '']]))
    expect(boards(x.data)[0].circuits.map((c) => c.rating)).toEqual(['6', '32', '2000mA'])
  })
})

describe('the pages that go on from a certificate', () => {
  it('are each a board of their own, or more circuits of the last', async () => {
    const x = await read(certificate(), board('DB 1', [['1', 'Lights', '60898', 'B', '6', '', ''], ['2', 'Sockets', '61009', 'C', '32', '61009', 'A']]), board('DB 1', [['3', 'Shower', '61009', 'B', '40', '61009', 'A']]), board('DB 2', [['1', 'Garage', '60898', 'B', '16', '', '']]))
    expect(x.data.variant).toBe('one')
    expect(boards(x.data).map((b) => [b.f.name, b.circuits.map((c) => `${c.no} ${c.desc}`)])).toEqual([['DB 1', ['1 Lights', '2 Sockets', '3 Shower']], ['DB 2', ['1 Garage']]])
    expect([x.right, x.from.fixed]).toEqual([[], undefined])
  })

  it('are more of the same board where only its name is on them again, and another board where they begin again or are somewhere else', async () => {
    const [first, more, again, other] = [board('DB 1', [['1', 'Lights', '60898', 'B', '6', '', '']]), board('DB 1', [['2', 'Sockets', '60898', 'B', '32', '', '']]), board('DB 1', [['1', 'Pump', '60898', 'B', '6', '', '']]), board('DB 1', [['3', 'Shed', '60898', 'B', '6', '', '']])]
    const hall = (s: Sheet) => s.page.words.find((w) => w.s === 'Hall')!
    hall(more).s = ''
    hall(other).s = 'Yard'
    expect(boards((await read(certificate(), first, more, again)).data).map((b) => [b.f.name, b.f.location, b.circuits.map((c) => c.desc)])).toEqual([['DB 1', 'Hall', ['Lights', 'Sockets']], ['DB 1', 'Hall', ['Pump']]])
    expect(boards((await read(certificate(), first, other)).data).map((b) => [b.f.location, b.circuits.map((c) => c.desc)])).toEqual([['Hall', ['Lights']], ['Yard', ['Shed']]])
  })

  it('are more of the last board where nothing is over circuits that go on from its own, and whoever tested that is still named', async () => {
    const tested = (s: Sheet, who: string) => s.panel('', 'TESTED BY', 40).box('Name:', 80, 14, 150, who).box('Date:', 340, 14, 80, who && DAY)
    const ways = (...all: string[]) => all.map((x) => [x.slice(0, 1), x.slice(2), '60898', 'B', '6', '', ''])
    const x = await read(certificate(), tested(board('DB 1', ways('1 Lights', '2 Sockets')), 'Lee Marsh'), tested(board('', ways('3 Shower')), ''), tested(board('', ways('1 Pump')), ''))
    expect(boards(x.data).map((b) => [b.f.name, b.f.byName, b.circuits.map((c) => c.desc)])).toEqual([['DB 1', 'Lee Marsh', ['Lights', 'Sockets', 'Shower']], ['', undefined, ['Pump']]])
  })

  it('have the letters of an RCBO that are in each other’s place put right, on the board they are on, and can have them back', async () => {
    const x = await read(certificate(), board('DB 1', [['1', 'Lights', '61009', 'B', '6', '61009', 'A']]), board('DB 2', [['1', 'Shower', '61009', 'A', '40', '61009', 'B'], ['2', 'Heater', '60898', 'AC', '16', '', '']]))
    expect(boards(x.data).map((b) => b.circuits.map((c) => [c.type, c.rcdType]))).toEqual([[['B', 'A']], [['B', 'A'], ['B', undefined]]])
    expect(x.right).toEqual(['The certificate has a type of RCD as the type of the breaker on DB 2: A for circuit 1, and AC for circuit 2. A breaker or an RCBO is B, C or D. It is down here as type B for circuits 1 and 2, with the type of its RCD in the box for that. Nothing on it says which for circuit 2, and B is the usual one. Change it if that is not what is fitted.'])
    expect(x.from.fixed?.map((f) => f.at)).toEqual(['b1:r0:type', 'b1:r0:rcdType', 'b1:r1:type'])
    expect(boards(asItWas(x.data, x.from.fixed!))[1].circuits.map((c) => c.type)).toEqual(['A', 'AC'])
  })

  it('have a letter that cannot be, where nothing says what it should be, left as it is and said', async () => {
    const x = await read(certificate(), board('DB 1', [['1', 'Lights', '61009', 'B', '6', '61009', 'A'], ['2', 'Shower', '', 'A', '40', '', ''], ['3', 'Heater', '61009', 'C', '16', '61009', 'C'], ['4', 'Lift', '60947-2', 'A', '63', '', ''], ['5', 'RCD for 6 to 9', '61008', 'A', '80', '61008', 'A']]))
    expect(boards(x.data)[0].circuits.map((c) => [c.type, c.rcdType])).toEqual([['B', 'A'], ['A', undefined], ['C', 'C'], ['A', undefined], ['A', 'A']])
    expect([x.right, x.from.fixed]).toEqual([[], undefined])
    expect(x.see).toEqual([
      'The type of the breaker on circuit 2 is one that only an RCD can have, and nothing on it says what it should be. It is as the certificate has it.',
      'The type of the RCD on circuit 3 is one that only a breaker can have: an RCD is type AC, A, F or B. It is as the certificate has it.',
    ])
  })

  it('say every type of surge protection that is ticked', async () => {
    const spd = async (...on: string[]) => {
      const s = fakeSheet('')
      s.panel('', 'DISTRIBUTION BOARD DETAILS', 60).box('DB reference:', 100, 20, 120, 'DB 1')
      ;['T1', 'T2', 'T3', 'N/A'].forEach((t, i) => s.box(t, 60 + i * 80, 40, 12, on.includes(t) ? '✓' : '', { h: 12 }))
      s.panel('', 'SCHEDULE OF CIRCUIT DETAILS', 200).table(10, 24, COLS, [['1', 'Shed', '60898', 'B', '16', '', '']])
      return boards((await read(s)).data)[0].f.spdType
    }
    expect([await spd('T2'), await spd('T1', 'T2'), await spd('N/A'), await spd('T2', 'N/A')]).toEqual(['T2', 'T1+2', 'N/A', 'T2+N/A'])
  })

  it('add what is on them to it: more departures, comments and observations', async () => {
    const more = fakeSheet('CONTINUATION FOR DEVIATIONS')
    more.panel('', 'DETAILS OF DEVIATIONS', 80).table(10, 24, [[['Declaration'], 80, true], [['Clause'], 80, true], [['Details of deviation'], 300, true]], [['Design', '10.3', 'One fitting is further off']])
    const said = fakeSheet('CONTINUATION FOR GENERAL COMMENTS')
    said.panel('', 'GENERAL COMMENTS', 100).box('General comments:', 10, 34, 500, 'The lamps were changed', { h: 50, side: 'over' })
    const lights = fakeSheet('EMERGENCY LIGHTING COMPLETION CERTIFICATE')
    lights.box('Certificate Number:', 430, -24, 110, NUMBER)
    lights.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 20, 200, 'Pat Lowe')
    const x = await read(lights, more, said)
    expect(x).toMatchObject({ formId: 'el-completion', number: NUMBER, data: { [tblKey('deviations')]: [{ decl: 'Design', clause: '10.3', detail: 'One fitting is further off' }] } })
    // it has no box for comments, so those are kept with it in words, and so is a table that has no place, by what is over it
    expect(x.data.also).toBe('General comments: The lamps were changed')
    expect((await read(certificate(), more)).data.also).toBe('Details of deviations: Declaration Design; Clause 10.3; Details of deviation One fitting is further off')

    const seen = fakeSheet('CONTINUATION FOR OBSERVATIONS')
    seen.panel('', 'OBSERVATIONS', 80).table(10, 24, [[['Item No'], 50, true], [['Observations'], 300, true], [['Classification code'], 100, true]], [['8', 'A blank is missing', 'C3']])
    const report = fakeSheet('ELECTRICAL INSTALLATION CONDITION REPORT')
    report.box('Certificate Number:', 430, -24, 110, NUMBER)
    report.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 20, 200, 'Pat Lowe')
    expect(observations((await read(report, seen)).data)).toMatchObject([{ n: '8', code: 'C3', text: 'A blank is missing' }])
  })

  it('have an observation tied to the item that it begins with, and no figure in one taken for that', async () => {
    const list = part(pickOf('eicr:full')!, 'checklist', 'inspFull')!.items
    const report = fakeSheet('ELECTRICAL INSTALLATION CONDITION REPORT')
    report.box('Certificate Number:', 430, -24, 110, NUMBER)
    report.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 20, 200, 'Pat Lowe')
    const items = ['4.4', '6.4', '7.12.1'].map((no) => list.find((x) => itemLabel(x.no, list) === no)!)
    report.panel('9', 'INSPECTION SCHEDULE FOR COMMERCIAL AND INDUSTRIAL PREMISES', 120).table(10, 24, [[['Item No'], 50], [['Description'], 380], [['Outcome'], 60, true]], items.map((x) => [itemLabel(x.no, list), x.text, 'C3']))
    const seen = ['4.4 The door is cracked', '4.4 - Its lock is stiff', '6.4 kW shower on the wrong cable', '6.4 A at the end of the ring', '7.12.1 A 30 mA RCD is missing', '4.4 and 6.4 are to be looked at again', '9.9 Nothing like it on the list']
    report.panel('10', 'OBSERVATIONS', 160).table(10, 24, [[['Item No'], 50, true], [['Observations'], 340, true], [['Classification code'], 100, true]], seen.map((s, i) => [String(i + 1), s, 'C3']))
    const x = await read(report)
    expect(observations(x.data).map((o) => [o.item, o.text])).toEqual([[items[0].no, 'The door is cracked'], [items[0].no, 'Its lock is stiff'], ['', seen[2]], ['', seen[3]], [items[2].no, 'A 30 mA RCD is missing'], ['', seen[5]], ['', seen[6]]])
  })

  it('are read by themselves as well, for whoever is asked which certificate they go with', async () => {
    const x = await read(board('DB 3', [['1', 'Shed', '61009', 'B', '16', '61009', 'A']]))
    expect(x).toMatchObject({ formId: 'sheet-board', number: '', see: [] })
    expect(boards(x.data)[0]).toMatchObject({ f: { name: 'DB 3' }, circuits: [{ no: '1', desc: 'Shed', type: 'B', rcdType: 'A' }] })
  })
})
