// What somebody looked at and said was right, with their name and why, is for the firm. This goes through every way that a job, or
// part of one, is copied: a customer has nothing of it, and cannot tell that there was anything.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newCertificate } from '../certs/autofill'
import { FORM } from '../certs/forms'
import { copyCert, issueCert } from '../certs/life'
import { sortFaults } from '../elec/faults'
import { fakeDevice, openApp, settle } from '../platform/fakeDevice'
import { addNote } from './notes'
import { buildDemo } from './demo'
import { clientCopy, defaultShare, makePack } from './share'
import { lookCopy } from './shown'
import { defaultSettings } from './store'
import type { Checked, Project, ShareOpts } from './types'

const by = { name: 'Carter Electrical', phone: '', email: '', website: '', logo: '' }
/** Words that are nowhere else on the job, so that any of it can be told from the rest. */
const said = (n: number): Checked => ({ by: 'CHECKER', at: '2027-03-01T12:00:00.000Z', why: `REASON ${n}`, title: `TITLE ${n}`, text: `WORDS ${n}` })
const OURS = /CHECKER|REASON|TITLE \d|WORDS \d|KEY-/
/** The names that it goes by in a job. */
const KEPT = /"(checked|accepted|away)":/

/** One with something said of a circuit, a board, the supply and a room, with a note and an observation made from what was pointed out, and with a certificate that is issued and one that is not. */
function job(): Project {
  const p = buildDemo()
  delete p.example
  const s = defaultSettings()
  p.checked = { [`t:${p.circuits[0].id}:zs`]: said(1), [`b:demand:${p.boards[0].id}`]: said(2), 's:ze-high': said(3), 'rg:bathroom': said(4) }
  p.away = { one: { 'KEY-fan': { title: 'TITLE 5', text: 'WORDS 5', at: '2027-03-01T12:00:00.000Z' } }, kinds: {} }
  addNote(p, { text: 'Ring them on Monday', client: true })
  Object.assign(p.notebook!.at(-1)!, { from: 'KEY-1' })
  p.observations.push({ ...p.observations[0], id: 'made', text: 'Cracked socket', from: 'KEY-2' })
  p.certificates = [newCertificate('eicr', p, s), newCertificate('eic', p, s)]
  const [eicr, eic] = p.certificates
  issueCert(p, eicr.id, s, FORM.eicr, ['WORDS 6 — checked by CHECKER, 1 March 2027: REASON 6'], '2027-03-01')
  for (const c of [eicr, eic]) Object.assign(c, { checked: { [`q:${c.id}:ze:ze-high`]: said(7) }, away: ['WORDS 8'] })
  return p
}
const every = (o: Partial<ShareOpts>): ShareOpts => ({ ...defaultShare(), ...o })
const ALL: ShareOpts[] = [defaultShare(), every({ certs: 'all', readings: true, remarks: true, photos: true, progress: true, dayLog: true }), every({ certs: 'none', readings: false, remarks: false, photos: false, progress: false }), every({ certs: 'issued', remarks: true })]
const nothingOf = (x: unknown) => {
  const s = typeof x === 'string' ? x : JSON.stringify(x)
  expect(s).not.toMatch(OURS)
  expect(s).not.toMatch(KEPT)
}

describe('what was looked at is for the firm, whichever way a job is copied', () => {
  beforeEach(() => void fakeDevice())
  afterEach(() => vi.unstubAllGlobals())

  it('is on no copy for a customer, whatever is chosen to go in it, nor in a file of several', () => {
    const p = job()
    expect(JSON.stringify(p)).toMatch(OURS)
    for (const o of ALL) nothingOf(clientCopy(p, by, o))
    for (const o of ALL) nothingOf(makePack([p, job()], by, o))
    // the job itself still has all of it
    expect(Object.keys(p.checked!)).toHaveLength(4)
  })

  it('does not go with one note, or one job explained, that another engineer is shown', () => {
    const p = job()
    p.explains = [{ id: 'e1', name: 'The boiler', created: '', steps: [{ id: 's1', text: 'Turn it off', on: { t: 'job' } }] }] as unknown as Project['explains']
    nothingOf(lookCopy(p, { kind: 'note', id: p.notebook!.at(-1)!.id }, by))
    nothingOf(lookCopy(p, { kind: 'steps', id: 'e1' }, by))
  })

  it('is not there while an engineer looks at the job as the customer will, and is again afterwards', async () => {
    const { getState } = await openApp()
    const { pointsOut } = await import('./store')
    await getState().importProject(job())
    const id = getState().project!.id
    // part-way round what the app has pointed out, with things marked on the drawing as well
    const target = { t: 'level' as const, id: getState().project!.buildings[0].levels[0].id }
    getState().setSettings((s) => void (s.hints = true))
    getState().setUi({ looking: { stops: [['a']], i: 0, at: [target] }, target, highlightCables: ['k'], solo: 'c' })
    expect(pointsOut(getState())).toBe(true)
    await getState().viewAsClient(true, ALL[1])
    nothingOf(getState().project)
    expect(getState().ui).toMatchObject({ looking: undefined, target: undefined, highlightCables: [], solo: undefined })
    expect(pointsOut(getState())).toBe(false)
    // and there is nothing to be seen that says there was any
    expect(sortFaults(getState().project!).checked).toEqual([])
    await getState().viewAsClient(false)
    expect(pointsOut(getState())).toBe(true)
    expect(getState().project!.id).toBe(id)
    expect(Object.keys(getState().project!.checked!)).toHaveLength(4)
  })

  it('is not in the file that is sent to a customer, and is in the one that an electrician keeps', async () => {
    const { getState } = await openApp()
    await getState().importProject(job())
    const { backupFile, clientFile } = await import('./backup')
    const id = getState().project!.id
    for (const o of ALL) nothingOf(await (await clientFile([id], o)).blob.text())
    const own = await (await backupFile()).blob.text()
    for (const x of ['REASON 1', 'REASON 7', 'WORDS 6']) expect(own).toContain(x)
  })

  it('does not follow to a second job made from the first: nobody has looked at anything there yet', async () => {
    const d = fakeDevice()
    const { getState } = await openApp()
    await getState().importProject(job())
    await getState().duplicateProject(getState().project!.id)
    await settle()
    const copy = [...d.kept.values()].find((x) => / \(copy\)$/.test((x as Project)?.name ?? '')) as Project
    // the draft goes along, under a number of its own
    expect(copy.certificates.map((c) => c.formId)).toEqual(['eic'])
    expect(JSON.stringify(copy)).not.toMatch(/CHECKER|REASON|"checked":|"accepted":/)
  })

  it('does not follow to a certificate that is begun from another', () => {
    const p = job()
    const [eicr] = p.certificates
    const next = copyCert(eicr, FORM.eicr, { details: true, schedule: true, results: true, obs: true }, p, defaultSettings())
    nothingOf(next)
    expect('away' in next).toBe(false)
  })
})
