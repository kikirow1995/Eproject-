// A link for the creator to send to somebody themselves, by text or WhatsApp or however they like: to join,
// or to choose a new password.

import { Check, Copy, Mail, Send } from 'lucide-react'
import { useState } from 'react'
import { useStore } from '../model/store'
import { Modal, Text } from '../ui/kit'
import { tryTo } from './Account'
import { type Standing, pounds, type Prices, useAccount } from './state'

export interface Handed {
  link: string
  kind: 'join' | 'password'
}
export interface LinkTo extends Handed {
  name: string
  role: 'engineer' | 'customer'
  /** Nothing to pay, or it is their company that pays. */
  free: boolean
  /** Have the app email them as well. */
  email?: () => Promise<unknown>
}

const wording = (x: LinkTo, me?: Standing, prices?: Prices) => {
  const first = x.name.trim().split(' ')[0]
  const price = prices && !x.free ? pounds(x.role === 'engineer' ? prices.engineer_first : prices.customer) : ''
  return [
    first ? `Hello ${first},` : 'Hello,',
    x.kind === 'password'
      ? 'Here is your link to choose a new password for EProject. It works once, and lasts a day.'
      : x.role === 'customer'
        ? 'Here is your link to EProject, where you can look round your building in 3D and see your certificates.'
        : 'Here is your link to EProject, for drawing, wiring, testing and certifying your jobs.',
    x.link,
    x.kind === 'password' ? '' : `${price ? `It is ${price} a month, and you can stop whenever you like. ` : ''}The link is only for you, and lasts two weeks.`,
    [me?.name, me?.firm?.name === me?.name ? '' : me?.firm?.name].filter(Boolean).join(', '),
  ]
    .filter(Boolean)
    .join('\n\n')
}

export function SendLink({ to, onClose }: { to: LinkTo; onClose: () => void }) {
  const me = useAccount((s) => s.me)
  const prices = useAccount((s) => s.prices)
  const [text, setText] = useState(() => wording(to, me, prices))
  const [copied, setCopied] = useState('')
  const [busy, setBusy] = useState(false)
  const copy = (what: 'message' | 'link') =>
    void (navigator.clipboard?.writeText(what === 'link' ? to.link : text) ?? Promise.reject(new Error()))
      .then(() => {
        setCopied(what)
        setTimeout(() => setCopied(''), 2500)
      })
      .catch(() => useStore.getState().toast('It could not be copied. Press and hold the message to copy it yourself.', 6000))
  const send = () => void navigator.share({ text }).catch(() => undefined)
  return (
    <Modal title={to.kind === 'join' ? 'Send them their link' : 'A link for a new password'} onClose={onClose}>
      <div className="col gap12" data-tour="send-link">
        <p className="small muted">Send this by text, WhatsApp or email. Change the words if you like, but leave the link as it is. Whoever opens it gets into {to.name.trim() ? `${to.name.trim()}’s` : 'their'} account, so send it only to them.</p>
        <Text label="Message" area rows={11} value={text} onChange={setText} />
        <div className="row wrap" style={{ gap: 8 }}>
          {'share' in navigator && (
            <button className="btn primary" onClick={send}>
              <Send size={16} /> Send it…
            </button>
          )}
          <button className={`btn ${'share' in navigator ? '' : 'primary'}`} onClick={() => copy('message')}>
            {copied === 'message' ? <Check size={16} /> : <Copy size={16} />} {copied === 'message' ? 'Copied' : 'Copy the message'}
          </button>
          <button className="btn" onClick={() => copy('link')}>
            {copied === 'link' ? <Check size={16} /> : <Copy size={16} />} {copied === 'link' ? 'Copied' : 'Copy the link only'}
          </button>
          {to.email && to.kind === 'join' && (
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                setBusy(true)
                void tryTo(to.email!, 'The app has emailed them.').then(() => setBusy(false))
              }}
            >
              <Mail size={16} /> {busy ? 'Sending…' : 'Have the app email them'}
            </button>
          )}
        </div>
        <p className="tiny faint">You can make another at any time. The one before then stops working.</p>
      </div>
    </Modal>
  )
}
