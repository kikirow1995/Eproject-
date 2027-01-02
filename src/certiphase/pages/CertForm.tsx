// A certificate: its PDF or a photo of it, what it is, and the job or the client it is filed under. One that was made with
// other software goes in the same way. What can be read of it is filled in, to be checked, and the file is kept as it came.
// One that can be read box for box becomes one of the company's own (model/own.ts), and the file it came from is kept with it.

import { Eye, FileCheck2, FileText, Paperclip, PenLine, Trash2, Undo2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { takeOut } from '../data/acts'
import { BLANK, type ClientDraft } from '../data/doing'
import { addFile, blobOf, known, MOST, PDF, type Ready, ready, withPdf } from '../data/files'
import { add, change, del, theHost, useCp, useFull, useMe, useRow, useRows } from '../data/store'
import type { NotTurned } from '../host'
import { CERT_KINDS } from '../model/choices'
import { onlyChanged, toPick, whoIs } from '../model/jobs'
import { heldAs, originalOf, ownTwin } from '../model/own'
import type { Cert, Filed, ID } from '../model/types'
import { addMonths, today } from '../model/when'
import { dropLater } from '../ui/dropped'
import { Btn, Chip, Choose, Named, Note, Seg, Sheet, sure, Text, useAsked } from '../ui/kit'
import { close, leaveFor, oops, open, say, useShut } from '../ui/nav'
import { FileBtn, Look, readPdf, Shots } from '../ui/photos'
import { PickClient } from './JobForm'

const OTHER = 'Other'
/** Reading what a PDF says is a help, and nothing waits on it for longer than this. */
const LONG = 15000
/** Whose certificate it becomes, to whoever is reading this. */
const whoseOwn = (boss: boolean) => (boss ? 'one of your own certificates' : 'one of the company’s own certificates')
const inTime = <T,>(p: Promise<T> | undefined): Promise<T | undefined> => Promise.race([Promise.resolve(p).catch(() => undefined), new Promise<undefined>((r) => setTimeout(r, LONG))])

const takeOff = (c: Cert) => {
  // which of the ones in EProject it is goes with it, and nobody but the creator can put that back
  if (!useCp.getState().me.boss) return close(), dropLater('certs', [c.id], 'Certificate deleted')
  const back = takeOut('certs', c)
  close()
  say('Certificate deleted', { name: 'Undo', act: back })
}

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
  /** It was completed in another app and could be read box for box: which app, and what sort it is. */
  const [from, setFrom] = useState<{ app: string; kind: string }>()
  const [busy, setBusy] = useState(false)
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])
  /** Whether it has been said whose it is, which can be while its PDF is still being read. */
  const placed = useRef(false)
  useEffect(() => void (placed.current = !!on || !!whose || !!draft))
  /** What was read of a file goes again with it: chosen by mistake, it is not to leave its number on the next one. */
  const unread = useRef<(() => void)[]>([])
  const fill = <T,>(put: (to: (is: T) => T) => void, to: T, blank: T) => {
    // what has been put in already is left as it is
    put((is) => (is === blank ? to : is))
    unread.current.push(() => put((is) => (is === to ? blank : is)))
  }
  const takeAway = () => {
    for (const back of unread.current) back()
    unread.current = []
    setPaper(undefined)
    setRead(undefined)
    setFrom(undefined)
  }
  const saved = useRow('files', was?.file_id)
  const mine = !was || me.boss || was.by_id === me.id
  // what it says is what is on it. It is put right where it is drawn from, and nowhere else
  const own = !!saved && !!originalOf(saved)
  const fixed = !mine || own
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
    setFrom(got?.from ? { app: got.from, kind: got.kind } : undefined)
    if (was || file.type !== PDF || !theHost().readCertificate) return
    const some = got && [got.kind, got.number, got.issued, got.client].some(Boolean)
    setRead(some ? 'some' : 'none')
    if (!some) return
    if (got.kind) {
      // one that was made in the app has the name that it goes by there, and the list takes it in
      const listed = CERT_KINDS.includes(got.kind) || !!got.from
      fill(setKind, listed ? got.kind : OTHER, '')
      if (!listed) fill(setCalled, got.kind, '')
    }
    if (got.number) fill(setNumber, got.number, '')
    if (got.issued) fill(setIssued, got.issued, today())
    if (got.next) fill(setNext, got.next, '')
    if (got.outcome) fill(setOutcome, got.outcome, null)
    if (!either || placed.current || !got.client) return
    const same = whoIs(got.client, got.postcode, clients.filter((c) => !c.archived), jobs)
    setBy('client')
    if (same) fill<ID | null>(setWhose, same.id, null)
    else fill<ClientDraft | undefined>(setDraft, { ...BLANK, name: got.client, address: got.address, postcode: got.postcode }, undefined)
  }

  const needs = [
    by === 'job' ? !on && 'a job' : !whose && !draft?.name.trim() && 'a client',
    !kind && 'a certificate type',
    report && !was && !outcome && 'the outcome',
  ].filter((x) => !!x)
  /** Saying that it is something else is a way to have it left as it is. */
  const becomes = !was && !!paper && !!from && from.kind === kind
  // it is only in EProject, where it is made, once there is somebody for it to be for
  const nobody = by === 'job' && !!on && !jobs.find((j) => j.id === on)?.client_id
  const shut = useShut()
  const save = async () => {
    setBusy(true)
    try {
      const file_id = paper ? await addFile(paper, by === 'job' ? { job_id: on } : { boss: true }, 'certificate') : (was?.file_id ?? null)
      const client_id = by === 'client' ? (whose ?? add('clients', { ...draft!, name: draft!.name.trim(), address: draft!.address.trim(), postcode: draft!.postcode.trim() })) : null
      const home = by === 'job' ? { job_id: on || null, ...(full ? { client_id: null } : {}) } : { job_id: null, client_id }
      const row = { ...home, kind: (kind === OTHER && called.trim()) || kind, number: number.trim(), outcome: report || kind === was?.kind ? outcome : null, issued_on: issued || null, next_on: next || null, file_id }
      shut()
      // what came with it goes again with it
      const without = () => {
        if (paper && file_id) del('files', file_id)
        if (client_id && !whose) del('clients', client_id)
      }
      if (was) {
        const to = onlyChanged(row, was)
        if (!Object.keys(to).length) return
        const back = change('certs', was.id, to)
        return say('Certificate updated', {
          name: 'Undo',
          act: () => {
            back()
            without()
          },
        })
      }
      const id = add('certs', row)
      if (becomes && me.boss && !nobody) return say('Certificate added. It is being converted to your own.')
      say('Certificate added', { name: 'Undo', act: () => (del('certs', id), without()) })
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
            {own && <Original of={saved} />}
          </div>
        </div>
      ) : paper ? (
        <div className="cp-row">
          <div className="cp-shot" style={{ width: 118 }}>
            {paper.small ? <img src={paper.url} alt="Certificate" /> : <span className="cp-paper"><FileText size={24} /><span className="cp-xs">PDF</span></span>}
            <button type="button" className="cp-shot-off" aria-label="Remove file" title="Remove" onClick={takeAway}><X size={16} /></button>
          </div>
          <div className="cp-col tight cp-grow">
            <span className="cp-2" style={{ overflowWrap: 'anywhere' }}>{paper.name}</span>
            {!paper.small && <Btn onClick={() => readPdf(paper.full, paper.name || 'Certificate.pdf')}><Eye size={16} />View PDF</Btn>}
          </div>
        </div>
      ) : mine && (
        <Named label="Certificate file">
          <FileBtn take={take} any one full as={was ? undefined : 'lead'}><Paperclip size={16} />Upload PDF or photo</FileBtn>
          {!was && <p className="cp-hint">Any certificate can be uploaded, including one completed in another app. The file is always kept exactly as it is.</p>}
        </Named>
      )}
      {was && saved && <Turn of={was} file={saved} />}
      {becomes && (
        <Note as="good">
          <b className="cp-b">Completed in {from.app}.</b> Every box on it could be read, so it will become {whoseOwn(me.boss)}{nobody ? ' once the job has a client' : me.boss ? ', here and in EProject' : ' the next time your manager opens the app'}. The original PDF is kept with it.
        </Note>
      )}
      {read === 'some' && <Note as="info">The details below have been read from the PDF. Check them against the certificate before you save.</Note>}
      {read === 'none' && <Note as="info">The details could not be read from this PDF. Enter them below: the file itself will be saved as it is.</Note>}
      {either && (
        <Named label="File under">
          <Seg full label="File under" value={by} set={setBy} options={[['job', 'A job'], ['client', 'A client']]} />
        </Named>
      )}
      {!job && (!was || (me.boss && full)) && by === 'job' && <Choose label="Job" value={on} set={setOn} hint={!jobs.length ? (me.boss ? 'There are no jobs yet. You can file it under a client instead.' : 'Certificates are filed on the jobs you are assigned to. You have none at the moment.') : undefined} options={[['', 'Select'], ...toPick(jobs, on)]} />}
      {either && by === 'client' && <PickClient value={whose} set={setWhose} draft={draft} setDraft={setDraft} />}
      {own ? <Text label="Certificate type" value={kind} set={setKind} disabled /> : <Choose label="Certificate type" value={kind} set={setKind} options={[['', 'Select'], ...(kind && !CERT_KINDS.includes(kind) ? [[kind, kind] as [string, string]] : []), ...CERT_KINDS.map((k): [string, string] => [k, k])]} />}
      {kind === OTHER && <Text label="Name of certificate" optional value={called} set={setCalled} disabled={!mine} maxLength={120} placeholder="For example, Gas safety record" />}
      <div className="cp-two half">
        <Text label="Certificate number" value={number} set={setNumber} disabled={fixed} />
        <Text label="Date issued" type="date" value={issued} set={setIssued} disabled={fixed} />
      </div>
      {report && own && outcome && <Text label="Outcome" value={outcome === 'satisfactory' ? 'Satisfactory' : 'Unsatisfactory'} set={() => {}} disabled />}
      {report && !own && (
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
          onClick={() => takeOff(was)}
        >
          <Trash2 size={16} />
          Delete certificate
        </Btn>
      )}
    </Sheet>
  )
}

/** The PDF that one of the company's own was made from. */
function Original({ of }: { of: Filed }) {
  const [busy, setBusy] = useState(false)
  const was = originalOf(of)!
  const look = async () => {
    setBusy(true)
    await blobOf(was.path).then((b) => readPdf(b, was.name, 'Original certificate'), () => oops(new Error('The original could not be downloaded. Check your connection, then try again.')))
    setBusy(false)
  }
  return <Btn busy={busy} onClick={() => void look()}><FileText size={16} />View original</Btn>
}

/** For the creator: making one of their own out of a PDF, putting that right, or going back to the PDF. */
function Turn({ of, file }: { of: Cert; file: Filed }) {
  const own = theHost().eproject?.own
  const links = useRows('links')
  const certs = useRows('certs')
  const files = useCp((s) => s.all.files)
  const as = heldAs(of, file, links)
  const held = as && withPdf(as)
  const { got } = useAsked(async () => (own && held ? own.look(held).catch(() => undefined) : undefined), [held?.there, file.path])
  const [busy, setBusy] = useState(false)
  const shut = useShut()
  const [why, setWhy] = useState<NotTurned>()
  if (!own || !held) return originalOf(file) ? <Kept /> : null
  const twin = ownTwin(of, certs, files)
  if (twin)
    return (
      <Note as="info">
        <b className="cp-b">Your own version of this certificate is also filed.</b> This copy is only the PDF from the other app{originalOf(files[twin.file_id!]) ? ', and the same PDF is kept with your own version' : ''}.
        <div className="cp-btns" style={{ marginTop: 8 }}>
          <Btn small as="lead" onClick={() => (close(), open(<CertForm was={twin} />))}><FileCheck2 size={16} />Open your own version</Btn>
          <Btn small onClick={() => takeOff(of)}><Trash2 size={15} />Delete this copy</Btn>
        </div>
      </Note>
    )
  if (!got) return originalOf(file) ? <Kept /> : null
  const turn = async (pdf?: Blob) => {
    setBusy(true)
    setWhy(undefined)
    let looks = 0
    const not = await own.turn(held, pdf, (n) => void (looks = n)).catch((e: Error): NotTurned => ({ why: e.message || 'Something went wrong.' }))
    setBusy(false)
    if (not) return setWhy(not)
    shut()
    // what there is to check is said on it there
    say(`Converted to your own certificate${looks ? `, with ${looks === 1 ? 'one thing' : `${looks} things`} to check` : ''}`, looks && held.there ? { name: 'Check it', act: () => void leaveFor(() => own.open(held.there!), true).catch(oops) } : undefined)
  }
  const back = () =>
    sure({
      title: 'Keep only the original PDF?',
      children: 'Your own version is removed here and in EProject, with anything you have corrected on it. The original PDF takes its place. You can convert it again at any time.',
      yes: 'Keep only the original',
      act: () => void own.back(held.there!).then(() => (shut(), say('Kept as the original PDF')), oops),
    })
  return got !== 'back' ? (
    <>
      <Note as="info">
        {got === 'turn' ? <><b className="cp-b">Completed in Tysoft EasyCert.</b> It can become one of your own certificates, with everything that is on it. The original PDF is kept.</> : <><b className="cp-b">Filed as a PDF only.</b> If it was completed in Tysoft EasyCert, it can become one of your own certificates.</>}
        <div className="cp-btns" style={{ marginTop: 8 }}>
          <Btn small as="lead" busy={busy} onClick={() => void turn()}><FileCheck2 size={16} />Convert to your own</Btn>
        </div>
      </Note>
      {why && (
        <Note as="warn">
          <b className="cp-b">Not converted.</b> {why.why}
          {why.lost && (
            <div className="cp-btns" style={{ marginTop: 8 }}>
              <FileBtn small any one disabled={busy} take={async ([f]) => {
                const pdf = await known(f)
                if (pdf.type !== 'application/pdf') throw new Error('That is not a PDF. Choose the PDF of the certificate.')
                await turn(pdf)
              }}><Paperclip size={16} />Choose the PDF</FileBtn>
            </div>
          )}
        </Note>
      )}
    </>
  ) : (
    <Note as="good">
      <b className="cp-b">One of your own certificates.</b> It was completed in Tysoft EasyCert and converted. Anything that needs correcting is corrected in EProject, and is updated here.
      <div className="cp-btns" style={{ marginTop: 8 }}>
        <Btn small onClick={() => void leaveFor(() => own.open(held.there!), true).catch(oops)}><PenLine size={15} />Open in EProject</Btn>
        <Btn small onClick={back}><Undo2 size={15} />Keep only the original</Btn>
      </div>
    </Note>
  )
}
const Kept = () => <Note as="good">Completed in another app, and converted to {whoseOwn(false)}. The original PDF is kept with it.</Note>
