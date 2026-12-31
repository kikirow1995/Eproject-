import { describe, expect, it } from 'vitest'
import { siteFaults } from '../elec/faults'
import { buildDemo } from '../model/demo'
import { allNotes, certObservations, openCount, setDealt } from '../model/notes'
import { newProject } from '../model/ops'
import { buildIndex } from '../model/search'
import { tookIn } from '../model/settle'
import { isTemplateFile, takeTemplates, templateFile } from '../model/templates'
import type { Project, Settings } from '../model/types'
import { newCertificate } from './autofill'
import { followCert } from './both'
import { checkCertificate } from './check'
import { FORM, FORMS } from './forms'
import { splitAddress } from '../model/address'
import { jobName, UNNAMED } from './jobs'
import { boards, CIRCUIT_COLS, RESULT_COLS, str } from './schema'
import { ALL_PARTS, inTemplate, newTemplate, partsOf, putTemplate, templateData, templateSection } from './templates'

const settings = (): Settings => ({
  company: { name: 'A Company', address: '1 The Yard', postcode: 'AB1 2CD', phone: '', email: '', website: '', scheme: '', registration: '12345', logo: '' },
  engineers: [],
  instruments: { mft: '', continuity: '', insulation: '', loop: '', rcd: '', electrode: '' },
  theme: 'dark',
  certSeq: 1,
  welcomed: false,
})
const bare = (): Project => ({ ...newProject('Certificates'), only: 'certs' })

describe('certificate templates', () => {
  const p = buildDemo()
  const form = FORM.eicr
  const cert = newCertificate('eicr', p, settings())
  Object.assign(cert.data, { clientName: 'Jo Bloggs', siteAddress: '14 Elm Road', extent: 'The whole of the fixed wiring', ze: '0.19', 'chk:inspection:1.1': '✓' })
  cert.data.obs = [{ code: 'C3', text: 'No label at the board', where: 'Hall', item: '', oid: 'one-of-this-job' }]

  it('keeps the wording and the circuits, and nothing that belongs to one job', () => {
    const d = templateData(form, cert.data, ALL_PARTS)
    expect(d.extent).toBe('The whole of the fixed wiring')
    for (const k of ['clientName', 'siteAddress', 'ze', 'ipf', 'clientAddress', 'occupier']) expect(d[k]).toBeUndefined()
    const had = boards(cert.data).flatMap((b) => b.circuits)
    const got = boards(d).flatMap((b) => b.circuits)
    expect(got.map((r) => r.desc)).toEqual(had.map((r) => r.desc))
    for (const r of got) {
      expect(r.cid).toBeUndefined()
      expect(r.exp).toBeUndefined()
      for (const c of CIRCUIT_COLS) if (RESULT_COLS.has(c.id)) expect(['', 'N/A']).toContain(r[c.id])
    }
    expect(JSON.stringify(d)).not.toContain('one-of-this-job')
    expect(JSON.stringify(d)).not.toContain('Jo Bloggs')
  })

  it('leaves out what was not asked for', () => {
    const d = templateData(form, cert.data, { words: true, supply: false, schedule: false, outcomes: false, obs: false })
    expect(partsOf(form, d)).toEqual({ words: true, supply: false, schedule: false, outcomes: false, obs: false })
  })

  it('never offers a signature or a date on any form', () => {
    for (const f of FORMS)
      for (const sec of f.sections) {
        const t = templateSection(sec)
        if (sec.kind === 'signatures') expect(t).toBeUndefined()
        if (t?.kind === 'fields') for (const x of t.fields) expect(x.type).not.toBe('date')
      }
  })

  it('starts a certificate where there is no build: its circuits, wording and observations are there', () => {
    const t = newTemplate('eicr', 'Three bed semi', templateData(form, cert.data, ALL_PARTS))
    const c = newCertificate('eicr', bare(), settings(), { template: t })
    expect(c.data.extent).toBe('The whole of the fixed wiring')
    expect(boards(c.data).flatMap((b) => b.circuits)).toHaveLength(boards(cert.data).flatMap((b) => b.circuits).length)
    expect(c.data.obs).toEqual([{ code: 'C3', text: 'No label at the board', where: 'Hall', item: '' }])
    // two from the same template do not share a board
    const again = newCertificate('eicr', bare(), settings(), { template: t })
    expect(boards(again.data)[0].id).not.toBe(boards(c.data)[0].id)
  })

  it('on a job with a build leaves the job’s own boards and supply alone', () => {
    const t = newTemplate('eicr', 'x', { extent: 'From the template', earthing: 'TT', boards: [{ id: 'z', f: { name: 'Template board' }, circuits: [{ no: '1', desc: 'Template circuit' }] }] })
    const plain = newCertificate('eicr', p, settings())
    const c = newCertificate('eicr', p, settings(), { template: t })
    expect(c.data.extent).toBe('From the template')
    if (str(plain.data.earthing)) expect(c.data.earthing).toBe(plain.data.earthing)
    expect(boards(c.data).map((b) => b.f.name)).toEqual(boards(plain.data).map((b) => b.f.name))
  })

  it('leaves it to the job to say what the premises are, whose network they are on and what it was tested with', () => {
    const office: Project = { ...newProject('Offices'), premises: 'commercial', supply: { ...newProject('').supply, dno: 'Northern Powergrid' } }
    const mine = { ...settings(), instruments: { ...settings().instruments, mft: 'Seaward 1735 101' } }
    const house = { premises: 'Domestic', extent: 'From the template', instMft: 'Megger 1741 202' }
    const c = newCertificate('eicr', office, mine, { template: newTemplate('eicr', 'x', house) })
    expect(c.data).toMatchObject({ premises: 'Commercial', extent: 'From the template', instMft: 'Seaward 1735 101' })
    // a box that goes by another is left with the answer that it goes by
    const mill = newCertificate('eicr', office, mine, { template: newTemplate('eicr', 'x', { premises: 'Other', premisesOther: 'A converted mill' }) })
    expect([mill.data.premises, mill.data.premisesOther]).toEqual(['Commercial', undefined])
    const d: Record<string, unknown> = { premises: 'Domestic' }
    putTemplate(form, d, newTemplate('eicr', 'x', { premises: 'Other', premisesOther: 'A converted mill' }))
    expect(d).toEqual({ premises: 'Domestic' })
    putTemplate(form, d, newTemplate('eicr', 'x', { premises: 'Other', premisesOther: 'A converted mill' }), { over: true })
    expect(d).toEqual({ premises: 'Other', premisesOther: 'A converted mill' })
    const pv = (p: Project) => newCertificate('pv', p, mine, { template: newTemplate('pv', 'x', { dno: 'UK Power Networks' }) }).data.dno
    expect(pv(office)).toBe('Northern Powergrid')
    // where nothing here says, the template does: a job that is only a certificate starts as a home, which nobody said
    expect(pv({ ...office, supply: { ...office.supply, dno: '' } })).toBe('UK Power Networks')
    const alone = newCertificate('eicr', bare(), settings(), { template: newTemplate('eicr', 'x', { ...house, premises: 'Commercial' }) })
    expect(alone.data).toMatchObject({ premises: 'Commercial', instMft: 'Megger 1741 202' })
  })

  it('on a certificate part-filled goes only in the blanks, unless told to write over', () => {
    const t = newTemplate('eicr', 'x', { extent: 'From the template', limitations: 'None agreed' })
    const d: Record<string, unknown> = { extent: 'Typed here' }
    putTemplate(form, d, t)
    expect(d.extent).toBe('Typed here')
    putTemplate(form, d, t, { over: true })
    expect(d.extent).toBe('From the template')
    // the reverse holds too: nothing it does not hold is blanked
    putTemplate(form, d, newTemplate('eicr', 'empty'), { over: true })
    expect(d.extent).toBe('From the template')
  })

  it('gives an added inspection item a number of its own where that one is taken, and its observation follows', () => {
    const sec = form.sections.find((s) => s.kind === 'checklist')!
    const t = newTemplate('eicr', 'x', { [`extra:${sec.id}`]: [{ no: 'X1', text: 'From the template' }], [`chk:${sec.id}:X1`]: 'C3', obs: [{ code: 'C3', text: 'About it', where: '', item: 'X1' }] })
    const d: Record<string, unknown> = { [`extra:${sec.id}`]: [{ no: 'X1', text: 'Mine' }], [`chk:${sec.id}:X1`]: '✓' }
    putTemplate(form, d, t)
    expect(d[`extra:${sec.id}`]).toEqual([{ no: 'X1', text: 'Mine' }, { no: 'X2', text: 'From the template' }])
    expect(d[`chk:${sec.id}:X1`]).toBe('✓')
    expect(d[`chk:${sec.id}:X2`]).toBe('C3')
    expect((d.obs as { item: string }[])[0].item).toBe('X2')
  })

  it('goes to someone else as a file, and comes in with a backup', () => {
    const t = newTemplate('eicr', 'Rental', { extent: 'All of it' })
    const file = JSON.parse(JSON.stringify(templateFile([t])))
    expect(isTemplateFile(file)).toBe(true)
    const s = settings()
    expect(takeTemplates(s, file.templates)).toContain('1 certificate template added')
    expect(takeTemplates(s, file.templates)).toContain('already have')
    expect(s.templates).toHaveLength(1)
    // damaged ones, or ones for a form that does not exist, are left out
    takeTemplates(s, [null, { id: 'q' }, { ...t, id: 'n', formId: 'nope' }])
    expect(s.templates).toHaveLength(1)
    expect(tookIn(settings(), s).templates).toHaveLength(1)
  })

  it('has something to fill in on every form', () => {
    for (const f of FORMS) expect(f.sections.some((s) => (s.kind === 'fields' ? s.fields.some(inTemplate) : s.kind !== 'text' && s.kind !== 'signatures')), f.id).toBe(true)
  })
})

describe('a job with only certificates', () => {
  it('takes who and where from its certificate, and gives them to the next', () => {
    const p = bare()
    const c = newCertificate('eicr', p, settings())
    p.certificates.push(c)
    const before = { ...c.data }
    c.data.clientName = 'Jo Bloggs'
    c.data.siteAddress = '14 Elm Road\nLeeds\nLS1 4AB'
    followCert(p, before, c)
    expect(p.client.name).toBe('Jo Bloggs')
    expect([p.siteAddress, p.sitePostcode]).toEqual(['14 Elm Road\nLeeds', 'LS1 4AB'])
    expect(p.name).toBe('14 Elm Road')
    const next = newCertificate('fire-service', p, settings())
    expect(next.data.siteAddress).toContain('14 Elm Road')
    expect(str(next.data.siteAddress)).toContain('LS1 4AB')
    expect(next.data.clientName).toBe('Jo Bloggs')
  })

  it('does not change what was typed differently on the job, and fills in what a job with a build has nothing for', () => {
    const p = { ...bare(), name: 'My own name', client: { ...bare().client, name: 'The landlord' } }
    const c = newCertificate('eicr', p, settings())
    const before = { ...c.data, clientName: 'Someone' }
    c.data.clientName = 'Someone else'
    followCert(p, before, c)
    expect([p.name, p.client.name]).toEqual(['My own name', 'The landlord'])
    const b = newProject('With a build')
    followCert(b, {}, { ...c, data: { clientName: 'New' } })
    expect([b.name, b.client.name]).toEqual(['With a build', 'New'])
  })

  it('tells an address from its postcode', () => {
    expect(splitAddress('14 Elm Road, Leeds LS1 4AB')).toEqual({ address: '14 Elm Road, Leeds', postcode: 'LS1 4AB' })
    expect(splitAddress('Unit 3\nThe Mill')).toEqual({ address: 'Unit 3\nThe Mill', postcode: '' })
    expect(splitAddress('')).toEqual({ address: '', postcode: '' })
    expect(jobName('', '')).toBe(UNNAMED)
  })

  it('is not offered supply figures nobody entered', () => {
    const p = bare()
    const c = newCertificate('eicr', p, settings())
    const rows = checkCertificate(FORM.eicr, c, p)
    expect(rows.some((r) => r.text.includes('Ze is empty'))).toBe(true)
    for (const r of rows) {
      expect(r.text).not.toContain('a new job starts with')
      if (r.fix) expect(Object.keys(r.fix.values).some((k) => ['ze', 'ipf', 'supplyRating', 'earthCsa', 'earthing'].includes(k))).toBe(false)
    }
  })

  it('has no building to be sent to', () => {
    expect(buildIndex(bare()).some((f) => f.type === 'building' || f.type === 'level')).toBe(false)
    expect(siteFaults(bare())).toEqual([])
  })
})

describe('company details on a certificate', () => {
  const p = bare()
  const c = newCertificate('eicr', p, settings())
  const says = (s: Settings) => checkCertificate(FORM.eicr, c, p, undefined, s.company).find((r) => r.section === 'company')
  it('are asked for before it is issued', () => {
    expect(says(settings())).toBeUndefined()
    const s = settings()
    s.company.registration = ' '
    expect(says(s)).toMatchObject({ level: 'warn', field: 'co-registration' })
    s.company.address = ''
    expect(says(s)?.text).toContain('address and registration number')
  })
})

describe('observations written only on a certificate', () => {
  it('are listed with the notes, ticked off, and stay so when it is amended', () => {
    const p = bare()
    const c = newCertificate('eicr', p, settings())
    c.data.obs = [
      { code: 'C2', text: 'Broken socket', where: 'Kitchen', item: '' },
      { code: 'C3', text: '', where: '', item: '' },
    ]
    p.certificates.push(c)
    const v = allNotes(p)
    expect(v).toHaveLength(1)
    expect(v[0]).toMatchObject({ source: 'cert', open: true, code: 'C2', about: 'Kitchen' })
    expect(openCount(p)).toBe(1)
    setDealt(p, c.id, 'Broken socket', true)
    expect(openCount(p)).toBe(0)
    p.certificates.push({ ...structuredClone(c), id: 'rev', replaces: c.id, dealt: undefined })
    c.replacedBy = 'rev'
    expect(certObservations(p).map((x) => [x.c.id, x.done])).toEqual([['rev', true]])
    setDealt(p, 'rev', 'Broken socket', false)
    expect(openCount(p)).toBe(1)
  })

  it('can be opened again after a confirmation said that they were done, until another says so', async () => {
    const { issueCert } = await import('./life')
    const p = bare()
    const c = newCertificate('eicr', p, settings())
    c.data.obs = [{ code: 'C2', text: 'Broken socket', where: 'Kitchen', item: '' }]
    c.data.overall = 'UNSATISFACTORY'
    p.certificates.push(c)
    issueCert(p, c.id, settings(), FORM.eicr, [], '2026-01-10')
    // one from before what is written on a certificate went on the job as well
    p.observations = []
    c.data.obs = [{ code: 'C2', text: 'Broken socket', where: 'Kitchen', item: '' }]
    const confirm = (day: string) => {
      const r = newCertificate('remedial', p, settings(), { about: c })
      for (const x of r.data['tbl:works'] as Record<string, string>[]) x.done = '✓'
      p.certificates.push(r)
      issueCert(p, r.id, settings(), FORM.remedial, [], day)
    }
    confirm('2026-01-20')
    expect(openCount(p)).toBe(0)
    setDealt(p, c.id, 'Broken socket', false)
    expect(openCount(p)).toBe(1)
    setDealt(p, c.id, 'Broken socket', true)
    expect([openCount(p), c.reopened, c.dealt]).toEqual([0, undefined, ['Broken socket']])
    setDealt(p, c.id, 'Broken socket', false)
    confirm('2026-02-20')
    expect([openCount(p), c.reopened]).toEqual([0, undefined])
  })

  it('are not listed twice where the job has them already', () => {
    const p = buildDemo()
    p.observations = [{ id: 'o1', code: 'C2', text: 'Loose', where: 'Hall', created: '', resolved: false }]
    p.certificates = []
    const c = newCertificate('eicr', p, settings())
    p.certificates.push(c)
    expect((c.data.obs as unknown[]).length).toBe(1)
    expect(certObservations(p)).toHaveLength(0)
  })
})
