// What the creator has agreed with a customer at a price of their own: what it covers, and when the next test is due.

import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { addMonths, runsFrom } from '../certs/due'
import { OTHER } from '../certs/names'
import { today } from '../model/ops'
import { useStore } from '../model/store'
import type { CertLine, ID, ProjectMeta } from '../model/types'
import { fmtDate } from '../ui/kit'
import { ask, db } from './api'
import { tidy } from './contacts'
import { useAccount } from './state'

export interface Pack {
  id: string
  customer_email: string
  name: string
  covers: string
  monthly_pence: number
  includes_membership: boolean
  test_every_months: number | null
  next_test: string | null
  status: 'offered' | 'active' | 'ended'
}

/** What an electrician has put together for this customer, if anything. */
export function usePack(): Pack | undefined {
  const [pack, setPack] = useState<Pack>()
  const me = useAccount((s) => s.me)
  useEffect(() => {
    void db
      .from('packages')
      .select('*')
      .neq('status', 'ended')
      .maybeSingle()
      .then(({ data }) => setPack((data as Pack | null) ?? undefined))
  }, [me])
  return pack
}

/** A job as the account lists it, with the certificates on it. */
export interface JobLine {
  firm_id: ID
  id: ID
  meta: Partial<ProjectMeta>
}
export interface Test {
  /** The day it was tested. */
  on: string
  /** When the certificate says that the next is due. */
  due?: string
  cert: CertLine
  job: JobLine
}

/** What says how the wiring of a place is, and when that is to be looked at again. One from outside may be anything. */
const WIRING = new Set(['eicr', 'eic', 'visual', OTHER])
/** What is done as often as this is no test of a place: it is a look at its emergency lights every month. */
const MONTHLY = 'el-monthly'
/**
 * The last time that any of these jobs was tested, going by the certificates on them. `every`: how many months there are from one to the next, where that
 * is known. Where it is years, it is the wiring that is tested, and not what plugs in or the fire alarm, which are seen to every year.
 */
export function lastTest(jobs: readonly JobLine[], every?: number | null): Test | undefined {
  let last: Test | undefined
  for (const job of jobs)
    for (const cert of job.meta.certs ?? []) {
      const on = cert.issued?.slice(0, 10)
      // a minor works or the like is not a test of the installation: the ones that are say when the next is due
      if (!on || cert.old || cert.status !== 'issued' || (!cert.due && cert.formId !== 'eicr') || cert.formId === MONTHLY || ((every ?? 0) > 24 && !WIRING.has(cert.formId))) continue
      if (!last || on > last.on) last = { on, due: cert.due, cert, job }
    }
  return last
}

/** Whether that is the test the package has been waiting for, and not the one before it: it was done nearer to this one than to that. */
export const isNewTest = (p: Pick<Pack, 'next_test' | 'test_every_months'>, test: Test | undefined): test is Test => !!test && !!p.next_test && test.on > addMonths(p.next_test, -Math.ceil((p.test_every_months ?? 12) / 2))

/** The certificates on a job that stand. */
export const inForce = (m: Partial<ProjectMeta>): CertLine[] => (m.certs ?? []).filter((c) => c.status === 'issued' && !c.old)
type Dated = Pick<CertLine, 'id' | 'formId' | 'no' | 'issued' | 'first' | 'due'>
/** The day that one first went out: it is no newer for having been amended. */
export const wentOut = (c: Dated): string => runsFrom(c) ?? c.issued ?? ''
/** What a full test does over again. One from outside that is none of the forms here may be about the gas, and is due when it says. */
const TESTED = new Set(['eicr', 'eic', 'visual'])
/**
 * What has been tested since the certificates that a customer has went out, going by what was agreed with them: when the next test is due, by the
 * certificate. They are asked for no test that has been done, though the report of it is still to come. Once they have that report there is nothing
 * here, and each certificate says itself when it is due. So does one that went out after the test, and one that is not about the wiring. `places`:
 * what they have of each. What was agreed does not say which of them it is about, and only with one is there no doubt.
 */
export function testedSince(p: Pick<Pack, 'status' | 'next_test' | 'test_every_months'> | undefined, places: readonly (readonly Dated[])[]): Record<ID, string> {
  const every = p?.test_every_months ?? 60
  const [certs, another] = places.filter((x) => x.some((c) => c.due))
  // where it is not years from one to the next, it is something else that is seen to
  const next = p?.status === 'active' && every > 24 ? p.next_test : undefined
  if (!next || !certs || another) return {}
  // only the day of the next one is kept, and somebody may have put that a little out
  const about = addMonths(next, -every - 3)
  const after = (c: Dated) => wentOut(c) >= about
  if (certs.some((c) => c.formId === 'eicr' && after(c))) return {}
  return Object.fromEntries(certs.filter((c) => c.due && TESTED.has(c.formId) && !after(c) && next > addMonths(c.due, Math.ceil(every / 2))).map((c) => [c.id, next]))
}
/** What is said to the creator, beside the day that a place was tested, of what the customer sees of it. */
export const theySee = (p: Pack, next: string, places: readonly (readonly Dated[])[]): string =>
  Object.keys(testedSince({ ...p, next_test: next }, places)).length
    ? 'They see the new day at once, and that the new report has not been shared with them yet. Share it once it is issued.'
    : 'What they see of their place goes by the last report shared with them. Share the new one once it is issued.'

/** When the next test is due, after one done on a day: when its certificate says, or so long after it as the package has it, or else the five years of a home that is let. */
export const nextTest = (p: Pick<Pack, 'test_every_months'>, on: string, due?: string): string => (due && due > on ? due : addMonths(on, p.test_every_months ?? 60))

/** The customer's place has been tested, and that is when the next one is due: nothing, if there is to be none. It can be put back. */
export async function tested(p: Pack, next: string, name: string, then: () => unknown): Promise<void> {
  const set = (day: string | null) => ask('people', { do: 'edit-package', id: p.id, name: p.name, covers: p.covers, months: p.test_every_months, next: day })
  await set(next)
  useStore.getState().toastWith(next ? `${name}’s next test is due ${fmtDate(next)} now` : `No next test is set for ${name}`, {
    label: 'Undo',
    run: () =>
      void set(p.next_test)
        .then(() => useStore.getState().toast('Put back'))
        .catch(() => useStore.getState().toast('It could not be put back just now. You can change it under People.', 6000))
        .then(then),
  })
  await then()
}

/** A package with a test to see to: it is due, or it has been done and the package does not know. */
export interface DueTest {
  pack: Pack
  name: string
  phone: string
  test?: Test
}
/** For the creator: the tests to see to, and whoever has had a build shared with them and has no way in to see it. */
export const useDue = create<{ tests: DueTest[]; noWayIn: { email: string; name: string }[]; at: number }>(() => ({ tests: [], noWayIn: [], at: 0 }))

const rows = <T>(r: { data: unknown; error: { message: string } | null }): T[] => {
  if (r.error) throw new Error(r.error.message)
  return (r.data as T[] | null) ?? []
}

/** A hundred at a time: what is asked for goes in the address of the question, and there is a limit to how long that can be. */
const inParts = async <T>(all: readonly string[], ask: (some: string[]) => Promise<T[]>): Promise<T[]> => {
  const each = [...new Set(all)]
  return (await Promise.all(Array.from({ length: Math.ceil(each.length / 100) }, (_, i) => ask(each.slice(i * 100, i * 100 + 100))))).flat()
}

/** Look again, though not every time Home is gone to: it changes by the day. */
export async function lookForDue(now = false): Promise<void> {
  if (useAccount.getState().me?.role !== 'creator' || (!now && Date.now() - useDue.getState().at < 600_000)) return
  useDue.setState({ at: Date.now() })
  try {
    const [packs, copies] = await Promise.all([
      db.from('packages').select('*').eq('status', 'active').not('next_test', 'is', null).order('next_test').limit(200).then(rows<Pack>),
      db.from('copies').select('firm_id,job_id,customer_email,to_name').limit(1000).then(rows<{ firm_id: ID; job_id: ID; customer_email: string; to_name: string }>),
    ])
    const theirs = copies.filter((c) => packs.some((p) => p.customer_email === c.customer_email))
    const [people, jobs] = await Promise.all([
      inParts(
        [...packs, ...copies].map((x) => x.customer_email),
        (some) => db.from('profiles').select('email,name,phone').in('email', some).then(rows<{ email: string; name: string; phone: string }>) as Promise<{ email: string; name: string; phone: string }[]>,
      ),
      inParts(
        theirs.map((c) => c.job_id),
        (some) => db.from('jobs').select('firm_id,id,meta').in('id', some).is('deleted_at', null).then(rows<JobLine>) as Promise<JobLine[]>,
      ),
    ])
    const soon = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
    const tests = packs.flatMap((pack): DueTest[] => {
      const who = people.find((x) => x.email === pack.customer_email)
      const last = lastTest(jobs.filter((j) => theirs.some((c) => c.customer_email === pack.customer_email && c.job_id === j.id && c.firm_id === j.firm_id)), pack.test_every_months)
      const test = isNewTest(pack, last) ? last : undefined
      return test || pack.next_test! <= soon ? [{ pack, name: who?.name || pack.customer_email, phone: who?.phone ?? '', test }] : []
    })
    const { index } = useStore.getState()
    const noWayIn = [...new Set(copies.map((c) => c.customer_email))].filter((x) => !people.some((p) => p.email === x)).map((email) => ({ email, name: copies.find((c) => c.customer_email === email && c.to_name)?.to_name ?? nameFor(email, index) }))
    useDue.setState({ tests, noWayIn })
  } catch (e) {
    useDue.setState({ at: 0 })
    console.warn('What is due could not be looked for:', e)
  }
}

/** What a client with this address is called on any of the jobs here. */
export const nameFor = (email: string, index: readonly Partial<ProjectMeta>[]): string => index.find((m) => m.client && tidy(m.client.email) === email && m.client.name.trim())?.client!.name.trim() ?? ''

export const isLate = (p: Pick<Pack, 'next_test'>): boolean => !!p.next_test && p.next_test < today()
