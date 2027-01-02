// Adding something new, and searching for anything there is.

import { Archive, Award, Briefcase, CalendarOff, CalendarPlus, Camera, CheckCheck, Clock, FileBadge, FilePlus, FileText, ListTodo, type LucideIcon, Megaphone, MessageSquareText, Package, ReceiptText, UserRoundPlus, Wallet } from 'lucide-react'
import { type ReactNode, useDeferredValue, useMemo, useState } from 'react'
import { listOf, useCp, useMakes, useMe, useNewest } from '../data/store'
import { archive, findIn, isPutAway } from '../model/archive'
import { byNewest, called, certMatches, certName, clientOf, inOneList, jobMatches, matches } from '../model/jobs'
import { type Doc, docMatches, nameOf as docName } from '../model/documents'
import type { All, Cert } from '../model/types'
import { full } from '../model/when'
import { useDocs } from '../ui/docs'
import { Dotted, JobLine } from '../ui/jobbits'
import { Face, Item, Search, Sheet } from '../ui/kit'
import { close, go, open, type Page } from '../ui/nav'
import { waysFor } from '../ui/ways'
import { AddPerson, AskLeave, BookIn, CertForm, ClientForm, CostForm, DoneJob, GiveAward, MaterialForm, NewDocument, NewJob, PhotosFor, PostForm, ReceiptForm, TimeForm } from './later'
import { GiveFeedback } from './Feedback'
import { TodoForm } from './Tasks'

export function QuickAdd() {
  const me = useMe()
  const makes = useMakes()
  const newest = useNewest()
  const things: [string, LucideIcon, () => ReactNode][] = me.boss
    ? [
        ['Job', FilePlus, () => <NewJob />],
        ['Job already completed', CheckCheck, () => <DoneJob />],
        ['Quote, invoice or job report', FileText, () => <NewDocument />],
        ['Scheduled visit', CalendarPlus, () => <BookIn />],
        ...(newest ? ([['Task', ListTodo, () => <TodoForm />]] as [string, LucideIcon, () => ReactNode][]) : []),
        ['Client', Briefcase, () => <ClientForm done={(id) => go('client', { id })} />],
        ['Job photos', Camera, () => <PhotosFor />],
        ['Receipt or supplier invoice', ReceiptText, () => <ReceiptForm />],
        ['Material required', Package, () => <MaterialForm as="needed" />],
        ['Certificate', FileBadge, () => <CertForm />],
        ['Timesheet entry', Clock, () => <TimeForm />],
        ['Leave', CalendarOff, () => <AskLeave />],
        ['Announcement', Megaphone, () => <PostForm />],
        ['Individual bonus', Award, () => <GiveAward />],
        ['Employee', UserRoundPlus, () => <AddPerson />],
        ['App feedback', MessageSquareText, () => <GiveFeedback />],
      ]
    : [
        ...(makes ? ([['Quote, invoice or job report', FileText, () => <NewDocument />], ['Job already completed', CheckCheck, () => <DoneJob />]] as [string, LucideIcon, () => ReactNode][]) : []),
        ['Job photos', Camera, () => <PhotosFor />],
        ['Receipt or supplier invoice', ReceiptText, () => <ReceiptForm />],
        ['Material required', Package, () => <MaterialForm as="needed" />],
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
/** Who a certificate is for: whoever its job is for, or whoever it is on file for. */
const whose = (all: All, x: Cert) => (x.job_id ? clientOf(all.jobs[x.job_id], all.clients) : all.clients[x.client_id ?? ''])
/** Everything with these words in it, a kind at a time. With nothing typed, the latest jobs. */
function look(all: All, boss: boolean, docs: readonly Doc[], what: string) {
  const t = what.trim()
  const jobs = listOf(all, 'jobs')
  if (!t) return { jobs: [...jobs].sort(byNewest).slice(0, 5), old: [], clients: [], staff: [], certs: [], docs: [], ways: [] }
  return {
    // one that is still to be done comes before any that is finished, as there is only room for so many
    jobs: jobs.filter((j) => !(boss && isPutAway(j)) && jobMatches(t, j, clientOf(j, all.clients))).sort(inOneList).slice(0, 8),
    // the archive is looked through down to the words in the notes
    old: boss ? archive(all).flatMap((f) => { const hits = findIn(all, f, t); return hits ? [{ f, hits }] : [] }).sort((a, b) => a.hits.length - b.hits.length).slice(0, 8) : [],
    clients: boss ? listOf(all, 'clients').filter((c) => matches(t, c.name, c.contact, c.phone, c.phone2, c.email, c.address, c.postcode)).slice(0, 5) : [],
    staff: listOf(all, 'staff').filter((s) => matches(t, s.name, s.title)).slice(0, 5),
    certs: listOf(all, 'certs').filter((x) => certMatches(t, x, all.jobs[x.job_id ?? ''], whose(all, x))).sort((a, b) => ((a.issued_on ?? '') < (b.issued_on ?? '') ? 1 : -1)).slice(0, 5),
    // the certificates that are here are found by themselves
    docs: docs.filter((d) => !(d.kind === 'certificate' && d.from === 'certiphase') && docMatches(t, d)).slice(0, 8),
    ways: waysFor(boss).flatMap((g) => g.ways).filter((w) => matches(t, w.name, w.also)).slice(0, 4),
  }
}
const NONE: readonly Doc[] = []
/** One place to look for anything: a job, a client, a person, a document or a page. */
export function Find() {
  const me = useMe()
  const [typed, setTyped] = useState('')
  // what is typed shows at once, and what is found follows it
  const find = useDeferredValue(typed)
  const all = useCp((s) => s.all)
  const every = useDocs()
  const docs = useMakes() ? every : NONE
  const got = useMemo(() => look(all, me.boss, docs, find), [all, me.boss, docs, find])
  const to = (page: Page, id?: string, tab?: string) => go(page, { id, ...(tab ? { tab } : {}) })
  const toCert = (x: Cert) => (x.job_id ? to('job', x.job_id, 'certs') : to('client', x.client_id ?? undefined))
  /** Enter opens whatever comes first, for what has been typed by then. */
  const enter = () => {
    const { jobs: [j], old: [o], clients: [c], staff: [s], certs, docs: [d], ways: [w] } = typed === find ? got : look(all, me.boss, docs, typed)
    // the whole number of one is asking for that one, though the job that it is on is found by it as well
    const whole = certs.find((x) => x.number && x.number.toLowerCase() === typed.trim().toLowerCase())
    const x = whole ?? certs[0]
    const paper = d?.number && d.number.toLowerCase() === typed.trim().toLowerCase() && !j ? d : undefined
    if (whole) toCert(whole)
    else if (paper) to('documents', paper.key)
    else if (j ?? o) to('job', (j ?? o.f.job).id)
    else if (c) to('client', c.id)
    else if (s) to(me.boss ? 'person' : 'team', s.id)
    else if (x) toCert(x)
    else if (d) to('documents', d.key)
    else if (w) to(w.page)
  }
  const none = find.trim() && !Object.values(got).some((x) => x.length)
  return (
    <Sheet title="Search" form={enter}>
      <Search value={typed} set={setTyped} autoFocus placeholder={me.boss ? 'Job number, client, document or person' : 'Job number, certificate or colleague'} />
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
                <span className="cp-b cp-cut2">{called(f.job, f.client)}</span>
                <span className="cp-2 cp-sm cp-cut2">{[f.job.number, f.client?.name].filter(Boolean).join(' · ')} · <span style={{ whiteSpace: 'nowrap' }}>{full(f.on)}</span></span>
                {hits.slice(0, 1).map((h) => <span key={h.where} className="cp-found"><b>{h.where}:</b> {h.words}</span>)}
              </span>
            </Item>
          ))}
        </Part>
      )}
      {got.clients.length > 0 && <Part name="Clients">{got.clients.map((c) => <Item key={c.id} press={() => to('client', c.id)}><Briefcase size={16} /><span className="cp-grow"><span className="cp-b cp-cut2">{c.name}</span></span><span className="cp-2 cp-sm">{c.postcode}</span></Item>)}</Part>}
      {got.staff.length > 0 && <Part name="Employees">{got.staff.map((s) => <Item key={s.id} press={() => to(me.boss ? 'person' : 'team', s.id)}><Face who={s.id} size="s" /><span className="cp-grow cp-b">{s.name}</span><span className="cp-2 cp-sm">{s.title}</span></Item>)}</Part>}
      {got.certs.length > 0 && <Part name="Certificates">{got.certs.map((x) => (
        <Item key={x.id} press={() => toCert(x)}>
          <FileBadge size={16} />
          <span className="cp-grow">
            <span className="cp-b cp-cut2">{certName(x)}</span>
            <span className="cp-2 cp-sm cp-cut2"><Dotted of={[whose(all, x)?.name, x.issued_on && full(x.issued_on)]} /></span>
          </span>
        </Item>
      ))}</Part>}
      {got.docs.length > 0 && <Part name="Documents">{got.docs.map((d) => (
        <Item key={d.key} press={() => to('documents', d.key)}>
          <FileText size={16} />
          <span className="cp-grow">
            <span className="cp-b cp-cut2">{docName(d)}</span>
            <span className="cp-2 cp-sm cp-cut2"><Dotted of={[d.job_no && `Job ${d.job_no}`, d.who, d.on && full(d.on)]} /></span>
          </span>
        </Item>
      ))}</Part>}
      {got.ways.length > 0 && <Part name="Pages">{got.ways.map((w) => <Item key={w.page} press={() => to(w.page)}><w.icon size={16} /><span className="cp-grow cp-b">{w.name}</span></Item>)}</Part>}
      {none && <p className="cp-2" style={{ textAlign: 'center', padding: 20 }}>No results. Try part of a name, job number or postcode.</p>}
    </Sheet>
  )
}
