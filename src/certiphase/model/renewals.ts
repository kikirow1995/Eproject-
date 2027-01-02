// Certificates that are due again: the job for one, filled in already, and the job that somebody has made for it.

import { shortKind } from './choices'
import { byNewest, dueAgain, isLive, plain, plainName } from './jobs'
import type { All, Cert, Day, ID, Job } from './types'
import { addDays, full } from './when'

/** How long before it is due that it is time to ask about one. */
export const AHEAD = 60

/** What is to be done: what an installation was given when it was put in is followed by a report on it. */
const doneAs = (c: Pick<Cert, 'kind'>): string => (['EIC', 'EICR'].includes(shortKind(c.kind)) ? 'EICR' : c.kind)
/** `j`: the job that it was given on, which says where and who to ask for. */
export const renewalJob = (c: Cert, j: Job | undefined): Partial<Job> => ({
  title: shortKind(c.kind) === 'EIC' ? 'EICR' : `${doneAs(c) || 'Certificate'} renewal`, kind: 'Inspection and test', due_on: c.next_on,
  about: `Renewal of ${c.number ? `certificate ${c.number}` : 'the certificate'}${c.issued_on ? `, issued ${full(c.issued_on)}` : ''}.`,
  ...(j ? { site: j.site, address: j.address, postcode: j.postcode, contact: j.contact, contact_phone: j.contact_phone, access: j.access } : {}),
})

/** It says which certificate it is for. */
const NAMES_ONE = /\brenewal of certificate\b/i
const place = (j: Job | undefined) => (j ? plainName(j.address || j.site) : '')
const words = (s: string) => ` ${plain(s).replace(/[^a-z0-9]+/g, ' ').trim()} `
/** The job that is for it, where there is one still to do: one for the same client that gives its number, or that says it is for the same thing at the same place. */
export function renewalOf(c: Cert, jobs: readonly Job[], on: Record<ID, Job>): Job | undefined {
  const was = on[c.job_id ?? '']
  const who = c.client_id ?? was?.client_id
  if (!who) return undefined
  const [what, number] = [words(doneAs(c)), words(c.number)]
  const theirs = jobs.filter((j) => j.client_id === who && j.id !== c.job_id && isLive(j))
  return (
    (number.trim() && theirs.find((j) => words(j.about).includes(` certificate${number}`))) ||
    theirs.filter((j) => place(j) === place(was) && !NAMES_ONE.test(j.about) && words(j.title).includes(what)).sort(byNewest)[0] ||
    undefined
  )
}

export interface Renewal {
  c: Cert
  /** The job that it was given on. */
  was?: Job
  /** The one that has been made for it. */
  job?: Job
}
/** Every one that is due again, the soonest first, with the job for it where there is one. */
export function renewals(all: Pick<All, 'certs' | 'jobs'>, certs: Cert[] = Object.values(all.certs)): Renewal[] {
  const live = Object.values(all.jobs).filter(isLive)
  return dueAgain(certs, all.jobs).map((c) => ({ c, was: all.jobs[c.job_id ?? ''], job: renewalOf(c, live, all.jobs) }))
}
/** The ones that it is time to do something about, as there is no job for them yet. */
export const toRenew = (list: readonly Renewal[], on: Day, within = AHEAD): Renewal[] => list.filter((x) => !x.job && x.c.next_on! <= addDays(on, within))
