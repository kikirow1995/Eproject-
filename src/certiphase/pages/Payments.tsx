// What a customer has paid for a job, as it comes in: in one go, or a deposit and then the rest.

import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { add, change, del, set, useFull, useRow, useRows } from '../data/store'
import { PAY_WAY } from '../model/choices'
import { balance, leftAfter, owed, pounds, received } from '../model/money'
import type { ID, Payment, PayWay } from '../model/types'
import { full, today } from '../model/when'
import { Btn, Card, Chip, Empty, Item, Named, Note, Pill, Pounds, Sheet, Text, Toggle } from '../ui/kit'
import { close, open, say } from '../ui/nav'

export const usePaid = (job: ID): Payment[] => useRows('payments').filter((p) => p.job_id === job).sort((a, b) => (a.on_day === b.on_day ? (a.created_at < b.created_at ? -1 : 1) : a.on_day < b.on_day ? -1 : 1))

export function TakePayment({ job, was, sum }: { job: ID; was?: Payment; /** What has come in, where that is known. If not, it is taken to be all that is owed. */ sum?: number }) {
  const m = useRow('money', job)
  const j = useRow('jobs', job)
  const had = usePaid(job)
  const others = had.filter((p) => p.id !== was?.id)
  const left = Math.max(0, leftAfter(m, others, 0))
  const [back, setBack] = useState((was?.pence ?? 0) < 0)
  const [pence, setPence] = useState<number | null>(was ? Math.abs(was.pence) : (sum ?? (left || null)))
  const [on, setOn] = useState(was?.on_day ?? today())
  const [how, setHow] = useState<PayWay>(was?.how ?? 'bank')
  const [note, setNote] = useState(was?.note ?? '')
  const full_ = useFull()
  const save = () => {
    let undo: () => void
    if (!full_) {
      // an account from before payments were kept has only the day it was paid
      if (!m) add('money', { id: job, paid_on: on })
      undo = m ? change('money', job, { paid_on: on }) : () => set('money', job, { paid_on: null })
    } else {
      const row = { on_day: on || today(), pence: (back ? -1 : 1) * (pence ?? 0), how, note: note.trim() }
      if (was) undo = change('payments', was.id, row)
      else {
        const id = add('payments', { job_id: job, ...row })
        undo = () => del('payments', id)
      }
    }
    close()
    say(was ? 'Payment updated' : back ? 'Refund recorded' : 'Payment recorded', { name: 'Undo', act: undo })
  }
  const after = leftAfter(m, others, (back ? -1 : 1) * (pence ?? 0))
  return (
    <Sheet mid title={was ? 'Payment' : 'Record payment'} foot={<Btn as="lead" big disabled={!on || (full_ && !pence)} onClick={save}>{was ? 'Save' : back ? 'Record refund' : 'Record payment'}</Btn>}>
      {j && <p className="cp-2">{j.number}{owed(m) > 0 && `, invoice total ${pounds(owed(m))}`}</p>}
      {full_ ? (
        <>
          <div className="cp-two half">
            <Pounds label={back ? 'Amount refunded' : 'Amount received'} value={pence} set={setPence} />
            <Text label="Date" type="date" value={on} set={setOn} />
          </div>
          <Named label="Method">
            <div className="cp-chips" role="group" aria-label="Method">{(Object.keys(PAY_WAY) as PayWay[]).map((k) => <Chip key={k} on={k === how} press={() => setHow(k)}>{PAY_WAY[k]}</Chip>)}</div>
          </Named>
          <Text label="Reference or note" optional value={note} set={(x) => setNote(x.slice(0, 300))} placeholder="For example, deposit" />
          <Toggle on={back} set={setBack}>This is a refund to the customer</Toggle>
          {owed(m) > 0 && !!pence && <Note as={after ? 'info' : 'good'}>{after > 0 ? `${pounds(after)} will still be outstanding.` : after < 0 ? `Payments will come to ${pounds(-after)} more than the invoice total.` : 'This settles the invoice in full.'}</Note>}
        </>
      ) : (
        <Text label="Date paid" type="date" value={on} set={setOn} />
      )}
      {was && <Btn as="bad" onClick={() => (del('payments', was.id), close(), say('Payment removed', { name: 'Undo', act: () => add('payments', was) }))}><Trash2 size={16} />Remove payment</Btn>}
    </Sheet>
  )
}

export function PaidCard({ job }: { job: ID }) {
  const m = useRow('money', job)
  const had = usePaid(job)
  const full_ = useFull()
  const left = balance(m, had)
  if (!full_) return null
  return (
    <Card className="none" title="Customer payments" more={<Btn small onClick={() => open(<TakePayment job={job} />)}><Plus size={16} />Record payment</Btn>}>
      {had.length ? (
        <>
          <div className="cp-list">
            {had.map((p) => (
              <Item key={p.id} press={() => open(<TakePayment job={job} was={p} />)}>
                <span className="cp-grow"><span className="cp-b">{full(p.on_day)}</span><span className="cp-2 cp-sm" style={{ display: 'block' }}>{[p.pence < 0 && 'Refund', PAY_WAY[p.how], p.note].filter(Boolean).join(' · ')}</span></span>
                <b className="cp-b cp-num">{pounds(p.pence)}</b>
              </Item>
            ))}
          </div>
          <div className="cp-row far cp-foot"><span className="cp-2">{pounds(received(had))} received{owed(m) > 0 && ` of ${pounds(owed(m))}`}</span>{m?.paid_on ? <Pill look="good">Paid in full</Pill> : left > 0 ? <Pill look="warn">{pounds(left)} outstanding</Pill> : null}</div>
        </>
      ) : m?.paid_on ? (
        <p className="cp-2" style={{ padding: '4px 16px 16px' }}>Marked as paid on {full(m.paid_on)}, before individual payments were recorded.</p>
      ) : (
        <Empty title="No payments recorded">Record deposits and payments as they arrive. The job is marked as paid once the invoice is settled.</Empty>
      )}
    </Card>
  )
}
