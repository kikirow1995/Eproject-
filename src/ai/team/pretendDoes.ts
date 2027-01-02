// What the made-up AI (../pretend.ts) knows how to do on the Certiphase side, for somebody in the made-up company. It goes by the words
// that it is asked in, as the one in EProject does (../pretendDoes.ts). What is to be done goes to the section as the real one asks for
// it, so it is really done there, and what stands in the way of it there is in the way of it here. What it says of how things stand is
// read off the company as it is by then. It cannot see what is on a picture, so a receipt comes to the same whatever it is of.

import { jobHere } from '../../certiphase/ai/refs'
import { balanceOf, onNow } from '../../certiphase/data/acts'
import { choicesNow, listOf, useCp } from '../../certiphase/data/store'
import { bitsOf } from '../../certiphase/model/archive'
import { boughtFor, comingIn } from '../../certiphase/model/charge'
import { worked } from '../../certiphase/model/hours'
import { certName, clientOf, dueAgain, goesAhead, nextVisit, placeOf } from '../../certiphase/model/jobs'
import { holidayLeft, offOn } from '../../certiphase/model/leave'
import { pounds } from '../../certiphase/model/money'
import { sceneCalled, toDo } from '../../certiphase/model/scenes'
import type { Day, Job, Staff } from '../../certiphase/model/types'
import { addDays, addMonths, dayOf, full, long, saying, short, span, timesSaid, today, weekday } from '../../certiphase/model/when'
import { dayFor } from '../../certiphase/model/whereabouts'
import { usualVat } from '../../certiphase/ui/income'
import { type Asked, list, say, some, type Steps, upper } from '../pretendDoes'

const cp = () => useCp.getState()
const all = () => cp().all
const me = () => cp().me
type Calls = [name: string, input: Record<string, unknown>][]
/** What the section said, without what each thing goes by between it and an AI, and said to them and not about them. */
const plainly = (words: string) =>
  words
    .replace(/\b[a-z]:[0-9a-f-]{6,}[ ,]*/gi, '')
    .replace(/\. If that is what was meant.*$/s, '')
    .replace(/\b([Tt])hey (are|have)\b/g, (_, t: string, is: string) => `${t === 'T' ? 'Y' : 'y'}ou ${is}`)
    .trim()

// ───────────────────────── what is meant ─────────────────────────

/** The job that they named by its number, the one on their screen, or the one that they are clocked in to. */
function jobSaid(words: string): Job | undefined {
  const said = words.toUpperCase()
  return listOf(all(), 'jobs').find((j) => j.number && said.includes(j.number.toUpperCase())) ?? jobHere(all()) ?? all().jobs[onNow(listOf(all(), 'times'), me().id)?.job_id ?? '']
}
const jobWas = (j: Job) => [j.number, j.title || j.kind].filter(Boolean).join(' ')

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
/** Today, tomorrow, yesterday, or the next day of that name. */
function daySaid(words: string): Day | undefined {
  if (/\btomorrow\b/i.test(words)) return addDays(today(), 1)
  if (/\byesterday\b/i.test(words)) return addDays(today(), -1)
  const n = DAYS.findIndex((d) => new RegExp(`\\b${d}\\b`, 'i').test(words)) + 1
  if (n) return addDays(today(), ((n - weekday(today()) + 6) % 7) + 1)
  return /\b(today|tonight|this (morning|afternoon))\b/i.test(words) ? today() : undefined
}
/** 8 to 4:30, 08:00-16:30, 9am until 1pm. What could be either half of the day is in the working day. */
function fromTo(words: string): { start: string; end: string } | undefined {
  const m = /\b(\d{1,2})(?:[:.](\d\d))?\s*(am|pm)?\s*(?:to|till?|until|-|–)\s*(\d{1,2})(?:[:.](\d\d))?\s*(am|pm)?\b/i.exec(words)
  if (!m) return undefined
  const hour = (h: string, half: string | undefined, over: number) => {
    const n = Number(h) % 24
    return half ? (n % 12) + (half.toLowerCase() === 'pm' ? 12 : 0) : n <= over && n < 12 ? n + 12 : n
  }
  const [a, b] = [hour(m[1], m[3], 5), 0]
  const z = hour(m[4], m[6], a || b)
  const at = (h: number, min = '00') => `${String(h).padStart(2, '0')}:${min}`
  return { start: at(a, m[2]), end: at(z, m[5]) }
}
const breakSaid = (words: string): number | undefined =>
  /\bhalf an? ?hour\b/i.test(words) ? 30 : /\b(an|one|1) hour.{0,12}\b(lunch|break)\b/i.test(words) ? 60 : /\b(no|without a) (break|lunch)\b/i.test(words) ? 0 : Number(/\b(\d{1,3}) ?min/i.exec(words)?.[1] ?? NaN) || undefined
/** When a visit is: the times that they gave, or the part of the day. */
const partSaid = (words: string) => fromTo(words) ?? (/\bmorning\b/i.test(words) ? { start: '08:00', end: '12:00' } : /\bafternoon\b/i.test(words) ? { start: '13:00', end: '16:30' } : {})
/** What comes after a colon, or after the words that ask for it. */
const restOf = (words: string, of: RegExp): string => upper((/:\s*(.+)$/s.exec(words)?.[1] ?? words.replace(of, '')).trim())
const firstName = (name: string) => name.split(' ')[0]
/** Today, tomorrow, or on Monday. */
const onDay = (d: Day) => saying(d).replace(/^(?!today|tomorrow|yesterday)/, 'on ')
const WHICH = 'Open the job first, or give me its number.'

// ───────────────────────── one thing done ─────────────────────────

/** What is done if they say so, where something was in the way of it. */
let later: (() => Steps) | undefined
/** Something is done by the section, and then there is this to say of it. Where it is not done they are told why. */
function* act(calls: Calls, done: () => ReturnType<typeof say>): Steps {
  const got = yield { calls }
  const no = got.find((r) => r.wrong)
  if (!no) return void (yield done())
  const why = no.text.replace(/^NOT done[.:]?\s*/, '')
  const way = /^Something is in the way of it: (.+?)\. Tell them, and send it again/s.exec(why)?.[1]
  if (!way) return void (yield say(`That did not go in. ${plainly(why)}`))
  later = () => act(calls.map(([name, x]) => [name, { ...x, anyway: true }]), done)
  yield say(`I have not done it yet, as something is in the way. ${upper(plainly(way))}.`, 'Say “do it anyway” and I will.')
}
function* only(words: string): Steps {
  yield say(words)
}

// ───────────────────────── what there is to know ─────────────────────────

/** What somebody is on, on one day. */
const visitsOf = (s: Staff, d: Day): string[] =>
  dayFor(all(), s.id, d)
    .filter((v) => goesAhead(v, all().jobs))
    .map((v) => {
      const j = all().jobs[v.job_id ?? '']
      const c = clientOf(j, all().clients)
      return `${v.all_day ? 'all day' : timesSaid(v, d)}, ${j ? [`**${j.number}** ${j.title || j.kind}`, c?.name].filter(Boolean).join(', ') : v.title || 'an entry of their own'}`
    })
function* whatIsOn(words: string): Steps {
  const d = daySaid(words) ?? addDays(today(), /\bnext\b/i.test(words) ? 1 : 0)
  yield { calls: [['cp_read', { what: 'calendar', from: d, to: d }]] }
  const off = (s: Staff) => offOn(listOf(all(), 'leave'), d).some((l) => l.staff_id === s.id)
  if (!me().boss) {
    const own = visitsOf(all().staff[me().id], d)
    return void (yield off(all().staff[me().id]) ? say(`You are off ${onDay(d)}.`) : own.length ? say(`In your calendar ${onDay(d)}:`, list(own)) : say(`There is nothing in your calendar ${onDay(d)}.`))
  }
  const people = listOf(all(), 'staff').filter((s) => s.active)
  const free = people.filter((s) => !off(s) && !visitsOf(s, d).length && (all().people[s.id]?.days ?? []).includes(weekday(d)))
  const on = people.filter((s) => visitsOf(s, d).length)
  yield say(on.length ? `${long(d)}:` : `Nothing is in the calendar on ${long(d)}.`, list(on.map((s) => `**${s.name}**: ${visitsOf(s, d).join('; ')}`)), list(people.filter(off).map((s) => `${s.name} is off`)), free.length ? `Nothing on: ${free.map((s) => s.name).join(', ')}.` : people.some((s) => (all().people[s.id]?.days ?? []).includes(weekday(d))) ? 'Nobody is free.' : on.length ? 'Nobody else works that day.' : 'Nobody works that day.')
}

function* whatIsLeft(j: Job): Steps {
  yield { calls: [['cp_read', { what: 'job', of: j.number }]] }
  const now = all().jobs[j.id]
  const bits = bitsOf(all())
  const list_ = (bits.tasks.get(j.id) ?? []).filter((t) => !t.done_at)
  const scenes = toDo(Object.values(all().scenes), j.id)
  const next = nextVisit(listOf(all(), 'visits'), j.id)
  const left = [...list_.map((t) => t.text), ...scenes.map((s, i) => sceneCalled(s, i + 1))]
  const times = bits.times.get(j.id) ?? []
  const bought = boughtFor(all(), j.id).counted.reduce((n, x) => n + x.cost, 0)
  const cost = me().boss && `So far there ${times.length ? `are ${span(times.reduce((n, t) => n + worked(t), 0))} of hours on it` : 'are no hours on it'} and ${bought ? `${pounds(bought)} of materials and receipts` : 'nothing bought for it'}.`
  yield say(`**${now.number}** ${now.title || now.kind}${now.about ? `: ${now.about}` : '.'}`, left.length ? `Still to do:\n${some(left, 8)}` : 'Everything on its list is ticked.', next ? `The next visit is ${onDay(dayOf(next.starts))}, ${next.all_day ? 'all day' : timesSaid(next)}.` : 'There is no visit to come.', cost)
}

function* whatIsOwed(): Steps {
  yield { calls: [['cp_read', { what: 'money' }]] }
  const { at, sum } = comingIn(all(), usualVat())
  const lines = (x: { job: string; pence: number }[]) => some(x.map((y) => `**${all().jobs[y.job].number}** ${clientOf(all().jobs[y.job], all().clients)?.name ?? ''}, ${pounds(y.pence)}`), 5)
  yield say(at.owed.length ? `You are owed ${pounds(sum.owed.pence)}:\n${lines(at.owed)}` : 'Nobody owes you anything.', at.ready.length ? `Completed and still to be invoiced, ${pounds(sum.ready.pence)}:\n${lines(at.ready)}` : 'Everything that is completed has been invoiced.', 'It is under Expected income on the **Dashboard**.')
}

function* runningOut(): Steps {
  const to = addMonths(today(), 2)
  yield { calls: [['cp_read', { what: 'certificates', from: today(), to }]] }
  const certs = dueAgain(listOf(all(), 'certs'), all().jobs).filter((c) => c.next_on! >= today() && c.next_on! <= to).sort((a, b) => (a.next_on! < b.next_on! ? -1 : 1))
  const who = (c: (typeof certs)[number]) => (c.job_id ? clientOf(all().jobs[c.job_id], all().clients) : all().clients[c.client_id ?? ''])?.name
  const line = (c: (typeof certs)[number]) => [certName(c), who(c), full(c.next_on!)].filter(Boolean).join(', ')
  const after = dueAgain(listOf(all(), 'certs'), all().jobs).filter((c) => c.next_on! > to).sort((a, b) => (a.next_on! < b.next_on! ? -1 : 1))[0]
  yield certs.length ? say(`Due again by ${full(to)}:`, some(certs.map(line), 8)) : say(`None of them is due again before ${full(to)}.`, after && `The next one is ${line(after)}.`)
}

function* holidayOf(): Steps {
  yield { calls: [['cp_read', { what: 'leave', who: 'me' }]] }
  const b = balanceOf(me().id)
  yield say(`You have ${holidayLeft(b.left).replace(/^No/, 'no')} this year.`, b.asked ? 'That is without what you have asked for and not been answered on.' : '', 'It is all on the **Leave** page.')
}

/** What is said to whoever a job is for. It is only written: nothing goes to anybody from here. */
function* toClient(j: Job): Steps {
  yield { calls: [['cp_read', { what: 'job', of: j.number }]] }
  const c = clientOf(j, all().clients)
  const next = nextVisit(listOf(all(), 'visits'), j.id)
  if (!next) return void (yield say(`There is no visit to ${j.number} in the calendar yet, so there is no day to tell them.`))
  const { company } = choicesNow()
  yield say('Here is one to copy:', `> Hello ${placeOf(j, c).contact || c?.name || ''}, it is ${company.name || 'us'} about ${(j.title || j.kind).toLowerCase()}. We will be with you on ${long(dayOf(next.starts))}${next.all_day ? '' : `, from ${timesSaid(next).slice(0, 5)}`}. If that does not suit, just reply to this.`, 'I have not sent it: nothing goes to a client from here.')
}

// ───────────────────────── what there is to put in ─────────────────────────

const newest = <T extends { created_at: string }>(rows: T[]): T | undefined => rows.reduce<T | undefined>((a, b) => (!a || b.created_at >= a.created_at ? b : a), undefined)
const mine = () => listOf(all(), 'times').filter((t) => t.staff_id === me().id)

function addHours(words: string): Steps {
  const j = jobSaid(words)
  // hours are for a day that has been: on a Monday, "for Friday" is the one before
  const named = daySaid(words) ?? today()
  const day = named > today() && !/\btomorrow\b/i.test(words) ? addDays(named, -7) : named
  const times = fromTo(words)
  const hours = Number(/\b(\d+(?:\.\d+)?)\s*(?:h|hrs?|hours?)\b/i.exec(words)?.[1] ?? 0)
  const break_mins = breakSaid(words)
  return act([['cp_hours', { do: 'add', day, ...(j ? { job: j.number } : { kind: 'yard' }), ...(times ?? { hours: hours || 2 }), ...(break_mins === undefined ? {} : { break_mins }) }]], () => {
    const t = newest(mine())
    return say(t ? `I have put down ${span(worked(t))} for ${saying(dayOf(t.starts))}: ${timesSaid({ starts: t.starts, ends: t.ends! })}${t.break_mins ? ` less ${span(t.break_mins / 60)} for a break` : ''}, ${t.job_id ? `on ${jobWas(all().jobs[t.job_id])}` : 'as time in the yard or office'}.` : 'The hours are in.', me().boss ? 'It is under **Timesheets**.' : 'It is on your **Timesheet**.')
  })
}
/** They were put down wrongly on a job that is over: the entry is changed, and nothing is added beside it. */
function* hoursWere(words: string): Steps {
  const n = Number(/\b(\d+(?:\.\d+)?)\s*(?:h|hrs?|hours?)\b/i.exec(words)?.[1] ?? 0)
  const named = listOf(all(), 'jobs').find((j) => j.number && words.toUpperCase().includes(j.number.toUpperCase()))
  const of = (j: Job) => (bitsOf(all()).times.get(j.id) ?? []).filter((t) => t.ends)
  const done = listOf(all(), 'jobs').filter((j) => j.status === 'finished' && of(j).length).sort((a, b) => ((a.finished_at ?? '') < (b.finished_at ?? '') ? 1 : -1))
  const j = named ?? jobHere(all()) ?? done.find((x) => of(x).some((t) => t.staff_id === me().id)) ?? done[0]
  const t = j && (of(j).filter((x) => x.staff_id === me().id).at(-1) ?? of(j).at(-1))
  if (!j || !t || !n) return void (yield say('There are no hours on a completed job for me to put right.'))
  const who = t.staff_id === me().id ? 'your hours' : `the hours of ${all().staff[t.staff_id]?.name}`
  yield* act([['cp_read', { what: 'job', of: j.number }], ['cp_hours', { do: 'change', id: `h:${t.id}`, hours: n }]], () => say(`I have changed ${who} on ${jobWas(j)} on ${short(dayOf(t.starts))} from ${span(worked(t))} to ${span(worked(all().times[t.id]))}. It is the same entry, so nothing is counted twice.`, !!all().money[j.id]?.invoiced_on && 'Its invoice stays as it was.'))
}

function askOff(words: string): Steps {
  const from = daySaid(words)
  if (!from) return only('Which day? Write: ask for Friday off.')
  return act([['cp_leave', me().boss ? { do: 'add', who: 'me', kind: 'holiday', from, to: from } : { do: 'ask', kind: 'holiday', from, to: from }]], () => say(me().boss ? `You are down as off on ${long(from)}.` : `I have asked for ${long(from)} off as holiday. You are told once it has been answered.`, 'It is on the **Leave** page.'))
}

function* receipt(words: string, pics: number): Steps {
  if (!pics) return void (yield say('Send me a picture of it: press the plus under the box, then Receipt, and then the arrow.'))
  const j = jobSaid(words)
  const own = !me().boss && !/\b(company|card|account)\b/i.test(words)
  yield* act([['cp_cost', { do: 'add', what: 'receipt', job: j?.number ?? 'none', supplier: 'Northside Electrical', day: today(), total: 24.6, vat: 4.1, paid: own ? 'own' : 'card', photos: ['all'] }]], () =>
    say(`I have filed it${j ? ` on ${jobWas(j)}` : ''} as £24.60 from Northside Electrical, ${own ? 'paid with your own money, so it is waiting for approval' : 'paid by card'}.`, 'I am made up, so I cannot read what is on it: it comes to that whatever it is a picture of. The real one reads it.'),
  )
}
function photos(words: string): Steps {
  const j = jobSaid(words)
  if (!j) return only(`Which job are they of? ${WHICH}`)
  const as = /\bbefore\b/i.test(words) ? 'before' : /\bafter\b/i.test(words) ? 'after' : 'during'
  return act([['cp_note', { do: 'photos', job: j.number, photos: ['all'], as }]], () => say(`They are on ${jobWas(j)}, under **Photos**, as taken ${as} the work.`))
}
const NOTE = /^.*?\b(?:note|write down)\b(?:\s+(?:on|for) (?:this|the|my) job)?(?:\s*(?:that|saying|to say))?\s*/i
function note(words: string): Steps {
  const j = jobSaid(words)
  const text = restOf(words, NOTE)
  if (!j) return only(`Which job is it about? ${WHICH}`)
  if (text.length < 3) return only(`What is it to say? Write: note: and then the words. It goes on ${jobWas(j)}.`)
  return act([['cp_note', { do: 'add', job: j.number, text }]], () => say(`It is on ${jobWas(j)}, under **Notes**${me().boss ? '' : ', and whoever runs the company has been told'}.`))
}
/** "3 double sockets and 10 m of 2.5 mm cable" */
function used(words: string): Steps {
  const j = jobSaid(words)
  const from = restOf(words, /^.*?\b(?:used|put in|materials?)\b\s*/i)
  const items = from
    .split(/,|\band\b/i)
    .map((x) => /^\s*(\d+(?:\.\d+)?|an?)\s*(m|metres?)?\b\s*(?:of\s+)?(.+?)[\s.]*$/i.exec(x))
    .flatMap((m) => (m ? [{ name: upper(m[3]), qty: Number(m[1]) || 1, unit: m[2] ? 'm' : 'each', state: 'used' }] : []))
  if (!j) return only(`Which job was it for? ${WHICH}`)
  if (!items.length) return only('What was it, and how many? Write: used 3 double sockets and 10 m of 2.5 mm cable.')
  return act([['cp_cost', { do: 'add', what: 'materials', job: j.number, items }]], () => say(`Put down on ${jobWas(j)}:`, list(items.map((x) => `${x.qty}${x.unit === 'm' ? ' m' : ''} ${x.name}`)), 'They are under **Materials**, with no price on them yet.'))
}

const NOT_THEIRS = (what: string) => only(`Only whoever runs the company can ${what}. I can write it as a note on a job, and they are told of it.`)
function visit(words: string): Steps {
  const day = daySaid(words)
  if (!day) return only('Which day? Write: book another visit for Thursday morning.')
  if (!me().boss) {
    if (/\b(job|visit)\b/i.test(words)) return NOT_THEIRS('book a visit to a job')
    const title = restOf(words, /^.*?\b(?:book|put|add)\b\s*(?:in\b)?\s*/i).replace(/\b(on|for)?\s*(today|tomorrow|(mon|tues|wednes|thurs|fri|satur|sun)day)\b.*$/i, '').replace(/\s*\b(in|into|on|to) (the|my) calendar\b/i, '').trim()
    return act([['cp_visit', { do: 'add', title: title || 'Not available', day, ...partSaid(words) }]], () => say(`It is in your calendar for ${long(day)}.`))
  }
  const j = jobSaid(words)
  if (!j) return only(`Which job is it to? ${WHICH}`)
  const sam = listOf(all(), 'staff').find((s) => s.active && !s.boss)
  const who = all().jobs[j.id].staff.length ? undefined : sam && [sam.name]
  return act([['cp_visit', { do: 'add', job: j.number, day, ...partSaid(words), ...(who ? { who } : {}) }]], () => {
    const v = newest(bitsOf(all()).visits.get(j.id) ?? [])
    return say(`Booked: ${jobWas(j)} on ${long(day)}${v && !v.all_day ? `, ${timesSaid(v)}` : ''}, for ${(v?.staff ?? []).map((id) => all().staff[id]?.name).join(' and ')}. They have been told.`)
  })
}
function newJob(words: string): Steps {
  const day = daySaid(words)
  const sam = listOf(all(), 'staff').find((s) => s.active && !s.boss)
  const visit_ = day && { day, start: '08:00', end: '12:00', ...partSaid(words) }
  return act([['cp_job', { do: 'new', title: 'Extra sockets in the kitchen', about: 'Two double sockets over the worktop, and one by the back door.', new_client: { name: 'Mrs H. Lind', kind: 'home', phone: '01632 960 714', address: '27 Made Up Lane\nWestbury', postcode: 'BA13 9ZZ' }, staff: sam ? [sam.name] : [], ...(visit_ ? { visit: visit_ } : {}) }]], () => {
    const j = newest(listOf(all(), 'jobs'))
    return say(`**${j?.number}** is in: ${j?.title}, for ${clientOf(j, all().clients)?.name}${day ? `, and ${firstName(sam?.name ?? '')} is booked for ${long(day)}` : ''}.`, 'You did not say who it is for or what it is, and I am made up, so I made those up as well. The real one puts in what you tell it, and asks for what is missing.')
  })
}
function price(words: string): Steps {
  const j = jobSaid(words)
  const sum = Number(/£\s*([\d,]+(?:\.\d\d)?)/.exec(words)?.[1].replace(/,/g, '') ?? NaN)
  const invoice = /\binvoiced?\b/i.test(words)
  if (!j) return only(`Which job is it for? ${WHICH}`)
  if (!invoice && !sum) return only('How much is it? Write: put the price at £450.')
  const calls: Calls = []
  if (sum) calls.push(['cp_job', { do: 'change', job: j.number, price: { pounds: sum } }])
  if (invoice) calls.push(['cp_money', { do: 'invoice', job: j.number, day: daySaid(words) ?? today() }])
  return act(calls, () => {
    const m = all().money[j.id]
    return say([sum && `The price of ${jobWas(j)} is ${pounds(Math.round(sum * 100))} before VAT`, invoice && `it is down as invoiced ${saying(daySaid(words) ?? today())}${m?.invoice_number ? `, number ${m.invoice_number}` : ''}`].filter(Boolean).map((x, i) => (i ? x : upper(String(x)))).join(', and ') + '.', 'It is under **Financials**.')
  })
}
/** Who something is for: a client who is there, where one is named, or else somebody made up. */
function forWho(words: string): Record<string, unknown> {
  const c = listOf(all(), 'clients').find((x) => words.toLowerCase().includes((x.name.split(' ').at(-1) ?? x.name).toLowerCase()))
  return c ? { client: c.name } : { new_client: { name: 'Mrs H. Lind', kind: 'home', phone: '01632 960 714', address: '27 Made Up Lane\nWestbury', postcode: 'BA13 9ZZ' } }
}
const poundsSaid = (words: string): number | undefined => Number(/£\s*([\d,]+(?:\.\d\d)?)/.exec(words)?.[1].replace(/,/g, '') ?? NaN) || undefined
function quote(words: string): Steps {
  const title = upper(words.replace(/^.*?\bquote\b\s*/i, '').replace(/£\s*[\d,.]+/, '').replace(/^(for|to)\s+(a new client|(mrs?|ms|miss|dr)\.?\s+(\w\.\s*)?\w+|\w+)[,:\s]*/i, '').replace(/^(for|at|to)\s+/i, '').replace(/\s+(for|at)\s*$/i, '').replace(/[\s.,]+$/, '').trim()) || 'Garden lights'
  return act([['cp_quote', { do: 'new', title, ...forWho(words), lines: [{ words: title, pounds: poundsSaid(words) ?? 450 }] }]], () => {
    const q = newest(listOf(all(), 'quotes'))
    return say(`Quote **${q?.number}** is made: ${q?.title}, for ${all().clients[q?.client_id ?? '']?.name}, at ${pounds(q?.lines.reduce((n, l) => n + l.pence * l.qty, 0) ?? 0)} before VAT.`, 'It has not been sent. Open it to look it over and press **Send**.')
  })
}
function alreadyDone(words: string): Steps {
  const sum = poundsSaid(words)
  return act([['cp_job', { do: 'already_done', title: 'Shower circuit', about: 'New supply from the board, and a pull switch.', ...forWho(words), day: today(), worked: [{ hours: 4 }], price: { pounds: sum ?? 380 }, invoice: true, anyway: true }]], () => {
    const j = newest(listOf(all(), 'jobs'))
    return say(`**${j?.number}** is in as completed, for ${clientOf(j, all().clients)?.name}, and its invoice is made.`, 'I am made up, so I made up what was done and for how long. The real one puts in what you tell it. Open the job and press **Send invoice** to send it.')
  })
}
function remind(words: string): Steps {
  const title = restOf(words, /^.*?\b(?:remind me|task)\b\s*(?:to|for me to)?\s*/i).replace(/\s+(on |by )?(today|tomorrow|(mon|tues|wednes|thurs|fri|satur|sun)day)\b.*$/i, '')
  const day = daySaid(words) ?? addDays(today(), 1)
  return act([['cp_task', { do: 'new', title, who: ['me'], day }]], () => say(`It is under **Tasks** for ${saying(day)}. Nobody else can see it, unless you share it.`))
}

function* undo(): Steps {
  const [r] = yield { calls: [['cp_undo', {}]] }
  yield say(!r?.wrong ? `${r?.did || 'That has been taken back'}.` : /^There is nothing/.test(r.text) ? 'There is nothing here for me to take back.' : plainly(r.text))
}
function* show(words: string): Steps {
  const page = words.replace(/^.*?\b(?:open|show me|go to|take me to)\b\s*(?:the |my )?/i, '').replace(/\b(page|please)\b/gi, '').trim()
  const [r] = yield { calls: [['cp_open', { page }]] }
  yield say(r?.wrong ? plainly(r.text) : 'It is on your screen.')
}
function* find(words: string): Steps {
  const what = words.replace(/^.*?\b(?:find|look for|search for|where is|who is)\b\s*(?:the |my )?/i, '').replace(/[?.]/g, '').trim()
  const [r] = yield { calls: [['cp_find', { words: what }]] }
  const jobs = listOf(all(), 'jobs').filter((j) => r?.text.includes(j.number))
  yield jobs.length ? say(`Jobs with “${what}” in them:`, some(jobs.map((j) => `**${j.number}** ${[j.title || j.kind, clientOf(j, all().clients)?.name].filter(Boolean).join(', ')}`), 6)) : say(`I could not find a job with “${what}” in it.`)
}

const knows = (boss: boolean) =>
  say(
    'I am made up, so that this can be tried without paying for it, and I only know a few things. What I do is really done here. Try one of these:',
    list(boss ? ['what is on tomorrow, and who is free?', 'what are we owed?', 'put in a job for a new client on Thursday morning', 'write a quote for Mrs Patel: garden lights, £450', 'I have already done a job for a new client, £380, invoice it', 'I worked 6 hours on my last job, not 10', 'remind me to order the boards on Monday', 'open the calendar', 'undo that'] : ['what am I on tomorrow?', 'put down 8 to 4:30 for today, with half an hour for lunch', 'note: the customer would like a call first', 'used 3 double sockets and 10 m of 2.5 mm cable', 'remind me to restock the van on Monday', 'ask for Friday off', 'undo that']),
    'With a job open I can say what is left to do on it, and put things on it.',
  )

/** What it does about what has been said to it, and what it says. */
export function teamAnswer({ words, pics, role }: Asked): Steps {
  const boss = role === 'creator'
  const is = (r: RegExp) => r.test(words)
  const go = later
  later = undefined
  if (go && is(/\b(anyway|go ahead|do it|yes|all the same)\b/i)) return go()
  if (is(/\bundo\b|\b(take|put) (that|it|them|all of it) back\b/i)) return undo()
  if (pics ? is(/\b(receipt|invoice|bought|paid|cost|expense)\b/i) || !words.trim() : is(/\breceipt\b/i)) return receipt(words, pics)
  if (pics) return photos(words)
  const job = jobSaid(words)
  if (is(/\bworked?\b.*\bnot\b|\bhours?\b.*\b(wrong|should (be|have been))\b/i)) return hoursWere(words)
  if (is(/\bhow (much|many)\b.*\b(holiday|leave)\b|\b(holiday|leave)\b.*\bleft\b/i)) return holidayOf()
  if (is(/\bcertificates?\b.*\b(run|runs|due|expire)|\b(run|runs|due|expire)\b.*\bcertificates?\b/i)) return runningOut()
  if (is(/\balready (done|finished|completed)\b/i)) return boss ? alreadyDone(words) : NOT_THEIRS('put in a job')
  if (is(/\bquote\b/i)) return boss ? quote(words) : NOT_THEIRS('write a quote')
  if (is(/\bprice\b|\bmark\b.*\binvoiced\b/i)) return boss ? price(words) : NOT_THEIRS('put a price on a job')
  if (is(/\bowed?\b|\bto invoice\b/i)) return boss ? whatIsOwed() : NOT_THEIRS('see what is owed')
  if (is(/\b(text|message|email|letter)\b.*\b(client|customer|them)\b/i)) return job ? toClient(job) : only(`Which job is it about? ${WHICH}`)
  if (!job && is(/\bthis job\b/i)) return only(`Which job is that? ${WHICH}`)
  if (is(/\b(new|another|a) job\b/i) && !is(/\bwhat\b/i)) return boss ? newJob(words) : NOT_THEIRS('put in a job')
  if (is(/\bremind\b|\btask\b/i)) return remind(words)
  if (is(/\b(ask|request|want|need|have|book|take)\b.*\b(off|leave|holiday)\b/i)) return askOff(words)
  if (is(/\bnote\b|\bwrite down\b/i)) return note(words)
  if (is(/\b(what|who)\b.*\b(on|free)\b/i) && !(job && is(/\bjob\b/i))) return whatIsOn(words)
  if (is(/\bused?\b|\bmaterials?\b/i)) return used(words)
  if (is(/\b(put down|log|add|worked|did)\b/i) && (fromTo(words) || is(/\d\s*(h|hrs?|hours?)\b/i))) return addHours(words)
  if (is(/\b(book|schedule|visit|calendar)\b/i) && daySaid(words)) return visit(words)
  if (job && is(/\b(to do|to be done|left|still|checklist|this job)\b/i)) return whatIsLeft(job)
  if (is(/\b(open|show me|go to|take me to)\b/i)) return show(words)
  if (is(/\b(find|look for|search for|where is|who is)\b/i)) return find(words)
  return (function* () {
    yield knows(boss)
  })()
}
