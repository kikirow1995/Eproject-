// What the AI costs, for whoever runs the app. Anthropic charge the creator for everything that anybody uses, so the creator says who can have it, which Claude,
// what goes on top, and where it stops. What each person pays, and what they have used, is on their own Account page (AiMine.tsx).

import { Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { lookForAi } from '../ai/ask'
import { useAi } from '../ai/state'
import { inPence, pounds2 } from '../ai/text'
import type { ID } from '../model/types'
import { Fold, fmtDate, Modal, Num, Seg, Select, Text, Toggle } from '../ui/kit'
import { tryTo } from './Account'
import { type AiRules, isIn, rulesNow, TooOld } from './aiPeople'
import { AiSteps } from './AiSteps'
import { db } from './api'
import { ModelGrid } from './ModelGrid'
import { type All, openPeople } from './people'
import { pounds, useAccount } from './state'

const dollars = (cents: number) => `$${(cents / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
/** To the penny: what was used is kept to the hundredth of one. */
const money = (pence: number) => (Math.abs(pence) < 99.5 && Math.round(pence) ? inPence(pence) : pounds(Math.round(pence)))
const failed = (error: { message: string } | null) => {
  if (error) throw new Error(error.message)
}

interface Rules extends AiRules {
  /** How many boards each can have read from photos in a month. */
  boards: number
}
interface Spent {
  month: { id: ID; name: string; firm: string; role: string; cents: number; pence: number; boards: number; certiphase?: number }[]
  purses: { firm: ID | null; customer: ID | null; name: string; pence: number; paid: number; card?: boolean; week?: number; stuck?: string | null }[]
  /** What has gone since credit was last put in at Anthropic, in US cents. */
  gone: number
  /** How much of each pound the card company keeps, and what has been taken by card this month, in pence. */
  share?: number
  taken?: { pence: number; fee: number; times: number }
}

/** On the creator's page of prices. */
export function AiPrices({ all }: { all: All }) {
  const can = useAi((s) => s.can)
  const [was, setWas] = useState<Rules>()
  const [now, setNow] = useState<Rules>()
  const [old, setOld] = useState(false)
  const [spent, setSpent] = useState<Spent>()
  const [giving, setGiving] = useState<string>()
  const look = useCallback(async () => {
    const { data } = await db.rpc('ai_money')
    if (data) setSpent(data as Spent)
  }, [])
  useEffect(() => {
    void lookForAi()
    void look()
    void Promise.all([rulesNow(), db.from('board_reader').select('most').single()])
      .then(([rules, { data }]) => {
        const got = { ...rules, boards: (data?.most as number | undefined) ?? 0 }
        setWas(got)
        setNow(got)
      })
      .catch((e: unknown) => setOld(e instanceof TooOld))
  }, [look])
  if (old) return <div className="issue warn">Your account system needs one update before what the AI costs can be changed here. On GitHub, open the EProject repository, go to Actions, choose “Set up accounts” and press “Run workflow”.</div>
  if (!now || !was) return null
  const put = (x: Partial<Rules>) => setNow({ ...now, ...x })
  const others = now.engineers || now.customers || !!spent?.purses.length
  const share = spent?.share ?? 0.035
  // what £1 of Anthropic's comes to, so that the creator's part is still there once the card company has had theirs
  const charged = (100 + now.fee) / (1 - share)
  const month = spent?.month ?? []
  const total = month.reduce((n, x) => ({ cents: n.cents + x.cents, pence: n.pence + Number(x.pence) }), { cents: 0, pence: 0 })
  const left = was.put_in_cents === null || !spent ? undefined : Math.max(0, was.put_in_cents - spent.gone)
  /** At what Anthropic charge, in pounds. */
  const inPounds = (cents: number) => Math.round(cents * now.rate) / 100
  const inCents = (v: number | undefined, least: number, most: number) => Math.min(most, Math.max(least, Math.round(((v ?? 0) * 100) / now.rate)))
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
  const same = JSON.stringify(now) === JSON.stringify(was)
  const Save = (
    <button className="btn primary" style={{ alignSelf: 'flex-start' }} disabled={same} onClick={() => void save()}>
      Save
    </button>
  )
  return (
    <>
      <div className="card col gap12" data-tour="ai-prices">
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
          {isIn('certiphase') && <Toggle label="Everybody who works in Certiphase. You pay for what they use there" checked={now.staff} onChange={(staff) => put({ staff })} />}
          <Toggle label="Engineers at other companies. They pay for what they use" checked={now.engineers} onChange={(engineers) => put({ engineers })} />
          <Toggle label="Customers. They pay for what they use" checked={now.customers} onChange={(customers) => put({ customers })} />
          <p className="small muted">
            Anybody can have it switched on or off by name, and have what it does for them chosen one thing at a time:{' '}
            <button type="button" className="link" onClick={() => openPeople('access')}>
              see who has what
            </button>
            .
          </p>
        </div>
        {others && (
          <div className="col gap8">
            <div className="grid c2">
              <Num label="What you make, on top of what it costs" unit="%" min={0} dp={0} value={now.fee} required onChange={(v) => put({ fee: Math.min(1000, Math.round(v ?? 0)) })} />
              <Num label="What a US dollar costs you" unit="£" min={0.1} dp={4} value={now.rate} required onChange={(v) => put({ rate: Math.min(10, Math.max(0.1, v ?? 0.8)) })} hint="Anthropic charge in dollars" />
            </div>
            <p className="small muted">
              When somebody uses {pounds2(1000)} of it at what Anthropic charge, they pay {pounds2(charged * 10)}. {pounds2(1000)} goes to Anthropic, {pounds2(now.fee * 10)} is yours, and about {pounds2(charged * 10 * share)} is what the card company keep. It is all in the one price, since the law does not let you add a charge for paying by card.
            </p>
            <p className="small muted">£10 is taken from their card each time they have used £10 of it, at the price they pay. It stops for the week at £10, unless they choose another limit for themselves.</p>
          </div>
        )}
        <Fold title="Which Claude, and how hard it can think" say="For everybody but you, unless you say otherwise for somebody by name">
          {isIn('certiphase') && <div className="bold">In EProject</div>}
          <ModelGrid open={now.open} side="eproject" onChange={(open) => put({ open })} />
          {isIn('certiphase') && (
            <>
              <div className="bold">In Certiphase</div>
              <ModelGrid open={now.cp_open} side="certiphase" onChange={(cp_open) => put({ cp_open })} />
            </>
          )}
        </Fold>
        <Fold title="Limits" say="So that nothing can run away with itself">
          <div className="grid c2">
            <Num label="The most one request can cost" unit="£" min={0.1} dp={2} value={inPounds(now.turn_cents)} required onChange={(v) => put({ turn_cents: inCents(v, 10, 10000) })} hint="At what Anthropic charge. A whole house takes one or two" />
            <Num label="The most each person you pay for can use in a month" unit="£" min={0} dp={2} value={inPounds(now.month_cents)} required onChange={(v) => put({ month_cents: inCents(v, 0, 1000000) })} />
            <Num label="The most boards each can have read from photos in a month" min={0} dp={0} value={now.boards} required onChange={(v) => put({ boards: Math.min(1000, Math.round(v ?? 0)) })} />
          </div>
        </Fold>
        {Save}
      </div>
      <div className="card col gap12">
        <div>
          <div className="price-big">
            {pounds2(total.cents * now.rate)} <small>of AI used this month, at what Anthropic charge</small>
          </div>
          {total.pence > 0 && (
            <p className="small muted">
              {money(total.pence)} of it has been charged to others.
              {!!spent?.taken?.times && ` ${pounds2(Number(spent.taken.pence))} has been taken by card, of which the card company kept ${pounds2(Number(spent.taken.fee))}.`}
            </p>
          )}
        </div>
        {month.length > 0 && (
          <div>
            {month.map((x) => (
              <div key={x.id ?? x.name} className="row small" style={{ justifyContent: 'space-between', gap: 12 }}>
                <span className="two-lines">{[x.name, x.role === 'customer' ? 'customer' : x.firm].filter(Boolean).join(', ')}</span>
                <span className="muted" style={{ textAlign: 'right' }}>
                  {x.boards > 0 && `${x.boards} ${x.boards === 1 ? 'board' : 'boards'} read, `}
                  {pounds2(x.cents * now.rate)}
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
        {now.put_in_cents !== was.put_in_cents && Save}
      </div>
      {others && (
        <div className="card col gap12">
          <div className="row between">
            <h3>Those who pay for it</h3>
            <button className="btn sm" onClick={() => setGiving('')}>
              <Plus size={15} /> Give some credit
            </button>
          </div>
          {!spent?.purses.length ? (
            <p className="small muted">Nobody yet. Each of them says yes to it on their own Account page, and gives a card there. You can give anybody some to start with, or put in what they have paid you some other way.</p>
          ) : (
            <div className="pick-list">
              {spent.purses.map((x) => {
                const has = Number(x.pence)
                return (
                  <button key={x.firm ?? x.customer} className="who-row" onClick={() => setGiving((x.firm ?? x.customer)!)}>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <b className="ellipsis">{x.name}</b>
                      <span className={x.stuck ? 'small bad-text' : 'small muted'}>{[x.stuck ? 'Their card was refused' : x.card ? `Pays by card, up to ${pounds2(x.week ?? 1000)} a week` : 'No card', Number(x.paid) > 0 && `${money(Number(x.paid))} paid so far`].filter(Boolean).join('. ')}</span>
                    </span>
                    <span style={{ textAlign: 'right' }}>
                      <b>{money(Math.abs(has))}</b>
                      <span className="small muted" style={{ display: 'block' }}>
                        {has < 0 ? 'used since' : 'left'}
                      </span>
                    </span>
                  </button>
                )
              })}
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
