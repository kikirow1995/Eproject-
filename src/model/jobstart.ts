// What is asked when a job is started, however it is started: who it is for, where it is and what there is to draw. All of
// it is wanted later by certificates, quotes and the lists of jobs, and all of it can be left until then.

import { jobName, splitAddress } from '../certs/jobs'
import { inOneLine, noParty, only, type Client } from './party'
import type { Booked, Party, Project } from './types'

export interface JobStart {
  /** Left empty, the job is called after where it is, or who it is for. */
  name: string
  client: Party
  /** Where the work is. */
  address: string
  postcode: string
  /** The client lives where the work is, so that one address does for both. */
  there: boolean
  kind: 'house' | 'site' | 'none'
}

export const noJob = (kind: JobStart['kind'] = 'house'): JobStart => ({ name: '', client: noParty(), address: '', postcode: '', there: true, kind })

const where = (v: JobStart) => (v.postcode.trim() ? { address: v.address.trim(), postcode: v.postcode.trim() } : splitAddress(v.address))
const isPlace = (x: { address: string; postcode: string }) => !!(x.address.trim() || x.postcode.trim())
const samePlace = (a: { address: string; postcode: string }, b: { address: string; postcode: string }) => inOneLine(a.address, a.postcode).toLowerCase() === inOneLine(b.address, b.postcode).toLowerCase()

/** What the job is called when nobody has named it. Empty until there is something to go by. */
export function startName(v: JobStart): string {
  const at = where(v)
  return at.address || v.client.name.trim() ? jobName(v.client.name, at.address).replace(/,$/, '') : ''
}

/**
 * With a client in it. The work is taken to be at their address, unless what they have had done was somewhere else:
 * then it is a landlord or a builder, and where this one is has to be asked.
 */
export function forClient(v: JobStart, client: Party, known?: Client): JobStart {
  const next = { ...v, client }
  // an address already put in for this job stands, unless it was the last client's
  if (isPlace(v) && !samePlace(v, v.client)) return isPlace(client) ? { ...next, there: samePlace(v, client) } : next
  const elsewhere = isPlace(client) && !!known?.jobs.some((m) => m.siteAddress.trim() && !samePlace({ address: m.siteAddress, postcode: m.postcode ?? '' }, client))
  return elsewhere ? { ...next, address: '', postcode: '', there: false } : { ...next, address: client.address, postcode: client.postcode, there: true }
}

/** With another address for the work. Where it is known that the client lives somewhere else, theirs is left as it is. */
export function atPlace(v: JobStart, place: { address?: string; postcode?: string }): JobStart {
  const next = { ...v, ...place }
  return v.there && isPlace(v.client) && isPlace(next) ? { ...next, there: samePlace(next, v.client) } : next
}

/** A job there is already, in the same boxes. `apart`: the client's address is to be put in by itself, though it is still the same one. */
export function askedOf(p: Pick<Project, 'name' | 'client' | 'siteAddress' | 'sitePostcode'>, apart = false): JobStart {
  const at = { address: p.siteAddress, postcode: p.sitePostcode }
  return { ...noJob(), name: p.name, client: p.client, ...at, there: !apart && samePlace(at, p.client) }
}

/** What was changed in the boxes put back on the job, just as it was typed. */
export function putAsked(p: Project, v: JobStart): void {
  const at = { address: v.address, postcode: v.postcode }
  // ticked on a job with an address for only one of them, that one does for both
  const one = v.there && !isPlace(at) ? { address: v.client.address, postcode: v.client.postcode } : at
  p.client = v.there ? { ...v.client, ...one } : v.client
  p.siteAddress = one.address
  p.sitePostcode = one.postcode
}

/** All of it put on a new job. */
export function fillJob(p: Project, v: JobStart): void {
  const at = where(v)
  const own = only(v.client, ['name', 'phone', 'email', 'address', 'postcode']) as Party
  p.client = v.there && isPlace(at) ? { ...own, ...at } : own
  p.siteAddress = at.address
  p.sitePostcode = at.postcode
}

/** The day a job is booked in for, and how many days it is there for: none, to take it off. */
export function book(p: Project, on?: Booked): void {
  if (!on?.day) delete p.booked
  else p.booked = { day: on.day, ...(on.days && on.days > 1 ? { days: Math.round(on.days) } : {}) }
}
