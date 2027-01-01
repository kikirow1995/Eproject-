// The last look before a job goes to somebody: who it is, what they will be able to see, and whether other jobs go with it.
// For somebody who is not in the list, their name and address are put in here.

import { useState } from 'react'
import { AlsoJobs, WhatGoes } from '../features/Share'
import { shareFor } from '../model/share'
import type { ID, Project, ShareOpts } from '../model/types'
import { Field, fmtDate, Modal, Seg, Text } from '../ui/kit'
import { type Contact, goodEmail, tidy } from './contacts'
import { FreeOrPay, usePrice } from './LetIn'
import type { CopyLine, SendTo, SentLine } from './share'
import { useAccount } from './state'

type Props = {
  p: Project
  /** Picked from the list, or the start of somebody new. */
  to: Contact | { email: string; name: string; kind: Contact['kind'] }
  list: Contact[]
  /** What of this job has gone to people before. */
  copies: CopyLine[]
  sent: SentLine[]
  busy: boolean
  onSend: (to: SendTo, o: ShareOpts, also: ID[]) => void
  onClose: () => void
}

export function SendSheet({ p, to, list, copies, sent, busy, onSend, onClose }: Props) {
  const creator = useAccount((s) => s.me?.role === 'creator')
  const picked = 'joined' in to ? to : undefined
  const [email, setEmail] = useState(to.email)
  const [name, setName] = useState(to.name)
  const [kind, setKind] = useState(to.kind)
  const [company, setCompany] = useState('')
  const [free, setFree] = useState<boolean>()
  const [also, setAlso] = useState<ID[]>([])
  const [chosen, setO] = useState<ShareOpts>()
  // somebody typed in who turns out to be in the list is sent it as who they are
  const known = picked ?? list.find((c) => c.email === tidy(email))
  const role = known?.kind ?? kind
  const who = known?.name || name.trim() || tidy(email)
  const copy = copies.find((c) => c.customer_email === tidy(email))
  const job = sent.find((x) => x.to_email === tidy(email))
  // what they were shown the last time, unless something else is chosen now
  const o = chosen ?? copy?.o ?? shareFor(p)
  // the creator is making them an account, so says whether they pay
  const making = creator && !known?.id
  const price = usePrice(role)
  const ready = goodEmail(email) && !known?.ours && (!making || free !== undefined)
  const it = also.length ? `these ${also.length + 1} builds` : 'this build'
  const send = () =>
    onSend({ email: tidy(email), name: known?.name || name.trim(), kind: role, joined: known?.joined ?? (creator ? false : null), id: known?.id ?? null, free: making ? free : (known?.free ?? false), company: company.trim() || undefined }, o, also)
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
            {busy ? 'Sending…' : copy ? 'Bring theirs up to date' : 'Send it'}
          </button>
        </>
      }
    >
      <div className="col gap12">
        {picked ? (
          <div className="small muted">{[picked.name && picked.email, picked.company].filter(Boolean).join(' · ')}</div>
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
          <p className="small">{who} is in your company, so they have all of your builds already.</p>
        ) : role === 'customer' ? (
          <>
            <p className="small">{copy ? `They have it as it was on ${fmtDate(copy.shared_at)}.` : `They get a copy of ${it} to look round. They cannot change it.`}</p>
            <WhatGoes p={p} o={o} onChange={setO} />
          </>
        ) : (
          <>
            <p className="small">
              They get {it} to carry on with as their own: the drawing, the wiring, the readings, the notes, the photos and the certificates, without your prices. Yours stays as it is, and what they do from then on does not change it.
            </p>
            {job && (
              <p className="small muted">
                {job.status === 'waiting' ? `You sent it to them on ${fmtDate(job.sent_at)}, and it is still waiting for them. This takes its place.` : job.status === 'taken' ? `They added it to their builds after you sent it on ${fmtDate(job.sent_at)}. This gives them another, as it is now.` : 'They turned it down the last time.'}
              </p>
            )}
          </>
        )}
        {!known?.ours && <AlsoJobs p={p} client={{ name: known?.name || name, email }} value={also} onChange={setAlso} />}
        {making && (
          <>
            <FreeOrPay role={role} value={free} onChange={setFree} />
            <p className="tiny faint">They have no account yet. Next you get a link to send them, to join with.</p>
          </>
        )}
        {creator && known?.id && !known.joined && <p className="small muted">They have not joined yet. Next you get their link, to send them again.</p>}
        {!creator && !known && role === 'customer' && <p className="small muted">{price ? `It is ${price} a month for them to see it, which they pay when they join.` : 'They pay when they join.'}</p>}
      </div>
    </Modal>
  )
}
