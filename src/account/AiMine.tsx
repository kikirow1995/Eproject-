// The AI on whoever's own Account page: what has been used of it, how that is paid for, where it stops, and doing without it. Whoever pays has it taken from
// their card each time that £10 has been used. The creator, and whoever the creator pays for, have nothing to pay and no card to give.

import { CreditCard, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { shut } from '../../supabase/functions/_shared/chatSay'
import { lookForAi } from '../ai/ask'
import { Meter, SpendChart } from '../ai/SpendChart'
import { EACH, lookAtSpend, type Pays, type Spend, useSpend } from '../ai/spend'
import { useAi } from '../ai/state'
import { pounds2 } from '../ai/text'
import { useStore } from '../model/store'
import { useTry } from '../try/state'
import { confirmDialog, Fold, fmtDate, Num, Toggle } from '../ui/kit'
import { tryTo } from './Account'
import { AiSteps } from './AiSteps'
import { ask, check, db, toPay, whichAccount } from './api'
import { openPeople } from './people'
import { cardName } from './card'
import { useAccount } from './state'

/** Everything that goes by it, after something has been done. */
const again = () => Promise.all([check(), lookForAi(), lookAtSpend()])

export function AiMine() {
  const me = useAccount((s) => s.me)
  const can = useAi((s) => s.can)
  const off = useStore((s) => !!s.settings.noAi)
  const trying = useTry((s) => !!s.on)
  const { of, it: got, go } = useSpend()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => void (lookForAi(), lookAtSpend()), [])
  const there = !!me && (!me.madeUp || trying) && (me.role === 'creator' || !!(can?.on && can.may))
  // they came here for this, from the chat or their front page. What is above it may still be coming
  useEffect(() => {
    if (!go || !there) return
    const t = setTimeout(() => {
      box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      useSpend.setState({ go: undefined })
    }, 120)
    return () => clearTimeout(t)
  }, [go, there])
  if (!there) return null
  const it = of === whichAccount() ? got : undefined
  const creator = me.role === 'creator'
  return (
    <div className="card col gap12" ref={box} style={{ scrollMarginTop: 12 }} data-tour="my-ai">
      <div className="section-title">The AI</div>
      {creator && can && !can.on ? (
        <Fold title="It is not switched on yet" say="Three things to do, once">
          <AiSteps />
        </Fold>
      ) : (
        !off && it && (it.kind === 'creator' ? <AtCost it={it} /> : it.kind === 'ours' ? <PaidFor part={it.part} /> : it.owner ? <Paying it={it} /> : <TheirsToPay it={it} />)
      )}
      <Toggle label="Have the AI in the app" checked={!off} onChange={(on) => useStore.getState().setSettings((s) => (on ? void delete s.noAi : void (s.noAi = true)))} />
      <p className="small muted">{off ? 'The app is as it was without it.' : 'It never does anything until you ask it to, and the app works without it.'}</p>
      {creator && !off && (
        <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => openPeople('prices')}>
          Who else can use it, and what they pay
        </button>
      )}
    </div>
  )
}

/** Who it was this week, where there is more than one of them. */
function Who({ it }: { it: Exclude<Spend, { kind: 'ours' }> }) {
  if (it.who.length < 2) return null
  return (
    <Fold title="Who used it this week" say={`${it.who.length} people`}>
      <div>
        {it.who.map((x) => (
          <div key={x.name} className="row small" style={{ justifyContent: 'space-between', gap: 12 }}>
            <span className="two-lines">{x.name}</span>
            <span className="muted">{pounds2(x.p)}</span>
          </div>
        ))}
      </div>
    </Fold>
  )
}

/** For the creator: what it costs, and no more than that. */
function AtCost({ it }: { it: Extract<Spend, { kind: 'creator' }> }) {
  const week = it.weeks.at(-1)
  return (
    <>
      <div>
        <div className="price-big">
          {pounds2(week?.p ?? 0)} <small>this week</small>
        </div>
        <p className="small muted">
          What Anthropic charge, for you and for those you pay for. There is no limit on yours.{week && week.others > 0 && ` Others used ${pounds2(week.others)} as well, and were charged ${pounds2(week.charged)} for it.`}
        </p>
      </div>
      <SpendChart it={it} />
      <Who it={it} />
    </>
  )
}

/** For those the creator pays for: how much of their month has gone, and not in pounds. */
function PaidFor({ part }: { part: number }) {
  const now = Math.round(Math.min(1, part) * 100)
  const says = now >= 100 ? 'You have used all that you can this month. It starts again on the 1st.' : `You have used ${now || (part > 0 ? 'less than 1' : 0)}% of what you can this month.`
  return (
    <div className="col gap8">
      <p>There is nothing for you to pay: whoever runs the app pays for what you use.</p>
      <Meter used={part} most={1} label="Used this month" says={says} />
      <p className="small muted">{says}</p>
    </div>
  )
}

const Week = ({ it }: { it: Pays }) => (
  <div className="col gap8">
    <div className="price-big">
      {pounds2(it.used)} <small>of {pounds2(it.limit)} used this week</small>
    </div>
    <Meter used={it.used} most={it.limit} label="Used this week" />
  </div>
)

/** For the other engineers of a company that pays. */
function TheirsToPay({ it }: { it: Pays }) {
  return (
    <>
      <Week it={it} />
      {it.why ? <div className="issue warn">{shut(it)}</div> : <p className="small muted">This is between all of you. Whoever set up your company’s account pays for it, and says how much can be used in a week.</p>}
      {it.weeks.some((w) => w.p > 0) && <SpendChart it={it} />}
      <Who it={it} />
    </>
  )
}

/** For whoever pays. */
function Paying({ it }: { it: Pays }) {
  const [busy, setBusy] = useState(false)
  const [limit, setLimit] = useState<number | undefined>(it.limit / 100)
  useEffect(() => setLimit(it.limit / 100), [it.limit])
  const act = (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    void tryTo(async () => {
      await fn()
      await again()
    }, done).finally(() => setBusy(false))
  }
  const agree = () =>
    act(async () => {
      const got = await ask<{ url?: string }>('billing', { do: 'ai-yes' })
      // a card has to be given first, on the card company's page. Back from there, it says how it went
      if (got.url) return void location.assign(got.url)
      useStore.getState().toast('The AI is ready.')
    })
  const pay = () =>
    act(async () => {
      const got = await ask<{ url?: string; pence?: number; why?: string }>('billing', { do: 'ai-pay' })
      if (got.url) return void location.assign(got.url)
      useStore.getState().toast(got.pence ? `${pounds2(got.pence)} has been paid. Thank you.` : 'There is nothing to pay just now.')
    })
  const other = () => act(() => toPay({ do: 'card' }))
  const owed = Math.max(0, -it.left)
  const terms = `${pounds2(EACH)} is taken from your card each time ${pounds2(EACH)} has been used`
  const used = it.weeks.some((w) => w.p > 0)
  return (
    <>
      {(it.card_on || used) && <Week it={it} />}
      {it.stuck && (
        <div className="issue fail col gap8" role="alert">
          <span>
            {it.stuck.bank ? 'Your bank wants you to confirm the last payment yourself, so it has not been taken.' : `The last payment did not go through${it.stuck.why ? `. ${it.stuck.why}` : '.'}`} You have used {pounds2(owed)} that is still to be paid for, and the AI is stopped until it has been.
          </span>
          <span className="row wrap" style={{ gap: 8 }}>
            <button type="button" className="btn sm primary" disabled={busy} onClick={pay}>
              <CreditCard size={15} /> Pay {pounds2(owed)}
            </button>
            <button type="button" className="btn sm" disabled={busy} onClick={other}>
              Use another card
            </button>
          </span>
        </div>
      )}
      {it.why === 'week' && <div className="issue warn">You have used the {pounds2(it.limit)} that you set as the most for a week. It starts again on Monday, or you can put more in the box below and carry on now.</div>}
      {it.left > 0 && <p className="small">{pounds2(it.left)} has been put in and not used yet. That goes first{it.card_on ? ', and then your card pays' : ''}.</p>}
      {it.card_on ? (
        !it.stuck && (
          <p className="small muted">
            {terms}, and the receipt is emailed to you.
            {owed >= 0.5 && ` Since the last one you have used ${pounds2(owed)}.`}
          </p>
        )
      ) : (
        <div className="col gap8">
          <p>
            You pay for what you use and nothing else. {terms}, and it stops for the week at {pounds2(it.limit)} unless you say otherwise.
          </p>
          <p className="small muted">A question is a few pence. A whole house built from photos and plans is about one or two pounds. The chat says what each thing came to.</p>
          <div className="row wrap" style={{ gap: 8 }}>
            <button type="button" className="btn primary" disabled={busy} onClick={agree}>
              {it.card ? <Sparkles size={16} /> : <CreditCard size={16} />} {busy ? 'One moment…' : it.card ? `Start, paid by ${cardName(it.card)}` : 'Add a card and start'}
            </button>
            {it.card && (
              <button type="button" className="btn" disabled={busy} onClick={other}>
                Use another card
              </button>
            )}
          </div>
        </div>
      )}
      {(it.card_on || used) && (
        <form
          className="row wrap ai-limit"
          onSubmit={(e) => {
            e.preventDefault()
            act(async () => {
              const { error } = await db.rpc('set_ai_week', { pence: Math.round((limit ?? 0) * 100) })
              if (error) throw new Error(error.message)
            }, `The most for a week is ${pounds2((limit ?? 0) * 100)} now.`)
          }}
        >
          <Num label="The most that can be used in a week" unit="£" min={1} dp={2} value={limit} onChange={setLimit} />
          {limit !== it.limit / 100 && (
            <button className="btn primary" disabled={busy || !limit || limit < 1 || limit > 1000}>
              Save
            </button>
          )}
        </form>
      )}
      {used && <SpendChart it={it} />}
      <Who it={it} />
      {!!it.paid?.length && (
        <Fold title="What has been taken" say={`${pounds2(it.paid[0].pence)} on ${fmtDate(it.paid[0].at)}`}>
          <div>
            {it.paid.map((x) => (
              <div key={x.at} className="row small" style={{ justifyContent: 'space-between' }}>
                <span>{fmtDate(x.at)}</span>
                <span className="muted">{pounds2(x.pence)}</span>
              </div>
            ))}
          </div>
        </Fold>
      )}
      {it.agreed && (
        <button
          type="button"
          className="link"
          style={{ alignSelf: 'flex-start' }}
          disabled={busy}
          onClick={async () => {
            const first = owed >= 100 ? `The ${pounds2(owed)} that you have used is taken from your card first. ` : ''
            if (await confirmDialog('Stop paying for the AI?', `${first}Nothing more is taken after that, and the AI stops until you start it again. Your membership is not touched.`, 'Stop it')) act(() => ask('billing', { do: 'ai-no' }), 'Nothing more will be taken for the AI.')
          }}
        >
          Stop paying for the AI
        </button>
      )}
    </>
  )
}
