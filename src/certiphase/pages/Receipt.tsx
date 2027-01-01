// A receipt or a supplier's invoice, photographed as it is handed over. Who paid decides what becomes of it: on the
// company's account it is an invoice to check and pay; on the company's card it is already paid; and out of
// somebody's own pocket it is an expense to give back to them.

import { Camera, FileText, Paperclip, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useOn } from '../data/acts'
import { addFile, type Ready, ready, type Where } from '../data/files'
import { MORE_PAGES } from '../data/room'
import { add, del, useCp, useHas, useLatest, useMe, useRows } from '../data/store'
import { startsKept } from '../model/charge'
import { COST_KIND } from '../model/choices'
import { toPick } from '../model/jobs'
import { pounds, vatOver } from '../model/money'
import type { CostKind, ID } from '../model/types'
import { today } from '../model/when'
import { Area, Btn, Choose, Field, Named, Note, Pounds, Seg, Sheet, Text } from '../ui/kit'
import { oops, open, say, useShut } from '../ui/nav'
import { FileBtn, HELD } from '../ui/photos'
import { AddMaterial, InCost, Supplier } from './JobSheets'

type Paid = 'account' | 'card' | 'own'
const PAID: Record<Paid, [name: string, about: string, boss: string]> = {
  account: ['Supplier account', 'The supplier will invoice the company. Your manager will check it.', 'To be paid to the supplier. Added to invoices to pay.'],
  card: ['Company card', 'Already paid by the company. Your manager will check it.', 'Already paid. Recorded against the job.'],
  own: ['Own money', 'Submitted as an expense. You will be reimbursed once it is approved.', 'Added to your expenses, to be reimbursed.'],
}
/** A page that has been photographed and not yet saved. */
interface Page extends Ready {
  url: string
}
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export function ReceiptForm({ job }: { job?: ID }) {
  const me = useMe()
  const latest = useLatest()
  const now = useOn()
  const jobs = useRows('jobs')
  const bills = useRows('bills')
  const [pages, setPages] = useState<Page[]>([])
  const [paid, setPaid] = useState<Paid>('account')
  const [supplier, setSupplier] = useState('')
  const [number, setNumber] = useState('')
  const [day, setDay] = useState(today())
  const [total, setTotal] = useState<number | null>(null)
  const [vat, setVat] = useState<number | null>(null)
  const [ownVat, setOwnVat] = useState(false)
  const [kind, setKind] = useState<Exclude<CostKind, 'mileage'>>('materials')
  const [on, setOn] = useState<ID | ''>(job ?? now?.job_id ?? '')
  const [note, setNote] = useState('')
  const all = useCp((s) => s.all)
  const can = useHas('record_only')
  const [record, setRecord] = useState<boolean>()
  const [busy, setBusy] = useState(false)
  const made = useRef<string[]>([])
  useEffect(() => () => made.current.forEach((u) => URL.revokeObjectURL(u)), [])
  const own = paid === 'own'
  // what the job has cost is not added up from what somebody paid to park
  const asks = me.boss && can && !!on && (!own || kind === 'materials')
  const kept = asks && (record ?? startsKept(all, on))
  const tax = ownVat ? vat : total === null ? null : Math.round(total / 6)
  // not worked out for somebody's own money, a good deal of which has none in it: only what they have put in is said of that, and only where there is a box for it
  const said = latest && ownVat ? vat : null
  const over = vatOver(own ? said : ownVat ? vat : null, total)
  const again = number.trim() && !own ? bills.find((b) => plain(b.number) === plain(number) && plain(b.supplier) === plain(supplier)) : undefined
  const take = async (files: File[]) => {
    const room = 1 + MORE_PAGES - pages.length
    if (files.length > room) say(`One ${paid === 'account' ? 'invoice' : 'receipt'} can have up to ${1 + MORE_PAGES} pages, so the rest were left out.`)
    for (const f of files.slice(0, room))
      try {
        const r = await ready(f)
        const url = URL.createObjectURL(r.small ?? r.full)
        made.current.push(url)
        setPages((p) => [...p, { ...r, url }])
      } catch (e) {
        oops(e)
      }
  }
  const shut = useShut()
  const save = async () => {
    setBusy(true)
    try {
      // somebody's own expenses are between them and the creator, so the receipt goes with them and not on the job
      const where: Where = own ? { staff_id: me.id } : on ? { job_id: on } : me.boss ? { boss: true } : { staff_id: me.id }
      const ids: ID[] = []
      for (const p of pages) ids.push(await addFile(p, where, own ? 'receipt' : 'invoice'))
      const shared = { job_id: on || null, file_id: ids[0] ?? null, pages: ids.slice(1), ...(kept ? { record_only: true } : {}) }
      if (own) {
        const id = add('costs', { ...shared, staff_id: me.id, kind, on_day: day, pence: total ?? 0, vat_pence: said, note: [supplier.trim(), note.trim()].filter(Boolean).join(', '), ...(me.boss ? { state: 'agreed' as const } : {}) })
        shut()
        return say(me.boss ? 'Expense added' : 'Expense submitted for approval', { name: 'Undo', act: () => del('costs', id) })
      }
      const bill = add('bills', {
        ...shared, supplier: supplier.trim(), number: number.trim(), dated: day, card: paid === 'card', note: note.trim(),
        net_pence: total === null ? null : total - (tax ?? 0), vat_pence: total === null ? null : (tax ?? 0),
        // what the creator puts in with an amount has been looked at already
        ...(me.boss && total !== null ? { state: 'checked' as const } : {}),
      })
      shut()
      say(paid === 'card' ? 'Receipt added' : 'Invoice added', on ? { name: 'List materials', act: () => open(<AddMaterial job={on} bill={bill} />) } : { name: 'Undo', act: () => del('bills', bill) })
    } catch (e) {
      setBusy(false)
      oops(e)
    }
  }
  const enough = !over && (own ? !!total : pages.length > 0 || !!supplier.trim())
  return (
    <Sheet
      title="Add receipt or invoice"
      loses={!busy && (pages.length > 0 || total !== null || !!supplier.trim() || !!note.trim())}
      foot={<Btn as="lead" big disabled={!enough} busy={busy} onClick={() => void save()}>{own && !me.boss ? `Submit ${total ? pounds(total) : 'expense'}` : 'Save'}</Btn>}
    >
      {pages.length > 0 && (
        <div className="cp-shots">
          {pages.map((p, i) => (
            <div key={p.url} className="cp-shot">
              {p.small ? <img src={p.url} alt={`Page ${i + 1}`} /> : <span className="cp-paper"><FileText size={24} /><span className="cp-xs">{p.name || 'Document'}</span></span>}
              <button type="button" className="cp-shot-off" aria-label={`Remove page ${i + 1}`} title="Remove" onClick={() => setPages(pages.filter((x) => x !== p))}><X size={16} /></button>
            </div>
          ))}
        </div>
      )}
      <div className="cp-two half">
        <FileBtn take={take} camera one full as={pages.length ? undefined : 'lead'}><Camera size={17} />{pages.length ? 'Add page' : 'Take photo'}</FileBtn>
        <FileBtn take={take} any full as={pages.length || HELD ? undefined : 'lead'}><Paperclip size={16} />{pages.length ? 'Upload page' : 'Upload file'}</FileBtn>
      </div>
      <Named label="Paid with">
        <Seg full label="Paid with" value={paid} set={setPaid} options={(Object.keys(PAID) as Paid[]).map((k) => [k, PAID[k][0]])} />
        <p className="cp-hint">{PAID[paid][me.boss ? 2 : 1]}</p>
      </Named>
      <Supplier value={supplier} set={setSupplier} fresh />
      <div className="cp-two half">
        <Pounds label="Total including VAT" value={total} set={setTotal} below={!own} />
        <Text label="Date" type="date" value={day} max={today()} set={(v) => v && setDay(v)} />
      </div>
      {own ? (
        <div className={latest ? 'cp-two half' : undefined}>
          {latest && <Pounds label="VAT" optional placeholder="" value={said} set={(v) => (setVat(v), setOwnVat(v !== null))} bad={over && 'This is more than the total.'} />}
          <Choose label="Expense type" value={kind} set={setKind} options={(Object.keys(COST_KIND) as CostKind[]).filter((k): k is typeof kind => k !== 'mileage').map((k) => [k, COST_KIND[k]])} />
        </div>
      ) : (
        <div className="cp-two half">
          <Text label={paid === 'card' ? 'Receipt number' : 'Invoice number'} optional value={number} set={setNumber} />
          {ownVat ? <Pounds label="VAT" value={vat} set={setVat} below={!own} bad={over && 'This is more than the total.'} /> : (
            <Field label="VAT">
              {(id) => <button id={id} type="button" className="cp-input" style={{ textAlign: 'left' }} onClick={() => (setVat(tax), setOwnVat(true))}>{tax === null ? 'Calculated at 20%' : `${pounds(tax)} at 20%`}</button>}
            </Field>
          )}
        </div>
      )}
      {again && <Note as="warn">Invoice {again.number} from {again.supplier} has already been added.</Note>}
      <Choose label="Job" value={on} set={setOn} options={[['', own ? 'Not linked to a job' : 'Not allocated to a job'], ...toPick(jobs, on)]} />
      {asks && <InCost job={on} kept={kept} set={setRecord} />}
      <Area label="Note" optional rows={2} value={note} set={setNote} />
    </Sheet>
  )
}
