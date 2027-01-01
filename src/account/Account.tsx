import { CloudOff, CreditCard, HardHat, KeyRound, LogOut, Mail, ReceiptText, RefreshCw, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { uid } from '../model/ops'
import { useStore } from '../model/store'
import { confirmDialog, fmtDate, Modal, Text, Toggle } from '../ui/kit'
import { AiMine } from './AiMine'
import { ask, check, db, here, leave, sorry, toPay } from './api'
import { goodEmail, tidy } from './contacts'
import { usePack } from './packs'
import { PackOffer, PayButton } from './Paywall'
import { Password } from './SignIn'
import type { Handed } from './SendLink'
import { cardEnds, cardLeft, cardName } from './card'
import { paidUp, pounds, type Standing, useAccount } from './state'
import { linkFor, sayTo } from './words'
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
          <AiMine />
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
            {m.status === 'past_due' ? 'Your last payment did not go through. Change your card before it is tried again, or your membership will stop.' : m.ending ? `It stops on ${fmtDate(m.until ?? undefined)}, and nothing more will be taken.` : m.until ? `The next payment is on ${fmtDate(m.until)}.` : 'It is taken every month.'}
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
              ? `Unlimited builds and certificates, with your own badge on them.${prices ? ` Each other engineer in your company is ${pounds(prices.engineer_extra)} a month.` : ''} Until you start, you can look at and print anything you have, but not add to it.`
              : 'Look round your builds, and see your certificates.'}
            {me.role === 'engineer' && !m && prices?.trial_days ? ` The first ${prices.trial_days} days are free.` : ''}
          </p>
          <PayButton body={{ do: 'start' }}>{m && m.status !== 'none' ? 'Start it again' : 'Start your membership'}</PayButton>
        </>
      )}
      <PaysBy me={me} />
      {m && m.status !== 'none' && (
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => void tryTo(async () => location.assign((await ask('billing', { do: 'portal' })).url!))}>
          <ReceiptText size={16} /> {running && !m.ending ? 'Receipts, and stopping' : 'Receipts'}
        </button>
      )}
      {pack && <PackOffer pack={pack} />}
    </div>
  )
}

/** The card that pays: for the membership, for the AI, and for anything else here. Only its last four numbers are known here, and the card company has the rest. */
function PaysBy({ me }: { me: Standing }) {
  const m = me.membership
  const card = m?.card
  const [busy, setBusy] = useState(false)
  // they paid before there was this: what it was with is asked for, once
  const unknown = !!m && m.status !== 'none' && card === null
  useEffect(() => {
    if (unknown)
      void ask('billing', { do: 'look' })
        .then(check)
        .catch(() => {})
  }, [unknown])
  // let in free, and with nothing that a card would pay for
  if (!card && ((me.free && !paidUp(m?.status)) || (m && m.card === undefined))) return null
  const act = (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    void tryTo(fn, done).finally(() => setBusy(false))
  }
  const left = card ? cardLeft(card) : 12
  const give = () => act(() => toPay({ do: 'card' }))
  return (
    <div className="pays-by" data-tour="pays-by">
      <CreditCard size={20} color={card ? 'var(--ok)' : 'var(--muted)'} />
      <div className="grow">
        <div className="bold">{card ? cardName(card) : 'No card yet'}</div>
        <div className={left < 2 ? 'small warn-text' : 'small muted'}>
          {!card ? 'One card pays for your membership and anything else here.' : left < 1 ? `It ran out at the end of ${cardEnds(card)}. Put another in its place.` : left < 2 ? `It runs out at the end of this month, ${cardEnds(card)}.` : `Expires ${cardEnds(card)}. It pays for everything here.`}
        </div>
      </div>
      <div className="acts">
        <button className={`btn sm ${card && left > 1 ? '' : 'primary'}`} disabled={busy} onClick={give}>
          {card ? 'Change it' : 'Add a card'}
        </button>
        {card && (!paidUp(m?.status) || m?.ending) && (
          <button
            className="btn sm ghost"
            disabled={busy}
            onClick={async () => {
              if (await confirmDialog(`Remove ${cardName(card)}?`, 'Nothing more can be taken from it, so the AI stops if you pay for that. You can add a card again at any time.', 'Remove it'))
                act(async () => {
                  await ask('billing', { do: 'no-card' })
                  await check()
                }, 'Your card has been removed.')
            }}
          >
            Remove
          </button>
        )}
      </div>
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

/** Put somebody in the list of the engineers whose names and signatures go on certificates, unless they are in it. */
export function signs(name: string): void {
  const n = name.trim()
  const { settings, setSettings } = useStore.getState()
  if (n && !settings.engineers.some((e) => e.name.trim().toLowerCase() === n.toLowerCase())) setSettings((d) => void d.engineers.push({ id: uid(), name: n, position: 'Electrician', signature: '' }))
}

/** The other engineers in the company. */
function Team({ me }: { me: Standing }) {
  const prices = useAccount((s) => s.prices)
  const [list, setList] = useState<Mate[]>()
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  /** Whether they get Certiphase as well. Nobody does unless the creator says so. */
  const [staff, setStaff] = useState(false)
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
  const cost = me.free || !prices ? '' : `${pounds(prices.engineer_extra)} a month is added to what you pay. `
  const set = async (x: Mate, on: boolean) => {
    if (on && cost && !(await confirmDialog(`Let ${x.name || x.email} back in?`, cost, 'Let them in', false))) return
    if (!on && !(await confirmDialog(`Take ${x.name || x.email} off?`, `They can no longer open EProject or see your builds. Everything they made stays with your company.${byHand ? ' If they have Certiphase as well, they keep that: it has a switch of its own, under Access on the People page.' : ''}`, 'Take them off'))) return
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
      <p className="small muted">You all work on the same builds, under the same badge. The badge and company details are the ones in your Settings.</p>
      {list?.map((x) => (
        <div key={x.id} className="who-line has-it">
          <HardHat size={17} color="var(--muted)" />
          <div className="grow">
            <div className="row wrap" style={{ gap: 6 }}>
              <span className="bold two-lines">
                {x.name || x.email}
                {x.id === me.id ? ' (you)' : ''}
              </span>
              {x.status === 'removed' ? <span className="chip bad">Off</span> : !x.agreed_at && <span className="chip warn">Not joined yet</span>}
            </div>
            {x.name && <div className="tiny muted two-lines">{x.email}</div>}
          </div>
          {x.id !== me.id && (
            <div className="acts">
              {byHand && x.status !== 'removed' && (
                <button className="btn sm" onClick={() => void tryTo(async () => sayTo(await linkFor({ id: x.id, email: x.email, name: x.name, role: 'engineer', free: true })))}>
                  {x.agreed_at ? 'New password' : 'Send their link'}
                </button>
              )}
              <button className="btn sm" onClick={() => void set(x, x.status === 'removed')}>
                {x.status === 'removed' ? 'Let back in' : 'Take off'}
              </button>
            </div>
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
              disabled={busy || !goodEmail(email)}
              onClick={() => {
                setBusy(true)
                const who = { do: 'add-engineer', email, name, ...(byHand && staff ? { certiphase: true } : {}) }
                const add = byHand
                  ? async () => {
                      const made = await ask<Handed | { already: true }>('billing', { ...who, link: true })
                      // they work for the creator, and have joined already
                      if ('already' in made) useStore.getState().toast(`${name.trim() || email.trim()} can open EProject now, with the password they have.`, 7000)
                      else sayTo({ ...made, name, role: 'engineer', free: true, email: () => ask('billing', who) })
                    }
                  : () => ask('billing', who)
                void tryTo(add, byHand ? undefined : `An email is on its way to ${email.trim()}.`).then(async (ok) => {
                  setBusy(false)
                  if (!ok) return
                  // whoever is with the company signs its certificates too
                  signs(name)
                  setAdding(false)
                  setName('')
                  setEmail('')
                  setStaff(false)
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
            <Text label="Email" type="email" value={email} onChange={setEmail} />
            <p className="small muted">
              {cost}
              {byHand ? 'You get a link to send them, by text, WhatsApp or email. They choose a password' : 'They get an email with a link to choose a password'}, and then see all of your company’s builds.
            </p>
            {byHand && (
              <>
                <Toggle label="Give them Certiphase as well" checked={staff} onChange={setStaff} />
                <p className="small muted">{staff ? 'They can open Certiphase as an employee, for their own jobs, calendar, timesheet, leave and bonus.' : 'They cannot open Certiphase, or see anything in it.'}</p>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}

function You({ me }: { me: Standing }) {
  const [name, setName] = useState(me.name)
  const [phone, setPhone] = useState(me.phone)
  const [changing, setChanging] = useState<'password' | 'email'>()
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
    if (n && !(await confirmDialog('Sign out?', `${n === 1 ? 'One build here has' : `${n} builds here have`} not been saved to your account yet, as there is no connection or no membership. ${n === 1 ? 'It stays' : 'They stay'} on this device, and ${n === 1 ? 'goes' : 'go'} up when you next sign in on it.`, 'Sign out', false))) return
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
        <button className="btn" onClick={() => setChanging('email')}>
          <Mail size={16} /> Change email
        </button>
        <button className="btn" onClick={() => setChanging('password')}>
          <KeyRound size={16} /> Change password
        </button>
        <button className="btn" onClick={() => void out()} data-tour="sign-out">
          <LogOut size={16} /> Sign out
        </button>
      </div>
      {changing === 'email' && <NewEmail me={me} onClose={() => setChanging(undefined)} />}
      {changing === 'password' && (
        <Modal
          title="Change your password"
          onClose={() => setChanging(undefined)}
          footer={
            <button
              className="btn primary"
              onClick={() =>
                void tryTo(async () => {
                  if (password.length < 8) throw new Error('Choose a longer password: at least 8 characters.')
                  const { error } = await db.auth.updateUser({ password })
                  if (error) throw error
                }, 'Your password has been changed.').then((ok) => ok && (setChanging(undefined), setPassword('')))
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

/**
 * Another address to sign in with. What has been shared with somebody goes by it, so anybody else has to show that it is
 * theirs, by opening the email sent there. The creator, who sees everything as it is, has nothing to show.
 */
function NewEmail({ me, onClose }: { me: Standing; onClose: () => void }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const creator = me.role === 'creator'
  const change = (to: string) => ask('people', { do: 'change', id: me.id, name: me.name, phone: me.phone, email: to }).then(check)
  const go = async () => {
    setBusy(true)
    const to = tidy(email)
    const ok = await tryTo(async () => {
      if (creator) {
        await change(to)
        return useStore.getState().toastWith(`You sign in with ${to} from now on.`, { label: 'Undo', run: () => void tryTo(() => change(me.email), `You sign in with ${me.email} again.`) })
      }
      const { error } = await db.auth.updateUser({ email: to }, { emailRedirectTo: here() })
      if (error && (/not authorized|sending/i.test(error.message) || error.code === 'email_address_not_authorized')) throw new Error('The app cannot send emails yet. Ask whoever runs it to change your email for you: they can do it in a moment.')
      if (error) throw error
      say(`An email is on its way to ${to}. Open the link in it, and that is the address you sign in with.`, 9000)
    })
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Modal
      title="Change your email"
      onClose={onClose}
      footer={
        <button className="btn primary" disabled={busy || !goodEmail(email) || tidy(email) === me.email} onClick={() => void go()}>
          {busy ? 'One moment…' : 'Change it'}
        </button>
      }
    >
      <div className="col gap12">
        <Text label="New email" type="email" value={email} onChange={setEmail} />
        <p className="small muted">
          {creator ? 'You sign in with it from then on, with the password you have, so check that it is right.' : 'An email goes there with a link in it, to show that it is yours. What has been shared with you goes with it, and your password stays the same.'}
        </p>
      </div>
    </Modal>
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
