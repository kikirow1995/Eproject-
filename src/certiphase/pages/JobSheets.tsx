// The small things that are added to a job: a note, photos, materials and the invoice they came on, a certificate.

import { Camera, FileText, ImagePlus, Paperclip, Plus, ReceiptText, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useOn } from '../data/acts'
import { add, del, set, useChoices, useCp, useFull, useMe, useRow, useRows } from '../data/store'
import { CERT_KINDS, FILE_KIND, MATERIAL_STATE } from '../model/choices'
import { howMany, matches, toPick } from '../model/jobs'
import { pounds } from '../model/money'
import type { Bill, Cert, FileKind, ID, Job, Material, MaterialState } from '../model/types'
import { addMonths, today } from '../model/when'
import { Tag } from '../ui/brand'
import { Area, Btn, Chip, Choose, Field, Item, Named, Note, Pill, Pounds, Seg, Sheet, Stepper, sure, Text, Toggle } from '../ui/kit'
import { close, open, say } from '../ui/nav'
import { AddPhotos, HELD, isPhoto, PHOTO_KINDS, Shots } from '../ui/photos'

export function AddNote({ job }: { job: ID }) {
  const me = useMe()
  const j = useRow('jobs', job)
  const [text, setText] = useState('')
  const [hidden, setHidden] = useState(false)
  const save = () => {
    if (!text.trim()) return
    add('notes', { job_id: job, text: text.trim(), hidden })
    close()
    say('Note added')
  }
  return (
    <Sheet title="Add note" more={<Tag>{j?.number ?? ''}</Tag>} foot={<Btn as="lead" big disabled={!text.trim()} onClick={save}>Add</Btn>}>
      <Area label="Note" value={text} set={setText} rows={5} autoFocus placeholder="Work carried out, issues found or information for the team" />
      {me.boss && (
        <Toggle on={hidden} set={setHidden} hint="Employees assigned to this job will not see this note.">
          Private note
        </Toggle>
      )}
    </Sheet>
  )
}

/** Photos of a job. Opened from anywhere else, it asks which job, starting with the one they are clocked in to. */
export function PhotosFor({ job }: { job?: Job }) {
  const jobs = useRows('jobs')
  const now = useOn()
  const [on, setOn] = useState<ID | ''>(job?.id ?? now?.job_id ?? '')
  const j = useRow('jobs', on) ?? job
  return (
    <Sheet title={job ? 'Photos' : 'Add job photos'} more={j && <Tag>{j.number}</Tag>}>
      {!job && <Choose label="Job" value={on} set={setOn} options={[['', 'Select a job'], ...toPick(jobs, on)]} />}
      {j && <Album key={j.id} job={j} />}
    </Sheet>
  )
}
function Album({ job }: { job: Job }) {
  const files = useRows('files').filter((f) => f.job_id === job.id && isPhoto(f))
  const [kind, setKind] = useState<FileKind>(files.some((f) => f.kind === 'before') ? 'during' : 'before')
  const shown = useMemo(() => [...files].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)), [files])
  return (
    <>
      <Named label="Stage"><Seg full label="Stage" value={kind} set={setKind} options={PHOTO_KINDS.map((k) => [k, k === 'photo' ? 'General' : FILE_KIND[k]])} /></Named>
      <div className="cp-two half">
        <AddPhotos where={{ job_id: job.id }} kind={kind} as="lead" camera full>
          <Camera size={17} />
          Take photo
        </AddPhotos>
        <AddPhotos where={{ job_id: job.id }} kind={kind} as={HELD ? undefined : 'lead'} full>
          <ImagePlus size={17} />
          Upload photos
        </AddPhotos>
      </div>
      {shown.length > 0 && <Shots files={shown} />}
    </>
  )
}

/** Everything anybody has used before, newest first, to pick from rather than type again. */
function useUsedBefore(): Material[] {
  const all = useRows('materials')
  return useMemo(() => {
    const seen = new Set<string>()
    return [...all].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).filter((m) => !seen.has(m.name.toLowerCase()) && seen.add(m.name.toLowerCase()))
  }, [all])
}

export function AddMaterial({ job, bill, was }: { job: ID; bill?: ID; was?: Material }) {
  const before = useUsedBefore()
  const bills = useRows('bills').filter((b) => b.job_id === job)
  const me = useMe()
  const [name, setName] = useState(was?.name ?? '')
  const [code, setCode] = useState(was?.code ?? '')
  const [qty, setQty] = useState(Number(was?.qty ?? 1))
  const [unit, setUnit] = useState(was?.unit ?? '')
  const [pence, setPence] = useState<number | null>(was?.pence ?? null)
  const [state, setState] = useState<MaterialState>(was?.state ?? 'used')
  const [from, setFrom] = useState<ID | ''>(was?.bill_id ?? bill ?? '')
  const like = name.trim().length > 1 && !before.some((m) => m.name === name) ? before.filter((m) => matches(name, m.name, m.code)).slice(0, 5) : []
  const row = { job_id: job, name: name.trim(), code: code.trim(), qty, unit: unit.trim(), pence, state, bill_id: from || null }
  const save = (more = false) => {
    if (!row.name) return
    if (was) set('materials', was.id, row)
    else add('materials', row)
    if (!more) {
      close()
      return say(was ? 'Saved' : 'Material added')
    }
    say(`${row.name} added`)
    setName('')
    setCode('')
    setQty(1)
    setUnit('')
    setPence(null)
  }
  return (
    <Sheet
      loses={!!was || !!name.trim()}
      title={was ? 'Material' : 'Add materials'}
      form={() => save()}
      foot={
        <>
          {!was && <Btn disabled={!name.trim()} onClick={() => save(true)}>Add another</Btn>}
          <Btn as="lead" disabled={!name.trim()} onClick={() => save()}>{was ? 'Save' : 'Add'}</Btn>
        </>
      }
    >
      <div className="cp-field">
        <Text label="Item" value={name} set={setName} placeholder="RCBO 32 A type A" />
        {like.length > 0 && (
          <div className="cp-chips">
            {like.map((m) => (
              <Chip key={m.id} press={() => (setName(m.name), setCode(m.code), setUnit(m.unit), setPence(m.pence))}>
                {m.name}
              </Chip>
            ))}
          </div>
        )}
      </div>
      <div className="cp-row wrap" style={{ gap: 14, alignItems: 'flex-end' }}>
        <div className="cp-field">
          <span className="cp-label">Quantity</span>
          <Stepper label="Quantity" value={qty} set={setQty} />
        </div>
        <div style={{ flex: '1 1 110px' }}>
          <Text label="Unit" optional value={unit} set={setUnit} placeholder="each, m, box" />
        </div>
      </div>
      <div className="cp-two half">
        <Pounds label="Unit price" optional value={pence} set={setPence} hint={pence && qty !== 1 ? `${pounds(pence * qty)} in total, excluding VAT` : 'Excluding VAT'} />
        <Text label="Product code" optional value={code} set={setCode} />
      </div>
      <div className="cp-field">
        <span className="cp-label">Status</span>
        <div className="cp-chips" role="group" aria-label="Status">
          {(Object.keys(MATERIAL_STATE) as MaterialState[]).map((k) => (
            <Chip key={k} on={state === k} press={() => setState(k)}>
              {MATERIAL_STATE[k]}
            </Chip>
          ))}
        </div>
      </div>
      {bills.length > 0 && <Choose label="Supplier invoice" optional value={from} set={setFrom} options={[['', 'Not linked'], ...bills.map((b): [string, string] => [b.id, `${b.supplier || 'Supplier'} ${b.number}`.trim()])]} />}
      {was && (me.boss || was.by_id === me.id) && (
        <Btn
          as="bad"
          onClick={() => {
            del('materials', was.id)
            close()
            say('Removed', { name: 'Undo', act: () => add('materials', was) })
          }}
        >
          <Trash2 size={16} />
          Remove from job
        </Btn>
      )}
    </Sheet>
  )
}

/** Who it was bought from, with the ones that are used to pick from. */
export function Supplier({ value, set: to, disabled, fresh }: { value: string; set: (v: string) => void; disabled?: boolean; /** Nothing has been filled in yet, so some are offered. */ fresh?: boolean }) {
  const choices = useChoices()
  const bills = useRows('bills')
  const known = useMemo(() => [...new Set([...choices.suppliers, ...bills.map((x) => x.supplier)].filter(Boolean))], [choices.suppliers, bills])
  const like = fresh && !known.includes(value) ? known.filter((o) => matches(value, o)).slice(0, 6) : []
  return (
    <div className="cp-field">
      <Text label="Supplier" value={value} set={to} disabled={disabled} />
      {like.length > 0 && <div className="cp-chips">{like.map((o) => <Chip key={o} press={() => to(o)}>{o}</Chip>)}</div>}
    </div>
  )
}

export const BILL_STATE: Record<Bill['state'], [string, 'warn' | 'info' | 'good']> = { new: ['To check', 'warn'], checked: ['Checked', 'info'], paid: ['Paid', 'good'] }
const inFull = (b: Pick<Bill, 'net_pence' | 'vat_pence'>) => Number(b.net_pence ?? 0) + Number(b.vat_pence ?? 0)

/** An invoice from a supplier: a photo or a PDF of it, what it came to, the job it is for, and what was on it. ReceiptForm adds one. */
export function BillForm({ was }: { was: Bill }) {
  const me = useMe()
  const jobs = useRows('jobs')
  const b = useRow('bills', was.id) ?? was
  const [supplier, setSupplier] = useState(b.supplier)
  const [number, setNumber] = useState(b.number)
  const [dated, setDated] = useState(b.dated ?? '')
  const [net, setNet] = useState<number | null>(b.net_pence)
  const [vat, setVat] = useState<number | null>(b.vat_pence)
  const [own, setOwn] = useState(b.vat_pence !== null && Math.abs(Number(b.vat_pence) - Number(b.net_pence) / 5) > 1)
  const [on, setOn] = useState<ID | ''>(b.job_id ?? '')
  const [card, setCard] = useState(b.card)
  const [state, setState] = useState<Bill['state']>(b.state)
  const [note, setNote] = useState(b.note)
  const [ids, setIds] = useState<ID[]>([b.file_id, ...b.pages].filter((x) => x !== null))
  const files = useCp((s) => s.all.files)
  const pages = ids.map((id) => files[id]).filter(Boolean)
  const lines = useRows('materials').filter((m) => m.bill_id === b.id)
  const mine = me.boss || (b.by_id === me.id && b.state === 'new')
  const tax = own ? vat : net === null ? null : net === b.net_pence ? b.vat_pence : Math.round(net / 5)
  const save = () => {
    const [first, ...rest] = pages.map((f) => f.id)
    set('bills', b.id, { supplier: supplier.trim(), number: number.trim(), dated: dated || null, net_pence: net, vat_pence: tax, job_id: on || null, card, note: note.trim(), file_id: first ?? null, pages: rest, ...(me.boss ? { state } : {}) })
    close()
    say('Saved')
  }
  const where = on ? { job_id: on } : me.boss ? { boss: true as const } : { staff_id: me.id }
  const sum = lines.reduce((n, m) => n + Number(m.pence ?? 0) * Number(m.qty), 0)
  return (
    <Sheet title={`${b.card ? 'Receipt' : 'Invoice'}: ${b.supplier || 'supplier not entered'}`} foot={mine && <Btn as="lead" big disabled={!supplier.trim() && !pages.length} onClick={save}>Save</Btn>}>
      {pages.length > 0 && <Shots files={pages} />}
      {mine && (
        <div className="cp-two half">
          <AddPhotos where={where} kind="invoice" camera one full done={(more) => setIds([...ids, ...more])}><Camera size={17} />{pages.length ? 'Add page' : 'Take photo'}</AddPhotos>
          <AddPhotos where={where} kind="invoice" any full done={(more) => setIds([...ids, ...more])}><Paperclip size={16} />{pages.length ? 'Upload page' : 'Upload file'}</AddPhotos>
        </div>
      )}
      <Named label="Paid with">
        {mine ? <Seg full label="Paid with" value={card ? 'card' : 'account'} set={(v) => (setCard(v === 'card'), v === 'card' && state === 'checked' && setState('paid'))} options={[['account', 'Supplier account'], ['card', 'Company card']]} /> : <p>{b.card ? 'Company card' : 'Supplier account'}</p>}
      </Named>
      <Supplier value={supplier} set={setSupplier} disabled={!mine} fresh={!b.supplier && mine} />
      <div className="cp-two half">
        <Text label="Invoice number" value={number} set={setNumber} disabled={!mine} />
        <Text label="Invoice date" type="date" value={dated} set={setDated} disabled={!mine} />
      </div>
      <div className="cp-two half">
        <Pounds label="Excluding VAT" value={net} set={setNet} />
        {own ? <Pounds label="VAT" value={vat} set={setVat} /> : (
          <Field label="VAT">
            {() => (
              <button type="button" className="cp-input" style={{ textAlign: 'left' }} onClick={() => (setVat(tax), setOwn(true))}>
                {tax === null ? 'Calculated at 20%' : `${pounds(tax)} at 20%`}
              </button>
            )}
          </Field>
        )}
      </div>
      {net !== null && <p className="cp-b">{pounds(inFull({ net_pence: net, vat_pence: tax }))} including VAT</p>}
      <Choose label="Job" value={on} set={setOn} options={[['', 'Not allocated to a job'], ...toPick(jobs, on)]} />
      {me.boss && <div className="cp-field"><span className="cp-label">Status</span><Seg full label="Status" value={state} set={setState} options={(Object.keys(BILL_STATE) as Bill['state'][]).filter((k) => !card || k !== 'checked').map((k) => [k, BILL_STATE[k][0]])} /></div>}
      <Text label="Note" optional value={note} set={setNote} disabled={!mine} />
      {(b.job_id || lines.length > 0) && (
        <div className="cp-field">
          <span className="cp-label">Materials on this invoice{sum > 0 && <span className="cp-3">{pounds(sum)}{b.net_pence !== null && sum !== Number(b.net_pence) ? ` of ${pounds(b.net_pence)}` : ''}</span>}</span>
          <div className="cp-card none">
            <div className="cp-list">
              {lines.map((m) => (
                <Item key={m.id} press={() => open(<AddMaterial job={m.job_id} was={m} />)}>
                  <span className="cp-grow">{m.name}</span>
                  <span className="cp-2 cp-num">{howMany(m)}</span>
                  <span className="cp-b cp-num">{m.pence !== null && pounds(Number(m.pence) * Number(m.qty))}</span>
                </Item>
              ))}
              {b.job_id && (
                <Item press={() => open(<AddMaterial job={b.job_id!} bill={b.id} />)} go={false}>
                  <Plus size={16} />
                  <span className="cp-b">Add material</span>
                </Item>
              )}
            </div>
          </div>
        </div>
      )}
      {mine && (
        <Btn as="bad" onClick={() => sure({ title: 'Delete invoice?', children: 'Materials recorded from this invoice will remain on the job.', yes: 'Delete invoice', as: 'stop', act: () => (del('bills', b.id), close(), say('Invoice deleted')) })}>
          <Trash2 size={16} />
          Delete invoice
        </Btn>
      )}
    </Sheet>
  )
}
export function BillRow({ bill, where, plain }: { bill: Bill; where?: boolean; /** They are all the same as each other, so it need not say. */ plain?: boolean }) {
  const job = useRow('jobs', bill.job_id)
  const f = useRow('files', bill.file_id)
  return (
    <Item press={() => open(<BillForm was={bill} />)}>
      <ReceiptText size={18} />
      <span className="cp-spread">
      <span className="cp-grow">
        <span className="cp-b cp-cut" style={{ display: 'block' }}>{bill.supplier || 'Supplier not entered'}</span>
        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>
          {[bill.number, bill.card && 'Company card', where && (job ? job.number : 'Not allocated'), !f && 'No attachment'].filter(Boolean).join(' · ')}
        </span>
      </span>
      {!plain && <Pill look={BILL_STATE[bill.state][1]}>{BILL_STATE[bill.state][0]}</Pill>}
      </span>
      <span className="cp-b cp-num" style={{ minWidth: 62, textAlign: 'right' }}>{pounds(inFull(bill))}</span>
    </Item>
  )
}
export { inFull }

export function CertForm({ job, client, was }: { job?: ID; client?: ID; was?: Cert }) {
  const me = useMe()
  const jobs = useRows('jobs')
  const clients = useRows('clients')
  const full_ = useFull()
  const [on, setOn] = useState(was?.job_id ?? job ?? '')
  // with a job, or on file for a client when it belongs to no job here
  const [whose, setWhose] = useState(was?.client_id ?? client ?? '')
  const [by, setBy] = useState<'job' | 'client'>(whose ? 'client' : 'job')
  const home = by === 'job' ? { job_id: on || null, ...(full_ ? { client_id: null } : {}) } : { job_id: null, client_id: whose || null }
  const placed = by === 'job' ? on : whose
  const [kind, setKind] = useState(was?.kind ?? '')
  const [number, setNumber] = useState(was?.number ?? '')
  const [outcome, setOutcome] = useState<Cert['outcome']>(was?.outcome ?? null)
  const [issued, setIssued] = useState(was?.issued_on ?? today())
  const [next, setNext] = useState(was?.next_on ?? '')
  const [file, setFile] = useState<ID | null>(was?.file_id ?? null)
  const picture = useRow('files', file)
  const mine = !was || me.boss || was.by_id === me.id
  // only a report has an outcome of its own, and it is for whoever adds it to say which: it is never filled in for them
  const report = /EICR|report/i.test(kind)
  const save = () => {
    const row = { ...home, kind, number: number.trim(), outcome: report || kind === was?.kind ? outcome : null, issued_on: issued || null, next_on: next || null, file_id: picture?.id ?? null }
    if (was) set('certs', was.id, row)
    else add('certs', row)
    close()
    say(was ? 'Saved' : 'Certificate added')
  }
  return (
    <Sheet title={was ? was.kind || 'Certificate' : 'Add certificate'} foot={mine && <Btn as="lead" big disabled={!placed || !kind || (report && !was && !outcome)} onClick={save}>Save</Btn>}>
      {was?.superseded && <Note as="info">Another certificate has been issued in place of this one.</Note>}
      {me.boss && full_ && !job && (
        <Named label="File under">
          <Seg full label="File under" value={by} set={setBy} options={[['job', 'A job'], ['client', 'A client']]} />
        </Named>
      )}
      {!job && (!was || (me.boss && full_)) && by === 'job' && <Choose label="Job" value={on} set={setOn} options={[['', 'Select'], ...toPick(jobs, on)]} />}
      {!job && by === 'client' && <Choose label="Client" value={whose} set={setWhose} options={[['', 'Select'], ...clients.filter((c) => !c.archived || c.id === whose).sort((a, b) => a.name.localeCompare(b.name)).map((c): [string, string] => [c.id, c.name])]} />}
      <Choose label="Certificate type" value={kind} set={setKind} options={[['', 'Select'], ...(kind && !CERT_KINDS.includes(kind) ? [[kind, kind] as [string, string]] : []), ...CERT_KINDS.map((k): [string, string] => [k, k])]} />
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
      {picture ? (
        <div className="cp-row">
          <div style={{ width: 118 }}>
            <Shots files={[picture]} />
          </div>
          <span className="cp-2">{picture.name}</span>
        </div>
      ) : (
        placed && mine && (
          <AddPhotos where={by === 'job' ? { job_id: on } : { boss: true }} kind="certificate" any one done={([id]) => setFile(id)}>
            <FileText size={16} />
            Attach certificate
          </AddPhotos>
        )
      )}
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
