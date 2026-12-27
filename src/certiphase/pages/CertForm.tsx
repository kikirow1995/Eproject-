// A certificate: its PDF or a photo of it, what it is, and the job or the client it is filed under. One that was made with
// other software goes in the same way. What can be read of it is filled in, to be checked, and the file is kept as it came.

import { Eye, FileText, Paperclip, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { addFile, known, MOST, PDF, type Ready, ready } from '../data/files'
import { add, del, set, theHost, useFull, useMe, useRow, useRows } from '../data/store'
import { CERT_KINDS } from '../model/choices'
import { plainName, toPick } from '../model/jobs'
import type { Cert, ID } from '../model/types'
import { addMonths, today } from '../model/when'
import { Btn, Chip, Choose, Named, Note, Seg, Sheet, Text } from '../ui/kit'
import { close, oops, open, say } from '../ui/nav'
import { FileBtn, Look, readPdf, Shots } from '../ui/photos'
import { BLANK, type ClientDraft, PickClient } from './JobForm'

const OTHER = 'Other'
/** Reading what a PDF says is a help, and nothing waits on it for longer than this. */
const LONG = 15000
const inTime = <T,>(p: Promise<T> | undefined): Promise<T | undefined> => Promise.race([Promise.resolve(p).catch(() => undefined), new Promise<undefined>((r) => setTimeout(r, LONG))])

export function CertForm({ job, client, was }: { job?: ID; client?: ID; was?: Cert }) {
  const me = useMe()
  const jobs = useRows('jobs')
  const clients = useRows('clients')
  const full = useFull()
  /** Only the creator files one under a client: anybody else's is on a job of theirs. */
  const either = me.boss && full && !job
  const [on, setOn] = useState(was?.job_id ?? job ?? '')
  // with a job, or on file for a client when it belongs to no job here
  const [whose, setWhose] = useState<ID | null>(was?.client_id ?? client ?? null)
  const [draft, setDraft] = useState<ClientDraft>()
  const [by, setBy] = useState<'job' | 'client'>(whose || (either && !was && !jobs.length) ? 'client' : 'job')
  const [kind, setKind] = useState(was?.kind ?? '')
  /** What it is, where it is none of the ones listed. */
  const [called, setCalled] = useState('')
  const [number, setNumber] = useState(was?.number ?? '')
  const [outcome, setOutcome] = useState<Cert['outcome']>(was?.outcome ?? null)
  const [issued, setIssued] = useState(was?.issued_on ?? today())
  const [next, setNext] = useState(was?.next_on ?? '')
  const [paper, setPaper] = useState<Ready & { url: string }>()
  const [read, setRead] = useState<'some' | 'none'>()
  const [busy, setBusy] = useState(false)
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])
  const saved = useRow('files', was?.file_id)
  const mine = !was || me.boss || was.by_id === me.id
  // only a report has an outcome of its own, and it is for whoever adds it to say which, unless the report itself was read
  const report = /EICR|report/i.test(kind)

  const take = async ([from]: File[]) => {
    let file = await known(from)
    const got = file.type === PDF ? await inTime(theHost().readCertificate?.(new File([file], from.name, { type: PDF }))) : undefined
    // one too big for the account has been made smaller on the way
    if (file.size > MOST && got) file = new File([got.pdf], from.name, { type: PDF })
    const r = await ready(file)
    const url = URL.createObjectURL(r.small ?? r.full)
    urls.current.push(url)
    setPaper({ ...r, url })
    setRead(undefined)
    if (was || file.type !== PDF || !theHost().readCertificate) return
    const some = got && [got.kind, got.number, got.issued, got.client].some(Boolean)
    setRead(some ? 'some' : 'none')
    if (!some) return
    // what has been put in already is left as it is
    if (got.kind && !kind) {
      const listed = CERT_KINDS.includes(got.kind)
      setKind(listed ? got.kind : OTHER)
      if (!listed) setCalled(got.kind)
    }
    if (got.number && !number) setNumber(got.number)
    if (got.issued && issued === today()) setIssued(got.issued)
    if (got.next && !next) setNext(got.next)
    if (got.outcome && !outcome) setOutcome(got.outcome)
    if (!either || on || whose || draft || !got.client) return
    const same = clients.find((c) => !c.archived && plainName(c.name) === plainName(got.client))
    setBy('client')
    if (same) setWhose(same.id)
    else setDraft({ ...BLANK, name: got.client, address: got.address, postcode: got.postcode })
  }

  const needs = [
    by === 'job' ? !on && 'a job' : !whose && !draft?.name.trim() && 'a client',
    !kind && 'a certificate type',
    report && !was && !outcome && 'the outcome',
  ].filter((x) => !!x)
  const save = async () => {
    setBusy(true)
    try {
      const file_id = paper ? await addFile(paper, by === 'job' ? { job_id: on } : { boss: true }, 'certificate') : (saved?.id ?? null)
      const client_id = by === 'client' ? (whose ?? add('clients', { ...draft!, name: draft!.name.trim(), address: draft!.address.trim(), postcode: draft!.postcode.trim() })) : null
      const home = by === 'job' ? { job_id: on || null, ...(full ? { client_id: null } : {}) } : { job_id: null, client_id }
      const row = { ...home, kind: (kind === OTHER && called.trim()) || kind, number: number.trim(), outcome: report || kind === was?.kind ? outcome : null, issued_on: issued || null, next_on: next || null, file_id }
      if (was) set('certs', was.id, row)
      else add('certs', row)
      close()
      say(was ? 'Saved' : 'Certificate added')
    } catch (e) {
      setBusy(false)
      oops(e)
    }
  }
  return (
    <Sheet
      title={was ? was.kind || 'Certificate' : 'Add certificate'}
      foot={mine && (
        <>
          {needs.length > 0 && <p className="cp-hint cp-grow">To save, choose {needs.join(needs.length > 2 ? ', ' : ' and ')}.</p>}
          <Btn as="lead" big disabled={needs.length > 0} busy={busy} onClick={() => void save()}>Save</Btn>
        </>
      )}
    >
      {was?.superseded && <Note as="info">Another certificate has been issued in place of this one.</Note>}
      {saved ? (
        <div className="cp-row">
          <div style={{ width: 118 }}>
            <Shots files={[saved]} />
          </div>
          <div className="cp-col tight">
            <span className="cp-2" style={{ overflowWrap: 'anywhere' }}>{saved.name}</span>
            <Btn onClick={() => open(<Look files={[saved]} at={0} />)}><Eye size={16} />View certificate</Btn>
          </div>
        </div>
      ) : paper ? (
        <div className="cp-row">
          <div className="cp-shot" style={{ width: 118 }}>
            {paper.small ? <img src={paper.url} alt="Certificate" /> : <span className="cp-paper"><FileText size={24} /><span className="cp-xs">PDF</span></span>}
            <button type="button" className="cp-shot-off" aria-label="Remove file" title="Remove" onClick={() => (setPaper(undefined), setRead(undefined))}><X size={16} /></button>
          </div>
          <div className="cp-col tight cp-grow">
            <span className="cp-2" style={{ overflowWrap: 'anywhere' }}>{paper.name}</span>
            {!paper.small && <Btn onClick={() => readPdf(paper.full, paper.name || 'Certificate.pdf')}><Eye size={16} />View PDF</Btn>}
          </div>
        </div>
      ) : mine && (
        <Named label="Certificate file">
          <FileBtn take={take} any one full as={was ? undefined : 'lead'}><Paperclip size={16} />Upload PDF or photo</FileBtn>
          {!was && <p className="cp-hint">Any certificate can be uploaded, including one completed in another app. It is saved exactly as it is.</p>}
        </Named>
      )}
      {read === 'some' && <Note as="info">The details below have been read from the PDF. Check them against the certificate before you save.</Note>}
      {read === 'none' && <Note as="info">The details could not be read from this PDF, so please enter them below. The file itself will be saved as it is.</Note>}
      {either && (
        <Named label="File under">
          <Seg full label="File under" value={by} set={setBy} options={[['job', 'A job'], ['client', 'A client']]} />
        </Named>
      )}
      {!job && (!was || (me.boss && full)) && by === 'job' && <Choose label="Job" value={on} set={setOn} hint={!jobs.length ? (me.boss ? 'There are no jobs yet. You can file it under a client instead.' : 'Certificates are filed on the jobs you are assigned to. You have none at the moment.') : undefined} options={[['', 'Select'], ...toPick(jobs, on)]} />}
      {either && by === 'client' && <PickClient value={whose} set={setWhose} draft={draft} setDraft={setDraft} />}
      <Choose label="Certificate type" value={kind} set={setKind} options={[['', 'Select'], ...(kind && !CERT_KINDS.includes(kind) ? [[kind, kind] as [string, string]] : []), ...CERT_KINDS.map((k): [string, string] => [k, k])]} />
      {kind === OTHER && <Text label="Name of certificate" optional value={called} set={setCalled} disabled={!mine} maxLength={120} placeholder="For example, Gas safety record" />}
      <div className="cp-two half">
        <Text label="Certificate number" value={number} set={setNumber} disabled={!mine} />
        <Text label="Date issued" type="date" value={issued} set={setIssued} disabled={!mine} />
      </div>
      {report && (
        <div className="cp-field">
          <span className="cp-label">Outcome</span>
          <Seg full label="Outcome" value={outcome ?? ''} set={(v) => setOutcome(v || null)} options={[['satisfactory', 'Satisfactory'], ['unsatisfactory', 'Unsatisfactory']]} />
        </div>
      )}
      <div className="cp-field">
        <Text label="Next due date" optional type="date" value={next} set={setNext} disabled={!mine} />
        {!next && issued && (
          <div className="cp-chips">
            {[[12, '1 year'], [36, '3 years'], [60, '5 years'], [120, '10 years']].map(([m, name]) => (
              <Chip key={m} press={() => setNext(addMonths(issued, Number(m)))}>
                {name}
              </Chip>
            ))}
          </div>
        )}
      </div>
      {was && mine && (
        <Btn
          as="bad"
          onClick={() => {
            del('certs', was.id)
            close()
            say('Removed', { name: 'Undo', act: () => add('certs', was) })
          }}
        >
          <Trash2 size={16} />
          Delete certificate
        </Btn>
      )}
    </Sheet>
  )
}
