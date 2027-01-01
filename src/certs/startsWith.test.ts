import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate, Project, Settings } from '../model/types'
import { newCertificate } from './autofill'
import { PICKS, pickId } from './forms'
import { issueCert } from './life'
import { putUsual, takeOutUsual } from './quickSteps'
import { blank, partsOn, sigKey, str } from './schema'
import { startsCount, startsSay, startsWith, type FromWhere } from './startsWith'
import { aboutTester, isAboutTester, keepAboutTester, testersFor } from './testers'

const start = defaultSettings()
const S: Settings = { ...start, company: { ...start.company, name: 'Carter Electrical', address: '1 High Street', registration: 'NIC1' }, instruments: { ...start.instruments, mft: 'MFT 1' } }
const formOf = (pick: string) => PICKS.find((f) => pickId(f) === pick)!
const begun = (pick: string, p: Project, s: Settings = S): Certificate => {
  const c = newCertificate(pick, p, s)
  putUsual(formOf(pick), c)
  return c
}
const from = (c: Certificate, p: Project, where: FromWhere, s: Settings = S) => startsWith(formOf(c.formId), c, p, s).find((x) => x.from === where)?.list ?? []

describe('what a certificate has in it before a word is typed', () => {
  const p = buildDemo()
  it.each(PICKS.map((f) => [pickId(f), f] as const))('%s: is each said once, with something in it, and is on the certificate', (pick, form) => {
    const c = begun(pick, p)
    const lots = startsWith(form, c, p, S)
    const all = lots.flatMap((x) => x.list)
    expect(new Set(all.map((x) => x.key)).size).toBe(all.length)
    expect(all.filter((x) => !x.says.trim())).toEqual([])
    const on = new Set([...partsOn(form, c.data).map((x) => x.id), 'company'])
    expect(all.filter((x) => !on.has(x.section)).map((x) => x.key)).toEqual([])
    expect(startsCount(lots)).toBe(all.length)
  })

  it('comes from the job, your own details and the usual answers, each under its name', () => {
    const c = begun('eicr', p)
    expect(startsSay(startsWith(formOf('eicr'), c, p, S))).toBe('the build, your own details and the usual answers')
    expect(from(c, p, 'job').map((x) => x.box)).toEqual(expect.arrayContaining(['clientName', 'siteAddress']))
    expect(from(c, p, 'job').find((x) => x.section === 'boards')?.says).toMatch(/^\d+ circuits on 2 boards$/)
    // an address is one line to be read, not a column of them
    expect(from(c, p, 'job').find((x) => x.box === 'siteAddress')?.says).not.toContain('\n')
    expect(from(c, p, 'yours').map((x) => x.says)).toEqual(expect.arrayContaining(['Carter Electrical · NIC1', 'MFT 1']))
    expect(from(c, p, 'usual').length).toBeGreaterThan(5)
  })
  it('is never our own name under what the customer signs, not even where it cannot go out without it', () => {
    const s: Settings = { ...S, engineers: [{ id: 'e1', name: 'Sam Carter', position: 'Electrician' }] as Settings['engineers'] }
    const under: string[] = []
    for (const form of PICKS) {
      const c = newCertificate(pickId(form), p, s)
      for (const x of form.sections) if (x.kind === 'signatures') for (const r of x.roles) if (!blank(c.data[sigKey(r.id, 'name')])) under.push(r.id)
    }
    expect(under).toContain('inspector')
    expect(under).not.toContain('customer')
  })
  it('is no longer said of one that has been changed, or taken out', () => {
    const c = begun('eicr', p)
    c.data.clientName = 'Somebody else'
    expect(from(c, p, 'job').map((x) => x.box)).not.toContain('clientName')
    const one = from(c, p, 'usual').find((x) => x.box)!
    c.data[one.box!] = 'Something of our own'
    expect(from(c, p, 'usual').map((x) => x.key)).not.toContain(one.key)
    takeOutUsual(formOf('eicr'), c)
    expect(from(c, p, 'usual')).toEqual([])
  })
  it('is what the last one here said about the place, once there is one', () => {
    const job = newProject('Test')
    const form = formOf('eicr')
    const first = begun('eicr', job)
    Object.assign(first.data, { mainLocation: 'Under the stairs', earthing: 'TN-S' })
    job.certificates = [first]
    issueCert(job, first.id, S, form)
    // one that is begun by itself says nothing of the last
    expect(from(begun('eicr', job), job, 'last')).toEqual([])
    const next = newCertificate('eicr', job, S, { from: job.certificates[0] })
    expect(str(next.data.mainLocation)).toBe('Under the stairs')
    expect(from(next, job, 'last').find((x) => x.box === 'mainLocation')?.says).toBe('Under the stairs')
    // what the job says as well came from the job
    const [job1, last] = [from(next, job, 'job'), from(next, job, 'last')].map((list) => list.map((x) => x.box))
    expect(job1).toContain('earthing')
    expect(job1.filter((id) => last.includes(id))).toEqual([])
  })
  it('is nothing to speak of on a job with nothing in it, and nobody’s details', () => {
    const bare = newProject('Test')
    const lots = startsWith(formOf('danger'), newCertificate('danger', bare, start), bare, start)
    expect(startsSay(lots.filter((x) => x.from !== 'usual'))).toBe('')
  })
})

describe('the make of a tester, and the day it was last checked', () => {
  it('are written down once, and go with its number from then on', () => {
    const s = structuredClone(S)
    expect(aboutTester(s, 'MFT 1')).toEqual({ instMake: undefined, instCal: undefined })
    keepAboutTester(s, 'MFT 1', 'Megger MFT1741')
    keepAboutTester(s, 'MFT 1', '2026-03-02')
    expect(aboutTester(s, 'MFT 1')).toEqual({ instMake: 'Megger MFT1741', instCal: '2026-03-02' })
    // the next time it is checked, that is the day
    keepAboutTester(s, 'MFT 1', '2027-03-01')
    expect(aboutTester(s, 'MFT 1').instCal).toBe('2027-03-01')
    // another tester is another tester
    expect(aboutTester(s, 'MFT 2')).toEqual({ instMake: undefined, instCal: undefined })
    expect(testersFor(s)).toMatchObject({ instMft: 'MFT 1', instMake: 'Megger MFT1741', instCal: '2027-03-01' })
    expect([isAboutTester('instMake'), isAboutTester('instCal'), isAboutTester('instMft')]).toEqual([true, true, false])
  })
  it('are kept with nothing where nobody has said which tester it is', () => {
    const s = structuredClone(S)
    keepAboutTester(s, ' ', 'Megger')
    expect(s.phrases).toEqual(S.phrases)
  })
})
