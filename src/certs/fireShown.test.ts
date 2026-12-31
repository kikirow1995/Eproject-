// What a fire alarm certificate says on paper, in its check and in the answers it offers, going by how it was filled in.

import { describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate, ObsCode } from '../model/types'
import { mayBeAbsent } from './absent'
import { newCertificate } from './autofill'
import { checkCertificate } from './check'
import { FORM, formOf, onNewest } from './forms'
import { buildPdf } from './pdf'
import { offersFor } from './quickOffers'
import { chkKey, partsOn, sigKey, tblKey, type FormDef } from './schema'
import { putUsual } from './usualIn'

const S = defaultSettings()
const p = newProject('Offices')
const PERIODIC = 'Periodic inspection and test'
const YEARLY = 'Inspection and test over a 12-month period'
const NOTHING = /no items adversely affecting/

const by = (role: string, name: string) => ({ [sigKey(role, 'name')]: name, [sigKey(role, 'position')]: 'Fire alarm engineer', [sigKey(role, 'date')]: '2026-12-01' })
/** A certificate as the quick way starts it, with what it says and every line that is still open ticked. */
function made(id: string, data: Record<string, unknown> = {}, ticked = true): Certificate {
  const c = newCertificate(id, p, S)
  const form = FORM[id]
  Object.assign(c.data, data)
  putUsual(form, c)
  if (ticked) for (const s of partsOn(form, c.data)) if (s.kind === 'checklist') for (const x of s.items) if (!x.head) c.data[chkKey(s.id, x.no)] ??= s.outcomes[0]
  return c
}
const service = (data: Record<string, unknown> = {}, ticked = true) => made('fire-service', { siteAddress: '4 Mill Lane, Sampletown', visitDate: '2026-12-01', visitType: 'Six-monthly', visitCovers: PERIODIC, systemOperational: 'Yes', ...data }, ticked)
const found = (code: ObsCode, item: string) => ({ obs: [{ id: 'o', code, text: 'Racking has been put up under it.', item, where: 'Store 2' }] })
/** What is written on each page of the PDF. */
const pages = async (c: Certificate, f: FormDef = formOf(c)!) => {
  const doc = await buildPdf(c, f, p, S)
  return (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((x) => [...(x ?? []).join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(.)/g, '$1')))
}
const all = async (c: Certificate) => (await pages(c)).flat().join(' ')
const check = (c: Certificate) => checkCertificate(FORM[c.formId], c, p, '2026-12-02', S.company).map((r) => r.text)
const offered = (id: string, form: string, data: Record<string, unknown>) => {
  const c = { ...newCertificate(form, p, S), data }
  const f = FORM[form].sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).find((x) => x.id === id)!
  return offersFor(f, { form: FORM[form], cert: c, p, s: S, today: '2026-12-01', time: '10:00' }).map((x) => x.says)
}

describe('a fire alarm certificate on paper', () => {
  it('says that nothing is wrong only where it was looked at and nothing is', async () => {
    expect(await all(service({ overall: 'SATISFACTORY' }))).toMatch(NOTHING)
    for (const [why, c] of [['nothing filled in', service({}, false)], ['a line crossed', service({ [chkKey('tested', '2.2')]: '✗' })], ['not satisfactory', service({ overall: 'UNSATISFACTORY' })], ['not left working', service({ systemOperational: 'No' })], ['a defect in words alone', service({ overall: 'SATISFACTORY', defects: 'The call point by the bar is stiff.' })]] as const) {
      expect(await all(c), why).not.toMatch(NOTHING)
      expect(await all(c), why).toContain('No observations recorded.')
    }
  })

  it('has its title in two halves, each on a line of its own', async () => {
    const [front] = await pages(service())
    expect(front).toEqual(expect.arrayContaining(['FIRE DETECTION AND FIRE ALARM SYSTEM', 'INSPECTION AND SERVICING CERTIFICATE']))
  })

  it('asks for no details of a line that was not ticked or does not apply', async () => {
    const design = made('fire-design', { [chkKey('limits', '1')]: '✓', [chkKey('limits', '6')]: '✓' }, false)
    const says = await all(design)
    expect(says).not.toMatch(/Details: |What they are: /)
    // and one that was ticked still shows that its answer is wanting
    expect(says).toContain('For: ')
  })

  it('never leaves one line of a list by itself on a page', async () => {
    /** How many of these lines there are on each page. */
    const spread = async (c: Certificate, lines: string[]) => (await pages(c)).map((page) => lines.filter((x) => page.some((t) => t.startsWith(x))).length)
    for (let n = 2; n <= 20; n++) {
      const loops = Array.from({ length: n }, (_, i) => `Loop ${i + 1}, `)
      const on = await spread(made('fire-install', { siteAddress: '4 Mill Lane, Sampletown', [tblKey('cables')]: loops.map((x) => ({ circuit: `${x}east`, cable: 'FP200' })) }), loops)
      expect([on.reduce((a, b) => a + b), on.includes(1)], `${n} rows of a table`).toEqual([n, false])
    }
    const limits = FORM['fire-design'].sections.flatMap((s) => (s.kind === 'checklist' ? s.items : [])).map((x) => x.text.slice(0, 40))
    for (let n = 1; n <= 12; n++) {
      const on = await spread(made('fire-design', { siteAddress: '4 Mill Lane, Sampletown', objectives: Array(n).fill('Protection of life.').join('\n') }), limits)
      expect([on.reduce((a, b) => a + b), on.includes(1)], `a list under ${n} lines of objectives`).toEqual([limits.length, false])
    }
  })

  it('never has the signatures alone on its last page', async () => {
    const yearly = service({ visitType: 'Annual', visitCovers: `${PERIODIC}; ${YEARLY}`, overall: 'SATISFACTORY', generalCondition: 'In good order throughout.', operationalLimitations: 'None', variations: 'None', ...by('engineer', 'Sam Carter'), ...by('customer', 'Jo Fields') })
    const last = (await pages(yearly)).at(-1)!
    expect(last).toContain('CERTIFICATION OF INSPECTION AND SERVICING')
    expect(last).toContain('VARIATIONS AND RELATED DOCUMENTS')
  })
})

describe('the check of a fire alarm service', () => {
  it('asks what is wrong with a system that was not left working', () => {
    expect(check(service({ systemOperational: 'No' })).join()).toMatch(/not left working, with no observation/)
    expect(check(service({ systemOperational: 'No', ...found('C2', '2.2') })).join()).not.toMatch(/with no observation/)
  })

  it('says once, and at the place, what stands in the way of a satisfactory result', () => {
    const about = (data: Record<string, unknown>, what: RegExp) => check(service({ ...data, overall: 'SATISFACTORY' })).filter((x) => what.test(x))
    expect(about({ [chkKey('inspected', '1.10')]: '✗' }, /1\.10|✗|crossed/)).toEqual([expect.stringMatching(/item 1\.10 is crossed/)])
    expect(about({ systemOperational: 'No' }, /left (fully|not)|not left/)).toEqual([expect.stringMatching(/down as not left working/)])
  })

  it('asks for the code of a defect that is only written down', () => {
    const uncoded = /none of them is an observation with a code/
    for (const [defects, obs, asks] of [['The call point by the bar is stiff.', {}, true], ['The call point by the bar is stiff.', found('C3', '2.1'), false], ['None', {}, false], ['', {}, false]] as const) expect(uncoded.test(check(service({ defects, ...obs })).join()), `${defects} ${Object.keys(obs)}`).toBe(asks)
  })

  it('takes a crossed line as weighed once an observation has given it a code', () => {
    const crossed = { [chkKey('inspected', '1.10')]: '✗', overall: 'SATISFACTORY' }
    expect(check(service(crossed)).join()).toMatch(/crossed, and the result says SATISFACTORY/)
    expect(check(service({ ...crossed, ...found('C3', '1.10') })).join()).not.toMatch(/crossed, and the result says/)
  })

  it('asks about the cells of vented batteries where the visit covers those', () => {
    const vented = /2\.12 says N\/A/
    expect(check(service({ visitCovers: `Quarterly inspection of vented batteries; ${PERIODIC}` })).join()).toMatch(vented)
    expect(check(service()).join()).not.toMatch(vented)
    expect(check(service({ visitType: 'Quarterly', visitCovers: 'Quarterly inspection of vented batteries' })).join()).not.toMatch(vented)
  })
})

describe('the check of a commissioning certificate', () => {
  it('asks when outstanding work is to be done only once there is some', () => {
    const when = /That work should be completed/
    for (const [outstanding, asks] of [['', false], ['None', false], ['The door holder in the lobby', true]] as const) expect(when.test(check(made('fire-commission', { outstanding })).join()), outstanding || 'nothing said').toBe(asks)
  })
})

describe('what is offered on a fire alarm certificate', () => {
  it('has the rate of false alarms worked out from how many there were and how many detectors there are', () => {
    expect(offered('falseAlarmRate', 'fire-service', { falseAlarms: '3', devices: '64 / 9 / 18' })).toEqual(['4.7', 'Not known'])
    expect(offered('falseAlarmRate', 'fire-service', { falseAlarms: '3' })).not.toContain('4.7')
  })

  it('lets a commissioning certificate say that there is to be no soak test', () => {
    expect(offered('soakWeeks', 'fire-commission', {})).toContain('N/A')
    expect(offered('soakWeeks', 'fire-design', {})).not.toContain('N/A')
  })

  it('asks what a system may be without on the lists that have lines about it, and never takes it for granted', () => {
    for (const [id, sec, items] of [['fire-commission', 'checks', ['4', '10', '11']], ['fire-accept', 'accepted', ['3']], ['fire-service', 'tested', ['2.7', '2.8']], ['fire-service', 'yearInspected', ['4.3', '4.4']], ['fire-service', 'yearTested', ['5.4']]] as const) {
      const s = FORM[id].sections.find((x) => x.id === sec)
      if (s?.kind !== 'checklist') throw new Error(`${id} has no list ${sec}`)
      const got = mayBeAbsent(FORM[id], s, {}, p)
      expect(got.flatMap((x) => x.items), `${id} ${sec}`).toEqual(items)
      expect(got.some((x) => x.sure), `${id} ${sec}`).toBe(false)
      for (const no of items) expect(s.items.find((x) => x.no === no)?.text, no).toMatch(/visual|receiving centre|interfaces/i)
      expect(mayBeAbsent(FORM[id], s, { [chkKey(sec, items[0])]: '✓' }, p).flatMap((x) => x.items)).toEqual(items.slice(1))
    }
  })
})

describe('an old draft of a service put on the newest list', () => {
  it('does not say that the yearly items were gone through where they were down as N/A', () => {
    const on = (v: string) => {
      const c = { formId: 'fire-service', data: { [chkKey('checks', '2')]: '✓', [chkKey('checks', '13')]: v } as Record<string, unknown> }
      onNewest(c)
      return c.data.visitCovers
    }
    expect([on('✓'), on('N/A')]).toEqual([`${PERIODIC}; ${YEARLY}`, PERIODIC])
  })
})
