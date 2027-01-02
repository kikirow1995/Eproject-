// What the app says to the AI along with everything that somebody says to it: the day, who they are, who works there, what is on their screen
// and what is waiting for them. Nobody is asked what they mean by "tomorrow" or "this job".

import { onNow } from '../data/acts'
import { choicesNow, listOf, useCp } from '../data/store'
import { clientOf } from '../model/jobs'
import { offOn } from '../model/leave'
import type { All } from '../model/types'
import { addDays, dayOf, full, long, monday, timeOf, today } from '../model/when'
import { HELD } from '../ui/photos'
import { countsIn } from '../ui/counts'
import { isHere, useNav } from '../ui/nav'
import { titleOf } from '../ui/ways'
import { many, on } from './lines'
import { TABS } from './open'
import { jobNamed, jobWords, nameOf, ref } from './refs'

/** What is on their screen. */
function seen(all: All, boss: boolean): string {
  if (!isHere()) return 'On their screen: another part of the app, and nothing of Certiphase.'
  const { at, sheets } = useNav.getState()
  const title = titleOf(at.page, boss)
  const job = at.page === 'job' ? all.jobs[at.id ?? ''] : undefined
  const more = job
    ? `${jobWords(all, job)}${at.tab ? `, its page ${Object.entries(TABS).find(([, t]) => t === at.tab)?.[0] ?? 'Overview'}` : ''}. This is the job that is meant where none is named`
    : at.page === 'client' ? [all.clients[at.id ?? '']?.name, at.id && all.clients[at.id] && ref(all, 'clients', at.id)].filter(Boolean).join(' ')
    : at.page === 'person' ? nameOf(all, at.id) : [at.page === 'times' && at.id && nameOf(all, at.id), at.day && on(at.day)].filter(Boolean).join(', ')
  return `On their screen: ${title}${more ? `: ${more}` : ''}.${sheets.length ? ' Something is open over it, perhaps half filled in.' : ''}`
}
/** What there is a number on in the menu. */
function waiting(all: All, me: { id: string; boss: boolean }): string {
  const n = countsIn(all, me.id, me.boss)
  const some = me.boss
    ? [n.jobs && `${many(n.jobs, 'job')} to schedule or go back to`, n.times && `${many(n.times, 'week')} of hours to approve`, n.leave && `${many(n.leave, 'request')} for leave`, n.costs && `${many(n.costs, 'expense')} to approve`, n.bills && `${many(n.bills, 'supplier invoice')} to check`, n.tasks && `${many(n.tasks, 'task')}`, n.kit && `${many(n.kit, 'thing')} about vehicles and equipment`]
    : [n.times && `${many(n.times, 'query', 'queries')} about their hours`, n.tasks && many(n.tasks, 'task'), n.board && `${many(n.board, 'announcement')} to read`, n.papers && `${many(n.papers, 'document')} to read`, n.kit && 'an equipment list to sign']
  const are = some.filter(Boolean)
  return are.length ? `Waiting for them: ${are.join(', ')}. cp_read today has them.` : ''
}
export function says(): string {
  const { me, all, online, queue, phase } = useCp.getState()
  const day = today()
  const mine = all.staff[me.id]
  const { company } = choicesNow()
  const people = listOf(all, 'staff').filter((s) => s.active)
  const t = onNow(listOf(all, 'times'), me.id)
  const here = clientOf(all.jobs[t?.job_id ?? ''], all.clients)
  const off = me.boss ? [...new Set(offOn(listOf(all, 'leave'), day).map((l) => l.staff_id))].map((id) => nameOf(all, id)) : []
  return [
    `It is ${long(day)} ${day.slice(0, 4)}, ${timeOf(new Date())}. Monday is ${full(addDays(monday(day), monday(day) === day ? 0 : 7))}.`,
    `They are ${mine?.name ?? me.name}, ${me.boss ? 'the creator' : `who works there${mine?.title ? ` as ${mine.title}` : ''}`}.${company.name ? ` The company is ${company.name}.` : ''} They are on a ${HELD ? 'phone or a tablet' : 'computer'}.`,
    people.length > 1 && `Who works there: ${people.slice(0, 60).map((s) => `${s.name}${s.boss ? ' (the creator)' : ''}`).join(', ')}.`,
    off.length > 0 && `Off today: ${off.join(', ')}.`,
    seen(all, me.boss),
    t && `They are clocked in${t.job_id ? ` to ${jobNamed(all, t.job_id)}${here ? ` for ${here.name}` : ''}` : ''} since ${timeOf(t.starts)}${dayOf(t.starts) === day ? '' : ` on ${on(dayOf(t.starts))}`}.`,
    waiting(all, me),
    phase !== 'ready' && 'What is here is still being fetched, so some of it may be missing.',
    !online && `There is no signal on this device: what is here is as it was last fetched${queue.length ? ', and some of what they did has not been sent yet' : ''}.`,
  ].filter(Boolean).join('\n')
}
