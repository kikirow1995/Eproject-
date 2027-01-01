// What is typed on one of the app's own examples, or made on it, stays on it: none of it is among the person's own things
// afterwards, and none of it is offered on a real job.

import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { tradeOf } from '../model/quote'
import { A, newDevice, page, signIn } from './devices'
import { fakeServer, person } from './fakeServer'

let s: ReturnType<typeof fakeServer>
beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
  vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  s = fakeServer()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})
async function creator() {
  person(s, A, 'creator', 'Alan')
  signIn(s, A, newDevice())
  const one = await page()
  return { ...one, ...(await import('../model/examples/open')) }
}

it('a quote, an invoice or a certificate put on an example uses up no number', async () => {
  const one = await creator()
  const run = () => [one.st().settings.certSeq, tradeOf(one.st().settings).quoteSeq, tradeOf(one.st().settings).invoiceSeq]
  const papers = await import('../features/papers')
  const { startCertificate, putOnForm } = await import('../certs/actions')
  const { readPaper } = papers
  Object.assign(window, { setTimeout })
  await one.openExample('home')
  const id = (await one.keepCopy())!
  const before = run()
  const quote = (await papers.startPaper('quote', { job: id, title: 'One more light' }))!
  // it follows on from the ones that are on the example, so that there are never two of one number there
  const first = (await readPaper(quote))!.q
  expect([first.title, first.number]).toEqual(['One more light', 'Q0023'])
  await papers.makeInvoiceOf(quote)
  await papers.startPaper('invoice', { job: id, title: 'Call out' })
  await papers.newNumber({ ...quote, kind: 'quote' }, 'x')
  await papers.sameAgain({ ...quote, kind: 'quote' })
  const had = one.st().project!.certificates.length
  startCertificate('meiwc')
  putOnForm(one.st().project!.certificates[0], 'eic')
  expect(one.st().project!.certificates.length).toBe(had + 1)
  expect(run()).toEqual(before)
  // on a real one they are used, as they always were
  await one.st().createProject('12 High Street')
  const real = one.st().project!.id
  const next = (await papers.startPaper('quote', { job: real }))!
  expect((await readPaper(next))!.q.number).toBe('Q0001')
  await papers.startPaper('invoice', { job: real })
  startCertificate('eic')
  expect(run()).toEqual(before.map((n) => n + 1))
})

it('nobody is asked to join from an example', async () => {
  const one = await creator()
  await one.openExample('home')
  const id = (await one.keepCopy())!
  const { sendTo } = await import('./share')
  const { defaultShare } = await import('../model/share')
  await one.sync.syncNow()
  s.log.length = 0
  await expect(sendTo([id], { id: '', email: 'new@customer.example', name: 'New Customer', kind: 'customer', joined: false, free: true }, defaultShare())).rejects.toThrow(/example, so nothing on it goes to anybody/)
  await expect(sendTo([id], { id: '', email: 'new@engineer.example', name: 'New Engineer', kind: 'engineer', joined: false }, defaultShare())).rejects.toThrow(/example, so nothing on it goes to anybody/)
  // the app looks for news by itself
  expect(s.log.filter((x) => !x.includes(' HEAD '))).toEqual([])
})

it('words and signatures on an example are not kept for real certificates', async () => {
  const one = await creator()
  const { remember } = await import('../certs/phrases')
  const { worthKeeping } = await import('../certs/signing')
  const words = 'Every circuit in the house, and the garage'
  const keep = () => {
    const kept = structuredClone(one.st().settings)
    return [remember(kept, 'extent', words), kept.phrases?.extent, worthKeeping(kept, 'Robin Shaw', '')]
  }
  await one.openExample('home')
  await one.keepCopy()
  expect(keep()).toEqual([false, undefined, undefined])
  await one.st().createProject('12 High Street')
  expect(keep()).toEqual([true, [words], 'person'])
})

it('a real job begun from an example is not called one, and nothing real is put on an example for being at its address', async () => {
  const one = await creator()
  await one.openExample('work')
  const id = (await one.keepCopy())!
  const line = one.st().index.find((m) => m.id === id)!
  const { jobAt } = await import('../certs/bring')
  expect(jobAt(line.siteAddress, one.st().index)).toBeUndefined()
  expect(jobAt(line.siteAddress, [{ ...line, id: 'real', example: undefined }])).toBe('real')
  const { copyJob } = await import('../features/jobs')
  const { noJob } = await import('../model/jobstart')
  await copyJob(line, noJob(), {})
  const made = one.st().index.find((m) => m.id !== id)!
  expect([made.name, made.example]).toEqual(['Untitled build', undefined])
})

it('the assistant is told that what is on an example is made up', async () => {
  const one = await creator()
  const { describeJob } = await import('../ai/describe')
  await one.openExample('plots')
  expect(describeJob(one.st().project!, one.st().settings)).toMatch(/one of the app’s own examples: everybody on it.*is made up/)
  await one.st().createProject('12 High Street')
  expect(describeJob(one.st().project!, one.st().settings)).not.toMatch(/example/)
})

it('the chart for each board has the dates off the certificate for that board', async () => {
  const { lastInspection } = await import('../certs/follow')
  const { exampleOf } = await import('../model/examples')
  const { p } = await exampleOf('site').make()
  // each plot has a certificate of its own, so there is none for the whole site
  expect(lastInspection(p)).toEqual({})
  const each = p.boards.map((b) => lastInspection(p, b.id))
  expect(each.every((x) => !!x.last && !!x.next)).toBe(true)
  expect(new Set(each.map((x) => x.last)).size).toBeGreaterThan(4)
  // one for a circuit that was added says nothing of the rest of the board
  const { p: office } = await exampleOf('work').make()
  const main = office.boards.find((b) => b.fedBy === 'origin')!
  const report = office.certificates.find((c) => c.formId === 'eicr')!
  expect(lastInspection(office, main.id).last).toBe(report.data.inspDateTo ?? report.data.inspDateFrom)
})
