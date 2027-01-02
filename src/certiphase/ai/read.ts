// Reading what there is: today, a list of jobs, everything on one of them, the calendar, hours, money, and the rest. It is read from what
// is on the device, which is kept the same as the account, so it costs nothing and works with no signal. What goes back is only words, a line
// for each thing with its reference, as short as it can be: each of them is paid for again with every message that comes after it.

import { onNow, wayOf } from '../data/acts'
import { payNow, startWith } from '../data/doing'
import { blobOf } from '../data/files'
import { choicesNow, listOf, theHost, useCp } from '../data/store'
import { archive, bitsOf, findIn, isPaper, isPutAway } from '../model/archive'
import { byJob, comesTo as worth, shortFor, WANTED } from '../model/buying'
import { comingIn, isHourly, isToInvoice, type Step, standingOf, STEPS, termsOf, toInvoice, waitingFrom } from '../model/charge'
import { CLIENT_KIND, MATERIAL_STATE } from '../model/choices'
import { daysOff } from '../model/holidays'
import { invoicesAt, overdue as unpaidOn, owing } from '../model/invoice'
import { TIME_STATE, total, weekFor } from '../model/hours'
import { byNewest, certMatches, clientOf, goesAhead, howMany, inOneLine, inOneList, inTurn, isLive, jobMatches, matches, nextVisit, oneLine, placeOf, STATUS, STATUSES } from '../model/jobs'
import { balance as daysLeft, comesTo, covers, days as daysSaid, holidayLeft, needsFitNote, offOn } from '../model/leave'
import { balance, owed, pounds, received } from '../model/money'
import { type Renewal, renewals, toRenew } from '../model/renewals'
import { worksOf } from '../model/scenes'
import { quoteSaid, quotesOf, quotesOn } from '../model/quote'
import { aboveOf, below, theirs } from '../model/ranks'
import { neverInvoiced, unpaidJobs } from '../model/unpaid'
import { overdue, pastOf, tasksOf, toSignOff, TURN, type TurnState } from '../model/todos'
import type { All, Cert, Cost, Day, Filed, ID, Job, Quote, Staff, TimeState } from '../model/types'
import { comingUp, dayFor, dueOf, nobodyAt, whereIs } from '../model/whereabouts'
import { addDays, dayOf, daysBetween, firstOf, isOn, long, monday, range, span, timeOf, today } from '../model/when'
import { usualVat } from '../ui/income'
import { suitName } from '../ui/requested'
import { waysFor } from '../ui/ways'
import type { Did, Doing } from './doing'
import { BILL, billLine, bits, certLine, chargeLine, clientLine, clip, COST, costLine, payBy, fileLine, filesOn, flat, jobLine, kitLine, LEAVE_SAID, leaveLine, many, materialLine, noteLine, on, ownerOf, owingLine, paymentLine, postLine, sceneLine, taskLine, timeLine, turnLine, visitLine } from './lines'
import { quoteMeant, quotesIn, quotesSaid, quoteWhole } from './quotes'
import { client, found, job, jobNamed, jobWords, nameOf, namesOf, person, ref } from './refs'
import { type Bag, day, need, no, oneOf, text, yes } from './said'

/** So that one answer is never more than a few pages, however much there is. */
const MOST = 32_000
const ROWS = 60
type Lines = (string | false | null | undefined)[]
const page = (...some: (string | Lines | false | undefined)[]): string => {
  const all = some.flat().filter(Boolean).join('\n')
  return all.length > MOST ? `${all.slice(0, MOST)}\n… There is more than this. Ask for less of it at once.` : all
}
/** A heading and what is under it. Nothing, where there is nothing. */
const part = (name: string, list: readonly (string | false | undefined)[], most = ROWS): Lines => {
  const some = list.filter(Boolean)
  return some.length ? [`\n${name}:`, ...some.slice(0, most).map((x) => `- ${x}`), some.length > most && `- and ${some.length - most} more`] : []
}
const listed = (name: string, list: readonly string[], none: string, most = ROWS): string => (list.length ? page(`${name}:`, list.slice(0, most).map((x) => `- ${x}`), list.length > most && `And ${list.length - most} more: ask for fewer at once, with words, state or days.`) : none)

/** The days that are asked about. Left out, the last is the same as the first. */
function days(x: Bag, first: Day, most: number, last?: (from: Day) => Day): { from: Day; to: Day } {
  const from = day(x.from, 'from') ?? first
  const to = day(x.to, 'to') ?? (last ? last(from) : from)
  if (to < from) no('to is before from.')
  if (daysBetween(from, to) > most) no(`That is too long to read at once: ${most} days at the most.`)
  return { from, to }
}
const plainly = (s: string) => s.trim().toLowerCase().replace(/[^a-z]+/g, ' ').trim()
/** Those that stand as it was said, in the words that the app shows. Nothing: whichever way they stand. */
function states<K extends string>(v: unknown, names: Record<K, string>, usual?: readonly K[]): readonly K[] | undefined {
  const s = text(v)
  if (!s) return usual
  if (/^(all|any|every|everything)$/i.test(s)) return undefined
  const keys = Object.keys(names) as K[]
  const fits = keys.filter((k) => plainly(names[k]) === plainly(s) || plainly(k) === plainly(s))
  return fits.length ? fits : no(`state is one of: ${[...new Set(keys.map((k) => names[k]))].join(', ')}, or all.`)
}
/** Whose it is to be: the creator can ask for anybody's or for everybody's, and the rest have their own. */
function whose(all: All, x: Bag): ID | undefined {
  const { me } = useCp.getState()
  const said = text(x.who)
  if (me.boss) return said ? person(all, said, true).id : undefined
  if (said && person(all, said, true).id !== me.id) no('They only see their own. Anybody else’s is for their manager.')
  return me.id
}
const between = (d: Day | null, x: { from: Day; to: Day }) => !!d && d >= x.from && d <= x.to

// ── what is on ──

/** What somebody has in the calendar for a day, but what is not going ahead. */
const onFor = (all: All, who: ID, d: Day) => dayFor(all, who, d).filter((v) => goesAhead(v, all.jobs))
const active = (all: All): Staff[] => listOf(all, 'staff').filter((s) => s.active)
const offSaid = (all: All, who: ID, d: Day): string => {
  const l = offOn(listOf(all, 'leave'), d).find((x) => x.staff_id === who)
  return l ? (covers(l, d) === 'half' ? 'off for half of the day' : `off${l.to_on > d ? ` until ${on(l.to_on)}` : ''}`) : ''
}

/** What they charge by the hour where nothing else is said. */
function usualRate(all: All): string {
  const r = startWith(all)
  return r.rate_pence ? `By the hour they usually charge ${pounds(r.rate_pence)} before VAT, with ${r.markup ?? 0}% on top of materials and ${r.vat_rate ? `${r.vat_rate}% VAT` : 'no VAT'}.` : ''
}
/** What is still to be got for the visits up to the next day of work. */
const shortOf = (all: All, now: string, who?: ID) => shortFor(all, now, choicesNow(), who).map((x) => `${jobWords(all, x.job)}, ${on(x.by!)}: ${x.list.slice(0, 8).map((m) => `${howMany(m)} ${flat(m.name, 80)}`).join(', ')}${x.list.length > 8 ? ` and ${x.list.length - 8} more` : ''}`)
/** How far one that is due again has got. */
const gotTo = (all: All, { c, job: j }: Renewal): string => {
  const v = j && nextVisit(listOf(all, 'visits'), j.id)
  return j ? `${j.number} is the job for it, ${v ? on(dayOf(v.starts)) : j.status === 'new' ? 'with no visit yet' : STATUS[j.status].name}` : c.asked_on ? `no job for it yet, the client was asked ${on(c.asked_on)}` : 'no job for it yet'
}
function todayForBoss(all: All): string {
  const now = new Date().toISOString()
  const d = today()
  const jobs = listOf(all, 'jobs')
  const people = active(all)
  const who = people.map((s) => {
    const is = whereIs(all, s.id, now)
    const visits = onFor(all, s.id, d)
    const off = offSaid(all, s.id, d)
    const where = off || (is.on ? `clocked in ${is.job ? `to ${jobNamed(all, is.job)}` : `(${is.words})`} since ${timeOf(is.on.starts)}` : is.words)
    return [`${s.name}: ${where}`, ...visits.map((v) => `  ${visitLine(all, v, { day: d })}`)].join('\n')
  })
  const asked = theHost().requests?.now() ?? []
  const sent = new Map<string, { id: ID; from: Day }>()
  for (const t of listOf(all, 'times')) if (t.state === 'sent') sent.set(`${t.staff_id} ${monday(dayOf(t.starts))}`, { id: t.staff_id, from: monday(dayOf(t.starts)) })
  const ready = jobs.filter((j) => j.status === 'finished')
  const hourly = jobs.filter((j) => isLive(j) && (standingOf(all, j.id)?.due.net ?? 0) > 0 && !standingOf(all, j.id)!.running.length)
  return page(
    `${long(d)}, ${timeOf(now)}.`,
    part('Where everybody is, and what they have on today', who),
    part('Customers’ requests, for the creator to answer on the Dashboard', asked.map((r) => bits(flat(r.title, 200), r.kind, r.priority && 'PRIORITY', r.who, r.phone, r.place && flat(r.place), r.moving && `has ${on(r.moving.slice(0, 10))} and wants another day`, r.days.length > 0 && `would suit: ${r.days.map(suitName).join(', ')}`, r.offers.length > 0 && `has been offered ${r.offers.map(suitName).join(', ')}`, r.details && `"${flat(r.details, 400)}"`))),
    part('Jobs with no visit in the calendar', jobs.filter((j) => j.status === 'new').sort((a, b) => Number(b.urgent) - Number(a.urgent)).map((j) => bits(jobWords(all, j), j.urgent && 'URGENT', j.due_on && `due ${on(j.due_on)}`)), 15),
    part('Jobs that need another visit', jobs.filter((j) => j.status === 'unfinished').map((j) => jobWords(all, j)), 15),
    part('Visits to come that nobody will be at, as whoever they were for has left', nobodyAt(all, now).map((v) => visitLine(all, v)), 10),
    part('Invoices overdue', unpaidOn(all, payNow().days, d).map((x) => owingLine(all, x)), 15),
    part('Materials still required for visits up to the next working day', shortOf(all, now), 10),
    part('Certificates due again within two months or overdue, with no job for them yet', toRenew(renewals(all), d).map((x) => bits(certLine(all, x.c), x.c.asked_on && `the client was asked ${on(x.c.asked_on)}`)), 10),
    part('Timesheets waiting to be approved', [...sent.values()].map((x) => `${nameOf(all, x.id)}, week of ${on(x.from)}: ${span(weekFor(listOf(all, 'times'), x.id, x.from).hours)}`)),
    part('Leave waiting for an answer', listOf(all, 'leave').filter((l) => l.state === 'asked').map((l) => `${leaveLine(all, l, daysFor(all, l))}${inWay(all, l)}`)),
    part('Expenses waiting for approval', listOf(all, 'costs').filter((c) => c.state === 'asked').map((c) => costLine(all, c)), 15),
    part('Supplier invoices to check', listOf(all, 'bills').filter((b) => b.state === 'new').map((b) => billLine(all, b)), 15),
    part('Completed, to be looked over and invoiced', ready.map((j) => bits(jobWords(all, j), isToInvoice(all, j.id) ? `${pounds(toInvoice(all, j.id))} to invoice` : 'invoiced')), 15),
    part('By the hour and still going, with something to invoice now', hourly.map((j) => bits(jobWords(all, j), `${pounds(toInvoice(all, j.id))} before VAT`)), 15),
    part('Tasks to sign off', toSignOff(all, useCp.getState().me.id, d).map((t) => turnLine(all, t, true)), 10),
    part('Tasks that are overdue', overdue(all, useCp.getState().me.id, d).map((t) => turnLine(all, t, true)), 10),
    part('Faults with vehicles and equipment', listOf(all, 'kit').filter((k) => k.fault && !k.retired).map((k) => kitLine(all, k))),
    part('Due in the next 30 days', comingUp(all, d, 30).map((c) => `${c.what}, ${c.whose}: ${c.on < d ? 'ran out' : 'due'} ${on(c.on)}`), 15),
    `\nTheir types of job: ${choicesNow().kinds.join(', ')}.`,
    usualRate(all),
  )
}

function todayForStaff(all: All): string {
  const now = new Date().toISOString()
  const d = today()
  const { me } = useCp.getState()
  const times = listOf(all, 'times').filter((t) => t.staff_id === me.id)
  const clocked = onNow(times, me.id)
  // the next day that there is anything on, for somebody who is asking about tomorrow on a Friday
  const next = range(addDays(d, 1), addDays(d, 14)).find((x) => onFor(all, me.id, x).length)
  const visits = (x: Day) => onFor(all, me.id, x).map((v) => {
    const j = all.jobs[v.job_id ?? '']
    const p = j && placeOf(j, clientOf(j, all.clients))
    return bits(visitLine(all, v, { day: x }), p && p.contact && `ask for ${p.contact}`, p?.phone, j?.access && `getting in: ${flat(j.access, 400)}`, j?.about && `the work: ${flat(j.about, 600)}`)
  })
  const unsent = [...new Set(times.filter((t) => t.ends && t.state === 'open' && dayOf(t.starts) < monday(d)).map((t) => monday(dayOf(t.starts))))].sort()
  const seen = new Set(listOf(all, 'seen').filter((s) => s.staff_id === me.id).map((s) => s.what))
  return page(
    `${long(d)}, ${timeOf(now)}. ${clocked ? `Clocked in ${clocked.job_id ? `to ${jobNamed(all, clocked.job_id)}` : ''} since ${timeOf(clocked.starts)}.` : 'Not clocked in.'} ${offSaid(all, me.id, d) ? 'They are off today.' : ''}`.trim(),
    part('Today', visits(d)).length ? part('Today', visits(d)) : '\nNothing in their calendar today.',
    next && part(`Next, on ${long(next)}`, visits(next)),
    part('Materials still required for their visits up to the next working day', shortOf(all, now, me.id)),
    part('Tasks they asked for, to sign off', toSignOff(all, me.id, d).map((t) => turnLine(all, t, true)), 10),
    part('Their tasks', tasksOf(all, me.id, d).filter((t) => t.state !== 'said').map((t) => turnLine(all, t)), 15),
    part('Weeks that have not been submitted', unsent.map((m) => `week of ${on(m)}: ${span(weekFor(times, me.id, m).hours)}`)),
    part('Hours that their manager has asked about', times.filter((t) => t.state === 'queried').map((t) => timeLine(all, t))),
    part('Has to be read', [...listOf(all, 'posts').filter((p) => p.must_read && p.by_id !== me.id && !seen.has(p.id)).map((p) => `${ref(all, 'posts', p.id)} ${p.title}, under Announcements`), ...listOf(all, 'files').filter((f) => f.must_read && !f.job_id && !seen.has(f.id)).map((f) => `${f.name}, under My profile`)]),
    part('Needs a fit note', listOf(all, 'leave').filter((l) => l.staff_id === me.id && needsFitNote(l) && daysBetween(l.to_on, d) < 28).map((l) => `off from ${on(l.from_on)} to ${on(l.to_on)}`)),
    part('Due on what they have', dueOf(listOf(all, 'kit'), me.id, d).map((x) => `${x.kit.name} ${x.kit.ident}: ${x.name} ${on(x.on)}`)),
    part('Their own cards that are running out', listOf(all, 'quals').filter((q) => q.staff_id === me.id && q.until_on && daysBetween(d, q.until_on) <= 42).map((q) => `${q.name}: ${on(q.until_on)}`)),
  )
}

function calendar(all: All, x: Bag): string {
  const { me } = useCp.getState()
  const d = days(x, today(), 62)
  const who = text(x.who) ? person(all, x.who, true).id : undefined
  const choices = choicesNow()
  const shut = daysOff(d.from, d.to, choices)
  const visits = listOf(all, 'visits').filter((v) => goesAhead(v, all.jobs) && (!who || v.staff.includes(who)) && (!text(x.words) || matches(String(x.words), v.title, v.notes, v.job_id ? jobWords(all, all.jobs[v.job_id]) : '', namesOf(all, v.staff))))
  const lines = range(d.from, d.to).flatMap((day_): Lines => {
    const of = visits.filter((v) => isOn(v, day_)).sort((a, b) => (a.starts < b.starts ? -1 : 1))
    const off = (me.boss ? active(all) : active(all).filter((s) => s.id === me.id)).filter((s) => !who || s.id === who).flatMap((s) => (offSaid(all, s.id, day_) ? [`${s.id === me.id ? 'They are' : `${s.name} is`} ${offSaid(all, s.id, day_)}`] : []))
    const free = me.boss && !who && !text(x.words) ? active(all).filter((s) => !offSaid(all, s.id, day_) && !of.some((v) => v.staff.includes(s.id)) && (all.people[s.id]?.days ?? choices.day.days).includes(new Date(`${day_}T12:00`).getDay() || 7) && !shut.has(day_)) : []
    if (!of.length && !off.length && !shut.has(day_) && !free.length) return []
    return [`${on(day_)} (${day_})${shut.has(day_) ? `, ${shut.get(day_)!.name}` : ''}:`, ...of.map((v) => `- ${visitLine(all, v, { day: day_ })}`), ...off.map((w) => `- ${w}`), free.length > 0 && `- Nothing on: ${free.map((s) => s.name).join(', ')}`]
  })
  return lines.length ? page(lines) : `Nothing is in the calendar ${d.from === d.to ? `on ${on(d.from)}` : `from ${on(d.from)} to ${on(d.to)}`}.`
}

// ── jobs ──

function jobs(all: All, x: Bag): string {
  const { me } = useCp.getState()
  const want = states<Job['status']>(x.state, Object.fromEntries(STATUSES.map((s) => [s, STATUS[s].name])) as Record<Job['status'], string>, text(x.words) || text(x.from) || text(x.to) ? undefined : ['new', 'booked', 'going', 'unfinished'])
  const d = text(x.from) || text(x.to) ? days(x, today(), 800) : undefined
  const who = text(x.who) ? person(all, x.who, true).id : undefined
  const words = text(x.words) ?? ''
  const some = listOf(all, 'jobs').filter(
    (j) =>
      (!want || want.includes(j.status)) && (!who || j.staff.includes(who)) && jobMatches(words, j, clientOf(j, all.clients)) &&
      (!d || (j.finished_at && between(dayOf(j.finished_at), d)) || (bitsOf(all).visits.get(j.id) ?? []).some((v) => dayOf(v.starts) <= d.to && dayOf(v.ends) >= d.from)),
  )
  // those to be done in the order that they will be, and all of them together as they are in the list
  const live = some.filter(isLive).sort(inTurn(listOf(all, 'visits')))
  const rest = some.filter((j) => !isLive(j)).sort(inOneList)
  return listed(`${many(some.length, 'job')}${me.boss ? '. Prices are before VAT, and what is owed is with it' : ''}`, [...live, ...rest].map((j) => jobLine(all, j)), words ? `No job has "${words}" in its number, title, client or address. cp_find looks in the notes of those in the archive as well.` : 'There are none like that.')
}

function theMoney(all: All, j: Job): Lines {
  const m = all.money[j.id]
  const is = standingOf(all, j.id)
  const bag = bitsOf(all)
  const pays = bag.payments.get(j.id) ?? []
  const left = balance(m, pays)
  const t = termsOf(m)
  const terms = is
    ? `By the hour: ${pounds(t.rate)} an hour, ${t.markup}% on top of materials, ${t.vat === null ? 'not registered for VAT' : `VAT at ${t.vat}%`}. So far ${pounds(is.sofar.labour)} labour (${span(is.mins / 60)}) and ${pounds(is.sofar.materials)} materials, before VAT. Invoiced ${pounds(is.sent.net)}. To invoice now ${pounds(Math.max(0, is.due.net))} before VAT, ${pounds(Math.max(0, is.due.total))} with it.`
    : m && m.quote_pence !== null ? `Agreed price ${pounds(m.quote_pence)} before VAT.` : 'No price has been put in.'
  const invoices = invoicesAt(all, j.id, payNow().days)
  const sent = !is && m?.invoiced_on ? `Invoice ${m.invoice_number || 'with no number'}, ${on(m.invoiced_on)}: ${pounds(m.invoice_pence)}${m.vat_pence === null || m.vat_pence === undefined ? ', with no VAT put to it' : ` and ${pounds(m.vat_pence)} VAT`}${invoices[0]?.left > 0 ? `, ${payBy(invoices[0])}` : ''}.` : !is ? 'Not invoiced.' : ''
  return [
    '\nPrice, invoices and payments:', `- ${terms}`, sent && `- ${sent}`, m?.po_number && `- The customer’s order number: ${m.po_number}`, ...invoices.flatMap((b) => (b.charge ? [`- ${bits(chargeLine(all, all.charges[b.charge]), b.paid > 0 && b.left > 0 && `${pounds(b.left)} of it still owed`, payBy(b))}`] : [])), ...pays.map((p) => `- ${paymentLine(all, p)}`),
    m?.invoiced_on && `- ${m.paid_on ? `Paid, ${on(m.paid_on)}` : left > 0 ? `${pounds(left)} of ${pounds(owed(m))} is still owed, with VAT` : 'Nothing is owed'}.`, !m?.invoiced_on && received(pays) > 0 && `- ${pounds(received(pays))} has been paid ahead.`, m?.notes && `- Financial notes: ${flat(m.notes, 800)}`,
  ]
}

/** The ones of a job that are looked at, where it was asked for. */
async function seen(d: Doing, files: Filed[], what: (f: Filed) => string): Promise<{ text: string; pics: { data: string }[] }> {
  const got: { blob: Blob; f: Filed }[] = []
  for (const f of files) await blobOf(f.path, false).then((blob) => got.push({ blob, f }), () => {})
  if (!got.length) return { text: files.length ? '\nThe pictures could not be fetched just now.' : '', pics: [] }
  const pics = await d.means.look(got.map((x, i) => ({ blob: x.blob, says: `${i + 1}. ${what(x.f)}` })))
  return { text: `\nThe ${got.length === 1 ? 'picture' : `${got.length} pictures`} of it ${got.length === 1 ? 'goes' : 'go'} with this, in this order:\n${got.map((x, i) => `${i + 1}. ${fileLine(d.all(), x.f)}`).join('\n')}${got.length < files.length ? `\n${files.length - got.length} more could not be fetched just now.` : ''}`, pics }
}
/** As many as can be looked at in one go. */
const PICS = 24

async function oneJob(d: Doing, x: Bag): Promise<Did> {
  const all = d.all()
  const { me } = useCp.getState()
  const j = job(all, x.of)
  const bag = bitsOf(all)
  const c = clientOf(j, all.clients)
  const p = placeOf(j, c)
  const some = <T extends { created_at: string }>(of: T[] | undefined) => [...(of ?? [])].sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
  const times = [...(bag.times.get(j.id) ?? [])].sort((a, b) => (a.starts < b.starts ? -1 : 1))
  const files = filesOn(all, j.id)
  const works = worksOf(listOf(all, 'scenes'), j.id)
  const notes = some(bag.notes.get(j.id))
  const text_ = page(
    jobLine(all, j),
    j.kind && `Type: ${j.kind}.`,
    c ? `Client: ${bits(`${ref(all, 'clients', c.id)} ${c.name}`, CLIENT_KIND[c.kind], c.contact && `ask for ${c.contact}`, c.phone, c.phone2, c.email, inOneLine(c), c.notes && `"${flat(c.notes, 600)}"`)}` : 'No client has been put to it.',
    (p.own || p.name) && `Where the work is: ${bits(p.name, p.address || p.postcode ? oneLine(p) : 'the client’s own address', `ask for ${p.contact}`, p.phone)}`,
    j.access && `Getting in: ${clip(j.access, 800)}`,
    j.about && `The work: ${clip(j.about, 4000)}`,
    j.hours !== null && `Expected to take ${span(Number(j.hours))}.`,
    me.boss && !!j.eproject && (j.explain ? 'It was made on a build in EProject.' : 'It has a project in EProject.'),
    part('Checklist', [...(bag.tasks.get(j.id) ?? [])].sort((a, b) => a.sort - b.sort).map((t) => taskLine(all, t))),
    ...works.map((w) => part(`${w.called || 'Its scenes'}, made on a build in EProject scene by scene${w.say ? `. ${flat(w.say, 600)}` : ''}${w.closed ? '. All of it is done' : ''}`, w.scenes.map((s, i) => sceneLine(all, s, i + 1)))),
    part('Visits', (bag.visits.get(j.id) ?? []).filter((v) => goesAhead(v, all.jobs)).sort((a, b) => (a.starts < b.starts ? -1 : 1)).map((v) => visitLine(all, v, { own: true })), 40),
    part(`Hours${times.length ? `, ${span(total(times))} in all` : ''}`, times.map((t) => timeLine(all, t, me.boss, true)), 80),
    part('Materials', some(bag.materials.get(j.id)).map((m) => materialLine(all, m)), 120),
    part('Receipts and supplier invoices', [...some(bag.bills.get(j.id)).map((b) => billLine(all, b, false)), ...some(bag.costs.get(j.id)).map((k) => costLine(all, k, me.boss))]),
    me.boss && theMoney(all, j),
    me.boss && part('Quotes', quotesSaid(all, quotesOn(all, j.id), true), 20),
    part('Certificates', some(bag.certs.get(j.id)).map((k) => certLine(all, k, true))),
    notes.length > 30 && `\nThe last 30 of ${notes.length} notes are below.`,
    part('Notes', notes.slice(-30).map((n) => noteLine(all, n))),
    files.photos.length > 0 && `\nPhotos: ${many(files.photos.length, 'photo')}${yes(x.pictures) ? '' : '. Read it again with pictures to see them'}.`,
    part('Documents', files.papers.map((f) => fileLine(all, f))),
  )
  if (!yes(x.pictures)) return { text: text_ }
  // the latest of them, where there are more than can be looked at
  const pics = await seen(d, files.photos.slice(-PICS), (f) => bits(fileLine(all, f).replace(/^\S+ /, '')))
  return { text: text_ + pics.text, pics: pics.pics }
}

// ── hours ──

function hours(all: All, x: Bag): string {
  const { me } = useCp.getState()
  const d = days(x, monday(today()), 200, (from) => addDays(monday(from), 6))
  const from = text(x.from) && !text(x.to) ? monday(d.from) : d.from
  const who = whose(all, x)
  const want = states(x.state, TIME_STATE as Record<TimeState, string>)
  const some = listOf(all, 'times').filter((t) => (!who || t.staff_id === who) && between(dayOf(t.starts), { from, to: d.to }) && (!want || want.includes(t.state)) && matches(text(x.words) ?? '', t.note, t.job_id ? jobWords(all, all.jobs[t.job_id]) : '')).sort((a, b) => (a.starts < b.starts ? -1 : 1))
  const people = [...new Set(some.map((t) => t.staff_id))].sort((a, b) => nameOf(all, a).localeCompare(nameOf(all, b)))
  if (!some.length) return `There are no hours ${who === me.id ? 'of theirs' : who ? `for ${nameOf(all, who)}` : ''} from ${on(from)} to ${on(d.to)}${want ? ' that stand like that' : ''}.`.replace(/ {2,}/g, ' ')
  return page(
    `${on(from)} to ${on(d.to)}, ${span(total(some))} in all.`,
    ...people.map((id): Lines => {
      const theirs = some.filter((t) => t.staff_id === id)
      return part(`${id === me.id ? 'Their own' : nameOf(all, id)}, ${span(total(theirs))}`, theirs.map((t) => timeLine(all, t)), 200)
    }),
  )
}

// ── people and who it is done for ──

function clients(all: All, x: Bag): string {
  const words = text(x.words) ?? ''
  const jobsOf = new Map<ID, number>()
  for (const j of listOf(all, 'jobs')) if (j.client_id) jobsOf.set(j.client_id, (jobsOf.get(j.client_id) ?? 0) + 1)
  const some = listOf(all, 'clients').filter((c) => (words ? matches(words, c.name, c.contact, c.phone, c.phone2, c.email, c.address, c.postcode) : !c.archived)).sort((a, b) => a.name.localeCompare(b.name))
  return listed(many(some.length, 'client'), some.map((c) => clientLine(all, c, jobsOf.get(c.id) ?? 0)), words ? `No client fits "${words}".` : 'There are no clients yet.', 100)
}
function oneClient(all: All, x: Bag): string {
  const c = client(all, x.of ?? x.who ?? x.words)
  const theirs = listOf(all, 'jobs').filter((j) => j.client_id === c.id).sort(inOneList)
  const certs = listOf(all, 'certs').filter((k) => ownerOf(all, k)?.id === c.id).sort(byNewest)
  return page(
    bits(`${ref(all, 'clients', c.id)} ${c.name}`, CLIENT_KIND[c.kind], c.archived && 'archived'),
    bits(c.contact && `ask for ${c.contact}`, c.phone, c.phone2, c.email) || 'No phone number or email has been put in.',
    inOneLine(c) || 'No address has been put in.',
    c.notes && `Notes, which everybody on a job for them sees: ${clip(c.notes, 2000)}`,
    part('Jobs', theirs.map((j) => jobLine(all, j)), 40),
    part('Quotes', quotesSaid(all, quotesOf(all, c.id), true), 20),
    part('Certificates', certs.map((k) => certLine(all, k)), 40),
  )
}
const people = (all: All, x: Bag): string => {
  const { me } = useCp.getState()
  const some = text(x.of ?? x.who) ? [person(all, x.of ?? x.who)] : active(all).filter((s) => matches(text(x.words) ?? '', s.name, s.title))
  const choices = choicesNow()
  return listed('Who works there', some.map((s) => {
    const p = all.people[s.id]
    const above = aboveOf(all, s.id)
    return bits(s.name, s.boss ? 'the creator' : s.title, s.phone || 'no phone number', above && (me.boss || above.id === me.id || s.id === me.id) && `reports to ${above.id === me.id ? 'them' : above.name}`, me.boss && p && `works ${[...(p.days.length ? p.days : choices.day.days)].sort().map((n) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][n - 1]).join(' ')}, ${p.day_start.slice(0, 5)} to ${p.day_end.slice(0, 5)}`, offSaid(all, s.id, today()) && me.boss && offSaid(all, s.id, today()))
  }), 'Nobody fits that.')
}

function certificates(all: All, x: Bag): string {
  const words = text(x.words) ?? ''
  const all_ = listOf(all, 'certs')
  const again = renewals(all)
  const due = again.map((x) => x.c)
  const how = (k: Cert) => {
    const x = useCp.getState().me.boss && again.find((y) => y.c.id === k.id)
    return bits(certLine(all, k), x && gotTo(all, x))
  }
  const fits = (k: Cert) => !words || certMatches(words, k, all.jobs[k.job_id ?? ''], ownerOf(all, k))
  if (text(x.from) || text(x.to)) {
    const d = days(x, today(), 2000)
    return listed(`Due again from ${on(d.from)} to ${on(d.to)}`, due.filter((k) => between(k.next_on, d) && fits(k)).map(how), 'None are due again then.')
  }
  const state = text(x.state)
  if (words || state) {
    const some = all_.filter((k) => fits(k) && (!state || /^all$/i.test(state) || [k.outcome, k.superseded ? 'superseded' : ''].includes(state.toLowerCase() as never) || (/^(due|overdue|expired)$/i.test(state) && due.includes(k) && k.next_on! < today()))).sort((a, b) => ((a.issued_on ?? '') < (b.issued_on ?? '') ? 1 : -1))
    return listed(many(some.length, 'certificate'), some.map(how), 'None of those filed fit that.')
  }
  if (!all_.length) return 'No certificates are filed yet.'
  const soon = due.filter((k) => k.next_on! <= addDays(today(), 183))
  const later = due.length - soon.length
  return `${listed(`${many(all_.length, 'certificate')} filed. Due again within six months, or overdue`, soon.map(how), `${many(all_.length, 'certificate')} filed, and none is due again within six months.`)}${later ? `\n${many(later, 'more is', 'more are')} due after that: ask with from and to, or with words, to see ${later === 1 ? 'it' : 'them'}.` : ''}`
}

// ── money ──

const STEP: Record<Step, string> = { agreed: 'Not started', going: 'In progress', ready: 'Completed, ready to invoice', owed: 'Invoiced, awaiting payment' }
function money(all: All, x: Bag): string {
  const d = days(x, firstOf(today()), 800, () => today())
  const is = comingIn(all, usualVat())
  const unpaid = owing(all, payNow().days, today())
  const late = unpaid.filter((o) => o.late > 0)
  const bare = unpaidJobs(all, usualVat(), payNow().days, today(), is).filter((u) => !u.pence)
  const wait = (j: ID) => {
    const x = unpaid.find((o) => o.job === j)
    const since = waitingFrom(all, j)
    return x ? payBy(x) : since ? `invoiced ${on(since)}` : ''
  }
  const sent = [...listOf(all, 'charges').filter((c) => between(c.on_day, d)).map((c) => ({ on: c.on_day, job: c.job_id, net: Number(c.labour_pence) + Number(c.material_pence) + Number(c.other_pence), vat: Number(c.vat_pence), number: c.number })), ...listOf(all, 'money').filter((m) => !isHourly(m) && m.invoiced_on && between(m.invoiced_on, d)).map((m) => ({ on: m.invoiced_on!, job: m.id, net: Number(m.invoice_pence ?? 0), vat: Number(m.vat_pence ?? 0), number: m.invoice_number }))].sort((a, b) => (a.on < b.on ? 1 : -1))
  const came = listOf(all, 'payments').filter((p) => between(p.on_day, d)).sort((a, b) => (a.on_day < b.on_day ? 1 : -1))
  return page(
    `Expected income: ${pounds(is.all.pence)}, of which ${pounds(is.all.vat)} is VAT. These are with VAT. A price that has no VAT put to it yet is as it was put in.`,
    part(`Overdue, ${pounds(late.reduce((n, o) => n + o.left, 0))}`, late.map((o) => owingLine(all, o)), 40),
    ...STEPS.map((s) => part(`${STEP[s]}, ${pounds(is.sum[s].pence)}`, is.at[s].map((c) => bits(jobNamed(all, c.job), clientOf(all.jobs[c.job], all.clients)?.name, pounds(c.pence), s === 'owed' && wait(c.job))), 40)),
    part(`Invoiced from ${on(d.from)} to ${on(d.to)}, ${pounds(sent.reduce((n, c) => n + c.net, 0))} before VAT and ${pounds(sent.reduce((n, c) => n + c.vat, 0))} VAT`, sent.map((c) => bits(on(c.on), c.number, jobNamed(all, c.job), `${pounds(c.net)} before VAT`)), 40),
    part(`Came in from ${on(d.from)} to ${on(d.to)}, ${pounds(received(came))}`, came.map((p) => bits(on(p.on_day), pounds(p.pence), jobNamed(all, p.job_id))), 40),
    part('Not marked as paid, with nothing to add up', bare.map((u) => bits(jobNamed(all, u.job), clientOf(all.jobs[u.job], all.clients)?.name, u.why, u.also)), 40),
    part('In the archive with no invoice, which are not expected and are in none of the sums', neverInvoiced(all).map((u) => bits(jobNamed(all, u.job), u.why)), 10),
    !sent.length && !came.length && `\nNothing was invoiced or came in from ${on(d.from)} to ${on(d.to)}.`,
  )
}

/** A receipt by itself, with the picture of it. */
async function picture(d: Doing, x: Bag): Promise<Did> {
  const all = d.all()
  const got = found(all, x.of, ['bills', 'costs']) ?? no('For the picture of a receipt, give its reference in of.')
  const r = got.t === 'bills' ? all.bills[got.id] : all.costs[got.id]
  const line = got.t === 'bills' ? billLine(all, all.bills[got.id]) : costLine(all, all.costs[got.id])
  const files = [r.file_id, ...r.pages].flatMap((id) => (id && all.files[id] ? [all.files[id]] : []))
  if (!files.length) return { text: `${line}\nThere is no picture of it.` }
  const is = await seen(d, files, () => '')
  return { text: `${line}${is.text}`, pics: is.pics }
}
function bills(all: All, x: Bag): string {
  const want = states(x.state, BILL)
  const d = text(x.from) || text(x.to) ? days(x, today(), 800) : undefined
  const some = listOf(all, 'bills').filter((b) => (!want || want.includes(b.state)) && (d ? between(b.dated ?? dayOf(b.created_at), d) : want || text(x.words) || b.state !== 'paid' || daysBetween(dayOf(b.created_at), today()) <= 30) && matches(text(x.words) ?? '', b.supplier, b.number, b.note, b.job_id ? jobWords(all, all.jobs[b.job_id]) : '')).sort((a, b) => ((a.dated ?? a.created_at) < (b.dated ?? b.created_at) ? 1 : -1))
  return listed(`${many(some.length, 'supplier invoice or receipt', 'supplier invoices and receipts')}, ${pounds(some.reduce((n, b) => n + Number(b.net_pence ?? 0) + Number(b.vat_pence ?? 0), 0))} in all, with VAT`, some.map((b) => billLine(all, b)), 'There are none like that.')
}
function expenses(all: All, x: Bag): string {
  const { me } = useCp.getState()
  const who = whose(all, x)
  const d = text(x.from) || text(x.to) ? days(x, today(), 800) : undefined
  const fits = (words: string, b: { created_at: string }, on_: Day | null) => matches(text(x.words) ?? '', words) && (d ? between(on_ ?? dayOf(b.created_at), d) : true)
  const want = states(x.state, me.boss ? (COST as Record<string, string>) : { ...COST, ...BILL })
  const costs = listOf(all, 'costs').filter((c) => (!who || c.staff_id === who) && (!want || want.includes(c.state)) && (d || want || text(x.words) || c.state === 'asked' || daysBetween(c.on_day, today()) <= 60) && fits(`${c.note} ${c.job_id ? jobWords(all, all.jobs[c.job_id]) : ''}`, c, c.on_day)).sort((a: Cost, b: Cost) => (a.on_day < b.on_day ? 1 : -1))
  // what somebody who works there has put in as a receipt is a supplier's invoice to the company: they go and look for it in the same place
  const own = me.boss ? [] : listOf(all, 'bills').filter((b) => b.by_id === me.id && (!want || want.includes(b.state)) && fits(`${b.supplier} ${b.number}`, b, b.dated)).sort(byNewest)
  return page(
    costs.length ? part(`${many(costs.length, 'expense')}, ${pounds(costs.reduce((n, c) => n + Number(c.pence), 0))} in all`, costs.map((c) => costLine(all, c, !who || who !== me.id))) : 'There are no expenses like that.',
    part('Receipts and supplier invoices they have put in', own.map((b) => billLine(all, b))),
  ).trim()
}

// ── the rest ──

const daysFor = (all: All, l: Parameters<typeof comesTo>[0] & { staff_id: ID }): number => comesTo(l, all.people[l.staff_id] ?? { days: choicesNow().day.days }, choicesNow())
/** What is to be weighed up before it is agreed to. */
export function inWay(all: All, l: Parameters<typeof wayOf>[0]): string {
  const { visits, off, over } = wayOf(l)
  const some = [visits.length > 0 && `they have ${many(visits.length, 'visit')} then (${visits.slice(0, 4).map((v) => bits(ref(all, 'visits', v.id), on(dayOf(v.starts)), v.job_id ? jobNamed(all, v.job_id) : v.title)).join('; ')})`, off.length > 0 && `${namesOf(all, off)} ${off.length === 1 ? 'is' : 'are'} off then as well`, over > 0 && `it is ${daysSaid(over)} more than they have left`].filter(Boolean)
  return some.length ? `. In the way of it: ${some.join(', and ')}` : ''
}
function leave(all: All, x: Bag): string {
  const { me } = useCp.getState()
  const who = whose(all, x)
  const want = states(x.state, LEAVE_SAID)
  const d = text(x.from) || text(x.to) ? days(x, today(), 800) : undefined
  const some = listOf(all, 'leave').filter((l) => (!who || l.staff_id === who) && (want ? want.includes(l.state) : l.state === 'asked' || l.state === 'agreed') && (d ? l.from_on <= d.to && l.to_on >= d.from : want || l.to_on >= today() || l.state === 'asked')).sort((a, b) => Number(b.state === 'asked') - Number(a.state === 'asked') || (a.from_on < b.from_on ? -1 : 1))
  const left = (who ? [all.staff[who]] : active(all)).filter((s): s is Staff => !!s && (!s.boss || s.id === who))
  return page(
    some.length ? part('Leave', some.map((l) => `${leaveLine(all, l, daysFor(all, l))}${me.boss && l.state === 'asked' ? inWay(all, l) : ''}`)) : 'None is booked or asked for.',
    part('Holiday for this year', left.map((s) => {
      const b = daysLeft(all.people[s.id], listOf(all, 'leave').filter((l) => l.staff_id === s.id), choicesNow(), today(), today())
      return `${s.id === me.id ? 'Their own' : s.name}: ${holidayLeft(b.left)}, ${daysSaid(b.taken)} taken, ${daysSaid(b.booked)} booked${b.asked ? `, ${daysSaid(b.asked)} asked for` : ''}`
    })),
  ).trim()
}
function tasks(all: All, x: Bag): string {
  const { me } = useCp.getState()
  const d = today()
  const names = Object.fromEntries(Object.entries(TURN).map(([k, v]) => [k, v.name])) as Record<TurnState, string>
  // their own are completed, and what was asked of them is signed off. It is the same to whoever asks
  const want = states(/^(completed|done)$/i.test(text(x.state) ?? '') ? 'met' : x.state, names)
  const said = text(x.who) ? person(all, x.who) : undefined
  if (said && !me.boss && said.id !== me.id && !below(all, me.id).has(said.id)) no('They only see their own tasks, and those of whoever reports to them.')
  const who = said ? [said] : [all.staff[me.id], ...(me.boss ? active(all) : theirs(all, me.id))].filter((s, i, list) => s && list.indexOf(s) === i)
  const old = want?.some((s) => s === 'met' || s === 'missed') || (text(x.state) && !want)
  const some = who.flatMap((s) => [...tasksOf(all, s.id, d), ...(old ? pastOf(all, s.id, day(x.from, 'from') ?? addDays(d, -35), d) : [])].map((t) => ({ t, s: s.id })))
    // what somebody else can see of a private one is the same one thing, and is on the list of whoever is asking
    .filter(({ t, s }) => (!t.todo.private || s === me.id || said) && (!want || want.includes(t.state)) && matches(text(x.words) ?? '', t.todo.title, t.todo.about))
  const own = some.filter(({ s }) => s === me.id).map(({ t }) => turnLine(all, t))
  const others = some.filter(({ s }) => s !== me.id).map(({ t }) => turnLine(all, t, true))
  const wait = said || text(x.state) || text(x.words) ? [] : [...toSignOff(all, me.id, d), ...toSignOff(all, me.id, d, true)]
  return page(part('Waiting for them to sign off', wait.map((t) => turnLine(all, t, true))), part('Their own', own), part(me.boss ? 'What everybody else has been given' : 'What those below them have been given', others)).trim() || 'There are none like that.'
}
function quotes(all: All, x: Bag): string {
  if (!useCp.getState().has.includes('quotes')) return 'Quotes can be made here once their account system has been updated, with Set up accounts.'
  if (text(x.of)) return quoteWhole(all, quoteMeant(all, x.of))
  const d = text(x.from) || text(x.to) ? days(x, today(), 2000, () => today()) : undefined
  const state = plainly(text(x.state) ?? '')
  const how = (q: Quote) => plainly(quoteSaid(q, today()).name)
  const list = quotesOf(all).filter((q) => (!state || state === 'all' || how(q) === state || (state === 'sent' && q.state === 'sent')) && (!d || between(q.made_on, d)) && matches(text(x.words) ?? '', q.number, q.title, q.about, all.clients[q.client_id ?? '']?.name ?? ''))
  return listed(quotesIn(list), quotesSaid(all, list), 'There are none like that.')
}
function notices(all: All): string {
  const { me } = useCp.getState()
  const read = listOf(all, 'seen')
  const some = listOf(all, 'posts').sort((a, b) => Number(b.pinned) - Number(a.pinned) || byNewest(a, b))
  return listed('Announcements', some.map((p) => {
    const by = new Set(read.filter((s) => s.what === p.id).map((s) => s.staff_id))
    const still = active(all).filter((s) => !s.boss && (!p.staff.length || p.staff.includes(s.id)) && !by.has(s.id))
    return postLine(all, p, !p.must_read ? '' : me.boss ? (still.length ? `not read yet by ${still.map((s) => s.name).join(', ')}` : 'everybody has read it') : by.has(me.id) ? 'they have read it' : 'they have not read it yet')
  }), 'There are no announcements.', 30)
}
const documents = (all: All, x: Bag): string => listed('The company’s documents. What is in them cannot be read from here', listOf(all, 'files').filter((f) => !f.job_id && !f.staff_id && isPaper(f) && matches(text(x.words) ?? '', f.name, f.caption)).sort(byNewest).map((f) => bits(fileLine(all, f), f.must_read && 'has to be read')), 'There are none.')
const equipment = (all: All, x: Bag): string => {
  const who = text(x.who) ? person(all, x.who, true).id : undefined
  return listed('Vehicles and equipment', listOf(all, 'kit').filter((k) => (!k.retired || /^all$/i.test(text(x.state) ?? '')) && (!who || k.staff_id === who) && matches(text(x.words) ?? '', k.name, k.ident, k.note)).sort((a, b) => Number(!!b.fault) - Number(!!a.fault) || a.name.localeCompare(b.name)).map((k) => kitLine(all, k)), 'There is none like that.', 100)
}

/** What is still to be bought, on its way or to go back, for every job that they can see. */
function materials(all: All, x: Bag): string {
  const { me } = useCp.getState()
  const names = { needed: MATERIAL_STATE.needed, ordered: MATERIAL_STATE.ordered, spare: MATERIAL_STATE.spare }
  const want = states(x.state, names)
  const words = text(x.words) ?? ''
  const now = new Date().toISOString()
  const parts = WANTED.filter((w) => !want || want.includes(w)).map((w) => {
    const lots = byJob(all, w, now).filter((l) => me.boss || !isPutAway(l.job)).flatMap((l) => {
      const whole = matches(words, jobWords(all, l.job))
      const list = whole ? l.list : l.list.filter((m) => matches(words, m.name, m.code))
      return list.length ? [{ ...l, list }] : []
    })
    const some = lots.flatMap((l) => l.list)
    // what somebody else put down at is kept by the office, so only the creator has it added up
    const { pence, bare } = me.boss ? worth(some) : { pence: 0, bare: 0 }
    return some.length && [`\n${names[w]}, ${many(some.length, 'material')}${pence ? `, ${pounds(pence)} before VAT${bare ? ` with ${bare} that ${bare === 1 ? 'has' : 'have'} no price` : ''}` : ''}:`, ...lots.flatMap((l) => [`${jobWords(all, l.job)}, ${l.visit ? `next visit ${on(l.by!)}${l.visit.all_day ? '' : ` at ${timeOf(l.visit.starts)}`}` : l.by ? `due ${on(l.by)}` : isLive(l.job) ? 'no visit in the calendar' : STATUS[l.job.status].name}`, ...l.list.map((m) => `- ${materialLine(all, m)}`)])]
  })
  return page(...parts.map((p) => p || undefined)).trim() || (words || want ? 'There are none like that.' : 'Nothing is required, on order or to go back on any job.')
}

const WHATS = ['today', 'jobs', 'job', 'calendar', 'hours', 'clients', 'client', 'certificates', 'tasks', 'materials', 'bills', 'expenses', 'money', 'quotes', 'leave', 'notices', 'documents', 'equipment', 'people'] as const
/** What only the creator has pages for. */
const HIS: readonly (typeof WHATS)[number][] = ['clients', 'client', 'bills', 'money', 'quotes']

export async function read(x: Bag, d: Doing): Promise<Did> {
  const { me } = useCp.getState()
  const all = d.all()
  const what = need(oneOf(x.what, WHATS, 'what'), 'Say what to read.')
  if (!me.boss && HIS.includes(what)) no('Only their manager can see that.')
  // the picture of one receipt, in place of the list
  if ((what === 'bills' || what === 'expenses') && text(x.of)) return picture(d, x)
  switch (what) {
    case 'today': return { text: me.boss ? todayForBoss(all) : todayForStaff(all) }
    case 'jobs': return { text: jobs(all, x) }
    case 'job': return oneJob(d, x)
    case 'calendar': return { text: calendar(all, x) }
    case 'hours': return { text: hours(all, x) }
    case 'clients': return { text: clients(all, x) }
    case 'client': return { text: oneClient(all, x) }
    case 'certificates': return { text: certificates(all, x) }
    case 'tasks': return { text: tasks(all, x) }
    case 'materials': return { text: materials(all, x) }
    case 'bills': return { text: bills(all, x) }
    case 'expenses': return { text: expenses(all, x) }
    case 'money': return { text: money(all, x) }
    case 'quotes': return { text: quotes(all, x) }
    case 'leave': return { text: leave(all, x) }
    case 'notices': return { text: notices(all) }
    case 'documents': return { text: documents(all, x) }
    case 'equipment': return { text: equipment(all, x) }
    case 'people': return { text: people(all, x) }
  }
}

/** Anything, by a few words: the same places are looked in as from the search at the top of the page. */
export function find(x: Bag, d: Doing): Did {
  const { me } = useCp.getState()
  const all = d.all()
  const words = need(text(x.words), 'Say what to look for.')
  const list = listOf(all, 'jobs')
  const put = new Set(['closed', 'cancelled'])
  const now = list.filter((j) => !(me.boss && put.has(j.status)) && jobMatches(words, j, clientOf(j, all.clients))).sort(inOneList)
  const old = me.boss ? archive(all).flatMap((f) => { const hits = findIn(all, f, words); return hits ? [{ f, hits }] : [] }).sort((a, b) => a.hits.length - b.hits.length) : []
  const jobsOf = (id: ID) => list.filter((j) => j.client_id === id).length
  const text_ = page(
    part('Jobs', now.map((j) => jobLine(all, j)), 12),
    part('In the job archive', old.map(({ f, hits }) => `${jobLine(all, f.job)}${hits.length ? ` · found in ${hits[0].where}: "${flat(hits[0].words, 200)}"` : ''}`), 12),
    me.boss && part('Clients', listOf(all, 'clients').filter((c) => matches(words, c.name, c.contact, c.phone, c.phone2, c.email, c.address, c.postcode)).map((c) => clientLine(all, c, jobsOf(c.id))), 10),
    part('People who work there', listOf(all, 'staff').filter((s) => s.active && matches(words, s.name, s.title)).map((s) => bits(s.name, s.title, s.phone)), 10),
    part('Certificates', listOf(all, 'certs').filter((k) => certMatches(words, k, all.jobs[k.job_id ?? ''], ownerOf(all, k))).sort((a, b) => ((a.issued_on ?? '') < (b.issued_on ?? '') ? 1 : -1)).map((k) => certLine(all, k)), 10),
    part('Pages', waysFor(me.boss).flatMap((g) => g.ways).filter((w) => matches(words, w.name, w.also)).map((w) => w.name), 5),
  )
  return { text: text_.trim() || `Nothing was found for "${words}". Try fewer words, or one of them by itself.` }
}
