// The last look before a job goes to somebody: who it is, and what they will get. For somebody who is
// not in the list, their name and address are put in here.

import { useState } from 'react'
import { Field, Modal, Seg, Text } from '../ui/kit'
import { type Contact, goodEmail, tidy } from './contacts'
import type { SendTo } from './share'
import { pounds, useAccount } from './state'

type Props = {
  /** Picked from the list, or the start of somebody new. */
  to: Contact | { email: string; name: string; kind: Contact['kind'] }
  list: Contact[]
  /** How many jobs are going. */
  jobs: number
  /** What is known of what they have had before. */
  had?: string
  busy: boolean
  onSend: (to: SendTo) => void
  onClose: () => void
}

export function SendSheet({ to, list, jobs, had, busy, onSend, onClose }: Props) {
  const creator = useAccount((s) => s.me?.role === 'creator')
  const prices = useAccount((s) => s.prices)
  const picked = 'joined' in to ? to : undefined
  const [email, setEmail] = useState(to.email)
  const [name, setName] = useState(to.name)
  const [kind, setKind] = useState(to.kind)
  const [company, setCompany] = useState('')
  const [free, setFree] = useState<boolean>()
  // somebody typed in who turns out to be in the list is sent it as who they are
  const known = picked ?? list.find((c) => c.email === tidy(email))
  const role = known?.kind ?? kind
  const who = known?.name || name.trim() || tidy(email)
  // the creator is making them an account, so says whether they pay
  const making = creator && !known?.id
  const price = prices ? `${pounds(role === 'engineer' ? prices.engineer_first : prices.customer)} a month` : ''
  const ready = goodEmail(email) && !known?.ours && (!making || free !== undefined)
  const it = jobs > 1 ? `these ${jobs} jobs` : 'this job'
  const send = () => onSend({ email: tidy(email), name: known?.name || name.trim(), kind: role, joined: known?.joined ?? (creator ? false : null), id: known?.id ?? null, free: making ? free : (known?.free ?? false), company: company.trim() })
  return (
    <Modal
      title={picked ? `Send to ${picked.name || picked.email}` : 'Somebody new'}
      onClose={onClose}
      draft={!picked}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy || !ready} onClick={send} data-tour="send-it">
            {busy ? 'Sending…' : 'Send it'}
          </button>
        </>
      }
    >
      <div className="col gap12">
        {picked ? (
          <div className="col" style={{ gap: 2 }}>
            <div className="bold" style={{ fontSize: 15 }}>
              {picked.name || picked.email}
            </div>
            <div className="small muted">{[picked.name && picked.email, picked.company].filter(Boolean).join(' · ')}</div>
          </div>
        ) : (
          <>
            <Seg
              value={role}
              onChange={setKind}
              options={[
                { value: 'customer', label: 'A customer' },
                { value: 'engineer', label: 'An engineer' },
              ]}
            />
            <Field label="Email">
              <input type="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            {known ? <p className="small muted">That is {known.name || 'somebody already in your list'}.</p> : <Text label="Name" value={name} onChange={setName} />}
            {making && role === 'engineer' && <Text label="Company" value={company} onChange={setCompany} />}
          </>
        )}
        {known?.ours ? (
          <p className="small">{who} is in your company, so they have all of your jobs already.</p>
        ) : (
          <p className="small">
            {role === 'customer'
              ? `They get a copy of ${it} to look round, with the certificates. They cannot change it, and prices are left out.`
              : `They get ${it} to carry on with as their own: the drawing, the wiring, the readings, the notes, the photos and the certificates, without your prices. Yours stays as it is, and what they do from then on does not change it.`}
          </p>
        )}
        {had && <p className="small muted">{had}</p>}
        {making && (
          <>
            <div className="grid c2">
              <button className={`card click kind-card ${free === true ? 'sel' : ''}`} aria-pressed={free === true} onClick={() => setFree(true)}>
                <div className="bold">Free</div>
                <div className="small muted">They get everything, with nothing to pay.</div>
              </button>
              <button className={`card click kind-card ${free === false ? 'sel' : ''}`} aria-pressed={free === false} onClick={() => setFree(false)}>
                <div className="bold">They pay {price}</div>
                <div className="small muted">They are asked for a card when they open their link.</div>
              </button>
            </div>
            <p className="tiny faint">They have no account yet. Next you get a link to send them, to join with.</p>
          </>
        )}
        {creator && known?.id && !known.joined && <p className="small muted">They have not joined yet. Next you get their link, to send them again.</p>}
        {!creator && !known && role === 'customer' && <p className="small muted">{price ? `It is ${price} for them to see it, which they pay when they join.` : 'They pay when they join.'}</p>}
      </div>
    </Modal>
  )
}
