// All the jobs, as a list or on a board, and finding one.

import { Archive, BriefcaseBusiness, Columns3, FileInput, List, Plus } from 'lucide-react'
import { type CSSProperties, useMemo, useState } from 'react'
import { remember, remembered } from '../data/kv'
import { add, listOf, set, theHost, useCp, useMe, useRows, useTeam } from '../data/store'
import { byFinished, byNewest, called, clientOf, inTurn, isDone, isLive, jobMatches, nextVisit, placeOf, STATUS, town } from '../model/jobs'
import { isHourly, worthOf } from '../model/charge'
import { balance, pounds } from '../model/money'
import type { All, ID, Job, Status } from '../model/types'
import { brief, dayOf, month, near, short, timeOf, today } from '../model/when'
import { Tag, useWidth } from '../ui/brand'
import { Btn, Card, Choose, cls, Empty, Faces, Head, Note, oneOf, Pill, Search, Seg, Sheet, StatusPill, Tick, useSome } from '../ui/kit'
import { grab } from '../ui/drag'
import { JobRow } from '../ui/jobbits'
import { close, go, open, say, turn, useNav } from '../ui/nav'
import { BookIn } from './BookIn'
import { NewJob } from './JobForm'

const WHICH = ['open', 'new', 'unfinished', 'finished', 'owed', 'all'] as const
type Which = (typeof WHICH)[number]
const owed = (all: All, j: Job) => !!all.money[j.id]?.invoiced_on && !all.money[j.id]?.paid_on
const fits = (all: All, j: Job, w: Which): boolean => (w === 'open' ? isLive(j) : w === 'owed' ? owed(all, j) : w === 'all' ? true : j.status === w)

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
  const [find, setFind] = useState('')
  const [who, setWho] = useState<ID | ''>('')
  const [board, setBoard] = useState(() => remembered('cp-jobs') === 'board')
  const [ref, w] = useWidth<HTMLDivElement>()
  const wide = w > 900
  const host = theHost()
  const list = useMemo(() => {
    const some = jobs.filter((j) => (find ? true : fits(all, j, which)) && (!who || j.staff.includes(who)) && jobMatches(find, j, clientOf(j, all.clients)))
    return some.sort((a, b) => Number(b.urgent && isLive(b)) - Number(a.urgent && isLive(a)) || (isDone(a) && isDone(b) ? (a.finished_at! < b.finished_at! ? 1 : -1) : byNewest(a, b)))
  }, [all, jobs, which, find, who])
  const [shown, more] = useSome(list, 60)
  const n = (x: Which) => jobs.filter((j) => fits(all, j, x)).length
  const sum = list.reduce((s, j) => s + Number(which === 'owed' ? balance(all.money[j.id], listOf(all, 'payments').filter((p) => p.job_id === j.id)) : (worthOf(all, j.id) ?? 0)), 0)
  const show = (b: boolean) => {
    setBoard(b)
    remember('cp-jobs', b ? 'board' : 'list')
  }
  const asBoard = wide && board && which === 'open' && !find
  return (
    <div className={cls('cp-page', asBoard && 'wide')} ref={ref}>
      <Head title="Jobs">
        {host.eproject && (
          <Btn onClick={() => open(<BringIn />)}>
            <FileInput size={16} />
            Import from EProject
          </Btn>
        )}
        <Btn onClick={() => go('archive')}><Archive size={16} />Archive</Btn>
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
          options={[['open', <>Open <N n={n('open')} /></>], ['new', <>Unscheduled <N n={n('new')} /></>], ['unfinished', <>Return visit <N n={n('unfinished')} /></>], ['finished', <>Completed <N n={n('finished')} /></>], ['owed', <>Awaiting payment <N n={n('owed')} /></>], ['all', 'All']]}
        />
      )}
      <div className="cp-row wrap">
        <div style={{ flex: '1 1 240px', maxWidth: 460 }}>
          <Search value={find} set={setFind} placeholder="Search by job number, client, address or postcode" />
        </div>
        <div style={{ flex: '0 1 180px' }}>
          <select className="cp-input" aria-label="Employee" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">All employees</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        {wide && which === 'open' && !find && (
          <div className="cp-end">
            <Seg label="View" value={board ? 'board' : 'list'} set={(v) => show(v === 'board')} options={[['list', <><List size={16} />List</>], ['board', <><Columns3 size={16} />Board</>]]} />
          </div>
        )}
      </div>
      {asBoard ? (
        <Board jobs={list} all={all} who={who} />
      ) : list.length ? (
        <Card className="none">
          {wide ? <JobTable jobs={shown} /> : <div className="cp-list">{shown.map((j) => <JobRow key={j.id} job={j} />)}</div>}
          {more}
          {sum > 0 && which !== 'all' && !find && <div className="cp-row far cp-foot"><span className="cp-2">{list.length} {list.length === 1 ? 'job' : 'jobs'}</span><span><span className="cp-2">{which === 'owed' ? 'Outstanding' : 'Total value'}</span> <b className="cp-b cp-num">{pounds(sum)}</b></span></div>}
        </Card>
      ) : (
        <Card>
          <Empty icon={<BriefcaseBusiness />} title={find ? 'No jobs found' : which === 'open' ? 'No open jobs' : 'No jobs in this list'} more={find || which !== 'open' ? undefined : <Btn as="lead" onClick={() => open(<NewJob />)}><Plus size={16} />New job</Btn>}>
            {find ? 'Try part of the job number, client name or postcode.' : which === 'open' ? 'Create a job and the next job number is assigned automatically.' : undefined}
          </Empty>
        </Card>
      )}
    </div>
  )
}
/** The list where there is room for all of it: a line for each job. Employees are not shown what one is worth. */
function JobTable({ jobs }: { jobs: Job[] }) {
  const { boss } = useMe()
  const all = useCp((s) => s.all)
  const visits = useRows('visits')
  return (
    <div className="cp-table-wrap">
      <table className="cp-table cp-jobs">
        <thead><tr><th>Job no.</th><th>Job</th><th>Client</th><th>Status</th><th>Next visit</th><th>Assigned</th>{boss && <th className="n">Value</th>}</tr></thead>
        <tbody>
          {jobs.map((j) => {
            const c = clientOf(j, all.clients)
            const next = nextVisit(visits, j.id)
            const worth = worthOf(all, j.id)
            const late = !!j.due_on && j.due_on < today() && isLive(j)
            return (
              <tr key={j.id} className="press" onClick={() => go('job', { id: j.id })}>
                <th><button type="button" className="cp-num" onClick={(e) => (e.stopPropagation(), go('job', { id: j.id }))}>{j.number}</button></th>
                <td className="cut"><span className="cp-b">{called(j, c)}</span><span className="cp-3 cp-sm">{[j.site, town(placeOf(j, c))].filter(Boolean).join(', ')}</span></td>
                <td className="cut"><span>{c?.name}</span></td>
                <td><span className="cp-row tight"><StatusPill status={j.status} />{j.urgent && isLive(j) && <Pill look="bad">Urgent</Pill>}</span></td>
                <td className={late ? 'cp-late' : 'cp-2'}>{next ? `${near(dayOf(next.starts))}${next.all_day ? '' : `, ${timeOf(next.starts)}`}` : isDone(j) && j.finished_at ? `Completed ${brief(dayOf(j.finished_at))}` : j.due_on ? `Due ${short(j.due_on)}` : '–'}</td>
                <td><Faces who={j.staff} /></td>
                {boss && <td className="n">{worth === null ? '–' : pounds(worth)}{isHourly(all.money[j.id]) && isLive(j) && <span className="cp-3 cp-sm" style={{ display: 'block' }}>to date</span>}</td>}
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
  const put = (j: Job, to: Status) => {
    if (to === j.status) return
    if (to === 'booked') return open(<BookIn job={j.id} />)
    const was = j.status
    set('jobs', j.id, { status: to })
    say(`${j.number}: ${STATUS[to].name.toLowerCase()}`, { name: 'Undo', act: () => set('jobs', j.id, { status: was }) })
  }
  return (
    <div className="cp-board">
      {COLUMNS.map((s) => {
        const some = s === 'finished' ? finished : jobs.filter((j) => j.status === s).sort(turn)
        return <Column key={s} s={s} jobs={some} all={all} put={put} />
      })}
    </div>
  )
}
function Column({ s, jobs, all, put }: { s: Status; jobs: Job[]; all: All; put: (j: Job, to: Status) => void }) {
  const [shown, more] = useSome(jobs, 20)
  return (
    <section className={cls('cp-board-col', s)} data-drop={s} aria-label={STATUS[s].name}>
      <h2 className="cp-row far">
        <span className="cp-h sm">{STATUS[s].name}</span>
        <span className="cp-count quiet">{jobs.length}</span>
      </h2>
      {shown.map((j) => <Ticket key={j.id} j={j} all={all} put={put} />)}
      {more}
      {!jobs.length && <p className="cp-3 cp-sm">{STATUS[s].about}</p>}
    </section>
  )
}
function Ticket({ j, all, put }: { j: Job; all: All; put: (j: Job, to: Status) => void }) {
  const c = all.clients[j.client_id ?? '']
  const next = Object.values(all.visits).filter((v) => v.job_id === j.id && v.ends > new Date().toISOString()).sort((a, b) => (a.starts < b.starts ? -1 : 1))[0]
  const worth = worthOf(all, j.id)
  const card = (
    <>
      <span className="cp-row far">
        <Tag>{j.number}</Tag>
        {j.urgent && <Pill look="bad">Urgent</Pill>}
      </span>
      <b className="cp-cut2">{called(j, c)}</b>
      <span className="cp-2 cp-sm cp-cut">{[c?.name, town(placeOf(j, c))].filter(Boolean).join(', ')}</span>
      <span className="cp-row far" style={{ marginTop: 4 }}>
        <span className={cls('cp-sm', j.due_on && j.due_on < today() && isLive(j) ? 'cp-late' : 'cp-3')}>{next ? near(dayOf(next.starts)) : isDone(j) && j.finished_at ? near(dayOf(j.finished_at)) : j.due_on ? `Due ${short(j.due_on)}` : worth ? pounds(worth) : ''}</span>
        <Faces who={j.staff} />
      </span>
    </>
  )
  return (
    <button type="button" className="cp-ticket" onClick={() => go('job', { id: j.id })} onPointerDown={(e) => grab(e, { ghost: <div className="cp-ticket" style={{} as CSSProperties}>{card}</div>, drop: ({ to }) => put(j, to as Status) })}>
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
  const [find, setFind] = useState('')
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
      <div style={{ maxWidth: 460 }}><Search value={find} set={setFind} placeholder="Search by job number, title or address" /></div>
      {shown.map((m) => (
        <Card key={m.name} className="none" title={m.name || undefined} more={m.name ? <span className="cp-2 cp-sm">{m.jobs.length} {m.jobs.length === 1 ? 'job' : 'jobs'}</span> : undefined}>
          {w > 760 ? <JobTable jobs={m.jobs} /> : <div className="cp-list">{m.jobs.map((j) => <JobRow key={j.id} job={j} more={<></>} />)}</div>}
        </Card>
      ))}
      {more}
      {!list.length && <Card><Empty icon={<BriefcaseBusiness />} title={find ? 'No jobs found' : done ? 'No completed jobs' : 'No open jobs'}>{!find && !done && 'Jobs assigned to you will be listed here.'}</Empty></Card>}
    </div>
  )
}

/** Jobs that were set up in EProject before this was here: each is given a number, and brought in with its client. */
function BringIn() {
  const host = theHost()
  const jobs = useRows('jobs')
  const clients = useRows('clients')
  const there = useMemo(() => host.eproject!.jobs().filter((d) => !d.sample && !jobs.some((j) => j.eproject === d.id)).sort((a, b) => b.updated - a.updated), [host, jobs])
  const [off, setOff] = useState<string[]>([])
  const [renumber, setRenumber] = useState(false)
  const [busy, setBusy] = useState(false)
  const some = there.filter((d) => !off.includes(d.id))
  const bring = async () => {
    setBusy(true)
    const known = new Map(clients.map((c) => [c.name.trim().toLowerCase(), c.id]))
    const taken = new Set(jobs.map((j) => j.number.toUpperCase()))
    // the oldest first, so that the numbers go up in the order the jobs came
    for (const d of [...some].reverse()) {
      const c = await host.eproject!.client(d.id).catch(() => undefined)
      const name = (c?.name || d.client).trim()
      const theirs = c?.address ? { address: c.address, postcode: c.postcode } : { address: d.address, postcode: d.postcode }
      if (name && !known.has(name.toLowerCase())) known.set(name.toLowerCase(), add('clients', { name, phone: c?.phone ?? '', email: c?.email ?? '', ...theirs }))
      // a job at the client's own address goes by theirs, so that there is one of them to keep right
      const same = !!name && theirs.address.trim() === d.address.trim() && theirs.postcode.trim() === d.postcode.trim()
      const own = d.ref.trim()
      const number = !renumber && own && !taken.has(own.toUpperCase()) ? own : undefined
      if (number) taken.add(number.toUpperCase())
      const id = add('jobs', { ...(number ? { number } : {}), title: d.name, client_id: known.get(name.toLowerCase()) ?? null, ...(same ? {} : { address: d.address, postcode: d.postcode }), eproject: d.id, status: 'new' })
      if (!number) {
        const given = useCp.getState().all.jobs[id]?.number
        if (given) void host.eproject!.number(d.id, given).catch(() => {})
      }
    }
    close()
    say(`${some.length} ${some.length === 1 ? 'job' : 'jobs'} imported`)
  }
  return (
    <Sheet title="Import from EProject" foot={there.length > 0 && <Btn as="lead" big busy={busy} disabled={!some.length} onClick={() => void bring()}>Import {some.length} {some.length === 1 ? 'project' : 'projects'}</Btn>}>
      {there.length ? (
        <>
          <p className="cp-2">Each project is imported as a job with its client and address. Existing references are kept as job numbers, and the rest are numbered automatically.</p>
          <Choose label="Job numbers" value={renumber ? 'new' : 'keep'} set={(v) => setRenumber(v === 'new')} options={[['keep', 'Keep existing references'], ['new', 'Assign new job numbers']]} />
          <div>
            {there.map((d) => (
              <Tick key={d.id} on={!off.includes(d.id)} set={(on) => setOff(on ? off.filter((x) => x !== d.id) : [...off, d.id])}>
                <span className="cp-b">{d.name}</span>
                <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[d.ref || 'no reference', d.client].filter(Boolean).join(' · ')}</span>
              </Tick>
            ))}
          </div>
        </>
      ) : (
        <Note as="good">All EProject projects have already been imported.</Note>
      )}
    </Sheet>
  )
}
