// What things go by when the AI talks about them. A job has its number, and people and clients have their names. Everything else goes by a
// letter for what it is and the end of its id: v:3fa9c1 for a visit. Short, so that a long list costs little to send, and the same each time.
//
// Somebody says "the Patel job" and "Sam", and it is for this to know which is meant. Where more than one fits none of them is taken:
// they are all named, and it is asked which.

import { listOf, useCp } from '../data/store'
import { clientOf, inOneList, jobMatches, matches, placeOf, plainName, STATUS, town } from '../model/jobs'
import type { All, Client, ID, Job, Staff, Tables } from '../model/types'
import { useNav } from '../ui/nav'
import { no, text, textsOf } from './said'

const LETTER = { visits: 'v', times: 'h', notes: 'n', tasks: 'c', scenes: 's', materials: 'm', bills: 'b', costs: 'e', charges: 'i', payments: 'p', certs: 'f', leave: 'l', todos: 'k', posts: 'a', kit: 'q', clients: 'u', files: 'd', quotes: 'o' } as const
export type Called = keyof typeof LETTER
const TABLE = Object.fromEntries(Object.entries(LETTER).map(([t, l]) => [l, t])) as Record<string, Called>

const LONG = 6
const endOf = (id: ID) => id.slice(-LONG)
const ends = new WeakMap<object, Map<string, number>>()
/** How many of them end alike. */
function alike(rows: Record<ID, unknown>): Map<string, number> {
  let n = ends.get(rows)
  if (!n) {
    ends.set(rows, (n = new Map()))
    for (const id of Object.keys(rows)) n.set(endOf(id), (n.get(endOf(id)) ?? 0) + 1)
  }
  return n
}
export const ref = (all: All, t: Called, id: ID): string => `${LETTER[t]}:${(alike(all[t]).get(endOf(id)) ?? 0) > 1 ? id : endOf(id)}`

/** The thing that is meant by one of them, however it was copied out. Nothing, where there is none. */
export function found(all: All, v: unknown, only?: readonly Called[]): { t: Called; id: ID } | undefined {
  const m = /^\s*\[?([a-z]):\s*([\w-]{6,})\]?\s*$/i.exec(String(v ?? ''))
  const t = m && TABLE[m[1].toLowerCase()]
  if (!t || (only && !only.includes(t))) return undefined
  const some = Object.keys(all[t]).filter((id) => id.toLowerCase().endsWith(m[2].toLowerCase()))
  return some.length === 1 ? { t, id: some[0] } : undefined
}
/** The same for what has to be there. `what`: what it is called. */
export function the<T extends Called>(all: All, v: unknown, t: T, what: string): Tables[T] {
  const got = found(all, v, [t])
  return got ? (all[t][got.id] as Tables[T]) : no(text(v) ? `There is no ${what} ${String(v)}. Read them again, and give its reference as it is there.` : `Say which ${what} with its reference.`)
}

// ── people ──

const me = () => useCp.getState().me
export const nameOf = (all: All, id: ID | null | undefined): string => (id ? all.staff[id]?.name || 'somebody who has left' : 'nobody')
/** The names in a line, in the order that people are listed everywhere else. */
export const namesOf = (all: All, ids: readonly ID[]): string => ids.map((id) => nameOf(all, id)).join(', ')
const ME = /^(me|myself|i|mine|my own|us)$/i

/** Somebody who works there. `gone`: somebody who has left will do as well, as what they did is still there. */
export function person(all: All, v: unknown, gone = false): Staff {
  const name = text(v) ?? no('Say who, by name.')
  if (ME.test(name)) return all.staff[me().id] ?? no('They are not one of the people who work there.')
  const everybody = listOf(all, 'staff')
  const key = plainName(name)
  const here = everybody.filter((s) => s.active)
  const fits = [(s: Staff) => plainName(s.name) === key, (s: Staff) => plainName(s.name).split(' ')[0] === key, (s: Staff) => matches(name, s.name)]
  for (const fit of fits) {
    const some = here.filter(fit)
    if (some.length === 1) return some[0]
    if (some.length) no(`More than one person fits "${name}": ${some.map((s) => s.name).join(', ')}. Ask which of them is meant.`)
  }
  const left = everybody.filter((s) => !s.active && fits.some((fit) => fit(s)))
  if (gone && left.length === 1) return left[0]
  return no(left.length ? `${left[0].name} does not work there any more.` : `Nobody who works there is called "${name}". There is ${here.map((s) => s.name).join(', ')}.`)
}
export const people = (all: All, v: unknown): ID[] => [...new Set(textsOf(v).map((x) => person(all, x).id))]

// ── clients ──

const inShort = (c: Client) => [c.name, town(c)].filter(Boolean).join(', ')
const A_FEW = 8
const some = (list: string[]) => `${list.slice(0, A_FEW).join(' · ')}${list.length > A_FEW ? ` · and ${list.length - A_FEW} more` : ''}`
/** Somebody that work is done for. */
export function client(all: All, v: unknown): Client {
  const name = text(v) ?? no('Say which client, by name.')
  const by = found(all, name, ['clients'])
  if (by) return all.clients[by.id]
  const list = listOf(all, 'clients')
  const key = plainName(name)
  const fits = [(c: Client) => !c.archived && plainName(c.name) === key, (c: Client) => !c.archived && matches(name, c.name, c.contact), (c: Client) => matches(name, c.name, c.contact, c.phone, c.phone2, c.email, c.address, c.postcode)]
  for (const fit of fits) {
    const are = list.filter(fit)
    if (are.length === 1) return are[0]
    if (are.length) no(`More than one client fits "${name}": ${some(are.map((c) => `${inShort(c)} (${ref(all, 'clients', c.id)})`))}. Say which.`)
  }
  return no(`No client fits "${name}". Look with cp_read clients, in case it is spelt another way.`)
}

// ── jobs ──

/** A job in a few words: its number, what it is and who it is for. */
export function jobWords(all: All, j: Job): string {
  const c = clientOf(j, all.clients)
  return [j.number, j.title || j.kind, [c?.name, town(placeOf(j, c))].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
}
/** The same in the middle of a sentence. */
export const jobNamed = (all: All, id: ID | null | undefined): string => {
  const j = all.jobs[id ?? '']
  return j ? [j.number, j.title || j.kind].filter(Boolean).join(' ') : 'no job'
}
/** The one that is on the screen. */
export const jobHere = (all: All): Job | undefined => {
  const { at } = useNav.getState()
  return at.page === 'job' ? all.jobs[at.id ?? ''] : undefined
}
const tail = (number: string) => /(\d+)\D*$/.exec(number)?.[1].replace(/^0+(?=\d)/, '')

/** The job that is meant. Left out, it is the one on their screen. */
export function job(all: All, v: unknown): Job {
  const said = text(v)
  if (!said) return jobHere(all) ?? no('Say which job with job: no job is open on their screen.')
  const list = listOf(all, 'jobs')
  const only = (fits: Job[]): Job | undefined => {
    if (fits.length > 1) no(`More than one job fits "${said}": ${some(fits.sort(inOneList).map((j) => `${jobWords(all, j)} (${STATUS[j.status].name})`))}. Say which by its number.`)
    return fits[0]
  }
  const key = said.replace(/^#/, '').toUpperCase()
  const exact = list.filter((j) => j.number.toUpperCase() === key)
  if (exact.length) return only(exact)!
  // 42, or job 42, for JOB-27-0042
  const n = /^(?:job\s*)?#?(\d{1,7})$/i.exec(said)?.[1].replace(/^0+(?=\d)/, '')
  const byNumber = n ? list.filter((j) => tail(j.number) === n) : []
  if (byNumber.length) return only(byNumber)!
  return only(list.filter((j) => jobMatches(said, j, clientOf(j, all.clients)))) ?? no(me().boss ? `No job fits "${said}". Look for it with cp_find, which looks in the archive as well.` : `None of their jobs fits "${said}". They only see the ones they are on.`)
}
