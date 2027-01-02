// What is said to a customer, ready to be sent or to be changed first. Nothing is sent by the app itself: the words are handed to
// whatever the phone or the computer sends its messages with.

import { bankLines, type Invoice } from './invoice'
import { certName, isDone, isLive, midway, oneLine, placeOf } from './jobs'
import { penceSaid } from './money'
import type { Cert, Choices, Client, Day, Job, Paying, Quote, Visit } from './types'
import { dayOf, full, long, timeOf, today } from './when'

export type Message = 'booked' | 'moved' | 'coming' | 'late' | 'done' | 'quote' | 'invoice' | 'remind' | 'paid' | 'retest' | 'own'
/** What each goes by in the list. */
export const MESSAGE: Record<Message, string> = {
  booked: 'Appointment confirmed', moved: 'Appointment changed', coming: 'On my way', late: 'Running late', done: 'Work completed',
  quote: 'Quote', invoice: 'Invoice', remind: 'Payment reminder', paid: 'Payment received', retest: 'Retest due', own: 'Blank message',
}
/** The ones that say when somebody will be there. */
export const TIMED: readonly Message[] = ['coming', 'late']
export const IN_MINUTES = [10, 20, 30, 45, 60]

// ── who it goes to ──

export interface Person {
  /** Whoever is where the work is, or whoever it is for. */
  who: 'site' | 'client'
  name: string
  /** What to call them: nothing for a company with nobody named. */
  hello: string
  phone: string
  email: string
}
/** Everybody that there is to write to about a job: whoever is at the site first, where that is not the client. */
export function peopleOf(j: Pick<Job, 'site' | 'address' | 'postcode' | 'contact' | 'contact_phone'> | undefined, c: Client | undefined): Person[] {
  const client: Person | undefined = c && { who: 'client', name: c.name, hello: c.contact || (c.kind === 'home' ? c.name : ''), phone: c.phone || c.phone2, email: c.email }
  const p = j && placeOf(j, c)
  const site: Person | undefined = j && (j.contact || j.contact_phone) ? { who: 'site', name: j.contact || p!.contact, hello: j.contact || (client?.hello ?? ''), phone: p!.phone, email: '' } : undefined
  // the same person, put down for both
  if (site && client && site.phone === client.phone && (site.name === client.name || site.name === client.hello)) return [client]
  return [site, client].filter((x) => x !== undefined)
}
/** Money is for whoever pays. Everything else is for whoever is there. */
export const goesTo = (m: Message, people: readonly Person[]): Person | undefined => (m === 'quote' || m === 'invoice' || m === 'remind' || m === 'paid' || m === 'retest' ? (people.find((p) => p.who === 'client') ?? people[0]) : (people.find((p) => p.phone) ?? people[0]))

// ── what it says ──

export interface About {
  company: Choices['company']
  /** Whoever is writing. */
  me: string
  to?: Person
  job?: Job
  client?: Client
  visit?: Pick<Visit, 'starts' | 'all_day'>
  /** How long until they are there. */
  mins?: number
  now?: number
  invoice?: Invoice
  /** What has just been paid. Nothing: all that has been. */
  paid?: number
  pay?: Paying
  cert?: Pick<Cert, 'kind' | 'number' | 'next_on'>
  quote?: Pick<Quote, 'number' | 'title' | 'until_on'> & { job_no?: string; total: number; vat: number }
}
/** The time in so many minutes, to the nearest five. */
export const timeIn = (mins: number, now = Date.now()): string => timeOf(new Date(Math.round((now + mins * 60000) / 300000) * 300000))
const at = (v: Pick<Visit, 'starts' | 'all_day'>): string => `${long(dayOf(v.starts))}${v.all_day ? '' : ` at ${timeOf(v.starts)}`}`
/** Where the work is, in a few words: the name of the place or the first line of its address. */
const place = (x: About): string => {
  if (!x.job) return x.client ? oneLine(x.client).split(',')[0] : ''
  return x.job.site || oneLine(placeOf(x.job, x.client)).split(',')[0]
}
const bankSaid = (x: About): string => {
  const pay = x.pay
  if (!pay?.account.trim()) return ''
  const bank = Object.fromEntries(bankLines(pay))
  return ` To pay by bank transfer: ${[bank['Account name'], bank['Sort code'] && `sort code ${bank['Sort code']}`, `account number ${bank['Account number']}`, x.invoice && `reference ${x.invoice.number}`].filter(Boolean).join(', ')}.`
}

/** The words of it, and what an email of it is headed. */
export function wordsFor(m: Message, x: About): { subject: string; words: string } {
  const co = x.company.name
  const hello = `Hello${x.to?.hello ? ` ${x.to.hello}` : ''}, `
  const number = x.job?.number ?? ''
  const ask = x.company.phone ? ` If you have any questions, please call ${x.company.phone}.` : ''
  const from = co ? ` from ${co}` : ''
  const withUs = co ? ` with ${co}` : ''
  const mine = `this is ${x.me.split(' ')[0]}${from}.`
  const soon = timeIn(x.mins ?? 20, x.now)
  const i = x.invoice
  const late = !!i && i.due < dayOf(new Date(x.now ?? Date.now()))
  const due = !i ? '' : late ? `was due on ${full(i.due)}` : `is due by ${full(i.due)}`
  const about = (s: string) => [s, number].filter(Boolean).join(': ')
  switch (m) {
    case 'booked':
      return { subject: about(MESSAGE.booked), words: `${hello}your ${x.visit ? 'appointment' : 'job'}${withUs} is ${x.visit ? `confirmed for ${at(x.visit)}` : 'booked'}.${number ? ` Your job number is ${number}.` : ''}${ask}` }
    case 'moved':
      return { subject: about(MESSAGE.moved), words: `${hello}your appointment${withUs} has changed.${x.visit ? ` It is now ${at(x.visit)}.` : ''}${number ? ` Your job number is ${number}.` : ''}${ask}` }
    case 'coming':
      return { subject: about(MESSAGE.coming), words: `${hello}${mine} I am on my way and should be with you at about ${soon}.` }
    case 'late':
      return { subject: about(MESSAGE.late), words: `${hello}${mine} I am running late and should now be with you at about ${soon}. I am sorry for the delay.` }
    case 'done':
      return { subject: about(MESSAGE.done), words: `${hello}the work${place(x) ? ` at ${place(x)}` : ''} is complete.${co ? ` Thank you for choosing ${co}.` : ' Thank you.'}${x.company.phone ? ` If anything is not as you expected, please call ${x.company.phone}.` : ''}` }
    case 'quote': {
      const q = x.quote
      return { subject: `Quote ${q?.number ?? ''}${from}`, words: `${hello}here is quote ${q?.number ?? ''}${from}${q?.title.trim() ? ` for ${midway(q.title.trim())}` : ''}. It comes to ${penceSaid(q?.total ?? 0)}${q?.vat ? ', including VAT' : ''}${q?.until_on ? `, and is valid until ${full(q.until_on)}` : ''}.${q?.job_no ? ` The job number is ${q.job_no}.` : ''} To go ahead, please reply to this message.${ask} Thank you.` }
    }
    case 'invoice':
      return { subject: `Invoice ${i?.number ?? number}${from}`, words: `${hello}invoice ${i?.number ?? number}${from} is for ${penceSaid(i?.left ?? 0)}${due && ` and ${due}`}.${bankSaid(x)} Thank you.` }
    case 'remind':
      return { subject: `${MESSAGE.remind}: invoice ${i?.number ?? number}`, words: `${hello}invoice ${i?.number ?? number}${from} ${due}, and ${penceSaid(i?.left ?? 0)} is still to be paid.${bankSaid(x)} If you have already paid, please ignore this message, and thank you.` }
    case 'paid': {
      const sum = x.paid ?? i?.paid ?? 0
      // more than went to this one: some of it was for the one before
      const whole = !!i && sum > i.paid
      const which = `invoice ${i?.number ?? number}`
      return { subject: `${MESSAGE.paid}: ${which}`, words: `${hello}thank you for your payment of ${penceSaid(sum)}${whole ? '' : ` for ${which}`}.${!i ? '' : i.left > 0 ? ` There is ${penceSaid(i.left)} still to be paid${whole ? ` on ${which}` : ''}, ${late ? 'which was due on' : 'due by'} ${full(i.due)}.` : ` ${whole ? which[0].toUpperCase() + which.slice(1) : 'It'} is now paid in full.`}` }
    }
    case 'retest':
      return { subject: `${MESSAGE.retest}${place(x) ? `: ${place(x)}` : ''}`, words: `${hello}your ${x.cert ? certName(x.cert) : 'certificate'}${place(x) ? ` for ${place(x)}` : ''} ${x.cert?.next_on && x.cert.next_on < dayOf(new Date(x.now ?? Date.now())) ? `was due for renewal on ${full(x.cert.next_on)}` : `is due for renewal${x.cert?.next_on ? ` by ${full(x.cert.next_on)}` : ''}`}. Would you like us to arrange it?${ask || (co ? ` ${co}` : '')}` }
    case 'own':
      return { subject: number ? `Job ${number}` : co, words: hello }
  }
}

// ── which there are, and which comes first ──

export interface Stands {
  boss: boolean
  job: Pick<Job, 'status'>
  /** The next visit, or the one that is on. */
  visit?: Pick<Visit, 'starts'>
  /** The one that has been due the longest of those that are not paid, or else the last of them. */
  invoice?: Invoice
  /** Something has been paid. */
  paid?: boolean
}
/** What there is to say about a job as it stands, the likeliest first. Money and the days are for the creator to write about. */
export function messagesFor({ boss, job, visit, invoice, paid }: Stands, on: Day = today()): Message[] {
  const day = visit && dayOf(visit.starts)
  const [live, done] = [isLive(job), isDone(job)]
  const owed = boss && !!invoice && invoice.left > 0
  const ahead = boss && live && !!day && day >= on
  const list: (Message | false)[] = [
    owed && invoice.due < on && 'remind',
    owed && done && 'invoice',
    done && 'done',
    live && day === on && 'coming',
    live && day === on && 'late',
    ahead && 'booked',
    ahead && 'moved',
    live && 'coming',
    live && 'late',
    live && job.status !== 'new' && job.status !== 'booked' && 'done',
    owed && 'invoice',
    owed && 'remind',
    boss && !!paid && 'paid',
    'own',
  ]
  return [...new Set(list)].filter((x) => x !== false)
}
