// Jobs: how each one stands, where it is, and finding one.

import type { Client, Job, Material, Settings, Status, Visit } from './types'
import { dayOf } from './when'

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

/** The number the next job will be given, to show before it is. The database gives out the real one. */
export function nextNumber(s: Settings | undefined, year = new Date().getFullYear()): string {
  if (!s) return ''
  const n = s.job_year && s.job_restart && s.job_counted !== year ? 1 : s.job_next
  return `${s.job_prefix}${s.job_year ? `${String(year % 100).padStart(2, '0')}-` : ''}${String(n).padStart(s.job_digits, '0')}`
}

/** Whether there is more of it in the calendar after somebody leaves: another visit, or one that goes on the next day. */
export const goesOn = (visits: Visit[], job: string, left: string): boolean => visits.some((v) => v.job_id === job && (Date.parse(v.starts) > Date.parse(left) || dayOf(v.ends) > dayOf(left)))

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
export function placeOf(j: Job, c: Client | undefined): { name: string; address: string; postcode: string; contact: string; phone: string; own: boolean } {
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

export const oneLine = (p: { address: string; postcode: string }): string => [...p.address.split(/\n+/).map((x) => x.trim().replace(/,$/, '')), p.postcode].filter(Boolean).join(', ')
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
/** Every word typed is somewhere in it. */
export function matches(typed: string, ...parts: (string | null | undefined)[]): boolean {
  const words = plain(typed).split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const all = plain(parts.filter(Boolean).join(' '))
  const tight = all.replace(/[\s/-]+/g, '')
  return words.every((w) => all.includes(w) || (w.length > 2 && tight.includes(w.replace(/[/-]+/g, ''))))
}
export const jobMatches = (typed: string, j: Job, c: Client | undefined): boolean =>
  matches(typed, j.number, j.title, j.kind, j.site, j.address, j.postcode, j.contact, c?.name, c?.contact, c?.address, c?.postcode, c?.phone, c?.email)

/** The next time somebody is booked on it, or the last if there is none to come. */
export function nextVisit(visits: Visit[], job: string, now = new Date().toISOString()): Visit | undefined {
  const all = visits.filter((v) => v.job_id === job).sort((a, b) => (a.starts < b.starts ? -1 : 1))
  return all.find((v) => v.ends > now)
}
export const byNewest = (a: { created_at: string }, b: { created_at: string }) => (a.created_at < b.created_at ? 1 : -1)
export const byFinished = (a: Job, b: Job) => ((a.finished_at ?? '') < (b.finished_at ?? '') ? 1 : -1)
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
/** How much of a material: 3, or 25 m. */
export const howMany = (m: Pick<Material, 'qty' | 'unit'>): string => [Number(m.qty), m.unit === 'each' ? '' : m.unit].filter(Boolean).join(' ')
