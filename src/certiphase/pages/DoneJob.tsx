// A job that was done before it was put in here: what was done, who for, when, the hours, the materials and the price, all on one
// sheet. It gets its job number like any other and is completed from the start, with nothing to schedule, and the next thing that
// comes up is its invoice, or the report on it.

import { Camera, ImagePlus, Plus, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { billNow, type ClientDraft, makeDone, type Priced, UNPRICED } from '../data/doing'
import { type Ready, ready } from '../data/files'
import { useChoices, useCp, useHas, useMe, useRows, useTeam } from '../data/store'
import { ratesThere } from '../data/usual'
import { costOf, forTime, termsOf, vatOn, withMarkup } from '../model/charge'
import { LONGEST } from '../model/figures'
import { total } from '../model/hours'
import { pounds, vatAt } from '../model/money'
import type { Day, ID } from '../model/types'
import { brief, dayOf, span, today } from '../model/when'
import { Area, Btn, Choose, Field, firstName, Note, numberIn, Pounds, Sheet, Text, Toggle } from '../ui/kit'
import { go, oops, open, say, useShut } from '../ui/nav'
import { FileBtn, HELD } from '../ui/photos'
import { percent, Pricing } from './Charges'
import { InvoicePaper, ReportSheet } from './later'
import { JobNumber, PickClient, showWrong, SiteFields, useJobNumber } from './JobForm'
import { HoursBox } from './Times'

interface Hours {
  key: number
  staff: ID
  on: Day
  mins?: number
}
interface Used {
  key: number
  name: string
  qty: string
  pence: number | null
}
/** One thing in a list that is filled in as it is made, with the way to take it out. */
export const Entry = ({ children, out, what, more }: { children: ReactNode; out?: () => void; what: string; /** What else can be done with it. */ more?: ReactNode }) => (
  <li className="cp-entry">
    <div className="cp-entry-boxes">{children}</div>
    <div className="cp-entry-does">
      {out && <Btn small as="plain" icon={`Remove ${what}`} onClick={out}><X size={17} /></Btn>}
      {more}
    </div>
  </li>
)
let last = 0

/** `then`: what comes up once it is saved. */
export function DoneJob({ client, then = 'invoice' }: { client?: ID; then?: 'invoice' | 'report' }) {
  const me = useMe()
  const team = useTeam()
  // anybody else's hours are theirs to put in, or the creator's
  const people = me.boss ? team : team.filter((p) => p.id === me.id)
  const choices = useChoices()
  const every = useRows('times')
  const full = useCp((s) => s.full)
  const wide = useHas('invoices')
  const [own, setOwn] = useState<string>()
  const { next, used: taken } = useJobNumber(own)
  const [who, setWho] = useState<ID | null>(client ?? null)
  const [draft, setDraft] = useState<ClientDraft>()
  const typed = useState('')
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState('')
  const [about, setAbout] = useState('')
  const [elsewhere, setElsewhere] = useState(false)
  const [site, setSite] = useState({ site: '', address: '', postcode: '', contact: '', contact_phone: '' })
  const [on, setOn] = useState<Day>(today())
  const [hours, setHours] = useState<Hours[]>([{ key: ++last, staff: me.id, on: today() }])
  const [used, setUsed] = useState<Used[]>([])
  const [price, setPrice] = useState<Priced>(UNPRICED)
  const [po, setPo] = useState('')
  const [photos, setPhotos] = useState<(Ready & { url: string })[]>([])
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState<'save' | 'then'>()
  const made = useRef<string[]>([])
  useEffect(() => () => made.current.forEach((u) => URL.revokeObjectURL(u)), [])
  const shut = useShut()

  const put = (key: number, x: Partial<Hours>) => setHours(hours.map((h) => (h.key === key ? { ...h, ...x } : h)))
  const putUsed = (key: number, x: Partial<Used>) => setUsed(used.map((u) => (u.key === key ? { ...u, ...x } : u)))
  const finish = (day: Day) => {
    // the hours go with the day that it was finished until they are given another
    setHours(hours.map((h) => (h.on === on || h.on > day ? { ...h, on: day } : h)))
    setOn(day)
  }
  const did = hours.filter((h) => h.mins)
  const long = hours.some((h) => h.mins !== undefined && (h.mins <= 0 || h.mins > LONGEST))
  const late = hours.some((h) => h.mins && h.on > on)
  const things = used.filter((u) => u.name.trim())
  const nameless = used.some((u) => !u.name.trim() && u.pence)

  // what it comes to, as the invoice will have it
  const hourly = price.basis === 'hourly'
  const terms = termsOf(price)
  const labour = did.reduce((n, h) => n + forTime(h.mins!, terms.rate), 0)
  const materials = things.reduce((n, u) => n + withMarkup(costOf({ pence: u.pence, qty: numberIn(u.qty) ?? 0 }), terms.markup), 0)
  const usual = ratesThere()
  const rate = hourly ? terms.vat : full && usual?.own && usual.vat_rate ? usual.vat_rate : null
  const net = hourly ? labour + materials : Number(price.quote_pence ?? 0)
  const vat = hourly ? vatOn(net, terms) : rate ? vatAt(net, rate) : 0

  const called = title.trim() || kind || about.trim().split('\n')[0].slice(0, 80)
  const ready_ = !!called && !taken && !long && !late && !nameless && (draft ? !!draft.name.trim() : !!who || !typed[0].trim())
  const save = async (goOn: boolean) => {
    if (!ready_ || (goOn && then === 'invoice' && net <= 0)) {
      setTried(goOn ? 'then' : 'save')
      return showWrong()
    }
    setBusy(true)
    const done = await makeDone({
      job: { ...(own?.trim() ? { number: own.trim() } : {}), title: called, kind, about: about.trim() === called ? '' : about.trim(), ...(elsewhere ? site : {}) },
      client: draft ?? who, price, po_number: po, on, photos,
      hours: did.map((h) => ({ staff: h.staff, on: h.on, mins: h.mins! })),
      materials: things.map((u) => ({ name: u.name, qty: numberIn(u.qty) || 1, pence: u.pence })),
    }, oops)
    const bill = goOn && then === 'invoice' ? billNow(done.id) : undefined
    const { number } = useCp.getState().all.jobs[done.id]
    shut()
    go('job', { id: done.id, ...(bill ? { tab: 'money' } : {}) })
    if (bill) open(<InvoicePaper job={done.id} charge={bill.charge} />)
    else if (goOn) open(<ReportSheet job={useCp.getState().all.jobs[done.id]} />)
    say(`${number} added as completed${bill ? ', and invoiced' : ''}`, {
      name: 'Undo',
      act: () => {
        try {
          bill?.back()
          done.back()
          go('jobs')
        } catch (e) {
          oops(e)
        }
      },
    })
  }
  const take = async (files: File[]) => {
    for (const f of files)
      try {
        const r = await ready(f)
        const url = URL.createObjectURL(r.small ?? r.full)
        made.current.push(url)
        setPhotos((p) => [...p, { ...r, url }])
      } catch (e) {
        oops(e)
      }
  }
  return (
    <Sheet
      wide
      title="Job already completed"
      loses={!busy && !!(title.trim() || about.trim() || draft || did.length || things.length || price.quote_pence || photos.length)}
      foot={
        <>
          <Btn big disabled={busy} onClick={() => void save(false)}>Save only</Btn>
          <Btn as="lead" big busy={busy} onClick={() => void save(true)}>{then === 'invoice' ? 'Save and invoice' : 'Save and create report'}</Btn>
        </>
      }
    >
      <JobNumber own={own} set={setOwn} next={next} used={taken} />
      <PickClient value={who} set={setWho} draft={draft} setDraft={setDraft} tried={!!tried} typed={typed} />
      <h3 className="cp-part">What was completed</h3>
      <div className="cp-two wide">
        <Text label="Job title" value={title} set={setTitle} placeholder={kind || 'For example, consumer unit replaced'} bad={!!tried && !called && 'Enter a title, or say what was done.'} />
        <Choose label="Job type" value={kind} set={setKind} options={[['', 'Select a type'], ...choices.kinds.map((k): [string, string] => [k, k])]} />
      </div>
      <Area label="Work carried out" optional value={about} set={setAbout} placeholder="What was done, in your own words" hint={wide ? 'This goes on the invoice and in the job report.' : 'This goes in the job report.'} />
      <div className="cp-two half">
        <Text label="Date completed" type="date" value={on} max={today()} set={(v) => v && finish(v)} />
        <Text label="Their PO number" optional value={po} set={(v) => setPo(v.slice(0, 60))} />
      </div>
      <Toggle on={elsewhere} set={setElsewhere} hint="For example, a landlord’s rental property or a construction site.">
        Site address is different from the client address
      </Toggle>
      {elsewhere && <div className="cp-card cp-col"><SiteFields x={site} put={(v) => setSite({ ...site, ...v })} /></div>}

      <h3 className="cp-part">Hours</h3>
      {hours.length > 0 && (
        <ul className="cp-entries">
          {hours.map((h) => {
            const had = h.mins ? every.filter((t) => t.staff_id === h.staff && !!t.ends && dayOf(t.starts) === h.on) : []
            return (
              <Entry key={h.key} what="hours" out={() => setHours(hours.filter((x) => x !== h))}>
                <div className="two"><Choose label="Employee" value={h.staff} set={(staff) => put(h.key, { staff })} options={people.map((p): [string, string] => [p.id, p.id === me.id ? `${p.name} (you)` : p.name])} /></div>
                <Text label="Date" type="date" value={h.on} max={on} set={(v) => v && put(h.key, { on: v })} />
                <Field label="Hours" bad={h.mins !== undefined && (h.mins <= 0 || h.mins > LONGEST) && 'For example, 7.5.'}>{(id) => <HoursBox id={id} mins={h.mins} set={(mins) => put(h.key, { mins })} />}</Field>
                {had.length > 0 && <p className="cp-hint all">{h.staff === me.id ? 'You have' : `${firstName(people.find((p) => p.id === h.staff))} has`} {span(total(had))} on {brief(h.on)} already. These hours are as well as that.</p>}
              </Entry>
            )
          })}
        </ul>
      )}
      {late && <Note>The hours cannot be after the day that the job was completed.</Note>}
      <div><Btn small onClick={() => setHours([...hours, { key: ++last, staff: hours.at(-1)?.staff ?? me.id, on }])}><Plus size={16} />{hours.length ? 'Add more hours' : 'Add hours'}</Btn></div>

      <h3 className="cp-part">Materials</h3>
      {used.length > 0 && (
        <ul className="cp-entries">
          {used.map((u) => (
            <Entry key={u.key} what="material" out={() => setUsed(used.filter((x) => x !== u))}>
              <div className="two"><Text label="Item" value={u.name} set={(name) => putUsed(u.key, { name })} placeholder="RCBO 32 A type A" bad={!!tried && !u.name.trim() && !!u.pence && 'Enter what it is.'} /></div>
              <Text label="Quantity" inputMode="decimal" value={u.qty} set={(qty) => /^\d*\.?\d*$/.test(qty) && putUsed(u.key, { qty })} />
              <Pounds label="Cost of each" value={u.pence} set={(pence) => putUsed(u.key, { pence })} />
            </Entry>
          ))}
        </ul>
      )}
      <div className="cp-row wrap">
        <Btn small onClick={() => setUsed([...used, { key: ++last, name: '', qty: '1', pence: null }])}><Plus size={16} />Add material</Btn>
        <span className="cp-hint">{hourly ? 'What you paid. The mark-up goes on top.' : 'What you paid, to see what the job made. It is not on the invoice.'}</span>
      </div>

      <h3 className="cp-part">Price</h3>
      <Pricing value={price} set={(x) => setPrice((was) => ({ ...was, ...x }))} />
      {net > 0 && (
        <dl className="cp-dl cp-sums cp-sum">
          {hourly && <><dt>Labour</dt><dd>{pounds(labour)}</dd><dt>Materials</dt><dd>{pounds(materials)}</dd></>}
          {vat > 0 && <><dt>VAT at {percent(rate)}</dt><dd>{pounds(vat)}</dd></>}
          <dt className="cp-h">Invoice total</dt><dd className="cp-h">{pounds(net + vat)}</dd>
        </dl>
      )}
      {tried === 'then' && then === 'invoice' && net <= 0 && <Note as="bad"><span role="alert">{hourly ? 'Enter the hourly rate, and the hours or the materials, for there to be something to invoice.' : 'Enter the agreed price for the invoice, or press Save only and add it later.'}</span></Note>}

      <h3 className="cp-part">Photos</h3>
      {photos.length > 0 && (
        <div className="cp-shots">
          {photos.map((p, i) => (
            <div key={p.url} className="cp-shot">
              <img src={p.url} alt={`Photo ${i + 1}`} />
              <button type="button" className="cp-shot-off" aria-label={`Remove photo ${i + 1}`} title="Remove" onClick={() => setPhotos(photos.filter((x) => x !== p))}><X size={16} /></button>
            </div>
          ))}
        </div>
      )}
      <div className="cp-btns">
        {HELD && <FileBtn small take={take} camera><Camera size={16} />Take photo</FileBtn>}
        <FileBtn small take={take}><ImagePlus size={16} />Add photos</FileBtn>
      </div>
    </Sheet>
  )
}
