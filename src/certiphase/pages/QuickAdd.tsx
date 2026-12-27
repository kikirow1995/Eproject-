// Adding something new, and searching for anything there is.

import { Archive, Award, Briefcase, CalendarOff, CalendarPlus, Camera, Clock, FileBadge, FilePlus, ListTodo, type LucideIcon, Megaphone, MessageSquareText, ReceiptText, UserRoundPlus, Wallet } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { useCp, useMe, useNewest, useRows } from '../data/store'
import { archive, findIn, isPutAway } from '../model/archive'
import { byNewest, called, clientOf, jobMatches, matches } from '../model/jobs'
import { full } from '../model/when'
import { JobLine } from '../ui/jobbits'
import { Face, Item, Search, Sheet } from '../ui/kit'
import { close, go, open, type Page } from '../ui/nav'
import { waysFor } from '../ui/ways'
import { GiveAward } from './Bonus'
import { BookIn } from './BookIn'
import { CertForm } from './CertForm'
import { PostForm } from './Company'
import { GiveFeedback } from './Feedback'
import { ClientForm, NewJob } from './JobForm'
import { PhotosFor } from './JobSheets'
import { AskLeave } from './Leave'
import { CostForm } from './Money'
import { ReceiptForm } from './Receipt'
import { TodoForm } from './Tasks'
import { AddPerson } from './Team'
import { TimeForm } from './Times'

export function QuickAdd() {
  const me = useMe()
  const newest = useNewest()
  const things: [string, LucideIcon, () => ReactNode][] = me.boss
    ? [
        ['Job', FilePlus, () => <NewJob />],
        ['Scheduled visit', CalendarPlus, () => <BookIn />],
        ...(newest ? ([['Task for employees', ListTodo, () => <TodoForm />]] as [string, LucideIcon, () => ReactNode][]) : []),
        ['Client', Briefcase, () => <ClientForm done={(id) => go('client', { id })} />],
        ['Job photos', Camera, () => <PhotosFor />],
        ['Receipt or supplier invoice', ReceiptText, () => <ReceiptForm />],
        ['Certificate', FileBadge, () => <CertForm />],
        ['Timesheet entry', Clock, () => <TimeForm />],
        ['Leave', CalendarOff, () => <AskLeave />],
        ['Announcement', Megaphone, () => <PostForm />],
        ['Individual bonus', Award, () => <GiveAward />],
        ['Employee', UserRoundPlus, () => <AddPerson />],
        ['App feedback', MessageSquareText, () => <GiveFeedback />],
      ]
    : [
        ['Job photos', Camera, () => <PhotosFor />],
        ['Receipt or supplier invoice', ReceiptText, () => <ReceiptForm />],
        ['Certificate', FileBadge, () => <CertForm />],
        ['Mileage or other expense', Wallet, () => <CostForm />],
        ['Timesheet entry', Clock, () => <TimeForm />],
        ['Leave request', CalendarOff, () => <AskLeave />],
        ['App feedback', MessageSquareText, () => <GiveFeedback />],
      ]
  return (
    <Sheet title="New">
      <div className="cp-list cp-menu" style={{ margin: '-8px -18px' }}>
        {things.map(([name, Icon, node]) => (
          <Item key={name} go={false} press={() => (close(), open(node()))}>
            <Icon size={16} strokeWidth={1.8} />
            <span className="cp-grow cp-b">{name}</span>
          </Item>
        ))}
      </div>
    </Sheet>
  )
}

const Part = ({ name, children }: { name: string; children: ReactNode }) => (
  <section>
    <h3 className="cp-label" style={{ padding: '0 2px 6px' }}>{name}</h3>
    <div className="cp-card none"><div className="cp-list">{children}</div></div>
  </section>
)
/** One place to look for anything: a job, a client, a person, a certificate or a page. */
export function Find() {
  const me = useMe()
  const [find, setFind] = useState('')
  const all = useCp((s) => s.all)
  const jobs = useRows('jobs')
  const clients = useRows('clients')
  const staff = useRows('staff')
  const certs = useRows('certs')
  const got = useMemo(() => {
    const t = find.trim()
    if (!t) return { jobs: [...jobs].sort(byNewest).slice(0, 5), old: [], clients: [], staff: [], certs: [], ways: [] }
    return {
      jobs: jobs.filter((j) => !(me.boss && isPutAway(j)) && jobMatches(t, j, clientOf(j, all.clients))).sort(byNewest).slice(0, 8),
      // the archive is looked through down to the words in the notes
      old: me.boss ? archive(all).flatMap((f) => { const hits = findIn(all, f, t); return hits ? [{ f, hits }] : [] }).sort((a, b) => a.hits.length - b.hits.length).slice(0, 8) : [],
      clients: me.boss ? clients.filter((c) => matches(t, c.name, c.contact, c.phone, c.phone2, c.email, c.address, c.postcode)).slice(0, 5) : [],
      staff: staff.filter((s) => matches(t, s.name, s.title)).slice(0, 5),
      certs: certs.filter((c) => matches(t, c.number)).slice(0, 5),
      ways: waysFor(me.boss).flatMap((g) => g.ways).filter((w) => matches(t, w.name)).slice(0, 4),
    }
  }, [find, jobs, clients, staff, certs, all, me.boss])
  const to = (page: Page, id?: string, tab?: string) => go(page, { id, ...(tab ? { tab } : {}) })
  const first = got.jobs[0] ? () => to('job', got.jobs[0].id) : got.old[0] ? () => to('job', got.old[0].f.job.id) : got.clients[0] ? () => to('client', got.clients[0].id) : got.staff[0] ? () => to('person', got.staff[0].id) : got.ways[0] ? () => to(got.ways[0].page) : undefined
  const none = find.trim() && !Object.values(got).some((x) => x.length)
  return (
    <Sheet title="Search" form={() => first?.()}>
      <Search value={find} set={setFind} autoFocus placeholder={me.boss ? 'Job number, client, address or employee' : 'Job number, address or colleague'} />
      {got.jobs.length > 0 && (
        <Part name={find.trim() ? 'Jobs' : 'Recent jobs'}>
          {got.jobs.map((j) => (
            <JobLine key={j.id} job={j} press={() => to('job', j.id)} />
          ))}
        </Part>
      )}
      {got.old.length > 0 && (
        <Part name="Job archive">
          {got.old.map(({ f, hits }) => (
            <Item key={f.job.id} press={() => to('job', f.job.id)}>
              <Archive size={16} />
              <span className="cp-grow">
                <span className="cp-b cp-cut" style={{ display: 'block' }}>{called(f.job, f.client)}</span>
                <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>{[f.job.number, f.client?.name, full(f.on)].filter(Boolean).join(' · ')}</span>
                {hits.slice(0, 1).map((h) => <span key={h.where} className="cp-found"><b>{h.where}:</b> {h.words}</span>)}
              </span>
            </Item>
          ))}
        </Part>
      )}
      {got.clients.length > 0 && <Part name="Clients">{got.clients.map((c) => <Item key={c.id} press={() => to('client', c.id)}><Briefcase size={16} /><span className="cp-grow cp-b cp-cut">{c.name}</span><span className="cp-2 cp-sm">{c.postcode}</span></Item>)}</Part>}
      {got.staff.length > 0 && <Part name="Employees">{got.staff.map((s) => <Item key={s.id} press={() => to(me.boss ? 'person' : 'team', s.id)}><Face who={s.id} size="s" /><span className="cp-grow cp-b">{s.name}</span><span className="cp-2 cp-sm">{s.title}</span></Item>)}</Part>}
      {got.certs.length > 0 && <Part name="Certificates">{got.certs.map((c) => <Item key={c.id} press={() => (c.job_id ? to('job', c.job_id, 'certs') : to('client', c.client_id ?? undefined))}><FileBadge size={16} /><span className="cp-grow cp-b">{c.number}</span><span className="cp-2 cp-sm cp-cut">{c.kind}</span></Item>)}</Part>}
      {got.ways.length > 0 && <Part name="Pages">{got.ways.map((w) => <Item key={w.page} press={() => to(w.page)}><w.icon size={16} /><span className="cp-grow cp-b">{w.name}</span></Item>)}</Part>}
      {none && <p className="cp-2" style={{ textAlign: 'center', padding: 20 }}>No results. Try part of a name, job number or postcode.</p>}
    </Sheet>
  )
}
