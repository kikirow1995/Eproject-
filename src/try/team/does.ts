// What there is to try in the made-up company, done without the page: each by what its button calls, so that what is proven is the way
// from there to the account and back. They are taken in turn, and each begins with whatever the ones before it have left.

import { addFile, ready, type Ready } from '../../certiphase/data/files'
import { sendFeedback } from '../../certiphase/data/feedback'
import { agreeAll, book, clockOff, clockOn, decideLeave, move, onNow, readAlerts, sawIt, sendWeek, wrapUp } from '../../certiphase/data/acts'
import { acceptQuote, addCharge, billNow, BLANK, freshQuote, invoiceOn, makeDone, makeJob, payNow, remindedOf, saveQuote, UNPRICED } from '../../certiphase/data/doing'
import { newId } from '../../certiphase/data/rules'
import { add, choicesNow, listOf, set, sync, theHost, useCp } from '../../certiphase/data/store'
import { READY_MADE } from '../../certiphase/model/bonus'
import { byJob } from '../../certiphase/model/buying'
import { boughtFor, nextFor, nextNumber, standingOf, vatOn } from '../../certiphase/model/charge'
import { markOf, waitingFor } from '../../certiphase/model/checks'
import { deviceNow, placed } from '../../certiphase/model/feedback'
import { timesFor } from '../../certiphase/model/figures'
import { fromKit, handedOf } from '../../certiphase/model/handed'
import { worked } from '../../certiphase/model/hours'
import { invoicesAt, overdue } from '../../certiphase/model/invoice'
import { balance } from '../../certiphase/model/money'
import { ratesOf } from '../../certiphase/model/rates'
import { renewalJob, renewals } from '../../certiphase/model/renewals'
import { toSignOff, turnId, turnsNow } from '../../certiphase/model/todos'
import type { ID, Job, Table, Tables } from '../../certiphase/model/types'
import { addDays, addMonths, at, dayOf, monday, today, weekday } from '../../certiphase/model/when'
import { ALEX, PRIYA, SAM, team, TOM } from './now'
import { madeUp } from './pictures'
import { isThere, settled } from './visit'

const all = () => useCp.getState().all
const rows = <T extends Table>(t: T): Tables[T][] => listOf(all(), t)
/** What there has to be for this to be tried. It is there from the start: if it is not, something before this has gone wrong. */
function the<T>(x: T | undefined, what: string): T {
  if (!x) throw new Error(`There is no ${what} to try this with.`)
  return x
}
/** A picture as it is put on a job: brought down to size, where there is a page to draw it on. */
async function picture(name: string): Promise<Ready> {
  const file = new File([the(await madeUp(`made-up/${name}`, all()), 'picture')], `${name}.jpg`, { type: 'image/jpeg' })
  return typeof document === 'undefined' ? { full: file, small: file, name: file.name } : ready(file)
}
const paper = async (name: string) => new File([the(await madeUp(`made-up/paper/${name}`, all()), 'document')], `${name}.pdf`, { type: 'application/pdf' })

/** The job that Sam is on, or else the one in hand, or the next. */
const samsJob = (): Job => {
  const on = onNow(rows('times'), SAM)
  const mine = rows('jobs').filter((j) => j.staff.includes(SAM))
  return the((on?.job_id ? all().jobs[on.job_id] : undefined) ?? mine.find((j) => j.status === 'going') ?? mine.find((j) => j.status === 'booked'), 'job of Sam’s')
}
/** The next day but so many that is worked. */
const ahead = (n: number) => {
  let d = addDays(today(), n)
  while (weekday(d) > 5) d = addDays(d, 1)
  return d
}
const finished = () => rows('jobs').filter((j) => j.status === 'finished').sort((a, b) => ((a.finished_at ?? '') < (b.finished_at ?? '') ? 1 : -1))

const DOES: Record<string, () => unknown> = {
  'employee/out': () => clockOff({ break_mins: 30, note: 'Back after lunch' }),
  'employee/in': () => clockOn(samsJob().id),
  'employee/switch': () => clockOn(null, 'travel'),
  'employee/photo': async () => addFile(await picture('wall'), { job_id: samsJob().id }, 'during'),
  'employee/note': () => add('notes', { job_id: samsJob().id, text: 'The customer would like a call the evening before.', hidden: false }),
  'employee/materials': () => add('materials', { job_id: samsJob().id, name: 'Double socket, white', code: 'SKT-2W', qty: 4, unit: 'each', pence: 310, state: 'used' }),
  'employee/came': () => set('materials', the(rows('materials').find((m) => (m.state === 'needed' || m.state === 'ordered') && all().jobs[m.job_id]), 'material that is needed on a job of Sam’s').id, { state: 'got' }),
  'employee/list'() {
    const job = samsJob()
    const left = rows('tasks').find((t) => t.job_id === job.id && !t.done_at)
    // the job in hand may have nothing left on its list: then something is put on it first
    set('tasks', left?.id ?? add('tasks', { job_id: job.id, text: 'Label the circuits', sort: 9 }), { done_at: new Date().toISOString() })
  },
  'employee/scenes': () => set('scenes', the(rows('scenes').filter((s) => !s.done_at).sort((a, b) => a.sort - b.sort)[0], 'scene that is still to be done').id, { done_at: new Date().toISOString() }),
  async 'employee/finish'() {
    const job = samsJob()
    const customer = all().clients[job.client_id ?? '']?.name ?? ''
    await addFile(await picture('signature'), { job_id: job.id }, 'signature', { caption: customer })
    wrapUp(job, 'finished', 'All of it tested, and left tidy.', { ticked: choicesNow().wrap.slice(0, 2) })
  },
  'employee/back': () => wrapUp(samsJob(), 'unfinished', 'Awaiting parts. Two outdoor sockets are on order'),
  async 'employee/cert'() {
    const job_id = samsJob().id
    const file_id = await addFile(await paper('Minor works certificate'), { job_id }, 'certificate')
    add('certs', { job_id, client_id: null, kind: 'Minor Works Certificate (MEIWC)', number: 'MEIWC-0999', outcome: null, issued_on: today(), next_on: null, file_id })
  },
  async 'employee/bill'() {
    const job_id = samsJob().id
    const file_id = await addFile(await picture('invoice'), { job_id }, 'invoice')
    add('bills', { job_id, file_id, pages: [], supplier: choicesNow().suppliers[0] ?? 'Northside Electrical', number: '30611', dated: today(), card: false, note: '', net_pence: 4200, vat_pence: 840 })
  },
  async 'employee/receipt'() {
    const file_id = await addFile(await picture('invoice'), { staff_id: SAM }, 'receipt')
    add('costs', { job_id: null, file_id, pages: [], staff_id: SAM, kind: 'materials', on_day: today(), pence: 1275, vat_pence: 213, note: 'Trade Counter Direct, cable clips' })
  },
  'employee/miles': () => add('costs', { staff_id: SAM, kind: 'mileage', on_day: today(), miles: 34, pence: Math.round(34 * choicesNow().mile_pence), job_id: samsJob().id, note: 'There and back in my own car', file_id: null }),
  'employee/hours'() {
    // the Saturday, when there was nothing else
    const day = addDays(monday(today()), -2)
    add('times', { staff_id: SAM, job_id: null, kind: 'training', starts: at(day, '09:00'), ends: at(day, '11:00'), break_mins: 0, note: 'Fire alarm course' })
  },
  'employee/week': () => sendWeek(addDays(monday(today()), -7)),
  'employee/leave'() {
    const day = ahead(40)
    add('leave', { staff_id: SAM, kind: 'holiday', from_on: day, to_on: day, from_half: false, to_half: false, note: 'Moving house', file_id: null, state: 'asked' })
  },
  'employee/own'() {
    const day = ahead(12)
    book({ job_id: null, kind: 'own', title: 'Optician', all_day: false, staff: [SAM], notes: '', starts: at(day, '16:30'), ends: at(day, '17:15') })
  },
  'employee/read'() {
    const seen = new Set(rows('seen').map((s) => s.what))
    for (const p of rows('posts')) if (p.must_read && !seen.has(p.id)) sawIt(p.id)
    for (const f of rows('files')) if (f.must_read && !f.job_id && !seen.has(f.id)) sawIt(f.id)
  },
  async 'employee/van'() {
    const turn = the(rows('todos').flatMap((t) => (t.photo ? turnsNow(all(), t, SAM) : [])).find((t) => t.state !== 'met' && t.state !== 'said'), 'task that wants a photo')
    const id = turn.done?.id ?? turnId('done', turn.todo, SAM, turn.due)
    await addFile(await picture('racking'), { staff_id: SAM }, 'photo', { for_id: id })
    if (turn.done) set('dones', id, { said: 'done', note: 'All of it is back in its place' })
    else add('dones', { id, todo_id: turn.todo.id, staff_id: SAM, due_on: turn.due, said: 'done', note: 'All of it is back in its place' })
  },
  'employee/private'() {
    const id = add('todos', { title: 'Ask about a roof rack for the van', about: '', staff: [], every: 'once', days: [], starts_on: ahead(2), ends_on: null, photo: false, private: true, told: false, bonus_id: null, pence: 0, paid_by: 'wages', paid_how: '' })
    set('todos', id, { staff: [TOM], told: true })
  },
  'employee/below'() {
    const t = the(toSignOff(all(), SAM)[0], 'task that Sam gave out to sign off')
    add('passes', { id: turnId('pass', t.todo, t.who, t.due), todo_id: t.todo.id, staff_id: t.who, due_on: t.done?.due_on ?? t.due, passed: true, reply: 'Thank you' })
  },
  'employee/measure': () => set('answers', the(rows('answers').find((a) => a.staff_id === SAM && a.said === 'not'), 'measure that is not done').id, { said: 'done', note: 'All of them tested today' }),
  async 'employee/sign'() {
    const h = the(handedOf(all(), SAM).now, 'list to sign')
    const sign_id = await addFile(await picture('signature'), { staff_id: SAM }, 'signature', { caption: 'Sam Carter', for_id: h.id })
    set('handovers', h.id, { sign_id, signed_name: 'Sam Carter', signed_rev: h.rev })
  },
  'employee/fault': () => set('kit', the(rows('kit').find((k) => k.staff_id === SAM && k.kind === 'van'), 'van').id, { fault: 'The side door does not lock', fault_by: SAM, fault_at: new Date().toISOString() }),
  'employee/details': () => set('people', SAM, { kin_phone: '01632 960 325', sizes: { ...all().people[SAM].sizes, Boots: '10' } }),
  'employee/card': () => add('quals', { staff_id: SAM, name: 'First aid at work', number: 'FA-2207', got_on: today(), until_on: addMonths(today(), 36), file_id: null }),
  async 'employee/training'() {
    const training = the(theHost().training, 'training')
    await training.look()
    await training.complete(the(training.now().list.find((x) => !x.done), 'lesson that is still to be completed').id)
  },
  async 'employee/idea'() {
    const device = typeof window === 'undefined' ? '' : deviceNow()
    if (!(await sendFeedback({ kind: 'idea', words: 'Could the timesheet be sent from the dashboard as well?', place: placed('Timesheet'), device, trouble: '' }, []))) throw new Error('It was written, but it has not gone.')
  },
  'employee/heard': () => readAlerts(),

  'certiphase/job'() {
    const client_id = add('clients', { name: 'Mrs J. Holloway', kind: 'home', contact: '', phone: '01632 960 330', email: 'holloway@quarrylane.example', address: '12 Quarry Lane\nWestbury', postcode: 'BA13 4XY', notes: '' })
    const id = add('jobs', { title: 'Cooker circuit', kind: 'Kitchen or bathroom', client_id, about: 'A new circuit for a 9 kW range cooker.', access: '', due_on: ahead(8), urgent: false, staff: [SAM] })
    add('money', { id, quote_pence: 42000 })
    choicesNow().tasks.forEach((text, sort) => add('tasks', { job_id: id, text, sort }))
    book({ job_id: id, starts: at(ahead(6), '08:00'), ends: at(ahead(6), '12:30'), staff: [SAM] })
  },
  async 'certiphase/done'() {
    const n = rows('visits').length
    const { id } = await makeDone({
      job: { title: 'Outdoor socket', about: 'A double socket on the back wall, fed from the kitchen ring through a fused spur.' },
      client: { ...BLANK, name: 'Mr K. Dunn', phone: '01632 960 331', address: '4 Mill Cottages\nWestbury', postcode: 'BA13 4YA' },
      price: { ...UNPRICED, quote_pence: 18500 }, on: addDays(today(), -1), hours: [{ staff: ALEX, on: addDays(today(), -1), mins: 150 }], materials: [{ name: 'Outdoor double socket', qty: 1, unit: 'each', pence: 1650 }],
    }, (e) => { throw e })
    the(billNow(id), 'price to invoice')
    if (rows('visits').length !== n) throw new Error('Something was put in the calendar for it.')
  },
  'certiphase/give': () => book({ job_id: the(rows('jobs').find((j) => j.status === 'new' && team.was?.all.jobs[j.id]?.status === 'new'), 'job without a day').id, starts: at(ahead(2), '13:00'), ends: at(ahead(2), '15:00'), staff: [TOM] }),
  'certiphase/move'() {
    const now = new Date().toISOString()
    const v = the(rows('visits').filter((x) => x.job_id && x.starts > now && x.staff.includes(SAM)).sort((a, b) => (a.starts < b.starts ? 1 : -1))[0], 'visit ahead')
    move(v, addDays(dayOf(v.starts), 1))
  },
  'certiphase/again'() {
    const j = the(rows('jobs').find((x) => x.status === 'unfinished' && x.staff.includes(SAM)) ?? rows('jobs').find((x) => x.status === 'unfinished'), 'job that came back')
    book({ job_id: j.id, starts: at(ahead(9), '08:00'), ends: at(ahead(9), '12:00'), staff: j.staff })
  },
  'certiphase/renew'() {
    const { c, was } = the(renewals(all()).find((x) => !x.job), 'certificate that is due again')
    const { id } = makeJob({ job: renewalJob(c, was), client: was?.client_id ?? c.client_id, price: UNPRICED, checklist: choicesNow().tasks, visits: [] })
    if (renewals(all()).find((x) => x.c.id === c.id)?.job?.id !== id) throw new Error('The certificate does not say that there is a job for it.')
  },
  'certiphase/order'() {
    const some = the(byJob(all(), 'needed', new Date().toISOString())[0], 'material that is needed').list
    for (const m of some) set('materials', m.id, { state: 'ordered' })
    if (!byJob(all(), 'ordered', new Date().toISOString()).some((x) => x.job.id === some[0].job_id)) throw new Error('They are not in the list of what is on order.')
  },
  async 'certiphase/file'() {
    const { jobFile } = await import('../../certiphase/data/jobfile')
    const { files, lost } = await jobFile(the(rows('jobs').find((j) => j.status === 'closed'), 'job that has been put away').id)
    if (lost.length || files < 2) throw new Error(`${lost.length ? lost.join(', ') : 'Everything but the record'} was left out of it.`)
  },
  'certiphase/invoice'() {
    const j = the(finished().find((x) => all().money[x.id]?.quote_pence && !all().money[x.id].invoiced_on), 'finished job to invoice')
    invoiceOn(j, today())
    if (!all().money[j.id].due_on) throw new Error('It does not say by when it is to be paid.')
    add('payments', { job_id: j.id, on_day: today(), pence: balance(all().money[j.id], []), how: 'bank', note: '' })
  },
  async 'certiphase/quote'() {
    const made = the(saveQuote({ ...freshQuote(), title: 'Lights for the yard', about: '', address: '', postcode: '', lines: [{ id: newId(), words: 'LED floodlight with a sensor, fitted', qty: 4, pence: 9500 }, { id: newId(), words: 'Discount for all four', qty: 1, pence: -3000 }] }, the(rows('clients')[0], 'client').id), 'quote')
    const { quotePdf } = await import('../../certiphase/data/quote')
    const q = all().quotes[made.id]
    const { blob } = await quotePdf(q, all().clients[q.client_id!], payNow())
    if (blob.size < 2000) throw new Error('The quote did not come out as a PDF.')
    set('quotes', q.id, { state: 'sent', sent_on: today() })
    const { job } = acceptQuote(q.id)
    if (all().money[job].quote_pence !== 35000) throw new Error('The job is not at the price on the quote.')
  },
  async 'certiphase/remind'() {
    const late = the(overdue(all(), payNow().days, today())[0], 'invoice that is overdue')
    const x = the(invoicesAt(all(), late.job, payNow().days).find((i) => i.charge === late.charge), 'invoice')
    const { invoicePdf } = await import('../../certiphase/data/invoice')
    const { blob, name } = await invoicePdf(x, payNow())
    if (blob.size < 2000 || !name.startsWith('INVOICE-')) throw new Error('The invoice did not come out as a PDF.')
    the(remindedOf(x), 'reminder that has not been sent today')
  },
  'certiphase/hourly'() {
    const id = the(rows('money').find((m) => m.basis === 'hourly'), 'job that is charged by the hour').id
    const { due, terms } = the(standingOf(all(), id), 'hours')
    const some = nextFor(due)
    const net = some.labour + some.materials
    if (!net) throw new Error('There is nothing left to charge for on it.')
    addCharge({ job_id: id, labour_pence: some.labour, material_pence: some.materials, other_pence: 0, vat_pence: vatOn(net, terms), other_for: '', on_day: today(), number: nextNumber(all().jobs[id].number, rows('charges').filter((c) => c.job_id === id)) })
  },
  'certiphase/right'() {
    const t = the(rows('times').find((x) => x.ends && worked(x) > 1 && finished().some((j) => j.id === x.job_id)), 'hours on a finished job')
    const n = rows('times').length
    set('times', t.id, timesFor(t, Math.round(worked(t) * 60) - 60))
    if (rows('times').length !== n || Math.abs(worked(all().times[t.id]) - worked(t) + 1) > 0.02) throw new Error('They were added to, and not changed.')
  },
  'certiphase/kept'() {
    const b = the(rows('bills').find((x) => x.job_id && !x.record_only && x.net_pence && boughtFor(all(), x.job_id).listed.length), 'receipt with what was bought on it')
    const cost = () => boughtFor(all(), b.job_id!)
    set('bills', b.id, { record_only: true })
    if (cost().counted.some((p) => p.id === b.id) || !cost().kept.some((p) => p.id === b.id)) throw new Error('It is still in the cost of the job.')
  },
  'certiphase/bill': () => set('bills', the(rows('bills').find((b) => b.state === 'new'), 'invoice to check').id, { state: 'checked' }),
  'certiphase/cost'() {
    const sent = rows('costs').filter((c) => c.staff_id === SAM && c.state === 'asked')
    the(sent[0], 'receipt of Sam’s')
    for (const c of sent) set('costs', c.id, { state: 'agreed' })
  },
  'certiphase/hours'() {
    const sent = rows('times').filter((t) => t.staff_id === SAM && t.state === 'sent')
    the(sent[0], 'timesheet of Sam’s')
    agreeAll(sent)
  },
  'certiphase/leave': () => decideLeave(the(rows('leave').find((l) => l.staff_id === SAM && l.state === 'asked'), 'day off of Sam’s'), true, 'Enjoy it'),
  async 'certiphase/person'() {
    const { id, link } = await theHost().backend.invite({ email: 'jamie@carter.example', name: 'Jamie Reid', link: true, eproject: false, sure: false })
    if (!id || !link) throw new Error('No link was given for them to join by.')
    await sync()
    set('staff', id, { name: 'Jamie Reid', title: 'Electrician’s mate', phone: '01632 960 131', colour: rows('staff').length % 8 })
    set('people', id, { started_on: today() })
  },
  async 'certiphase/access'() {
    const { backend } = theHost()
    const had = (await backend.accounts()).find((a) => a.id === PRIYA)?.eproject
    await backend.give(PRIYA, { eproject: !had })
    await sync()
    if ((await backend.accounts()).find((a) => a.id === PRIYA)?.eproject === had) throw new Error('It stayed as it was.')
  },
  'certiphase/ranks': () => set('staff', TOM, { above: all().staff[TOM].above === SAM ? null : SAM }),
  'certiphase/pay'() {
    const now = the(ratesOf(all(), SAM).at(-1), 'rate of Sam’s')
    add('rates', { staff_id: SAM, from_on: today(), hour_pence: now.hour_pence + 50, cost_pence: now.cost_pence + 60 })
  },
  'certiphase/task': () => add('todos', { title: 'Return the spare RCBOs', about: 'To the store, with the label on.', staff: [SAM], every: 'once', days: [], starts_on: ahead(3), ends_on: null, photo: false, private: false, told: true, bonus_id: null, pence: 0, paid_by: 'wages', paid_how: '' }),
  'certiphase/private': () => add('todos', { title: 'Look at a second unit', about: '', staff: [], every: 'once', days: [], starts_on: ahead(5), ends_on: null, photo: false, private: true, told: false, bonus_id: null, pence: 0, paid_by: 'wages', paid_how: '' }),
  'certiphase/pass'() {
    const t = the(toSignOff(all(), ALEX)[0], 'task to sign off')
    add('passes', { id: turnId('pass', t.todo, t.who, t.due), todo_id: t.todo.id, staff_id: t.who, due_on: t.done?.due_on ?? t.due, passed: true, reply: '' })
  },
  'certiphase/measure'() {
    const { b, s, who, from } = the(waitingFor(all())[0], 'measure to sign off')
    add('ticks', { id: markOf('tick', b.id, s.check.id, who, from), bonus_id: b.id, check_id: s.check.id, staff_id: who, from_on: from, passed: true, reply: '' })
  },
  'certiphase/scheme': () => add('bonuses', { ...READY_MADE.find((r) => r.bonus.metric === 'first_time')!.bonus, staff: [], active: true, sort: rows('bonuses').length, checks: [], paid_by: 'wages', paid_how: '' }),
  'certiphase/review'() {
    const j = the(finished()[0], 'finished job')
    add('reviews', { job_id: j.id, stars: 5, text: 'On time, tidy, and everything explained.', who: all().clients[j.client_id ?? '']?.name ?? '', place: '', staff: j.staff, on_day: today() })
  },
  'certiphase/bonus': () => add('awards', { staff_id: TOM, title: 'Late finish at The Old Swan', note: 'Thank you for staying on', pence: 4000, paid_by: 'wages', paid_how: '', paid_on: null }),
  'certiphase/post': () => add('posts', { title: 'Van keys', text: 'Leave them in the key safe from now on, and not in the drawer.', staff: [], pinned: false, must_read: false, file_id: null }),
  'certiphase/paper': async () => addFile(await paper('Working at height'), { all: true }, 'safety', { must_read: true }),
  'certiphase/kit'() {
    const steps = the(rows('kit').find((k) => !k.staff_id), 'equipment that nobody has')
    add('handovers', { staff_id: TOM, items: [...rows('kit').filter((k) => k.staff_id === TOM), steps].map((k) => fromKit(k, newId(), today())), words: choicesNow().handed })
    set('kit', steps.id, { staff_id: TOM })
  },
  'certiphase/archive'() {
    const j = the(finished().at(-1), 'finished job')
    add('notes', { job_id: j.id, text: 'The keys were handed back.', hidden: true })
    set('jobs', j.id, { status: 'closed' })
  },
  async 'certiphase/feedback'() {
    const { feedback } = theHost().backend
    const x = the((await feedback.list()).find((y) => !y.talk.length), 'feedback to answer')
    await feedback.say(x.id, 'Good idea. It is being looked at.')
    await feedback.mark(x.id, 'looking')
  },
  'certiphase/settings'() {
    const s = the(rows('settings')[0], 'settings')
    set('settings', s.id, { data: { ...s.data, suppliers: [...choicesNow().suppliers, 'Station Yard Electrical'] } })
  },
}

/** Do one of them, as whoever it is for. Fails with why, if it did not go through. With nobody made up there it would be the real company that it is done to, so it is not done at all. */
export async function does(id: string): Promise<void> {
  if (!isThere(id.split('/')[0])) throw new Error('The one who does that is not there.')
  team.no = undefined
  await settled()
  await DOES[id]()
  await settled()
}
/** Everything that can be done like this. */
export const CAN: ID[] = Object.keys(DOES)
