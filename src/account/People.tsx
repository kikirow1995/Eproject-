// The creator's own page: everybody who uses the app, on what terms, and every job there is.

import { Building2, ChevronDown, ChevronRight, FileText, HardHat, House as HouseIcon, KeyRound, Link as LinkIcon, Package as PackageIcon, Pencil, Search, UserPlus, UserRound } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { today } from '../model/ops'
import type { ID, ProjectMeta } from '../model/types'
import { confirmDialog, Empty, Field, fmtDate, Modal, Num, Seg, Text, Toggle } from '../ui/kit'
import { Stands, tryTo } from './Account'
import './account.css'
import { ask, db } from './api'
import type { Pack } from './Paywall'
import { type Handed, type LinkTo, SendLink } from './SendLink'
import { type Prices, paidUp, pounds, useAccount } from './state'
import { everything, openTheirs } from './sync'

interface Firm {
  id: ID
  name: string
  owner_id: ID | null
  free: boolean
  created_at: string
}
interface Person {
  id: ID
  role: 'creator' | 'engineer' | 'customer'
  email: string
  name: string
  phone: string
  status: 'active' | 'removed'
  free: boolean
  firm_id: ID | null
  agreed_at: string | null
  created_at: string
}
interface Member {
  firm_id: ID | null
  customer_id: ID | null
  status: string
  seats: number
  monthly_pence: number
  period_end: string | null
  ending: boolean
}
interface Job {
  firm_id: ID
  id: ID
  meta: Partial<ProjectMeta>
  saved_at: string
}
interface All {
  firms: Firm[]
  people: Person[]
  paying: Member[]
  packs: Pack[]
  jobs: Job[]
  copies: { firm_id: ID; job_id: ID; customer_email: string; name: string }[]
}

type View = 'engineers' | 'customers' | 'jobs' | 'prices'
type Adding = { role: 'engineer' | 'customer'; email?: string }

const load = async (): Promise<All> => {
  const [firms, people, paying, packs, jobs, copies] = await Promise.all([
    everything<Firm>((a, b) => db.from('firms').select('id,name,owner_id,free,created_at').order('created_at').range(a, b)),
    everything<Person>((a, b) => db.from('profiles').select('id,role,email,name,phone,status,free,firm_id,agreed_at,created_at').order('created_at').range(a, b)),
    everything<Member>((a, b) => db.from('memberships').select('firm_id,customer_id,status,seats,monthly_pence,period_end,ending').order('id').range(a, b)),
    everything<Pack>((a, b) => db.from('packages').select('*').neq('status', 'ended').order('next_test').order('id').range(a, b)),
    everything<Job>((a, b) => db.from('jobs').select('firm_id,id,meta,saved_at').is('deleted_at', null).order('saved_at', { ascending: false }).order('id').range(a, b)),
    everything<All['copies'][number]>((a, b) => db.from('copies').select('firm_id,job_id,customer_email,name').order('id').range(a, b)),
  ])
  return { firms, people, paying, packs, jobs, copies }
}

const has = (q: string, ...words: (string | null | undefined)[]) => {
  const all = words.join(' ').toLowerCase()
  return q.toLowerCase().split(/\s+/).every((w) => all.includes(w))
}

export default function PeopleScreen() {
  const [all, setAll] = useState<All>()
  const [wrong, setWrong] = useState(false)
  const [view, setView] = useState<View>('engineers')
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState<Adding>()
  const [pack, setPack] = useState<Person>()
  const [editing, setEditing] = useState<Person>()
  const [link, setLink] = useState<LinkTo>()
  const [firmJobs, setFirmJobs] = useState<ID>()
  const me = useAccount((s) => s.me)
  const again = useCallback(async () => {
    try {
      setAll(await load())
      setWrong(false)
    } catch {
      setWrong(true)
    }
  }, [])
  useEffect(() => void again(), [again])

  const doing = async (body: Record<string, unknown>, done: string) => {
    await tryTo(() => ask('people', body), done)
    await again()
  }
  const onLink = async (p: Person, free: boolean) => {
    await tryTo(async () => {
      const got = await ask<Handed>('people', { do: 'link', id: p.id })
      const role = p.role === 'engineer' ? 'engineer' : 'customer'
      setLink({ ...got, name: p.name, role, free, email: () => ask('people', { do: 'invite', email: p.email, role, free }) })
    })
  }

  if (!all || !me)
    return (
      <>
        <Top />
        <div className="page muted">{wrong ? 'There is no connection just now, so this page cannot be shown. It needs a signal.' : 'Loading…'}</div>
      </>
    )

  const firms = all.firms.filter((f) => f.id !== me.firm?.id)
  const buyers = all.people.filter((p) => p.role === 'customer')
  const live = all.paying.filter((m) => paidUp(m.status))
  const income = live.reduce((n, m) => n + m.monthly_pence, 0)
  const soon = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10)
  const due = all.packs.filter((p) => p.next_test && p.next_test <= soon)
  const nameOf = (email: string) => buyers.find((p) => p.email === email)?.name || email

  return (
    <>
      <Top>
        <button className="btn primary sm" onClick={() => setAdding({ role: view === 'customers' ? 'customer' : 'engineer' })} data-tour="add-person">
          <UserPlus size={16} /> Add someone
        </button>
      </Top>
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 900 }}>
          {wrong && <div className="issue warn">There is no connection just now: this is how things stood when it was last there.</div>}
          <div className="sums">
            <Sum n={pounds(income)} text="a month, before card fees" />
            <Sum n={firms.length} text={`engineer account${firms.length === 1 ? '' : 's'}`} />
            <Sum n={buyers.length} text={`customer${buyers.length === 1 ? '' : 's'}`} />
            <Sum n={all.jobs.length} text={`job${all.jobs.length === 1 ? '' : 's'}`} />
          </div>
          {due.length > 0 && (
            <div className="card who">
              <div className="section-title">Tests due</div>
              {due.map((p) => (
                <Due key={p.id} pack={p} name={nameOf(p.customer_email)} onDone={(on) => void doing({ do: 'tested', id: p.id, on }, 'Written down. The next one has been worked out.')} />
              ))}
            </div>
          )}
          <Seg<View>
            value={view}
            onChange={(v) => {
              setView(v)
              setFirmJobs(undefined)
            }}
            options={[
              { value: 'engineers', label: 'Engineers' },
              { value: 'customers', label: 'Customers' },
              { value: 'jobs', label: 'All jobs' },
              { value: 'prices', label: 'Prices' },
            ]}
          />
          {view !== 'prices' && (
            <div className="row" style={{ gap: 8 }}>
              <Search size={17} color="var(--muted)" />
              <input className="input grow" type="search" placeholder={view === 'jobs' ? 'A job, an address, a company…' : 'A name, a company, an email…'} aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          )}
          {view === 'engineers' && (
            <Firms
              all={all}
              firms={firms.filter((f) => has(q, f.name, ...all.people.filter((p) => p.firm_id === f.id).flatMap((p) => [p.name, p.email])))}
              doing={doing}
              onLink={onLink}
              onEdit={setEditing}
              onJobs={(id) => {
                setFirmJobs(id)
                setQ('')
                setView('jobs')
              }}
              onAdd={() => setAdding({ role: 'engineer' })}
            />
          )}
          {view === 'customers' && <Waiting all={all} q={q} onAdd={(email) => setAdding({ role: 'customer', email })} />}
          {view === 'customers' && <Customers all={all} list={buyers.filter((p) => has(q, p.name, p.email))} doing={doing} onLink={onLink} onEdit={setEditing} onPack={setPack} onAdd={() => setAdding({ role: 'customer' })} />}
          {view === 'jobs' && <Jobs all={all} q={q} firm={firmJobs} onAll={() => setFirmJobs(undefined)} mine={me.firm?.id} />}
          {view === 'prices' && <PriceList />}
        </div>
      </div>
      {adding && (
        <Add
          role={adding.role}
          email={adding.email}
          onClose={() => setAdding(undefined)}
          onDone={again}
          onLink={(to) => {
            setLink(to)
            setView(to.role === 'customer' ? 'customers' : 'engineers')
            setQ('')
          }}
        />
      )}
      {link && <SendLink to={link} onClose={() => setLink(undefined)} />}
      {editing && <Change who={editing} firm={all.firms.find((f) => f.owner_id === editing.id)} onClose={() => setEditing(undefined)} onDone={again} />}
      {pack && <PackSheet who={pack} pack={all.packs.find((p) => p.customer_email === pack.email)} onClose={() => setPack(undefined)} onDone={again} />}
    </>
  )
}

const Top = ({ children }: { children?: ReactNode }) => (
  <div className="topbar">
    <div className="title">People</div>
    <div className="grow" />
    {children}
  </div>
)

const Sum = ({ n, text }: { n: ReactNode; text: string }) => (
  <div className="card">
    <b>{n}</b>
    <span className="tiny muted">{text}</span>
  </div>
)

type Doing = (body: Record<string, unknown>, done: string) => Promise<void>
type OnLink = (p: Person, free: boolean) => Promise<void>

/** To join with, or once they have, to choose a new password. */
function LinkButton({ p, free, onLink }: { p: Person; free: boolean; onLink: OnLink }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      className="btn sm"
      disabled={busy}
      onClick={() => {
        setBusy(true)
        void onLink(p, free).then(() => setBusy(false))
      }}
    >
      {p.agreed_at ? <KeyRound size={15} /> : <LinkIcon size={15} />} {p.agreed_at ? 'New password' : 'Send their link'}
    </button>
  )
}

const EditButton = ({ onClick }: { onClick: () => void }) => (
  <button className="btn sm" onClick={onClick}>
    <Pencil size={15} /> Change details
  </button>
)

/** Put right who somebody is: their name and number, an address typed wrongly, or what they were added as. */
function Change({ who, firm, onClose, onDone }: { who: Person; firm?: Firm; onClose: () => void; onDone: () => Promise<void> }) {
  const was = who.role === 'engineer' ? 'engineer' : 'customer'
  const [name, setName] = useState(who.name)
  const [phone, setPhone] = useState(who.phone)
  const [email, setEmail] = useState(who.email)
  const [company, setCompany] = useState(firm?.name ?? '')
  const [role, setRole] = useState<'engineer' | 'customer'>(was)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    const ok = await tryTo(() => ask('people', { do: 'change', id: who.id, name, phone, email, company, ...(role !== was ? { role } : {}) }), 'Changed.')
    setBusy(false)
    // some of it may have gone in before the part that could not be done
    await onDone()
    if (ok) onClose()
  }
  return (
    <Modal
      title={who.name || who.email}
      onClose={onClose}
      draft
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy || !email.trim()} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <div className="col gap12">
        <div className="grid c2">
          <Text label="Name" value={name} onChange={setName} />
          <Text label="Phone" value={phone} onChange={setPhone} />
        </div>
        {firm && <Text label="Company" value={company} onChange={setCompany} />}
        {who.agreed_at ? (
          <p className="small muted">They sign in with {who.email}. Only they can change that.</p>
        ) : (
          <Field label="Email" hint="They have not joined yet, so it can still be put right. A link you have sent them still works.">
            <input type="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        )}
        <div className="col gap8">
          <div className="label">They are</div>
          <Seg
            value={role}
            onChange={setRole}
            options={[
              { value: 'engineer', label: 'An engineer' },
              { value: 'customer', label: 'A customer' },
            ]}
          />
          {role !== was && <p className="small muted">{role === 'engineer' ? 'They get the whole app, as a company of their own, and no longer see what was shared with them as a customer.' : 'They only see what is shared with them. An engineer with jobs of their own cannot be made a customer.'} You can change it back.</p>}
        </div>
      </div>
    </Modal>
  )
}

/** Free or paying: the creator's choice, for anybody, at any time. */
function Terms({ free, status, price, name, onChange }: { free: boolean; status?: string; price: string; name: string; onChange: (free: boolean) => void }) {
  return (
    <Seg
      value={free ? 'free' : 'pay'}
      onChange={async (v) => {
        const to = v === 'free'
        if (to === free) return
        const text = to
          ? `${paidUp(status) ? 'Their payments stop today, and they carry on with everything.' : 'They get straight in, with nothing to pay.'} You can change this whenever you like.`
          : `They are asked to pay ${price} a month before they can carry on. What they have made or been given is kept.`
        if (await confirmDialog(to ? `Let ${name} in free?` : `Make ${name} pay?`, text, to ? 'Let them in free' : 'Make them pay', false)) onChange(to)
      }}
      options={[
        { value: 'pay', label: 'Pays' },
        { value: 'free', label: 'Free' },
      ]}
    />
  )
}

function Firms({ all, firms, doing, onLink, onEdit, onJobs, onAdd }: { all: All; firms: Firm[]; doing: Doing; onLink: OnLink; onEdit: (p: Person) => void; onJobs: (id: ID) => void; onAdd: () => void }) {
  const [open, setOpen] = useState<ID>()
  const prices = useAccount((s) => s.prices)
  if (!firms.length)
    return (
      <Empty icon={<HardHat size={28} />} title="No engineers here" text="Engineers can sign themselves up, or you can add them.">
        <button className="btn primary" onClick={onAdd}>
          <UserPlus size={16} /> Add an engineer
        </button>
      </Empty>
    )
  return (
    <div className="col gap12">
      {firms.map((f) => {
        const team = all.people.filter((p) => p.firm_id === f.id)
        const owner = team.find((p) => p.id === f.owner_id)
        const m = all.paying.find((x) => x.firm_id === f.id)
        const jobs = all.jobs.filter((j) => j.firm_id === f.id).length
        const off = owner?.status === 'removed'
        const name = f.name || owner?.name || owner?.email || 'This company'
        return (
          <div key={f.id} className="card who" data-firm={f.id}>
            <div className="who-line">
              <span className="proj-ico">
                <Building2 size={18} />
              </span>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="bold ellipsis">{name}</div>
                <div className="tiny muted ellipsis">
                  {owner?.name ? `${owner.name} · ` : ''}
                  {owner?.email}
                  {owner?.phone ? ` · ${owner.phone}` : ''}
                </div>
              </div>
              {off ? <span className="chip bad">Removed</span> : !owner?.agreed_at ? <span className="chip warn">Not joined yet</span> : <Stands status={m?.status} free={f.free} />}
            </div>
            <div className="small muted">
              {team.filter((p) => p.status === 'active').length} engineer{team.filter((p) => p.status === 'active').length === 1 ? '' : 's'}, {jobs} job{jobs === 1 ? '' : 's'}
              {paidUp(m?.status) && !f.free ? `, ${pounds(m!.monthly_pence)} a month${m!.ending ? `, stopping ${fmtDate(m!.period_end ?? undefined)}` : ''}` : ''}. Since {fmtDate(f.created_at)}.
            </div>
            <div className="acts">
              {!off && <Terms free={f.free} status={m?.status} price={prices ? pounds(prices.engineer_first) : ''} name={name} onChange={(free) => void doing({ do: 'free', firm: f.id, free }, free ? `${name} now has everything free.` : `${name} now has to pay.`)} />}
              <button className="btn sm" disabled={!jobs} onClick={() => onJobs(f.id)}>
                <FileText size={15} /> Their jobs
              </button>
              <button className="btn sm" aria-expanded={open === f.id} onClick={() => setOpen(open === f.id ? undefined : f.id)}>
                {open === f.id ? <ChevronDown size={15} /> : <ChevronRight size={15} />} Engineers
              </button>
              {!off && owner && <LinkButton p={owner} free={f.free} onLink={onLink} />}
              {!off && owner && <EditButton onClick={() => onEdit(owner)} />}
              <button
                className={`btn sm ghost ${off ? '' : 'danger'}`}
                onClick={async () => {
                  if (off || (await confirmDialog(`Remove ${name}?`, 'Everyone in the company is signed out and cannot get back in, and their payments stop. Their jobs are kept, and you can still open them. You can let them back in later.', 'Remove'))) await doing({ do: off ? 'restore' : 'remove', firm: f.id }, off ? `${name} can sign in again.` : `${name} has been removed.`)
                }}
              >
                {off ? 'Let back in' : 'Remove'}
              </button>
            </div>
            {open === f.id &&
              team.map((p) => (
                <div key={p.id} className="who-line">
                  <HardHat size={16} color="var(--muted)" />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="ellipsis">{p.name || p.email}</div>
                    <div className="tiny muted ellipsis">{p.email}</div>
                  </div>
                  {p.id === f.owner_id ? (
                    <span className="chip">Set up the account</span>
                  ) : (
                    <div className="acts">
                      {p.status !== 'removed' && !off && <LinkButton p={p} free onLink={onLink} />}
                      {p.status !== 'removed' && !off && <EditButton onClick={() => onEdit(p)} />}
                      <button className="btn sm" onClick={() => void doing({ do: p.status === 'removed' ? 'restore' : 'remove', id: p.id }, p.status === 'removed' ? 'They can sign in again.' : 'They have been removed.')}>
                        {p.status === 'removed' ? 'Let back in' : 'Remove'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
          </div>
        )
      })}
    </div>
  )
}

/** Shared with by an engineer, with no account yet: they need a link from the creator to get in. */
function Waiting({ all, q, onAdd }: { all: All; q: string; onAdd: (email: string) => void }) {
  const list = [...new Set(all.copies.map((c) => c.customer_email))].filter((x) => !all.people.some((p) => p.email === x) && has(q, x))
  if (!list.length) return null
  return (
    <div className="card who" data-tour="no-account">
      <div className="section-title">Waiting for a link</div>
      <p className="small muted">These have had a build shared with them, and have no account to see it with yet.</p>
      {list.map((x) => {
        const theirs = all.copies.filter((c) => c.customer_email === x)
        const by = [...new Set(theirs.map((c) => all.firms.find((f) => f.id === c.firm_id)?.name).filter(Boolean))].join(', ')
        return (
          <div key={x} className="who-line">
            <UserRound size={17} color="var(--muted)" />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="bold ellipsis">{x}</div>
              <div className="tiny muted ellipsis">
                {theirs.map((c) => c.name).join(', ')}
                {by ? `, from ${by}` : ''}
              </div>
            </div>
            <button className="btn sm primary" onClick={() => onAdd(x)}>
              <LinkIcon size={15} /> Make their link
            </button>
          </div>
        )
      })}
    </div>
  )
}

function Customers({ all, list, doing, onLink, onEdit, onPack, onAdd }: { all: All; list: Person[]; doing: Doing; onLink: OnLink; onEdit: (p: Person) => void; onPack: (p: Person) => void; onAdd: () => void }) {
  const prices = useAccount((s) => s.prices)
  if (!list.length)
    return (
      <Empty icon={<UserRound size={28} />} title="No customers here" text="Customers can sign themselves up, or you can add them. You can also share a build with somebody from More, and get their link there.">
        <button className="btn primary" onClick={onAdd}>
          <UserPlus size={16} /> Add a customer
        </button>
      </Empty>
    )
  return (
    <div className="col gap12">
      {list.map((p) => {
        const m = all.paying.find((x) => x.customer_id === p.id)
        const pack = all.packs.find((x) => x.customer_email === p.email)
        const builds = all.copies.filter((c) => c.customer_email === p.email)
        const off = p.status === 'removed'
        const name = p.name || p.email
        return (
          <div key={p.id} className="card who" data-person={p.id}>
            <div className="who-line">
              <span className="proj-ico">
                <UserRound size={18} />
              </span>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="bold ellipsis">{name}</div>
                <div className="tiny muted ellipsis">
                  {p.email}
                  {p.phone ? ` · ${p.phone}` : ''}
                </div>
              </div>
              {off ? <span className="chip bad">Removed</span> : !p.agreed_at ? <span className="chip warn">Not joined yet</span> : <Stands status={m?.status} free={p.free} />}
            </div>
            <div className="small muted">
              {builds.length ? `Has ${builds.map((b) => b.name).join(', ')}` : 'Nothing shared with them yet'}
              {paidUp(m?.status) ? `. ${pounds(m!.monthly_pence)} a month${m!.ending ? `, stopping ${fmtDate(m!.period_end ?? undefined)}` : ''}` : ''}.
            </div>
            {pack && (
              <div className="small">
                <PackageIcon size={14} style={{ verticalAlign: -2 }} /> {pack.name}, {pounds(pack.monthly_pence)} a month{pack.status === 'offered' ? ' (offered, not taken yet)' : ''}
                {pack.next_test ? `. Next test ${fmtDate(pack.next_test)}` : ''}.
              </div>
            )}
            <div className="acts">
              {!off && <Terms free={p.free} status={m?.status} price={prices ? pounds(prices.customer) : ''} name={name} onChange={(free) => void doing({ do: 'free', id: p.id, free }, free ? `${name} can look at everything free.` : `${name} now has to pay.`)} />}
              {!off && (
                <button className="btn sm" onClick={() => onPack(p)}>
                  <PackageIcon size={15} /> {pack ? 'Their package' : 'Offer a package'}
                </button>
              )}
              {!off && <LinkButton p={p} free={p.free} onLink={onLink} />}
              {!off && <EditButton onClick={() => onEdit(p)} />}
              <button
                className={`btn sm ghost ${off ? '' : 'danger'}`}
                onClick={async () => {
                  if (off || (await confirmDialog(`Remove ${name}?`, 'They are signed out and cannot get back in, and their payments stop. You can let them back in later.', 'Remove'))) await doing({ do: off ? 'restore' : 'remove', id: p.id }, off ? `${name} can sign in again.` : `${name} has been removed.`)
                }}
              >
                {off ? 'Let back in' : 'Remove'}
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Jobs({ all, q, firm, onAll, mine }: { all: All; q: string; firm?: ID; onAll: () => void; mine?: ID }) {
  const [busy, setBusy] = useState<string>()
  const firms = useMemo(() => new Map(all.firms.map((f) => [f.id, f])), [all.firms])
  const list = all.jobs.filter((j) => (!firm || j.firm_id === firm) && has(q, j.meta.name, j.meta.siteAddress, j.meta.clientName, j.meta.ref, firms.get(j.firm_id)?.name))
  const [most, setMost] = useState(60)
  return (
    <div className="col gap12">
      {firm && (
        <div className="row wrap" style={{ gap: 8 }}>
          <span className="chip accent">{firms.get(firm)?.name || 'One company'}</span>
          <button className="btn sm" onClick={onAll}>
            Show everybody’s
          </button>
        </div>
      )}
      <p className="small muted">Open any of them to see all of it, prices as well. What you change is saved to the company whose job it is.</p>
      {!list.length && <Empty icon={<FileText size={28} />} title="No jobs here" />}
      {list.slice(0, most).map((j) => {
        const f = firms.get(j.firm_id)
        const key = `${j.firm_id}/${j.id}`
        return (
          <button
            key={key}
            className="card click row"
            style={{ textAlign: 'left', gap: 12 }}
            disabled={!!busy}
            data-job={j.id}
            onClick={() => {
              setBusy(key)
              void tryTo(() => openTheirs({ id: j.firm_id, name: f?.name || 'another company' }, j.id)).then(() => setBusy(undefined))
            }}
          >
            <span className="proj-ico">{j.meta.only ? <FileText size={18} /> : j.meta.kind === 'site' ? <Building2 size={18} /> : <HouseIcon size={18} />}</span>
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="bold ellipsis" style={{ display: 'block' }}>
                {j.meta.name || 'No name'}
              </span>
              <span className="tiny muted ellipsis" style={{ display: 'block' }}>
                {[j.firm_id === mine ? 'Yours' : f?.name, j.meta.siteAddress || j.meta.clientName, fmtDate(j.saved_at)].filter(Boolean).join(' · ')}
              </span>
            </span>
            <span className="tiny muted nowrap">{busy === key ? 'Opening…' : `${j.meta.counts?.certificates ?? 0} cert${j.meta.counts?.certificates === 1 ? '' : 's'}`}</span>
          </button>
        )
      })}
      {list.length > most && (
        <button className="btn" onClick={() => setMost(most + 100)}>
          Show more ({list.length - most} left)
        </button>
      )}
    </div>
  )
}

function Due({ pack, name, onDone }: { pack: Pack; name: string; onDone: (on: string) => void }) {
  const [on, setOn] = useState(today())
  const [open, setOpen] = useState(false)
  return (
    <div className="who-line" style={{ flexWrap: 'wrap' }}>
      <div className="grow" style={{ minWidth: 160 }}>
        <div className="bold">{name}</div>
        <div className="tiny muted">
          {pack.name}, due {fmtDate(pack.next_test ?? undefined)}
        </div>
      </div>
      {pack.next_test! < today() && <span className="chip bad">Overdue</span>}
      {open ? (
        <>
          <input className="input" style={{ width: 160 }} type="date" aria-label="The day it was tested" value={on} max={today()} onChange={(e) => setOn(e.target.value)} />
          <button className="btn sm primary" onClick={() => onDone(on)}>
            Save
          </button>
          <button className="btn sm" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </>
      ) : (
        <button className="btn sm" onClick={() => setOpen(true)}>
          It has been tested
        </button>
      )}
    </div>
  )
}

/** Let somebody in: as what, and whether they pay. */
function Add({ role: start, email: whose = '', onClose, onDone, onLink }: { role: 'engineer' | 'customer'; email?: string; onClose: () => void; onDone: () => Promise<void>; onLink: (to: LinkTo) => void }) {
  const prices = useAccount((s) => s.prices)
  const [role, setRole] = useState(start)
  const [free, setFree] = useState<boolean>()
  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [email, setEmail] = useState(whose)
  const [busy, setBusy] = useState(false)
  const price = prices ? pounds(role === 'engineer' ? prices.engineer_first : prices.customer) : ''
  const go = async () => {
    setBusy(true)
    const who = { do: 'invite', role, free: !!free, name, company, email }
    const ok = await tryTo(async () => onLink({ ...(await ask<Handed>('people', { ...who, link: true })), name, role, free: !!free, email: () => ask('people', who) }))
    setBusy(false)
    if (!ok) return
    onClose()
    await onDone()
  }
  return (
    <Modal
      title="Add someone"
      onClose={onClose}
      draft
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy || !email.trim() || free === undefined} onClick={() => void go()}>
            {busy ? 'One moment…' : 'Make their link'}
          </button>
        </>
      }
    >
      <div className="col gap12">
        <Seg
          value={role}
          onChange={setRole}
          options={[
            { value: 'engineer', label: 'An engineer' },
            { value: 'customer', label: 'A customer' },
          ]}
        />
        <Text label="Name" value={name} onChange={setName} />
        {role === 'engineer' && <Text label="Company" value={company} onChange={setCompany} />}
        <Field label="Email">
          <input type="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <div className="grid c2">
          <button className={`card click kind-card ${free === true ? 'sel' : ''}`} aria-pressed={free === true} onClick={() => setFree(true)}>
            <div className="bold">Free</div>
            <div className="small muted">They get everything, with nothing to pay.</div>
          </button>
          <button className={`card click kind-card ${free === false ? 'sel' : ''}`} aria-pressed={free === false} onClick={() => setFree(false)}>
            <div className="bold">They pay {price} a month</div>
            <div className="small muted">They are asked for a card when they open their link.</div>
          </button>
        </div>
        <p className="tiny faint">Next you get a link to send them, by text, WhatsApp or email. You can change free or paying at any time.</p>
      </div>
    </Modal>
  )
}

/** A price of their own, for one customer: regular testing, looking after the place, whatever is agreed. */
function PackSheet({ who, pack, onClose, onDone }: { who: Person; pack?: Pack; onClose: () => void; onDone: () => Promise<void> }) {
  const prices = useAccount((s) => s.prices)
  const [name, setName] = useState(pack?.name ?? 'Testing every 5 years')
  const [covers, setCovers] = useState(pack?.covers ?? '')
  const [price, setPrice] = useState<number | undefined>(undefined)
  const [includes, setIncludes] = useState(true)
  const [years, setYears] = useState<number | undefined>(pack ? (pack.test_every_months ? pack.test_every_months / 12 : undefined) : 5)
  const [next, setNext] = useState(pack?.next_test ?? '')
  const [busy, setBusy] = useState(false)
  const person = who.name || who.email
  const run = async (body: Record<string, unknown>, done: string) => {
    setBusy(true)
    const ok = await tryTo(() => ask('people', body), done)
    setBusy(false)
    if (!ok) return
    onClose()
    await onDone()
  }
  if (pack)
    return (
      <Modal
        title={`${person}’s package`}
        onClose={onClose}
        draft
        footer={
          <>
          <button
            className="btn danger"
            disabled={busy}
            onClick={async () => (await confirmDialog('End this package?', pack.status === 'active' ? `They stop paying ${pounds(pack.monthly_pence)} a month for it.${pack.includes_membership ? ' Their membership was part of it, so that stops too: they are asked if they want to pay the usual price, unless you let them in free.' : ''}` : 'It is no longer offered to them.', 'End it')) && void run({ do: 'end-package', id: pack.id }, 'The package has ended.')}
          >
            End it
          </button>
          <button className="btn primary" disabled={busy || !name.trim()} onClick={() => void run({ do: 'edit-package', id: pack.id, name, covers, months: years ? Math.round(years * 12) : undefined, next }, 'Changed.')}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          </>
        }
      >
        <div className="col gap12">
          <div className="price-big">
            {pounds(pack.monthly_pence)} <small>a month{pack.includes_membership ? ', with their membership in it' : ', on top of their membership'}</small>
          </div>
          <p className="small muted">{pack.status === 'offered' ? 'Waiting for them to take it: it shows on their Account page.' : 'They have taken it.'}</p>
          <Text label="What it is called" value={name} onChange={setName} />
          <Text label="What it covers" area rows={3} value={covers} onChange={setCovers} />
          <div className="grid c2">
            <Num label="Test every" unit="years" value={years} min={0} onChange={setYears} />
            <Field label="Next test due">
              <input type="date" value={next} onChange={(e) => setNext(e.target.value)} />
            </Field>
          </div>
          <p className="tiny faint">To change the price, end this one and offer another: they have to say yes to what they pay.</p>
        </div>
      </Modal>
    )
  return (
    <Modal
      title={`A package for ${person}`}
      onClose={onClose}
      draft
      footer={
        <button
          className="btn primary"
          disabled={busy || !price || !name.trim()}
          onClick={() => void run({ do: 'package', email: who.email, name, covers, pence: Math.round((price ?? 0) * 100), includes, months: years ? Math.round(years * 12) : undefined, next }, 'Offered. It shows on their Account page for them to take.')}
        >
          {busy ? 'Saving…' : 'Offer it to them'}
        </button>
      }
    >
      <div className="col gap12">
        <Text label="What it is called" value={name} onChange={setName} />
        <Text label="What it covers" area rows={3} value={covers} onChange={setCovers} />
        <div className="grid c2">
          <Num label="Price a month" unit="£" value={price} min={1} onChange={setPrice} />
          <Num label="Test every" unit="years" value={years} min={0} onChange={setYears} />
        </div>
        <Field label="Next test due">
          <input type="date" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Toggle label={`Their usual ${prices ? `${pounds(prices.customer)} a month` : 'membership'} is included in this price`} checked={includes} onChange={setIncludes} />
      </div>
    </Modal>
  )
}

const PRICES: { k: keyof Prices; label: string; unit: string }[] = [
  { k: 'engineer_first', label: 'First engineer in a company, a month', unit: '£' },
  { k: 'engineer_extra', label: 'Each other engineer, a month', unit: '£' },
  { k: 'customer', label: 'Customer, a month', unit: '£' },
  { k: 'request', label: 'Each request to add work by others', unit: '£' },
]

function PriceList() {
  const prices = useAccount((s) => s.prices)
  const [now, setNow] = useState<Prices | undefined>(prices)
  useEffect(() => setNow(prices), [prices])
  if (!now || !prices) return <div className="muted">Loading…</div>
  const moved = JSON.stringify(now) !== JSON.stringify(prices)
  const save = () =>
    tryTo(async () => {
      const { engineer_first, engineer_extra, customer, request, trial_days } = now
      const { data, error } = await db.from('prices').update({ engineer_first, engineer_extra, customer, request, trial_days }).eq('only_row', true).select('*').single()
      if (error) throw new Error(error.message)
      useAccount.setState({ prices: data as Prices })
    }, 'The new prices are set.')
  return (
    <div className="card col gap12">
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
