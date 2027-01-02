// All the jobs, as a list or on a board, and finding one.

import { Archive, BriefcaseBusiness, CheckCheck, Columns3, FileInput, FileText, List, Plus } from 'lucide-react'
import { type CSSProperties, type ReactNode, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { remember, remembered } from '../data/kv'
import { add, del, listOf, theHost, useCp, useMe, useRows, useTeam } from '../data/store'
import type { Drawn } from '../host'
import { byFinished, called, clientOf, inOneList, inTurn, isDone, isLive, jobMatches, nextVisit, placeOf, STATUS, town, whoIs } from '../model/jobs'
import { isHourly, sentFor, worthOf } from '../model/charge'
import { owed, pounds } from '../model/money'
import { cutTo, inOrder, jobOf, nameOf } from '../model/there'
import type { All, ID, Job, Status } from '../model/types'
import { neverInvoiced, type Unpaid, type Waits, WAITS } from '../model/unpaid'
import { at as moment, dated, dayOf, full, month, near, short, timeOf, today } from '../model/when'
import { Tag, useWidth } from '../ui/brand'
import { Btn, Card, Chip, Choose, cls, Empty, Faces, Head, Note, oneOf, Pill, Search, Seg, Sheet, StatusPill, Tick, useSome } from '../ui/kit'
import { grab } from '../ui/drag'
import { JobRow } from '../ui/jobbits'
import { useDrawn } from '../ui/linked'
import { go, oops, open, say, turn, useNav, useShut } from '../ui/nav'
import { useDues, useOverdue } from '../ui/owing'
import { useUnpaid } from '../ui/income'
import { putJob } from './BookIn'
import { NewJob } from './JobForm'
import { DoneJob, NewDocument } from './later'

const WHICH = ['all', 'open', 'new', 'unfinished', 'finished', 'owed'] as const
type Which = (typeof WHICH)[number]
const fits = (j: Job, w: Which, owed_: ReadonlyMap<ID, Unpaid>): boolean => (w === 'open' ? isLive(j) : w === 'owed' ? owed_.has(j.id) : w === 'all' ? true : j.status === w)
/** The lists that are gone through for the money: what is still to be paid, and what has been completed and may not have been invoiced. */
type For = 'owed' | 'finished'
/** Each part of what is still to be paid, as the dashboard has it. */
const PART: Record<Waits, string> = { owed: 'Invoiced', ready: 'Not invoiced', going: 'Part done' }
const SENT = { none: 'Not invoiced', part: 'Part invoiced', all: 'Invoiced' }
const openFrom = (j: Job, list?: For) => go('job', { id: j.id, ...(list === 'owed' ? { tab: 'money' } : {}) })

export function Jobs() {
  const me = useMe()
  return me.boss ? <Every /> : <Mine />
}

function Every() {
  const all = useCp((s) => s.all)
  const jobs = useRows('jobs')
  const staff = useTeam()
  const at = useNav((s) => s.at)
  const which = oneOf(at.tab, WHICH)
  const [typed, setFind] = useState('')
  // what is typed shows at once, and what is found follows it
  const find = useDeferredValue(typed)
  const [who, setWho] = useState<ID | ''>('')
  const [board, setBoard] = useState(() => remembered('cp-jobs') === 'board')
  const [ref, w] = useWidth<HTMLDivElement>()
  const wide = w > 900
  const host = theHost()
  const unpaid = useUnpaid()
  /** Only those at one point on the way to being paid, or the ones that were archived with no invoice. */
  const [part, setPart] = useState<Waits | 'aside'>()
  const aside = useMemo(() => new Map(neverInvoiced(all).map((x) => [x.job, x])), [all])
  const from = part === 'aside' ? aside : unpaid
  const list = useMemo(() => {
    const some = jobs.filter((j) => (find ? true : fits(j, which, from)) && (!who || j.staff.includes(who)) && jobMatches(find, j, clientOf(j, all.clients)))
    // whoever should have paid the longest ago is the first to be asked about it
    if (which === 'owed' && !find) {
      const here = new Map(some.map((j) => [j.id, j]))
      return [...from.values()].flatMap((x) => (here.has(x.job) && (!part || part === 'aside' || x.in[part] !== undefined) ? [here.get(x.job)!] : []))
    }
    return some.sort(inOneList)
  }, [all, jobs, which, find, who, from, part])
  const overdue = useOverdue()
  const late = which === 'owed' && !find ? overdue.reduce((s, x) => s + (list.some((j) => j.id === x.job) ? x.left : 0), 0) : 0
  const [shown, more] = useSome(list, 60)
  const n = (x: Which) => jobs.filter((j) => fits(j, x, unpaid)).length
  const sum = useMemo(() => (which === 'all' || find ? 0 : list.reduce((s, j) => s + Number(which === 'owed' ? (part && part !== 'aside' ? from.get(j.id)?.in[part] : from.get(j.id)?.pence) ?? 0 : (worthOf(all, j.id) ?? 0)), 0)), [all, list, which, find, from, part])
  const money = !find && (which === 'owed' || which === 'finished') ? which : undefined
  const show = (b: boolean) => {
    setBoard(b)
    remember('cp-jobs', b ? 'board' : 'list')
  }
  const asBoard = wide && board && (which === 'open' || which === 'all') && !find
  return (
    <div className={cls('cp-page', asBoard && 'wide')} ref={ref}>
      <Head title="Jobs">
        {host.eproject && (
          <Btn onClick={() => open(<BringIn />)}>
            <FileInput size={16} />
            <span className="cp-wide-only">Import from EProject</span><span className="cp-phone-only">Import</span>
          </Btn>
        )}
        <Btn onClick={() => go('archive')}><Archive size={16} />Archive</Btn>
        <Btn onClick={() => open(<DoneJob />)}><CheckCheck size={16} />Already completed</Btn>
        <Btn onClick={() => open(<NewDocument />)}><FileText size={16} /><span className="cp-wide-only">New document</span><span className="cp-phone-only">Document</span></Btn>
        <Btn as="lead" onClick={() => open(<NewJob />)}>
          <Plus size={17} />
          New job
        </Btn>
      </Head>
      {!find && (
        <Seg
          full
          label="Job status"
          value={which}
          set={(tab) => turn({ tab })}
          options={[['all', 'All'], ['open', <>Open <N n={n('open')} /></>], ['new', <>Unscheduled <N n={n('new')} /></>], ['unfinished', <>Return visit <N n={n('unfinished')} /></>], ['finished', <>Completed <N n={n('finished')} /></>], ['owed', <>Awaiting payment <N n={n('owed')} /></>]]}
        />
      )}
      <div className="cp-row wrap">
        <div style={{ flex: '1 1 190px', maxWidth: 460 }}>
          <Search value={typed} set={setFind} placeholder={w > 640 ? 'Search by job number, client, address or postcode' : 'Search jobs'} />
        </div>
        <div style={{ flex: '1 1 150px', maxWidth: 180 }}>
          <select className="cp-input" aria-label="Employee" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">All employees</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        {wide && (which === 'open' || which === 'all') && !find && (
          <div className="cp-end">
            <Seg label="View" value={board ? 'board' : 'list'} set={(v) => show(v === 'board')} options={[['list', <><List size={16} />List</>], ['board', <><Columns3 size={16} />Board</>]]} />
          </div>
        )}
      </div>
      {which === 'owed' && !find && unpaid.size + aside.size > 0 && <Parts unpaid={unpaid} aside={aside.size} value={part} set={setPart} />}
      {asBoard ? (
        <Board jobs={list.filter(isLive)} all={all} who={who} />
      ) : list.length ? (
        <Card className="none">
          {wide ? <JobTable jobs={shown} list={money} of={from} /> : <div className="cp-list">{shown.map((j) => <JobRow key={j.id} job={j} when={money !== 'owed'} under={money === 'owed' && <Why of={from.get(j.id)} />} press={() => openFrom(j, money)} more={money && <Sum job={j} list={money} of={unpaid.get(j.id)} />} />)}</div>}
          {more}
          {sum > 0 && <div className="cp-row far cp-foot"><span className="cp-2">{list.length} {list.length === 1 ? 'job' : 'jobs'}{late > 0 && <span className="cp-late">, {pounds(late)} overdue</span>}</span><span><span className="cp-2">{which === 'owed' ? 'Outstanding' : 'Total value'}</span> <b className="cp-b cp-num">{pounds(sum)}</b></span></div>}
        </Card>
      ) : (
        <Card>
          <Empty icon={<BriefcaseBusiness />} title={find ? 'No jobs found' : which === 'open' ? 'No open jobs' : which === 'all' ? 'No jobs yet' : which === 'owed' ? 'Nothing to be paid for' : 'No jobs in this list'} more={find || (which !== 'open' && which !== 'all') ? undefined : <Btn as="lead" onClick={() => open(<NewJob />)}><Plus size={16} />New job</Btn>}>
            {find ? 'Try part of the job number, client name or postcode.' : which === 'open' || which === 'all' ? 'Create a job and the next job number is assigned automatically.' : which === 'owed' ? 'Every job that has been completed or started is listed here until you mark it as paid, whether or not it has been invoiced.' : undefined}
          </Empty>
        </Card>
      )}
    </div>
  )
}
/** At the end of a line on a phone. */
function Sum({ job, list, of }: { job: Job; list: For; of?: Unpaid }) {
  const all = useCp((s) => s.all)
  const worth = list === 'owed' ? of?.pence || null : worthOf(all, job.id)
  return (
    <span className="cp-num" style={{ textAlign: 'right' }}>
      <b className="cp-b">{worth === null ? '–' : pounds(worth)}</b>
      <Small>{list === 'owed' ? <Whole job={job} of={of} /> : SENT[sentFor(all, job.id)]}</Small>
    </span>
  )
}
/** What the invoice came to, where some of it has been paid. */
function Whole({ job, of }: { job: Job; of?: Unpaid }) {
  const whole = useCp((s) => owed(s.all.money[job.id]))
  return of?.in.owed && of.in.owed < whole ? <>of {pounds(whole)}</> : null
}
/** Why it is in the list of what is still to be paid. */
function Why({ of: x, number }: { of?: Unpaid; /** In the table, the number of the invoice goes with it, and each thing has a line of its own. */ number?: string }) {
  const reminded = useDues().get(x?.job ?? '')?.reminded
  if (!x) return null
  if (number !== undefined) return <><span className={(x.late ?? 0) > 0 ? 'cp-late' : 'cp-2'}>{x.why}</span>{[x.also, number && `Invoice ${number}`, reminded && `Reminded ${dated(reminded)}`].filter(Boolean).map((w) => <Small key={String(w)}>{w}</Small>)}</>
  return <span className={cls('cp-sm', (x.late ?? 0) > 0 ? 'cp-late' : 'cp-2')} style={{ display: 'block' }}>{x.why}{x.also && <span className="cp-3"> · {x.also}</span>}{reminded && <span className="cp-3"> · Reminded {dated(reminded)}</span>}</span>
}
/** What is still to come in, and how much of it is at each point on the way. Pressed, only those are shown. */
function Parts({ unpaid, aside, value, set }: { unpaid: ReadonlyMap<ID, Unpaid>; /** How many were archived with no invoice. */ aside: number; value?: Waits | 'aside'; set: (v?: Waits | 'aside') => void }) {
  const list = [...unpaid.values()]
  return (
    <div className="cp-chips" role="group" aria-label="Awaiting payment, by stage">
      {WAITS.map((w) => {
        const some = list.filter((x) => x.in[w] !== undefined)
        return some.length > 0 && <Chip key={w} on={value === w} press={() => set(value === w ? undefined : w)}>{PART[w]} <span className="cp-3 cp-num">{some.length}</span> <b className="cp-num">{pounds(some.reduce((n, x) => n + (x.in[w] ?? 0), 0))}</b></Chip>
      })}
      {aside > 0 && <Chip on={value === 'aside'} press={() => set(value === 'aside' ? undefined : 'aside')}>Archived, no invoice <span className="cp-3 cp-num">{aside}</span></Chip>}
    </div>
  )
}
const Small = ({ children }: { children: ReactNode }) => <span className="cp-3 cp-sm" style={{ display: 'block' }}>{children}</span>
/** The list where there is room for all of it: a line for each job. Employees are not shown what one is worth. */
function JobTable({ jobs, list, of: unpaid }: { jobs: Job[]; list?: For; of?: ReadonlyMap<ID, Unpaid> }) {
  const { boss } = useMe()
  const all = useCp((s) => s.all)
  const visits = useRows('visits')
  return (
    <div className="cp-table-wrap">
      <table className="cp-table cp-jobs">
        <thead><tr><th>Job no.</th><th>Job</th><th>Client</th><th>Status</th><th>{list === 'owed' ? 'Why it is here' : list ? 'Completed' : 'Next visit'}</th>{list !== 'owed' && <th>Assigned</th>}{boss && <th className="n">{list === 'owed' ? 'Outstanding' : 'Value'}</th>}</tr></thead>
        <tbody>
          {jobs.map((j) => {
            const c = clientOf(j, all.clients)
            const next = isLive(j) ? nextVisit(visits, j.id) : undefined
            const worth = worthOf(all, j.id)
            const late = !!j.due_on && j.due_on < today() && isLive(j)
            const m = all.money[j.id]
            const x = list === 'owed' ? unpaid?.get(j.id) : undefined
            return (
              <tr key={j.id} className="press" onClick={() => openFrom(j, list)}>
                <th><button type="button" className="cp-num" onClick={(e) => (e.stopPropagation(), openFrom(j, list))}>{j.number}</button></th>
                <td className="cut"><span className="cp-b">{called(j, c)}</span><span className="cp-3 cp-sm">{[j.site, town(placeOf(j, c))].filter(Boolean).join(', ')}</span></td>
                <td className="cut"><span className="cp-cut2">{c?.name}</span></td>
                <td><span className="cp-row tight"><StatusPill status={j.status} />{j.urgent && isLive(j) && <Pill look="bad">Urgent</Pill>}</span></td>
                <td className={late && !list ? 'cp-late' : 'cp-2'}>
                  {list === 'owed' ? <Why of={x} number={m?.invoice_number ?? ''} />
                    : list && j.finished_at ? dated(dayOf(j.finished_at))
                    : next ? `${near(dayOf(next.starts))}${next.all_day ? '' : `, ${timeOf(next.starts)}`}` : isDone(j) && j.finished_at ? `Completed ${dated(dayOf(j.finished_at))}` : isLive(j) && j.due_on ? `Due ${short(j.due_on)}` : '–'}
                </td>
                {list !== 'owed' && <td><Faces who={j.staff} /></td>}
                {boss && (
                  <td className="n">
                    {list === 'owed' ? (x?.pence ? pounds(x.pence) : '–') : worth === null ? '–' : pounds(worth)}
                    {list === 'owed' ? <Small><Whole job={j} of={x} /></Small> : list ? <Small>{SENT[sentFor(all, j.id)]}</Small> : isHourly(m) && isLive(j) && <Small>to date</Small>}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
const N = ({ n }: { n: number }) => (n ? <span className="cp-3 cp-num">{n}</span> : null)

const COLUMNS: Status[] = ['new', 'booked', 'going', 'unfinished', 'finished']
/** The same as a list, but laid out by how each one stands. Moved from one to the next by dragging. */
function Board({ jobs, all, who }: { jobs: Job[]; all: All; who: ID | '' }) {
  const finished = useRows('jobs').filter((j) => j.status === 'finished' && (!who || j.staff.includes(who))).sort(byFinished)
  const turn = inTurn(listOf(all, 'visits'))
  return (
    <div className="cp-board">
      {COLUMNS.map((s) => {
        const some = s === 'finished' ? finished : jobs.filter((j) => j.status === s).sort(turn)
        return <Column key={s} s={s} jobs={some} all={all} />
      })}
    </div>
  )
}
function Column({ s, jobs, all }: { s: Status; jobs: Job[]; all: All }) {
  const [shown, more] = useSome(jobs, 20)
  return (
    <section className={cls('cp-board-col', s)} data-drop={s} aria-label={STATUS[s].name}>
      <h2 className="cp-row far">
        <span className="cp-h sm">{STATUS[s].name}</span>
        <span className="cp-count quiet">{jobs.length}</span>
      </h2>
      {shown.map((j) => <Ticket key={j.id} j={j} all={all} />)}
      {more}
      {!jobs.length && <p className="cp-3 cp-sm">{STATUS[s].about}</p>}
    </section>
  )
}
function Ticket({ j, all }: { j: Job; all: All }) {
  const c = all.clients[j.client_id ?? '']
  const next = isLive(j) ? nextVisit(listOf(all, 'visits'), j.id) : undefined
  const worth = worthOf(all, j.id)
  const card = (
    <>
      <span className="cp-row far">
        <Tag>{j.number}</Tag>
        {j.urgent && <Pill look="bad">Urgent</Pill>}
      </span>
      <b className="cp-cut2">{called(j, c)}</b>
      <span className="cp-2 cp-sm cp-cut2">{[c?.name, town(placeOf(j, c))].filter(Boolean).join(', ')}</span>
      <span className="cp-row far wrap" style={{ marginTop: 4 }}>
        <span className={cls('cp-sm cp-one', j.due_on && j.due_on < today() && isLive(j) ? 'cp-late' : 'cp-3')}>{next ? near(dayOf(next.starts)) : isDone(j) && j.finished_at ? near(dayOf(j.finished_at)) : isLive(j) && j.due_on ? `Due ${short(j.due_on)}` : worth ? pounds(worth) : ''}</span>
        <Faces who={j.staff} />
      </span>
    </>
  )
  return (
    <button type="button" className="cp-ticket" onClick={() => go('job', { id: j.id })} onPointerDown={(e) => grab(e, { ghost: <div className="cp-ticket" style={{} as CSSProperties}>{card}</div>, drop: ({ to }) => putJob(j, to as Status) })}>
      {card}
    </button>
  )
}

/** Somebody's own: what there is to do, and everything they have ever done. */
function Mine() {
  const jobs = useRows('jobs')
  const visits = useRows('visits')
  const clients = useCp((s) => s.all.clients)
  const at = useNav((s) => s.at)
  const done = at.tab === 'done'
  const [typed, setFind] = useState('')
  const find = useDeferredValue(typed)
  const list = useMemo(() => jobs.filter((j) => j.status !== 'cancelled' && (done ? isDone(j) : isLive(j)) && jobMatches(find, j, clientOf(j, clients))).sort(done ? byFinished : inTurn(visits)), [jobs, visits, clients, done, find])
  // past ones under the month they were finished in
  const months = useMemo(() => {
    const out: { name: string; jobs: Job[] }[] = []
    for (const j of list) {
      const name = done && j.finished_at ? month(dayOf(j.finished_at)) : ''
      if (out.at(-1)?.name !== name) out.push({ name, jobs: [] })
      out.at(-1)!.jobs.push(j)
    }
    return out
  }, [list, done])
  const [shown, more] = useSome(months, 4, 'months')
  const [ref, w] = useWidth<HTMLDivElement>()
  return (
    <div className="cp-page" ref={ref}>
      <Head title="My jobs" />
      <Seg full label="Job status" value={done ? 'done' : 'todo'} set={(v) => turn({ tab: v === 'done' ? 'done' : undefined })} options={[['todo', <>Open <N n={jobs.filter(isLive).length} /></>], ['done', <>Completed <N n={jobs.filter(isDone).length} /></>]]} />
      <div style={{ maxWidth: 460 }}><Search value={typed} set={setFind} placeholder="Search by job number, title or address" /></div>
      {shown.map((m) => (
        <Card key={m.name} className="none" title={m.name || undefined} more={m.name ? <span className="cp-2 cp-sm">{m.jobs.length} {m.jobs.length === 1 ? 'job' : 'jobs'}</span> : undefined}>
          {w > 860 ? <JobTable jobs={m.jobs} list={done ? 'finished' : undefined} /> : <div className="cp-list">{m.jobs.map((j) => <JobRow key={j.id} job={j} more={<></>} />)}</div>}
        </Card>
      ))}
      {more}
      {!list.length && <Card><Empty icon={<BriefcaseBusiness />} title={find ? 'No jobs found' : done ? 'No completed jobs' : 'No open jobs'}>{!find && !done && 'Jobs assigned to you will be listed here.'}</Empty></Card>}
    </div>
  )
}

/** Jobs that were set up in EProject before this was here: each is given a number, and brought in with its client. One that is finished there is finished here as well, on the same day. */
function BringIn() {
  const ep = theHost().eproject!
  const me = useMe()
  const jobs = useRows('jobs')
  const clients = useCp((s) => s.all.clients)
  const drawn = useDrawn()
  const there = useMemo(() => {
    const here = new Set(jobs.map((j) => j.eproject))
    return drawn.filter((d) => !d.sample && !here.has(d.id)).sort((a, b) => b.updated - a.updated)
  }, [drawn, jobs])
  // one that may be here already is left out until somebody says otherwise: it can be linked from the page of that job
  const twins = useMemo(() => new Map(there.flatMap((d): [string, Job][] => { const j = jobOf(d, jobs, clients); return j ? [[d.id, j]] : [] })), [there, jobs, clients])
  const [said, setSaid] = useState<Record<string, boolean>>({})
  const on = (d: Drawn) => said[d.id] ?? !twins.has(d.id)
  const [renumber, setRenumber] = useState(false)
  const [busy, setBusy] = useState(false)
  const [shown, more] = useSome(there, 40)
  const some = there.filter(on)
  const shut = useShut()
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => void (gone.current = true)
  }, [])
  const bring = async () => {
    setBusy(true)
    // everything there is to know about them first, and then all of them at once: closed before then, none of them is brought in
    const who = new Map<string, Awaited<ReturnType<typeof ep.client>>>()
    for (const d of some) {
      who.set(d.id, await ep.client(d.id).catch(() => undefined))
      if (gone.current) return
    }
    const made: { jobs: ID[]; clients: ID[]; renamed: [there: string, ref: string][] } = { jobs: [], clients: [], renamed: [] }
    for (const { d, number } of inOrder(some, jobs, renumber)) {
      const c = who.get(d.id)
      const { name } = cutTo({ name: (c?.name || d.client).trim() })
      const theirs = c?.address ? { address: c.address, postcode: c.postcode } : { address: d.address, postcode: d.postcode }
      const { all } = useCp.getState()
      let client = whoIs(name, theirs.postcode, Object.values(all.clients), Object.values(all.jobs)) ?? whoIs(name, d.postcode, Object.values(all.clients), Object.values(all.jobs))
      if (!client && name) {
        const id = add('clients', cutTo({ name, phone: c?.phone ?? '', email: c?.email ?? '', ...theirs }))
        made.clients.push(id)
        client = useCp.getState().all.clients[id]
      }
      // a job at the client's own address goes by theirs, so that there is one of them to keep right
      const same = !!client && client.address.trim() === d.address.trim() && client.postcode.trim() === d.postcode.trim()
      const done = d.done ? { status: 'finished' as const, finished_at: new Date(Math.min(Date.now(), Date.parse(moment(d.done, '12:00')))).toISOString(), finished_by: me.id } : { status: 'new' as const }
      const id = add('jobs', { ...(number ? { number } : {}), ...cutTo({ title: d.name }), client_id: client?.id ?? null, ...(same ? {} : cutTo({ address: d.address, postcode: d.postcode })), eproject: d.id, ...done })
      made.jobs.push(id)
      if (number) continue
      const given = useCp.getState().all.jobs[id]?.number
      if (!given) continue
      made.renamed.push([d.id, d.ref])
      void ep.number(d.id, given).catch(oops)
    }
    shut()
    say(`${some.length} ${some.length === 1 ? 'job' : 'jobs'} imported`, {
      name: 'Undo',
      act: () => {
        made.jobs.forEach((id) => del('jobs', id))
        made.clients.forEach((id) => del('clients', id))
        made.renamed.forEach(([id, ref]) => void ep.number(id, ref).catch(oops))
      },
    })
  }
  return (
    <Sheet title="Import from EProject" foot={there.length > 0 && <Btn as="lead" big busy={busy} disabled={!some.length} onClick={() => void bring()}>Import {some.length} {some.length === 1 ? 'project' : 'projects'}</Btn>}>
      {there.length ? (
        <>
          <p className="cp-2">Each project is imported as a job with its client and address. One that is finished in EProject is imported as a completed job.</p>
          <Choose label="Job numbers" value={renumber ? 'new' : 'keep'} set={(v) => setRenumber(v === 'new')} options={[['keep', 'Keep existing references'], ['new', 'Assign new job numbers']]} hint={renumber ? 'The new numbers are given to the EProject projects as well.' : 'A project with no reference, or with one that is too long or in use already, is given the next job number.'} />
          <div>
            {there.length > 1 && <div className="cp-row far"><span className="cp-2 cp-sm">{some.length} of {there.length} selected</span><Btn small as="plain" onClick={() => setSaid(Object.fromEntries(there.map((d) => [d.id, some.length < there.length])))}>{some.length < there.length ? 'Select all' : 'Clear selection'}</Btn></div>}
            {shown.map((d) => (
              <Tick key={d.id} on={on(d)} set={(v) => setSaid({ ...said, [d.id]: v })}>
                <span className="cp-b">{nameOf(d)}</span>
                <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[d.ref || 'No reference', d.client, d.done && `completed ${full(d.done)}`].filter(Boolean).join(' · ')}</span>
                {twins.has(d.id) && <span className="cp-sm cp-late" style={{ display: 'block' }}>This may be {twins.get(d.id)!.number}. Link it from that job instead of importing it again.</span>}
              </Tick>
            ))}
            {more}
          </div>
        </>
      ) : drawn.some((d) => !d.sample) ? (
        <Note as="good">All EProject projects have already been imported.</Note>
      ) : (
        <Note as="info">There are no projects in EProject to import.</Note>
      )}
    </Sheet>
  )
}
