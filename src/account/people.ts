// Everybody who uses the app and every job there is, for the creator's own page. Kept once it has been fetched, so that
// the page comes up with what it had the last time, with no signal as well, and is then brought up to date.

import { create } from 'zustand'
import { useStore } from '../model/store'
import type { ID, ProjectMeta } from '../model/types'
import { db } from './api'
import { tidy } from './contacts'
import { type JobLine, type Pack } from './packs'
import { type PayCard, type Role, useAccount } from './state'
import { everything } from './sync'

export interface Firm {
  id: ID
  name: string
  owner_id: ID | null
  free: boolean
  created_at: string
}
export interface Person {
  id: ID
  role: Role
  email: string
  name: string
  phone: string
  status: 'active' | 'removed'
  free: boolean
  firm_id: ID | null
  agreed_at: string | null
  created_at: string
}
/** Has been taken out of EProject. Whoever works for the creator may have Certiphase still, and only that. */
export const isOff = (p: Pick<Person, 'status' | 'role'> | undefined): boolean => p?.status === 'removed' || p?.role === 'employee'
export interface Member {
  firm_id: ID | null
  customer_id: ID | null
  status: string
  seats: number
  monthly_pence: number
  period_end: string | null
  ending: boolean
  /** What they pay by: its last four numbers, and when it runs out. */
  card?: PayCard | null
}
export interface Job extends JobLine {
  saved_at: string
}
export interface CopyOf {
  firm_id: ID
  job_id: ID
  customer_email: string
  to_name: string
  name: string
  shared_at: string
}
export interface All {
  firms: Firm[]
  people: Person[]
  paying: Member[]
  packs: Pack[]
  jobs: Job[]
  copies: CopyOf[]
}

export type View = 'engineers' | 'customers' | 'access' | 'jobs' | 'prices'
export const usePeople = create<{
  /** Whose list it is: somebody else signing in on this device starts afresh. */
  who?: ID
  all?: All
  wrong: boolean
  /** Where the page was left. */
  view: View
  q: string
  show: string
  /** Only this company's jobs. */
  firm?: ID
}>(() => ({ wrong: false, view: 'engineers', q: '', show: 'all' }))

/** To one part of that page, from somewhere else. */
export function openPeople(view: View): void {
  const who = useAccount.getState().me?.id
  usePeople.setState((s) => ({ who, view, q: '', show: 'all', firm: undefined, all: s.who === who ? s.all : undefined }))
  useStore.getState().jump({ screen: 'people' })
}

const PAYS = 'firm_id,customer_id,status,seats,monthly_pence,period_end,ending'
const paying = (cols: string) => everything<Member>((a, b) => db.from('memberships').select<string, Member>(cols).order('id').range(a, b))

export async function lookAtPeople(): Promise<void> {
  const who = useAccount.getState().me?.id
  if (usePeople.getState().who !== who) usePeople.setState({ who, all: undefined, view: 'engineers', q: '', show: 'all', firm: undefined })
  try {
    const [firms, people, pay, packs, jobs, copies] = await Promise.all([
      everything<Firm>((a, b) => db.from('firms').select('id,name,owner_id,free,created_at').order('created_at').range(a, b)),
      everything<Person>((a, b) => db.from('profiles').select('id,role,email,name,phone,status,free,firm_id,agreed_at,created_at').order('created_at').range(a, b)),
      // from before the card was kept with it there is no such thing to ask for, and the rest is there all the same
      paying(`${PAYS},card`).catch(() => paying(PAYS)),
      everything<Pack>((a, b) => db.from('packages').select('*').neq('status', 'ended').order('next_test').order('id').range(a, b)),
      everything<Job>((a, b) => db.from('jobs').select('firm_id,id,meta,saved_at').is('deleted_at', null).order('saved_at', { ascending: false }).order('id').range(a, b)),
      everything<CopyOf>((a, b) => db.from('copies').select('firm_id,job_id,customer_email,to_name,name,shared_at').order('id').range(a, b)),
    ])
    usePeople.setState({ all: { firms, people, paying: pay, packs, jobs, copies }, wrong: false })
  } catch (e) {
    console.warn('People could not be looked for:', e)
    usePeople.setState({ wrong: true })
  }
}

/** The jobs that are this customer's: they have a copy of them, or are down as who they are for. */
export function jobsOf(all: All, email: string): { job: Job; copy?: CopyOf }[] {
  const copies = all.copies.filter((c) => c.customer_email === email)
  return all.jobs.flatMap((job) => {
    const copy = copies.find((c) => c.job_id === job.id && c.firm_id === job.firm_id)
    return copy || (job.meta.client && tidy(job.meta.client.email) === email) ? [{ job, copy }] : []
  })
}

export interface Lone {
  email: string
  name: string
  builds: string[]
  by: string
}
/** Shared with, and with no account to see it in. */
export function noAccount(all: All): Lone[] {
  const has = new Set(all.people.map((p) => p.email))
  return [...new Set(all.copies.map((c) => c.customer_email))]
    .filter((x) => !has.has(x))
    .map((email) => {
      const theirs = all.copies.filter((c) => c.customer_email === email)
      return {
        email,
        name: theirs.map((c) => c.to_name).find(Boolean) ?? theirs.map((c) => all.jobs.find((j) => j.id === c.job_id && j.firm_id === c.firm_id)?.meta as Partial<ProjectMeta> | undefined).find((m) => m?.client && tidy(m.client.email) === email)?.client?.name.trim() ?? '',
        builds: theirs.map((c) => c.name),
        by: [...new Set(theirs.map((c) => all.firms.find((f) => f.id === c.firm_id)?.name).filter(Boolean))].join(', '),
      }
    })
}
