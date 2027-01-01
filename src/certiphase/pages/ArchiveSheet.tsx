// Putting a job away: what is on it, what is not, and the certificates to go with it. And afterwards, the whole
// of it as one file to keep somewhere else.

import { Archive, ArchiveRestore, Camera, Check, CircleAlert, Clock, FileBadge, FileDown, FolderDown, type LucideIcon, NotebookPen, PenLine, PoundSterling, Plus, ReceiptText, SquareCheck, Wallet } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { addFile, handOver } from '../data/files'
import { add, del, set, theHost, useCp, useFull, useMe, useRow, useRows } from '../data/store'
import { bitsOf, folderOf, missing } from '../model/archive'
import { total } from '../model/hours'
import { asItStood, byNewest, called, certName, clientOf } from '../model/jobs'
import { pounds } from '../model/money'
import type { Issued } from '../host'
import type { Cert, ID, Job } from '../model/types'
import { dated, dayOf, full, span } from '../model/when'
import { Area, Btn, Card, cls, Item, Note, Pill, Sheet, sure, useAsked, useSome } from '../ui/kit'
import { Dotted } from '../ui/jobbits'
import { useDrawn } from '../ui/linked'
import { close, go, oops, open, say } from '../ui/nav'
import { CertForm } from './CertForm'
import { AddNote, PhotosFor } from './JobSheets'
import { TakePayment } from './Payments'
import { ReceiptForm } from './Receipt'

/** Put a job away, or bring it back out. */
export function putAway(job: Job, /** What was written as it was. */ note?: ID): void {
  set('jobs', job.id, { status: 'closed' })
  say(`${job.number} archived`, { name: 'Undo', act: () => (set('jobs', job.id, asItStood(job)), note && del('notes', note)) })
}
export function bringBack(job: Job): void {
  sure({
    title: `Restore ${job.number}?`, children: 'The job returns to Completed, and employees can change their own records on it again. You can archive it again at any time.', yes: 'Restore job',
    act: () => (set('jobs', job.id, { status: 'finished' }), say(`${job.number} restored to completed jobs`, { name: 'Undo', act: () => set('jobs', job.id, asItStood(job)) })),
  })
}

export function ArchiveSheet({ job: id }: { job: ID }) {
  const all = useCp((s) => s.all)
  const job = useRow('jobs', id)
  const full_ = useFull()
  const [note, setNote] = useState('')
  if (!job) return null
  const f = folderOf(all, job)
  const bits = bitsOf(all)
  const short = Object.fromEntries(missing(all, job).map((s) => [s.key, s.words]))
  const m = all.money[id]
  const tasks = bits.tasks.get(id) ?? []
  const times = (bits.times.get(id) ?? []).filter((t) => t.ends)
  const signed = (bits.files.get(id) ?? []).find((x) => x.kind === 'signature')
  // where every one of them is still to be checked, how many there are is not said twice
  const unchecked = (bits.bills.get(id) ?? []).filter((b) => b.state === 'new').length
  const n = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`
  const save = () => {
    putAway(job, note.trim() ? add('notes', { job_id: id, text: note.trim(), hidden: true }) : undefined)
    close()
  }
  const to = (tab: string) => (close(), go('job', { id, tab }))
  return (
    <Sheet title={`Archive ${job.number}`} loses={!!note.trim()} foot={<Btn as="lead" big onClick={save}><Archive size={17} />{Object.keys(short).length ? 'Archive anyway' : 'Archive job'}</Btn>}>
      <p className="cp-2">Everything below is saved with <b className="cp-b">{called(job, f.client)}</b> and filed in the job archive. You can still add a late payment or certificate afterwards, and restore the job at any time.</p>
      <div className="cp-filing">
        <Line icon={FileBadge} name="Certificates" short={short.certs ?? (short.pdf && f.certs.length === 1 ? 'no file attached' : short.pdf)} words={f.certs.map(certName).join(', ')} act={<Btn small onClick={() => open(<AttachCerts job={id} />)}><Plus size={15} />Attach</Btn>} />
        <Line icon={ReceiptText} name="Invoice" short={short.invoice} words={m?.invoiced_on ? [m.invoice_number, f.due > 0 && pounds(f.due), dated(m.invoiced_on)].filter(Boolean).join(', ') : ''} act={<Btn small onClick={() => to('money')}>{m?.invoiced_on ? 'View' : 'Add'}</Btn>} />
        <Line icon={PoundSterling} name="Customer payments" short={short.paid ?? (m?.invoiced_on ? undefined : 'None recorded')} words={m?.paid_on ? `Paid in full ${dated(m.paid_on)}` : ''} act={m?.invoiced_on && !m.paid_on && <Btn small onClick={() => open(<TakePayment job={id} />)}>Record</Btn>} />
        <Line icon={Wallet} name="Supplier invoices" none={!f.bills} short={short.bills} words={!f.bills ? 'None on this job' : unchecked === f.bills ? '' : n(f.bills, 'invoice')} act={<Btn small as="plain" onClick={() => open(<ReceiptForm job={id} />)}>Add</Btn>} />
        <Line icon={Camera} name="Photos and documents" none={!f.photos && !f.papers} words={[n(f.photos, 'photo'), f.papers > 0 && n(f.papers, 'document')].filter(Boolean).join(', ')} act={<Btn small as="plain" onClick={() => open(<PhotosFor job={job} />)}>Add</Btn>} />
        <Line icon={NotebookPen} name="Notes" none={!f.notes} words={n(f.notes, 'note')} act={<Btn small as="plain" onClick={() => open(<AddNote job={id} />)}>Add</Btn>} />
        <Line icon={Clock} name="Labour" none={!times.length} short={short.times} words={times.length ? `${span(total(times))} recorded` : 'No time recorded'} act={short.times && <Btn small onClick={() => to('time')}>View</Btn>} />
        {tasks.length > 0 && <Line icon={SquareCheck} name="Checklist" short={short.tasks} words={`${tasks.filter((t) => t.done_at).length} of ${tasks.length} completed`} act={short.tasks && <Btn small onClick={() => to('job')}>View</Btn>} />}
        {signed && <Line icon={PenLine} name="Customer signature" words={[signed.caption, dated(dayOf(signed.created_at))].filter(Boolean).join(', ')} />}
      </div>
      <Area label="Closing note" optional rows={2} value={note} set={setNote} placeholder="Private. For example, where the keys were returned, or what to check on the next visit" />
      {!full_ && <Note as="info">Restore and search work now. Client details as they were at the time are kept once the account update has been applied.</Note>}
    </Sheet>
  )
}
const Line = ({ icon: Icon, name, words, short, none, act }: { icon: LucideIcon; name: string; words: string; short?: string; /** There is nothing of it, which is not a thing to tick. */ none?: boolean; act?: ReactNode }) => (
  <div className={cls('cp-filing-line', short && 'short')}>
    <Icon size={18} />
    <span className="cp-grow">
      <span className="cp-b">{name}</span>
      <span className="cp-sm">{short ? <><CircleAlert size={14} />{[words, short].filter(Boolean).join(': ')}</> : <>{!none && <Check size={14} />}{words}</>}</span>
    </span>
    {act}
  </div>
)

// ── certificates to go with it ──

/** Bring one over from EProject, with its PDF, so that everybody on the job can see it. What comes back takes it out again. */
export async function bringCert(job: Job, g: Issued): Promise<() => void> {
  const pdf = await theHost().eproject!.pdf(job.eproject!, g.id)
  const file_id = await addFile(new File([pdf.blob], pdf.name, { type: 'application/pdf' }), { job_id: job.id }, 'certificate')
  const id = add('certs', { job_id: job.id, kind: g.kind, number: g.number, outcome: g.outcome, issued_on: g.issued, next_on: g.next, file_id, eproject: g.id })
  return () => (del('certs', id), del('files', file_id))
}
/** The ones issued on the linked project that are not here yet. Asked for again when something in the project has changed. */
export function useIssued(job: Job): Issued[] {
  const host = theHost()
  const certs = useRows('certs')
  const changed = useDrawn().find((d) => d.id === job.eproject)?.updated
  const { got } = useAsked(async () => (job.eproject && host.eproject ? host.eproject.certs(job.eproject).catch(() => []) : []), [job.eproject, changed])
  return (got ?? []).filter((g) => !certs.some((x) => x.eproject === g.id))
}

/** Every certificate that could go on a job: what is on file for the client, what has been issued in EProject, or one from this device. */
export function AttachCerts({ job: id }: { job: ID }) {
  const job = useRow('jobs', id)
  return job ? <Attach job={job} /> : null
}
function Attach({ job }: { job: Job }) {
  const certs = useRows('certs').filter((c) => !c.superseded)
  const jobs = useCp((s) => s.all.jobs)
  const mine = certs.filter((c) => c.job_id === job.id)
  const theirs = job.client_id ? certs.filter((c) => c.client_id === job.client_id).sort(byNewest) : []
  // on another job for the same client: moved only if they mean it
  const others = job.client_id ? certs.filter((c) => c.job_id && c.job_id !== job.id && jobs[c.job_id]?.client_id === job.client_id).sort(byNewest) : []
  const [some, more] = useSome(others, 20)
  const fresh = useIssued(job)
  const [busy, setBusy] = useState('')
  const move = (c: Cert) => {
    set('certs', c.id, { job_id: job.id, client_id: null })
    say('Certificate attached', { name: 'Undo', act: () => set('certs', c.id, { job_id: c.job_id, client_id: c.client_id }) })
  }
  const bring = async (g: Issued) => {
    setBusy(g.id)
    await bringCert(job, g).then((undo) => say('Certificate attached', { name: 'Undo', act: undo }), oops)
    setBusy('')
  }
  const line = (c: Cert, act?: ReactNode, under?: string) => (
    <Item key={c.id} press={act ? undefined : () => open(<CertForm was={c} />)}>
      <FileBadge size={17} />
      <span className="cp-grow">
        <span className="cp-b">{c.kind}</span>
        <span className="cp-2 cp-sm" style={{ display: 'block' }}><Dotted of={[c.number, c.issued_on && (under ? full(c.issued_on) : `issued ${full(c.issued_on)}`), under]} /></span>
      </span>
      {act}
    </Item>
  )
  return (
    <Sheet title="Attach certificates" foot={<Btn as="lead" big onClick={close}>Done</Btn>}>
      <Card className="none" title="On this job">{mine.length ? <div className="cp-list">{mine.map((c) => line(c))}</div> : <p className="cp-2" style={{ padding: '4px 16px 16px' }}>None attached yet.</p>}</Card>
      {fresh.length > 0 && (
        <Card className="none" title="Issued in EProject">
          <div className="cp-list">
            {fresh.map((g) => (
              <Item key={g.id}>
                <FileBadge size={17} />
                <span className="cp-grow"><span className="cp-b">{g.kind}</span><span className="cp-2 cp-sm" style={{ display: 'block' }}><Dotted of={[g.number, g.issued && `issued ${full(g.issued)}`]} /></span></span>
                <Btn small as="lead" busy={busy === g.id} onClick={() => void bring(g)}>Attach</Btn>
              </Item>
            ))}
          </div>
        </Card>
      )}
      {theirs.length > 0 && <Card className="none" title="On file for this client"><div className="cp-list">{theirs.map((c) => line(c, <Btn small as="lead" onClick={() => move(c)}>Attach</Btn>))}</div></Card>}
      {others.length > 0 && <Card className="none" title="On this client’s other jobs"><div className="cp-list">{some.map((c) => line(c, <Btn small onClick={() => move(c)}>Move here</Btn>, jobs[c.job_id!]?.number))}</div>{more}</Card>}
      <Btn full onClick={() => open(<CertForm job={job.id} />)}><Plus size={16} />Add a certificate from this device</Btn>
    </Sheet>
  )
}

// ── afterwards ──

/** What is said at the top of a job that has been put away, and what can be done with it. */
export function InArchive({ job }: { job: Job }) {
  const me = useMe()
  const c = useCp((s) => clientOf(job, s.all.clients))
  const now = useRow('clients', job.client_id)
  const { filed } = job
  const moved = !!filed && !!now && (['name', 'contact', 'phone', 'phone2', 'email', 'address', 'postcode'] as const).some((k) => now[k] !== filed[k])
  return (
    <div className="cp-archived">
      <Archive size={18} />
      <div className="cp-grow">
        <b className="cp-b">{job.status === 'cancelled' ? 'Cancelled job, kept in the archive' : `Archived${job.closed_at ? ` ${full(dayOf(job.closed_at))}` : ''}`}</b>
        <div className="cp-2 cp-sm">{me.boss ? `All records are kept with this job.${moved ? ` ${c?.name}’s details are shown as they were then.` : ''}` : 'This job is complete. Its records can be viewed but no longer changed.'}</div>
      </div>
      {me.boss && (
        <div className="cp-btns">
          <Btn small as="lead" onClick={() => open(<JobFile job={job} />)}><FolderDown size={16} />Download job file</Btn>
          {job.status === 'closed' && <Btn small onClick={() => bringBack(job)}><ArchiveRestore size={16} />Restore</Btn>}
        </div>
      )}
    </div>
  )
}

/** The whole job as one ZIP, or just the record of it as a PDF. */
export function JobFile({ job }: { job: Job }) {
  const [at, setAt] = useState<[number, number]>()
  const [done, setDone] = useState<{ blob: Blob; name: string; files: number; lost: string[] }>()
  const [busy, setBusy] = useState(false)
  const all = useCp((s) => s.all)
  const f = folderOf(all, job)
  const scenes = bitsOf(all).scenes.get(job.id)?.length ?? 0
  const make = async () => {
    try {
      const { jobFile } = await import('../data/jobfile')
      setAt([0, 1])
      setDone(await jobFile(job.id, (a, b) => setAt([a, b])))
    } catch (e) {
      oops(e)
    }
    setAt(undefined)
  }
  const record = async () => {
    setBusy(true)
    try {
      const { jobRecord } = await import('../data/report')
      const got = await jobRecord(job.id)
      await handOver(got.blob, got.name)
    } catch (e) {
      oops(e)
    }
    setBusy(false)
  }
  return (
    <Sheet mid title={`Job file: ${job.number}`} foot={done ? <Btn as="lead" big onClick={() => void handOver(done.blob, done.name)}><FileDown size={17} />Save job file</Btn> : <Btn as="lead" big busy={!!at} onClick={() => void make()}><FolderDown size={17} />Prepare job file</Btn>}>
      <p className="cp-2">One ZIP file with a full PDF record of the job, and every original file in named folders: certificates, photos, {scenes > 0 && 'scenes, '}supplier invoices, documents and the customer’s signature.</p>
      <p className="cp-row wrap" style={{ gap: 6 }}>{([[f.certs.length, 'certificate'], [scenes, 'scene'], [f.photos, 'photo'], [f.papers, 'document'], [f.bills, 'supplier invoice'], [f.notes, 'note'], [f.payments.length, 'payment']] as const).filter(([n]) => n > 0).map(([n, name]) => <Pill key={name}>{n} {n === 1 ? name : `${name}s`}</Pill>)}</p>
      {at && <div role="status"><div className="cp-meter"><i style={{ width: `${(at[0] / at[1]) * 100}%` }} /></div><p className="cp-2 cp-sm" style={{ marginTop: 6 }}>Collecting files, {at[0]} of {at[1]}</p></div>}
      {done && (done.lost.length ? <Note><b className="cp-b">{done.lost.length} {done.lost.length === 1 ? 'file is' : 'files are'} not included</b><div>They could not be downloaded just now. Check your connection and prepare the file again for a complete copy.</div></Note> : <Note as="good">Complete: {done.files} files, {done.blob.size > 1e6 ? `${(done.blob.size / 1e6).toFixed(1)} MB` : `${Math.ceil(done.blob.size / 1000)} KB`}.</Note>)}
      <Note as="info">This includes prices, costs and private notes. To send something to the customer, use Job report instead.</Note>
      <Btn full busy={busy} onClick={() => void record()}><FileDown size={16} />PDF record only</Btn>
    </Sheet>
  )
}
