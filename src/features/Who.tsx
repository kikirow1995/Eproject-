// Who the work is for. Their details are typed once: after that they are picked from the people already worked for, and
// what is put right on one job can be put right on their others.

import { Mail, MessageSquare, Navigation, Phone, UserRound, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { accountsOn } from '../account/config'
import type { Contact } from '../account/contacts'
import { clientsIn, readTheirs, useTheirs } from '../account/theirs'
import { inOneLine } from '../model/address'
import { clientsOf, findClients, isAllThere, nameKey, only, pickClient, stillSay, withPeople, type Client, type PartyBox } from '../model/party'
import { useStore } from '../model/store'
import type { ID, Party } from '../model/types'
import { who } from '../platform/who'
import { Field, Fold, Text, useLayer } from '../ui/kit'
import '../ui/arrange.css'
import { changeClient, run, showClient } from './jobs'
import './work.css'

/** Whoever is in the account, asked for once: they can be picked before there is a job for them. */
type Person = Pick<Contact, 'name' | 'email' | 'phone' | 'kind'>
let asked: { by: string; got: Promise<Person[]> } | undefined
function fromAccount() {
  const by = who()
  if (asked?.by !== by)
    asked = {
      by,
      got: !__ACCOUNTS__
        ? Promise.resolve([])
        : import('../account/share')
            .then((m) => m.contacts())
            .catch(() => {
              asked = undefined
              return []
            }),
    }
  return asked.got
}

/** Everybody there is a job for, and those there are in the Certiphase part, for whoever has that. */
export function useAllClients(not?: ID): Client[] {
  const index = useStore((s) => s.index)
  const theirs = useTheirs((s) => s.list)
  useEffect(() => void (accountsOn && readTheirs()), [])
  return useMemo(() => clientsIn(not ? index.filter((m) => m.id !== not) : index, theirs), [index, theirs, not])
}

/** Everybody to pick from. A job's own line is left out, so that it does not offer what is being typed on it. `engineers`: them as well, for what is not a job. */
export function useClients(not?: ID, engineers?: boolean): Client[] {
  const list = useAllClients(not)
  const [people, setPeople] = useState<Person[]>([])
  useEffect(() => {
    if (!accountsOn) return
    let live = true
    void fromAccount().then((x) => live && setPeople(x))
    return () => {
      live = false
    }
  }, [])
  return useMemo(() => withPeople(list, engineers ? people : people.filter((c) => c.kind === 'customer')), [list, people, engineers])
}

const jobsWord = (n: number) => `${n} build${n === 1 ? '' : 's'}`

/** What is offered under a box. Escape, or Back on a phone, puts this away and not the dialog it is in. */
function Under({ id, onShut, children }: { id: string; onShut: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const shut = useRef(onShut)
  shut.current = onShut
  useLayer()
  useEffect(() => {
    // low down in a dialog, it is brought into sight
    box.current?.scrollIntoView({ block: 'nearest' })
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      shut.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  return (
    <div ref={box} id={id} className="client-list" role="listbox" aria-label="People you have worked for">
      {children}
    </div>
  )
}

/**
 * The boxes for a client. The people already worked for come up under the name as it is typed, and picking one fills in
 * the rest.
 */
export function WhoBox(props: {
  value: Party
  /** `box`: the one being typed in, so that it is one step of Undo. None where somebody was picked. */
  onChange: (v: Party, box?: PartyBox) => void
  /** The job they are on, once there is one: their other jobs can then be put right with it. */
  job?: ID
  /** Only the name is open, and the rest is a line that opens out. */
  folded?: boolean
  /** Their own address is asked for somewhere else. */
  noAddress?: boolean
  /** What to call it, where the address of the work is asked for beside it. */
  addressIs?: string
  label?: string
  /** It could be an engineer. */
  engineers?: boolean
}) {
  const { value: v, job, noAddress } = props
  const list = useClients(job, props.engineers)
  const [up, setUp] = useState(false)
  const [at, setAt] = useState(-1)
  const [was, setWas] = useState<Party>()
  // what they were before anything was changed here, and what they are now that the box has been left
  const [first, setFirst] = useState(v)
  const [left, setLeft] = useState(v)
  const box = useRef<HTMLDivElement>(null)
  const id = useId()
  const hits = up ? findClients(list, v.name).filter((c) => !isAllThere(v, c)) : []
  const shown = hits.length > 0
  const put = (b: PartyBox) => (x: string) => props.onChange({ ...v, [b]: x }, b)
  const take = (c: Client) => {
    const next = pickClient(v, c, list)
    setUp(false)
    setAt(-1)
    // there is only something to undo where more than the rest of the name was filled in
    setWas(isAllThere({ ...v, name: next.name }, next) ? undefined : v)
    setFirst(next)
    setLeft(next)
    props.onChange(next)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (!shown) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setAt(e.key === 'ArrowDown' ? (at + 1) % hits.length : (at < 1 ? hits.length : at) - 1)
    } else if (e.key === 'Enter' && hits[at]) {
      e.preventDefault()
      take(hits[at])
    } else if (e.key === 'Tab') setUp(false)
  }
  const reach = [v.phone, v.email, noAddress ? '' : inOneLine(v.address, v.postcode)].map((x) => x.trim()).filter(Boolean).join(' · ')
  const rest = (
    <div className="grid c2">
      <Text label="Phone" type="tel" value={v.phone} onChange={put('phone')} />
      <Text label="Email" type="email" value={v.email} onChange={put('email')} />
      {!noAddress && (
        <>
          <Text label={props.addressIs ?? 'Address'} className="span2" area rows={2} value={v.address} onChange={put('address')} />
          <Text label={props.addressIs ? 'Their postcode' : 'Postcode'} value={v.postcode} onChange={put('postcode')} />
        </>
      )}
    </div>
  )
  return (
    <div ref={box} className="col gap12" onBlur={(e) => !box.current?.contains(e.relatedTarget) && setLeft(v)}>
      <div className="client-name">
        <Field label={props.label ?? 'Name'}>
          <input
            value={v.name}
            autoComplete="off"
            role="combobox"
            aria-expanded={shown}
            aria-controls={shown ? id : undefined}
            aria-activedescendant={hits[at] ? `${id}-${at}` : undefined}
            aria-autocomplete="list"
            onChange={(e) => {
              setUp(true)
              setAt(-1)
              setWas(undefined)
              put('name')(e.target.value)
            }}
            // with nothing in it yet, the last few are there to be tapped
            onFocus={() => !v.name.trim() && setUp(true)}
            onBlur={() => window.setTimeout(() => setUp(false), 180)}
            onKeyDown={onKeyDown}
          />
        </Field>
        {shown && (
          <Under id={id} onShut={() => setUp(false)}>
            {hits.map((c, i) => (
              <button key={`${nameKey(c.name)}:${c.email}`} id={`${id}-${i}`} type="button" role="option" aria-selected={i === at} tabIndex={-1} className={`client-pick ${i === at ? 'on' : ''}`} onPointerDown={(e) => e.preventDefault()} onClick={() => take(c)}>
                <UserRound size={16} />
                <span className="paper-words">
                  <span className="bold two-lines">{c.name || c.email}</span>
                  <span className="tiny muted two-lines">{[c.jobs.length ? jobsWord(c.jobs.length) : c.there ? 'In Certiphase' : 'In your account', inOneLine(c.address, c.postcode) || c.phone || (c.name && c.email)].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            ))}
          </Under>
        )}
      </div>
      {was && (
        <div className="note-line soft" role="status">
          <span className="small">Filled in from what you have for them.</span>
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setWas(undefined)
              setFirst(was)
              setLeft(was)
              props.onChange(was)
            }}
          >
            Undo
          </button>
        </div>
      )}
      {props.folded ? (
        <Fold title={noAddress ? 'Phone and email' : 'Phone, email and address'} say={reach}>
          {rest}
        </Fold>
      ) : (
        rest
      )}
      {job && <Others job={job} was={first} now={left} onDone={() => setFirst(left)} />}
    </div>
  )
}

/** Their other jobs that still have what was just changed, to be changed as well if that is wanted. */
function Others({ job, was, now, onDone }: { job: ID; was: Party; now: Party; onDone: () => void }) {
  const index = useStore((s) => s.index)
  const { jobs, boxes } = useMemo(() => stillSay(index, job, was, now), [index, job, was, now])
  const n = jobs.length
  if (!n) return null
  return (
    <div className="note-line soft" role="status">
      <span className="small">{n === 1 ? 'Another build for them says' : `${n} other builds for them say`} something else.</span>
      <button
        type="button"
        className="btn sm"
        onClick={() => {
          onDone()
          run(changeClient(jobs, only(now, boxes)))
        }}
      >
        Change {n === 1 ? 'that' : 'those'} too
      </button>
      <button type="button" className="icon-btn sm" onClick={onDone} aria-label="Leave them as they are" title="Leave them as they are">
        <X size={15} />
      </button>
    </div>
  )
}

/** From a heading with somebody's name on it, to all there is for them. */
export const AllForThem = ({ name }: { name: string }) => (
  <button type="button" className="btn sm ghost" aria-label={`Everything for ${name}`} onClick={() => showClient(name)}>
    Everything for them
  </button>
)

/** Ring, write to, or set off for whoever or wherever it is. */
export function Reach({ phone, email, address, name }: { phone?: string; email?: string; address?: string; /** Whose page to go to, where there is more to see than this job. */ name?: string }) {
  const index = useStore((s) => s.index)
  const more = useMemo(() => (name && nameKey(name) ? clientsOf(index).find((c) => nameKey(c.name) === nameKey(name))?.jobs.length : 0) ?? 0, [index, name])
  if (!phone?.trim() && !email?.trim() && !address?.trim() && more < 2) return null
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      {phone?.trim() && (
        <>
          <a className="btn" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
            <Phone size={16} /> Call
          </a>
          <a className="btn" href={`sms:${phone.replace(/[^\d+]/g, '')}`}>
            <MessageSquare size={16} /> Text
          </a>
        </>
      )}
      {email?.trim() && (
        <a className="btn" href={`mailto:${email.trim()}`}>
          <Mail size={16} /> Email
        </a>
      )}
      {address?.trim() && (
        <a className="btn" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.replace(/\s*\n\s*/g, ', '))}`} target="_blank" rel="noreferrer">
          <Navigation size={16} /> Directions
        </a>
      )}
      {more > 1 && (
        <button type="button" className="btn" onClick={() => showClient(name!)}>
          <UserRound size={16} /> {more === 2 ? 'Both' : `All ${more}`} builds for them
        </button>
      )}
    </div>
  )
}
