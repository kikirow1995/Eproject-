// Money going out: the invoices from suppliers, and what people have paid for themselves.

import { Camera, Check, CircleX, Download, Paperclip, Plus, ReceiptText, Trash2, Wallet } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { csv } from '../data/csv'
import { add, change, del, set, useChoices, useCp, useHas, useLatest, useMe, useRow, useRows, useTeam } from '../data/store'
import { startsKept } from '../model/charge'
import { COST_KIND } from '../model/choices'
import { byNewest, matches, onlyChanged, toPick } from '../model/jobs'
import { atRate, pounds } from '../model/money'
import type { Bill, Cost, CostKind, ID } from '../model/types'
import { brief, dayOf, full, today } from '../model/when'
import { Btn, Card, Chip, Choose, Empty, Face, Field, firstName, Group, Head, isNumeral, Item, Name, Named, Note, numberIn, oneOf, Pill, Pounds, Search, Seg, Sheet, Text, useSome, Who, cls } from '../ui/kit'
import { dropLater, useDropped } from '../ui/dropped'
import { LiveDay } from '../ui/liveday'
import { close, open, say, turn, useNav } from '../ui/nav'
import { AddPhotos, Shots } from '../ui/photos'
import { BILL_STATE, BillRow, InCost, inFull } from './JobSheets'
import { ReceiptForm } from './Receipt'

// ── suppliers ──

export function Bills() {
  const me = useMe()
  const at = useNav((s) => s.at)
  const bills = useRows('bills')
  const jobs = useCp((s) => s.all.jobs)
  const fresh = bills.filter((b) => b.state === 'new').length
  const tab = oneOf<Bill['state'] | 'all' | 'none'>(at.tab, ['new', 'checked', 'paid', 'all', 'none'], fresh ? 'new' : 'checked')
  const [find, setFind] = useState('')
  const [from, setFrom] = useState('')
  const list = bills
    .filter((b) => (find ? true : tab === 'all' ? true : tab === 'none' ? !b.job_id : b.state === tab) && (!from || b.supplier === from) && matches(find, b.supplier, b.number, b.note, jobs[b.job_id ?? '']?.number, jobs[b.job_id ?? '']?.title))
    .sort((a, b) => ((a.dated ?? a.created_at) < (b.dated ?? b.created_at) ? 1 : -1))
  const [shown, more] = useSome(list, 40)
  const sum = (some: Bill[]) => some.reduce((n, b) => n + inFull(b), 0)
  const unpaid = bills.filter((b) => b.state !== 'paid' && !b.card)
  const suppliers = useMemo(() => {
    const by = new Map<string, number>()
    for (const b of unpaid) by.set(b.supplier || 'Supplier not entered', (by.get(b.supplier || 'Supplier not entered') ?? 0) + inFull(b))
    return [...by].sort((a, b) => b[1] - a[1])
  }, [unpaid])
  const save = () =>
    csv('Supplier invoices', ['Supplier', 'Invoice number', 'Invoice date', 'Net', 'VAT', 'Total', 'Paid with', 'Status', 'Job', 'Job cost', 'Note'], list.map((b) => [b.supplier, b.number, b.dated, Number(b.net_pence ?? 0) / 100, Number(b.vat_pence ?? 0) / 100, inFull(b) / 100, b.card ? 'Company card' : 'Supplier account', BILL_STATE[b.state][0], jobs[b.job_id ?? '']?.number, b.job_id ? (b.record_only ? 'Record only' : 'Added') : '', b.note]))
  return (
    <div className="cp-page">
      <Head title="Supplier invoices">
        {me.boss && <Btn icon="Export to spreadsheet" onClick={save}><Download size={16} /></Btn>}
        <Btn as="lead" onClick={() => open(<ReceiptForm />)}><Plus size={17} />Add receipt or invoice</Btn>
      </Head>
      {!find && (
        <Seg
          full
          label="Invoices shown"
          value={tab}
          set={(t) => turn({ tab: t })}
          options={[['new', <>To check {fresh > 0 && <span className="cp-count">{fresh}</span>}</>], ['checked', 'To pay'], ['paid', 'Paid'], ['none', 'Not allocated'], ['all', 'All']]}
        />
      )}
      <div style={{ maxWidth: 460 }}><Search value={find} set={setFind} placeholder="Search by supplier, number or job" /></div>
      <div className="cp-cols">
        <Card className="none">
          {list.length > 0 && (
            <div className="cp-row far wrap" style={{ padding: '10px 16px', borderBottom: '1px solid var(--line)' }}>
              <span className="cp-2">{list.length} {list.length === 1 ? 'invoice' : 'invoices'}{from && ` from ${from}`}</span>
              <span className="cp-row"><b className="cp-b cp-num">{pounds(sum(list))}</b>{me.boss && !find && tab === 'checked' && <Btn small onClick={() => (list.forEach((b) => set('bills', b.id, { state: 'paid' })), say(`${list.length} ${list.length === 1 ? 'invoice' : 'invoices'} marked as paid`, { name: 'Undo', act: () => list.forEach((b) => set('bills', b.id, { state: 'checked' })) }))}><Check size={16} />Mark all as paid</Btn>}</span>
            </div>
          )}
          {list.length ? <div className="cp-list">{shown.map((b) => <BillRow key={b.id} bill={b} where plain={tab !== 'all' && tab !== 'none'} />)}</div> : <Empty icon={<ReceiptText />} title={find ? 'No invoices found' : 'No invoices'}>{!bills.length && 'Upload supplier invoices and allocate them to jobs to track job costs.'}</Empty>}
          {more}
        </Card>
        <Card title="Outstanding">
          <div className="cp-big">{pounds(sum(unpaid))}</div>
          <p className="cp-2 cp-sm" style={{ margin: '2px 0 14px' }}>Including VAT, {unpaid.length} {unpaid.length === 1 ? 'invoice' : 'invoices'}</p>
          <div className="cp-col tight">
            {suppliers.map(([name, pence]) => (
              <button key={name} type="button" className="cp-row far cp-owe" aria-pressed={from === name} onClick={() => setFrom(from === name ? '' : name)}>
                <span className="cp-cut">{name}</span>
                <b className="cp-b cp-num">{pounds(pence)}</b>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}

// ── expenses ──

const COST_STATE: Record<Cost['state'], [string, 'warn' | 'info' | 'bad' | 'good']> = { asked: ['Awaiting approval', 'warn'], agreed: ['Approved', 'info'], declined: ['Declined', 'bad'], paid: ['Paid', 'good'] }

export function CostForm({ was, job }: { was?: Cost; job?: ID }) {
  const me = useMe()
  const latest = useLatest()
  const choices = useChoices()
  const now = useRow('costs', was?.id) ?? was
  const people = useTeam()
  const jobs = useRows('jobs')
  const [who, setWho] = useState<ID>(was?.staff_id ?? me.id)
  const [kind, setKind] = useState<CostKind>(was?.kind ?? 'mileage')
  const [day, setDay] = useState(was?.on_day ?? today())
  const [pence, setPence] = useState<number | null>(was && was.kind !== 'mileage' ? was.pence : null)
  const [vat, setVat] = useState<number | null>(was?.vat_pence ?? null)
  const [miles, setMiles] = useState(was?.miles ? String(Number(was.miles)) : '')
  const [on, setOn] = useState<ID | ''>(was?.job_id ?? job ?? '')
  const [note, setNote] = useState(was?.note ?? '')
  const all = useCp((s) => s.all)
  const can = useHas('record_only')
  const [record, setRecord] = useState<boolean>()
  // only what was bought for a job can be left out of what it cost. One that was for no job yet starts as a new one for it would
  const asks = me.boss && can && !!on && kind === 'materials'
  const kept = asks ? (record ?? (now?.job_id ? now.record_only : startsKept(all, on))) : !!now?.record_only
  const [file, setFile] = useState<ID | null>(was?.file_id ?? null)
  const [reply, setReply] = useState<string>()
  const picture = useRow('files', file)
  const files = useCp((s) => s.all.files)
  const far = kind === 'mileage'
  // miles that were claimed at the rate there was then are still worth that
  const gone = numberIn(miles) ?? 0
  const then = was?.kind === 'mileage' && far && gone === Number(was.miles) ? Number(was.pence) : undefined
  const now_ = atRate(gone, choices.mile_pence)
  const due = then ?? (far ? now_ : (pence ?? 0))
  const rate = then === undefined || then === now_ ? choices.mile_pence : Math.round((then / gone) * 10) / 10
  const mine = !was || (me.boss ? now?.state !== 'paid' : now?.state === 'asked' || now?.state === 'declined')
  const row = { staff_id: who, kind, on_day: day, pence: due, vat_pence: far ? null : vat, miles: far ? gone : null, job_id: on || null, ...(me.boss && can ? { record_only: kept } : {}), note: note.trim(), file_id: picture?.id ?? null }
  const had = now && { staff_id: now.staff_id, kind: now.kind, on_day: now.on_day, pence: now.pence, vat_pence: now.vat_pence, miles: now.miles, job_id: now.job_id, ...(me.boss && can ? { record_only: now.record_only } : {}), note: now.note, file_id: now.file_id }
  const over = !far && vat !== null && vat > due
  const ready = !!due && !over
  const changed = !!had && (Object.keys(had) as (keyof typeof had)[]).some((k) => String(row[k] ?? '') !== String(had[k] ?? ''))
  // for the creator, what somebody put in for, beside what it is being changed to
  const before = me.boss && changed && now && Number(now.pence) !== due ? `${now.state === 'agreed' ? 'Approved' : 'Claimed'}: ${pounds(now.pence)}` : ''
  const save = () => {
    const again = now?.state === 'declined'
    const id = was ? was.id : add('costs', { ...row, ...(me.boss ? { state: 'agreed' as const } : {}) })
    // the creator is shown what was claimed beside it, and it is saved as it is in the boxes. Anybody else sends only what they have changed
    if (was) set('costs', id, me.boss ? row : { ...onlyChanged(row, was, ['kind', 'miles', 'pence']), state: 'asked', reply: '' })
    close()
    // one that was declined and is sent in again cannot be made declined again by whoever sent it
    say(again ? 'Expense resubmitted' : was ? 'Expense updated' : me.boss ? 'Expense added' : 'Expense submitted for approval', again ? undefined : { name: 'Undo', act: () => (had ? set('costs', id, had) : del('costs', id)) })
  }
  /** What is in the boxes is what is approved, or paid. */
  const put = (state: Cost['state'], words = '') => {
    if (!now || !had) return
    // and the day it was paid with it. One from before that was kept is taken to have been paid when it was last changed
    const then = { ...had, state: now.state, reply: now.reply, ...(now.state === 'paid' ? { paid_on: now.paid_on ?? dayOf(now.updated_at) } : {}) }
    set('costs', now.id, { ...(state === 'declined' ? {} : row), state, reply: words })
    close()
    say(state === 'declined' ? 'Expense declined' : state === 'paid' ? 'Expense marked as paid' : now.state === 'paid' ? 'Expense marked as not paid' : 'Expense approved', { name: 'Undo', act: () => set('costs', now.id, then) })
  }
  const drop = () => {
    close()
    // sent in a second time it would be waiting to be approved, and not declined
    if (!me.boss && now!.state === 'declined') return dropLater('costs', [now!.id], 'Expense deleted')
    del('costs', now!.id)
    say('Expense deleted', { name: 'Undo', act: () => add('costs', now!) })
  }
  const pictures = picture && <Shots files={[picture, ...(now?.pages ?? []).map((id) => files[id]).filter(Boolean)]} />
  const pill = now && <Pill look={COST_STATE[now.state][1]}>{COST_STATE[now.state][0]}</Pill>
  const whose = was && me.boss && <div className="cp-row"><Face who={was.staff_id} /><b className="cp-b"><Name who={was.staff_id} /></b></div>
  if (now && !mine)
    return (
      <Sheet mid title="Expense" more={pill} foot={me.boss && <Btn big onClick={() => put('agreed')}>Mark as not paid</Btn>}>
        {now.reply && <Note as="info">{now.reply}</Note>}
        {whose}
        <dl className="cp-dl">
          <dt>Expense type</dt><dd>{COST_KIND[now.kind]}</dd>
          {now.kind === 'mileage' && <><dt>Miles</dt><dd>{Number(now.miles)}</dd></>}
          <dt>Amount</dt><dd>{pounds(now.pence)}{now.vat_pence !== null && now.kind !== 'mileage' && `, with ${now.vat_pence ? pounds(now.vat_pence) : 'no'} VAT`}</dd>
          <dt>Date</dt><dd>{full(now.on_day)}</dd>
          {!me.boss && now.paid_on && <><dt>Paid</dt><dd>{full(now.paid_on)}</dd></>}
          {now.note && <><dt>{now.kind === 'mileage' ? 'Journey' : 'Description'}</dt><dd>{now.note}</dd></>}
          {jobs.filter((j) => j.id === now.job_id).map((j) => <Fragment key={j.id}><dt>Job</dt><dd>{j.number} {j.title}</dd></Fragment>)}
        </dl>
        {me.boss && latest && now.state === 'paid' && <Field label="Date paid">{(id) => <LiveDay id={id} must max={today()} value={now.paid_on} save={(paid_on) => say('Date paid changed', { name: 'Undo', act: change('costs', now.id, { paid_on }) })} />}</Field>}
        {pictures}
      </Sheet>
    )
  return (
    <Sheet
      title={was ? 'Expense' : me.boss ? 'Add expense' : 'Claim expense'}
      more={pill}
      foot={
        me.boss && now ? (
          <>
            {now.state !== 'declined' && <Btn onClick={() => setReply(reply === undefined ? '' : undefined)}>Decline</Btn>}
            {now.state === 'agreed' ? <Btn as="lead" disabled={!ready} onClick={() => put('paid')}>Mark {pounds(due)} as paid</Btn> : <Btn as="lead" disabled={!ready} onClick={() => put('agreed')}><Check size={16} />Approve {pounds(due)}</Btn>}
          </>
        ) : (
          <Btn as="lead" big disabled={!ready} onClick={save}>{was ? (now?.state === 'declined' ? 'Resubmit' : 'Save') : `${me.boss ? 'Add' : 'Submit'} ${due ? pounds(due) : ''}`}</Btn>
        )
      }
    >
      {now?.reply && <Note as={now.state === 'declined' ? 'bad' : 'info'}>{now.reply}</Note>}
      {reply !== undefined && (
        <Card>
          <div className="cp-col">
            <Text label="Reason" value={reply} set={setReply} autoFocus placeholder="Shown to the employee" />
            <Btn as="stop" onClick={() => put('declined', reply.trim())}><CircleX size={16} />Decline</Btn>
          </div>
        </Card>
      )}
      {me.boss && !was && <Named label="Employee"><Who one value={[who]} set={([w]) => setWho(w)} among={people} /></Named>}
      {whose}
      <Group label="Expense type">
        {(Object.keys(COST_KIND) as CostKind[]).map((k) => <Chip key={k} on={k === kind} press={() => setKind(k)}>{COST_KIND[k]}</Chip>)}
      </Group>
      <div className="cp-two half">
        {far ? <Text label="Miles" inputMode="decimal" value={miles} set={(v) => isNumeral(v) && setMiles(v)} hint={[due ? `${pounds(due)} at ${rate}p per mile` : `${choices.mile_pence}p per mile, own vehicle`, before].filter(Boolean).join('. ')} /> : <Pounds label="Amount" value={pence} set={setPence} hint={before || 'Including VAT'} />}
        <Text label="Date" type="date" value={day} max={today()} set={(v) => v && setDay(v)} />
        {!far && latest && <Pounds label="VAT" optional placeholder="" value={vat} set={setVat} hint={me.boss && kind === 'materials' ? 'As on the receipt. Left blank, it is taken as 20%.' : 'As on the receipt'} bad={over && 'This is more than the amount.'} />}
      </div>
      <Text label={far ? 'Journey' : 'Description'} value={note} set={setNote} />
      <Choose label="Job" optional value={on} set={setOn} options={[['', 'Not linked to a job'], ...toPick(jobs, on)]} />
      {asks && <InCost job={on} kept={kept} set={setRecord} />}
      {!far && (pictures || (
        <Named label="Receipt" optional>
          <div className="cp-two half">
            <AddPhotos where={{ staff_id: who }} kind="receipt" camera one full done={([id]) => setFile(id)}><Camera size={16} />Take photo</AddPhotos>
            <AddPhotos where={{ staff_id: who }} kind="receipt" any one full done={([id]) => setFile(id)}><Paperclip size={16} />Upload file</AddPhotos>
          </div>
        </Named>
      ))}
      {me.boss && changed && <Btn as="soft" disabled={!ready} onClick={save}>{now?.state === 'agreed' ? 'Save changes' : 'Save without approving'}</Btn>}
      {was && <Btn as="bad" onClick={drop}><Trash2 size={16} />Delete expense</Btn>}
    </Sheet>
  )
}
export function CostRow({ c, who, plain, here }: { c: Cost; who?: boolean; plain?: boolean; /** On the job that it is for, which need not be said again. */ here?: boolean }) {
  const me = useMe()
  const j = useRow('jobs', c.job_id)
  return (
    <Item press={() => open(<CostForm was={c} />)}>
      {who ? <Face who={c.staff_id} /> : <Wallet size={18} />}
      <span className="cp-spread">
      <span className="cp-grow">
        <span className="cp-b cp-cut" style={{ display: 'block' }}>{c.kind === 'mileage' && c.miles ? `${Number(c.miles)} miles` : COST_KIND[c.kind]}</span>
        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>{who && <><Name who={c.staff_id} first />, </>}{[brief(c.on_day), c.note, !here && j?.number, me.boss && !!c.job_id && c.kind === 'materials' && c.record_only && 'Record only'].filter(Boolean).join(' · ')}</span>
      </span>
      {!plain && <Pill look={COST_STATE[c.state][1]}>{COST_STATE[c.state][0]}</Pill>}
      </span>
      <b className="cp-b cp-num" style={{ minWidth: 62, textAlign: 'right' }}>{pounds(c.pence)}</b>
    </Item>
  )
}

export function Costs() {
  const me = useMe()
  const latest = useLatest()
  const at = useNav((s) => s.at)
  const dropped = useDropped()
  const costs = useRows('costs').filter((c) => !dropped.has(c.id)).sort((a, b) => (a.on_day < b.on_day ? 1 : a.on_day > b.on_day ? -1 : byNewest(a, b)))
  const bills = useRows('bills').filter((b) => b.by_id === me.id).sort(byNewest)
  const [shownBills, moreBills] = useSome(bills, 10)
  const staff = useCp((s) => s.all.staff)
  const asked = costs.filter((c) => c.state === 'asked')
  const owed = costs.filter((c) => c.state === 'agreed')
  const tab = oneOf(at.tab, ['asked', 'agreed', 'all'], me.boss && asked.length ? 'asked' : me.boss && owed.length ? 'agreed' : 'all')
  const sum = (some: Cost[]) => some.reduce((n, c) => n + Number(c.pence), 0)
  const list = tab === 'all' ? costs : tab === 'asked' ? asked : owed
  const [shown, more] = useSome(list, 40)
  const year = today().slice(0, 4)
  const save = () =>
    csv(
      'Expenses',
      ['Name', 'Date', 'Type', 'Miles', 'Amount', ...(latest ? ['VAT'] : []), 'Description', 'Status', ...(latest ? ['Date paid'] : [])],
      list.map((c) => [staff[c.staff_id]?.name, c.on_day, COST_KIND[c.kind], c.miles, c.pence / 100, ...(latest ? [c.vat_pence === null ? null : c.vat_pence / 100] : []), c.note, COST_STATE[c.state][0], ...(latest ? [c.paid_on] : [])]),
    )
  // what each person is owed, for paying them in one go
  const each = [...new Set(owed.map((c) => c.staff_id))].map((id) => ({ id, some: owed.filter((c) => c.staff_id === id) }))
  return (
    <div className="cp-page">
      <Head title={me.boss ? 'Expenses' : 'Receipts & expenses'}>
        {me.boss && <Btn icon="Export to spreadsheet" onClick={save}><Download size={16} /></Btn>}
        <Btn as={me.boss ? 'lead' : undefined} onClick={() => open(<CostForm />)}><Plus size={17} />{me.boss ? 'Add expense' : 'Claim expense'}</Btn>
        {!me.boss && <Btn as="lead" onClick={() => open(<ReceiptForm />)}><Camera size={17} />Add receipt</Btn>}
      </Head>
      {me.boss && <Seg full label="Expenses shown" value={tab} set={(t) => turn({ tab: t })} options={[['asked', <>To approve {asked.length > 0 && <span className="cp-count">{asked.length}</span>}</>], ['agreed', 'To pay'], ['all', 'All']]} />}
      <div className={cls('cp-cols', !me.boss && 'even')}>
        <Card className="none" title={me.boss ? undefined : 'Your expenses'}>
          {list.length ? <div className="cp-list">{shown.map((c) => <CostRow key={c.id} c={c} who={me.boss} plain={tab !== 'all'} />)}</div> : <Empty icon={<Wallet />} title={me.boss && costs.length ? 'No expenses in this list' : 'No expenses'}>{!costs.length && 'Claim mileage in your own vehicle, parking and items bought for a job. Attach a photo of the receipt.'}</Empty>}
          {more}
        </Card>
        <div className="cp-col">
          {!me.boss && (
            <Card className="none" title="Invoices and receipts submitted">
              {bills.length ? <div className="cp-list">{shownBills.map((b) => <BillRow key={b.id} bill={b} where />)}</div> : <Empty icon={<ReceiptText />} title="No invoices or receipts">Supplier invoices and company card receipts you add are listed here.</Empty>}
              {moreBills}
            </Card>
          )}
          <Card title={me.boss ? 'Summary' : 'Expenses summary'}>
            <dl className="cp-dl cp-sums">
              <dt>Awaiting approval</dt><dd>{pounds(sum(asked))}</dd>
              <dt>{me.boss ? 'Approved, to be paid' : 'Due to you'}</dt><dd>{pounds(sum(owed))}</dd>
              <dt>Paid in {year}</dt><dd>{pounds(sum(costs.filter((c) => c.state === 'paid' && (c.paid_on ?? c.on_day).startsWith(year))))}</dd>
            </dl>
          </Card>
          {me.boss && each.length > 0 && (
            <Card className="none" title="Reimbursements due">
              <div className="cp-list">
                {each.map(({ id, some }) => (
                  <Item key={id} className="settle">
                    <Face who={id} />
                    <span className="cp-grow"><span className="cp-b">{firstName(staff[id])}</span><span className="cp-2 cp-sm" style={{ display: 'block' }}>{some.length} {some.length === 1 ? 'expense' : 'expenses'}</span></span>
                    <b className="cp-b cp-num">{pounds(sum(some))}</b>
                    <Btn small onClick={() => (some.forEach((c) => set('costs', c.id, { state: 'paid' })), say(`Expenses marked as paid to ${firstName(staff[id])}`, { name: 'Undo', act: () => some.forEach((c) => set('costs', c.id, { state: 'agreed' })) }))}>Mark as paid</Btn>
                  </Item>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
