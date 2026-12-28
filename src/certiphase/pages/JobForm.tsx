// A new job: its number, who it is for, where, what, and who is going. And changing one.

import { Check, Copy, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { book, clashes, usual } from '../data/acts'
import { add, set, theHost, useChoices, useCp, useRow, useRows, useSettings, useTeam } from '../data/store'
import { CLIENT_KIND } from '../model/choices'
import { matches, nextNumber, oneLine, textTo, whatsappTo } from '../model/jobs'
import type { Client, ClientKind, ID, Job } from '../model/types'
import { addDays, at, long, today } from '../model/when'
import { Area, Btn, Card, Chip, Choose, Field, firstName, LinkBtn, Note, Sheet, Text, Toggle, Who } from '../ui/kit'
import { close, go, oops, open, say } from '../ui/nav'
import { type Priced, Pricing, UNPRICED } from './Charges'

export const BLANK: Pick<Client, 'name' | 'kind' | 'contact' | 'phone' | 'phone2' | 'email' | 'address' | 'postcode' | 'notes'> = { name: '', kind: 'home', contact: '', phone: '', phone2: '', email: '', address: '', postcode: '', notes: '' }
export type ClientDraft = typeof BLANK

export function ClientFields({ c, set: to, brief }: { c: ClientDraft; set: (c: ClientDraft) => void; brief?: boolean }) {
  const put = (x: Partial<ClientDraft>) => to({ ...c, ...x })
  return (
    <>
      <div className="cp-two half">
        <Text label="Client name" value={c.name} set={(name) => put({ name })} autoCapitalize="words" />
        <Choose label="Client type" value={c.kind} set={(kind) => put({ kind })} options={Object.entries(CLIENT_KIND) as [ClientKind, string][]} />
      </div>
      {c.kind !== 'home' && <Text label="Contact name" optional value={c.contact} set={(contact) => put({ contact })} />}
      <div className="cp-two half">
        <Text label="Phone" type="tel" value={c.phone} set={(phone) => put({ phone })} />
        {brief ? <Text label="Email" type="email" value={c.email} set={(email) => put({ email })} /> : <Text label="Alternative phone" optional type="tel" value={c.phone2} set={(phone2) => put({ phone2 })} />}
      </div>
      {!brief && <Text label="Email" type="email" value={c.email} set={(email) => put({ email })} />}
      <Area label="Address" rows={3} value={c.address} set={(address) => put({ address })} />
      <div style={{ maxWidth: 190 }}>
        <Text label="Postcode" value={c.postcode} set={(postcode) => put({ postcode: postcode.toUpperCase() })} autoCapitalize="characters" />
      </div>
      {!brief && <Area label="Client notes" optional rows={2} value={c.notes} set={(notes) => put({ notes })} hint="Visible to you and to employees assigned to this client’s jobs" />}
    </>
  )
}
export function ClientForm({ was, done }: { was?: Client; done?: (id: ID) => void }) {
  const [c, setC] = useState<ClientDraft>(was ? { ...BLANK, ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, was[k as keyof ClientDraft]])) } : BLANK)
  const save = () => {
    if (!c.name.trim()) return
    const row = { ...c, name: c.name.trim(), address: c.address.trim(), postcode: c.postcode.trim() }
    const id = was ? was.id : add('clients', row)
    if (was) set('clients', was.id, row)
    close()
    say(was ? 'Saved' : `${row.name} added`)
    done?.(id)
  }
  return (
    <Sheet title={was ? was.name : 'New client'} foot={<Btn as="lead" big disabled={!c.name.trim()} onClick={save}>{was ? 'Save' : 'Add client'}</Btn>}>
      <ClientFields c={c} set={setC} />
    </Sheet>
  )
}

/** Find a client by typing any of it, or add one there and then. */
export function PickClient({ value, set: to, draft, setDraft }: { value: ID | null; set: (id: ID | null) => void; draft?: ClientDraft; setDraft?: (c?: ClientDraft) => void }) {
  const clients = useRows('clients')
  const jobs = useRows('jobs')
  const c = useRow('clients', value)
  const [find, setFind] = useState('')
  const found = useMemo(() => {
    const often = new Map<ID, number>()
    for (const j of jobs) if (j.client_id) often.set(j.client_id, (often.get(j.client_id) ?? 0) + 1)
    return clients.filter((x) => !x.archived && matches(find, x.name, x.contact, x.phone, x.address, x.postcode, x.email)).sort((a, b) => (often.get(b.id) ?? 0) - (often.get(a.id) ?? 0) || a.name.localeCompare(b.name))
  }, [clients, jobs, find])
  if (c)
    return (
      <div className="cp-chosen">
        <div className="cp-grow">
          <div className="cp-b">{c.name}</div>
          <div className="cp-2 cp-sm">{[oneLine(c), c.phone].filter(Boolean).join(' · ') || 'No contact details recorded'}</div>
        </div>
        <Btn small onClick={() => to(null)}>
          Change
        </Btn>
      </div>
    )
  if (draft && setDraft)
    return (
      <Card title="New client" more={<Btn small as="plain" onClick={() => setDraft(undefined)}><X size={15} />Choose existing client</Btn>}>
        <div className="cp-col">
          <ClientFields c={draft} set={setDraft} brief />
        </div>
      </Card>
    )
  return (
    <div className="cp-field">
      <Text label="Client" value={find} set={setFind} placeholder="Search by name, address or phone number" />
      <div className="cp-chips">
        {setDraft && (
          <Chip press={() => setDraft({ ...BLANK, name: find.trim() })}>
            <Plus size={15} />
            {find.trim() && !found.length ? `Add “${find.trim()}”` : 'New client'}
          </Chip>
        )}
        {found.slice(0, find ? 8 : 6).map((x) => (
          <Chip key={x.id} press={() => to(x.id)}>
            {x.name}
            {find && x.postcode && <span className="cp-3">{x.postcode}</span>}
          </Chip>
        ))}
      </div>
    </div>
  )
}

export function NewJob({ client, day, staff, start, like }: { client?: ID; day?: string; staff?: ID[]; start?: string; /** Some of it filled in already. */ like?: Partial<Job> }) {
  const settings = useSettings()
  const choices = useChoices()
  const people = useTeam()
  const host = theHost()
  const taken = useRows('jobs')
  const next = nextNumber(settings)
  const [own, setOwn] = useState<string>()
  const [who, setWho] = useState<ID | null>(client ?? null)
  const [draft, setDraft] = useState<ClientDraft>()
  const [title, setTitle] = useState(like?.title ?? '')
  const [kind, setKind] = useState(like?.kind ?? '')
  const [about, setAbout] = useState(like?.about ?? '')
  const [elsewhere, setElsewhere] = useState(!!(like?.address || like?.site))
  const [site, setSite] = useState({ site: like?.site ?? '', address: like?.address ?? '', postcode: like?.postcode ?? '', contact: like?.contact ?? '', contact_phone: like?.contact_phone ?? '' })
  const [access, setAccess] = useState(like?.access ?? '')
  const [due, setDue] = useState(like?.due_on ?? '')
  const [urgent, setUrgent] = useState(false)
  const [price, setPrice] = useState<Priced>(UNPRICED)
  const [crew, setCrew] = useState<ID[]>(staff ?? [])
  const [on, setOn] = useState(day ?? '')
  const hours = usual(crew[0])
  const [from, setFrom] = useState(start ?? hours.start)
  const [to, setTo] = useState(start ? `${String(Math.min(23, Number(start.slice(0, 2)) + 2)).padStart(2, '0')}${start.slice(2)}` : hours.end)
  const [draw, setDraw] = useState(false)
  const [busy, setBusy] = useState(false)
  const used = own !== undefined && taken.some((j) => j.number.toUpperCase() === own.trim().toUpperCase())
  const wrong = on && from >= to
  const bump = on && crew.length && !wrong ? clashes(crew, at(on, from), at(on, to)) : []
  const ready = (title.trim() || kind) && !used && !wrong && (!draft || draft.name.trim())
  const save = async () => {
    if (!ready) return
    setBusy(true)
    const client_id = draft ? add('clients', { ...draft, name: draft.name.trim() }) : who
    const id = add('jobs', { ...(own?.trim() ? { number: own.trim() } : {}), title: title.trim() || kind, kind, client_id, about: about.trim(), access: access.trim(), due_on: due || null, urgent, staff: crew, ...(elsewhere ? site : {}) })
    if (price.basis === 'hourly') add('money', { id, ...price, quote_pence: null })
    else if (price.quote_pence !== null) add('money', { id, quote_pence: price.quote_pence })
    choices.tasks.forEach((text, sort) => add('tasks', { job_id: id, text, sort }))
    if (on && crew.length) book({ job_id: id, starts: at(on, from), ends: at(on, to), staff: crew })
    if (draw && host.eproject)
      try {
        const { all } = useCp.getState()
        set('jobs', id, { eproject: await host.eproject.make(all.jobs[id], all.clients[client_id ?? '']) })
      } catch (e) {
        oops(e)
      }
    close()
    go('job', { id })
    open(<Made id={id} />)
  }
  return (
    <Sheet
      wide
      title="New job"
      foot={
        <Btn as="lead" big busy={busy} disabled={!ready} onClick={() => void save()}>
          {on && crew.length ? 'Create and schedule' : 'Create job'}
        </Btn>
      }
    >
      {own === undefined ? (
        <div className="cp-chosen">
          <div className="cp-grow">
            <div className="cp-2 cp-sm">Job number</div>
            <div className="cp-h cp-num">{next || '…'}</div>
          </div>
          <Btn small onClick={() => setOwn('')}>Use a different number</Btn>
        </div>
      ) : (
        <div className="cp-row top">
          <div className="cp-grow">
            <Text label="Job number" value={own} set={setOwn} placeholder={next} bad={used && 'This job number is already in use.'} />
          </div>
          <Btn style={{ marginTop: 25 }} onClick={() => setOwn(undefined)}>Use {next}</Btn>
        </div>
      )}
      <PickClient value={who} set={setWho} draft={draft} setDraft={setDraft} />
      <h3 className="cp-part">Job details</h3>
      <div className="cp-two">
        <Text label="Job title" value={title} set={setTitle} placeholder={kind || 'For example, consumer unit replacement'} />
        <Choose label="Job type" value={kind} set={setKind} options={[['', 'Select a type'], ...choices.kinds.map((k): [string, string] => [k, k])]} />
      </div>
      <Area label="Description of work" optional value={about} set={setAbout} placeholder="Scope of work, materials to take and anything agreed with the client" />
      <Text label="Access notes" optional value={access} set={setAccess} placeholder="Key safe code, parking, pets on site" />
      <Toggle on={elsewhere} set={setElsewhere} hint="For example, a landlord’s rental property or a construction site.">
        Site address is different from the client address
      </Toggle>
      {elsewhere && (
        <div className="cp-card cp-col">
          <SiteFields x={site} put={(v) => setSite({ ...site, ...v })} />
        </div>
      )}
      <Pricing value={price} set={(x) => setPrice((was) => ({ ...was, ...x }))} />
      <Text label="Due date" optional type="date" value={due} set={setDue} />
      <Toggle on={urgent} set={setUrgent}>Mark as urgent</Toggle>
      <h3 className="cp-part">Schedule</h3>
      <div className="cp-field">
        <span className="cp-label">Assigned employees<span className="cp-3">Optional</span></span>
        <Who value={crew} set={setCrew} among={people} />
      </div>
      <div className="cp-two">
        <Text label="Date" optional type="date" value={on} set={setOn} hint={!on && <><button type="button" className="cp-link" onClick={() => setOn(today())}>Today</button>{' or '}<button type="button" className="cp-link" onClick={() => setOn(addDays(today(), 1))}>tomorrow</button></>} />
        <div className="cp-two half">
          <Field label="Start">{(id) => <input id={id} type="time" className="cp-input" disabled={!on} value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
          <Field label="End" bad={wrong && 'Must be after the start.'}>{(id) => <input id={id} type="time" className="cp-input" disabled={!on} value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
        </div>
      </div>
      {on && !crew.length && <p className="cp-hint">Select at least one employee to add this visit to the calendar.</p>}
      {bump.map((x) => (
        <Note key={x.staff + x.why}>
          {firstName(people.find((p) => p.id === x.staff))} is {x.why}.
        </Note>
      ))}
      {host.eproject && (
        <Toggle on={draw} set={setDraw} hint="Creates a linked project with the same job number, client and address for drawings, testing and certification.">
          Create an EProject project
        </Toggle>
      )}
    </Sheet>
  )
}
const SiteFields = ({ x, put }: { x: Pick<Job, 'site' | 'address' | 'postcode' | 'contact' | 'contact_phone'>; put: (v: Partial<Pick<Job, 'site' | 'address' | 'postcode' | 'contact' | 'contact_phone'>>) => void }) => (
  <>
    <Text label="Site name" optional value={x.site} set={(site) => put({ site })} placeholder="For example, Flat 3 or Plot 12" />
    <Area label="Site address" rows={2} value={x.address} set={(address) => put({ address })} />
    <div className="cp-two">
      <Text label="Postcode" value={x.postcode} set={(postcode) => put({ postcode: postcode.toUpperCase() })} />
      <Text label="Site contact" optional value={x.contact} set={(contact) => put({ contact })} />
      <Text label="Contact phone" optional type="tel" value={x.contact_phone} set={(contact_phone) => put({ contact_phone })} />
    </div>
  </>
)

/** The job is made: here is its number, and what to tell the customer. */
function Made({ id }: { id: ID }) {
  const j = useRow('jobs', id)
  const c = useRow('clients', j?.client_id)
  const choices = useChoices()
  const v = useRows('visits').find((x) => x.job_id === id)
  if (!j) return null
  const words = `Hello${c?.contact || c?.kind === 'home' ? ` ${c?.contact || c?.name}` : ''}, your ${v ? 'appointment' : 'job'} with ${choices.company.name} is ${v ? `confirmed for ${long(v.starts.slice(0, 10))}` : 'booked'}. Your job number is ${j.number}.${choices.company.phone ? ` If you have any questions, please call ${choices.company.phone}.` : ''}`
  return (
    <Sheet mid title="Job created" foot={<Btn as="lead" onClick={close}>Done</Btn>}>
      <div className="cp-row" style={{ gap: 14 }}>
        <span className="cp-done-mark"><Check size={20} /></span>
        <div className="cp-grow">
          <div className="cp-h cp-num">{j.number}</div>
          <div className="cp-2">{[j.title, c?.name].filter(Boolean).join(' · ')}</div>
        </div>
        <Btn small as="plain" icon="Copy job number" onClick={() => void navigator.clipboard?.writeText(j.number).then(() => say('Job number copied'), () => {})}>
          <Copy size={16} />
        </Btn>
      </div>
      {c?.phone && (
        <div className="cp-field">
          <span className="cp-label">Send confirmation to client</span>
          <div className="cp-btns">
            <LinkBtn href={`${textTo(c.phone)}?&body=${encodeURIComponent(words)}`}>Text message</LinkBtn>
            <LinkBtn href={`${whatsappTo(c.phone)}?text=${encodeURIComponent(words)}`} target="_blank" rel="noreferrer">WhatsApp</LinkBtn>
          </div>
        </div>
      )}
    </Sheet>
  )
}

/** Change what a job is, and where. */
export function EditJob({ job }: { job: Job }) {
  const choices = useChoices()
  const people = useTeam(job.staff)
  const taken = useRows('jobs')
  const [x, setX] = useState({ number: job.number, title: job.title, kind: job.kind, about: job.about, access: job.access, due_on: job.due_on ?? '', urgent: job.urgent, client_id: job.client_id, staff: job.staff, site: job.site, address: job.address, postcode: job.postcode, contact: job.contact, contact_phone: job.contact_phone, hours: job.hours === null ? '' : String(Number(job.hours)) })
  const put = (y: Partial<typeof x>) => setX((was) => ({ ...was, ...y }))
  const [draft, setDraft] = useState<ClientDraft>()
  const used = taken.some((j) => j.id !== job.id && j.number.toUpperCase() === x.number.trim().toUpperCase())
  const save = () => {
    const client_id = draft?.name.trim() ? add('clients', { ...draft, name: draft.name.trim() }) : x.client_id
    set('jobs', job.id, { ...x, client_id, number: x.number.trim() || job.number, title: x.title.trim(), due_on: x.due_on || null, hours: Number(x.hours) || null })
    if (theHost().eproject && job.eproject && x.number.trim() !== job.number) void theHost().eproject!.number(job.eproject, x.number.trim()).catch(() => {})
    close()
    say('Job updated')
  }
  return (
    <Sheet wide title={`Edit ${job.number}`} foot={<Btn as="lead" big disabled={used} onClick={save}>Save changes</Btn>}>
      <div className="cp-two">
        <Text label="Job number" value={x.number} set={(number) => put({ number })} bad={used && 'This job number is already in use.'} />
        <Choose label="Job type" value={x.kind} set={(kind) => put({ kind })} options={[['', 'Not set'], ...[...new Set([...choices.kinds, x.kind].filter(Boolean))].map((k): [string, string] => [k, k])]} />
      </div>
      <Text label="Job title" value={x.title} set={(title) => put({ title })} />
      <PickClient value={x.client_id} set={(client_id) => put({ client_id })} draft={draft} setDraft={setDraft} />
      <div className="cp-field">
        <span className="cp-label">Assigned employees</span>
        <Who value={x.staff} set={(staff) => put({ staff })} among={people} />
      </div>
      <Area label="Description of work" value={x.about} set={(about) => put({ about })} />
      <Text label="Access notes" value={x.access} set={(access) => put({ access })} />
      <h3 className="cp-part">Site, if different from the client address</h3>
      <SiteFields x={x} put={put} />
      <h3 className="cp-part">Planning</h3>
      <div className="cp-two">
        <Text label="Due date" type="date" value={x.due_on} set={(due_on) => put({ due_on })} />
        <Text label="Estimated hours" inputMode="decimal" value={x.hours} set={(hours) => put({ hours })} />
      </div>
      <Toggle on={x.urgent} set={(urgent) => put({ urgent })}>
        Mark as urgent
      </Toggle>
    </Sheet>
  )
}
