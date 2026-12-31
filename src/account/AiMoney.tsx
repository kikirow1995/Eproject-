// What the AI costs, and who pays for it. Anthropic charge whoever runs the app for everything that anybody uses, so the creator
// says who can have it, what goes on top, and where it stops. Whoever pays has what is left, and how to put more in, on their Account page.

import { CreditCard, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { type Effort, EFFORT, EFFORTS, MODELS } from '../../supabase/functions/_shared/models'
import { lookForAi } from '../ai/ask'
import { useAi } from '../ai/state'
import { inPence } from '../ai/text'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { useTry } from '../try/state'
import { Field, Fold, fmtDate, Modal, Num, Seg, Select, Text, Toggle } from '../ui/kit'
import { tryTo } from './Account'
import { type Entry, days } from './aiDays'
import { AiSteps } from './AiSteps'
import { db, toPay } from './api'
import { type All, openPeople } from './people'
import { pounds, useAccount } from './state'

const dollars = (cents: number) => `$${(cents / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
/** To the penny: what was used is kept to the hundredth of one. */
const money = (pence: number) => (Math.abs(pence) < 99.5 && Math.round(pence) ? inPence(pence) : pounds(Math.round(pence)))
const failed = (error: { message: string } | null) => {
  if (error) throw new Error(error.message)
}

// ───────────────────────── for whoever runs the app ─────────────────────────

interface Rules {
  company: boolean
  engineers: boolean
  customers: boolean
  /** On top of what Anthropic charges, in per cent. */
  fee: number
  /** What a dollar costs, in pounds. */
  rate: number
  models: string[]
  effort: Effort
  turn_cents: number
  month_cents: number
  /** How many boards each can have read from photos in a month. */
  boards: number
  put_in_cents: number | null
  put_in_at: string | null
}
const RULES = 'company,engineers,customers,fee,rate,models,effort,turn_cents,month_cents,put_in_cents,put_in_at'
interface Spent {
  month: { name: string; firm: string; role: string; cents: number; pence: number; boards: number }[]
  purses: { firm: ID | null; customer: ID | null; name: string; pence: number; paid: number }[]
  /** What has gone since credit was last put in at Anthropic, in US cents. */
  gone: number
}

/** On the creator's page of prices. */
export function AiPrices({ all }: { all: All }) {
  const can = useAi((s) => s.can)
  const [was, setWas] = useState<Rules>()
  const [now, setNow] = useState<Rules>()
  const [spent, setSpent] = useState<Spent>()
  const [giving, setGiving] = useState<string>()
  const look = useCallback(async () => {
    const { data } = await db.rpc('ai_money')
    if (data) setSpent(data as Spent)
  }, [])
  useEffect(() => {
    void lookForAi()
    void look()
    void Promise.all([db.from('ai_settings').select(RULES).single(), db.from('board_reader').select('most').single()]).then(([{ data: a }, { data: b }]) => {
      if (!a || !b) return
      const set = a as unknown as Omit<Rules, 'boards'>
      const got = { ...set, rate: Number(set.rate), boards: b.most as number }
      setWas(got)
      setNow(got)
    })
  }, [look])
  if (!now || !was) return null
  const put = (x: Partial<Rules>) => setNow({ ...now, ...x })
  const others = now.engineers || now.customers
  const cost = now.rate * 100
  const charged = cost * (1 + now.fee / 100)
  const month = spent?.month ?? []
  const total = month.reduce((n, x) => ({ cents: n.cents + x.cents, pence: n.pence + Number(x.pence) }), { cents: 0, pence: 0 })
  const left = was.put_in_cents === null || !spent ? undefined : Math.max(0, was.put_in_cents - spent.gone)
  const save = () =>
    tryTo(async () => {
      // what has gone since is counted from when it was put in
      const next = { ...now, put_in_at: now.put_in_cents === was.put_in_cents ? was.put_in_at : now.put_in_cents === null ? null : new Date().toISOString() }
      const { boards, ...rest } = next
      failed((await db.from('ai_settings').update(rest).eq('one', true)).error)
      if (boards !== was.boards) failed((await db.from('board_reader').update({ most: boards }).eq('one', true)).error)
      setWas(next)
      setNow(next)
      void look()
      void lookForAi()
    }, 'Saved.')
  return (
    <>
      <div className="card col gap12">
        <div>
          <h3>The AI</h3>
          <p className="small muted">Claude answers questions, builds properties from photos and plans, makes furniture and finishes for the library, writes lessons, and fills in circuit details from a photo of the board. Anthropic charge you for whatever anybody uses, so you say who can have it and what they pay.</p>
        </div>
        {can && !can.on && (
          <Fold title="It is not switched on yet" say="Three things to do, once">
            <AiSteps />
          </Fold>
        )}
        <div className="col gap8">
          <div className="section-title" style={{ margin: 0 }}>
            Who can use it, besides you
          </div>
          <Toggle label="Engineers in your own company. You pay for what they use" checked={now.company} onChange={(company) => put({ company })} />
          <Toggle label="Engineers at other companies. They pay for what they use" checked={now.engineers} onChange={(engineers) => put({ engineers })} />
          <Toggle label="Customers. They pay for what they use" checked={now.customers} onChange={(customers) => put({ customers })} />
        </div>
        {others && (
          <div className="col gap8">
            <div className="grid c2">
              <Num label="Your fee, on top of what Anthropic charge" unit="%" min={0} dp={0} value={now.fee} required onChange={(v) => put({ fee: Math.min(1000, Math.round(v ?? 0)) })} />
              <Num label="What a US dollar costs you" unit="£" min={0.1} dp={4} value={now.rate} required onChange={(v) => put({ rate: Math.min(10, Math.max(0.1, v ?? 0.8)) })} />
            </div>
            <p className="small muted">
              For every $1 of use, Anthropic take about {money(cost)} from you. They pay {money(charged)}, so {money(charged - cost)} is yours, before card fees and any VAT. They pay first: it comes off credit that they put in, and it stops when that runs out.
            </p>
          </div>
        )}
        <Fold title="Limits, and which Claude" say="For everybody but you">
          <div className="grid c2">
            <Num label="The most one request can cost" unit="$" min={0.1} dp={2} value={now.turn_cents / 100} required onChange={(v) => put({ turn_cents: Math.min(10000, Math.max(10, Math.round((v ?? 0) * 100))) })} hint="A whole house takes one or two" />
            <Num label="The most each person can use in a month" unit="$" min={0} dp={2} value={now.month_cents / 100} required onChange={(v) => put({ month_cents: Math.min(1000000, Math.round((v ?? 0) * 100)) })} />
            <Num label="The most boards each can have read in a month" min={0} dp={0} value={now.boards} required onChange={(v) => put({ boards: Math.min(1000, Math.round(v ?? 0)) })} />
          </div>
          <Field label="Which they can choose">
            <div className="col gap8">
              {MODELS.map((m) => (
                <Toggle
                  key={m.id}
                  label={
                    <>
                      {m.name}. <span className="muted">{m.says}</span>
                    </>
                  }
                  checked={now.models.includes(m.id)}
                  onChange={(on) => {
                    const models = MODELS.filter((x) => (x.id === m.id ? on : now.models.includes(x.id))).map((x) => x.id)
                    // there is always one
                    if (models.length) put({ models })
                  }}
                />
              ))}
            </div>
          </Field>
          <Select label="The hardest they can have it think" value={now.effort} onChange={(effort) => put({ effort })} options={EFFORTS.map((e) => ({ value: e, label: EFFORT[e].name }))} />
        </Fold>
        <button className="btn primary" style={{ alignSelf: 'flex-start' }} disabled={JSON.stringify(now) === JSON.stringify(was)} onClick={() => void save()}>
          Save
        </button>
      </div>
      <div className="card col gap12">
        <div>
          <div className="price-big">
            {dollars(total.cents)} <small>of AI used this month</small>
          </div>
          {total.pence > 0 && <p className="small muted">{money(total.pence)} of that has been charged to others.</p>}
        </div>
        {month.length > 0 && (
          <div>
            {month.map((x, i) => (
              <div key={i} className="row small" style={{ justifyContent: 'space-between' }}>
                <span className="two-lines">{[x.name, x.role === 'customer' ? 'customer' : x.firm].filter(Boolean).join(', ')}</span>
                <span className="muted" style={{ whiteSpace: 'nowrap' }}>
                  {x.boards > 0 && `${x.boards} ${x.boards === 1 ? 'board' : 'boards'} read, `}
                  {dollars(x.cents)}
                  {Number(x.pence) > 0 && `, charged ${money(Number(x.pence))}`}
                </span>
              </div>
            ))}
          </div>
        )}
        <Num
          label="Credit you have at Anthropic"
          unit="$"
          min={0}
          dp={2}
          value={now.put_in_cents === null ? undefined : now.put_in_cents / 100}
          onChange={(v) => put({ put_in_cents: v === undefined ? null : Math.min(100000000, Math.round(v * 100)) })}
          hint={left === undefined ? 'Put in what their site says, and the app will say about how much is left' : now.put_in_cents !== was.put_in_cents ? 'Press Save, and it is counted from now' : `About ${dollars(left)} left, counting from ${fmtDate(was.put_in_at ?? undefined)}`}
        />
        {now.put_in_cents !== was.put_in_cents && (
          <button className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={() => void save()}>
            Save
          </button>
        )}
      </div>
      {(others || !!spent?.purses.length) && (
        <div className="card col gap12">
          <div className="row between">
            <h3>Their credit</h3>
            <button className="btn sm" onClick={() => setGiving('')}>
              <Plus size={15} /> Put some in
            </button>
          </div>
          {!spent?.purses.length ? (
            <p className="small muted">Nobody has any yet. They can put it in by card once you take card payments. Until then you can give it, or put in what they have paid you.</p>
          ) : (
            <div className="pick-list">
              {spent.purses.map((x) => (
                <button key={x.firm ?? x.customer} className="who-row" onClick={() => setGiving((x.firm ?? x.customer)!)}>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <b className="ellipsis">{x.name}</b>
                    <span className="small muted">{Number(x.paid) > 0 ? `${money(Number(x.paid))} paid in so far` : 'Given by you'}</span>
                  </span>
                  <b>{money(Number(x.pence))}</b>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {giving !== undefined && <PutIn all={all} who={giving} onClose={() => setGiving(undefined)} onDone={() => (setGiving(undefined), void look())} />}
    </>
  )
}

type How = 'given' | 'paid' | 'back'
/** Credit put in by the creator: free, for money they have had some other way, or taken back out. */
function PutIn({ all, who: first, onClose, onDone }: { all: All; who: string; onClose: () => void; onDone: () => void }) {
  const mine = useAccount((s) => s.me?.firm?.id)
  const list = useMemo(
    () => [
      ...all.firms.filter((f) => f.id !== mine).map((f) => ({ value: f.id, label: f.name || all.people.find((p) => p.id === f.owner_id)?.email || 'A company', firm: true })),
      ...all.people.filter((p) => p.role === 'customer' && p.status === 'active').map((p) => ({ value: p.id, label: p.name || p.email, firm: false })),
    ],
    [all, mine],
  )
  const [who, setWho] = useState(first)
  const [how, setHow] = useState<How>('given')
  const [amount, setAmount] = useState<number>()
  const [note, setNote] = useState('')
  const go = () => {
    const x = list.find((q) => q.value === who)
    const pence = Math.round((amount ?? 0) * 100)
    if (!x || pence <= 0) return
    void tryTo(
      async () => {
        failed((await db.rpc('give_ai_credit', { firm: x.firm ? x.value : null, customer: x.firm ? null : x.value, pence: how === 'back' ? -pence : pence, how: how === 'paid' ? 'paid' : 'given', note })).error)
        onDone()
      },
      how === 'back' ? `${pounds(pence)} taken back.` : `${pounds(pence)} put in for ${x.label}.`,
    )
  }
  return (
    <Modal
      title="AI credit"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!who || !(amount && amount > 0)} onClick={go}>
            {how === 'back' ? 'Take it back' : 'Put it in'}
          </button>
        </>
      }
    >
      <div className="col gap12">
        {list.length ? <Select label="Whose" value={who} onChange={setWho} options={[...(who ? [] : [{ value: '', label: 'Choose somebody' }]), ...list]} /> : <p>There is nobody to give it to yet. Add them under Engineers or Customers.</p>}
        <Seg<How>
          value={how}
          onChange={setHow}
          options={[
            { value: 'given', label: 'Free' },
            { value: 'paid', label: 'They have paid me' },
            { value: 'back', label: 'Take some back' },
          ]}
        />
        <Num label="How much" unit="£" min={0} dp={2} value={amount} onChange={setAmount} />
        <Text label="A note, if you want one" value={note} onChange={(x) => setNote(x.slice(0, 300))} />
      </div>
    </Modal>
  )
}

// ───────────────────────── for everybody ─────────────────────────

/** On whoever's own Account page: what they have left, putting more in, and doing without it. */
export function AiMine() {
  const me = useAccount((s) => s.me)
  const can = useAi((s) => s.can)
  const off = useStore((s) => !!s.settings.noAi)
  const trying = useTry((s) => !!s.on)
  const [amount, setAmount] = useState<number | undefined>(20)
  const [list, setList] = useState<Entry[]>()
  const pays = !!can?.may && !!can.pays
  useEffect(() => void lookForAi(), [])
  useEffect(() => {
    if (!pays) return
    void db
      .from('ai_credit')
      .select('id,at,what,pence,said')
      .order('id', { ascending: false })
      .limit(200)
      .then(({ data }) => data && setList(data as Entry[]))
  }, [pays, can?.pence])
  if (!me || (me.madeUp && !trying) || (me.role !== 'creator' && !(can?.on && can.may))) return null
  const rows = days(list ?? [])
  return (
    <div className="card col gap12">
      <div className="section-title">The AI</div>
      {pays && !off && (
        <>
          <div>
            <div className="price-big">
              {money(Math.max(0, can.pence ?? 0))} <small>of credit left</small>
            </div>
            <p className="small muted">Whatever you ask for comes off this. The chat says what each one came to, and it stops when this runs out.</p>
          </div>
          {can.owner ? (
            <div className="col gap8">
              <div className="row wrap" style={{ gap: 6 }}>
                {[10, 20, 50].map((n) => (
                  <button key={n} type="button" className={`btn sm ${amount === n ? 'on' : ''}`} aria-pressed={amount === n} onClick={() => setAmount(n)}>
                    £{n}
                  </button>
                ))}
                <Num label="" unit="£" min={0} dp={0} value={amount} onChange={setAmount} className="ai-own" />
              </div>
              <button className="btn primary" style={{ alignSelf: 'flex-start' }} disabled={!amount || amount < 5 || amount > 200} onClick={() => void tryTo(() => toPay({ do: 'ai-credit', pounds: Math.round(amount!) }))}>
                <CreditCard size={16} /> Put in {amount ? pounds(Math.round(amount) * 100) : 'credit'}
              </button>
              <span className="tiny faint">Between £5 and £200 at a time.</span>
            </div>
          ) : (
            <p className="small">Whoever set up your company’s account puts more in.</p>
          )}
          {rows.length > 0 && (
            <Fold title="What went in, and what was used">
              <div>
                {rows.slice(0, 40).map((x) => (
                  <div key={x.key} className="row small" style={{ justifyContent: 'space-between' }}>
                    <span className="two-lines">
                      {fmtDate(x.at)}: {x.words}
                    </span>
                    <span className={x.pence > 0 ? '' : 'muted'} style={{ whiteSpace: 'nowrap' }}>
                      {x.pence > 0 ? `+${money(x.pence)}` : x.pence > -1 ? 'less than 1p' : money(-x.pence)}
                    </span>
                  </div>
                ))}
              </div>
            </Fold>
          )}
        </>
      )}
      <Toggle label="Have the AI in the app" checked={!off} onChange={(on) => useStore.getState().setSettings((s) => (on ? void delete s.noAi : void (s.noAi = true)))} />
      <p className="small muted">{off ? 'The app is as it was without it.' : 'It never does anything until you ask it to, and the app works without it.'}</p>
      {me.role === 'creator' && !off && (
        <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => openPeople('prices')}>
          Who else can use it, and what they pay
        </button>
      )}
    </div>
  )
}
