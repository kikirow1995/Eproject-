// Jobs: how each one stands, where it is, and finding one.

import { shortKind } from './choices'
import type { All, Bill, Cert, Client, ID, Job, Material, Settings, Status, Visit } from './types'
import { addDays, dayOf, daysBetween, lastOn } from './when'

export const STATUS: Record<Status, { name: string; about: string }> = {
  new: { name: 'Unscheduled', about: 'No visit has been scheduled' },
  booked: { name: 'Scheduled', about: 'A visit is in the calendar' },
  going: { name: 'In progress', about: 'Work has started' },
  unfinished: { name: 'Return visit required', about: 'Work is incomplete and another visit is needed' },
  finished: { name: 'Completed', about: 'Work is complete and ready for review' },
  closed: { name: 'Archived', about: 'Complete, and filed in the job archive' },
  cancelled: { name: 'Cancelled', about: 'The job will not go ahead' },
}
export const STATUSES = Object.keys(STATUS) as Status[]
/** Still to be done. */
export const isLive = (j: Pick<Job, 'status'>): boolean => j.status === 'new' || j.status === 'booked' || j.status === 'going' || j.status === 'unfinished'
export const isDone = (j: Pick<Job, 'status'>): boolean => j.status === 'finished' || j.status === 'closed'
/**
 * Whether something in the calendar is going ahead. A visit that had begun when its job was cancelled stays there, and so does any that was still to
 * come where that was done on a device with an older version of the app. One that was still to come when the job was completed stays as well, and is not
 * wanted any more, unless it has been put in or moved since.
 */
export function goesAhead(v: Pick<Visit, 'job_id' | 'starts' | 'updated_at'>, jobs: Record<ID, Job>): boolean {
  const j = jobs[v.job_id ?? '']
  return !j || (isDone(j) ? !j.finished_at || v.starts <= j.finished_at || v.updated_at > j.finished_at : j.status !== 'cancelled')
}

/** A job's number, as the company writes them. */
export const numberAt = (s: Settings, n: number, year = new Date().getFullYear()): string => `${s.job_prefix}${s.job_year ? `${String(year % 100).padStart(2, '0')}-` : ''}${String(n).padStart(s.job_digits, '0')}`
/** Where the numbers have got to. They begin again each January where that is wanted, and one that is on a job already is stepped over. The database counts in the same way: private.cp_number. */
export function nextAt(s: Settings, jobs: readonly Pick<Job, 'number'>[] = [], year = new Date().getFullYear()): number {
  const had = new Set(jobs.map((j) => j.number.toUpperCase()))
  let n = s.job_year && s.job_restart && s.job_counted !== year ? 1 : s.job_next
  while (had.has(numberAt(s, n, year).toUpperCase())) n++
  return n
}
/** Whether two job numbers are the same one, however they were typed. */
export const sameNumber = (a: string | undefined, b: string | undefined): boolean => !!a?.trim() && a.trim().toUpperCase() === b?.trim().toUpperCase()
/** Every job number that is taken: by a job, or by a quote for what may become one. */
export const numbersIn = (all: Pick<All, 'jobs' | 'quotes'>): Pick<Job, 'number'>[] => [...Object.values(all.jobs), ...Object.values(all.quotes).map((q) => ({ number: q.job_no ?? '' }))]
/** The number the next job will be given, to show before it is. The database gives out the real one. */
export const nextNumber = (s: Settings | undefined, year = new Date().getFullYear(), jobs: readonly Pick<Job, 'number'>[] = []): string => (s ? numberAt(s, nextAt(s, jobs, year), year) : '')

/** Whether there is more of it in the calendar after somebody leaves: another visit, or one that goes on the next day. One that was to go on past midnight is of the day that it began, and is over when they leave before that. The database goes by the same. */
export const goesOn = (visits: Visit[], job: string, left: string): boolean => visits.some((v) => v.job_id === job && (Date.parse(v.starts) > Date.parse(left) || lastOn(v.starts, v.ends) > dayOf(left)))

const NOBODY: Client = { id: '', created_at: '', updated_at: '', name: '', kind: 'home', contact: '', phone: '', phone2: '', email: '', address: '', postcode: '', notes: '', archived: false }
const as = new WeakMap<object, { now?: Client; are: Client }>()
/** Who a job is for. One in the archive has them as they were when it was filed, however their details have changed since. */
export function clientOf(j: Pick<Job, 'client_id' | 'filed'> | undefined, clients: Record<string, Client>): Client | undefined {
  const now = clients[j?.client_id ?? '']
  if (!j?.filed) return now
  const had = as.get(j.filed)
  if (had && had.now === now) return had.are
  const are = { ...(now ?? { ...NOBODY, id: j.client_id ?? '' }), ...j.filed }
  as.set(j.filed, { now, are })
  return are
}

/** Where to go: the job's own address if it has one, and the client's if not. */
export function placeOf(j: Pick<Job, 'site' | 'address' | 'postcode' | 'contact' | 'contact_phone'>, c: Client | undefined): { name: string; address: string; postcode: string; contact: string; phone: string; own: boolean } {
  const own = !!(j.address || j.postcode)
  return {
    name: j.site,
    address: own ? j.address : (c?.address ?? ''),
    postcode: own ? j.postcode : (c?.postcode ?? ''),
    contact: j.contact || c?.contact || c?.name || '',
    phone: j.contact_phone || c?.phone || c?.phone2 || '',
    own,
  }
}
/** A name with the capitals and the spaces taken as they come, to tell the same one by. EProject tells its own clients apart in the same way. */
export const plainName = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase()
/** The same for a postcode. */
export const plainCode = (postcode: string): string => postcode.replace(/\s+/g, '').toLowerCase()
/**
 * Which of the clients somebody named on something from outside is. There is more than one Mr Smith, so the name on its own is
 * only enough where nothing says otherwise: it is whoever lives at that postcode or has had work done there, or else somebody
 * whose own postcode is not known. A business has work done all over the place. Nobody, where it could be a new one.
 */
export function whoIs(name: string, postcode: string, clients: Client[], jobs: Pick<Job, 'client_id' | 'postcode'>[]): Client | undefined {
  const key = plainName(name)
  const all = key ? clients.filter((c) => plainName(c.name) === key).sort((a, b) => Number(a.archived) - Number(b.archived)) : []
  const only = <T,>(list: T[]) => (list.length === 1 ? list[0] : undefined)
  const code = plainCode(postcode)
  if (!code) return only(all)
  const at = (c: Client) => plainCode(c.postcode) === code || jobs.some((j) => j.client_id === c.id && plainCode(j.postcode) === code)
  return all.find(at) ?? only(all.filter((c) => !plainCode(c.postcode))) ?? (all.length === 1 && all[0].kind !== 'home' ? all[0] : undefined)
}

export const oneLine = (p: { address: string; postcode: string }): string => [...p.address.split(/\n+/).map((x) => x.trim().replace(/,$/, '')), p.postcode].filter(Boolean).join(', ')
/** The same where it is only read: the postcode goes to the next line in one piece. */
export const inOneLine = (p: { address: string; postcode: string }): string => oneLine({ address: p.address, postcode: p.postcode.trim().replace(/\s+/g, '\u00a0') })
export const town = (p: { address: string; postcode: string }): string => {
  const lines = p.address.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean)
  return lines.length > 1 ? lines[lines.length - 1] : p.postcode || lines[0] || ''
}
export const mapTo = (p: { address: string; postcode: string }): string => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(oneLine(p))}`
const digits = (phone: string) => phone.replace(/[^\d+]/g, '')
export const callTo = (phone: string): string => `tel:${digits(phone)}`
export const textTo = (phone: string): string => `sms:${digits(phone)}`
/** 07700 900123 as WhatsApp wants it. */
export const whatsappTo = (phone: string): string => `https://wa.me/${digits(phone).replace(/^\+/, '').replace(/^0/, '44')}`

export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ’']/g, '')
let asked = { typed: '', words: [] as string[] }
/** The words that have been typed. The same ones are looked for in every row, so they are only gone through once. */
export const wordsIn = (typed: string): string[] => (asked.typed === typed ? asked.words : (asked = { typed, words: plain(typed).split(/\s+/).filter(Boolean) }).words)
interface Written {
  all: string
  /** Without its spaces and dashes, for a number or a postcode that is typed without them. */
  tight: string
}
const written = (parts: (string | null | undefined)[]): Written => {
  const all = plain(parts.filter(Boolean).join(' '))
  return { all, tight: all.replace(/[\s/-]+/g, '') }
}
const holds = (words: string[], { all, tight }: Written) => words.every((w) => all.includes(w) || (w.length > 2 && tight.includes(w.replace(/[/-]+/g, ''))))
/** Every word typed is somewhere in it. */
export function matches(typed: string, ...parts: (string | null | undefined)[]): boolean {
  const words = wordsIn(typed)
  return !words.length || holds(words, written(parts))
}
const onJob = new WeakMap<Job, { c: Client | undefined; is: Written }>()
/** The same for a job and who it is for. What is written on it is kept for the next letter. */
export function jobMatches(typed: string, j: Job, c: Client | undefined): boolean {
  const words = wordsIn(typed)
  if (!words.length) return true
  let had = onJob.get(j)
  if (!had || had.c !== c) onJob.set(j, (had = { c, is: written([j.number, j.title, j.kind, j.site, j.address, j.postcode, j.contact, c?.name, c?.contact, c?.address, c?.postcode, c?.phone, c?.email]) }))
  return holds(words, had.is)
}
/** A certificate in a few words: EICR-0714, or EICR 1042 where the number does not say what it is. */
export const certName = (x: Pick<Cert, 'kind' | 'number'>): string => {
  const kind = shortKind(x.kind)
  return x.number.toUpperCase().includes(kind.toUpperCase()) ? x.number : `${kind} ${x.number}`.trim()
}
/**
 * The certificates that say when something is due again, soonest first. A later one of its kind at the same place is its renewal, and is the one
 * that counts. One that is only filed under a client does not say which of their places it is for, so there a later one is taken for the renewal
 * of whichever was due nearest to the day it was issued, and of no more than that one: a landlord’s other houses are still to be done.
 * What an installation was given when it was put in (an EIC) is followed by a report on it (an EICR), and never the other way about: one for a new
 * circuit says nothing of the rest.
 */
export function dueAgain(certs: Cert[], jobs: Record<ID, Job>): Cert[] {
  const alike = new Map<string, { c: Cert; sort: string; who?: ID; at?: string; is: string; near: string }[]>()
  for (const c of certs) {
    if (!c.next_on || c.superseded) continue
    const j = jobs[c.job_id ?? '']
    const who = c.client_id ?? j?.client_id ?? undefined
    const at = j && (plainName(j.address || j.site) || (who ? '' : undefined))
    const sort = shortKind(c.kind)
    const key = `${sort === 'EIC' ? 'EICR' : sort}|${who}`
    alike.set(key, alike.get(key) ?? [])
    alike.get(key)!.push({ c, sort, who, at, is: c.issued_on ?? '', near: addDays(c.next_on, -90) })
  }
  const out: Cert[] = []
  const inOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
  for (const list of alike.values()) {
    let left: typeof list = []
    for (const b of list.sort((x, y) => inOrder(x.is, y.is))) {
      const before = left.filter((a) => a.sort === b.sort || b.sort === 'EICR')
      const here = before.filter((a) => b.at !== undefined && a.at === b.at)
      // the same one filed twice
      if (before.some((a) => a.sort === b.sort && a.is === b.is && a.c.number === b.c.number && (!!b.c.number || here.includes(a)))) continue
      let gone = here.filter((a) => a.is < b.is)
      if (!here.length && b.who) {
        const off = (a: (typeof list)[number]) => Math.abs(daysBetween(a.c.next_on!, b.is))
        gone = before.filter((a) => (a.at === undefined || b.at === undefined) && a.is < b.is && b.is >= a.near).sort((x, y) => off(x) - off(y)).slice(0, 1)
      }
      left = [...left.filter((a) => !gone.includes(a)), b]
    }
    out.push(...left.map((a) => a.c))
  }
  return out.sort((a, b) => inOrder(a.next_on!, b.next_on!))
}
const onCert = new WeakMap<Cert, { j: Job | undefined; c: Client | undefined; is: Written }>()
/** A certificate, by what it is, its number, and who and where it is for. */
export function certMatches(typed: string, x: Cert, j: Job | undefined, c: Client | undefined): boolean {
  const words = wordsIn(typed)
  let had = onCert.get(x)
  if (!had || had.j !== j || had.c !== c) {
    const p = j ? placeOf(j, c) : c
    onCert.set(x, (had = { j, c, is: written([x.number, x.kind, j?.number, j?.site, c?.name, p?.address, p?.postcode]) }))
  }
  return words.length > 0 && holds(words, had.is)
}

const booked = new WeakMap<readonly Visit[], Map<string, Visit[]>>()
/** The next time somebody is booked on it. Every row of a list asks for its own, so the visits are only gone through and put in order once. */
export function nextVisit(visits: readonly Visit[], job: string, now = new Date().toISOString()): Visit | undefined {
  let of = booked.get(visits)
  if (!of) {
    of = new Map()
    for (const v of [...visits].sort((a, b) => (a.starts < b.starts ? -1 : 1))) {
      if (!v.job_id) continue
      const list = of.get(v.job_id)
      if (list) list.push(v)
      else of.set(v.job_id, [v])
    }
    booked.set(visits, of)
  }
  return of.get(job)?.find((v) => v.ends > now)
}
/**
 * A job put back to how it stood, for Undo. The day that it was finished goes back with it, as that is the month it is counted
 * in, and so do the day that it was put away and how often somebody has had to go back: one is added to that each time it is said to need another visit.
 */
export const asItStood = (j: Job): Partial<Job> => ({
  status: j.status,
  ...(j.status === 'closed' ? { closed_at: j.closed_at } : {}),
  ...(isDone(j) ? { finished_at: j.finished_at, finished_by: j.finished_by } : { returns: j.status === 'unfinished' ? Math.max(0, j.returns - 1) : j.returns }),
})
export const byNewest = (a: { created_at: string }, b: { created_at: string }) => (a.created_at < b.created_at ? 1 : -1)
export const byFinished = (a: Job, b: Job) => ((a.finished_at ?? '') < (b.finished_at ?? '') ? 1 : -1)
/** All of them in one list: those still to do, with the urgent ones at the top, then the finished ones by when that was, and last those that were cancelled. */
export function inOneList(a: Job, b: Job): number {
  const group = (j: Job) => (isLive(j) ? (j.urgent ? 0 : 1) : isDone(j) ? 2 : 3)
  return group(a) - group(b) || (isDone(a) ? byFinished(a, b) : byNewest(a, b))
}
/** In the order they are to be done: what is under way, what is urgent, then by the next time each is booked for. Those not booked come last. */
export function inTurn(visits: Visit[], now = new Date().toISOString()): (a: Job, b: Job) => number {
  const next: Record<string, string> = {}
  for (const v of visits) if (v.job_id && v.ends > now && !(next[v.job_id] <= v.starts)) next[v.job_id] = v.starts
  const turn = (j: Job) => (j.status === 'going' ? '0' : j.urgent ? '1' : (next[j.id] ?? 'z'))
  return (a, b) => {
    const [x, y] = [turn(a), turn(b)]
    return x === y ? byNewest(a, b) : x < y ? -1 : 1
  }
}
/** Jobs to pick one of: those still to do first, then the latest. The one that is picked already is always there, however old it is. */
export function toPick(jobs: Job[], on: string, fits: (j: Job) => boolean = (j) => j.status !== 'cancelled'): [string, string][] {
  const some = jobs.filter((j) => j.id === on || fits(j)).sort((a, b) => Number(isLive(b)) - Number(isLive(a)) || byNewest(a, b))
  const top = some.slice(0, 200)
  const it = some.find((j) => j.id === on)
  return (it && !top.includes(it) ? [it, ...top] : top).map((j) => [j.id, `${j.number} ${j.title}`])
}
/** A title in the middle of a sentence: for your new consumer unit, but for your EV charger. */
export const midway = (title: string): string => (/^\p{Lu}(?!\p{Lu})/u.test(title) ? title[0].toLowerCase() + title.slice(1) : title)
/** What a job is called: its title, or whatever there is to go by. */
export const called = (j: Job | undefined, c?: Client): string => j?.title || j?.kind || c?.name || 'Untitled job'
const MOMENT = /^\d{4}-\d\d-\d\dT/
/**
 * What is not as it was when it was opened. Only that is sent: somebody else may have put the rest right since. `whole`: what only means
 * something together, such as a start and a finish, and goes as it was read here as soon as one of them is changed.
 */
export function onlyChanged<T extends object>(row: T, was: object, whole: (keyof T)[] = []): Partial<T> {
  const other = (k: string) => {
    const [a, b] = [(row as Record<string, unknown>)[k], (was as Record<string, unknown>)[k]]
    if (typeof a === 'string' && typeof b === 'string' && MOMENT.test(a) && MOMENT.test(b)) return Date.parse(a) !== Date.parse(b) // the account writes a moment in another way
    return JSON.stringify(a) !== JSON.stringify(b)
  }
  const all = whole.some((k) => other(String(k)))
  return Object.fromEntries(Object.entries(row).filter(([k]) => (whole.includes(k as keyof T) ? all : other(k)))) as Partial<T>
}
/** What a quantity can be of. Anything else is written as it was typed, such as m or kg. */
const WORDS = /^(bag|bar|box|bundle|can|carton|coil|day|drum|hour|item|kit|length|metre|pack|packet|pair|pallet|piece|reel|roll|set|sheet|strip|tin|tub|tube|unit)$/i
/** How much of a material: 3, or 25 m, or 2 drums. */
export const howMany = (m: Pick<Material, 'qty' | 'unit'>): string => {
  const [n, unit] = [Number(m.qty), m.unit.trim()]
  return [n, /^each$/i.test(unit) ? '' : n === 1 || !WORDS.test(unit) ? unit : unit + (/x$/i.test(unit) ? 'es' : 's')].filter(Boolean).join(' ')
}
/**
 * The scans of a supplier invoice as they go back on it, once some have been added or deleted. `unseen`: those that whoever has it open may not
 * see, such as somebody who is no longer on the job. They have not taken them out, so they stay.
 */
export function scansOf(b: Pick<Bill, 'file_id' | 'pages'>, ids: ID[], here: (id: ID) => boolean, unseen: ID[]): Pick<Bill, 'file_id' | 'pages'> {
  const left = ids.filter((id) => here(id) || unseen.includes(id))
  const first = left.find((id) => id === b.file_id) ?? left.find(here) ?? null
  return { file_id: first, pages: left.filter((id) => id !== first) }
}
