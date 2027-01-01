// How a certificate is set out on paper, looked at from the outside: where each word of it stands on the page. Every part has its
// number and its bar, a reading has what it is called straight before it on every form there is, a group has its name once, and what
// goes on over the page says there again what it is. What the older ones look like is kept by printedThen.test.ts.

import { describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate } from '../model/types'
import { newCertificate } from './autofill'
import { formOf, FORMS, PICKS, pickId, pickOf } from './forms'
import { allGroups, groupsOf } from './groups'
import { certPhotos, issuer } from './life'
import { LAID } from './names'
import { hasFirm, inOrder, numbersOn } from './order'
import { isUnwritten } from './parts'
import { boardSays, buildPdf } from './pdf'
import { allItems, askedFor, BOARD_FIELDS, boards, chkKey, CIRCUIT_COLS, partsOn, sigKey, tblKey, type FieldDef, type FormDef, type SectionDef } from './schema'

const S = defaultSettings()
Object.assign(S.company, { name: 'Example Electrical', address: '1 Sample Road', postcode: 'SA1 1AA', phone: '01632 960001' })
const IDS = PICKS.map(pickId)
type Fields = Extract<SectionDef, { kind: 'fields' }>

interface Word {
  text: string
  /** Where it begins, from the left of the page and from the top of it, in millimetres. */
  x: number
  y: number
}
/** What is written on each page, in the order that it is drawn in, with where it is. Writing that stands on end is left out. */
async function pages(c: Certificate): Promise<Word[][]> {
  const doc = await buildPdf(c, formOf(c)!, { ...newProject('A made-up job'), siteAddress: '14 Example Street', certificates: [] }, S)
  const mm = 25.4 / 72
  return (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((lines, i) => {
    doc.setPage(i + 1)
    const H = doc.internal.pageSize.getHeight()
    const out: Word[] = []
    let [x, y, lead, end] = [0, 0, 0, false]
    for (const [all, tl, tx, ty, text] of (lines ?? []).join('\n').matchAll(/([\d.-]+) TL|([\d.-]+) ([\d.-]+) Td|[\d.-]+ Tm\b|\bT\*|\(((?:\\.|[^\\)])*)\) Tj/g)) {
      if (tl !== undefined) lead = Number(tl) * mm
      else if (tx !== undefined) [x, y, end] = [Number(tx) * mm, H - Number(ty) * mm, false]
      else if (all === 'T*') y += lead
      else if (all.endsWith('Tm')) end = true
      else if (!end) out.push({ text: text.replace(/\\(.)/g, '$1'), x, y })
    }
    return out
  })
}
const said = (page: readonly Word[]) => page.map((w) => w.text).join(' ')

/** One with something different in every box that takes words, and the rest as they come. It is a draft, for every box of it to be there. */
function made(pick: string, more: Record<string, unknown> = {}, how: Partial<Certificate> = {}): { c: Certificate; form: FormDef; vals: Map<string, FieldDef> } {
  const form = pickOf(pick)!
  const c = newCertificate(pick, newProject('A made-up job'), S)
  const d = c.data
  const vals = new Map<string, FieldDef>()
  let n = 0
  for (const s of form.sections) {
    if (s.kind === 'fields')
      for (const f of s.fields) {
        if (f.auto || f.options || f.type === 'check' || f.type === 'date') continue
        const v = `V${String(++n).padStart(3, '0')}`
        d[f.id] = v
        vals.set(v, f)
      }
    if (s.kind === 'checklist') for (const x of allItems(s, d)) if (!x.head && !x.note) d[chkKey(s.id, x.no)] = s.outcomes[0]
    if (s.kind === 'table' && !s.fixed) d[tblKey(s.id)] = [1, 2].map((r) => Object.fromEntries(s.columns.map((x) => [x.id, x.type === 'tick' ? '✓' : x.options ? x.options[0] : `L${r}`])))
    if (s.kind === 'signatures') for (const r of s.roles) Object.assign(d, { [sigKey(r.id, 'name')]: 'Sam Example', [sigKey(r.id, 'position')]: 'Electrician' })
  }
  Object.assign(d, more)
  return { c: { ...c, ...how, data: d }, form, vals }
}
const circuits = (n: number) => Array.from({ length: n }, (_, i) => Object.fromEntries(CIRCUIT_COLS.map((c) => [c.id, c.type === 'tick' ? '✓' : c.id === 'no' ? String(i + 1) : c.id === 'desc' ? `Circuit number ${i + 1}` : '0.4'])))
const board = (name: string, n: number) => ({ id: name, f: { name, location: 'Under the stairs', zdb: '0.21', ipf: '1.8', phases: '1' }, circuits: circuits(n) })

describe('a box on paper', () => {
  it('has what it is called straight before what is in it, on every form', async () => {
    for (const pick of IDS) {
      const { c, form, vals } = made(pick)
      let looked = 0
      for (const whole of await pages(c)) {
        // the address in large letters over the first part is the name of the whole of it
        const page = whole.slice(Math.max(0, whole.findIndex((w) => w.text === 'COMPANY DETAILS')))
        for (const w of page) {
          const f = vals.get(w.text.slice(0, 4))
          if (!f) continue
          // what is nearest to it at its left on the same line, or over it where the label of a long one is
          const left = page.filter((x) => x !== w && x.x < w.x && Math.abs(x.y - w.y) < 2.6).sort((a, b) => b.x - a.x)[0]
          const over = page.filter((x) => x !== w && Math.abs(x.x - w.x) < 0.1 && x.y < w.y && w.y - x.y < 7).sort((a, b) => b.y - a.y)[0]
          const sec = form.sections.find((s): s is Fields => s.kind === 'fields' && s.fields.includes(f))!
          const g = groupsOf(form, sec, sec.fields).find((x) => x.boxes.some((b) => b.f === f))!
          const says = `${g.boxes.find((b) => b.f === f)!.says || g.name}`.replace(/Δ/g, 'd').replace(/[–—]/g, '-').replace(/’/g, "'")
          expect([left, over].some((x) => x && says.includes(x.text)), `${pick}: “${says}” has “${left?.text}” at its left and “${over?.text}” over it`).toBe(true)
          // and it is beside it, not on the far side of the page
          if (left && says.includes(left.text)) expect(w.x - left.x, `${pick}: ${says}`).toBeLessThan(80)
          looked++
        }
      }
      expect(looked, pick).toBeGreaterThan(form.id.startsWith('sheet') ? 1 : 3)
    }
  }, 60_000)

  it('is in one group and no other, whatever is asked for, and every group is of boxes that there are', () => {
    for (const form of PICKS)
      for (const s of form.sections)
        if (s.kind === 'fields') {
          const has = groupsOf(form, s, s.fields).flatMap((g) => g.boxes.map((b) => b.f.id))
          expect([...has].sort(), `${pickId(form)}, ${s.title}`).toEqual(s.fields.map((f) => f.id).sort())
        }
    const there = new Set(BOARD_FIELDS.map((f) => f.id))
    for (const id of FORMS.flatMap((f) => f.sections).concat(PICKS.flatMap((f) => f.sections)).flatMap((s) => (s.kind === 'fields' ? s.fields.map((f) => f.id) : []))) there.add(id)
    expect(allGroups().flatMap(([at, name, ids]) => ids.filter((id) => !there.has(id)).map((id) => `${at}, ${name}: ${id}`))).toEqual([])
  })

  it('has its unit in it where nobody has written the figure yet', async () => {
    const c = newCertificate('eicr', newProject('A made-up job'), S)
    const all = said((await pages(c)).flat())
    for (const x of [/fault current Ipf kA/, /loop impedance Ze ohm/, /csa mm²/, /Rated current A /, /Zdb ohm/, /Idn mA/]) expect(all).toMatch(x)
  })
})

describe('the parts on paper', () => {
  it('are numbered from one in the order that they come in, each of them once', async () => {
    for (const pick of IDS) {
      const { c, form } = made(pick, {}, { status: 'issued', issued: '2027-01-15', laid: LAID })
      const titles = new Map(partsOn(form, c.data).map((s) => [s.title.toUpperCase(), s]))
      const words = (await pages(c)).flat()
      // the number of a part stands just before its name
      const bars = words.flatMap((w, i) => ((titles.has(w.text) || w.text === 'COMPANY DETAILS') && /^\d+$/.test(words[i - 1]?.text ?? '') ? [Number(words[i - 1].text)] : []))
      expect(bars.length, pick).toBeGreaterThan(form.id.startsWith('sheet') ? 0 : 2)
      expect(new Set(bars).size, pick).toBe(bars.length)
      expect([...bars].sort((a, b) => a - b), pick).toEqual(bars)
    }
  }, 60_000)

  it('have the same numbers on the screen as on paper, and come in the same order there', async () => {
    const p = { ...newProject('A made-up job'), siteAddress: '14 Example Street', certificates: [] }
    const plain = (v: string) => v.replace(/[–—]/g, '-').replace(/’/g, "'").toUpperCase()
    const boarded = (form: FormDef) => (form.sections.some((s) => s.kind === 'boards') ? { boards: [board('Garage board', 3), board('Shed board', 2)] } : {})
    const photos = [{ id: 'x', item: 0, caption: 'The meter' }]
    for (const pick of IDS)
      for (const [how, c] of [
        ['begun', { ...newCertificate(pick, newProject('A made-up job'), S) }],
        ['filled in', made(pick, boarded(pickOf(pick)!)).c],
        ['issued', made(pick, boarded(pickOf(pick)!), { status: 'issued', issued: '2027-01-15', laid: LAID, photos }).c],
        ['issued with no board', made(pick, {}, { status: 'issued', issued: '2027-01-15', laid: LAID }).c],
      ] as [string, Certificate][]) {
        const form = formOf(c)!
        // the sheet for one board is nothing without it, and has the numbers of one from the start
        if (form.id === 'sheet-board' && !boards(c.data).length) continue
        if (how === 'begun') c.data.clientName = c.data.siteAddress = c.data.parent = 'Somebody'
        expect(isUnwritten(form, c), `${pick}, ${how}`).toBe(false)
        const on = numbersOn(form, c, { firm: hasFirm(c, issuer(c, p, S)), photos: certPhotos(p, c).length > 0 })
        const screen = [{ id: 'company', title: 'Company details' }, ...inOrder(form, c, partsOn(form, c.data)), { id: 'photos', title: 'Photographs' }].flatMap((s) => (on.has(s.id) ? [`${on.get(s.id)} ${plain(form.id === 'sheet-board' && s.id === 'sign' ? 'Tested by' : s.title)}`] : []))
        const words = (await pages(c)).flat()
        const starts = [...new Set(screen.map((x) => x.replace(/^\d+ /, '').slice(0, 24))), 'TESTED BY']
        const paper = new Set(words.flatMap((w, i) => (/^\d+$/.test(words[i - 1]?.text ?? '') && starts.some((x) => w.text.startsWith(x)) && !w.text.endsWith('(CONTINUED)') ? [`${words[i - 1].text} ${w.text.replace(/ - (GARAGE|SHED) BOARD$| \(SERIAL OR ASSET NUMBERS\)$/, '')}`] : [])))
        // who tested it has a number of its own, on the page with the board: on the screen it is with whoever signs
        const extra = [...paper].filter((x) => / TESTED BY$/.test(x) && !screen.includes(x))
        expect(extra.length, `${pick}, ${how}`).toBe(form.id !== 'sheet-board' && boards(c.data).length ? 1 : 0)
        expect(screen, `${pick}, ${how}`).toEqual([...paper].filter((x) => !extra.includes(x)))
      }
  }, 120_000)

  it('say what they are again where they go on over the page', async () => {
    const { c } = made('eicr', { boards: [board('Garage board', 40)] }, { status: 'issued', issued: '2027-01-15', laid: LAID })
    const all = await pages(c)
    // the list of what was looked at: its name and what the letters mean are at the head of every page that it is on
    const list = all.filter((p) => p.some((w) => /^INSPECTION SCHEDULE/.test(w.text)))
    expect(list.length).toBeGreaterThan(1)
    for (const [i, p] of list.entries()) expect([/INSPECTION SCHEDULE[^(]* \(CONTINUED\)/.test(said(p)), (said(p).match(/acceptable condition/g) ?? []).length], String(i)).toEqual([i > 0, 1])
    // and a board says which one it is, where it is and what was found at it
    const on = all.filter((p) => p.some((w) => w.text === 'CIRCUIT DETAILS'))
    expect(on.length).toBeGreaterThan(1)
    for (const [i, p] of on.entries()) {
      expect(said(p), String(i)).toMatch(/GARAGE BOARD( \(CONTINUED\))? Distribution board Designation Garage board Location Under the stairs .*Zdb 0.21 ohm Ipf 1.8 kA/)
      expect(said(p).includes('(CONTINUED)'), String(i)).toBe(i > 0)
    }
    expect(on.map((p) => p.filter((w) => /^Circuit number \d+$/.test(w.text)).length).reduce((n, x) => n + x, 0)).toBe(40)
  })

  it('have all that is asked of a board over its circuits', () => {
    const on = boardSays({}).flat().flatMap((g) => g.boxes.map((b) => b.id))
    expect([...on].sort()).toEqual(BOARD_FIELDS.map((f) => f.id).filter((id) => id !== 'other').sort())
  })

  it('leave out nothing that is asked for: every box of every form is on it, filled in or not', async () => {
    for (const pick of IDS) {
      const { c, form, vals } = made(pick)
      const on = new Set((await pages(c)).flat().flatMap((w) => w.text.match(/V\d{3}/g) ?? []))
      const asked = new Set(partsOn(form, c.data).flatMap((s) => (s.kind === 'fields' ? askedFor(s.fields, c.data) : [])).map((f) => f.id))
      expect([...vals].filter(([v, f]) => asked.has(f.id) && !on.has(v)).map(([, f]) => f.id), pick).toEqual([])
    }
  }, 60_000)
})
