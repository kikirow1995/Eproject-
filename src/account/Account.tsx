import { CloudOff, CreditCard, HardHat, KeyRound, LogOut, RefreshCw, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from '../model/store'
import { confirmDialog, fmtDate, Modal, Text } from '../ui/kit'
import { ask, check, db, leave, sorry } from './api'
import { PackOffer, PayButton, usePack } from './Paywall'
import { Password } from './SignIn'
import { type Handed, type LinkTo, SendLink } from './SendLink'
import { paidUp, pounds, type Standing, useAccount } from './state'
import { syncNow, unsentIds } from './sync'
import { Terms } from './Terms'

const say = (text: string, ms?: number) => useStore.getState().toast(text, ms)
/** Do something, and say so if it did not work. */
export const tryTo = async (fn: () => Promise<unknown>, done?: string): Promise<boolean> => {
  try {
    await fn()
    if (done) say(done)
    return true
  } catch (e) {
    say(sorry(e), 8000)
    return false
  }
}

const STANDS: Record<string, [string, string]> = {
  active: ['ok', 'Paid up'],
  trialing: ['ok', 'Free trial'],
  past_due: ['warn', 'Card refused'],
  canceled: ['bad', 'Stopped'],
  unpaid: ['bad', 'Not paid'],
}
export function Stands({ status, free }: { status?: string; free?: boolean }) {
  const [tone, word] = free ? ['accent', 'Free'] : (STANDS[status ?? ''] ?? ['', 'Not paying'])
  return <span className={`chip ${tone}`}>{word}</span>
}

export function AccountScreen() {
  const me = useAccount((s) => s.me)
  const [terms, setTerms] = useState(false)
  if (!me) return null
  return (
    <>
      <div className="topbar">
        <div className="title grow">Account</div>
      </div>
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 760 }}>
          <Money me={me} />
          {me.firm?.owner && <Team me={me} />}
          <You me={me} />
          <InStep />
          <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setTerms(true)}>
            Terms and privacy
          </button>
        </div>
      </div>
      {terms && <Terms onClose={() => setTerms(false)} />}
    </>
  )
}

/** What they pay, or that they do not. */
function Money({ me }: { me: Standing }) {
  const prices = useAccount((s) => s.prices)
  const pack = usePack()
  const m = me.membership
  const running = paidUp(m?.status)
  const title = <div className="section-title">Membership</div>
  if (me.role === 'creator')
    return (
      <div className="card col gap8">
        {title}
        <div className="row" style={{ gap: 8 }}>
          <span className="chip accent">Creator</span>
          <span>You have everything, and nothing to pay.</span>
        </div>
      </div>
    )
  if (me.role === 'engineer' && !me.firm?.owner)
    return (
      <div className="card col gap8">
        {title}
        <p>
          You are with {me.firm?.name || 'your company'}, and whoever set up its account pays for you.{!me.may && ' It is not paid up just now, so you can look at everything and print it, but not change it.'}
        </p>
      </div>
    )
  return (
    <div className="card col gap12">
      <div className="row between">
        {title}
        <Stands status={m?.status} free={me.free} />
      </div>
      {me.free && !running && <p>You have been let in free. There is nothing to pay.</p>}
      {running && m && (
        <>
          <div className="price-big">
            {pounds(m.monthly)} <small>a month{me.role === 'engineer' && m.seats > 1 ? ` for ${m.seats} engineers` : ''}</small>
          </div>
          <p className="small muted">
            {m.status === 'past_due' ? 'Your last payment did not go through. Change your card before it is tried again, or your membership will stop.' : m.ending ? `It stops on ${fmtDate(m.until ?? undefined)}, and nothing more will be taken.` : `The next payment is on ${fmtDate(m.until ?? undefined)}.`}
          </p>
        </>
      )}
      {!me.free && !running && (
        <>
          <div className="price-big">
            {prices ? pounds(me.role === 'engineer' ? prices.engineer_first : prices.customer) : '…'} <small>a month</small>
          </div>
          <p className="small muted">
            {me.role === 'engineer'
              ? `Unlimited jobs and certificates, with your own badge on them.${prices ? ` Each other engineer in your company is ${pounds(prices.engineer_extra)} a month.` : ''} Until you start, you can look at and print anything you have, but not add to it.`
              : 'Look round your builds, and see your certificates.'}
            {me.role === 'engineer' && !m && prices?.trial_days ? ` The first ${prices.trial_days} days are free.` : ''}
          </p>
          <PayButton body={{ do: 'start' }}>{m && m.status !== 'none' ? 'Start it again' : 'Start your membership'}</PayButton>
        </>
      )}
      {m && m.status !== 'none' && (
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => void tryTo(async () => location.assign((await ask('billing', { do: 'portal' })).url!))}>
          <CreditCard size={16} /> Card, receipts{running && !m.ending ? ' and stopping' : ''}
        </button>
      )}
      {pack && <PackOffer pack={pack} />}
    </div>
  )
}

interface Mate {
  id: string
  name: string
  email: string
  status: string
  agreed_at: string | null
}

/** The other engineers in the company. */
function Team({ me }: { me: Standing }) {
  const prices = useAccount((s) => s.prices)
  const [list, setList] = useState<Mate[]>()
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const load = () =>
    void db
      .from('profiles')
      .select('id,name,email,status,agreed_at')
      .eq('firm_id', me.firm!.id)
      .order('created_at')
      .then(({ data }) => setList((data as Mate[] | null) ?? undefined))
  useEffect(load, [me.firm])
  // the creator can always hand somebody a link, whether or not emails have been set up
  const byHand = me.role === 'creator'
  const [link, setLink] = useState<LinkTo>()
  const cost = me.free || !prices ? '' : `${pounds(prices.engineer_extra)} a month is added to what you pay. `
  const set = async (x: Mate, on: boolean) => {
    if (on && cost && !(await confirmDialog(`Let ${x.name || x.email} back in?`, cost, 'Let them in', false))) return
    if (!on && !(await confirmDialog(`Take ${x.name || x.email} off?`, 'They are signed out, and can no longer see your jobs. Everything they made stays with your company.', 'Take them off'))) return
    await tryTo(() => ask('billing', { do: 'engineer', id: x.id, on }))
    await check()
    load()
  }
  return (
    <div className="card who">
      <div className="row between">
        <div className="section-title">Engineers at {me.firm?.name || 'your company'}</div>
        {me.may && (
          <button className="btn sm" onClick={() => setAdding(true)} data-tour="add-engineer">
            <UserPlus size={15} /> Add
          </button>
        )}
      </div>
      <p className="small muted">You all work on the same jobs, under the same badge. The badge and company details are the ones in your Settings.</p>
      {list?.map((x) => (
        <div key={x.id} className="who-line">
          <HardHat size={17} color="var(--muted)" />
          <div className="grow">
            <div className="bold ellipsis">
              {x.name || x.email}
              {x.id === me.id ? ' (you)' : ''}
            </div>
            <div className="tiny muted ellipsis">{x.email}</div>
          </div>
          {x.status === 'removed' ? <span className="chip bad">Off</span> : !x.agreed_at && <span className="chip warn">Not joined yet</span>}
          {byHand && x.id !== me.id && x.status !== 'removed' && (
            <button className="btn sm" onClick={() => void tryTo(async () => setLink({ ...(await ask<Handed>('people', { do: 'link', id: x.id })), name: x.name, role: 'engineer', free: true }))}>
              {x.agreed_at ? 'New password' : 'Send their link'}
            </button>
          )}
          {x.id !== me.id && (
            <button className="btn sm" onClick={() => void set(x, x.status === 'removed')}>
              {x.status === 'removed' ? 'Let back in' : 'Take off'}
            </button>
          )}
        </div>
      ))}
      {adding && (
        <Modal
          title="Add an engineer"
          onClose={() => setAdding(false)}
          draft
          footer={
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => {
                setBusy(true)
                const who = { do: 'add-engineer', email, name }
                const add = byHand ? async () => setLink({ ...(await ask<Handed>('billing', { ...who, link: true })), name, role: 'engineer', free: true, email: () => ask('billing', who) }) : () => ask('billing', who)
                void tryTo(add, byHand ? undefined : `An email is on its way to ${email.trim()}.`).then(async (ok) => {
                  setBusy(false)
                  if (!ok) return
                  setAdding(false)
                  setName('')
                  setEmail('')
                  await check()
                  load()
                })
              }}
            >
              {busy ? 'One moment…' : byHand ? 'Make their link' : 'Ask them to join'}
            </button>
          }
        >
          <div className="col gap12">
            <Text label="Name" value={name} onChange={setName} />
            <Text label="Email" value={email} onChange={setEmail} />
            <p className="small muted">
              {cost}
              {byHand ? 'You get a link to send them, by text, WhatsApp or email. They choose a password' : 'They get an email with a link to choose a password'}, and then see all of your company’s jobs.
            </p>
          </div>
        </Modal>
      )}
      {link && <SendLink to={link} onClose={() => setLink(undefined)} />}
    </div>
  )
}

function You({ me }: { me: Standing }) {
  const [name, setName] = useState(me.name)
  const [phone, setPhone] = useState(me.phone)
  const [changing, setChanging] = useState(false)
  const [password, setPassword] = useState('')
  const save = async () => {
    if (name === me.name && phone === me.phone) return
    await tryTo(async () => {
      const { error } = await db.from('profiles').update({ name: name.trim(), phone: phone.trim() }).eq('id', me.id)
      if (error) throw new Error(error.message)
      await check()
    })
  }
  const out = async () => {
    await syncNow()
    const n = me.role === 'customer' ? 0 : (await unsentIds()).length
    if (n && !(await confirmDialog('Sign out?', `${n === 1 ? 'One job here has' : `${n} jobs here have`} not been saved to your account yet, as there is no connection or no membership. ${n === 1 ? 'It stays' : 'They stay'} on this device, and ${n === 1 ? 'goes' : 'go'} up when you next sign in on it.`, 'Sign out', false))) return
    await leave()
  }
  return (
    <div className="card col gap12">
      <div className="section-title">You</div>
      <div className="grid c2" onBlur={() => void save()}>
        <Text label="Name" value={name} onChange={setName} />
        <Text label="Phone" value={phone} onChange={setPhone} />
      </div>
      <div className="small muted">Signed in as {me.email}</div>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn" onClick={() => setChanging(true)}>
          <KeyRound size={16} /> Change password
        </button>
        <button className="btn" onClick={() => void out()} data-tour="sign-out">
          <LogOut size={16} /> Sign out
        </button>
      </div>
      {changing && (
        <Modal
          title="Change your password"
          onClose={() => setChanging(false)}
          footer={
            <button
              className="btn primary"
              onClick={() =>
                void tryTo(async () => {
                  if (password.length < 8) throw new Error('Choose a longer password: at least 8 characters.')
                  const { error } = await db.auth.updateUser({ password })
                  if (error) throw error
                }, 'Your password has been changed.').then((ok) => ok && (setChanging(false), setPassword('')))
              }
            >
              Change it
            </button>
          }
        >
          <Password label="New password" value={password} onChange={setPassword} />
        </Modal>
      )}
    </div>
  )
}

/** Whether what is here is in the account too. */
function InStep() {
  const { sync, offline, synced, me, stuck } = useAccount()
  const customer = me?.role === 'customer'
  const held = !offline && sync === 'waiting' && stuck?.map((x, i) => (i ? x : x[0].toUpperCase() + x.slice(1)))
  return (
    <div className="card row" style={{ gap: 12 }}>
      {offline || sync === 'waiting' ? <CloudOff size={20} color="var(--warn)" /> : <RefreshCw size={20} color="var(--ok)" />}
      <div className="grow small">
        {held
          ? `${held.slice(0, 3).join(', ')}${held.length > 3 ? ` and ${held.length - 3} more` : ''} could not be brought up to date with your account, though everything else has been. ${customer ? '' : 'Your work is safe on this device. '}It is tried again every minute. If it goes on, tell us on the Feedback page.`
          : offline || sync === 'waiting'
            ? `No connection to your account just now. ${customer ? 'You can carry on looking at the builds already on this device.' : 'Carry on: your work is saved on this device, and goes up when there is one.'}`
            : sync === 'busy'
              ? 'Bringing everything up to date…'
              : customer
                ? 'Your builds are up to date.'
                : `Everything here is in your account, and on every device you sign in on${synced ? '' : ', once it has been checked'}.`}
      </div>
      <button className="btn sm" disabled={sync === 'busy'} onClick={() => void syncNow()}>
        Check now
      </button>
    </div>
  )
}
