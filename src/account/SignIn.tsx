import { Eye, EyeOff, HardHat, House as HouseIcon, LogIn, MailCheck, Zap } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Field, Text } from '../ui/kit'
import { twice } from '../ui/lazy'
import { db, followLink, here, leaveLink, linkTrouble, sorry, whoseLink } from './api'
import { pounds, type Standing, useAccount } from './state'
import { teamHere } from './side'
import { TeamWay, Waiting } from './TeamBits'
import { Terms } from './Terms'

const TeamLink = lazy(() => twice(() => import('./CertiphaseDoor')).then((m) => ({ default: m.TeamLink })))

type View = 'in' | 'pick' | 'engineer' | 'customer' | 'forgot' | 'sent'

/** The page everybody meets first. One way in for everyone: the app knows which screens are theirs. */
export function SignIn() {
  const prices = useAccount((s) => s.prices)
  const offline = useAccount((s) => s.offline)
  const [view, setView] = useState<View>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [phone, setPhone] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [terms, setTerms] = useState<'terms' | 'privacy'>()
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<string | undefined>(linkTrouble)
  const [sent, setSent] = useState('')
  const go = (v: View) => {
    setWrong(undefined)
    setView(v)
  }
  const run = (fn: () => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault()
    setWrong(undefined)
    setBusy(true)
    try {
      await fn()
    } catch (x) {
      setWrong(sorry(x))
    } finally {
      setBusy(false)
    }
  }
  const signIn = run(async () => {
    const { error } = await db.auth.signInWithPassword({ email: email.trim(), password })
    if (error) throw error
    // from the start, with what is this person's and nobody else's
    location.reload()
  })
  const signUp = run(async () => {
    if (!name.trim()) throw new Error('Put your name in.')
    if (view === 'engineer' && !company.trim()) throw new Error('Put your company’s name in. If you work for yourself, your own name will do.')
    if (password.length < 8) throw new Error('Choose a longer password: at least 8 characters.')
    if (!agreed) throw new Error('Tick the box to say you agree to the terms.')
    const { error } = await db.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: here(), data: { role: view, name: name.trim(), company: company.trim(), phone: phone.trim(), agreed: 'true' } } })
    if (error) throw error
    setSent(`We have sent an email to ${email.trim()}. Press the link in it to finish. If nothing comes, look in your junk mail, or you may have an account already: try signing in.`)
    setView('sent')
  })
  const forgot = run(async () => {
    const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: here() })
    if (error) throw error
    setSent(`If there is an account for ${email.trim()}, an email is on its way with a link to choose a new password.`)
    setView('sent')
  })
  return (
    <Front>
      {offline && <div className="issue warn">You are signed out, and there is no connection to sign in with. Your work is safe on this device.</div>}
      {wrong && (
        <div className="issue fail" role="alert">
          {wrong}
        </div>
      )}
      {view === 'in' && (
        <form className="col gap12" onSubmit={(e) => void signIn(e)}>
          <h2>Sign in</h2>
          <Email value={email} onChange={setEmail} />
          <Password label="Password" value={password} onChange={setPassword} known />
          <button className="btn primary lg" disabled={busy || !email || !password} data-tour="sign-in">
            <LogIn size={17} /> {busy ? 'Signing in…' : 'Sign in'}
          </button>
          <div className="row between wrap">
            <button type="button" className="btn ghost sm" onClick={() => go('forgot')}>
              Forgotten your password?
            </button>
            <button type="button" className="btn sm" onClick={() => go('pick')} data-tour="sign-up">
              New here? Sign up
            </button>
          </div>
          {teamHere() && <TeamWay />}
        </form>
      )}
      {view === 'pick' && (
        <div className="col gap12">
          <h2>Sign up as…</h2>
          <button className="card click kind-card" onClick={() => go('engineer')} data-tour="as-engineer">
            <HardHat size={22} />
            <div className="bold">An engineer</div>
            <div className="small muted">Draw, wire, test and certify as many builds as you like, with your own badge on the certificates, and share them with your customers.</div>
            {prices && (
              <div className="small">
                <b>{pounds(prices.engineer_first)} a month</b>, and {pounds(prices.engineer_extra)} for each other engineer in your company
                {prices.trial_days ? `. First ${prices.trial_days} days free` : ''}
              </div>
            )}
          </button>
          <button className="card click kind-card" onClick={() => go('customer')} data-tour="as-customer">
            <HouseIcon size={22} />
            <div className="bold">A customer</div>
            <div className="small muted">Look round your own building in 3D, go straight to any circuit, and see all of your certificates.</div>
            {prices && (
              <div className="small">
                <b>{pounds(prices.customer)} a month</b>
              </div>
            )}
          </button>
          <Back onClick={() => go('in')} />
        </div>
      )}
      {(view === 'engineer' || view === 'customer') && (
        <form className="col gap12" onSubmit={(e) => void signUp(e)}>
          <h2>{view === 'engineer' ? 'Sign up as an engineer' : 'Sign up as a customer'}</h2>
          {view === 'customer' && <p className="small muted">Use the email address your electrician has for you, so that your build is there waiting.</p>}
          <Text label="Your name" value={name} onChange={setName} />
          {view === 'engineer' && <Text label="Company" value={company} onChange={setCompany} />}
          <Text label="Phone (optional)" value={phone} onChange={setPhone} />
          <Email value={email} onChange={setEmail} />
          <Password label="Choose a password" value={password} onChange={setPassword} />
          <Agree on={agreed} set={setAgreed} open={setTerms} engineer={view === 'engineer'} />
          <button className="btn primary lg" disabled={busy}>
            {busy ? 'Signing up…' : 'Sign up'}
          </button>
          <Back onClick={() => go('pick')} />
        </form>
      )}
      {view === 'forgot' && (
        <form className="col gap12" onSubmit={(e) => void forgot(e)}>
          <h2>Choose a new password</h2>
          <p className="small muted">We will send you a link to do it with.</p>
          <Email value={email} onChange={setEmail} />
          <button className="btn primary lg" disabled={busy || !email}>
            {busy ? 'Sending…' : 'Send the link'}
          </button>
          <Back onClick={() => go('in')} />
        </form>
      )}
      {view === 'sent' && (
        <div className="col gap12">
          <h2>
            <MailCheck size={20} style={{ verticalAlign: -3 }} /> Look in your email
          </h2>
          <p>{sent}</p>
          <Back onClick={() => go('in')} />
        </div>
      )}
      {terms && <Terms show={terms} onClose={() => setTerms(undefined)} />}
    </Front>
  )
}

/** Here from a link that the creator sent them. It is only used once they press the button. */
export function FromLink() {
  const [who, setWho] = useState<Awaited<ReturnType<typeof whoseLink>>>()
  const [wrong, setWrong] = useState<string>()
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    whoseLink().then(setWho, (e) => setWrong(sorry(e)))
  }, [])
  const go = async () => {
    setBusy(true)
    setWrong(undefined)
    try {
      await followLink()
    } catch (e) {
      setWrong(sorry(e))
      setBusy(false)
    }
  }
  // whose page it will be is not known yet
  if (!who && !wrong) return <div className="row center muted" style={{ height: '100%' }}>Loading…</div>
  if (who?.team)
    return (
      <Suspense fallback={<Waiting />}>
        <TeamLink who={who} />
      </Suspense>
    )
  return (
    <Front>
      {wrong && (
        <div className="issue fail" role="alert">
          {wrong}
        </div>
      )}
      {who && (
        <div className="col gap12">
          <h2>{who.name ? `Hello ${who.name.split(' ')[0]}` : 'Hello'}</h2>
          <p>{who.kind === 'join' ? `This is your own link to join, with ${who.email}. All you need to do is choose a password.` : `This is your own link to choose a new password, for ${who.email}.`}</p>
          {who.instead && <div className="issue warn">{who.instead} is signed in on this device. Carrying on signs them out. Their work is kept for when they sign in again.</div>}
          <button className="btn primary lg" disabled={busy} onClick={() => void go()}>
            {busy ? 'One moment…' : 'Carry on'}
          </button>
        </div>
      )}
      {(wrong || who?.instead) && (
        <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={leaveLink}>
          {who?.instead ? 'Leave it' : 'Go to the sign-in page'}
        </button>
      )}
    </Front>
  )
}

/** Here from an email: asked to join by somebody else, or choosing a new password. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const me = useAccount((s) => s.me)
  // not until it is known who they are: the boxes start with what is known of them
  return me ? <Joining me={me} onDone={onDone} /> : <Front>Loading…</Front>
}

function Joining({ me, onDone }: { me: Standing; onDone: () => void }) {
  const joining = !me.agreed
  const needsFirm = joining && me.role === 'engineer' && !!me.firm?.owner && !me.firm.name
  const [name, setName] = useState(me.name)
  const [company, setCompany] = useState('')
  const [password, setPassword] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [terms, setTerms] = useState<'terms' | 'privacy'>()
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<string>()
  const save = async (e: FormEvent) => {
    e.preventDefault()
    setWrong(undefined)
    if (password.length < 8) return setWrong('Choose a longer password: at least 8 characters.')
    if (joining && !name.trim()) return setWrong('Put your name in.')
    if (needsFirm && !company.trim()) return setWrong('Put your company’s name in. If you work for yourself, your own name will do.')
    if (joining && !agreed) return setWrong('Tick the box to say you agree to the terms.')
    setBusy(true)
    try {
      const { error } = await db.auth.updateUser({ password })
      if (error) throw error
      if (joining) {
        if (needsFirm) await db.from('firms').update({ name: company.trim(), company: { name: company.trim() } }).eq('id', me.firm!.id)
        await db.from('profiles').update({ name: name.trim() }).eq('id', me.id)
        const { error: no } = await db.rpc('agree')
        if (no) throw new Error(no.message)
      }
      onDone()
    } catch (x) {
      setWrong(sorry(x))
      setBusy(false)
    }
  }
  return (
    <Front>
      {wrong && (
        <div className="issue fail" role="alert">
          {wrong}
        </div>
      )}
      <form className="col gap12" onSubmit={(e) => void save(e)}>
        <h2>{joining ? 'Welcome' : 'Choose a new password'}</h2>
        {joining && (
          <p className="small muted">
            Your account is for {me.email}
            {me.role === 'engineer' && !me.firm?.owner && me.firm?.name ? `, as an engineer with ${me.firm.name}` : me.role === 'customer' ? ', as a customer' : ''}. Choose a password to finish.
          </p>
        )}
        {joining && <Text label="Your name" value={name} onChange={setName} />}
        {needsFirm && <Text label="Company" value={company} onChange={setCompany} />}
        <Password label="Choose a password" value={password} onChange={setPassword} />
        {joining && <Agree on={agreed} set={setAgreed} open={setTerms} engineer={me.role === 'engineer'} />}
        <button className="btn primary lg" disabled={busy}>
          {busy ? 'Saving…' : joining ? 'Start' : 'Save it'}
        </button>
      </form>
      {terms && <Terms show={terms} onClose={() => setTerms(undefined)} />}
    </Front>
  )
}

export function Front({ children }: { children: ReactNode }) {
  return (
    <div className="front">
      <div className="front-box">
        <div className="row" style={{ gap: 12 }}>
          <div className="brand-mark">
            <Zap size={26} />
          </div>
          <div>
            <div className="bold" style={{ fontSize: 18 }}>
              EProject
            </div>
            <div className="small muted">Build it. Wire it. Certify it.</div>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}

const Back = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={onClick}>
    Back
  </button>
)

function Agree({ on, set, open, engineer }: { on: boolean; set: (v: boolean) => void; open: (v: 'terms' | 'privacy') => void; engineer: boolean }) {
  return (
    <label className="share-pick">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
      <span className="small">
        I agree to the{' '}
        <button type="button" className="as-link" onClick={() => open('terms')}>
          terms
        </button>{' '}
        and how my{' '}
        <button type="button" className="as-link" onClick={() => open('privacy')}>
          details are used
        </button>
        {engineer ? ', and that the creator of the app can see the builds I make' : ''}.
      </span>
    </label>
  )
}

function Email({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Email">
      <input type="email" value={value} onChange={(e) => onChange(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="none" required />
    </Field>
  )
}

export function Password({ label, value, onChange, known }: { label: string; value: string; onChange: (v: string) => void; known?: boolean }) {
  const [seen, setSeen] = useState(false)
  return (
    <Field label={label}>
      <span className="row" style={{ gap: 6 }}>
        <input className="grow" type={seen ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={known ? 'current-password' : 'new-password'} required />
        <button type="button" className="icon-btn" onClick={() => setSeen(!seen)} aria-label={seen ? 'Hide the password' : 'Show the password'}>
          {seen ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </span>
    </Field>
  )
}
