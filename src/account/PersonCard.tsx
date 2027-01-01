// Everything about one customer, or one company of engineers, on a card of its own: how to reach them, what they have,
// what they pay, and everything that can be done for them.

import { FileText, HardHat, KeyRound, Link as LinkIcon, Package as PackageIcon, Pencil, Plus, ReceiptText, Send, UserX } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { JobPick } from '../certs/JobPick'
import { NewJob } from '../features/NewJob'
import { NewPaper } from '../features/Papers'
import { Reach } from '../features/Who'
import '../features/work.css'
import { clientNamed, clientsOf } from '../model/party'
import { localToday } from '../model/progress'
import { useStore } from '../model/store'
import type { ID, Party } from '../model/types'
import { Some } from '../ui/Arrange'
import { JobMark } from '../ui/Kind'
import { confirmDialog, Field, fmtDate, Modal } from '../ui/kit'
import { Stands, tryTo } from './Account'
import './account.css'
import { ChangePerson, PaysOrFree } from './LetIn'
import { PackSheet } from './PackSheet'
import { inForce, isLate, isNewTest, lastTest, nextTest, type Pack, type Test, tested, theySee, wentOut } from './packs'
import { type All, type Firm, isOff, jobsOf, type Job, type Member, type Person } from './people'
import { cardEnds, cardLeft, cardName } from './card'
import { paidUp, pounds, useAccount } from './state'
import { linkFor, sayTo } from './words'

/** Do one of the creator's things, say so, and look again. */
export type Doing = (body: Record<string, unknown>, done: string) => Promise<void>
interface Card {
  all: All
  doing: Doing
  again: () => Promise<void>
  onJob: (j: Pick<Job, 'id' | 'firm_id'>) => void
  onClose: () => void
}

const Part = ({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) => (
  <section className="col gap8">
    <div className="row between" style={{ minHeight: 28 }}>
      <h3 className="section-title" style={{ margin: 0 }}>
        {title}
      </h3>
      {side}
    </div>
    {children}
  </section>
)

/** To join with, or once they have, to choose a new password. */
function LinkButton({ p, free, primary }: { p: Person; free: boolean; primary?: boolean }) {
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    await tryTo(async () => sayTo(await linkFor({ id: p.id, email: p.email, name: p.name, role: p.role === 'engineer' ? 'engineer' : 'customer', free })))
    setBusy(false)
  }
  return (
    <button className={`btn sm ${primary ? 'primary' : ''}`} disabled={busy} onClick={() => void go()}>
      {p.agreed_at ? <KeyRound size={15} /> : <LinkIcon size={15} />} {p.agreed_at ? 'New password' : 'Send their link'}
    </button>
  )
}

/** What they pay by, and whether it will go on working. */
const PaysWith = ({ m }: { m?: Member }) =>
  m?.card ? <p className={cardLeft(m.card) < 2 ? 'small warn-text' : 'small muted'}>{`Pays by ${cardName(m.card)}, ${cardLeft(m.card) < 1 ? 'which has run out' : `which expires ${cardEnds(m.card)}`}.`}</p> : paidUp(m?.status) && m?.card === null ? <p className="small muted">The card they pay by is not known yet. It is looked for the next time they open their Account page.</p> : null

const howLong = (m: { monthly_pence: number; ending: boolean; period_end: string | null }) => `${pounds(m.monthly_pence)} a month${m.ending ? `, stopping ${fmtDate(m.period_end ?? undefined)}` : ''}`

export function CustomerCard({ p, all, doing, again, onJob, onSend, onClose }: Card & { p: Person; /** One of the jobs on this device, to be sent to them. */ onSend: (id: ID) => void }) {
  const mine = useAccount((s) => s.me?.firm?.id)
  const index = useStore((s) => s.index)
  const [up, setUp] = useState<'change' | 'pack' | 'job' | 'quote' | 'send'>()
  const name = p.name || p.email
  const m = all.paying.find((x) => x.customer_id === p.id)
  const pack = all.packs.find((x) => x.customer_email === p.email)
  const builds = jobsOf(all, p.email)
  // a package to be offered begins as the usual one, the wiring every five years
  const last = lastTest(builds.map((b) => b.job), pack ? pack.test_every_months : 60)
  // what they have of each place: what has gone out since is not on their copy
  const theirs = builds.flatMap(({ job, copy }) => (copy ? [inForce(job.meta).filter((c) => wentOut(c) <= copy.shared_at)] : []))
  const off = p.status === 'removed'
  // as the jobs here have them, which may be more than they have put in themselves
  const known = clientNamed(clientsOf(index), p.name)
  // what is on an example is made up, and is sent to nobody
  const ours = index.filter((x) => !x.sharedBy && !x.example)
  const here = (j: Job) => (j.firm_id === mine ? ours.find((x) => (x.from?.id ?? x.id) === j.id) : undefined)
  const who: Party = { name: p.name, email: p.email, phone: p.phone || known?.phone || '', address: known?.address ?? '', postcode: known?.postcode ?? '' }
  if (up === 'job') return <NewJob who={who} onClose={() => setUp(undefined)} />
  if (up === 'quote') return <NewPaper kind="quote" who={who} onClose={() => setUp(undefined)} />
  if (up === 'send')
    return (
      <Modal title={`Which build for ${name}?`} onClose={() => setUp(undefined)}>
        <JobPick jobs={ours.filter((x) => !builds.some((b) => b.copy && here(b.job) === x))} onPick={(x) => onSend(x.id)} />
      </Modal>
    )
  return (
    <Modal title={name} onClose={onClose} wide>
      <div className="col gap16" data-person={p.id}>
        <div className="col gap8">
          <div className="row wrap" style={{ gap: 8 }}>
            {off ? <span className="chip bad">Removed</span> : !p.agreed_at ? <span className="chip warn">Not joined yet</span> : <Stands status={m?.status} free={p.free} />}
            <span className="small muted">{[p.name && p.email, who.phone].filter(Boolean).join(' · ')}</span>
          </div>
          <Reach phone={who.phone} email={p.email} name={p.name} />
          {!off && (
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn" onClick={() => setUp('job')}>
                <Plus size={16} /> New build for them
              </button>
              <button className="btn" onClick={() => setUp('quote')}>
                <ReceiptText size={16} /> New quote
              </button>
              {!p.agreed_at && <LinkButton p={p} free={p.free} primary />}
            </div>
          )}
        </div>
        <Part
          title="Builds"
          side={
            !off && (
              <button className="btn sm" onClick={() => setUp('send')}>
                <Send size={15} /> Send a build
              </button>
            )
          }
        >
          {builds.length ? (
            <div className="pick-jobs">
              <Some rows={builds} first={6}>
                {(rows) =>
                  rows.map(({ job, copy }) => {
                    const local = copy || off ? undefined : here(job)
                    return (
                      <div key={`${job.firm_id}/${job.id}`} className="pick-line">
                        <button className="pick-job" onClick={() => onJob(job)} data-job={job.id}>
                          <JobMark m={job.meta} />
                          <span className="paper-words">
                            <span className="bold two-lines">{job.meta.name || 'No name'}</span>
                            <span className="tiny muted two-lines">
                              {[job.firm_id !== mine && all.firms.find((f) => f.id === job.firm_id)?.name, copy ? `They have it as it was on ${fmtDate(copy.shared_at)}` : 'Not sent to them'].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                        </button>
                        {local && (
                          <button className="btn sm" onClick={() => onSend(local.id)}>
                            Send it
                          </button>
                        )}
                      </div>
                    )
                  })
                }
              </Some>
            </div>
          ) : (
            <p className="small muted">They have nothing to look round yet.</p>
          )}
        </Part>
        {!off && (
          <Part
            title="Package"
            side={
              <button className="btn sm" onClick={() => setUp('pack')} data-tour="their-package">
                <PackageIcon size={15} /> {pack ? 'Change it' : 'Offer one'}
              </button>
            }
          >
            {pack ? (
              <>
                <p className="small">
                  <b>{pack.name}</b>, {pounds(pack.monthly_pence)} a month{pack.status === 'offered' ? '. Offered, and not taken yet' : ''}.{pack.next_test && ` Next test ${isLate(pack) ? 'was due' : 'due'} ${fmtDate(pack.next_test)}.`}
                </p>
                {pack.next_test && <Tested pack={pack} onDone={(next) => tested(pack, next, name, again)} last={isNewTest(pack, last) ? last : undefined} sees={(next) => theySee(pack, next, theirs)} />}
              </>
            ) : (
              <p className="small muted">A price of their own, for regular testing or whatever you agree.</p>
            )}
          </Part>
        )}
        {!off && (
          <Part title="What they pay">
            <PaysOrFree free={p.free} status={m?.status} role="customer" name={name} onChange={(free) => void doing({ do: 'free', id: p.id, free }, free ? `${name} can look at everything free.` : `${name} is asked to pay.`)} />
            {paidUp(m?.status) && <p className="small muted">{howLong(m!)}.</p>}
            <PaysWith m={m} />
          </Part>
        )}
        <div className="row wrap" style={{ gap: 8 }}>
          {!off && p.agreed_at && <LinkButton p={p} free={p.free} />}
          {!off && (
            <button className="btn sm" onClick={() => setUp('change')}>
              <Pencil size={15} /> Change details
            </button>
          )}
          <Out off={off} name={name} text="They can no longer open EProject, and their payments stop. If they have Certiphase as well, they keep that: it has a switch of its own under Access. You can let them back in later." onDo={() => doing({ do: 'access', id: p.id, eproject: off }, off ? 'They can sign in again.' : 'They have been removed.')} />
        </div>
      </div>
      {up === 'change' && <ChangePerson who={p} onClose={() => setUp(undefined)} onDone={again} />}
      {up === 'pack' && <PackSheet who={p} pack={pack} last={last} onClose={() => setUp(undefined)} onDone={again} />}
    </Modal>
  )
}

/** Their place has been tested, so when is the next? The day of it is on the certificate, where there is one. */
function Tested({ pack, last, onDone, sees }: { pack: Pack; last?: Test; onDone: (next: string) => Promise<void>; /** What is said of what they see, once the next one is due on that day. */ sees: (next: string) => string }) {
  const [on, setOn] = useState(() => last?.on ?? localToday())
  const [picked, setNext] = useState<string>()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  // until another day is put in, it goes by the one it was tested on
  const next = picked ?? (on ? nextTest(pack, on, on === last?.on ? last.due : undefined) : '')
  const go = async () => {
    setBusy(true)
    await tryTo(() => onDone(next))
    setBusy(false)
    setOpen(false)
  }
  if (last && !open)
    return (
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn sm primary" disabled={busy} onClick={() => void go()}>
          It was tested on {fmtDate(last.on)}
        </button>
        <button className="btn sm ghost" onClick={() => setOpen(true)}>
          Another day
        </button>
      </div>
    )
  if (!open)
    return (
      <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}>
        It has been tested
      </button>
    )
  return (
    <div className="col gap8">
      <div className="grid c2">
        <Field label="The day it was tested">
          <input className="input" type="date" value={on} max={localToday()} onChange={(e) => setOn(e.target.value)} />
        </Field>
        <Field label="Next one due">
          <input className="input" type="date" value={next} min={on} onChange={(e) => setNext(e.target.value)} />
        </Field>
      </div>
      <p className="small muted">{sees(next)}</p>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn sm primary" disabled={busy || (!on && !next)} onClick={() => void go()}>
          Save
        </button>
        <button className="btn sm" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  )
}

const Out = ({ off, name, text, onDo }: { off: boolean; name: string; text: string; onDo: () => Promise<void> }) => (
  <button className={`btn sm ghost ${off ? '' : 'danger'}`} onClick={async () => (off || (await confirmDialog(`Remove ${name}?`, text, 'Remove'))) && void onDo()}>
    {!off && <UserX size={15} />} {off ? 'Let back in' : 'Remove'}
  </button>
)

export function CompanyCard({ f, all, doing, again, onJobs, onClose }: Omit<Card, 'onJob'> & { f: Firm; onJobs: () => void }) {
  const [change, setChange] = useState<Person>()
  const team = all.people.filter((p) => p.firm_id === f.id)
  const owner = all.people.find((p) => p.id === f.owner_id)
  const m = all.paying.find((x) => x.firm_id === f.id)
  const jobs = all.jobs.filter((j) => j.firm_id === f.id).length
  const off = isOff(owner)
  const name = f.name || owner?.name || owner?.email || 'This company'
  const others = team.filter((p) => p.id !== f.owner_id)
  return (
    <Modal title={name} onClose={onClose} wide>
      <div className="col gap16" data-firm={f.id}>
        <div className="col gap8">
          <div className="row wrap" style={{ gap: 8 }}>
            {off ? <span className="chip bad">Removed</span> : !owner?.agreed_at ? <span className="chip warn">Not joined yet</span> : <Stands status={m?.status} free={f.free} />}
            <span className="small muted">{[owner?.name !== name && owner?.name, owner?.email !== name && owner?.email, owner?.phone].filter(Boolean).join(' · ')}</span>
          </div>
          <Reach phone={owner?.phone} email={owner?.email} />
          {(jobs > 0 || (!off && owner && !owner.agreed_at)) && (
            <div className="row wrap" style={{ gap: 8 }}>
              {jobs > 0 && (
                <button className="btn" onClick={onJobs}>
                  <FileText size={16} /> Their {jobs === 1 ? 'build' : `${jobs} builds`}
                </button>
              )}
              {!off && owner && !owner.agreed_at && <LinkButton p={owner} free={f.free} primary />}
            </div>
          )}
        </div>
        {!off && (
          <Part title="What they pay">
            <PaysOrFree free={f.free} status={m?.status} role="engineer" name={name} onChange={(free) => void doing({ do: 'free', firm: f.id, free }, free ? `${name} now has everything free.` : `${name} is asked to pay.`)} />
            {paidUp(m?.status) && !f.free && <p className="small muted">{howLong(m!)}.</p>}
            <PaysWith m={m} />
          </Part>
        )}
        {others.length > 0 && (
          <Part title="The other engineers">
            <div className="col gap8">
              {others.map((p) => (
                <div key={p.id} className="who-line has-it">
                  <HardHat size={16} color="var(--muted)" />
                  <div className="grow">
                    <div className="row wrap" style={{ gap: 6 }}>
                      <span className="two-lines">{p.name || p.email}</span>
                      {p.status === 'removed' ? <span className="chip bad">Removed</span> : !p.agreed_at && <span className="chip warn">Not joined yet</span>}
                    </div>
                    {p.name && <div className="tiny muted two-lines">{p.email}</div>}
                  </div>
                  {!off && (
                    <div className="acts">
                      {p.status !== 'removed' && <LinkButton p={p} free />}
                      {p.status !== 'removed' && (
                        <button className="btn sm" onClick={() => setChange(p)}>
                          <Pencil size={15} /> Change
                        </button>
                      )}
                      <Out off={p.status === 'removed'} name={p.name || p.email} text="They can no longer open EProject or see the company’s builds. Everything they made stays with the company. You can let them back in later." onDo={() => doing({ do: 'access', id: p.id, eproject: p.status === 'removed' }, p.status === 'removed' ? 'They can sign in again.' : 'They have been removed.')} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Part>
        )}
        <div className="row wrap" style={{ gap: 8 }}>
          {!off && owner?.agreed_at && <LinkButton p={owner} free={f.free} />}
          {!off && owner && (
            <button className="btn sm" onClick={() => setChange(owner)}>
              <Pencil size={15} /> Change details
            </button>
          )}
          <Out
            off={off}
            name={name}
            text="Everyone in the company is signed out and cannot get back in, and their payments stop. Their builds are kept, and you can still open them. You can let them back in later."
            onDo={() => doing({ do: off ? 'restore' : 'remove', firm: f.id }, off ? 'They can sign in again, and so can everybody who was signed out with them.' : 'They have been removed.')}
          />
        </div>
        <p className="tiny faint">Here since {fmtDate(f.created_at)}{jobs ? '' : ', with no builds yet'}.</p>
      </div>
      {change && <ChangePerson who={change} firm={change.id === f.owner_id ? f : undefined} onClose={() => setChange(undefined)} onDone={again} />}
    </Modal>
  )
}
