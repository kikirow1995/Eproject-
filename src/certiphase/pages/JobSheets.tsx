// The small things that are added to a job: a note, photos, materials and the invoice they came on.

import { Camera, ImagePlus, Paperclip, Plus, ReceiptText, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { takeOut, useOn } from '../data/acts'
import { MORE_PAGES } from '../data/room'
import { add, change, del, useChoices, useCp, useHas, useMe, useRow, useRows } from '../data/store'
import { boughtFor, costOf, isHourly, startsKept } from '../model/charge'
import { FILE_KIND, MATERIAL_STATE } from '../model/choices'
import { howMany, isLive, matches, onlyChanged, scansOf, toPick } from '../model/jobs'
import { pounds } from '../model/money'
import type { Bill, FileKind, ID, Job, Material, MaterialState, Note as NoteRow } from '../model/types'
import { Tag } from '../ui/brand'
import { Dotted } from '../ui/jobbits'
import { Area, Btn, Chip, Choose, Field, Item, Named, Pill, Pounds, Seg, Sheet, Stepper, sure, Text, Toggle } from '../ui/kit'
import { close, open, say, useShut } from '../ui/nav'
import { AddPhotos, HELD, isPhoto, PAPER_KINDS, PHOTO_KINDS, Shots } from '../ui/photos'

export function AddNote({ job, was }: { job: ID; was?: NoteRow }) {
  const me = useMe()
  const j = useRow('jobs', job)
  const [text, setText] = useState(was?.text ?? '')
  const [hidden, setHidden] = useState(was?.hidden ?? false)
  const save = () => {
    if (!text.trim()) return
    const row = { text: text.trim(), hidden }
    close()
    if (was) return say('Note updated', { name: 'Undo', act: change('notes', was.id, row) })
    const id = add('notes', { job_id: job, ...row })
    say('Note added', { name: 'Undo', act: () => del('notes', id) })
  }
  return (
    <Sheet title={was ? 'Edit note' : 'Add note'} more={<Tag>{j?.number ?? ''}</Tag>} foot={<Btn as="lead" big disabled={!text.trim()} onClick={save}>{was ? 'Save' : 'Add'}</Btn>}>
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
  const me = useMe()
  const jobs = useRows('jobs')
  const now = useOn()
  const [on, setOn] = useState<ID | ''>(job?.id ?? now?.job_id ?? '')
  const j = useRow('jobs', on) ?? job
  return (
    <Sheet title={job ? 'Photos' : 'Add job photos'} more={j && <Tag>{j.number}</Tag>}>
      {!job && <Choose label="Job" value={on} set={setOn} hint={jobs.length ? undefined : me.boss ? 'There are no jobs yet.' : 'Photos are added to the jobs you are assigned to. You have none at the moment.'} options={[['', 'Select a job'], ...toPick(jobs, on)]} />}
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

/** Anything else that goes with a job. What it is has to be said, as nothing about a file says it. */
export function AddPapers({ job }: { job: Job }) {
  const [kind, setKind] = useState<FileKind>('drawing')
  const shut = useShut()
  return (
    <Sheet title="Upload documents" mid loses={false} more={<Tag>{job.number}</Tag>}>
      <Named label="Type of document"><Seg full label="Type of document" value={kind} set={setKind} options={PAPER_KINDS} /></Named>
      <AddPhotos where={{ job_id: job.id }} kind={kind} as="lead" any full done={(ids) => (shut(), say(ids.length === 1 ? 'Document added' : `${ids.length} documents added`, { name: 'Undo', act: () => ids.forEach((id) => del('files', id)) }))}><Paperclip size={16} />Choose files</AddPhotos>
      <p className="cp-hint">Certificates go under Certificates, and supplier invoices and receipts under Materials.</p>
    </Sheet>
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

/** `as`: what state it starts in. With no job given, it is asked which one it is for. */
export function AddMaterial({ job: given, bill, was, as = 'used' }: { job?: ID; bill?: ID; was?: Material; as?: MaterialState }) {
  const sees = useSees()
  const before = useUsedBefore()
  const jobs = useRows('jobs')
  const [job, setJob] = useState<ID | ''>(given ?? '')
  const bills = useRows('bills').filter((b) => b.job_id === job)
  const me = useMe()
  // what is put down for one that is charged by the hour is what the customer is charged for
  const m = useRow('money', job || undefined)
  const hourly = isHourly(m)
  const [name, setName] = useState(was?.name ?? '')
  const [code, setCode] = useState(was?.code ?? '')
  const [qty, setQty] = useState(Number(was?.qty ?? 1))
  const [unit, setUnit] = useState(was?.unit ?? '')
  // what somebody else put it down at is kept, and only said to be there. An account that has been brought up to date does not even tell the device
  const mine = !was || sees(was.by_id)
  const [pence, setPence] = useState<number | null>(mine ? (was?.pence ?? null) : null)
  const [unsaid, setUnsaid] = useState<number | null>(mine ? null : was.pence)
  const kept = pence === null && (unsaid !== null || !!was?.untold)
  const like_ = (m: Material) => {
    const said = sees(m.by_id)
    setName(m.name)
    setCode(m.code)
    setUnit(m.unit)
    setPence(said ? m.pence : null)
    setUnsaid(said ? null : m.pence)
  }
  const [state, setState] = useState<MaterialState>(was?.state ?? as)
  const [from, setFrom] = useState<ID | ''>(was?.bill_id ?? bill ?? '')
  const onBill = bills.find((b) => b.id === from)
  const can = useHas('record_only')
  const like = name.trim().length > 1 && !before.some((m) => m.name === name) ? before.filter((m) => matches(name, m.name, m.code)).slice(0, 5) : []
  const row = { job_id: job, name: name.trim(), code: code.trim(), qty, unit: unit.trim(), pence: pence ?? unsaid, state, bill_id: from || null }
  const ready = !!row.name && !!job
  const save = (more = false) => {
    if (!ready) return
    if (was) {
      const to = onlyChanged(row, was)
      close()
      if (Object.keys(to).length) say('Material updated', { name: 'Undo', act: change('materials', was.id, to) })
      return
    }
    const id = add('materials', row)
    say(`${row.name} added`, { name: 'Undo', act: () => del('materials', id) })
    if (!more) return close()
    setName('')
    setCode('')
    setQty(1)
    setUnit('')
    setPence(null)
    setUnsaid(null)
  }
  return (
    <Sheet
      loses={!!was || !!name.trim()}
      title={was ? 'Material' : 'Add materials'}
      form={() => save()}
      foot={
        <>
          {!was && <Btn disabled={!ready} onClick={() => save(true)}>Add another</Btn>}
          <Btn as="lead" disabled={!ready} onClick={() => save()}>{was ? 'Save' : 'Add'}</Btn>
        </>
      }
    >
      {!given && <Choose label="Job" value={job} set={setJob} hint={jobs.some(isLive) ? undefined : me.boss ? 'There are no open jobs.' : 'Materials are added to the jobs you are assigned to. You are not assigned to any at the moment.'} options={[['', 'Select a job'], ...toPick(jobs, job, isLive)]} />}
      <div className="cp-field">
        <Text label="Item" value={name} set={setName} placeholder="RCBO 32 A type A" />
        {like.length > 0 && (
          <div className="cp-chips">
            {like.map((m) => (
              <Chip key={m.id} press={() => like_(m)}>
                {m.name}
              </Chip>
            ))}
          </div>
        )}
      </div>
      <div className="cp-row wrap" style={{ gap: 14, alignItems: 'flex-end' }}>
        <div className="cp-field">
          <span className="cp-label">Quantity</span>
          <Stepper label="Quantity" value={qty} set={setQty} parts />
        </div>
        <div style={{ flex: '1 1 110px' }}>
          <Text label="Unit" optional value={unit} set={setUnit} placeholder="each, m, box" autoCapitalize="none" />
        </div>
      </div>
      <div className="cp-two half">
        <Pounds label="Unit price" optional value={pence} set={setPence} placeholder={kept ? '' : undefined} hint={kept ? `${KEPT}. Enter one here only to change it.` : `${pence && qty !== 1 ? `${pounds(costOf({ pence, qty }))} in total. ` : ''}${hourly && m!.vat_rate === null ? 'What it cost, including any VAT' : hourly ? 'What it cost, excluding VAT' : 'Excluding VAT'}`} />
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
      {bills.length > 0 && <Choose label="Supplier invoice" optional value={from} set={setFrom} hint={onBill && !!pence && !onBill.record_only ? <>The invoice is what is added to the job, and not this price as well.{me.boss && can && <> <button type="button" className="cp-link" onClick={() => say('The invoice is kept as a record only', { name: 'Undo', act: change('bills', onBill.id, { record_only: true }) })}>Add this price instead</button></>}</> : !from && !!pence && bills.some((b) => !b.record_only) && `If this is on one of these invoices, select it, so that it is not ${hourly ? 'charged for' : 'counted'} twice.`} options={[['', 'Not linked'], ...bills.map((b): [string, string] => [b.id, `${b.supplier || 'Supplier'} ${b.number}`.trim()])]} />}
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

/** Whether a receipt is part of what the job has cost, or only goes with it. That is the creator's to say, once the account has a place for it. */
export function InCost({ job, kept, set }: { job: ID | ''; kept: boolean; set: (kept: boolean) => void }) {
  const me = useMe()
  const can = useHas('record_only')
  const priced = useCp((s) => (job ? boughtFor(s.all, job).counted.reduce((n, p) => n + (p.t === 'materials' ? p.cost : 0), 0) : 0))
  if (!me.boss || !can || !job) return null
  return (
    <Named label="Job cost">
      <Seg full label="Job cost" value={kept ? 'record' : 'add'} set={(v) => set(v === 'record')} options={[['add', 'Add to job cost'], ['record', 'Record only']]} />
      <p className="cp-hint">{kept ? 'Kept with the job and not added to its cost. The prices entered for materials are what count.' : priced ? `Added to the job’s cost, as well as the ${pounds(priced)} of materials priced on it.` : 'Added to the cost of materials on this job.'}</p>
    </Named>
  )
}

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
  const all = useCp((s) => s.all)
  const can = useHas('record_only')
  const [said, setSaid] = useState<boolean>()
  // one that was on no job yet starts as a new one for it would
  const kept = said ?? (can && me.boss && !b.job_id && on ? startsKept(all, on) : b.record_only)
  const [card, setCard] = useState(b.card)
  const [state, setState] = useState<Bill['state']>(b.state)
  const [note, setNote] = useState(b.note)
  const [ids, setIds] = useState<ID[]>([b.file_id, ...b.pages].filter((x) => x !== null))
  const files = useCp((s) => s.all.files)
  const pages = ids.map((id) => files[id]).filter(Boolean)
  const [unseen] = useState(() => (me.boss ? [] : ids.filter((id) => !files[id])))
  const more = (some: ID[]) => {
    if (ids.length + some.length > 1 + MORE_PAGES) say(`One invoice can have up to ${1 + MORE_PAGES} pages, so the rest were left out.`)
    setIds([...ids, ...some].slice(0, 1 + MORE_PAGES))
  }
  const lines = useRows('materials').filter((m) => m.bill_id === b.id)
  const mine = me.boss || (b.by_id === me.id && b.state === 'new')
  const sees = useSees()
  const tax = own ? vat : net === null ? null : net === b.net_pence ? b.vat_pence : Math.round(net / 5)
  const save = () => {
    const to = onlyChanged({ supplier: supplier.trim(), number: number.trim(), dated: dated || null, net_pence: net, vat_pence: tax, job_id: on || null, card, note: note.trim(), ...scansOf(b, ids, (id) => !!files[id], unseen), ...(me.boss ? { state, record_only: kept } : {}) }, was)
    close()
    if (Object.keys(to).length) say('Invoice updated', { name: 'Undo', act: change('bills', b.id, to) })
  }
  const drop = () => {
    const back = takeOut('bills', b)
    close()
    say('Invoice deleted', { name: 'Undo', act: back })
  }
  const where = on ? { job_id: on } : me.boss ? { boss: true as const } : { staff_id: me.id }
  const sum = lines.reduce((n, m) => n + costOf(m), 0)
  return (
    <Sheet title={`${b.card ? 'Receipt' : 'Invoice'}: ${b.supplier || 'supplier not entered'}`} foot={mine && <Btn as="lead" big disabled={!supplier.trim() && !pages.length && !unseen.length} onClick={save}>Save</Btn>}>
      {pages.length > 0 && <Shots files={pages} />}
      {mine && ids.length <= MORE_PAGES && (
        <div className="cp-two half">
          <AddPhotos where={where} kind="invoice" camera one full done={more}><Camera size={17} />{pages.length ? 'Add page' : 'Take photo'}</AddPhotos>
          <AddPhotos where={where} kind="invoice" any full done={more}><Paperclip size={16} />{pages.length ? 'Upload page' : 'Upload file'}</AddPhotos>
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
      {mine && <div className="cp-two half">
        <Pounds label="Excluding VAT" value={net} set={setNet} below />
        {own ? <Pounds label="VAT" value={vat} set={setVat} below /> : (
          <Field label="VAT">
            {() => (
              <button type="button" className="cp-input" style={{ textAlign: 'left' }} onClick={() => (setVat(tax), setOwn(true))}>
                {tax === null ? 'Calculated at 20%' : `${pounds(tax)} at 20%`}
              </button>
            )}
          </Field>
        )}
      </div>}
      {sees(b.by_id) ? net !== null && <p className="cp-b">{pounds(inFull({ net_pence: net, vat_pence: tax }))} including VAT</p> : (b.untold || net !== null) && <p className="cp-2">{KEPT}</p>}
      {mine ? <Choose label="Job" value={on} set={setOn} options={[['', 'Not allocated to a job'], ...toPick(jobs, on)]} /> : <Named label="Job"><p>{toPick(jobs, on).find(([id]) => id === on)?.[1] ?? 'Not allocated to a job'}</p></Named>}
      <InCost job={on} kept={kept} set={setSaid} />
      {me.boss && <div className="cp-field"><span className="cp-label">Status</span><Seg full label="Status" value={state} set={setState} options={(Object.keys(BILL_STATE) as Bill['state'][]).filter((k) => !card || k !== 'checked').map((k) => [k, BILL_STATE[k][0]])} /></div>}
      <Area label="Note" optional rows={2} value={note} set={setNote} disabled={!mine} />
      {(b.job_id || lines.length > 0) && (
        <div className="cp-field">
          <span className="cp-label">Materials on this invoice{sees(b.by_id) && sum > 0 && <span className="cp-3">{pounds(sum)}{b.net_pence !== null && sum !== Number(b.net_pence) ? ` of ${pounds(b.net_pence)}` : ''}</span>}</span>
          <div className="cp-card none">
            <div className="cp-list">
              {lines.map((m) => (
                <Item key={m.id} press={() => open(<AddMaterial job={m.job_id} was={m} />)}>
                  <span className="cp-grow">{m.name}</span>
                  <span className="cp-2 cp-num">{howMany(m)}</span>
                  <span className="cp-b cp-num">{m.pence !== null && sees(m.by_id) && pounds(costOf(m))}</span>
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
        <Btn as="bad" onClick={() => sure({ title: 'Delete invoice?', children: 'Materials recorded from this invoice will remain on the job.', yes: 'Delete invoice', as: 'stop', act: drop })}>
          <Trash2 size={16} />
          Delete invoice
        </Btn>
      )}
    </Sheet>
  )
}
/** What something cost is for the creator and for whoever put it in, and for everybody on the job where the creator has said so. */
export function useSees(): (by: ID | null) => boolean {
  const me = useMe()
  const { costs_seen } = useChoices()
  return (by) => me.boss || !!costs_seen || by === me.id
}
/** Said to anybody else where it would look as if nobody had put one in. */
const KEPT = 'Price kept by the office'
export function BillRow({ bill, where, plain }: { bill: Bill; where?: boolean; /** They are all the same as each other, so it need not say. */ plain?: boolean }) {
  const me = useMe()
  const sees = useSees()
  const job = useRow('jobs', bill.job_id)
  const f = useRow('files', bill.file_id)
  return (
    <Item press={() => open(<BillForm was={bill} />)}>
      <ReceiptText size={18} />
      <span className="cp-spread">
      <span className="cp-grow">
        <span className="cp-b cp-cut2">{bill.supplier || 'Supplier not entered'}</span>
        <span className="cp-2 cp-sm cp-cut2">
          <Dotted of={[bill.number, bill.card && 'Company card', where && (job ? job.number : 'Not allocated'), me.boss && !!bill.job_id && bill.record_only && 'Record only', !(me.boss ? f : bill.file_id) && 'No attachment']} />
        </span>
      </span>
      {!plain && <Pill look={BILL_STATE[bill.state][1]}>{BILL_STATE[bill.state][0]}</Pill>}
      </span>
      {sees(bill.by_id) && !bill.untold && <span className="cp-b cp-num" style={{ minWidth: 62, textAlign: 'right' }}>{pounds(inFull(bill))}</span>}
    </Item>
  )
}
export { inFull }
