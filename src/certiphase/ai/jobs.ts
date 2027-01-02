// Jobs, who they are for, and what is written up on them.

import { onNow, setStatus, wrapUp } from '../data/acts'
import { billNow, BLANK, type ClientDraft, dropClient, makeDone, makeJob, payNow, type Priced, reprice, saveJob, startWith, UNPRICED } from '../data/doing'
import { addFile } from '../data/files'
import { add, change, choicesNow, del, listOf, set, theHost, useCp } from '../data/store'
import { bitsOf, isPutAway, missing } from '../model/archive'
import { isHourly } from '../model/charge'
import { CLIENT_KIND } from '../model/choices'
import { LONGEST } from '../model/figures'
import { leftOn, worked } from '../model/hours'
import { invoicesAt } from '../model/invoice'
import { asItStood, clientOf, inOneLine, nextVisit, onlyChanged, placeOf, plain, plainCode, STATUS, whoIs } from '../model/jobs'
import { pounds } from '../model/money'
import { renewalJob, renewals } from '../model/renewals'
import { isPart, notTicked, toDo } from '../model/scenes'
import { saysMore } from '../model/there'
import type { All, Client, ClientKind, FileKind, ID, Job, Money, Status } from '../model/types'
import { addDays, dayOf, span, today } from '../model/when'
import type { Did, Doing } from './doing'
import { bits, clip, flat, jobLine, many, moneySaid, noteLine, on, visitLine } from './lines'
import { shows } from './made'
import { pictures } from './pics'
import { client as clientNamed, found, job as jobOf, jobNamed, jobWords, nameOf, namesOf, people, person, ref, the } from './refs'
import { type Bag, bagOf, box, day, listOf as listSaid, named, need, no, number, oneOf, pence, text, textsOf, yes } from './said'
import { capital, charged, keptOut, SAME, stopped, taken, unless, whenSaid } from './time'

const me = () => useCp.getState().me

// ── who it is for ──

const CODE = /[,\s]*\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})[\s.]*$/i
/** An address and its postcode, each in its own place, however they were put. */
function addressSaid(x: Bag): { address?: string; postcode?: string } {
  let address = box(x, 'address')
  let postcode = box(x, 'postcode')?.toUpperCase()
  const m = address && !postcode ? CODE.exec(address) : null
  if (m) [address, postcode] = [address!.slice(0, m.index), `${m[1]} ${m[2]}`.toUpperCase()]
  return { ...(address === undefined ? {} : { address }), ...(postcode === undefined ? {} : { postcode }) }
}
function clientSaid(x: Bag): Partial<ClientDraft> {
  const out: Partial<ClientDraft> = addressSaid(x)
  for (const k of ['name', 'contact', 'phone', 'phone2', 'email', 'notes'] as const) {
    const v = box(x, k)
    if (v !== undefined) out[k] = v
  }
  const kind = oneOf(x.kind, Object.keys(CLIENT_KIND) as ClientKind[], 'The kind of client')
  return kind ? { ...out, kind } : out
}
const reached = (c: Pick<Client, 'phone' | 'phone2' | 'email' | 'address' | 'postcode'>) => bits(inOneLine(c), c.phone || c.phone2, c.email) || 'with no address or phone number'
/** One who is used again is not put away any more. */
function takeUp(d: Doing, c: Client): ID {
  if (c.archived) d.back(change('clients', c.id, { archived: false }))
  return c.id
}
const letters = (s: string) => plain(s).replace(/[^a-z0-9]+/g, ' ').trim()
const figures = (s: string) => s.replace(/\D/g, '').replace(/^(00)?44(?=\d{10}$)/, '0')
/** One of that name who is there already, however the name was spelt. */
function theSame(all: All, draft: ClientDraft, known = listOf(all, 'jobs')): Client | undefined {
  const clients = listOf(all, 'clients')
  return whoIs(clients.find((c) => letters(c.name) === letters(draft.name))?.name ?? draft.name, draft.postcode, clients, known)
}
/** Who is there already and may well be who is meant, though the name is another: the same phone number, or the same surname at the same postcode. */
function alike(all: All, draft: ClientDraft, how: string): string[] {
  const numbers = [draft.phone, draft.phone2].map(figures).filter((n) => n.length > 8)
  const code = plainCode(draft.postcode)
  const last = letters(draft.name).split(' ').at(-1)
  return listOf(all, 'clients').flatMap((c) => {
    const same = [c.phone, c.phone2].map(figures).some((n) => numbers.includes(n)) ? 'the same phone number' : code && code === plainCode(c.postcode) && letters(c.name).split(' ').at(-1) === last ? 'the same surname and postcode' : ''
    return same ? [`${c.name} (${ref(all, 'clients', c.id)}: ${reached(c)}) is a client already, with ${same}. If that is who is meant, ${how}`] : []
  })
}
/** The same of the new client that a job is said to be for. */
export function mayBe(all: All, x: Bag): string[] {
  const draft = { ...BLANK, ...clientSaid(bagOf(x.new_client)) }
  return draft.name && !theSame(all, draft) ? alike(all, draft, 'give them as client in place of new_client') : []
}
/** Who something is for: somebody who is there already, or somebody new. `said`: what there is to say about that. */
export function whoFor(x: Bag, d: Doing): { client: ClientDraft | ID | undefined; said: string } {
  const all = d.all()
  const fresh = bagOf(x.new_client)
  const isNew = Object.values(fresh).some((v) => text(v) !== undefined)
  if (text(x.client) && isNew) no('Give client for somebody who is there, or new_client for somebody who is not, and not both.')
  if (text(x.client)) return { client: takeUp(d, clientNamed(all, x.client)), said: '' }
  if (!isNew) return { client: undefined, said: '' }
  const draft = { ...BLANK, ...clientSaid(fresh) }
  if (!draft.name) no('new_client needs a name.')
  const is = theSame(all, draft)
  if (is) return { client: takeUp(d, is), said: ` ${is.name} is a client already (${reached(is)}), so it was put to them, and nothing about them was changed.` }
  const same = listOf(all, 'clients').find((c) => letters(c.name) === letters(draft.name))
  return { client: draft, said: same ? ` There is another client called ${same.name} (${reached(same)}): this was put in as somebody else.` : '' }
}

export function client(x: Bag, d: Doing): Did {
  const all = d.all()
  const said = clientSaid(x)
  if (need(oneOf(x.do, ['new', 'change'] as const, 'do'), 'Say what to do.') === 'new') {
    const draft = { ...BLANK, ...said }
    if (!draft.name) no('A client needs a name.')
    const is = theSame(all, draft, [])
    unless(x, is ? [`${is.name} is a client already: ${reached(is)} (${ref(all, 'clients', is.id)}). If that is who is meant, change them in place of this`] : alike(all, draft, 'change them in place of this'))
    const id = add('clients', { ...draft })
    d.back(() => {
      if (!dropClient(id)) throw new Error(`${d.all().clients[id].name} has been left as a client, as there is a job or a certificate for them now.`)
    })
    return { text: `${draft.name} has been put in as a client: ${reached(draft)}.`, did: `Added ${draft.name}`, made: shows('client', { id }) }
  }
  const c = clientNamed(all, x.client ?? x.name)
  // who it is was said by their name, so that is not a new one
  if (!text(x.client)) delete said.name
  const to = onlyChanged(said, c)
  if (!Object.keys(to).length) return { text: SAME }
  if (to.name === '') no('A client needs a name.')
  d.back(change('clients', c.id, to))
  const is = d.all().clients[c.id]
  return { text: `Changed: ${Object.keys(to).map((k) => `${WHAT[k] ?? k}, which was ${c[k as keyof Client] ? `"${flat(String(c[k as keyof Client]), 120)}"` : 'blank'}`).join('; ')}. They are now ${bits(is.name, CLIENT_KIND[is.kind], is.contact && `ask for ${is.contact}`, reached(is))}.`, did: `Changed ${is.name}’s details`, made: shows('client', { id: c.id }) }
}
/** What each box is called when it is said what has been changed. */
const WHAT: Record<string, string> = {
  name: 'name', kind: 'type', contact: 'who to ask for', phone: 'phone number', phone2: 'other phone number', email: 'email', address: 'address', postcode: 'postcode', notes: 'notes',
  number: 'number', title: 'title', about: 'description of the work', access: 'how to get in', site: 'name of the place', contact_phone: 'phone number there', due_on: 'day it is due', urgent: 'urgent', staff: 'who is on it', hours: 'hours expected', client_id: 'client',
}

// ── a job ──

/** One of their own types of job. */
function typeSaid(x: Bag): string | undefined {
  const s = box(x, 'kind')
  if (!s) return s
  const { kinds } = choicesNow()
  return kinds.find((k) => plain(k) === plain(s)) ?? no(`"${s}" is not one of their types of job. There is ${kinds.join(', ')}. Leave it out if none of them fits.`)
}
/** How a job is charged, as it was said. What was not is as it was, or as they usually have it. */
function priceSaid(v: unknown, all: All, was?: Money): Partial<Priced> | undefined {
  const x = bagOf(v)
  const [sum, hourly] = [pence(x.pounds, 'pounds'), pence(x.hourly, 'hourly')]
  const [markup, vat_rate] = [number(x.markup, 'markup'), number(x.vat_rate, 'vat_rate')]
  if (sum !== undefined && hourly !== undefined) no('price is an agreed one in pounds, or one by the hour, and not both.')
  if (sum !== undefined) return sum < 0 ? no('A price is not less than nothing.') : { basis: 'price', quote_pence: sum }
  if (hourly === undefined && markup === undefined && vat_rate === undefined) return undefined
  const had = isHourly(was) ? was : undefined
  if (hourly === undefined && !had) no('markup and vat_rate go with a price by the hour. Give hourly as well.')
  if (hourly !== undefined && hourly <= 0) no('hourly is pounds an hour, and more than nothing.')
  if (markup !== undefined && (markup < 0 || markup > 500)) no('markup is a percentage, such as 20.')
  if (vat_rate !== undefined && ![20, 5, 0].includes(vat_rate)) no('vat_rate is 20, 5 or 0.')
  const usual = had ?? startWith(all)
  return { basis: 'hourly', rate_pence: hourly ?? usual.rate_pence, markup: markup ?? usual.markup, vat_rate: vat_rate ?? usual.vat_rate }
}
const isTaken = (all: All, n: string, but?: ID) => listOf(all, 'jobs').find((j) => j.id !== but && j.number.toUpperCase() === n.toUpperCase())
/** What has been left open, that somebody may miss later on. */
function blanks(all: All, j: Job): string {
  const c = clientOf(j, all.clients)
  const p = placeOf(j, c)
  const m = all.money[j.id]
  const some = [!c && 'who it is for', c && !p.phone && 'a phone number', !p.address && !p.postcode && 'an address', !j.about && 'what the work is', !isHourly(m) && (m?.quote_pence ?? null) === null && 'a price', !j.staff.length && 'who is on it', !nextVisit(listOf(all, 'visits'), j.id) && 'a visit in the calendar'].filter(Boolean)
  return some.length ? ` Not put in yet: ${some.join(', ')}.` : ''
}

function newJob(x: Bag, d: Doing): Did {
  const all = d.all()
  // what is due again: the place, and who it is for, are those of the certificate
  const cert = text(x.cert) ? the(all, x.cert, 'certs', 'certificate') : undefined
  const was = all.jobs[cert?.job_id ?? '']
  const like: Partial<Job> = cert ? renewalJob(cert, was) : {}
  const there = cert && renewals(all).find((r) => r.c.id === cert.id)?.job
  const [title, kind] = [text(x.title) ?? like.title ?? '', typeSaid(x) ?? like.kind ?? '']
  if (!title && !kind) no('A job needs a title, or one of their types.')
  const own = text(x.number)
  const other = own && isTaken(all, own)
  if (other) no(`${own} is the number of another job: ${jobNamed(all, other.id)}. Leave number out, and it gets the next one.`)
  const v = bagOf(x.visit)
  const booked = Object.values(v).some((y) => text(y) !== undefined)
  const going = named(v, 'who') ? people(all, v.who) : []
  const staff = [...new Set([...people(all, x.staff), ...going])]
  const hours = number(x.hours, 'hours')
  if (hours !== undefined && hours < 0) no('hours is how long it is expected to take.')
  const who = going.length ? going : staff
  if (booked && !who.length) no('Say who the visit is for, with who or staff. Nobody can be told of it otherwise.')
  const when = booked ? whenSaid(v, who, { hours: hours ?? null } as Job) : []
  unless(x, [...(there ? [`${jobWords(all, there)} (${STATUS[there.status].name}) is there for that certificate already`] : []), ...taken(all, who, when), ...mayBe(all, x)])
  const price = priceSaid(x.price, all)
  const list = textsOf(x.checklist)
  keptOut(x, price, 'what the work is, how to get in and the checklist', title, text(x.about), text(x.access), ...list)
  const { client, said } = whoFor(x, d)
  const made = makeJob({
    job: {
      ...(own ? { number: own } : {}), title: title || kind, kind, about: [like.about, text(x.about)].filter(Boolean).join('\n'), access: text(x.access) ?? like.access ?? '', due_on: day(x.due, 'due') ?? like.due_on ?? null, urgent: !!yes(x.urgent), staff, hours: hours || null,
      address: like.address ?? '', postcode: like.postcode ?? '', ...addressSaid(x), site: text(x.site) ?? like.site ?? '', contact: text(x.contact) ?? like.contact ?? '', contact_phone: text(x.contact_phone) ?? like.contact_phone ?? '',
    },
    client: client ?? was?.client_id ?? cert?.client_id ?? null, price: { ...UNPRICED, ...price }, checklist: list.length ? list : choicesNow().tasks, visits: when.map((w) => ({ ...w, staff: who })),
  })
  d.back(made.back)
  const po = text(x.po)
  if (po && d.all().money[made.id]) set('money', made.id, { po_number: po })
  else if (po) add('money', { id: made.id, po_number: po })
  const is = () => d.all().jobs[made.id]
  const n = list.length || choicesNow().tasks.length
  return {
    text: () => {
      const now = d.all()
      const visits = (bitsOf(now).visits.get(made.id) ?? []).map((y) => `\n- ${visitLine(now, y, { own: true })}`).join('')
      return `Put in: ${jobLine(now, is())}.${said}${visits ? `\nIn the calendar:${visits}\n` : ''}${n ? ` It has ${many(n, 'item')} on its checklist.` : ''}${blanks(now, is())}`
    },
    did: () => `New job ${is().number}, ${is().title}`,
    made: shows('job', { id: made.id }),
  }
}

/** A job that was done before it was in here: completed from the start, with the hours and the materials that went into it, and invoiced there and then where that is wanted. */
async function doneJob(x: Bag, d: Doing): Promise<Did> {
  const all = d.all()
  const [title, kind, about] = [text(x.title) ?? '', typeSaid(x) ?? '', text(x.about) ?? text(x.done) ?? '']
  if (!title && !kind && !about) no('Say what was done, in about, or what the job is, in title.')
  const on_ = day(x.day, 'day') ?? today()
  if (on_ > today()) no('That day has not come yet. A job that is still to be done is put in with new.')
  const own = text(x.number)
  const other = own && isTaken(all, own)
  if (other) no(`${own} is the number of another job: ${jobNamed(all, other.id)}. Leave number out, and it gets the next one.`)
  const worked_ = listSaid(x.worked).map(bagOf).map((w) => {
    const hours = need(number(w.hours, 'hours'), 'worked needs hours for each: how long they were there.')
    if (hours <= 0 || hours * 60 > LONGEST) no(`hours is how long somebody worked that day, up to ${LONGEST / 60}.`)
    const when = day(w.day, 'day') ?? on_
    if (when > on_) no('Somebody cannot have worked on it after the day that it was finished.')
    return { staff: text(w.who) ? person(all, w.who).id : me().id, on: when, mins: Math.round(hours * 60) }
  })
  const used = listSaid(x.used).map(bagOf).map((m) => {
    const qty = number(m.qty, 'qty') ?? 1
    const each = pence(m.price, 'price')
    if (qty <= 0) no('qty is how many were used.')
    return { name: need(text(m.name), 'Each of the materials needs a name.'), qty, unit: text(m.unit), pence: each ?? null }
  })
  const price = priceSaid(x.price, all)
  // one that is in here already would be charged for twice
  const like = listOf(all, 'jobs').filter((j) => title && plain(j.title) === plain(title) && j.status !== 'cancelled' && dayOf(j.finished_at ?? j.created_at) >= addDays(on_, -30) && (!text(x.client) || j.client_id === clientNamed(all, x.client).id))
  unless(x, [...like.slice(0, 1).map((j) => `${jobWords(all, j)} (${STATUS[j.status].name}) is there already`), ...mayBe(all, x)])
  keptOut(x, price, 'what the work is', title, about)
  const pics = await pictures(d, x.photos)
  const { client, said } = whoFor(x, d)
  const failed: string[] = []
  const done = await makeDone({
    job: { ...(own ? { number: own } : {}), title: title || kind || about.split('\n')[0].slice(0, 80), kind, about: about === title ? '' : about, ...addressSaid(x), site: text(x.site) ?? '', contact: text(x.contact) ?? '', contact_phone: text(x.contact_phone) ?? '' },
    client: client ?? null, price: { ...UNPRICED, ...price }, po_number: text(x.po), on: on_, hours: worked_, materials: used, photos: pics.map((p) => p.blob),
  }, (e) => failed.push(e instanceof Error ? e.message : 'a photo could not be kept'))
  d.back(done.back)
  const bill = yes(x.invoice) ? billNow(done.id) : undefined
  if (bill) d.back(bill.back)
  const is = () => d.all().jobs[done.id]
  return {
    text: () => {
      const now = d.all()
      const m = now.money[done.id]
      const missing_ = [!is().client_id && 'who it was for', !isHourly(m) && (m?.quote_pence ?? null) === null && 'a price', !worked_.length && 'anybody’s hours', !used.length && 'any materials'].filter(Boolean)
      const inv = bill && invoicesAt(now, done.id, payNow().days).find((i) => i.charge === bill.charge)
      return `Put in as completed on ${on(on_)}, with nothing in the calendar: ${jobLine(now, is())}.${said}${missing_.length ? ` Not put in: ${missing_.join(', ')}.` : ''}${failed.length ? ` A photo was not kept: ${failed[0]}.` : ''}${inv ? ` Invoice ${inv.number} is made for it: ${pounds(inv.total)} with any VAT, to be paid by ${on(inv.due)}. It has not been sent: the button under your answer opens the job, and Send invoice is there.` : yes(x.invoice) ? ' It was NOT invoiced, as there is nothing to charge yet: it needs a price, or an hourly rate with hours or materials.' : ''}`
    },
    did: () => `${is().number}, ${is().title}: completed${bill ? ' and invoiced' : ''}`,
    made: shows('job', { id: done.id, tab: bill ? 'money' : undefined }),
  }
}

/** Whether its project in EProject is to say the same: it is there to be changed, and there is something that is different for it. */
function also(all: All, was: Job, is: Job, fresh: boolean): boolean {
  const there = theHost().eproject
  if (!there?.change || !there.jobs().some((p) => p.id === was.eproject)) return false
  return fresh || saysMore(was, isPart(was, listOf(all, 'scenes')) ? { ...was, client_id: is.client_id } : is)
}
function changeJob(x: Bag, d: Doing): Did {
  const all = d.all()
  const j = jobOf(all, x.job)
  if (Object.values(bagOf(x.visit)).some((v) => text(v) !== undefined)) no('A visit is put in the calendar with cp_visit.')
  const to: Partial<Job> = addressSaid(x)
  for (const k of ['title', 'about', 'access', 'site', 'contact', 'contact_phone'] as const) {
    const v = box(x, k)
    if (v !== undefined) to[k] = v
  }
  const kind = typeSaid(x)
  if (kind !== undefined) to.kind = kind
  if (named(x, 'due')) to.due_on = day(x.due, 'due') ?? null
  if (yes(x.urgent) !== undefined) to.urgent = yes(x.urgent)
  if (named(x, 'staff')) to.staff = people(all, x.staff)
  if (named(x, 'hours')) to.hours = number(x.hours, 'hours') || null
  const own = text(x.number)
  const other = own && isTaken(all, own, j.id)
  if (other) no(`${own} is the number of another job: ${jobNamed(all, other.id)}.`)
  if (own) to.number = own
  if (!(to.title ?? j.title) && !(to.kind ?? j.kind)) no('A job needs a title, or one of their types.')
  const m = all.money[j.id]
  const price = priceSaid(x.price, all, m)
  unless(x, mayBe(all, x))
  keptOut(x, price ?? m, 'what the work is and how to get in', to.title, to.about, to.access)
  const { client, said } = whoFor(x, d)
  const draft = client && typeof client === 'object' ? client : undefined
  if (typeof client === 'string') to.client_id = client
  const wrong: string[] = []
  const back = saveJob(j, to, draft, also(all, j, { ...j, ...to }, !!draft), () => wrong.push('its project in EProject could not be changed along with it'))
  if (back) d.back(back)
  const done: string[] = []
  const now = () => d.all().jobs[j.id]
  const was = (k: keyof Job): string => {
    const v = j[k]
    if (k === 'client_id') return j.client_id ? (clientOf(j, all.clients)?.name ?? 'nobody') : 'nobody'
    if (k === 'staff') return j.staff.length ? namesOf(all, j.staff) : 'nobody'
    if (k === 'due_on') return j.due_on ? on(j.due_on) : 'not set'
    return typeof v === 'boolean' ? (v ? 'yes' : 'no') : v ? `"${flat(String(v), 160)}"` : 'blank'
  }
  if (back) done.push(...Object.keys(onlyChanged(now(), j)).filter((k) => k in WHAT).map((k) => `${WHAT[k]}, which was ${was(k as keyof Job)}`))
  if (price && Object.keys(onlyChanged(price, m ?? UNPRICED)).length) {
    const way = reprice(j.id, price)
    if (typeof way === 'string') no(way)
    d.back(way as () => void)
    done.push(`how it is charged, which was ${moneySaid(all, j)}`)
  }
  const po = box(x, 'po')
  if (po !== undefined && po !== (m?.po_number ?? '')) {
    if (d.all().money[j.id]) d.back(change('money', j.id, { po_number: po }))
    else {
      add('money', { id: j.id, po_number: po })
      d.back(() => set('money', j.id, { po_number: '' }))
    }
    done.push('the customer’s order number')
  }
  if (!done.length) return { text: SAME }
  return {
    text: () => `Changed on ${j.number}: ${done.join('; ')}. It is now: ${jobLine(d.all(), now())}.${said}${price ? charged(all, d.all(), j.id) : ''}${wrong.length ? ` But ${wrong[0]}.` : ''}`,
    did: () => `Changed ${now().number}, ${now().title}`, made: shows('job', { id: j.id, tab: price && !back ? 'money' : undefined }),
  }
}

const TO = { unscheduled: 'new', 'in progress': 'going', 'return visit required': 'unfinished', completed: 'finished', archived: 'closed', cancelled: 'cancelled' } as const satisfies Record<string, Status>
/** What is still open on a job that is said to be done. */
function stillOpen(all: All, j: Job): string {
  const tasks = (bitsOf(all).tasks.get(j.id) ?? []).filter((t) => !t.done_at).length
  const scenes = notTicked(listOf(all, 'scenes'), j.id).length
  const next = nextVisit(listOf(all, 'visits'), j.id)
  const at_ = listOf(all, 'times').filter((t) => t.job_id === j.id && !t.ends && t.staff_id !== me().id)
  const some = [tasks > 0 && `${many(tasks, 'item')} of its checklist ${tasks === 1 ? 'is' : 'are'} not ticked`, scenes > 0 && `${many(scenes, 'scene')} ${scenes === 1 ? 'is' : 'are'} not ticked`, next && `there is a visit to it on ${on(dayOf(next.starts))} still`, at_.length > 0 && `${namesOf(all, at_.map((t) => t.staff_id))} ${at_.length === 1 ? 'is' : 'are'} clocked in to it`].filter(Boolean)
  return some.length ? ` Still open: ${some.join(', ')}.` : ''
}
/** How it stands once they have clocked out, which is not always what was said: one with its next visit in the calendar already just goes on. */
function stood(all: All, j: Job, said: Status, more = ''): string {
  const is = all.jobs[j.id].status
  if (is === said) return `${j.number} is now ${STATUS[is].name}${more}.`
  const next = nextVisit(listOf(all, 'visits'), j.id)
  return `What was said is down on ${j.number}. It is ${STATUS[is].name} still${next ? `, as its next visit is in the calendar already: ${visitLine(all, next, { own: true })}` : ''}.`
}
function standJob(x: Bag, d: Doing): Did {
  const all = d.all()
  const j = jobOf(all, x.job)
  const status = TO[need(oneOf(x.status, Object.keys(TO) as (keyof typeof TO)[], 'status'), 'Say how it stands, with status.')]
  const name = STATUS[status].name
  const words = text(x.done) ?? ''
  if (j.status === status && !words) return { text: `${j.number} is ${name} already.` }
  keptOut(x, all.money[j.id], 'its notes', words)
  const shut = (more = ''): Did => ({ text: () => `${j.number} is now ${STATUS[d.all().jobs[j.id].status].name}.${more}`, did: `${j.number} ${status === 'new' ? 'is not scheduled any more' : name.toLowerCase()}`, made: shows('job', { id: j.id }) })
  if (status === 'finished' || status === 'unfinished') {
    const t = onNow(listOf(all, 'times'), me().id)
    const here = t?.job_id === j.id ? t : undefined
    if (here && leftOn(here.starts)) no('They have been clocked in to it since the day before, or for longer than anybody works. Ask when they finished, and stop that first with cp_hours.')
    if (words || here) d.back(wrapUp(j, status, words, here ? stopped(all, here, {}) : {}))
    else d.back(setStatus(j, status).back)
    const now = d.all()
    const told = `${here ? ` That clocked them out, at ${span(worked(now.times[here.id]))}.` : ''}${status === 'finished' ? stillOpen(now, now.jobs[j.id]) : ''}`
    return { text: () => `${stood(d.all(), j, status)}${told}`, did: () => (d.all().jobs[j.id].status === status ? `${j.number} ${name.toLowerCase()}` : `Wrote up ${j.number}`), made: shows('job', { id: j.id }) }
  }
  if (status === 'closed') {
    if (j.status !== 'finished') no(`${j.number} is ${STATUS[j.status].name}, and only a completed job goes to the archive.`)
    unless(x, missing(all, j).map((m) => `${m.words.charAt(0).toLowerCase()}${m.words.slice(1)}`))
    set('jobs', j.id, { status })
    d.back(() => set('jobs', j.id, asItStood(j)))
    return shut(' It is in the Job archive.')
  }
  const visits = status === 'going' ? [] : (bitsOf(all).visits.get(j.id) ?? []).filter((v) => v.starts > new Date().toISOString())
  unless(x, [visits.length > 0 && `${many(visits.length, 'visit')} to it would come out of the calendar: ${visits.map((v) => on(dayOf(v.starts))).join(', ')}`])
  d.back(setStatus(j, status).back)
  return shut(visits.length ? ` ${many(visits.length, 'visit')} came out of the calendar, and whoever was on ${visits.length === 1 ? 'it' : 'them'} has been told.` : '')
}

/** How one of their jobs stands, said by somebody who works for the company. */
function theirs(x: Bag, d: Doing): Did {
  const all = d.all()
  const j = jobOf(all, x.job)
  const status = TO[need(oneOf(x.status, ['in progress', 'return visit required', 'completed'] as const, 'status'), 'Say how it stands, with status.')]
  const words = text(x.done) ?? ''
  if (isPutAway(j)) no(`${j.number} has been ${STATUS[j.status].name.toLowerCase()}, so only their manager can change how it stands.`)
  if (status === 'going') {
    if (j.status === 'going') return { text: `${j.number} is In progress already.` }
    set('jobs', j.id, { status })
    d.back(() => set('jobs', j.id, { status: j.status }))
    return { text: `${j.number} is now In progress. They are not clocked in to it by that: cp_hours start does it.`, did: `${j.number} in progress`, made: shows('job', { id: j.id }) }
  }
  if (status === 'unfinished' && !words) no('Say in done what is left to do, and why: it is what their manager books the next visit by. Ask them, if they have not said.')
  const t = onNow(listOf(all, 'times'), me().id)
  const here = t?.job_id === j.id ? t : undefined
  const is = here && stopped(all, here, x)
  d.back(wrapUp(j, status as 'finished' | 'unfinished', words, is))
  const now = d.all()
  const today_ = listOf(now, 'times').some((y) => y.staff_id === me().id && y.job_id === j.id && dayOf(y.starts) === dayOf(new Date()))
  return {
    text: () => `${stood(d.all(), j, status, ', and their manager has been told')}${here ? ` That clocked them out, at ${span(worked(now.times[here.id]))}${is!.break_mins ? ` with a break of ${is!.break_mins} min` : ''}.` : today_ ? '' : ' They were not clocked in to it today, so no hours are down for it: ask whether they want some put in.'}${status === 'finished' ? stillOpen(now, now.jobs[j.id]) : ''}`,
    did: () => (d.all().jobs[j.id].status !== status ? `Wrote up ${j.number}` : status === 'finished' ? `Completed ${j.number}` : `${j.number} needs a return visit`), made: shows('job', { id: j.id }),
  }
}
export function job(x: Bag, d: Doing): Did | Promise<Did> {
  if (!me().boss) return theirs(x, d)
  const todo = need(oneOf(x.do, ['new', 'already_done', 'change', 'status'] as const, 'do'), 'Say what to do.')
  return todo === 'already_done' ? doneJob(x, d) : todo === 'new' ? newJob(x, d) : todo === 'change' ? changeJob(x, d) : standJob(x, d)
}

// ── what is written up on one ──

const AS: Record<string, FileKind> = { before: 'before', during: 'during', after: 'after', general: 'photo', drawing: 'drawing', safety: 'safety', other: 'other' }
const ofNote = (all: All, x: Bag) => {
  const n = the(all, x.id, 'notes', 'note')
  if (!me().boss && n.by_id !== me().id) no(`${nameOf(all, n.by_id)} wrote that, so it is not theirs to change.`)
  return n
}
export async function note(x: Bag, d: Doing): Promise<Did> {
  const all = d.all()
  const { boss } = me()
  const todo = need(oneOf(x.do, ['add', 'change', 'remove', 'checklist', 'tick', 'untick', 'photos'] as const, 'do'), 'Say what to do.')
  const at = (j: ID | null, tab: string) => shows('job', { id: j, tab })
  if (todo === 'add') {
    const j = jobOf(all, x.job)
    const words = need(text(x.text), 'There is nothing in the note.')
    const hidden = boss && !!yes(x.private)
    if (!hidden) keptOut(x, all.money[j.id], 'its notes, other than one that is private', words)
    const id = add('notes', { job_id: j.id, text: words, hidden })
    d.back(() => del('notes', id))
    return { text: `Kept on ${jobNamed(all, j.id)}: ${noteLine(d.all(), d.all().notes[id])}`, did: `Note on ${j.number}`, made: at(j.id, 'notes') }
  }
  if (todo === 'change') {
    const n = ofNote(all, x)
    const to = onlyChanged({ ...(named(x, 'text') ? { text: need(text(x.text), 'There is nothing in the note: to take it out, remove it.') } : {}), ...(boss && yes(x.private) !== undefined ? { hidden: yes(x.private)! } : {}) }, n)
    if (!Object.keys(to).length) return { text: SAME }
    if (!(to.hidden ?? n.hidden)) keptOut(x, all.money[n.job_id ?? ''], 'its notes, other than one that is private', to.text ?? n.text)
    d.back(change('notes', n.id, to))
    return { text: `Changed. It was: ${clip(n.text, 600)}\nIt is now: ${noteLine(d.all(), d.all().notes[n.id])}`, did: `Changed a note on ${jobNamed(all, n.job_id)}`, made: at(n.job_id, 'notes') }
  }
  if (todo === 'remove') {
    const n = ofNote(all, x)
    del('notes', n.id)
    d.back(() => void add('notes', n))
    return { text: `Taken out: ${noteLine(all, n)}`, did: `Took out a note on ${jobNamed(all, n.job_id)}`, made: at(n.job_id, 'notes') }
  }
  if (todo === 'checklist') {
    const j = jobOf(all, x.job)
    const had = bitsOf(all).tasks.get(j.id) ?? []
    const some = [...new Set(textsOf(x.items))].filter((w) => !had.some((t) => plain(t.text) === plain(w)))
    if (!textsOf(x.items).length) no('Say what goes on it, in items.')
    if (!some.length) return { text: 'All of that is on its checklist already.' }
    keptOut(x, all.money[j.id], 'its checklist', ...some)
    const last = had.reduce((n, t) => Math.max(n, t.sort), 0)
    const ids = some.map((w, i) => add('tasks', { job_id: j.id, text: w, sort: last + 1 + i }))
    d.back(() => ids.forEach((id) => del('tasks', id)))
    return { text: `On the checklist of ${jobNamed(all, j.id)}: ${ids.map((id, i) => `${ref(d.all(), 'tasks', id)} ${some[i]}`).join('; ')}.`, did: `${capital(many(some.length, 'item'))} on the checklist of ${j.number}`, made: at(j.id, 'job') }
  }
  if (todo === 'tick' || todo === 'untick') {
    const is = todo === 'tick'
    const some = [...textsOf(x.ids), ...textsOf(x.id)].map((v) => found(all, v, ['tasks', 'scenes']) ?? no(`There is no item or scene ${v}. Read the job again, and give their references.`))
    if (!some.length) no('Say which, with ids.')
    const to = some.filter((g) => !!(all[g.t as 'tasks' | 'scenes'][g.id].done_at ?? null) !== is)
    if (!to.length) return { text: `${some.length === 1 ? 'That is' : 'Those are'} ${is ? 'ticked' : 'not ticked'} already.` }
    for (const g of to) {
      set(g.t as 'tasks' | 'scenes', g.id, { done_at: is ? new Date().toISOString() : null })
      d.back(() => set(g.t as 'tasks' | 'scenes', g.id, { done_at: is ? null : new Date().toISOString() }))
    }
    const now = d.all()
    const jobs = [...new Set(to.map((g) => all[g.t as 'tasks' | 'scenes'][g.id].job_id))]
    const left = jobs.map((id) => (bitsOf(now).tasks.get(id) ?? []).filter((t) => !t.done_at).length + toDo(listOf(now, 'scenes'), id).length).reduce((a, b) => a + b, 0)
    return { text: `${is ? 'Ticked' : 'Not ticked any more'}: ${to.length}. ${left ? `${many(left, 'is', 'are')} still to do` : 'All of it is done'} on ${jobs.map((id) => jobNamed(now, id)).join(', ')}.`, did: `${is ? 'Ticked off' : 'Put back'} ${many(to.length, 'item')} on ${jobs.map((id) => now.jobs[id]?.number).join(', ')}`, made: at(jobs[0], 'job') }
  }
  const j = jobOf(all, x.job)
  const as = oneOf(x.as, ['before', 'during', 'after', 'general', 'drawing', 'safety', 'other'] as const, 'as') ?? 'general'
  const pics = await pictures(d, x.photos)
  if (!pics.length) no('Say which pictures, with photos: they are numbered in the message that they came with.')
  const ids: ID[] = []
  for (const p of pics) {
    const id = await addFile(p.blob, { job_id: j.id }, AS[as], { caption: text(x.text) ?? p.of.note ?? '', ...(p.of.label ? { name: p.of.label } : {}) })
    ids.push(id)
    d.back(() => del('files', id))
  }
  const what = as === 'drawing' || as === 'safety' || as === 'other' ? 'document' : 'photo'
  return { text: `Kept on ${jobNamed(all, j.id)}: ${many(ids.length, what)}${what === 'photo' ? `, as ${as}` : ', under Documents'}${text(x.text) ? `, with "${flat(text(x.text)!, 200)}"` : ''}.`, did: `${capital(many(ids.length, what))} on ${j.number}`, made: at(j.id, 'photos') }
}
