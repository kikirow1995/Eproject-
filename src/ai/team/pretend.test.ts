import { afterEach, describe, expect, it, vi } from 'vitest'
import { useNav } from '../../certiphase/ui/nav'
import { asksOf } from './asks'
import { atWork, type AtWork } from './practice'
import { teamAnswer } from './pretendDoes'

interface Made {
  said: string
  did: string[]
  /** What it asked for that was not done, and not for anything that was in the way. */
  wrong: string[]
  /** Something was in the way of it. */
  way: boolean
}
let w: AtWork
/** Say something to the made-up AI, and have the section do what it asks for. */
async function say(words: string, pics = 0): Promise<Made> {
  const out: Made = { said: '', did: [], wrong: [], way: false }
  w.asks()
  if (pics) w.send(...Array.from({ length: pics }, (_, i) => `picture ${i}`))
  const steps = teamAnswer({ words, pics, role: w.me.boss ? 'creator' : 'employee' })
  for (let next = steps.next([]); !next.done; ) {
    if (!('calls' in next.value)) {
      out.said = next.value.say
      next = steps.next([])
      continue
    }
    const got = []
    for (const [name, x] of next.value.calls) {
      const r = await w.run(name, x)
      if (r.wrong && /anyway/.test(r.text)) out.way = true
      else if (r.wrong) out.wrong.push(`${name}: ${r.text}`)
      else if (r.did) out.did.push(r.did)
      got.push({ id: '', text: r.text, did: r.did ?? '', pics: [], wrong: !!r.wrong })
    }
    next = steps.next(got)
  }
  return out
}
/** The same, and once more where something was in the way. */
async function done(words: string, pics = 0): Promise<Made> {
  const first = await say(words, pics)
  if (!first.way) return first
  expect([words, first.did, first.said]).toEqual([words, [], expect.stringMatching(/^I have not done it yet, as something is in the way\. [A-Z][^]*do it anyway/)])
  return say('do it anyway')
}
const on = (who: string) => Object.values(w.all().jobs).find((j) => j.status === 'booked' && (who === 'boss' || j.staff.includes(w.me.id)))!

afterEach(() => w.stop())

describe('the made-up AI of the company', () => {
  // a Friday evening, just after midnight, early on a Monday, the end of a working day, a bank holiday, and a Sunday in the summer
  const DAYS = ['2027-01-01T20:30:00Z', '2027-01-02T00:08:00Z', '2027-01-04T07:40:00Z', '2027-01-07T16:45:00Z', '2026-08-31T11:00:00Z', '2027-07-11T09:15:00Z']
  const PRESSED: [who: string, onJob: boolean][] = [['boss', false], ['boss', true], ['Sam', false], ['Sam', true]]
  it.each(DAYS.flatMap((day) => PRESSED.map(([who, onJob]) => [who, onJob, day] as const)))('knows what to do with all that %s can press, on a job: %s, at %s', async (who, onJob, day) => {
    vi.stubGlobal('addEventListener', () => {})
    w = await atWork(who, day)
    const place = onJob ? { page: 'job' as const, id: on(who).id } : { page: 'home' as const }
    for (const [words] of asksOf(who === 'boss', onJob, true)) {
      useNav.setState({ at: place })
      const { said, wrong, way } = await done(words)
      expect([words, said.length > 15, /^I am made up/.test(said), way, wrong]).toEqual([words, true, false, false, []])
      // what goes between it and the section is nothing that is ever said to anybody
      expect(`${words}: ${said}`).not.toMatch(/\b[a-z]:[0-9a-f]{6}|\bcp_|\bundefined\b|\bnull\b|NaN|\bthey (are|have) /)
    }
  })
  it('does what it says that it has done, and takes it back', async () => {
    w = await atWork('boss')
    useNav.setState({ at: { page: 'home' } })
    const n = Object.keys(w.all().jobs).length
    const made = await done('Put in a job for a new client and book it for Thursday morning')
    expect([made.did.length, Object.keys(w.all().jobs).length]).toEqual([1, n + 1])
    expect(made.said).toMatch(/^\*\*CP-\d\d-\d{4}\*\* is in: Extra sockets in the kitchen, for Mrs H\. Lind, and \w+ is booked for Thursday /)
    expect((await say('undo that')).said).toMatch(/^Took back: New job/)
    expect(Object.keys(w.all().jobs).length).toBe(n)
    expect((await say('undo that')).said).toBe('There is nothing here for me to take back.')
  })
  it('writes a quote, puts in a job that was done, and keeps what somebody is to be reminded of to them', async () => {
    w = await atWork('boss')
    useNav.setState({ at: { page: 'home' } })
    expect((await say('write a quote for Mrs Patel: garden lights, £450')).said).toMatch(/^Quote \*\*CQ-\d\d-\d{4}\*\* is made: Garden lights, for Mrs A\. Patel, at £450 before VAT\./)
    expect((await say('I have already done a job for a new client, £380, invoice it')).said).toMatch(/is in as completed, for Mrs H\. Lind, and its invoice is made/)
    w.stop()
    w = await atWork('Sam')
    expect((await say('Remind me to buy milk')).did).toEqual(['Private task: Buy milk'])
    expect(Object.values(w.all().todos).find((t) => t.title === 'Buy milk')).toMatchObject({ private: true, staff: [], by_id: w.me.id })
  })
  it('puts photos and receipts where they belong, and says that it cannot read them', async () => {
    w = await atWork('Sam')
    const j = on('Sam')
    useNav.setState({ at: { page: 'job', id: j.id } })
    const photos = () => Object.values(w.all().files).filter((f) => f.job_id === j.id && f.kind === 'before').length
    const was = photos()
    expect((await done('these are from before', 2)).said).toMatch(/under \*\*Photos\*\*, as taken before the work/)
    expect(photos()).toBe(was + 2)
    const receipt = await done('Here is the receipt', 1)
    expect([receipt.did.length, /£24\.60/.test(receipt.said), /I am made up, so I cannot read/.test(receipt.said)]).toEqual([1, true, true])
    expect(Object.values(w.all().costs).some((x) => x.job_id === j.id && x.staff_id === w.me.id && x.pence === 2460 && x.state === 'asked')).toBe(true)
  })
  it('says what somebody cannot have done, and does none of it', async () => {
    w = await atWork('Sam')
    useNav.setState({ at: { page: 'job', id: on('Sam').id } })
    for (const words of ['Put in a new job', 'What are we owed?', 'Put the price at £200', 'Book another visit to this job on Friday', 'Write a quote for garden lights', 'I have already done a job']) {
      const r = await say(words)
      expect([words, /^Only whoever runs the company can /.test(r.said), r.did, r.wrong, r.way]).toEqual([words, true, [], [], false])
    }
  })
})
