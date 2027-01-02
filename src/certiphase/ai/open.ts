// Getting about for them: a page that is opened, and the feedback sheet with what they said on it.

import { createElement } from 'react'
import { listOf, useCp } from '../data/store'
import type { FeedbackKind } from '../model/feedback'
import { plain } from '../model/jobs'
import type { All } from '../model/types'
import { dayOf } from '../model/when'
import { GiveFeedback } from '../pages/Feedback'
import { go, isHere, open, type Page, type Place, useNav } from '../ui/nav'
import { waysFor } from '../ui/ways'
import type { Did, Doing } from './doing'
import { on } from './lines'
import { type Called, client, found, job, jobNamed, nameOf, person } from './refs'
import { type Bag, day, need, No, no, oneOf, text } from './said'

/** What the pages of a job are called, and what they go by. */
export const TABS: Record<string, string> = { Overview: 'job', Notes: 'notes', Photos: 'photos', Materials: 'materials', Labour: 'time', Certificates: 'certs', Financials: 'money', Activity: 'history' }
const ONLY_BOSS = ['money', 'history']
const MORE: [string, Page][] = [['Notifications', 'alerts'], ['My profile', 'me'], ['Menu', 'more']]
const pages = (): [string, Page][] => [...waysFor(useCp.getState().me.boss).flatMap((g) => g.ways.map((w): [string, Page] => [w.name, w.page])), ...MORE]
/** The same whether there is one of them or several, and however it is spelt. */
const bare = (s: string) => plain(s).replace(/\b(the|page|my|tab)\b/g, ' ').replace(/s\b/g, '').replace(/\s+/g, ' ').trim()

/** Where something is, that was read and has a reference. */
function placeOf(all: All, t: Called, id: string): Place {
  const { boss } = useCp.getState().me
  const on_ = (job_id: string | null | undefined, tab: string, other: Place): Place => (job_id && all.jobs[job_id] ? { page: 'job', id: job_id, tab } : other)
  switch (t) {
    case 'visits': return { page: 'calendar', tab: 'day', day: dayOf(all.visits[id].starts) }
    case 'times': return { page: 'times', ...(boss ? { id: all.times[id].staff_id } : {}), day: dayOf(all.times[id].starts) }
    case 'notes': return on_(all.notes[id].job_id, 'notes', { page: 'jobs' })
    case 'tasks': return on_(all.tasks[id].job_id, 'job', { page: 'jobs' })
    case 'scenes': return on_(all.scenes[id].job_id, 'job', { page: 'jobs' })
    case 'materials': return on_(all.materials[id].job_id, 'materials', { page: 'jobs' })
    case 'bills': return on_(all.bills[id].job_id, 'materials', { page: boss ? 'bills' : 'costs' })
    case 'charges': return on_(all.charges[id].job_id, 'money', { page: 'jobs' })
    case 'payments': return on_(all.payments[id].job_id, 'money', { page: 'jobs' })
    case 'certs': return on_(all.certs[id].job_id, 'certs', { page: 'certs' })
    case 'files': return on_(all.files[id].job_id, 'photos', { page: 'papers' })
    case 'clients': return boss ? { page: 'client', id } : { page: 'jobs' }
    case 'todos': return { page: 'tasks', id }
    case 'quotes': return { page: 'documents', id }
    case 'costs': return { page: 'costs' }
    case 'leave': return { page: 'leave' }
    case 'posts': return { page: 'board' }
    case 'kit': return { page: 'kit' }
  }
}
/** Whatever it finds, unless it was not to be found. */
const attempt = (find: () => Place | undefined): Place | undefined => {
  try {
    return find()
  } catch (e) {
    if (e instanceof No) return undefined
    throw e
  }
}
function wanted(all: All, said: string): Place {
  const { boss } = useCp.getState().me
  const ways = pages()
  const same = ways.find(([name]) => bare(name) === bare(said))
  if (same) return { page: same[1] }
  const got = found(all, said)
  if (got) return placeOf(all, got.t, got.id)
  const near = ways.filter(([name]) => bare(name).split(' ').includes(bare(said)) || bare(said).split(' ').includes(bare(name)))
  const id = attempt(() => ({ page: 'job', id: job(all, said).id }))
  if (id) return id
  if (near.length === 1) return { page: near[0][1] }
  return (
    (boss && (attempt(() => ({ page: 'client', id: client(all, said).id })) ?? attempt(() => ({ page: 'person', id: person(all, said, true).id })))) ||
    no(`There is no page, job${boss ? ', client or employee' : ''} that fits "${said}", or more than one does. The pages are ${ways.map(([name]) => name).join(', ')}.`)
  )
}
/** Where a name in an answer leads: a page here, a job by its number or, for the creator, a client or an employee. Only by all of what it goes by, as anything less would be a guess. */
export function wayTo(words: string): Place | undefined {
  const { all, me } = useCp.getState()
  const said = plain(words).trim()
  if (!said) return undefined
  const page = pages().find(([name]) => plain(name) === said)
  if (page) return { page: page[1] }
  const job_ = listOf(all, 'jobs').find((j) => !!j.number && (said === plain(j.number) || new RegExp(`^${plain(j.number).replace(/[^\w\s]/g, '\\$&')}[\\s,:·(]`).test(said)))
  if (job_) return { page: 'job', id: job_.id }
  if (!me.boss) return undefined
  const one = <T extends { id: string; name: string }>(list: readonly T[]) => {
    const fit = list.filter((x) => plain(x.name).trim() === said)
    return fit.length === 1 ? fit[0].id : undefined
  }
  const [who, them] = [one(listOf(all, 'clients')), one(listOf(all, 'staff'))]
  // where both have the name there is no telling which of them is meant
  return who && them ? undefined : who ? { page: 'client', id: who } : them ? { page: 'person', id: them } : undefined
}
const here = () => void (!isHere() && no('They have gone to another part of the app, so nothing can be opened for them here. Say where it is.'))

export function openPage(x: Bag, d: Doing): Did {
  here()
  const all = d.all()
  const said = need(text(x.page), 'Say which page.')
  const to = wanted(all, said)
  const tab = text(x.tab)
  if (tab && to.page === 'job') {
    const is = Object.entries(TABS).find(([name]) => bare(name) === bare(tab))?.[1] ?? no(`The pages of a job are ${Object.keys(TABS).join(', ')}.`)
    if (!useCp.getState().me.boss && ONLY_BOSS.includes(is)) no('Only the creator has that page.')
    to.tab = is
  }
  const on_ = day(x.day, 'day')
  if (on_ && (to.page === 'calendar' || to.page === 'times')) Object.assign(to, { day: on_, ...(to.page === 'calendar' ? { tab: 'day' } : {}) })
  const { sheets } = useNav.getState()
  if (sheets.length) no('Something is open over the page, and what is half filled in on it would be lost by going somewhere else. Ask them to close it first, or say where it is.')
  const { page, ...more } = to
  go(page, more)
  d.means.aside?.()
  const name = pages().find(([, p]) => p === page)?.[0]
  const what = page === 'job' ? [jobNamed(all, to.id), Object.entries(TABS).find(([, t]) => t === to.tab)?.[0]].filter(Boolean).join(', ') : page === 'client' ? all.clients[to.id!]?.name : page === 'person' ? nameOf(all, to.id) : [name, to.page === 'documents' && to.id && all.quotes[to.id]?.number, to.day && on(to.day)].filter(Boolean).join(', ')
  return { text: `It is on their screen: ${what}.`, did: `Opened ${what}` }
}

const KINDS: FeedbackKind[] = ['problem', 'idea', 'improvement', 'question']
export function feedback(x: Bag, d: Doing): Did {
  here()
  const words = need(text(x.words), 'Say what is to be on it, in words.')
  open(createElement(GiveFeedback, { kind: oneOf(x.kind, KINDS, 'kind') ?? 'idea', words: words.slice(0, 4000) }))
  d.means.aside?.()
  return { text: 'The feedback sheet is open with that on it. Nothing has been sent: they look it over, and press Send feedback themselves.', did: 'Wrote it on the feedback sheet' }
}
