// The pages before anybody is in: signing in, opening a link to join, and choosing a password. This is what
// they look like and what they ask. The app that has the accounts does the work, by way of the functions that
// each page is given, and whatever one of those cannot do is said here in the words that it throws.

import './certiphase.css'
import { ArrowLeft, LogIn, MailCheck } from 'lucide-react'
import { type FormEvent, type ReactNode, useState } from 'react'
import { Door } from './ui/Door'
import { Btn, Note, Secret, Text, Tick } from './ui/kit'

/** Everything here is drawn inside this, with nothing else of the app on the screen. */
export const Outside = ({ night, children }: { night: boolean; children: ReactNode }) => (
  <div className="cp" data-look={night ? 'night' : 'day'}>
    {children}
  </div>
)

/** Do something that takes a moment, and say what went wrong if it did. */
function useDoing(first?: string): { busy: boolean; wrong?: string; say(words?: string): void; run(fn: () => Promise<unknown>): Promise<void> } {
  const [busy, setBusy] = useState(false)
  const [wrong, say] = useState<string | undefined>(first)
  return {
    busy,
    wrong,
    say,
    async run(fn) {
      say(undefined)
      setBusy(true)
      try {
        await fn()
      } catch (e) {
        say(e instanceof Error ? e.message : String(e))
      }
      setBusy(false)
    },
  }
}
const Wrong = ({ words }: { words?: string }) => (words ? <Note as="bad">{words}</Note> : null)

const Email = ({ value, set }: { value: string; set: (v: string) => void }) => <Text label="Email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={value} set={set} />

export interface SignIn {
  /** Goes on to the first page by itself once they are in. */
  signIn(email: string, password: string): Promise<void>
  /** Send them an email to choose a new password with. */
  forgot(email: string): Promise<void>
  /** The sign-in page of the rest of the app. */
  elsewhere(): void
  /** Something they ought to be told before they start. */
  word?: string
}

/** One way in for the creator and for everybody who works for the company: what they get is up to who they are. */
export function SignInDoor({ signIn, forgot, elsewhere, word }: SignIn) {
  const [view, setView] = useState<'in' | 'forgot' | 'sent'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { busy, wrong, say, run } = useDoing(word)
  const show = (to: typeof view) => {
    say(undefined)
    setView(to)
  }
  const send = (fn: () => Promise<unknown>) => (e: FormEvent) => {
    e.preventDefault()
    void run(fn)
  }
  if (view === 'sent')
    return (
      <Door title="Check your email" under={`If ${email.trim()} is registered, a password reset link has been sent to it. If it does not arrive, check your junk folder or ask your manager to send you a link.`}>
        <div className="cp-row cp-2"><MailCheck size={18} />The link is valid for 24 hours.</div>
        <Btn big onClick={() => show('in')}><ArrowLeft size={18} />Back to signing in</Btn>
      </Door>
    )
  if (view === 'forgot')
    return (
      <Door title="Reset your password" under="Enter the email address you sign in with and we will send you a link to choose a new password.">
        <form className="cp-col" onSubmit={send(async () => { await forgot(email.trim()); show('sent') })}>
          <Wrong words={wrong} />
          <Email value={email} set={setEmail} />
          <Btn type="submit" as="lead" big busy={busy} disabled={!email.trim()}>Send reset link</Btn>
          <Btn as="plain" onClick={() => show('in')}><ArrowLeft size={18} />Back to signing in</Btn>
        </form>
      </Door>
    )
  return (
    <Door
      title="Sign in"
      under="For Certiphase management and employees."
      foot={
        <p className="cp-2 cp-sm">
          New employees join using the invitation link from their manager. Looking for EProject? <button type="button" className="cp-link" onClick={elsewhere}>Sign in to EProject</button>
        </p>
      }
    >
      <form className="cp-col" onSubmit={send(() => signIn(email.trim(), password))}>
        <Wrong words={wrong} />
        <Email value={email} set={setEmail} />
        <Secret label="Password" value={password} set={setPassword} known />
        <Btn type="submit" as="lead" big busy={busy} disabled={!email.trim() || !password}>
          <LogIn size={19} />
          {busy ? 'Signing in…' : 'Sign in'}
        </Btn>
        <Btn as="plain" onClick={() => show('forgot')}>Forgotten password?</Btn>
      </form>
    </Door>
  )
}

export interface Whose {
  name: string
  email: string
  kind: 'join' | 'password'
  /** Somebody else is signed in on this device, and will be signed out. */
  instead?: string
}

/** Here from a link that the creator sent them. It is only used once they press the button. */
export function LinkDoor({ who, go, leave }: { who: Whose; go(): Promise<void>; leave(): void }) {
  const { busy, wrong, run } = useDoing()
  const first = who.name.trim().split(' ')[0]
  return (
    <Door title={first ? `Welcome, ${first}` : 'Welcome'} under={who.kind === 'join' ? `You have been invited to join Certiphase Electrical as ${who.email}. Continue to choose a password and set up your account.` : `Continue to choose a new password for ${who.email}.`}>
      <Wrong words={wrong} />
      {who.instead && <Note>{who.instead} is signed in on this device. Continuing will sign them out.</Note>}
      <Btn as="lead" big busy={busy} onClick={() => void run(go)}>{busy ? 'Please wait…' : 'Continue'}</Btn>
      {(who.instead || wrong) && <Btn as="plain" onClick={leave}>Cancel</Btn>}
    </Door>
  )
}

/** What is kept about the people who work here. It goes by what the database lets each person see. */
const HowUsed = () => (
  <div className="cp-used">
    <p><b>What we hold:</b> your name, phone number, email and photo, your emergency contact, your timesheets, leave and sickness records, your qualifications, your bonuses and expenses, and the notes and photos you add to jobs.</p>
    <p><b>Who can see it:</b> Certiphase management can see all of it. Colleagues can see your name, phone number and photo, which of their jobs you are assigned to, and the notes and photos on those jobs. They cannot see your timesheets, pay, leave or any reason for absence.</p>
    <p><b>Where it is stored:</b> with Supabase, on behalf of Certiphase. A copy of what you can see is kept on your own device so that the app works offline, and is removed when you sign out.</p>
    <p><b>Your rights:</b> you can ask to see the information held about you, to have it corrected, or to have it deleted.</p>
  </div>
)

/** Choosing a password: the first one, as they join, or a new one. */
export function JoinDoor({ me, save }: { me: { name: string; email: string; joining: boolean }; save(x: { name: string; password: string }): Promise<void> }) {
  const [name, setName] = useState(me.name)
  const [password, setPassword] = useState('')
  const [agreed, setAgreed] = useState(false)
  const { busy, wrong, say, run } = useDoing()
  const go = (e: FormEvent) => {
    e.preventDefault()
    if (me.joining && !name.trim()) return say('Enter your name.')
    if (password.length < 8) return say('Your password must be at least 8 characters.')
    if (me.joining && !agreed) return say('Please confirm that you have read how your information is used.')
    void run(() => save({ name: name.trim(), password }))
  }
  return (
    <Door title={me.joining ? 'Set up your account' : 'Choose a new password'} under={me.joining ? `You will sign in as ${me.email}.` : `For ${me.email}.`}>
      <form className="cp-col" onSubmit={go}>
        <Wrong words={wrong} />
        {me.joining && <Text label="Your name" autoComplete="name" required value={name} set={setName} />}
        {/* so that a password is saved with the address it goes with */}
        <input className="cp-hide" type="email" autoComplete="username" value={me.email} readOnly tabIndex={-1} aria-hidden="true" />
        <Secret label={me.joining ? 'Password' : 'New password'} value={password} set={setPassword} hint="At least 8 characters." />
        {me.joining && (
          <>
            <details className="cp-fold">
              <summary>How your information is used</summary>
              <HowUsed />
            </details>
            <Tick on={agreed} set={setAgreed}>I have read how my information is used</Tick>
          </>
        )}
        <Btn type="submit" as="lead" big busy={busy}>{busy ? 'Please wait…' : me.joining ? 'Create account' : 'Save password'}</Btn>
      </form>
    </Door>
  )
}

/** Nothing to fill in: something to be told, and what to do about it. */
export const WordDoor = ({ title, words, children }: { title: string; words: ReactNode; children?: ReactNode }) => (
  <Door title={title} under={words}>
    <div className="cp-btns">{children}</div>
  </Door>
)
export { Btn } from './ui/kit'
