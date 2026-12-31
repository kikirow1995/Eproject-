// The people work is done for, as the jobs here have them. There is no list of clients to keep up: whoever a job says
// it is for is one, typed once and offered again wherever a client is asked for.

import { bare, hasCode, inOneLine } from './address'
import type { ID, Party, ProjectMeta } from './types'

export type PartyBox = keyof Party
export const BOXES: PartyBox[] = ['name', 'phone', 'email', 'address', 'postcode']

export const noParty = (): Party => ({ name: '', address: '', postcode: '', phone: '', email: '' })

/** The same name, however its capitals and spaces were typed. */
export const nameKey = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase()

const BUSINESS = /\b(ltd|limited|plc|llp|lettings?|estates?|properties|developments?|construction|builders?|council|school|academy|college|church|nhs|trust|surgery|hotel|group|services|management|association|company)\b|(?:&|\band) ?co\b/i
/** Whether somebody the work is for is a firm and not a person, by the name. It is a guess, and only ever something to go by until it is put right. */
export const isBusiness = (name: string): boolean => BUSINESS.test(name)

type Job = Pick<ProjectMeta, 'name' | 'clientName' | 'siteAddress' | 'postcode'>

/**
 * Who a job is for and where it is, leaving out what its name says already: "14 Orchard Close: EV charger" is not said
 * to be at 14 Orchard Close as well. With `whole` it goes on with the town and the postcode, for somebody who has to
 * find it.
 */
export function whoWhere(m: Job, whole = false): string {
  const name = bare(m.name)
  const fresh = (x: string) => !!x.trim() && !name.includes(bare(x))
  const [first, ...rest] = m.siteAddress.split('\n')
  const street = first.split(',').map((x) => x.trim()).filter(fresh).join(', ')
  const who = fresh(m.clientName) ? m.clientName.trim() : ''
  const where = whole ? inOneLine([street, ...rest.filter(fresh)].join('\n'), hasCode(m.name, m.postcode ?? '') ? '' : m.postcode) : street
  return [who, where !== who && where].filter(Boolean).join(' · ')
}

/** The same, for the line under a job's name in a list: it says so where neither has been put in yet. */
export const underName = (m: Job, whole = false): string => whoWhere(m, whole) || (m.clientName.trim() || m.siteAddress.trim() ? '' : 'No client or address yet')

export interface Client extends Party {
  /** The jobs that are for them, the one worked on last first. */
  jobs: ProjectMeta[]
  /** Which customer they are in the Certiphase part, where they are one. */
  there?: string
}

/** A copy from somebody else is for a customer of theirs, and so is a job opened from another company's account. */
const isOurs = (m: ProjectMeta) => !m.sharedBy && !m.from

/** Everybody there is a job for, whoever was worked for last first. What one of their jobs does not say is taken from the one before it. */
export function clientsOf(index: readonly ProjectMeta[]): Client[] {
  const out = new Map<string, Client>()
  for (const m of index.filter(isOurs).sort((a, b) => b.updated.localeCompare(a.updated))) {
    const c = m.client ?? { ...noParty(), name: m.clientName }
    const key = nameKey(c.name)
    if (!key) continue
    const had = out.get(key)
    if (!had) {
      out.set(key, { name: c.name.trim(), phone: c.phone.trim(), email: c.email.trim(), address: c.address.trim(), postcode: c.postcode.trim(), jobs: [m] })
      continue
    }
    had.jobs.push(m)
    had.phone ||= c.phone.trim()
    had.email ||= c.email.trim()
    // the two go together
    if (!had.address && !had.postcode) Object.assign(had, { address: c.address.trim(), postcode: c.postcode.trim() })
  }
  return [...out.values()]
}

/** One of them, by name. */
export const clientNamed = (list: readonly Client[], name: string): Client | undefined => (nameKey(name) ? list.find((c) => nameKey(c.name) === nameKey(name)) : undefined)

/** Those from the account who are not on any job yet, after the ones who are. */
export function withPeople(list: readonly Client[], people: readonly { name: string; email: string; phone?: string }[]): Client[] {
  const names = new Set(list.map((c) => nameKey(c.name)))
  const emails = new Set(list.map((c) => c.email.toLowerCase()).filter(Boolean))
  return [...list, ...people.filter((x) => x.email && !emails.has(x.email.toLowerCase()) && !names.has(nameKey(x.name))).map((x) => ({ ...noParty(), name: x.name.trim(), email: x.email, phone: x.phone?.trim() ?? '', jobs: [] }))]
}

/** The ones to offer for what has been typed so far: a name that starts with it comes before one that only has it somewhere. */
export function findClients(list: readonly Client[], typed: string, most = 5): Client[] {
  const key = nameKey(typed)
  const words = key.split(' ').filter(Boolean)
  const hits = list.filter((c) => {
    const all = `${c.name} ${c.email} ${c.phone} ${inOneLine(c.address, c.postcode)}`.toLowerCase()
    return words.every((w) => all.includes(w))
  })
  const first = (c: Client) => (key && nameKey(c.name).startsWith(key) ? 0 : 1)
  return hits
    .map((c, i) => ({ c, i }))
    .sort((a, b) => first(a.c) - first(b.c) || a.i - b.i)
    .slice(0, most)
    .map((x) => x.c)
}

/** Whether these boxes already say all that is known of somebody, so that there is nothing in picking them. */
export const isAllThere = (v: Party, c: Party): boolean => BOXES.every((b) => !c[b].trim() || v[b].trim() === c[b].trim())

/** These boxes with somebody picked for them. What is typed already stays where nothing is known of it, but never the phone or the address of another client. */
export function pickClient(v: Party, c: Party, list: readonly Client[]): Party {
  const theirs = (b: PartyBox) => list.some((x) => nameKey(x.name) !== nameKey(c.name) && x[b].trim() && x[b].trim() === v[b].trim())
  const keep = (b: PartyBox) => c[b] || (theirs(b) ? '' : v[b])
  const placed = !!(c.address || c.postcode)
  return { name: c.name, phone: keep('phone'), email: keep('email'), address: placed ? c.address : keep('address'), postcode: placed ? c.postcode : keep('postcode') }
}

/** Whether one name is likely to be the other put right, and not somebody else: "P Lowe" and "Pat Lowe", "Pat Low" and "Pat Lowe". */
export function isPutRight(was: string, now: string): boolean {
  const [a, b] = [nameKey(was), nameKey(now)]
  if (!a || !b || a === b) return !!a && a === b
  const words = new Set(a.split(' ').filter((w) => w.length > 1 && !TITLES.has(w)))
  return a.slice(0, 3) === b.slice(0, 3) || b.split(' ').some((w) => words.has(w))
}
const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'ltd', 'limited', 'the', 'and', '&'])

export interface Behind {
  jobs: ProjectMeta[]
  /** What was changed, and so what would be changed on those. */
  boxes: PartyBox[]
}

/**
 * The other jobs for a client whose details have just been changed on one of them, that still say something else.
 * Not where the job has been given to another client: that says nothing about the other jobs of the first.
 */
export function stillSay(index: readonly ProjectMeta[], job: ID | undefined, was: Party, now: Party): Behind {
  const none = { jobs: [], boxes: [] }
  const renamed = nameKey(was.name) !== nameKey(now.name)
  if (!nameKey(now.name) || (renamed && !isPutRight(was.name, now.name))) return none
  const others = index.filter((m) => m.id !== job && isOurs(m) && m.client)
  // a name that other jobs already have is another client of that name
  if (renamed && others.some((m) => nameKey(m.client!.name) === nameKey(now.name))) return none
  // a box that has been emptied is no reason to empty it on the rest
  const boxes = BOXES.filter((b) => now[b].trim() && now[b].trim() !== was[b].trim())
  const jobs = others.filter((m) => nameKey(m.client!.name) === nameKey(was.name) && boxes.some((b) => m.client![b].trim() !== now[b].trim()))
  return jobs.length ? { jobs, boxes } : none
}

/** Only these boxes of somebody's details, to be put on a job. */
export const only = (v: Party, boxes: readonly PartyBox[]): Partial<Party> => Object.fromEntries(boxes.map((b) => [b, v[b].trim()]))
