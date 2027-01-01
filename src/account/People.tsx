// The creator's own page: everybody who uses the app, on what terms, and the jobs of the other companies. A press on
// anybody opens a card with everything about them.

import { Building2, ChevronRight, FileText, HardHat, Link as LinkIcon, UserPlus, UserRound } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { localToday } from '../model/progress'
import { useStore, wayBack } from '../model/store'
import type { ID } from '../model/types'
import { Chips, FindBox, Some } from '../ui/Arrange'
import { JobMark } from '../ui/Kind'
import { Empty, fmtDate, Num, Seg } from '../ui/kit'
import { AccessList } from './Access'
import { Stands, tryTo } from './Account'
import './account.css'
import { AiPrices } from './AiMoney'
import { ask, db } from './api'
import { CardPayments } from './CardSteps'
import { startOf } from './contacts'
import { NewPerson } from './LetIn'
import { isNewTest, lastTest, lookForDue } from './packs'
import { type All, type Firm, isOff, type Job, jobsOf, lookAtPeople, noAccount, type Person, usePeople, type View } from './people'
import { CompanyCard, CustomerCard, type Doing } from './PersonCard'
import { paidUp, pounds, type Prices, useAccount } from './state'
import { openTheirs } from './sync'
import { useYours, Yours } from './Yours'

const has = (q: string, ...words: (string | null | undefined)[]) => {
  const all = words.join(' ').toLowerCase()
  return q.toLowerCase().split(/\s+/).every((w) => all.includes(w))
}
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export default function PeopleScreen() {
  const { who, all: got, wrong, view, q, show, firm } = usePeople()
  const me = useAccount((s) => s.me)
  const [adding, setAdding] = useState<{ role: 'engineer' | 'customer'; email?: string; name?: string; fixed?: boolean }>()
  // back from one of somebody's jobs, their card is up as it was
  const [open, setOpen] = useState(() => useStore.getState().ui.person)
  // after a change here, what is due on Home may be different as well, and it looks for that by itself only now and then
  const again = useCallback(async () => void (await Promise.all([lookAtPeople(), lookForDue(true)])), [])
  useEffect(() => {
    void lookAtPeople()
    useStore.getState().setUi({ person: undefined })
  }, [])
  const all = who === me?.id ? got : undefined
  const ours = me?.firm?.id
  // the same lists until something new comes in: how everybody stands is worked out from them, which with hundreds of people is too much for each letter typed
  const { firms, buyers, theirs } = useMemo(
    () => ({
      firms: (all?.firms ?? []).filter((f) => f.id !== ours),
      buyers: (all?.people ?? []).filter((p) => p.role === 'customer'),
      theirs: (all?.jobs ?? []).filter((j) => j.firm_id !== ours),
    }),
    [all, ours],
  )
  const to = (patch: Partial<ReturnType<typeof usePeople.getState>>) => usePeople.setState(patch)

  const doing: Doing = async (body, done) => {
    await tryTo(async () => {
      try {
        await ask('people', body)
      } catch (e) {
        // an account system from before each of the two apps could be taken away by itself: with that one, it is their whole account
        if (body.do !== 'access' || !(e instanceof Error) || !/no such thing to do/i.test(e.message)) throw e
        await ask('people', { do: body.eproject ? 'restore' : 'remove', id: body.id })
      }
    }, done)
    await again()
  }
  const add = (
    <button className="btn primary sm" onClick={() => setAdding({ role: view === 'customers' ? 'customer' : 'engineer' })} data-tour="add-person">
      <UserPlus size={16} /> Add someone
    </button>
  )
  if (!all || !me)
    return (
      <>
        <div className="topbar">
          <div className="title grow">People</div>
        </div>
        <div className="page muted">{wrong ? 'There is no connection just now, so this page cannot be shown. It needs a signal.' : 'Loading…'}</div>
      </>
    )

  const openJob = async (j: Pick<Job, 'id' | 'firm_id'>) => {
    // the way back is to this page, with their card up
    useStore.getState().setUi({ person: open })
    const from = wayBack(useStore.getState())
    const ok = await tryTo(() => openTheirs({ id: j.firm_id, name: all.firms.find((f) => f.id === j.firm_id)?.name || 'another company' }, j.id))
    useStore.getState().setUi(ok ? { from, person: undefined } : { person: undefined })
  }
  /** One of the jobs here, with the page for sending it up and them picked: the way back is the same. */
  const send = async (id: ID, email: string) => {
    const s = useStore.getState()
    s.setUi({ person: open })
    const from = wayBack(useStore.getState())
    await s.openProject(id)
    s.setUi({ from, person: undefined, tab: 'more', moreView: 'share', sendTo: email })
  }
  const the = { firm: firms.find((f) => f.id === open), person: buyers.find((p) => p.id === open) }
  return (
    <>
      <div className="topbar">
        <div className="title">People</div>
        <div className="grow" />
        {add}
      </div>
      <div className="page">
        <div className="page-inner col gap12" style={{ maxWidth: 900 }}>
          {wrong && <div className="issue warn">There is no connection just now: this is how things stood when it was last there.</div>}
          <Seg<View>
            value={view}
            onChange={(v) => to({ view: v, show: 'all', firm: undefined, q: '' })}
            options={[
              { value: 'engineers', label: 'Engineers' },
              { value: 'customers', label: 'Customers' },
              { value: 'access', label: 'Access' },
              { value: 'jobs', label: 'Their builds' },
              { value: 'prices', label: 'Prices' },
            ]}
          />
          {view !== 'prices' && <FindBox value={q} onChange={(v) => to({ q: v })} placeholder={view === 'jobs' ? 'A build, an address, a company…' : 'A name, a company, an email…'} label="Search" />}
          {view === 'engineers' && <Firms all={all} firms={firms} q={q} show={show} onShow={(v) => to({ show: v })} onOpen={setOpen} onAdd={() => setAdding({ role: 'engineer', ...startOf(q) })} />}
          {view === 'customers' && (
            <Customers all={all} list={buyers} q={q} show={show} onShow={(v) => to({ show: v })} onOpen={setOpen} onAdd={() => setAdding({ role: 'customer', ...startOf(q) })} onLone={(x) => setAdding({ role: 'customer', email: x.email, name: x.name, fixed: true })} />
          )}
          {view === 'access' && <AccessList q={q} onChange={again} />}
          {view === 'jobs' && <Jobs all={all} jobs={theirs} q={q} firm={firm} onFirm={(id) => to({ firm: id })} onOpen={openJob} />}
          {view === 'prices' && (
            <>
              <PriceList all={all} />
              <CardPayments />
              <AiPrices all={all} />
            </>
          )}
        </div>
      </div>
      {adding && <NewPerson start={adding} onClose={() => setAdding(undefined)} onMade={(role) => (to({ view: role === 'customer' ? 'customers' : 'engineers', q: '', show: 'all' }), again())} />}
      {the.person && <CustomerCard p={the.person} all={all} doing={doing} again={again} onJob={(j) => void openJob(j)} onSend={(id) => void send(id, the.person!.email)} onClose={() => setOpen(undefined)} />}
      {the.firm && (
        <CompanyCard
          f={the.firm}
          all={all}
          doing={doing}
          again={again}
          onJobs={() => {
            to({ firm: open, view: 'jobs', q: '' })
            setOpen(undefined)
          }}
          onClose={() => setOpen(undefined)}
        />
      )}
    </>
  )
}

interface List {
  all: All
  q: string
  show: string
  onShow: (v: string) => void
  onOpen: (id: ID) => void
  onAdd: () => void
}

/** Nobody matches: whoever was typed can be added as they are. */
const Nobody = ({ q, what, icon, text, onAdd }: { q: string; what: string; icon: React.ReactNode; text: string; onAdd: () => void }) => (
  <Empty icon={icon} title={q.trim() ? `Nobody here matches “${q.trim()}”` : `No ${what}s yet`} text={q.trim() ? undefined : text}>
    <button className="btn primary" onClick={onAdd}>
      <UserPlus size={16} /> {q.trim() ? `Add ${q.trim()}` : what === 'engineer' ? 'Add an engineer' : 'Add a customer'}
    </button>
  </Empty>
)

type Stand = 'off' | 'new' | 'free' | 'pays' | 'none'
const standOf = (x: { off: boolean; joined: boolean; free: boolean; status?: string }): Stand => (x.off ? 'off' : !x.joined ? 'new' : x.free ? 'free' : paidUp(x.status) ? 'pays' : 'none')
const STAND: [Stand, string][] = [
  ['pays', 'Paying'],
  ['free', 'Free'],
  ['none', 'Not paying'],
  ['new', 'Not joined yet'],
  ['off', 'Removed'],
]
const Mark = ({ stand, status }: { stand: Stand; status?: string }) => (stand === 'off' ? <span className="chip bad">Removed</span> : stand === 'new' ? <span className="chip warn">Not joined yet</span> : <Stands status={status} free={stand === 'free'} />)

function Firms({ all, firms, q, show, onShow, onOpen, onAdd }: List & { firms: Firm[] }) {
  const list = useMemo(
    () =>
      firms.map((f) => {
        const team = all.people.filter((p) => p.firm_id === f.id)
        const owner = all.people.find((p) => p.id === f.owner_id)
        const m = all.paying.find((x) => x.firm_id === f.id)
        return { f, team, owner, status: m?.status, jobs: all.jobs.filter((j) => j.firm_id === f.id).length, stand: standOf({ off: isOff(owner), joined: !!owner?.agreed_at, free: f.free, status: m?.status }) }
      }),
    [all, firms],
  )
  const matching = list.filter((x) => has(q, x.f.name, x.owner?.name, x.owner?.email, ...x.team.flatMap((p) => [p.name, p.email])))
  const found = matching.filter((x) => show === 'all' || x.stand === show)
  return (
    <>
      <Chips label="Which of them to show" value={show} onChange={onShow} all={[{ id: 'all', label: 'All', n: matching.length }, ...STAND.map(([id, label]) => ({ id: id as string, label, n: matching.filter((x) => x.stand === id).length }))]} />
      {found.length > 0 ? (
        <div className="pick-list" data-tour="firms">
          <Some rows={found} first={30} every={`${q}:${show}`}>
            {(rows) =>
              rows.map(({ f, team, owner, status, jobs, stand }) => (
                <button key={f.id} className="who-row" onClick={() => onOpen(f.id)} data-firm={f.id}>
                  <Building2 size={18} color="var(--muted)" />
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="bold two-lines">{f.name || owner?.name || owner?.email || 'A company'}</span>
                    <span className="tiny muted two-lines">{[f.name && (owner?.name || owner?.email), team.length > 1 && count(team.filter((p) => p.status === 'active').length, 'engineer'), jobs > 0 && count(jobs, 'build')].filter(Boolean).join(' · ')}</span>
                  </span>
                  <Mark stand={stand} status={status} />
                  <ChevronRight size={17} color="var(--muted)" />
                </button>
              ))
            }
          </Some>
        </div>
      ) : (
        <Nobody q={q} what="engineer" icon={<HardHat size={28} />} text="Engineers can sign themselves up, or you can add them." onAdd={onAdd} />
      )}
    </>
  )
}

function Customers({ all, list: buyers, q, show, onShow, onOpen, onAdd, onLone }: List & { list: Person[]; onLone: (x: { email: string; name: string }) => void }) {
  const today = localToday()
  const lone = useMemo(() => noAccount(all), [all]).filter((x) => has(q, x.name, x.email))
  const list = useMemo(() => {
    const soon = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10)
    return buyers.map((p) => {
      const m = all.paying.find((x) => x.customer_id === p.id)
      const pack = all.packs.find((x) => x.customer_email === p.email)
      const jobs = jobsOf(all, p.email)
      // done already, and only to be written down, or due
      const due = pack?.next_test && p.status !== 'removed' && (pack.next_test <= soon || isNewTest(pack, lastTest(jobs.map((j) => j.job), pack.test_every_months))) ? pack.next_test : undefined
      return { p, pack, due, status: m?.status, builds: jobs.length, stand: standOf({ off: p.status === 'removed', joined: !!p.agreed_at, free: p.free, status: m?.status }) }
    })
  }, [all, buyers])
  const yours = useYours(q)
  const matching = list.filter((x) => has(q, x.p.name, x.p.email, x.p.phone))
  const found = matching.filter((x) => show === 'all' || (show === 'due' ? x.due : x.stand === show)).sort((a, b) => (show === 'due' ? a.due!.localeCompare(b.due!) : 0))
  return (
    <>
      <Chips
        label="Which of them to show"
        value={show}
        onChange={onShow}
        all={[{ id: 'all', label: 'All', n: matching.length }, { id: 'due', label: 'Tests due', n: matching.filter((x) => x.due).length }, ...STAND.map(([id, label]) => ({ id: id as string, label, n: matching.filter((x) => x.stand === id).length }))]}
      />
      {lone.length > 0 && show === 'all' && (
        <div className="card who" data-tour="no-account">
          <div>
            <div className="section-title">Waiting for a link</div>
            <p className="small muted">These have had a build shared with them, and have no account to see it with yet.</p>
          </div>
          {lone.map((x) => (
            <div key={x.email} className="who-line">
              <UserRound size={17} color="var(--muted)" />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="bold two-lines">{x.name || x.email}</div>
                <div className="tiny muted two-lines">{[x.name && x.email, x.builds.join(', '), x.by && `from ${x.by}`].filter(Boolean).join(' · ')}</div>
              </div>
              <button className="btn sm primary" onClick={() => onLone(x)}>
                <LinkIcon size={15} /> Make their link
              </button>
            </div>
          ))}
        </div>
      )}
      {found.length > 0 ? (
        <div className="pick-list" data-tour="customers">
          <Some rows={found} first={30} every={`${q}:${show}`}>
            {(rows) =>
              rows.map(({ p, pack, due, status, builds, stand }) => (
                <button key={p.id} className="who-row" onClick={() => onOpen(p.id)} data-person={p.id}>
                  <UserRound size={18} color="var(--muted)" />
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="bold two-lines">{p.name || p.email}</span>
                    <span className="tiny muted two-lines">{[builds > 0 && count(builds, 'build'), pack && `${pack.name}${pack.status === 'offered' ? ' (offered)' : ''}`, p.name && p.email].filter(Boolean).join(' · ')}</span>
                  </span>
                  {due ? <span className={`chip ${due < today ? 'bad' : 'warn'}`}>Test {due < today ? 'was due' : 'due'} {fmtDate(due)}</span> : <Mark stand={stand} status={status} />}
                  <ChevronRight size={17} color="var(--muted)" />
                </button>
              ))
            }
          </Some>
        </div>
      ) : (
        // whoever there is work for is listed below: only a sign-in is what none of them has
        (show !== 'all' || (!lone.length && !yours.length)) && <Nobody q={q} what="customer" icon={<UserRound size={28} />} text="Customers can sign themselves up, or you can add them. You can also share a build with somebody, and get their link there." onAdd={onAdd} />
      )}
      {show === 'all' && <Yours q={q} found={yours} />}
      {show === 'all' && !buyers.length && !lone.length && yours.length > 0 && (
        <p className="small muted">
          None of them has a sign-in yet, to see their builds and certificates with.{' '}
          <button className="link" onClick={onAdd}>
            Add one
          </button>
        </p>
      )}
    </>
  )
}

/** Every job of every other company: one's own are on the Jobs page. */
function Jobs({ all, jobs, q, firm, onFirm, onOpen }: { all: All; jobs: Job[]; q: string; firm?: ID; onFirm: (id?: ID) => void; onOpen: (j: Job) => Promise<void> }) {
  const [busy, setBusy] = useState<string>()
  const firms = useMemo(() => new Map(all.firms.map((f) => [f.id, f.name || 'A company'])), [all.firms])
  const list = jobs.filter((j) => (!firm || j.firm_id === firm) && has(q, j.meta.name, j.meta.siteAddress, j.meta.clientName, j.meta.ref, firms.get(j.firm_id)))
  const each = [...new Set(jobs.map((j) => j.firm_id))].map((id) => ({ id: id as string, label: firms.get(id) ?? 'A company', n: jobs.filter((j) => j.firm_id === id).length })).sort((a, b) => b.n - a.n)
  if (!jobs.length) return <Empty icon={<FileText size={28} />} title="No builds yet" text="When an engineer in another company makes a build, it shows here. Your own are on the Builds page." />
  return (
    <>
      {each.length > 1 && <Chips label="Whose builds to show" value={firm ?? 'all'} onChange={(v) => onFirm(v === 'all' ? undefined : v)} all={[{ id: 'all', label: 'All', n: jobs.length }, ...each]} />}
      <p className="small muted">You can open any of them and see all of it, prices as well. What you change is saved to the company whose build it is.</p>
      {list.length ? (
        <div className="pick-list" data-tour="their-jobs">
          <Some rows={list} first={40} every={`${q}:${firm}`}>
            {(rows) =>
              rows.map((j) => {
                const key = `${j.firm_id}/${j.id}`
                return (
                  <button
                    key={key}
                    className="who-row"
                    disabled={!!busy}
                    data-job={j.id}
                    onClick={() => {
                      setBusy(key)
                      void onOpen(j).then(() => setBusy(undefined))
                    }}
                  >
                    <span style={{ color: 'var(--muted)', display: 'inline-flex' }}>
                      <JobMark m={j.meta} />
                    </span>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="bold two-lines">{j.meta.name || 'No name'}</span>
                      <span className="tiny muted two-lines">{[firms.get(j.firm_id), j.meta.clientName || j.meta.siteAddress?.split('\n')[0], fmtDate(j.saved_at)].filter(Boolean).join(' · ')}</span>
                    </span>
                    {busy === key && <span className="tiny muted nowrap">Opening…</span>}
                    <ChevronRight size={17} color="var(--muted)" />
                  </button>
                )
              })
            }
          </Some>
        </div>
      ) : (
        <p className="small muted">No build matches “{q.trim()}”.</p>
      )}
    </>
  )
}

const PRICES: { k: keyof Prices; label: string; unit: string }[] = [
  { k: 'engineer_first', label: 'First engineer in a company, a month', unit: '£' },
  { k: 'engineer_extra', label: 'Each other engineer, a month', unit: '£' },
  { k: 'customer', label: 'Customer, a month', unit: '£' },
  { k: 'request', label: 'Each request to add work by others', unit: '£' },
]

function PriceList({ all }: { all: All }) {
  const prices = useAccount((s) => s.prices)
  const [now, setNow] = useState<Prices | undefined>(prices)
  useEffect(() => setNow(prices), [prices])
  if (!now || !prices) return <div className="muted">Loading…</div>
  const moved = JSON.stringify(now) !== JSON.stringify(prices)
  const paying = all.paying.filter((m) => paidUp(m.status) && m.monthly_pence > 0)
  const comes = paying.reduce((n, m) => n + m.monthly_pence, 0)
  const who = [paying.filter((m) => m.firm_id).length && count(paying.filter((m) => m.firm_id).length, 'company', 'companies'), paying.filter((m) => m.customer_id).length && count(paying.filter((m) => m.customer_id).length, 'customer')].filter(Boolean).join(' and ')
  const save = () =>
    tryTo(async () => {
      const { engineer_first, engineer_extra, customer, request, trial_days } = now
      const { data, error } = await db.from('prices').update({ engineer_first, engineer_extra, customer, request, trial_days }).eq('only_row', true).select('*').single()
      if (error) throw new Error(error.message)
      useAccount.setState({ prices: data as Prices })
    }, 'The new prices are set.')
  return (
    <div className="card col gap12">
      <div>
        <div className="price-big">
          {pounds(comes)} <small>a month coming in</small>
        </div>
        <p className="small muted">{paying.length ? `From ${who}, before card fees.` : 'Nobody is paying yet.'}</p>
      </div>
      <div className="grid c2">
        {PRICES.map((x) => (
          <Num key={x.k} label={x.label} unit={x.unit} min={0} value={now[x.k] / 100} required onChange={(v) => setNow({ ...now, [x.k]: Math.round((v ?? 0) * 100) })} />
        ))}
        <Num label="Free days for a new engineer" unit="days" min={0} value={now.trial_days} required onChange={(v) => setNow({ ...now, trial_days: Math.min(90, Math.round(v ?? 0)) })} />
      </div>
      <p className="small muted">New prices are for whoever joins from now on. Anybody already paying carries on at the price they joined at.</p>
      <button className="btn primary" style={{ alignSelf: 'flex-start' }} disabled={!moved} onClick={() => void save()}>
        Save prices
      </button>
    </div>
  )
}
