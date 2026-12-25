// Ready words to send to a client: that a test is due, that a quote has not been answered, or that an invoice is late.
// They can be changed first, and go however suits.

import { Copy, Mail, MessageSquare, Send } from 'lucide-react'
import type { ReactNode } from 'react'
import { useStore } from '../model/store'
import { Text } from '../ui/kit'

/** `onSent`: they have been passed on, as far as can be told from here. */
export function SendWords({ name, text, onText, phone, email, subject, onSent, children }: { name?: string; text: string; onText: (v: string) => void; phone?: string; email?: string; subject: string; onSent: () => void; children?: ReactNode }) {
  const to = (phone ?? '').replace(/[^\d+]/g, '')
  const post = email?.trim() ?? ''
  const { toast } = useStore.getState()
  const copy = () =>
    void (navigator.clipboard?.writeText(text) ?? Promise.reject(new Error())).then(
      () => {
        toast('Copied')
        onSent()
      },
      () => toast('It could not be copied. Press and hold the message to copy it yourself.', 6000),
    )
  // WhatsApp and the rest of what a phone has. On a computer there is little there that is not here already
  const other = 'share' in navigator && matchMedia('(pointer: coarse)').matches
  return (
    <div className="col gap12">
      <Text label={`Message${name?.trim() ? ` to ${name.trim()}` : ''}`} className="words-said" area rows={8} value={text} onChange={onText} />
      <div className="row wrap gap8">
        {to && (
          <a className="btn primary" href={`sms:${to}?&body=${encodeURIComponent(text)}`} onClick={onSent}>
            <MessageSquare size={16} /> Text
          </a>
        )}
        {post && (
          <a className={`btn ${to ? '' : 'primary'}`} href={`mailto:${post}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`} onClick={onSent}>
            <Mail size={16} /> Email
          </a>
        )}
        {other && (
          <button className="btn" onClick={() => void navigator.share({ text }).then(onSent, () => undefined)}>
            <Send size={16} /> Another way…
          </button>
        )}
        <button className="btn" onClick={copy}>
          <Copy size={16} /> Copy
        </button>
      </div>
      {!to && !post && <p className="tiny muted">Put their phone or email in Job details to send it straight from here.</p>}
      {children}
    </div>
  )
}
