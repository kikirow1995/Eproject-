// Letting somebody in: who they are, whether they pay, and a link for them to be sent. The same form wherever somebody is
// added, and the same question wherever what they pay is changed.

import { useState } from 'react'
import { confirmDialog, Field, Modal, Seg, Text } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { ask } from './api'
import { goodEmail, tidy } from './contacts'
import type { Firm, Person } from './people'
import { paidUp, pounds, useAccount } from './state'
import { linkFor, sayTo } from './words'

/** What each of them pays, as the creator has set it. */
export const usePrice = (role: 'engineer' | 'customer'): string => useAccount((s) => (s.prices ? pounds(role === 'engineer' ? s.prices.engineer_first : s.prices.customer) : ''))

/** Whether somebody new pays. Nothing is chosen for the creator: it is always their say. */
export function FreeOrPay({ role, value, onChange }: { role: 'engineer' | 'customer'; value: boolean | undefined; onChange: (free: boolean) => void }) {
  const price = usePrice(role)
  return (
    <div className="grid c2 pair">
      <button className={`card click kind-card ${value === true ? 'sel' : ''}`} aria-pressed={value === true} onClick={() => onChange(true)} data-tour="let-in-free">
        <div className="bold">Free</div>
        <div className="small muted">They get everything, with nothing to pay.</div>
      </button>
      <button className={`card click kind-card ${value === false ? 'sel' : ''}`} aria-pressed={value === false} onClick={() => onChange(false)}>
        <div className="bold">They pay {price} a month</div>
        <div className="small muted">They are asked for a card when they open their link.</div>
      </button>
    </div>
  )
}

/** Free or paying, for somebody who is in: changed at any time, once it has been asked. */
export function PaysOrFree({ free, status, role, name, onChange }: { free: boolean; status?: string; role: 'engineer' | 'customer'; name: string; onChange: (free: boolean) => void }) {
  const price = usePrice(role)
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

type Start = { role: 'engineer' | 'customer'; email?: string; name?: string; /** It is known what they are: that is not asked. */ fixed?: boolean; about?: string; see?: boolean }

/**
 * Somebody new: who they are and whether they pay. What comes of it is their link, up on the page to be sent. `onMade` is
 * done once they have an account: before their link is shown, where the words with it say that something is there for them.
 */
export function NewPerson({ start, onClose, onMade }: { start: Start; onClose: () => void; onMade?: (role: 'engineer' | 'customer', email: string) => unknown }) {
  const [role, setRole] = useState(start.role)
  const [free, setFree] = useState<boolean>()
  const [name, setName] = useState(start.name ?? '')
  const [company, setCompany] = useState('')
  const [email, setEmail] = useState(start.email ?? '')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    const ok = await tryTo(async () => {
      const link = await linkFor({ name: name.trim(), role, free: !!free, email, company, about: start.about, see: start.see })
      if (start.about) await onMade?.(role, tidy(email))
      sayTo(link)
    })
    setBusy(false)
    if (!ok) return
    onClose()
    if (!start.about) await onMade?.(role, tidy(email))
  }
  return (
    <Modal
      title={start.fixed ? `Let ${name.trim() || 'them'} in` : 'Add someone'}
      onClose={onClose}
      draft
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy || !goodEmail(email) || free === undefined} onClick={() => void go()} data-tour="make-link">
            {busy ? 'One moment…' : 'Make their link'}
          </button>
        </>
      }
    >
      <div className="col gap12">
        {!start.fixed && (
          <Seg
            value={role}
            onChange={setRole}
            options={[
              { value: 'engineer', label: 'An engineer' },
              { value: 'customer', label: 'A customer' },
            ]}
          />
        )}
        <div className="grid c2">
          <Text label="Name" value={name} onChange={setName} />
          <Field label="Email">
            <input type="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        </div>
        {role === 'engineer' && <Text label="Company" value={company} onChange={setCompany} />}
        <FreeOrPay role={role} value={free} onChange={setFree} />
        <p className="small muted">This is for EProject only: they cannot open Certiphase, or see anything in it.</p>
        <p className="tiny faint">Next you get a link to send them, by text, WhatsApp or email. You can change free or paying at any time.</p>
      </div>
    </Modal>
  )
}

/** Put right who somebody is: their name and number, their email, or what they were added as. */
export function ChangePerson({ who, firm, onClose, onDone }: { who: Person; firm?: Firm; onClose: () => void; onDone: () => Promise<void> }) {
  const was = who.role === 'engineer' ? 'engineer' : 'customer'
  const [name, setName] = useState(who.name)
  const [phone, setPhone] = useState(who.phone)
  const [email, setEmail] = useState(who.email)
  const [company, setCompany] = useState(firm?.name ?? '')
  const [role, setRole] = useState<'engineer' | 'customer'>(was)
  const [busy, setBusy] = useState(false)
  const moved = tidy(email) !== who.email
  const save = async () => {
    setBusy(true)
    const ok = await tryTo(() => ask('people', { do: 'change', id: who.id, name, phone, email, company, ...(role !== was ? { role } : {}) }), moved && who.agreed_at ? `Changed. ${name.trim() || 'They'} sign${name.trim() ? 's' : ''} in with ${tidy(email)} from now on.` : 'Changed.')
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
          <button className="btn primary" disabled={busy || !goodEmail(email)} onClick={() => void save()}>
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
        <Field label="Email" hint={!who.agreed_at ? 'A link you have sent them already still works.' : moved ? 'They sign in with the new one from now on, with the password they have. Let them know. What has been shared with them goes with it.' : 'What they sign in with.'}>
          <input type="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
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
          {role !== was && (
            <p className="small muted">
              {role === 'engineer'
                ? 'They get the whole app, as a company of their own, and no longer see what was shared with them as a customer.'
                : 'They only see what is shared with them. An engineer with builds of their own cannot be made a customer.'}{' '}
              You can change it back.
            </p>
          )}
        </div>
      </div>
    </Modal>
  )
}
