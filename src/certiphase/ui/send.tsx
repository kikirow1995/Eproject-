// The ways to send some words to somebody: as a text message, on WhatsApp or by email, or copied to go anywhere else. Nothing is
// sent from here: each opens whatever the phone or the computer sends with, with the words in it.

import { Copy, Mail, MessageSquare } from 'lucide-react'
import type { ReactNode } from 'react'
import { textTo, whatsappTo } from '../model/jobs'
import type { Person } from '../model/message'
import { Btn, LinkBtn } from './kit'
import { say } from './nav'

/** `sent`: one of them has been opened. `mail`: by email or copied only, as for what has something to be attached to it. `any`: to nobody whose number is known here, so whatever it is sent with asks who it is for. */
export function SendBy({ to, words, subject, sent, small, mail, any, more }: { to: Pick<Person, 'phone' | 'email'> | undefined; words: string; subject: string; sent?: () => void; small?: boolean; mail?: boolean; any?: boolean; more?: ReactNode }) {
  const body = encodeURIComponent(words)
  const copy = () =>
    void navigator.clipboard?.writeText(words).then(
      () => (say('Message copied'), sent?.()),
      () => say('Select the words to copy them.', undefined, true),
    )
  const first = small ? undefined : 'lead'
  return (
    <>
      {!mail && (any || to?.phone) && <LinkBtn as={first} small={small} href={`${to?.phone ? textTo(to.phone) : 'sms:'}?&body=${body}`} onClick={sent}><MessageSquare size={16} />Text message</LinkBtn>}
      {!mail && (any || to?.phone) && <LinkBtn small={small} href={`${to?.phone ? whatsappTo(to.phone) : 'https://wa.me/'}?text=${body}`} target="_blank" rel="noreferrer" onClick={sent}>WhatsApp</LinkBtn>}
      {(any || to?.email) && <LinkBtn as={mail || !(any || to?.phone) ? first : undefined} small={small} href={`mailto:${to?.email ?? ''}?subject=${encodeURIComponent(subject)}&body=${body}`} onClick={sent}><Mail size={16} />Email</LinkBtn>}
      <Btn small={small} onClick={copy}><Copy size={16} />Copy</Btn>
      {more}
    </>
  )
}
