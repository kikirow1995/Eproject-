import { describe, expect, it, vi } from 'vitest'
import { buildDemo } from '../model/demo'
import { defaultSupply, newProject } from '../model/ops'
import { defaultSettings, useStore } from '../model/store'
import { say } from '../model/supply'
import type { Certificate, Circuit, Project } from '../model/types'
import { newCertificate } from './autofill'
import { checkCertificate, lookOver, quickFixes, type CheckRow, type Looked } from './check'
import { boxAt, boxesIn, fixedWords, stillFixed, writeIn, asItWas } from './device'
import { FORM } from './forms'
import { amendCert, changeForm, copyCert, draftsForCopy, issueCert } from './life'
import { acceptedOf, answerFor, askNoMore, fineWords, goesAlong, inShort, itIsFine, keepAnswer, likeIt, lookAgain, reasonsFor, sinceThen, unparted, useAsking } from './looked'
import { foundOn, landOn, onto } from './moving'
import { LAID } from './names'
import { buildPdf } from './pdf'
import { boards, chkKey, sigKey, str, tblKey, type Row } from './schema'

const TODAY = '2027-03-10'
const S = { ...defaultSettings(), engineers: [{ id: 'e1', name: 'Sam Carter', position: 'Electrician' }] } as ReturnType<typeof defaultSettings>
const good: Row = { no: '1', desc: 'Sockets', wiring: 'A', method: 'C', points: '6', live: '4', cpc: '1.5', maxT: '0.4', bs: '60898', type: 'B', rating: '20', ka: '6', maxZs: '2.19', rcdBs: 'N/A', rcdType: 'N/A', rcdIdn: 'N/A', rcdRating: 'N/A', r1: 'N/A', rn: 'N/A', r2: 'N/A', r1r2: '0.42', r2only: '', irV: '500', irLL: '>999', irLE: '>999', pol: '✓', zs: '0.75', rcdMs: 'N/A', rcdBtn: 'N/A', afdd: 'N/A', remarks: '' }
const board = (circuits: Partial<Row>[]) => [{ id: 'b1', f: { name: 'DB1', suppliedFrom: 'Origin', location: 'Hall', ocpdBs: 'BS 88-3', ocpdType: 'N/A', ocpdRating: '100', rcdBs: 'N/A', rcdType: 'N/A', zdb: '0.33', ipf: '0.9', polarity: 'Yes', phaseSeq: 'N/A', spdStatus: 'N/A', spdType: 'N/A' } as Row, circuits: circuits.map((c, i) => ({ ...good, no: String(i + 1), ...c }) as Row) }]

/** A job with one certificate on it. */
function job(formId: string, data: Record<string, unknown>, p: Project = newProject('Test')): { p: Project; c: Certificate; look: () => Looked } {
  const c: Certificate = { id: 'c1', formId, number: 'X-0001', status: 'draft', created: '', updated: '', laid: LAID, data }
  p.certificates.unshift(c)
  return { p, c, look: () => lookOver(FORM[formId], c, p, TODAY) }
}
const codes = (l: readonly CheckRow[]) => l.map((r) => r.code)
const one = (l: readonly CheckRow[], code: string) => l.find((r) => r.code === code)!
/** Somewhere to measure from that is on a job as well as on its certificate. */
const cooker = (p: Project): Circuit => p.circuits.find((x) => x.kind === 'cooker') ?? p.circuits[0]

describe('what the check has to say', () => {
  it('knows every row by a name of its own that no other has, and that has no words or figures in it', () => {
    const p = buildDemo()
    const c = newCertificate('eicr', p, S)
    p.certificates.push(c)
    const list = boards(c.data)
    c.data.boards = [...list, { ...list[0], id: 'again' }].map((b) => ({ ...b, circuits: b.circuits.map((r, i) => (i % 2 ? r : { ...r, zs: '9', type: 'A', bs: '61009', rcdRating: '1', irLL: '0.1' })) }))
    Object.assign(c.data, { ze: '0.9', earthing: 'TN-S', polaritySupply: 'No', [chkKey('insp', '4.3')]: 'C2', [chkKey('insp', '4.4')]: 'LIM' })
    const all = lookOver(FORM.eicr, c, p, TODAY, S.company)
    const keys = [...all.open, ...all.know].flatMap((r) => r.each ?? [r]).map((r) => r.key)
    expect(keys.length).toBeGreaterThan(30)
    // even where the same circuit is on two boards: the first of them speaks for the circuit of the job
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([])
    expect(keys.some((k) => p.circuits.some((x) => k.startsWith(`t:${x.id}:`)))).toBe(true)
    expect(keys.some((k) => k.startsWith(`t:${c.id}:again:`))).toBe(true)
    for (const k of keys) expect(k).not.toMatch(/\s|Ω|Zs/)
  })

  it('asks about one box once: where a rule and an older one see the same figure, the worse of them speaks', () => {
    const { look } = job('eic', { boards: board([{ zs: '5.2' }]) })
    const on = look().open.filter((r) => r.field === 'b0:r0:zs')
    expect(on.map((r) => `${r.level} ${r.code}`)).toEqual(['error zs'])
    // an empty box that something else speaks of is not said to be empty as well
    const dates = job('eicr', { inspDateFrom: '2027-03-05', inspDateTo: '2027-03-01' }).look().open.filter((r) => r.field === 'inspDateTo')
    expect(codes(dates)).toEqual(['ends-first'])
  })

  it('speaks of an observation with nothing in it, with no code and with no item, and has something to call each', () => {
    const says = (o: Record<string, string>) => job('eicr', { obs: [{ code: '', text: '', where: 'Hall', item: '', ...o }] }).look().open.filter((r) => r.section === 'obs').map((r) => r.text)
    expect(says({})).toEqual(['An observation has no description.', expect.stringMatching(/^The observation does not say which item/)])
    expect(says({ code: 'C2' })).toEqual(['An observation coded C2 has no description.', expect.stringMatching(/^The C2 observation does not say which item/)])
    expect(says({ text: 'Damaged socket', item: '5.18' })).toEqual(['The observation “Damaged socket” has no code.'])
    expect(says({ text: 'Damaged socket', code: 'C2' })).toEqual([expect.stringMatching(/^The C2 observation “Damaged socket” does not say which item/)])
  })

  it('asks for the reading of an earth electrode on a TT supply, and on no other', () => {
    const asks = (data: Record<string, unknown>) => codes(job('eicr', data).look().open).includes('no-ra')
    expect(asks({ earthing: 'TT', meansEarthing: 'Installation earth electrode' })).toBe(true)
    for (const v of ['85', 'LIM', 'N/A']) expect(asks({ earthing: 'TT', meansEarthing: 'Installation earth electrode', electrodeRa: v }), v).toBe(false)
    expect(asks({ earthing: 'TN-S' })).toBe(false)
    expect(asks({})).toBe(false)
  })

  it('goes down the certificate as it is laid out, with what it cannot go out with first', () => {
    const { look } = job('eicr', { boards: board([{ zs: '5.2' }, { irLE: '0.2' }]), ze: '0.9', earthing: 'TN-S', extent: '' })
    const l = look().open
    const parts = FORM.eicr.sections.map((s) => s.id)
    const at = (r: CheckRow) => (r.level === 'error' ? 0 : 1000) + parts.indexOf(r.section)
    expect(l.map(at)).toEqual(l.map(at).sort((a, b) => a - b))
    expect(l[0].level).toBe('error')
  })

  it('says the same words about several circuits once, and each of them is still answered for by itself', () => {
    const { p, c, look } = job('eicr', { boards: board([{ rcdBs: '61009', rcdType: '', rcdIdn: '30', rcdRating: '20', bs: '61009', rcdMs: '20', rcdBtn: '✓' }, { rcdBs: '61009', rcdType: '', rcdIdn: '30', rcdRating: '20', bs: '61009', rcdMs: '20', rcdBtn: '✓' }, {}]) })
    const r = one(look().open, 'rcd-type')
    expect(r.text).toMatch(/^DB1, circuits 1 and 2: the type of the RCD is not given\./)
    expect(r.each).toHaveLength(2)
    answerFor(p, c.id, [r], 'Sam Carter')
    expect(Object.keys(c.checked!)).toEqual(['t:c1:b1:1:rcd-type', 't:c1:b1:2:rcd-type'])
    expect(codes(look().open)).not.toContain('rcd-type')
    // one of them put right leaves the other one ticked
    c.data.boards = board([{}, { rcdBs: '61009', rcdType: '', rcdIdn: '30', rcdRating: '20', bs: '61009', rcdMs: '20', rcdBtn: '✓' }, {}])
    expect(look().fine.map((x) => x.text)).toEqual(['DB1, circuit 2 Sockets: the type of the RCD is not given. It is on the front of it: AC, A, F or B.'])
  })

  it('has one thing to say of a declaration at a time: who it is, and then that it is not signed', () => {
    const says = (data: Record<string, unknown>) => codes(job('eicr', data).look().open.filter((r) => r.field === 'sig:inspector'))
    expect(says({})).toEqual(['no-name'])
    expect(says({ [sigKey('inspector', 'name')]: 'Sam Carter' })).toEqual(['unsigned'])
    expect(says({ [sigKey('inspector', 'name')]: 'Sam Carter', [sigKey('inspector', 'signature')]: 'data:,' })).toEqual(['undated'])
  })

  it('says once that the figures a new job starts with are nobody’s, and never offers its Ze for a rod in the ground', () => {
    const p = buildDemo()
    p.supply = defaultSupply()
    const c = newCertificate('eic', p, S)
    p.certificates.unshift(c)
    const on = () => lookOver(FORM.eic, c, p, TODAY).open.filter((r) => ['ze', 'ipf'].includes(r.field ?? '') || r.code === 'unsaid')
    expect(on().filter((r) => /starts with/.test(r.text)).map((r) => r.code)).toEqual(['unsaid'])
    expect(on().filter((r) => r.code === 'empty').map((r) => `${r.text} ${r.fix?.label}`).sort()).toEqual(['Ipf is empty. Use 1.6 kA', 'Ze is empty. Use 0.35 Ω'])
    p.supply.earthing = 'TT'
    expect(on().find((r) => r.field === 'ze')!.text).toBe('Ze is empty.')
    expect(on().find((r) => r.field === 'ze')!.fix).toBeUndefined()
    // with a figure of its own on the job there is something to offer
    say(p.supply, 'ze')
    p.supply.ze = 85
    expect(on().find((r) => r.field === 'ze')).toMatchObject({ text: 'Ze is empty. The build has 85 Ω.', fix: { label: 'Use 85 Ω' } })
  })

  it('is on no page of what is printed, while it is a draft and once it is issued', async () => {
    const p = buildDemo()
    for (const id of ['eicr', 'meiwc']) {
      const c = newCertificate(id, p, S)
      p.certificates = [c]
      const printed = async () => JSON.stringify((await buildPdf(c, FORM[id], p, S)).internal.pages)
      const before = await printed()
      answerFor(p, c.id, lookOver(FORM[id], c, p, TODAY).open.filter((r) => r.can), 'Sam Carter', 'Agreed with the client')
      const looked = lookOver(FORM[id], c, p, TODAY)
      expect(looked.fine.length, id).toBeGreaterThan(1)
      expect(await printed(), id).toBe(before)
      Object.assign(c, { status: 'issued', issued: TODAY })
      const out = await printed()
      c.accepted = acceptedOf(looked)
      expect(c.accepted[0]).toContain('Agreed with the client')
      expect(await printed(), id).toBe(out)
    }
  })

  it('does not part a figure from its unit', () => {
    expect(unparted('DB1, circuit 2 Sockets: Zs 1.5 Ω is above 1.37 Ω, at 5 s and 16 mm².')).toBe('DB1, circuit 2 Sockets: Zs 1.5\u00a0Ω is above 1.37\u00a0Ω, at 5\u00a0s and 16\u00a0mm².')
    expect(unparted('2 more things, 3 AFDDs and circuit 4 Van')).toBe('2 more things, 3 AFDDs and circuit 4 Van')
  })

  it('names the first three of a great many circuits on the bar, and leaves all else as it is', () => {
    const circuits = Array.from({ length: 24 }, (_, i) => (i % 2 ? { type: 'B', bs: '61009' } : { type: 'A', bs: '61009', rcdBs: '61009', rcdType: 'A', rating: '20', maxZs: '2.19' }))
    const all = job('eic', { boards: board(circuits) }).look().open.find((r) => r.code === 'dev-type')!.text
    expect(all).toContain('(circuits 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21 and 23). That is a type of RCD.')
    expect(inShort(all)).toBe(all.replace(/, 7, .* and 23/, ' and others'))
    expect(inShort('Consumer unit, circuits 1 L1, 1 L3, 2 L2 to 4 L1, 6 L2, 7 L1, 8 L2 and 9 L1 to 12 L3: R2 reads as an open circuit.')).toBe('Consumer unit, circuits 1 L1, 1 L3, 2 L2 to 4 L1 and others: R2 reads as an open circuit.')
    expect(inShort('Items 101, 103, 105, 107, 109, 111, 113 and 115: no result.')).toBe('Items 101, 103, 105 and others: no result.')
    expect(inShort('Items tested: items 2.10, 2.12, 2.14, 2.16, 2.18.1, 2.20 and 2.24 are crossed.')).toBe('Items tested: items 2.10, 2.12, 2.14 and others are crossed.')
    for (const x of ['DB2, circuits 1, 4, 7, 10, 13, 16, 19 and 22: no result.', 'It is not a usual size of RCD. They are 10, 30, 100, 300, 500, 1000, 2000, 3000 and 5000 here.', 'DB1, circuit 4 Sockets in bed 1, bed 2, bed 3, bed 4, bed 5, bed 6 and bed 7 upstairs: no result.']) expect(inShort(x)).toBe(x)
  })

  it('has other words for leaving a box blank than for a figure that is right, where a press beside them fills it in', () => {
    const { look } = job('eic', { boards: board([{ zs: '5.2' }, { type: 'A', bs: '61009', rcdBs: '61009', rcdType: 'A', rcdIdn: '30', rcdRating: '20', rcdMs: '20', rcdBtn: '✓' }]), [sigKey('inspect', 'name')]: 'Sam Carter' })
    const words = (code: string, field?: string) => look().open.filter((r) => r.code === code && r.can && (!field || r.field === field)).map(fineWords)
    expect(words('empty', 'polaritySupply')).toEqual(['Leave it'])
    expect(words('supply-device')).toEqual(['Leave it'])
    // nothing to press but this
    expect(words('zs')).toEqual(['It is fine'])
    expect(words('open-items')).toEqual(['It is fine'])
    // here the press puts right what stands there, and this says that it stands there rightly
    expect(words('dev-type')).toEqual(['It is fine'])
  })

  it('does not offer today for the day of a report that was there before the work', () => {
    const r = job('remedial', {}).look().open.find((x) => x.field === 'reportDate')
    expect([r?.code, r?.fix]).toEqual(['empty', undefined])
  })

  it('says which of the two insulation readings is low, so that no two lines read the same', () => {
    const low = (l: readonly CheckRow[]) => l.filter((r) => /^ir/.test(r.code)).map((r) => r.text)
    expect(low(job('eic', { boards: board([{ irLL: '0.4', irLE: '0.4' }]) }).look().open)).toEqual(['DB1, circuit 1 Sockets: insulation resistance of 0.4 MΩ live to live is below the 1 MΩ minimum.', 'DB1, circuit 1 Sockets: insulation resistance of 0.4 MΩ live to earth is below the 1 MΩ minimum.'])
    expect(low(job('meiwc', { irLL: '0.4', irLE: '0.4' }).look().open)).toEqual(['Insulation resistance of 0.4 MΩ live to live is below the 1 MΩ minimum.', 'Insulation resistance of 0.4 MΩ live to earth is below the 1 MΩ minimum.'])
  })

  it('strings together what is missing as anybody would say it', () => {
    const b = board([{ r1r2: '', irLL: '', irLE: '', pol: '', zs: '' }])
    Object.assign(b[0].f, { zdb: '', ipf: '', polarity: '' })
    const l = job('eicr', { boards: b }).look().open
    expect(one(l, 'board-gaps').text).toBe('DB1: no Zdb, Ipf or supply polarity recorded.')
    expect(one(l, 'gaps').text).toBe('DB1, circuit 1 Sockets: no continuity (R1+R2 or R2), insulation resistance, polarity or Zs.')
  })

  it('says nothing of what is missing on one that was copied from another app, only of what cannot be so', () => {
    const { p, c } = job('eicr', { boards: board([{ type: 'A', bs: '61009', zs: '' }]) })
    Object.assign(c, { status: 'issued', from: { app: 'Another app', pdf: { id: 'p', name: 'a.pdf', pages: 1, size: 1, mark: '' }, at: TODAY, standard: '' } })
    const l = lookOver(FORM.eicr, c, p, TODAY, undefined, false)
    expect(l.open.length).toBeGreaterThan(0)
    expect(l.open.some((r) => r.gap)).toBe(false)
    expect(codes(l.open)).toContain('dev-type')
    expect(l.open.map((r) => r.text).join(' ')).not.toMatch(/Record it as an observation/)
  })
})

describe('saying that something is right as it is', () => {
  it('keeps who looked, when and why, and says it no more', () => {
    const { p, c, look } = job('eicr', { ze: '0.95', earthing: 'TN-S' })
    const r = one(look().open, 'ze-high')
    answerFor(p, c.id, [r], 'Sam Carter', 'Measured again')
    expect(c.checked![r.key]).toMatchObject({ by: 'Sam Carter', why: 'Measured again', text: r.text })
    expect(codes(look().open)).not.toContain('ze-high')
    expect(one(look().fine, 'ze-high').was).toMatchObject({ by: 'Sam Carter' })
    lookAgain(p, c.id, [one(look().fine, 'ze-high')])
    expect(c.checked).toBeUndefined()
    expect(codes(look().open)).toContain('ze-high')
  })

  it('asks again only where the figure itself has changed, and says what it was', () => {
    const { p, c, look } = job('eicr', { ze: '0.95', earthing: 'TN-S' })
    answerFor(p, c.id, [one(look().open, 'ze-high')], 'Sam Carter', 'Long run of overhead cable')
    // the last figure of a reading is not another reading
    c.data.ze = '0.97'
    expect(codes(look().open)).not.toContain('ze-high')
    c.data.ze = '1.6'
    const r = one(look().open, 'ze-high')
    expect(sinceThen(r)).toMatch(/^Sam Carter checked this on \d+ \w+ \d{4}, and it has changed since\. It was 0\.95 Ω\. The reason was: Long run of overhead cable\.$/)
    answerFor(p, c.id, [r], 'Alex Moore')
    expect(codes(look().open)).not.toContain('ze-high')
    expect(sinceThen({ ...r, was: undefined })).toBe('')
  })

  it('stays with the board it was said of, whichever others come and go', () => {
    const none = { spdStatus: '', spdType: 'T2' }
    const two = () => [{ ...board([{}])[0], id: 'cu' }, { ...board([{ rcdMs: 'N/A', rcdIdn: '30', rcdBs: '61009' }])[0], id: 'garage' }].map((b) => ({ ...b, f: { ...b.f, ...none, name: b.id } }))
    const { p, c, look } = job('eicr', { boards: two() })
    const on = (l: readonly CheckRow[]) => l.filter((r) => r.code === 'board-gaps').map((r) => r.about)
    expect(on(look().open)).toEqual(['cu', 'garage'])
    answerFor(p, c.id, look().open.filter((r) => r.about === 'cu'), 'Sam Carter')
    answerFor(p, c.id, look().open.filter((r) => r.code === 'na-rcd'), 'Sam Carter')
    expect(on(look().open)).toEqual(['garage'])
    // the first of them is taken off: what was said of it is not taken as said of the one that moves up
    c.data.boards = two().slice(1)
    expect(on(look().open)).toEqual(['garage'])
    expect(codes(look().fine)).toEqual(['na-rcd'])
  })

  it('is not taken as said of something else that the same rule has to say', () => {
    /** Ticked with the first in it, and looked at again with the second. */
    const again = (formId: string, code: string, first: Record<string, unknown>, second: Record<string, unknown>) => {
      const { p, c, look } = job(formId, first)
      answerFor(p, c.id, [one(look().open, code)], 'Sam Carter')
      expect(codes(look().open)).not.toContain(code)
      c.data = second
      return codes(look().open).includes(code)
    }
    const lim = (...nos: string[]) => Object.fromEntries(nos.map((no) => [chkKey('insp', no), 'LIM']))
    expect(again('eicr', 'lim', lim('4.3', '4.4'), lim('4.3', '4.4', '5.1'))).toBe(true)
    expect(again('eicr', 'lim', lim('4.3', '4.4'), lim('4.4'))).toBe(false)
    const means = (earthing: string, meansEarthing: string) => ({ earthing, meansEarthing })
    expect(again('eicr', 'means', means('TT', 'Distributor’s facility'), means('TN-S', 'Installation earth electrode'))).toBe(true)
    const pat = (r: Row) => ({ [tblKey('items')]: [{ tag: 'A1', cls: 'II', ...r }] })
    expect(again('pat', 'pass-with', pat({ result: 'Pass', action: 'Scrapped' }), pat({ result: 'Pass', action: 'Not found' }))).toBe(true)
    const works = (reportDate: string) => ({ reportDate, [tblKey('works')]: [{ item: '1', code: 'C2', date: '2027-01-10' }] })
    expect(again('remedial', 'before', works('2027-01-11'), works('2027-02-20'))).toBe(true)
    const fi = (...what: string[]) => ({ overall: 'SATISFACTORY', obs: what.map((text) => ({ code: 'FI', text, where: '', item: '', circuit: '' })) })
    expect(again('visual', 'fi-overall', fi('Damp by the board'), fi('Damp by the board', 'A buzz in the loft'))).toBe(true)
    expect(again('visual', 'fi-overall', fi('Damp by the board', 'A buzz in the loft'), fi('A buzz in the loft'))).toBe(false)
  })

  it('takes nothing but a reason for a figure over its limit, and never answers for what a certificate cannot be without', () => {
    const { p, c, look } = job('eic', { boards: board([{ zs: '5.2' }]), overall: '' })
    const r = one(look().open, 'zs')
    expect([r.level, r.can]).toEqual(['error', true])
    answerFor(p, c.id, [r], 'Sam Carter')
    expect(codes(look().open)).toContain('zs')
    answerFor(p, c.id, [r], 'Sam Carter', 'The RCD disconnects it')
    expect(codes(look().open)).not.toContain('zs')
    // no name, no address: these are only ever filled in
    for (const x of look().open.filter((x) => x.level === 'error')) {
      expect(x.can, x.text).toBe(false)
      answerFor(p, c.id, [x], 'Sam Carter', 'It is not needed')
    }
    expect(look().open.filter((x) => x.level === 'error').length).toBeGreaterThan(1)
  })

  it('can be said of everything over a limit, and of a cross on new work', () => {
    const over = (l: Looked) => l.open.filter((r) => r.level === 'error' && r.can).map((r) => r.code)
    expect(over(job('eic', { [chkKey('insp', '5.0')]: '✗', polaritySupply: 'No', boards: board([{ zs: '5', irLE: '0.2', pol: '✗' }, { zs: '>1999', r1r2: '>1999', rcdMs: '900', rcdIdn: '30' }]) }).look()).sort()).toEqual(['crossed', 'irLE', 'polarity', 'r1r2-open', 'rcd-ms', 'said-no', 'zs', 'zs-open'])
    expect(over(job('meiwc', { zs: '5', maxZs: '1.37', irLL: '0.2', polarity: 'No', earthingAdequate: 'No' }).look()).sort()).toEqual(['irLL', 'polarity', 'said-no', 'zs'])
  })

  it('is said once of a circuit of the job, and holds on the job and on its certificates', () => {
    const p = buildDemo()
    const k = cooker(p)
    const { c, look } = job('eicr', { boards: board([{ cid: k.id, zs: '5.2', maxZs: '1.37' }]) }, p)
    const r = one(look().open, 'zs')
    expect([r.job, r.key]).toEqual([true, `t:${k.id}:zs`])
    answerFor(p, c.id, [r], 'Sam Carter', 'Measured again, and it is right')
    expect(c.checked).toBeUndefined()
    expect(p.checked![r.key]).toMatchObject({ by: 'Sam Carter', title: 'DB1, circuit 1 Sockets', text: 'Zs 5.2 Ω is above the maximum of 1.37 Ω. Record it as an observation.' })
    expect(codes(look().open)).not.toContain('zs')
    // another certificate of the same circuit has heard it as well
    const other: Certificate = { ...c, id: 'c2', number: 'X-0002', data: { boards: board([{ cid: k.id, zs: '5.2', maxZs: '1.37' }]) } }
    p.certificates.push(other)
    expect(lookOver(FORM.eicr, other, p, TODAY).fine.map((x) => x.key)).toContain(r.key)
  })

  it('knows what was put away in the words of before, where some of it is put better now', () => {
    const b = board([{ r1r2: '', r2only: '', zs: '' }])
    Object.assign(b[0].f, { zdb: '', ipf: '' })
    const { p, c, look } = job('eicr', { boards: b, [sigKey('inspector', 'name')]: 'Sam Carter' })
    const mine = () => look().open.filter((r) => ['board-gaps', 'gaps', 'unsigned'].includes(r.code))
    expect(mine()).toHaveLength(3)
    c.away = ['DB1: no Zdb and Ipf recorded.', 'DB1, circuit 1 Sockets: no continuity (R1+R2 or R2) and Zs.', 'Inspected and tested by: not signed on screen. Sign here, or accept this and sign the printed copy.', 'Something else.']
    expect(mine()).toEqual([])
    lookAgain(p, c.id, look().fine)
    expect(mine()).toHaveLength(3)
    expect(c.away).toEqual(['Something else.'])
  })

  it('speaks of one observation or of several, and knows the words that it once had for several', () => {
    const seen = ['Damaged socket front', 'No blanks in the board', 'Loose accessory'].map((text) => ({ code: 'C3', text, where: 'Hall', item: '' }))
    const { c, look } = job('eicr', { obs: seen })
    const open = () => look().open.find((r) => r.code === 'obs-loose')?.text
    expect(open()).toBe('3 observations do not say which item on the inspection schedule they are against, so the schedule may show those items as satisfactory. Choose one for each.')
    c.away = ['3 observations do not say which item on the inspection schedule they are against, so the schedule may show that item as satisfactory. Choose the item.']
    expect(open()).toBeUndefined()
    c.data.obs = seen.slice(0, 1)
    expect(open()).toBe('The C3 observation “Damaged socket front” does not say which item on the inspection schedule it is against, so the schedule may show that item as satisfactory. Choose the item.')
  })

  it('says in few words that an item has a code and no observation, and knows the longer ones that it once had', () => {
    const { c, look } = job('eicr', { [chkKey('insp', '4.5')]: 'C2' })
    const open = () => look().open.find((r) => r.code === 'code-no-obs')?.text
    expect(open()).toBe('Item 4.5 is coded C2, but there is no observation for it.')
    c.away = ['Item 4.5 is coded C2 on the inspection schedule, but there is no observation for it.']
    expect(open()).toBeUndefined()
    // another code is another thing to look at
    c.data[chkKey('insp', '4.5')] = 'C1'
    expect(open()).toBe('Item 4.5 is coded C1, but there is no observation for it.')
  })

  it('says whose name is missing from a report, and knows it by its old words too', () => {
    const { c, look } = job('eicr', { clientName: '' })
    const open = () => look().open.find((r) => r.field === 'clientName')
    expect(open()).toMatchObject({ code: 'empty', level: 'warn', text: 'Details of the person ordering the report: no name.' })
    for (const then of ['Nothing entered for “Name”.', 'A. Details of the person ordering the report: no name.']) {
      c.away = [then]
      expect(open(), then).toBeUndefined()
    }
    // whoever tested it is another matter
    expect(look().open.find((r) => r.code === 'no-name')).toMatchObject({ level: 'error', text: 'Inspected and tested by: no name.' })
  })

  it('still honours what was put away by its words before each had a name of its own', () => {
    const { p, c, look } = job('eicr', { ze: '0.95', earthing: 'TN-S' })
    const r = one(look().open, 'ze-high')
    c.away = [r.text, 'Something that is no longer said.']
    expect(codes(look().open)).not.toContain('ze-high')
    expect(one(look().fine, 'ze-high').was).toBeUndefined()
    lookAgain(p, c.id, [one(look().fine, 'ze-high')])
    expect(c.away).toEqual(['Something that is no longer said.'])
    expect(codes(look().open)).toContain('ze-high')
  })

  it('changes nothing that the certificate says, and nothing at all once it has been issued', () => {
    const { p, c, look } = job('eicr', { ze: '0.95', earthing: 'TN-S' })
    const was = JSON.stringify(c.data)
    const r = one(look().open, 'ze-high')
    answerFor(p, c.id, [r], 'Sam Carter')
    expect(JSON.stringify(c.data)).toBe(was)
    c.status = 'issued'
    lookAgain(p, c.id, [r])
    answerFor(p, c.id, [{ ...r, key: 'q:c1:x:y' }], 'Sam Carter')
    expect(Object.keys(c.checked!)).toEqual([r.key])
  })

  it('finds the others that one reason may do for: the same thing of other circuits', () => {
    const { look } = job('eic', { boards: board([{ zs: '5' }, { zs: '6' }, { zs: '0.75' }, { irLE: '0.1' }]) })
    const l = look().open
    const r = one(l, 'zs')
    expect(likeIt(l, r).map((x) => x.text)).toEqual(['DB1, circuit 2 Sockets: Zs 6 Ω is above the maximum of 2.19 Ω.'])
  })

  it('has reasons to press that go with it: a departure only where the form has a place for one', () => {
    const [over, gap] = [{ gap: false } as CheckRow, { gap: true } as CheckRow]
    expect(reasonsFor([over], true)).toContain('It is written down as a departure')
    expect(reasonsFor([over], false)).not.toContain('It is written down as a departure')
    expect(reasonsFor([gap], true)).toContain('It does not apply here')
  })
})

describe('what is kept of it', () => {
  const ready = () => {
    const p = buildDemo()
    const { c, look } = job('eicr', { ze: '0.95', earthing: 'TN-S', boards: board([{ zs: '5.2' }]) }, p)
    answerFor(p, c.id, [one(look().open, 'ze-high')], 'Sam Carter', 'Overhead supply')
    c.checked![one(look().fine, 'ze-high').key].at = '2027-03-03T12:00:00.000Z'
    return { p, c, look }
  }

  it('goes on the certificate when it is issued: what was looked at, by whom and why, and what was left as it was', () => {
    const { p, c, look } = ready()
    const words = acceptedOf(look())
    expect(words.find((t) => t.startsWith('Ze'))).toMatch(/— checked by Sam Carter, 3 March 2027: Overhead supply$/)
    expect(words).toContain('DB1, circuit 1 Sockets: Zs 5.2 Ω is above the maximum of 2.19 Ω. Record it as an observation.')
    issueCert(p, c.id, S, FORM.eicr, words, TODAY)
    expect(c.accepted).toEqual(words)
    expect(c.checked).toBeDefined()
  })

  it('stands on an amendment, under its own name, but for what was said of the signatures', () => {
    const { p, c, look } = ready()
    c.data[sigKey('inspector', 'name')] = 'Sam Carter'
    answerFor(p, c.id, look().open.filter((r) => /unsigned|undated/.test(r.code)), 'Sam Carter')
    expect(Object.keys(c.checked!).some((k) => k.endsWith(':unsigned'))).toBe(true)
    issueCert(p, c.id, S, FORM.eicr, [], TODAY)
    const next = amendCert(p, c.id)!
    expect(next.id).not.toBe(c.id)
    expect(Object.keys(next.checked!)).toEqual([`q:${next.id}:ze:ze-high`])
    expect(codes(lookOver(FORM.eicr, next, p, TODAY).open)).not.toContain('ze-high')
    expect(codes(lookOver(FORM.eicr, next, p, TODAY).open)).toContain('unsigned')
    // the one it amends still has its own
    expect(Object.keys(c.checked!).every((k) => k.includes(`:${c.id}:`))).toBe(true)
  })

  it('goes along to the right job, where the boards and the circuits have other names', () => {
    const a = buildDemo()
    Object.assign(a, { certificates: [], observations: [], photos: [] })
    const c = newCertificate('eicr', a, S)
    a.certificates.push(c)
    const [first] = boards(c.data)
    c.data.boards = [{ ...first, circuits: first.circuits.map((r, i) => (i ? r : { ...r, irLE: '0.4' })) }]
    Object.assign(c.data, { ze: '0.9', earthing: 'TN-S' })
    const now = (p: Project) => lookOver(FORM.eicr, p.certificates[0], p, TODAY)
    const low = one(now(a).open, 'irLE')
    // on the job it is kept with the circuit, which stays behind
    expect(low.job).toBe(true)
    answerFor(a, c.id, [low], 'Sam Carter', 'Measured again, and it is right')
    answerFor(a, c.id, [one(now(a).open, 'ze-high')], 'Sam Carter', 'Overhead supply')
    a.checked![low.key].at = '2027-03-03T10:00:00.000Z'
    const b = { ...newProject('8 Orchard Road'), siteAddress: '8 Orchard Road' }
    landOn(b, onto(c, FORM.eicr, a, b, S), foundOn(c, a))
    expect(codes(now(b).open)).toContain('irLE')
    goesAlong(c, a, b)
    expect(codes(now(b).open)).not.toContain('irLE')
    expect(one(now(b).fine, 'irLE').was).toMatchObject({ by: 'Sam Carter', at: '2027-03-03T10:00:00.000Z', why: 'Measured again, and it is right' })
    expect(one(now(b).fine, 'ze-high').was).toMatchObject({ why: 'Overhead supply' })
    // what nobody had looked at is still to be looked at, and the job it came from is as it was
    expect(now(b).fine.flatMap((r) => r.each ?? [r])).toHaveLength(2)
    expect(Object.keys(a.checked!)).toEqual([low.key])
  })

  it('stands on the right form, but for what was said of a list: the same number is another item there', () => {
    const { p, c } = job('eicr', { boards: board([{ zs: '5.2' }]), ze: '0.9', earthing: 'TN-S', [chkKey('insp', '4.3')]: 'C2' })
    const now = (form: string) => lookOver(FORM[form], p.certificates[0], p, TODAY)
    answerFor(p, c.id, now('eicr').open.filter((r) => ['zs', 'ze-high', 'code-no-obs'].includes(r.code)), 'Sam Carter', 'Measured again, and it is right')
    expect(Object.keys(c.checked!)).toHaveLength(3)
    changeForm(p, c.id, newCertificate('eic', p, S), FORM.eicr, FORM.eic)
    expect(p.certificates[0]).toMatchObject({ id: c.id, formId: 'eic' })
    expect(codes(now('eic').fine).sort()).toEqual(['ze-high', 'zs'])
    expect(Object.keys(p.certificates[0].checked!)).toHaveLength(2)
    // one that nobody has ticked anything on has nothing put on it
    const none = job('eicr', {})
    changeForm(none.p, none.c.id, newCertificate('eic', none.p, S), FORM.eicr, FORM.eic)
    expect('checked' in none.p.certificates[0]).toBe(false)
  })

  it('asks again about an observation with no code when another one comes to stand where it stood', () => {
    const { p, c, look } = job('eicr', { obs: [{ code: '', text: 'Damaged socket', where: '', item: '5.18' }, { code: '', text: 'Loose earth', where: '', item: '4.3' }] })
    answerFor(p, c.id, [one(look().open, 'obs-uncoded')], 'Sam Carter')
    expect(look().open.filter((r) => r.code === 'obs-uncoded').map((r) => r.text)).toEqual(['The observation “Loose earth” has no code.'])
    c.data.obs = (c.data.obs as unknown[]).slice(1)
    expect(look().open.filter((r) => r.code === 'obs-uncoded')).toHaveLength(1)
  })

  it('does not go to a new certificate that starts from it, nor to a copy of the job: somebody has to look there', () => {
    const { p, c } = ready()
    const all = { details: true, supply: true, schedule: true, results: true, inspection: true, observations: true } as unknown as Parameters<typeof copyCert>[2]
    expect(copyCert(c, FORM.eicr, all, p, S).checked).toBeUndefined()
    expect(draftsForCopy([c], 1).certs[0].checked).toBeUndefined()
  })
})

describe('one press for all of them', () => {
  it('puts the letters right along with the other quick ones where it is known what they should be', () => {
    const { p, c, look } = job('eicr', { boards: board([{ bs: '61009', type: 'A', rcdBs: '61009', rcdType: 'A', rcdIdn: '30', rcdRating: '20', rcdMs: '20', rcdBtn: '✓' }]) })
    expect(one(look().open, 'dev-type').fix).toMatchObject({ label: 'Make it type B', alone: false })
    const q = quickFixes(FORM.eicr, c, p, TODAY)
    expect(boards(q.data)[0].circuits[0]).toMatchObject({ type: 'B', rcdType: 'A' })
    expect(q.done).toContain('DB1: breakers made type B')
    // and never where it is only the usual one
    c.data.boards = board([{ bs: '61009', type: 'A', maxZs: '', rcdBs: '61009', rcdType: 'A', rcdIdn: '30', rcdRating: '20', rcdMs: '20', rcdBtn: '✓' }])
    expect(one(look().open, 'dev-type').fix).toMatchObject({ label: 'Make it type B', alone: true })
    expect(boards(quickFixes(FORM.eicr, c, p, TODAY).data)[0].circuits[0].type).toBe('A')
  })

  it('puts right what is out of place on every board, and one that writes where another does waits for it', () => {
    const rcbo = { bs: '61009', type: 'A', rcdBs: '61009', rcdType: 'A', rcdIdn: '30', rcdRating: '20', rcdMs: '20', rcdBtn: '✓' }
    const { c, p } = job('eicr', { boards: [...board([rcbo, {}]), { ...board([{}, rcbo])[0], id: 'b2' }], [chkKey('insp', '4.3')]: 'C2', [chkKey('insp', '4.4')]: 'C3' })
    const q = quickFixes(FORM.eicr, c, p, TODAY)
    expect(boards(q.data).map((b) => b.circuits.map((r) => r.type).join(''))).toEqual(['BB', 'BB'])
    expect((q.data.obs as { code: string; item: string }[]).map((o) => `${o.item} ${o.code}`)).toEqual(['4.3 C2', '4.4 C3'])
    expect(q.done.filter((x) => /observation|breakers/.test(x))).toHaveLength(4)
    // nothing on the certificate itself has been touched yet
    expect(boards(c.data)[0].circuits[0].type).toBe('A')
  })

  it('leaves nothing in the list that it has just put right', () => {
    const { c, look } = job('eicr', { supplyRating: '100A', boards: board([{ zs: '0..75' }]) })
    for (;;) {
      const r = look().open.find((x) => x.code.startsWith('unread'))
      if (!r) break
      Object.assign(c.data, r.fix!.values)
    }
    expect(str(c.data.supplyRating)).toBe('100')
    expect(boards(c.data)[0].circuits[0].zs).toBe('0.75')
  })
})

describe('what is put right on one copied from another app', () => {
  const copied = (data: Record<string, unknown>) => {
    const { p, c } = job('eicr', data)
    Object.assign(c, { status: 'issued', from: { app: 'Another app', pdf: { id: 'p', name: 'a.pdf', pages: 1, size: 1, mark: '' }, at: TODAY, standard: '' } })
    return { p, c, look: () => lookOver(FORM.eicr, c, p, TODAY, undefined, false) }
  }

  it('is remembered box by box, said, and had back as it was in one press', () => {
    const { c, look } = copied({ boards: board([{ bs: '61009', type: 'A', rcdType: 'A' }, { bs: '61009', type: 'A', rcdType: 'A' }, { bs: '61009', type: 'C', rcdType: 'A' }]) })
    writeIn(c, one(look().open, 'dev-type').fix!.values)
    expect(c.from!.fixed).toEqual([{ at: 'b0:r0:type', was: 'A', now: 'B' }, { at: 'b0:r1:type', was: 'A', now: 'B' }])
    expect(fixedWords(c.data, c.from!.fixed)).toBe('2 RCBOs are down as type B here. The original has A, which is a type of RCD.')
    // what somebody has changed by hand since is theirs, and is not put back
    boards(c.data)[0].circuits[1].type = 'C'
    expect(stillFixed(c.data, c.from!.fixed)).toHaveLength(1)
    Object.assign(c.data, asItWas(c.data, c.from!.fixed!))
    expect(boards(c.data)[0].circuits.map((r) => r.type)).toEqual(['A', 'C', 'C'])
  })

  it('goes back to what the original says, however often it is put right', () => {
    const { c } = copied({ ze: 'O.35', [tblKey('x')]: [{ a: '1..2' }] })
    writeIn(c, { ze: '0.35' })
    writeIn(c, { ze: '0.36', [tblKey('x')]: [{ a: '1.2' }] })
    expect(c.from!.fixed).toEqual([{ at: 'ze', was: 'O.35', now: '0.36' }, { at: 't-x:r0:a', was: '1..2', now: '1.2' }])
    expect(boxAt(c.data, 't-x:r0:a')).toBe('1.2')
    expect(fixedWords(c.data, c.from!.fixed)).toBe('2 boxes were put right here.')
    expect(asItWas(c.data, c.from!.fixed!)).toEqual({ ze: 'O.35', [tblKey('x')]: [{ a: '1..2' }] })
  })

  it('keeps no such list on one of our own', () => {
    const { c } = job('eicr', { ze: 'O.35' })
    writeIn(c, { ze: '0.35' })
    expect([c.data.ze, c.from]).toEqual(['0.35', undefined])
    expect(boxesIn({ a: '1', b: '2' }, { a: '1', b: '3' })).toEqual([{ at: 'b', was: '2', now: '3' }])
  })
})

it('says how many were answered for as they were counted in the list, and once', async () => {
  const { p, c, look } = job('eicr', { ze: '0.95', earthing: 'TN-S', boards: board([{ rcdBs: '61009', rcdType: '', rcdIdn: '30', rcdRating: '20', bs: '61009', rcdMs: '20', rcdBtn: '✓' }, { rcdBs: '61009', rcdType: '', rcdIdn: '30', rcdRating: '20', bs: '61009', rcdMs: '20', rcdBtn: '✓' }]) })
  useStore.setState({ project: p, settings: S })
  vi.stubGlobal('window', { setTimeout })
  const said = async (rows: CheckRow[]) => {
    keepAnswer(c.id, rows)
    await new Promise((done) => setTimeout(done, 5))
    return useStore.getState().said?.text
  }
  const [both, ze] = [one(look().open, 'rcd-type'), one(look().open, 'ze-high')]
  expect(both.each).toHaveLength(2)
  expect(await said([both])).toBe('Checked')
  expect(await said([both, ze])).toBe('2 checked')
  vi.unstubAllGlobals()
  useStore.setState({ project: null })
})

it('asks why one thing is fine at a time, and leaves the way back from the one before', async () => {
  const { p, c, look } = job('eic', { ze: '0.95', earthing: 'TN-S', boards: board([{ zs: '5' }]) })
  useStore.setState({ project: p, settings: S })
  vi.stubGlobal('window', { setTimeout })
  const press = async (code: string) => {
    itIsFine(c.id, [one(look().open, code)])
    await new Promise((done) => setTimeout(done, 5))
    return useStore.getState().said
  }
  expect(await press('ze-high')).toMatchObject({ text: 'Checked', undo: true, more: { label: 'Say why' } })
  expect(useAsking.getState().on).toBeUndefined()
  const told = await press('zs')
  expect(told).toMatchObject({ text: 'Checked', undo: true })
  expect(told?.more).toBeUndefined()
  expect(useAsking.getState().on).toMatchObject({ why: true, rows: [{ code: 'zs' }] })
  askNoMore()
  vi.unstubAllGlobals()
  useStore.setState({ project: null, said: undefined })
})

it('asks why on a report as well, where the job has it to be put right until somebody says why', async () => {
  const p = buildDemo()
  const [a, b] = p.circuits
  // the same two readings on the job, and one that was typed on the certificate alone
  const { c, look } = job('eicr', { boards: board([{ cid: a.id, irLE: '0.3' }, { cid: b.id, irLE: '0.2' }, { irLE: '0.1' }]) }, p)
  const { open } = look()
  const low = open.filter((r) => r.code === 'irLE')
  expect(low.map((r) => [r.level, !!r.job, !!r.over])).toEqual([['warn', true, true], ['warn', true, true], ['warn', false, false]])
  // one reason may do for those that are alike, and that it was written up is the first of them
  expect(likeIt(open, low[0])).toContain(low[1])
  expect(reasonsFor([low[0]], false)[0]).toBe('It is written up as an observation')
  expect(reasonsFor([low[2]], false)).not.toContain('It is written up as an observation')
  useStore.setState({ project: p, settings: S })
  vi.stubGlobal('window', { setTimeout })
  itIsFine(c.id, [low[0]])
  expect(useAsking.getState().on).toMatchObject({ why: true, rows: [{ key: low[0].key }] })
  askNoMore()
  itIsFine(c.id, [low[2]])
  expect(useAsking.getState().on).toBeUndefined()
  await new Promise((done) => setTimeout(done, 5))
  // and on new work it is what it was: it cannot go out without
  const { look: work } = job('eic', { boards: board([{ cid: a.id, irLE: '0.3' }]) }, buildDemo())
  expect(work().open.filter((r) => r.code === 'irLE').map((r) => [r.level, !!r.over])).toEqual([['error', false]])
  vi.unstubAllGlobals()
  useStore.setState({ project: null, said: undefined })
})

it('counts for the list of certificates only what still stands in the way', () => {
  const { p, c } = job('eic', { siteAddress: '1 High Street', workType: 'Addition', extent: 'One circuit', boards: board([{ zs: '5' }]), ...Object.fromEntries(['design', 'construction', 'inspection'].map((r) => [sigKey(r, 'name'), 'Sam Carter'])) })
  const errors = () => checkCertificate(FORM.eic, c, p, TODAY).filter((r) => r.level === 'error')
  expect(codes(errors())).toEqual(['zs'])
  answerFor(p, c.id, errors(), 'Sam Carter', 'Measured again, and it is right')
  expect(errors()).toEqual([])
})
