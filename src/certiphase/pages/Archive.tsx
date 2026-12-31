// The job archive: every job that is over, with everything that is on it. It is filed by when it was, who it was
// for, where it was and what it was, and a search looks through all of it, down to the words in the notes.

import { Archive as ArchiveIcon, Camera, ChevronLeft, ChevronRight, Download, FileBadge, Folder as FolderIcon, NotebookPen } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { csv } from '../data/csv'
import { useCp, useRows, useTeam } from '../data/store'
import { archive, type By, type Drawer, drawers, findIn, type Folder, type Hit, missing, PAID, type Paid } from '../model/archive'
import { byFinished, called, clientOf, inOneLine, oneLine, STATUS, town } from '../model/jobs'
import { pounds } from '../model/money'
import type { ID } from '../model/types'
import { dated, dayOf, full } from '../model/when'
import { useWidth } from '../ui/brand'
import { Btn, Card, Empty, Head, Item, oneOf, Pill, Search, Seg, StatusPill, useSome } from '../ui/kit'
import { go, open, turn, useNav } from '../ui/nav'
import { ArchiveSheet } from './ArchiveSheet'

const BYS = ['date', 'client', 'place', 'kind'] as const
const NAME: Record<By, [string, string]> = { date: ['Date', 'All dates'], client: ['Client', 'All clients'], place: ['Address', 'All addresses'], kind: ['Type of work', 'All types of work'] }
type Extra = '' | 'certs' | 'nocerts' | Paid | 'cancelled'
const EXTRA: Record<Exclude<Extra, ''>, string> = { certs: 'With certificates', nocerts: 'Without certificates', paid: 'Paid', part: 'Part paid', unpaid: 'Unpaid', none: 'Not invoiced', cancelled: 'Cancelled jobs' }
const passes = (f: Folder, x: Extra) => (!x ? true : x === 'certs' ? f.certs.length > 0 : x === 'nocerts' ? !f.certs.length : x === 'cancelled' ? f.job.status === 'cancelled' : f.paid === x && f.job.status !== 'cancelled')

/** The words of a folder's own page, which are not the same as the words it is kept under where there are none. */
export const drawerFor = (by: By, key: string): { page: 'archive'; tab: By; id: string } => ({ page: 'archive', tab: by, id: `=${key}` })

export function ArchivePage() {
  const all = useCp((s) => s.all)
  const at = useNav((s) => s.at)
  const team = useTeam()
  const every = useMemo(() => archive(all), [all])
  const by = oneOf(at.tab, BYS, 'date')
  const opened = at.id?.startsWith('=') ? at.id.slice(1) : undefined
  const [find, setFind] = useState('')
  const [who, setWho] = useState<ID | ''>('')
  const [extra, setExtra] = useState<Extra>('')
  const [ref, w] = useWidth<HTMLDivElement>()
  const looking = !!(find.trim() || who || extra)
  // what is typed shows at once, and what is found follows it
  const words = useDeferredValue(find)
  const found = useMemo(() => {
    const out: { f: Folder; hits: Hit[] }[] = []
    for (const f of every) {
      if (!passes(f, extra) || (who && !f.job.staff.includes(who) && f.job.finished_by !== who)) continue
      const hits = words.trim() ? findIn(all, f, words) : []
      if (hits) out.push({ f, hits })
    }
    return out
  }, [all, every, words, who, extra])
  const folders = useMemo(() => drawers(every, by), [every, by])
  const drawer = opened === undefined ? undefined : folders.find((d) => d.key === opened)
  const list = looking ? found : (drawer?.jobs ?? []).map((f) => ({ f, hits: [] }))
  const shownAll = looking || drawer ? list.map((x) => x.f) : every
  const save = () =>
    csv(drawer && !looking ? `Archive ${drawer.name}` : 'Job archive', ['Job number', 'Job', 'Type of work', 'Client', 'Phone', 'Email', 'Address', 'Postcode', 'Status', 'Completed', 'Archived', 'Certificates', 'Invoice number', 'Invoice total', 'Paid on', 'Outstanding', 'Employees'], shownAll.map((f) => {
      const m = all.money[f.job.id]
      return [f.job.number, called(f.job, f.client), f.job.kind, f.client?.name, f.client?.phone, f.client?.email, f.address.replace(/\n+/g, ', '), f.postcode, STATUS[f.job.status].name, f.job.finished_at && dayOf(f.job.finished_at), f.job.closed_at && dayOf(f.job.closed_at), f.certs.map((c) => [c.kind, c.number].filter(Boolean).join(' ')).join('; '), m?.invoice_number, f.due ? f.due / 100 : '', m?.paid_on, f.left ? f.left / 100 : '', f.job.staff.map((s) => all.staff[s]?.name).filter(Boolean).join(', ')]
    }))
  return (
    <div className="cp-page" ref={ref}>
      <Head title="Job archive" under="Every completed job, with its notes, photos, certificates, invoices and payments.">
        {every.length > 0 && <Btn onClick={save}><Download size={16} />Export list</Btn>}
      </Head>
      {!looking && !drawer && <Ready few={every.length > 0} />}
      {every.length === 0 ? (
        <Card><Empty icon={<ArchiveIcon />} title="No archived jobs" more={<Btn onClick={() => go('jobs', { tab: 'finished' })}>View completed jobs</Btn>}>Open a completed job and select Archive job. Everything recorded on it is kept here and filed by date, client, address and type of work.</Empty></Card>
      ) : (
        <>
          <div className="cp-row wrap">
            <div style={{ flex: w > 620 ? '100 1 240px' : '1 1 100%' }}><Search value={find} set={setFind} placeholder={w > 820 ? 'Search names, addresses, numbers and words in notes' : 'Search the archive'} /></div>
            <div style={{ flex: '1 1 165px', minWidth: 0 }}>
              <select className="cp-input" aria-label="Employee" value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="">All employees</option>
                {team.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div style={{ flex: '1 1 165px', minWidth: 0 }}>
              <select className="cp-input" aria-label="Show" value={extra} onChange={(e) => setExtra(e.target.value as Extra)}>
                <option value="">All jobs</option>
                {(Object.keys(EXTRA) as Exclude<Extra, ''>[]).map((k) => <option key={k} value={k}>{EXTRA[k]}</option>)}
              </select>
            </div>
          </div>
          {!looking && !drawer && <Seg full label="Filed by" value={by} set={(tab) => turn({ tab, id: undefined })} options={BYS.map((k) => [k, NAME[k][0]])} />}
          {looking ? (
            <Card className="none" title={`${found.length} ${found.length === 1 ? 'job' : 'jobs'} found`} more={<Btn small as="plain" onClick={() => (setFind(''), setWho(''), setExtra(''))}>Clear search</Btn>}>
              {found.length ? <Rows list={found} wide={w > 820} /> : <Empty title="No archived jobs match">{find.trim() && 'Try part of a name, street, postcode or number. The search also looks in notes, materials and invoices.'}</Empty>}
            </Card>
          ) : drawer ? (
            <Card
              className="none"
              title={<span className="cp-row tight"><Btn small as="plain" icon={NAME[by][1]} onClick={() => turn({ id: undefined })}><ChevronLeft size={17} /></Btn><span>{drawer.name}{drawer.under && <span className="cp-2 cp-sm" style={{ display: 'block', fontWeight: 400 }}>{drawer.under}</span>}</span></span>}
              more={by === 'client' && drawer.key && all.clients[drawer.key] ? <Btn small onClick={() => go('client', { id: drawer.key })}>Client record<ChevronRight size={15} /></Btn> : <span className="cp-2 cp-sm">{drawer.jobs.length} {drawer.jobs.length === 1 ? 'job' : 'jobs'}</span>}
            >
              <Rows list={list} wide={w > 820} by={by} under={drawer.under} />
            </Card>
          ) : (
            <Drawers by={by} folders={folders} />
          )}
        </>
      )}
    </div>
  )
}

const sum = (some: Drawer[]) => some.reduce((n, d) => n + d.jobs.length, 0)
/** The folders, under the year or the letter that each comes under. */
function Drawers({ by, folders }: { by: By; folders: Drawer[] }) {
  const [shown, more] = useSome(folders, by === 'date' ? 60 : 90)
  // letters are a help down a long list, and only in the way of a short one
  const lettered = by === 'date' || folders.length > 30
  const groups: { name: string; some: Drawer[] }[] = []
  for (const d of shown) {
    const name = lettered ? d.group : ''
    if (groups.at(-1)?.name !== name || !groups.length) groups.push({ name, some: [] })
    groups.at(-1)!.some.push(d)
  }
  return (
    <>
      {groups.map((g, i) => (
        <section key={g.name + i} className="cp-folders" aria-label={g.name || (lettered ? 'Other' : 'All')}>
          {lettered && <h2 className="cp-h">{g.name || 'Other'}{by === 'date' && <span className="cp-2 cp-sm"> {sum(g.some)} {sum(g.some) === 1 ? 'job' : 'jobs'}</span>}</h2>}
          <div>
            {g.some.map((d) => (
              <button key={d.key} type="button" className="cp-folder" onClick={() => go('archive', drawerFor(by, d.key))}>
                <FolderIcon size={19} />
                <span className="cp-grow">
                  <span className="cp-b">{by === 'date' ? d.name.replace(/ \d{4}$/, '') : d.name}</span>
                  <span className="cp-2 cp-sm cp-cut">{[`${d.jobs.length} ${d.jobs.length === 1 ? 'job' : 'jobs'}`, by !== 'date' && (d.jobs.length === 1 ? full(d.jobs[0].on) : `latest ${full(d.jobs[0].on)}`)].filter(Boolean).join(', ')}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {more}
    </>
  )
}

/** What there is on a job, as small signs with how many of each. */
const Holds = ({ f }: { f: Folder }) => (
  <span className="cp-row cp-2 cp-sm" style={{ gap: 12 }}>
    {([[FileBadge, f.certs.length, 'certificate'], [Camera, f.photos, 'photo'], [NotebookPen, f.notes, 'note']] as const).map(([Icon, n, name]) => (
      <span key={name} className="cp-row tight cp-num" title={`${n} ${n === 1 ? name : `${name}s`}`} style={{ opacity: n ? 1 : 0.45 }}><Icon size={15} aria-label={`${name}s`} />{n}</span>
    ))}
  </span>
)
/** What was looked for, where it is not in anything else that is said of the job. */
const Where = ({ hits }: { hits: Hit[] }) => hits.slice(0, 2).map((h, i) => <span key={i} className="cp-found"><b>{h.where}:</b> {h.words}</span>)
/** `by`: what the folder that they are in is kept by, and `under` what it says below its name. Neither is said again on every line. */
export function Rows({ list, wide, by, under }: { list: { f: Folder; hits: Hit[] }[]; wide: boolean; by?: By; under?: string }) {
  const [shown, more] = useSome(list, 50)
  const elsewhere = (f: Folder) => by !== 'place' && !(by === 'client' && oneLine(f) === under)
  return (
    <>
      {wide ? (
        <div className="cp-table-wrap">
          <table className="cp-table cp-jobs">
            <thead><tr><th>Job no.</th><th>Job</th>{by !== 'client' && <th>Client</th>}<th>Completed</th><th>On file</th><th className="n">Invoice</th><th>Payment</th></tr></thead>
            <tbody>
              {shown.map(({ f, hits }) => (
                <tr key={f.job.id} className="press" onClick={() => go('job', { id: f.job.id })}>
                  <th><button type="button" className="cp-num" onClick={(e) => (e.stopPropagation(), go('job', { id: f.job.id }))}>{f.job.number}</button></th>
                  <td className="cut"><span className="cp-b cp-cut2">{called(f.job, f.client)}</span><span className="cp-3 cp-sm">{[f.job.site, elsewhere(f) && town(f)].filter(Boolean).join(', ')}</span><Where hits={hits} /></td>
                  {by !== 'client' && <td className="cut"><span className="cp-cut2">{f.client?.name}</span></td>}
                  <td className="cp-num" style={{ whiteSpace: 'nowrap' }}>{f.job.status === 'cancelled' ? <StatusPill status="cancelled" /> : full(f.on)}</td>
                  <td><Holds f={f} /></td>
                  <td className="n">{f.due ? pounds(f.due) : '–'}</td>
                  <td>{f.job.status === 'cancelled' && f.paid === 'none' ? '–' : <Pill look={PAID[f.paid].look}>{f.left && f.paid === 'part' ? `${pounds(f.left)} due` : PAID[f.paid].name}</Pill>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="cp-list">
          {shown.map(({ f, hits }) => (
            <Item key={f.job.id} press={() => go('job', { id: f.job.id })}>
              <span className="cp-grow">
                <span className="cp-b cp-cut2">{called(f.job, f.client)}</span>
                <span className="cp-2 cp-sm cp-cut2">{[f.job.number, by !== 'client' && f.client?.name].filter(Boolean).join(' · ')} · <span style={{ whiteSpace: 'nowrap' }}>{dated(f.on)}</span></span>
                {oneLine(f) && elsewhere(f) && <span className="cp-3 cp-sm cp-cut2">{inOneLine(f)}</span>}
                <Where hits={hits} />
                <span className="cp-row far" style={{ marginTop: 6 }}><Holds f={f} />{f.job.status === 'cancelled' ? <StatusPill status="cancelled" /> : <Pill look={PAID[f.paid].look}>{PAID[f.paid].name}</Pill>}</span>
              </span>
            </Item>
          ))}
        </div>
      )}
      {more}
    </>
  )
}

/** Jobs that are done and still to be put away. */
function Ready({ few }: { few: boolean }) {
  const all = useCp((s) => s.all)
  const jobs = useRows('jobs')
  const done = useMemo(() => jobs.filter((j) => j.status === 'finished').sort(byFinished), [jobs])
  const [shown, more] = useSome(done, 6)
  const [opened, setOpened] = useState(!few)
  if (!done.length) return null
  if (!opened)
    return (
      <Card className="cp-ready">
        <span className="cp-grow"><b className="cp-b">{done.length} completed {done.length === 1 ? 'job' : 'jobs'} ready to archive</b><span className="cp-2 cp-sm" style={{ display: 'block' }}>Check that everything is on file, then put {done.length === 1 ? 'it' : 'them'} away.</span></span>
        <Btn small onClick={() => setOpened(true)}>Review</Btn>
      </Card>
    )
  return (
    <Card className="none" title="Ready to archive" more={few ? <Btn small as="plain" onClick={() => setOpened(false)}>Hide list</Btn> : <span className="cp-count">{done.length}</span>}>
      <div className="cp-list">
        {shown.map((j) => {
          const short = missing(all, j)
          const c = clientOf(j, all.clients)
          return (
            <div key={j.id} className="cp-item press">
              <button type="button" className="cp-grow cp-stretch" onClick={() => go('job', { id: j.id })}>
                <span className="cp-b cp-cut2">{called(j, c)}</span>
                <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[j.number, c?.name, j.finished_at && `completed ${dated(dayOf(j.finished_at))}`].filter(Boolean).join(' · ')}</span>
                <span className="cp-sm" style={{ display: 'block', color: short.length ? 'var(--warn)' : 'var(--good)' }}>{short.length ? short.map((s, i) => (i ? s.words[0].toLowerCase() + s.words.slice(1) : s.words)).join(', ') : 'Everything is on file'}</span>
              </button>
              <Btn small as={short.length ? undefined : 'lead'} onClick={() => open(<ArchiveSheet job={j.id} />)}><ArchiveIcon size={15} />Archive</Btn>
            </div>
          )
        })}
      </div>
      {more}
    </Card>
  )
}
