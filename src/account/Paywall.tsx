import { ArrowRight, CirclePlay, CreditCard, Gift, Lock, LogOut } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { fmtDate } from '../ui/kit'
import { openTour } from '../tour/state'
import { db, leave, sorry, toPay } from './api'
import { YourElectrician } from './Electrician'
import MyPapers from './MyPapers'
import { type Pack, usePack } from './packs'
import { usePapers } from './papers'
import { Asked } from './Requests'
import { lookForRequests, useElectricians, useRequests } from './requests'
import { Front } from './SignIn'
import { setSide } from './side'
import { onTeam, pounds, type Standing, useAccount } from './state'

const AskHost = lazy(() => import('./AskFor'))

/** A press that goes off to pay, saying what it is doing and what went wrong. */
export function PayButton({ body, children, plain }: { body: Record<string, unknown>; children: React.ReactNode; plain?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<string>()
  return (
    <div className="col gap8">
      <button
        className={`btn lg ${plain ? '' : 'primary'}`}
        disabled={busy}
        onClick={() => {
          setBusy(true)
          setWrong(undefined)
          toPay(body)
            .catch((e: unknown) => setWrong(sorry(e)))
            .finally(() => setBusy(false))
        }}
      >
        <CreditCard size={17} /> {busy ? 'One moment…' : children}
      </button>
      {wrong && (
        <div className="issue fail" role="alert">
          {wrong}
        </div>
      )}
    </div>
  )
}

export function PackOffer({ pack }: { pack: Pack }) {
  const prices = useAccount((s) => s.prices)
  return (
    <div className="card col gap8">
      <div className="row" style={{ gap: 8 }}>
        <Gift size={18} color="var(--accent)" />
        <div className="bold grow">{pack.name}</div>
        <span className="chip accent">For you</span>
      </div>
      {pack.covers && <p className="small">{pack.covers}</p>}
      {pack.next_test && <p className="small muted">Next test due {fmtDate(pack.next_test)}.</p>}
      <div className="price-big">
        {pounds(pack.monthly_pence)} <small>a month{pack.includes_membership ? ', with your membership in it' : prices ? `, as well as any membership you pay` : ''}</small>
      </div>
      {pack.status === 'offered' && <PayButton body={{ do: 'package' }}>Take the package</PayButton>}
    </div>
  )
}

/** A customer who has not paid yet: what is waiting for them, and how to see it. What is free is theirs all the same: their quotes and invoices, and asking for work. */
export default function Paywall({ me, word }: { me: Standing; word?: string }) {
  const prices = useAccount((s) => s.prices)
  const offline = useAccount((s) => s.offline)
  const asking = useAccount((s) => !!s.asking)
  const pack = usePack()
  const papers = usePapers((s) => !!s.list?.length)
  const asked = useRequests((s) => s.list)
  const known = useElectricians((s) => !!s.list?.some((x) => !x.creator))
  const [waiting, setWaiting] = useState<{ id: string; name: string; by_name: string; shared_at: string }[]>()
  useEffect(() => {
    void db.rpc('waiting').then(({ data }) => setWaiting((data as typeof waiting | null) ?? []))
    void lookForRequests()
  }, [])
  const stopped = !!me.membership && me.membership.status !== 'none'
  const price = prices ? pounds(prices.customer) : '…'
  return (
    <Front>
      <h2>{stopped ? 'Your membership has stopped' : `Hello${me.name ? ` ${me.name.split(' ')[0]}` : ''}`}</h2>
      {word && <div className="issue info">{word}</div>}
      {onTeam(me) && (
        <button className="btn lg primary" onClick={() => setSide('certiphase')}>
          Go to Certiphase <ArrowRight size={17} />
        </button>
      )}
      {offline && <div className="issue warn">There is no connection just now.</div>}
      <MyPapers only="waiting" />
      {!!waiting?.length && (
        <div className="card col gap8">
          <div className="section-title">Shared with you</div>
          {waiting.map((w) => (
            <div key={w.id} className="who-line">
              <Lock size={16} color="var(--muted)" />
              <div className="grow">
                <div className="bold">{w.name}</div>
                <div className="tiny muted">
                  {w.by_name ? `From ${w.by_name}, ` : ''}
                  {fmtDate(w.shared_at)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {waiting && !waiting.length && !papers && !known && <p className="small muted">Nothing has been shared with {me.email} yet. Give your electrician that address, and your build will show here.</p>}
      {pack && <PackOffer pack={pack} />}
      <div className="card col gap8">
        <div className="price-big">
          {price} <small>a month</small>
        </div>
        <p className="small muted">
          Look round your building in 3D, go straight to any circuit, and see all your certificates. Stop whenever you like.
          {waiting && !waiting.length && !stopped ? ' There is no need to start until your electrician has shared a building with you.' : ''}
        </p>
        <PayButton body={{ do: 'start' }} plain={!!pack || !waiting?.length}>
          {stopped ? 'Start it again' : 'Start'}
        </PayButton>
        <button className="btn ghost" onClick={() => void openTour('customer')}>
          <CirclePlay size={16} /> See what you get first
        </button>
      </div>
      <YourElectrician />
      {!!asked?.length && (
        <div className="col gap12">
          <h2>What you have asked for</h2>
          <Asked list={asked} />
        </div>
      )}
      <MyPapers only="rest" />
      <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => void leave()}>
        <LogOut size={15} /> Sign out
      </button>
      {asking && (
        <Suspense>
          <AskHost />
        </Suspense>
      )}
    </Front>
  )
}
