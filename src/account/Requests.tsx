// A customer has had something added by somebody who does not use the app: they ask for it to be put
// on their build, and send the certificate for it. The electrician looks at it and answers.

import { ExternalLink, FilePlus2, FileText, Gift, Inbox, Paperclip, Pencil, Plus, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { addNote } from '../model/notes'
import { today, uid } from '../model/ops'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { confirmDialog, Empty, Field, fmtDate, Modal, Num, Select, Text } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { startImport } from '../certs/importing'
import { ask, db, toPay } from './api'
import { pounds, useAccount } from './state'
import { countAsks, FILES, openTheirs } from './sync'

interface Sent {
  path: string
  name: string
  size: number
}
interface Request {
  id: ID
  copy_id: ID | null
  firm_id: ID
  job_id: ID
  job_name: string
  customer_id: ID
  title: string
  details: string
  place: string
  done_by: string
  done_on: string | null
  files: Sent[]
  fee_pence: number
  paid_at: string | null
  status: 'draft' | 'sent' | 'visit' | 'accepted' | 'declined'
  answer: string
  visit_pence: number | null
  visited_on: string | null
  answered_at: string | null
  /** The customer has put something right since it was sent. */
  changed_at?: string | null
  created_at: string
}

const WHERE: Record<Request['status'], [tone: string, theirs: string, ours: string]> = {
  draft: ['', 'Not sent yet', 'Not paid for yet'],
  sent: ['blue', 'With your electrician', 'To answer'],
  visit: ['warn', 'Needs a visit', 'Visit to do'],
  accepted: ['ok', 'Accepted', 'Accepted'],
  declined: ['bad', 'Not accepted', 'Not accepted'],
}
const MOST = 15 * 1024 * 1024

/** Open a certificate that was sent in. The page is opened first: a phone will only do that straight after a press. */
async function openFile(f: Sent) {
  const page = window.open('', '_blank')
  const { data, error } = await db.storage.from(FILES).createSignedUrl(f.path, 300)
  if (error || !data) {
    page?.close()
    useStore.getState().toast('That file could not be opened just now.')
  } else if (page) page.location.href = data.signedUrl
  else location.assign(data.signedUrl)
}

export default function RequestsScreen() {
  const me = useAccount((s) => s.me)
  const prices = useAccount((s) => s.prices)
  const [list, setList] = useState<Request[]>()
  const [wrong, setWrong] = useState(false)
  const [people, setPeople] = useState<Record<ID, { name: string; email: string; phone: string }>>({})
  const [asking, setAsking] = useState<Request | 'new'>()
  const customer = me?.role === 'customer'
  const builds = useStore((s) => s.index)
  const load = useCallback(async () => {
    const { data, error } = await db.from('requests').select('*').order('created_at', { ascending: false }).limit(300)
    setWrong(!!error)
    if (error) return
    setList(data as Request[])
    void countAsks()
    if (me?.role !== 'customer') {
      const { data: who } = await db.rpc('asking')
      setPeople(Object.fromEntries(((who as { id: ID; name: string; email: string; phone: string }[] | null) ?? []).map((x) => [x.id, x])))
    }
  }, [me?.role])
  useEffect(() => void load(), [load])
  if (!me) return null
  // the creator sees the ones not paid for as well, and can let anybody off
  const shown = customer || me.role === 'creator' ? list : list?.filter((r) => r.status !== 'draft')
  const waiting = shown?.filter((r) => r.status === 'sent' || r.status === 'visit') ?? []
  const rest = shown?.filter((r) => !waiting.includes(r)) ?? []
  const card = (r: Request) => (customer ? <Mine key={r.id} r={r} onChange={load} onEdit={() => setAsking(r)} /> : <Theirs key={r.id} r={r} who={people[r.customer_id]} mine={r.firm_id === me.firm?.id} onChange={load} />)
  return (
    <>
      <div className="topbar">
        <div className="title">Requests</div>
        <div className="grow" />
        {customer && builds.length > 0 && (
          <button className="btn primary sm" onClick={() => setAsking('new')} data-tour="ask-add-on">
            <Plus size={16} /> Ask for an add-on
          </button>
        )}
      </div>
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 760 }}>
          <p className="small muted">
            {customer
              ? `Had something added by another electrician? Ask for it to be put on your build. It is ${prices ? pounds(prices.request) : 'a small fee'} each time, and you send in the certificate for the work. With no certificate, an electrician has to be paid to come and check it first.`
              : 'Customers ask here for work done by somebody else to be put on their build. Look at the certificate they have sent, then answer.'}
          </p>
          {wrong && <div className="issue warn">There is no connection just now, so this page may not be up to date.</div>}
          {!list && !wrong && <div className="muted">Loading…</div>}
          {shown && !shown.length && (
            <Empty icon={<Inbox size={28} />} title="No requests" text={customer ? (builds.length ? undefined : 'You can ask once a build has been shared with you.') : 'Nothing to answer.'}>
              {customer && builds.length > 0 && (
                <button className="btn primary" onClick={() => setAsking('new')}>
                  <FilePlus2 size={16} /> Ask for an add-on
                </button>
              )}
            </Empty>
          )}
          {waiting.map(card)}
          {rest.map(card)}
        </div>
      </div>
      {asking && <AskFor was={asking === 'new' ? undefined : asking} onClose={() => setAsking(undefined)} onDone={load} />}
    </>
  )
}

function Head({ r, ours }: { r: Request; ours?: boolean }) {
  const [tone, theirs, us] = WHERE[r.status]
  return (
    <>
      <div className="who-line">
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold">{r.title}</div>
          <div className="tiny muted">
            {r.job_name} · {fmtDate(r.paid_at ?? r.created_at)}
            {r.changed_at ? ` · changed ${fmtDate(r.changed_at)}` : ''}
          </div>
        </div>
        <span className={`chip ${tone}`}>{ours ? us : theirs}</span>
      </div>
      {(r.place || r.done_by || r.done_on) && (
        <div className="small">
          {[r.place && `Where: ${r.place}`, r.done_by && `Done by ${r.done_by}`, r.done_on && fmtDate(r.done_on)].filter(Boolean).join(' · ')}
        </div>
      )}
      {r.details && (
        <p className="small" style={{ whiteSpace: 'pre-wrap' }}>
          {r.details}
        </p>
      )}
      {r.files.length > 0 && (
        <div className="acts">
          {r.files.map((f) => (
            <button key={f.path} className="btn sm" onClick={() => void openFile(f)}>
              <FileText size={15} /> <span className="ellipsis" style={{ maxWidth: 220 }}>{f.name}</span> <ExternalLink size={13} />
            </button>
          ))}
        </div>
      )}
    </>
  )
}

/** One of the customer's own. */
function Mine({ r, onChange, onEdit }: { r: Request; onChange: () => Promise<void>; onEdit: () => void }) {
  const by = useStore((s) => s.index.find((m) => m.id === r.copy_id)?.sharedBy) || 'your electrician'
  return (
    <div className="card who" data-request={r.id}>
      <Head r={r} />
      {r.status === 'visit' && (
        <div className="issue warn">
          <div>
            An electrician needs to come and check this before it can go on your build{r.visit_pence ? `. It is ${pounds(r.visit_pence)}, paid to ${by} direct` : ''}. Get in touch with them to arrange it.
          </div>
        </div>
      )}
      {r.visited_on && <div className="small muted">Checked on {fmtDate(r.visited_on)}.</div>}
      {r.answer && (
        <p className="small" style={{ whiteSpace: 'pre-wrap' }}>
          <b>{by}:</b> {r.answer}
        </p>
      )}
      {(r.status === 'sent' || r.status === 'visit') && (
        <div className="acts">
          <button className="btn sm" onClick={onEdit}>
            <Pencil size={15} /> {r.files.length ? 'Change it' : 'Change it, or add the certificate'}
          </button>
        </div>
      )}
      {r.status === 'accepted' && !r.answer && <div className="small muted">It will show on your build when {by} next brings it up to date.</div>}
      {r.status === 'draft' && (
        <div className="acts">
          <button className="btn sm primary" onClick={onEdit}>
            Finish and send
          </button>
          <button
            className="btn sm ghost danger"
            onClick={async () => {
              if (!(await confirmDialog('Throw this away?', 'It has not been sent, and nothing has been paid for it.', 'Throw away'))) return
              await tryTo(async () => {
                if (r.files.length) await db.storage.from(FILES).remove(r.files.map((f) => f.path))
                const { error } = await db.from('requests').delete().eq('id', r.id)
                if (error) throw new Error(error.message)
              })
              await onChange()
            }}
          >
            Throw away
          </button>
        </div>
      )}
    </div>
  )
}

/** One to be answered. */
function Theirs({ r, who, mine, onChange }: { r: Request; who?: { name: string; email: string; phone: string }; mine: boolean; onChange: () => Promise<void> }) {
  const may = useAccount((s) => s.me?.may)
  const [doing, setDoing] = useState<'accepted' | 'visit' | 'declined'>()
  const [words, setWords] = useState(r.answer)
  const [again, setAgain] = useState(false)
  const [price, setPrice] = useState<number | undefined>(r.visit_pence === null ? undefined : r.visit_pence / 100)
  const [checked, setChecked] = useState(r.visited_on ?? today())
  const [busy, setBusy] = useState(false)
  const waiting = r.status === 'sent' || r.status === 'visit'
  const open = waiting || again
  // taken on the strength of a certificate, or of a visit
  const needsVisit = !r.files.length || r.status === 'visit' || !!r.visited_on
  const send = async () => {
    setBusy(true)
    const ok = await tryTo(async () => {
      const { error } = await db.rpc('answer_request', { request: r.id, outcome: doing, words: words.trim(), visit: doing === 'visit' && price !== undefined ? Math.round(price * 100) : null, visited: doing === 'accepted' && needsVisit ? checked : null })
      if (error) throw new Error(error.message)
    }, 'Answered.')
    setBusy(false)
    if (!ok) return
    setDoing(undefined)
    setAgain(false)
    await onChange()
  }
  /** As if it had never been answered. */
  const undo = async () => {
    setBusy(true)
    const ok = await tryTo(async () => {
      const { error } = await db.rpc('answer_request', { request: r.id, outcome: 'sent' })
      if (error) throw new Error(error.message)
    }, 'Your answer has been taken back. It is waiting to be answered again.')
    setBusy(false)
    if (!ok) return
    setAgain(false)
    setWords('')
    await onChange()
  }
  const toJob = () =>
    tryTo(async () => {
      const firm = useAccount.getState().me!.firm!
      let from = firm
      if (!mine) {
        const { data } = await db.from('firms').select('id,name').eq('id', r.firm_id).single()
        from = { ...firm, ...(data as { id: ID; name: string }) }
      }
      await openTheirs(from, r.job_id)
      const p = useStore.getState().project
      if (!p || (p.from?.id ?? p.id) !== r.job_id) throw new Error('That job could not be opened.')
      const mark = `Add-on: ${r.title}`
      // a reminder on the job of what is to be drawn on it, once
      if (r.status === 'accepted' && !p.notebook?.some((n) => n.text.startsWith(mark)))
        useStore.getState().mutate((d) => void addNote(d, { kind: 'todo', text: [mark, r.place && `Where: ${r.place}`, r.done_by && `Done by ${r.done_by}${r.done_on ? `, ${fmtDate(r.done_on)}` : ''}`, r.visited_on && `Checked ${fmtDate(r.visited_on)}`, r.details].filter(Boolean).join('\n') }))
      useStore.getState().setUi({ tab: r.status === 'accepted' ? 'notes' : 'model' })
    })
  /** What they sent in goes on the job, with the rest of its certificates. */
  const toCerts = async () => {
    setBusy(true)
    await tryTo(async () => {
      const files: File[] = []
      for (const f of r.files) {
        const { data, error } = await db.storage.from(FILES).download(f.path)
        if (error || !data) throw new Error(`${f.name} could not be fetched just now.`)
        files.push(new File([data], f.name, { type: data.type || (/\.pdf$/i.test(f.path) ? 'application/pdf' : 'image/jpeg') }))
      }
      if (!(await toJob())) return
      const p = useStore.getState().project
      if (p) startImport({ files, own: [], job: p.id, known: { by: r.done_by, issued: r.done_on ?? undefined, client: p.client.name } })
    })
    setBusy(false)
  }
  return (
    <div className="card who" data-request={r.id}>
      <Head r={r} ours />
      {who && (
        <div className="small muted">
          From {who.name || who.email} · <a href={`mailto:${who.email}`}>{who.email}</a>
          {who.phone ? (
            <>
              {' · '}
              <a href={`tel:${who.phone}`}>{who.phone}</a>
            </>
          ) : null}
        </div>
      )}
      {r.status === 'draft' && (
        <div className="acts">
          <button
            className="btn sm"
            disabled={busy}
            onClick={async () => {
              if (!(await confirmDialog('Send this one free?', `It has not been paid for. Letting them off the ${pounds(r.fee_pence)} sends it to the electrician now.`, 'Send it free'))) return
              setBusy(true)
              await tryTo(() => ask('people', { do: 'waive', request: r.id }), 'Sent, with nothing to pay.')
              setBusy(false)
              await onChange()
            }}
          >
            <Gift size={15} /> Let them off the {pounds(r.fee_pence)}
          </button>
        </div>
      )}
      {!r.files.length && open && <div className="issue warn">No certificate was sent with this, so an electrician has to check the work before it is accepted.</div>}
      {r.status === 'visit' && r.visit_pence !== null && <div className="small">You said {pounds(r.visit_pence)} to go and check it, which they pay you direct.</div>}
      {r.answer && (
        <p className="small" style={{ whiteSpace: 'pre-wrap' }}>
          <b>You said:</b> {r.answer}
        </p>
      )}
      <div className="acts">
        {open && may && (
          <>
            <button className="btn sm primary" onClick={() => setDoing('accepted')}>
              Accept
            </button>
            <button className="btn sm" onClick={() => setDoing('visit')}>
              {r.status === 'visit' ? 'Change the visit' : 'Needs a visit'}
            </button>
            <button className="btn sm ghost danger" onClick={() => setDoing('declined')}>
              Do not accept
            </button>
          </>
        )}
        {may && r.status !== 'draft' && r.status !== 'sent' && open && (
          <button className="btn sm" disabled={busy} onClick={() => void undo()}>
            Take my answer back
          </button>
        )}
        {may && !waiting && r.status !== 'draft' && (
          <button className="btn sm" onClick={() => setAgain(!again)}>
            {again ? 'Leave it as it is' : 'Change my answer'}
          </button>
        )}
        {(open || r.status === 'accepted') && (
          <button className="btn sm" onClick={() => void toJob()}>
            {r.status === 'accepted' ? 'Open the job to add it' : 'Open the job'}
          </button>
        )}
        {r.status === 'accepted' && r.files.length > 0 && (
          <button className="btn sm" disabled={busy} onClick={() => void toCerts()}>
            <FileText size={15} /> Put the certificate on the job
          </button>
        )}
      </div>
      {doing && (
        <Modal
          title={doing === 'accepted' ? 'Accept it' : doing === 'visit' ? 'An electrician has to check it' : 'Do not accept it'}
          onClose={() => setDoing(undefined)}
          footer={
            <button className="btn primary" disabled={busy || (doing === 'declined' && !words.trim())} onClick={() => void send()}>
              {busy ? 'Sending…' : 'Send the answer'}
            </button>
          }
        >
          <div className="col gap12">
            {doing === 'visit' && <Num label="What you charge to go and check it" unit="£" min={0} value={price} onChange={setPrice} hint="They pay you direct, not through the app." />}
            {doing === 'accepted' && needsVisit && (
              <Field label="The day it was checked">
                <input type="date" value={checked} max={today()} onChange={(e) => setChecked(e.target.value)} />
              </Field>
            )}
            <Text label={doing === 'declined' ? 'Why not' : 'Anything to tell them (optional)'} area rows={3} value={words} onChange={setWords} />
            {doing === 'accepted' && <p className="small muted">Then open the job to draw it on, and bring the customer’s copy up to date from Share.</p>}
          </div>
        </Modal>
      )}
    </div>
  )
}

/** Asking for something: which build, what it is, and the certificate for it. */
function AskFor({ was, onClose, onDone }: { was?: Request; onClose: () => void; onDone: () => Promise<void> }) {
  const builds = useStore((s) => s.index)
  const price = useAccount((s) => s.prices?.request)
  const [copy, setCopy] = useState<ID>(was?.copy_id ?? builds[0]?.id ?? '')
  const [title, setTitle] = useState(was?.title ?? '')
  const [place, setPlace] = useState(was?.place ?? '')
  const [by, setBy] = useState(was?.done_by ?? '')
  const [on, setOn] = useState(was?.done_on ?? '')
  const [details, setDetails] = useState(was?.details ?? '')
  const [had, setHad] = useState<Sent[]>(was?.files ?? [])
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  // kept if paying does not come off, so that it is not made twice
  const id = useRef(was?.id)
  const box = useRef<HTMLInputElement>(null)
  const none = !had.length && !files.length
  // it has gone, and been paid for: this only puts it right
  const gone = !!was && was.status !== 'draft'
  const fee = was?.fee_pence ?? price
  const send = async () => {
    if (none && !gone && !(await confirmDialog('Send it with no certificate?', 'It cannot go on your build until an electrician has been to check it, which you pay them for. If you can get the certificate from whoever did the work, add it first.', 'Send it anyway', false))) return
    setBusy(true)
    const ok = await tryTo(async () => {
      const row = { title: title.trim(), details: details.trim(), place: place.trim(), done_by: by.trim(), done_on: on || null }
      if (id.current) {
        const { error } = await db.from('requests').update(row).eq('id', id.current)
        if (error) throw new Error(error.message)
      } else {
        const { data, error } = await db.from('requests').insert({ ...row, copy_id: copy }).select('id').single()
        if (error) throw new Error(error.message)
        id.current = (data as { id: ID }).id
      }
      const all = [...had]
      for (const f of files) {
        const path = `requests/${id.current}/${uid()}.${f.type === 'application/pdf' ? 'pdf' : (f.type.split('/')[1] ?? 'jpg')}`
        const { error } = await db.storage.from(FILES).upload(path, f, { contentType: f.type })
        if (error) throw new Error(`${f.name} could not be sent: ${error.message}`)
        all.push({ path, name: f.name.slice(0, 120), size: f.size })
      }
      setHad(all)
      setFiles([])
      const { error } = await db.from('requests').update({ files: all }).eq('id', id.current)
      if (error) throw new Error(error.message)
      if (gone) useStore.getState().toast('Changed. Your electrician sees it as it is now.')
      else await toPay({ do: 'request', id: id.current })
    })
    setBusy(false)
    await onDone()
    if (ok) onClose()
  }
  const add = (list: FileList | null) => {
    const { toast } = useStore.getState()
    const next = [...(list ?? [])].filter((f) => {
      if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(f.type)) return void toast(`${f.name} is not a PDF or a photo.`)
      if (f.size > MOST) return void toast(`${f.name} is too big: 15 MB is the most.`)
      return true
    })
    setFiles((x) => [...x, ...next].slice(0, 10 - had.length))
  }
  return (
    <Modal
      title={gone ? 'Change your request' : 'Ask for an add-on'}
      onClose={onClose}
      draft
      footer={
        <button className="btn primary" disabled={busy || !title.trim() || !copy} onClick={() => void send()}>
          {busy ? 'One moment…' : gone ? 'Save' : fee ? `Pay ${pounds(fee)} and send` : 'Send it'}
        </button>
      }
    >
      <div className="col gap12">
        {builds.length > 1 && !was && <Select label="Which building" value={copy} onChange={setCopy} options={builds.map((m) => ({ value: m.id, label: m.name }))} />}
        <Text label="What was added" placeholder="e.g. Car charger on the drive" value={title} onChange={setTitle} />
        <Text label="Where" placeholder="e.g. Outside wall of the garage" value={place} onChange={setPlace} />
        <div className="grid c2">
          <Text label="Who did the work" value={by} onChange={setBy} />
          <Field label="When">
            <input type="date" value={on} max={today()} onChange={(e) => setOn(e.target.value)} />
          </Field>
        </div>
        <Text label="Anything else" area rows={3} value={details} onChange={setDetails} />
        <div className="col gap8">
          <div className="label">Certificate for the work</div>
          {had.map((f) => (
            <Line key={f.path} name={f.name} off={() => setHad((x) => x.filter((y) => y !== f))} />
          ))}
          {files.map((f, i) => (
            <Line key={i} name={f.name} off={() => setFiles((x) => x.filter((y) => y !== f))} />
          ))}
          <input ref={box} type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" className="hide" aria-label="Certificate for the work" onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
          <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => box.current?.click()}>
            <Paperclip size={16} /> Add a PDF or a photo of it
          </button>
        </div>
        {fee && !gone ? <p className="tiny faint">The {pounds(fee)} is for looking at your request, whether or not it can be accepted.</p> : null}
      </div>
    </Modal>
  )
}

const Line = ({ name, off }: { name: string; off: () => void }) => (
  <div className="who-line">
    <FileText size={16} color="var(--muted)" />
    <span className="grow ellipsis small">{name}</span>
    <button className="icon-btn sm" aria-label={`Take off ${name}`} onClick={off}>
      <X size={15} />
    </button>
  </div>
)
