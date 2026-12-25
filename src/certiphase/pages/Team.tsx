// The people who work here: the creator adds them, and each has a page of their own.

import { Copy, KeyRound, MessageSquare, Phone, Send, Share2, UserPlus, UserRoundCheck, UserRoundX } from 'lucide-react'
import { useMemo, useState } from 'react'
import { accounts, set, sync, theHost, useCp, useMe, useRows } from '../data/store'
import type { Account } from '../data/backend'
import { callTo, textTo, whatsappTo } from '../model/jobs'
import { weekFor } from '../model/hours'
import type { ID, Staff } from '../model/types'
import { addDays, ago, running, span, today } from '../model/when'
import { whereIs } from '../model/whereabouts'
import { useWidth } from '../ui/brand'
import { Btn, Card, Empty, Face, Field, firstName, Head, Item, LinkBtn, Note, Pill, Sheet, sure, Text, Toggle, useAsked, useNow } from '../ui/kit'
import { close, go, oops, open, say } from '../ui/nav'

const byName = (a: Staff, b: Staff) => Number(b.boss) - Number(a.boss) || a.name.localeCompare(b.name)

export function Team() {
  const me = useMe()
  const staff = useRows('staff')
  const [ref, w] = useWidth<HTMLDivElement>()
  const here = useMemo(() => staff.filter((s) => s.active).sort(byName), [staff])
  const gone = useMemo(() => staff.filter((s) => !s.active).sort(byName), [staff])
  return (
    <div className="cp-page" ref={ref}>
      <Head title={me.boss ? 'Employees' : 'Contacts'}>
        {me.boss && (
          <Btn as="lead" onClick={() => open(<AddPerson />)}>
            <UserPlus size={17} />
            Add employee
          </Btn>
        )}
      </Head>
      <Card className="none">
        {me.boss && w > 760 ? (
          <div className="cp-table-wrap">
            <table className="cp-table">
              <thead><tr><th>Employee</th><th>Status</th><th>Current activity</th><th className="n">Hours this week</th><th>Phone</th></tr></thead>
              <tbody>{here.map((s) => <Member key={s.id} s={s} table />)}</tbody>
            </table>
          </div>
        ) : (
          <div className="cp-list">{here.map((s) => (me.boss ? <Member key={s.id} s={s} /> : <Contact key={s.id} s={s} />))}</div>
        )}
      </Card>
      {me.boss && here.length === 1 && (
        <Card>
          <Empty icon={<UserPlus />} title="No employees added">
            Add your employees to assign jobs and give them access to the app. Only you can add employees, and there is no charge.
          </Empty>
        </Card>
      )}
      {me.boss && gone.length > 0 && (
        <Card className="none" title="Former employees">
          <div className="cp-list">
            {gone.map((s) => (
              <button type="button" className="cp-item" key={s.id} onClick={() => go('person', { id: s.id })}>
                <Face who={s.id} />
                <span className="cp-b cp-grow">{s.name}</span>
                <span className="cp-3 cp-sm">Access removed</span>
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}

/** Ways to get hold of somebody. */
export const Reach = ({ phone, words }: { phone: string; words?: boolean }) =>
  phone ? (
    <>
      <LinkBtn small={!words} href={callTo(phone)} icon={words ? undefined : 'Call'}><Phone size={16} />{words && 'Call'}</LinkBtn>
      <LinkBtn small={!words} href={textTo(phone)} icon={words ? undefined : 'Text message'}><MessageSquare size={16} />{words && 'Text'}</LinkBtn>
      <LinkBtn small={!words} href={whatsappTo(phone)} target="_blank" rel="noreferrer" icon={words ? undefined : 'WhatsApp'}><Send size={16} />{words && 'WhatsApp'}</LinkBtn>
    </>
  ) : null

/** A line for one of them: where they are now, and how much of the week they have done. */
function Member({ s, table }: { s: Staff; table?: boolean }) {
  const all = useCp((x) => x.all)
  const times = useRows('times')
  const now = useNow()
  const w = whereIs(all, s.id, new Date(now).toISOString())
  const hours = weekFor(times, s.id, today(), now).hours
  const show = () => go('person', { id: s.id })
  const state = <Pill look={w.on ? 'good' : w.off ? 'warn' : 'line'}>{w.on ? 'Clocked in' : w.off ? 'On leave' : 'Not clocked in'}</Pill>
  const doing = w.on ? [w.words, running(now - Date.parse(w.on.starts)).slice(0, -3)].join(', ') : w.words
  const title = s.title || (s.boss ? 'Creator' : 'No job title')
  if (table)
    return (
      <tr className="press" onClick={show}>
        <th>
          <button type="button" className="cp-row" onClick={(e) => (e.stopPropagation(), show())}>
            <Face who={s.id} />
            <span><span style={{ display: 'block' }}>{s.name || 'Name not entered'}</span><span className="cp-2 cp-sm cp-plain">{title}</span></span>
          </button>
        </th>
        <td>{state}</td>
        <td className="cut"><span>{doing}</span>{w.under && <span className="cp-2 cp-sm">{w.under}</span>}</td>
        <td className="n">{span(hours)}</td>
        <td onClick={(e) => e.stopPropagation()}>{s.phone ? <a className="cp-link cp-num" href={callTo(s.phone)}>{s.phone}</a> : <span className="cp-3">Not entered</span>}</td>
      </tr>
    )
  return (
    <Item press={show}>
      <Face who={s.id} />
      <span className="cp-grow">
        <span className="cp-b" style={{ display: 'block' }}>{s.name || 'Name not entered'}</span>
        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>{w.on || w.off ? doing : title}</span>
      </span>
      {state}
    </Item>
  )
}
function Contact({ s }: { s: Staff }) {
  const me = useMe()
  return (
    <Item>
      <Face who={s.id} />
      <span className="cp-grow">
        <span className="cp-b" style={{ display: 'block' }}>{s.name}</span>
        <span className="cp-2 cp-sm">{[s.title || (s.boss ? 'Manager' : ''), s.id === me.id && 'You'].filter(Boolean).join(' · ')}</span>
      </span>
      {s.id !== me.id && s.phone && <span className="cp-row tight"><Reach phone={s.phone} /></span>}
    </Item>
  )
}

/** Their own link, and ways of getting it to them. `lost`: they have joined already, and it is for a new password. */
export function SendLink({ link, name, phone, lost }: { link: string; name: string; phone: string; lost?: boolean }) {
  const words = lost
    ? `Hi ${firstName({ name })}, use this link to set a new password for the Certiphase app: ${link}`
    : `Hi ${firstName({ name })}, you have been invited to the Certiphase app for your jobs, calendar, timesheets and leave. Use this link to set your password and sign in: ${link}`
  return (
    <div className="cp-col">
      <div className="cp-link-box cp-words">{link}</div>
      <div className="cp-btns">
        <Btn as="lead" onClick={() => void navigator.clipboard?.writeText(link).then(() => say('Link copied'), () => say('Select the link to copy it.'))}>
          <Copy size={16} />
          Copy link
        </Btn>
        {phone && <LinkBtn href={`${whatsappTo(phone)}?text=${encodeURIComponent(words)}`} target="_blank" rel="noreferrer"><Send size={16} />WhatsApp</LinkBtn>}
        {phone && <LinkBtn href={`${textTo(phone)}?&body=${encodeURIComponent(words)}`}><MessageSquare size={16} />Text message</LinkBtn>}
        {typeof navigator.share === 'function' && window.top === window.self && <Btn onClick={() => void navigator.share({ text: words }).catch(() => {})}><Share2 size={16} />Share</Btn>}
      </div>
      <p className="cp-hint">This link is for {firstName({ name })} only{lost ? '. It can be used once and expires after 24 hours.' : ' and expires after two weeks.'} Do not share it with anyone else.</p>
    </div>
  )
}

export function AddPerson() {
  const [x, setX] = useState({ name: '', email: '', title: '', phone: '', started: today() })
  const [byHand, setByHand] = useState(true)
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState('')
  const [made, setMade] = useState<{ id: ID; link?: string; already?: boolean }>()
  const staff = useRows('staff')
  const host = theHost()
  const { got } = useAsked(accounts, [])
  // engineers who are in the creator's own company in EProject already
  const known = (got ?? []).filter((a) => a.open && !staff.some((s) => s.id === a.id))
  const good = x.name.trim() && /^\S+@\S+\.\S+$/.test(x.email.trim())
  const save = async () => {
    if (!good || busy) return
    setBusy(true)
    setWrong('')
    try {
      const r = await host.backend.invite({ email: x.email.trim(), name: x.name.trim(), link: byHand })
      setMade(r)
      await sync()
      if (r.id) {
        set('staff', r.id, { name: x.name.trim(), title: x.title.trim(), phone: x.phone.trim(), colour: staff.length % 8 })
        set('people', r.id, { started_on: x.started || null })
      }
    } catch (e) {
      setWrong((e as Error).message)
    }
    setBusy(false)
  }
  if (made)
    return (
      <Sheet loses={false} title="Employee added" foot={<Btn as="lead" big onClick={() => (close(), go('person', { id: made.id, tab: 'details' }))}>Complete employee details</Btn>}>
        {made.already ? <Note as="good">This person already has an account and can sign in with their existing password.</Note> : made.link ? (
          <>
            <p>Send this link to the employee. They use it to set a password and sign in.</p>
            <SendLink link={made.link} name={x.name} phone={x.phone} />
          </>
        ) : (
          <Note as="good">An invitation has been sent to {x.email.trim()}. If it does not arrive, ask them to check their junk folder, or create a link from their profile.</Note>
        )}
      </Sheet>
    )
  return (
    <Sheet
      title="Add employee"
      form={() => void save()}
      foot={
        <Btn as="lead" big busy={busy} disabled={!good} onClick={() => void save()}>
          {byHand ? 'Create sign-in link' : 'Send invitation'}
        </Btn>
      }
    >
      {known.length > 0 && (
        <div className="cp-field">
          <span className="cp-label">Existing EProject users</span>
          <div className="cp-chips">
            {known.map((a) => (
              <button key={a.id} type="button" className="cp-chip" onClick={() => setX({ ...x, email: a.email })}>{a.email}</button>
            ))}
          </div>
        </div>
      )}
      <Text label="Full name" value={x.name} set={(name) => setX({ ...x, name })} autoCapitalize="words" autoFocus />
      <Text label="Email address" type="email" value={x.email} set={(email) => setX({ ...x, email })} hint="Used to sign in." />
      <div className="cp-two half">
        <Text label="Job title" optional value={x.title} set={(title) => setX({ ...x, title })} placeholder="Electrician" />
        <Text label="Phone" optional type="tel" value={x.phone} set={(phone) => setX({ ...x, phone })} />
      </div>
      <Field label="Start date" hint="Used to calculate holiday entitlement for the current leave year.">
        {(id) => <input id={id} type="date" className="cp-input" max={addDays(today(), 366)} value={x.started} onChange={(e) => setX({ ...x, started: e.target.value })} />}
      </Field>
      <Toggle on={byHand} set={setByHand} hint={byHand ? 'You can send the link by text message, WhatsApp or email.' : 'An invitation will be emailed to them.'}>
        Create a link to send myself
      </Toggle>
      <Note as="info">Employees can only see their own jobs, calendar, timesheets, leave and bonuses. They cannot see prices, other employees’ records or the rest of EProject unless you grant access.</Note>
      {wrong && <Note as="bad">{wrong}</Note>}
    </Sheet>
  )
}

/** Their way in: whether they have joined, a new link, the rest of the app, and shutting them out. */
export function Access({ s }: { s: Staff }) {
  const host = theHost()
  const { got, wrong, again } = useAsked(accounts, [s.id])
  const a: Account | undefined = got?.find((x) => x.id === s.id)
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState('')
  const doing = async (what: string, act: () => Promise<unknown>, words?: string) => {
    setBusy(what)
    try {
      await act()
      await sync()
      if (words) say(words)
      again()
    } catch (e) {
      oops(e)
    }
    setBusy('')
  }
  if (s.boss) return null
  return (
    <Card title="App access" more={a && (a.joined ? <Pill look="good">Active</Pill> : <Pill look="warn">Invitation pending</Pill>)}>
      <div className="cp-col">
        {wrong && !a && <Note>{wrong}</Note>}
        {a && (
          <dl className="cp-dl">
            <dt>Email</dt>
            <dd>{a.email}</dd>
            <dt>Last signed in</dt>
            <dd>{a.seen_at ? ago(a.seen_at) : 'Never'}</dd>
            {host.door && <><dt>Sign-in address</dt><dd className="cp-words">{host.door.replace(/^https?:\/\//, '')}</dd></>}
          </dl>
        )}
        {link ? (
          <SendLink link={link} name={s.name} phone={s.phone} lost={a?.joined} />
        ) : (
          s.active && (
            <Btn busy={busy === 'link'} onClick={() => void doing('link', async () => setLink(await host.backend.link(s.id)))}>
              <KeyRound size={16} />
              {a?.joined ? 'Create password reset link' : 'Create new sign-in link'}
            </Btn>
          )
        )}
        {a && s.active && host.eproject && (
          <Toggle
            on={a.engineer}
            set={(on) =>
              on
                ? sure({ title: `Give ${firstName(s)} access to EProject?`, children: 'They will be able to open all of your EProject projects for drawings, testing and certification. There is no charge, and you can remove access at any time.', yes: 'Give access', act: () => void doing('in', () => host.backend.access(s.id, true), 'EProject access granted') })
                : void doing('in', () => host.backend.access(s.id, false), 'EProject access removed')
            }
            hint="For drawings, testing and issuing certificates."
          >
            Access to EProject
          </Toggle>
        )}
        {s.active ? (
          <Btn
            as="bad"
            busy={busy === 'shut'}
            onClick={() => sure({ title: `Remove access for ${firstName(s)}?`, children: 'They will be signed out and will not be able to sign in again. Their job records are kept, and you can restore access at any time.', yes: 'Remove access', as: 'stop', act: () => void doing('shut', () => host.backend.shut(s.id, true), `Access removed for ${firstName(s)}`) })}
          >
            <UserRoundX size={16} />
            Remove employee access
          </Btn>
        ) : (
          <Btn as="lead" busy={busy === 'shut'} onClick={() => void doing('shut', () => host.backend.shut(s.id, false), `Access restored for ${firstName(s)}`)}>
            <UserRoundCheck size={16} />
            Restore access
          </Btn>
        )}
      </div>
    </Card>
  )
}
