// The parts of the certificate editor that are boxes to fill in, and what was
// found on the day. Each box carries a `data-f` mark so the check before issue
// can take the user straight to it.

import { BookOpen, Camera, DatabaseZap, Plus, Trash2 } from 'lucide-react'
import { createContext, memo, use, useCallback, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { PhotosOn } from '../features/Photos'
import { today } from '../model/ops'
import { useListed } from '../model/testerlist'
import { photosOn } from '../model/photos'
import { useProject, useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { Toggle } from '../ui/kit'
import { answersOf, isFact, isPressed, mayBeToday, onOneLine, pickMany, toneOf, withUnit } from './answers'
import { Area, Chips } from './Area'
import './certs.css'
import { Sets } from './DetailBoxes'
import { addMonths, intervalMonths } from './due'
import './editor.css'
import { dayInFull, daysInFull, testedOn } from './front'
import { groupsOf } from './groups'
import { itemHere } from './itemhere'
import { bringIn, newObservations } from './merge'
import { useOneOff } from './once'
import { saysNone } from './parts'
import { circuitsOn, codeText, DangerNotice, isDanger, ObsFields, ObsLibrary, type Choice, type Found } from './ObsFields'
import { phraseKey } from './phrases'
import { Presses } from './Presses'
import { allItems, askedFor, asksOn, blank, boxValue, codedSchedule, counted, isAdded, isAdvice, isExpectedIn, itemLabel, keepCode, manyOf, markExpected, numbered, observations, rows, str, type CheckItem, type FieldDef, type FormDef, type ObsRow, type SectionDef } from './schema'
import { said } from './said'
import { useSame } from './same'
import { dayTested, ranOut } from './listed'
import { carries, keepTester, pickTester, testersKnown, testersToPick } from './testers'

export type Data = Record<string, unknown>
export type SetFn = (fn: (d: Data) => void, key?: string) => void

/** On a certificate that can only be read, what is in a box is words: all of them to be seen, however long, and to be copied. A box that is shut cuts off what does not fit in it. */
export const ToRead = createContext(false)

// ───────── Fields ─────────

/** Values offered as chips under a box, where a few answers cover most jobs. */
const QUICK: Record<string, string[]> = {
  nextInspection: ['1 year', '3 years', '5 years', '10 years'],
  nextInterval: ['1 month', '6 months', '1 year'],
  departures: ['None'],
  nextReason: ['Type of installation and its use', 'Change of occupancy', 'Condition of the installation'],
  wiringAge: ['Not known'],
}
/** Long boxes that are addresses, not wording. */
const NOT_WORDING = new Set(['siteAddress', 'clientAddress'])
const NONE: string[] = []

/** What a box nearly always says, where that is a sentence and not a word. */
function Usual({ says, onPick }: { says: string; onPick: (v: string) => void }) {
  return (
    <button type="button" className="cx-sugg-item cx-edit" onPointerDown={(e) => e.preventDefault()} onClick={() => onPick(says)}>
      {says}
    </button>
  )
}

/** The answers of a box that are pressed. One that an older certificate has, and the form has not, is there for as long as the box is on the screen. */
function Answers({ f, value, onChange, by }: { f: FieldDef; value: unknown; onChange: (v: unknown) => void; by: string }) {
  const list = f.type === 'check' ? ['✓', 'N/A'] : answersOf(f)
  const v = f.type === 'check' && (value === true || value === 'Yes') ? '✓' : str(value)
  const now = f.many ? manyOf(v) : v ? [v] : NONE
  const [odd, setOdd] = useState(NONE)
  const more = now.filter((x) => !list.includes(x) && !odd.includes(x))
  if (more.length) setOdd([...odd, ...more])
  const fact = isFact(f)
  return (
    <Presses
      options={[...list, ...odd, ...more]}
      on={now}
      by={by}
      className={`cx-answers ${f.many ? 'cx-many' : ''}`}
      tone={(o) => toneOf(o, fact)}
      onPick={(o) => onChange(f.many ? pickMany(v, o, list) : v === o ? '' : f.type === 'check' && o === '✓' ? true : o)}
    />
  )
}

export function FieldInput({ f, says = f.label, level, value, onChange, mark, formId, quick, expected }: { /** What it goes by under the name of a group. Where that says all of it, its own name is only read out. */ says?: string; /** It is level with the others on its line, however many lines their names take: what is under the name is kept together for it. */ level?: boolean; /** Only the expected figure, not a reading. */ expected?: boolean; f: FieldDef; value: unknown; onChange: (v: unknown) => void; mark?: string; formId?: string; quick?: ReactNode }) {
  const id = useId()
  const read = use(ToRead)
  const v = str(value)
  const named = says ? undefined : 'cx-unseen'
  const under = (what: ReactNode) => (level ? <div className="cx-under">{what}</div> : what)
  const hint = f.hint && <span className="tiny faint cx-hint cx-edit">{f.hint}</span>
  if (f.type === 'check' && !f.na)
    return (
      <div className="field" data-f={mark ?? f.id}>
        {under(
          <>
            <Toggle label={says || f.label} checked={value === true || value === 'Yes'} onChange={onChange} />
            {hint}
          </>,
        )}
      </div>
    )
  const pressed = isPressed(f)
  if (read && !pressed)
    return (
      <div className="field" data-f={mark ?? f.id}>
        <label id={id} className={named}>
          {says || f.label}
          {expected && <span className="cx-exptag"> · expected, not measured</span>}
        </label>
        <div className="cx-read" role="group" aria-labelledby={id}>
          {f.type === 'date' ? dayInFull(v) : withUnit(v, f.unit)}
        </div>
      </div>
    )
  /** Its unit stands at the end of the box, and beside the name of one that has no end to stand at. */
  const inBox = f.unit && !pressed && f.type !== 'select' && f.type !== 'area'
  let input: ReactNode
  if (pressed) input = <Answers f={f} value={value} onChange={onChange} by={id} />
  else if (f.type === 'area') input = <Area id={id} value={v} placeholder={f.placeholder} phrase={formId && !NOT_WORDING.has(f.id) ? phraseKey(formId, f.id) : undefined} onChange={onChange} />
  else if (f.type === 'select')
    input = (
      <select id={id} value={v} onChange={(e) => onChange(e.target.value)}>
        {!f.options?.includes('') && <option value="">—</option>}
        {v && !f.options?.includes(v) && <option value={v}>{v}</option>}
        {f.options?.map((o) => (
          <option key={o} value={o}>
            {o || '—'}
          </option>
        ))}
      </select>
    )
  else {
    // a date written in words, or one that does not apply, is only text
    const day = f.type === 'date' && (!v || /^\d{4}-\d{2}-\d{2}$/.test(v))
    const el = <input id={id} type={day ? 'date' : 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined} value={onOneLine(v)} placeholder={f.placeholder} style={inBox ? { paddingRight: Math.max(38, f.unit!.length * 7.5 + 20) } : undefined} onChange={(e) => onChange(e.target.value)} />
    input = inBox ? (
      <div className="with-unit">
        {el}
        <span className="unit">{f.unit}</span>
      </div>
    ) : (
      el
    )
  }
  const usual = !pressed && !v ? f.usual : undefined
  const short = usual !== undefined && usual.length <= 30
  const chips = v || quick ? NONE : [...new Set([...(short ? [usual] : []), ...(QUICK[f.id] ?? NONE), ...(f.type === 'date' && mayBeToday(f) ? ['Today'] : []), ...(f.type === 'date' && f.na ? ['N/A'] : [])])]
  return (
    <div className={`field ${expected ? 'cx-expbox' : ''}`} data-f={mark ?? f.id}>
      <label {...(pressed ? { id } : { htmlFor: id })} className={f.unit && !inBox ? undefined : named}>
        {says || f.label}
        {f.unit && !inBox && <span className="cx-unit"> ({f.unit})</span>}
        {f.many && <span className="cx-unit cx-edit"> · one or more</span>}
        {expected && <span className="cx-exptag"> · expected, not measured</span>}
      </label>
      {under(
        <>
          {input}
          {usual && !short && <Usual says={usual} onPick={onChange} />}
          {usual && short && !!quick && <Chips options={[usual]} onPick={onChange} />}
          {quick}
          {!quick && f.type === 'date' && f.na && v === 'N/A' && <Chips options={['N/A']} on={v} onPick={() => onChange('')} />}
          <Chips options={chips} onPick={(o) => onChange(o === 'Today' ? today() : o)} />
          {hint}
        </>,
      )}
    </div>
  )
}

/** The boxes on "Test instruments used": one tester that does everything is entered once. */
const TESTERS = ['instContinuity', 'instInsulation', 'instLoop', 'instRcd', 'instElectrode']

/** Under the box for the tester: the others there are, keeping one that has just been typed, and the one press for a tester that does everything. */
export function WhichTester({ value, onPick, all, pat, day }: { value: string; onPick: (v: string) => void; all?: () => void; pat?: boolean; /** The day of the test. */ day: string }) {
  const s = useStore((x) => x.settings)
  useListed()
  // the one on an example is made up, and is not to be kept for real ones
  const sample = useStore((x) => !!x.project?.example)
  const known = testersKnown(s)
  const v = value.trim()
  const others = testersToPick(s, v, pat).slice(0, 4)
  return (
    <>
      {ranOut({ instMft: v }, day).map(({ t }) => (
        <span key={t.ident} className="small cx-warned cx-edit">
          Its calibration was due on {dayInFull(t.until!)}, before the day of the test.
        </span>
      ))}
      <Chips
        options={others}
        onPick={(x) => {
          onPick(x)
          // the next certificate on this device starts with it
          carries(x, pat)
        }}
      />
      {v && (all || (!sample && !known.includes(v) && !pat)) && (
        <div className="cx-chips cx-edit">
          {all && (
            <button type="button" className="btn sm" onClick={all}>
              Same tester for every test
            </button>
          )}
          {/* one for appliances is kept once the certificate goes out */}
          {!sample && !known.includes(v) && !pat && (
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => {
                carries(v, pat)
                useStore.getState().changeSettings('Kept in Settings. The next certificate starts with it', (d) => keepTester(d, v, pat))
              }}
            >
              Keep for next time
            </button>
          )}
        </div>
      )}
    </>
  )
}

/** One box of a part, drawn again only when what is in it changes, or what is offered for it. What is typed is one thing to undo, and each answer that is pressed is one of its own, however soon after the last. */
const OneBox = memo(function OneBox({ f, says, value, expected, formId, put, quick }: { f: FieldDef; says: string; value: unknown; expected: boolean; formId: string; put: (id: string, v: unknown, typed: boolean) => void; quick?: ReactNode }) {
  const typed = !isPressed(f) && f.type !== 'select' && f.type !== 'check'
  return <FieldInput level f={f} says={says} formId={formId} value={value} expected={expected} onChange={(v) => put(f.id, v, typed)} quick={quick} />
})

/** `only`: the boxes that have been given something to say, as one copied from another app never had the rest. */
export function Fields({ form, sec, data, set, issued, only }: { form: FormDef; sec: Extract<SectionDef, { kind: 'fields' }>; data: Data; set: SetFn; issued: boolean; only?: boolean }) {
  const { fields } = sec
  const formId = form.id
  // the next inspection is so many years on from this one
  const base = [str(data.inspDateTo), str(data.inspDateFrom)].find((v) => /^\d{4}-\d{2}-\d{2}$/.test(v)) ?? today()
  const years = data.variant === 'rented' ? [1, 3, 5] : [1, 3, 5, 10]
  // and the next service or test so many months on from this visit
  const visit = /^\d{4}-\d{2}-\d{2}$/.test(str(data.visitDate)) ? str(data.visitDate) : today()
  const every = intervalMonths(str(data.nextInterval))
  // so long as is said beside it comes first
  const months = [...new Set([...(every ? [every] : []), 1, 6, 12])].map((n): [string, number] => [n % 12 ? `${n} month${n === 1 ? '' : 's'}` : `${n / 12} year${n === 12 ? '' : 's'}`, n])
  const taken = useMemo(() => testedOn(data), [data])
  const live = useRef(set)
  live.current = set
  const put = useCallback(
    (id: string, v: unknown, typed: boolean) =>
      live.current((d) => {
        d[id] = v
        // what is typed is what was found
        if (d.exp) markExpected(d, id, false)
      }, typed ? id : undefined),
    [],
  )
  /** The one being filled in stays until it is left, though what it waited for is no longer so and there is nothing in it. */
  const [held, setHeld] = useState<string>()
  /** What is offered under a box, where the rest of the certificate says what it is likely to be. */
  const quick = (f: FieldDef): ReactNode => {
    const v = str(data[f.id])
    if (f.id === 'instMft') return <WhichTester value={v} pat={formId === 'pat'} day={dayTested(data, today())} onPick={(x) => set((d) => pickTester(useStore.getState().settings, d, x, formId === 'pat'))} all={fields.some((x) => TESTERS.includes(x.id)) && TESTERS.some((id) => str(data[id]) !== v) ? () => set((d) => void TESTERS.forEach((id) => (d[id] = d.instMft))) : undefined} />
    if (f.id === 'nextVisit') return <Chips options={months.map(([t]) => t)} on={months.find(([, n]) => addMonths(visit, n) === v)?.[0]} onPick={(o) => set((d) => void (d[f.id] = addMonths(visit, months.find(([t]) => t === o)![1])))} />
    if (f.id === 'nextInspectionDate')
      return <Chips options={years.map((y) => `${y} year${y === 1 ? '' : 's'}`)} on={years.map((y) => (addMonths(base, y * 12) === v ? `${y} year${y === 1 ? '' : 's'}` : '')).find(Boolean)} onPick={(o) => set((d) => void (d[f.id] = addMonths(base, parseInt(o) * 12)))} />
    // it was looked at on the days it was tested, most often
    if (taken && !v && (f.id === 'inspDateFrom' || f.id === 'inspDateTo' || (f.id === 'visitDate' && formId === 'pat'))) {
      const [from, to] = taken
      return (
        <Chips
          options={['Today', `Tested ${daysInFull(from, to).replace(` ${today().slice(0, 4)}`, '')}`]}
          onPick={(o) =>
            set((d) => {
              if (o === 'Today') d[f.id] = today()
              else if (f.id === 'visitDate') d[f.id] = to
              else for (const [id, day] of [['inspDateFrom', from], ...(to === from ? [] : [['inspDateTo', to]])]) if (blank(d[id])) d[id] = day
            })
          }
        />
      )
    }
    // on a big system only what failed is listed, so it is offered and not put in
    const lit = f.id === 'elCount' ? ['luminaires', 'fittings'].reduce((n, id) => n || rows(data, id).length, 0) : 0
    if (lit && v.trim() !== String(lit)) return <Chips options={[`${lit} listed below`]} onPick={() => set((d) => void (d[f.id] = String(lit)))} />
    if (f.id === 'agreedWith' && !v) return <Chips options={[...new Set([str(data.clientName).trim(), str(data.occupier).trim()].filter(Boolean))]} onPick={(o) => set((d) => void (d[f.id] = o))} />
    return undefined
  }
  const asked = new Set(askedFor(fields, data))
  return (
    <Sets list={groupsOf(form, sec, fields.filter((f) => (asked.has(f) || f.id === held) && (!only || data[f.id] !== undefined)))}>
      {({ f, says, w }, how) => {
        const hold = f.when === undefined ? undefined : f.id
        return (
          <div key={f.id} className={`w${w} ${how}`} onPointerDownCapture={() => setHeld(hold)} onFocusCapture={() => setHeld(hold)} onBlurCapture={(e) => !e.currentTarget.contains(e.relatedTarget) && setHeld(undefined)}>
            {f.auto && counted(f.id, data) !== undefined ? (
              // counted from the certificate itself, so it cannot be left wrong
              <div className="field" data-f={f.id}>
                <label className={says ? undefined : 'cx-unseen'}>{says || f.label}</label>
                <div className="cx-counted">{str(boxValue(f, data, issued))}</div>
              </div>
            ) : (
              <OneBox f={f} says={says} formId={formId} value={data[f.id]} expected={isExpectedIn(data, f.id)} put={put} quick={quick(f)} />
            )}
          </div>
        )
      }}
    </Sets>
  )
}

// ───────── Observations ─────────

/** The photos put with an observation: added while the report is being written, and counted once it has gone out. */
function ObsPhotos({ oid, sent }: { oid?: string; /** How many went out with it, once it is issued. */ sent?: number }) {
  const p = useProject()
  if (sent !== undefined) {
    return sent ? (
      <span className="tiny muted">
        <Camera size={13} style={{ verticalAlign: -2 }} /> {sent} photo{sent === 1 ? '' : 's'}, at the end of the PDF
      </span>
    ) : null
  }
  if (!oid || !p.observations.some((o) => o.id === oid)) return null
  const list = photosOn(p, { t: 'obs', id: oid })
  const kept = list.filter((x) => x.private).length
  return (
    <div className="cx-edit">
      <PhotosOn on={{ t: 'obs', id: oid }} title={false} />
      {kept > 0 && <span className="tiny muted">{kept === list.length ? 'Kept' : `${kept} kept`} out of the client’s copy, so not printed</span>}
    </div>
  )
}

type ObsPart = Extract<SectionDef, { kind: 'observations' }>

interface ObsActs {
  put: (i: number, to: Partial<Found>, box?: string) => void
  /** `when` it was pressed. */
  remove: (i: number, when: number) => void
}
/** One of them. It is drawn again only when something of its own changes, as every press anywhere on a report with thirty of them would draw them all otherwise. */
const OneObs = memo(function OneObs({ o, i, n, says, items, circuits, common, advised, start, photos, sent, danger, act }: { o: ObsRow; i: number; n: number; says: string; items: readonly CheckItem[]; circuits: readonly Choice[]; common: boolean; advised: boolean; start: boolean; photos: boolean; sent?: number; danger: boolean; act: ObsActs }) {
  const read = use(ToRead)
  const edge = { borderLeft: `3px solid var(--${o.code === 'C1' || o.code === 'C2' ? 'bad' : 'warn'})` }
  if (read) {
    const item = items.find((x) => x.no === o.item)
    return (
      <div className="card tight cx-saidobs" data-f={`obs:${i}`} style={edge}>
        <div className="row gap8">
          <b className="small mono" title="Its number on the printed report">
            {says}
          </b>
          {o.code && <span className={`cx-code ${o.code === 'NOTE' ? '' : `cx-${o.code.toLowerCase()}`}`}>{o.code === 'NOTE' ? 'Note' : o.code}</span>}
          <span className="tiny muted cx-grow">{codeText(o.code, advised)}</span>
        </div>
        <p>{o.text}</p>
        {[[o.where, circuits.find((x) => x.value === o.circuit)?.label ?? o.circuit].filter(Boolean).join(' · '), item ? `${item.as ?? itemLabel(item.no)} ${item.text}` : o.item && `Item ${itemLabel(o.item)}`].filter(Boolean).map((x) => (
          <p key={x} className="small muted">
            {x}
          </p>
        ))}
        {photos && <ObsPhotos oid={o.oid} sent={sent} />}
      </div>
    )
  }
  return (
    <div className="card tight" data-f={`obs:${i}`} style={edge}>
      <ObsFields
        v={{ code: o.code, text: o.text, where: o.where, item: o.item, circuit: o.circuit ?? '' }}
        put={(to, box) => act.put(i, to, box)}
        name={`observation ${n}`}
        circuits={circuits}
        items={items}
        start={start}
        common={common}
        advised={advised}
        before={
          <b className="small mono" title="Its number on the printed report">
            {says}
          </b>
        }
        after={
          <button type="button" className="icon-btn sm cx-edit" aria-label={`Delete observation ${n}`} onClick={(e) => act.remove(i, e.timeStamp)}>
            <Trash2 size={14} />
          </button>
        }
        photos={photos && <ObsPhotos oid={o.oid} sent={sent} />}
      />
      {danger && o.oid && (
        <div style={{ marginTop: 8 }}>
          <DangerNotice of={o.oid} />
        </div>
      )}
    </div>
  )
})

/** `own`: what was found on this visit is kept on this certificate alone, so there is nothing to bring in from the job, and its photos go with the certificate. */
export function Observations({ form, sec, cert, set, bare, locked, only }: { form: FormDef; sec: ObsPart; cert: Certificate; set: SetFn; /** A template: there is no job to look at. */ bare?: boolean; locked?: boolean; /** This one of them, with nothing round it. */ only?: number }) {
  const p = useProject()
  const [lib, setLib] = useState(false)
  const [fresh, setFresh] = useState(-1)
  const { data } = cert
  const alone = bare || sec.own
  const list = observations(data)
  const sched = codedSchedule(form)
  const items = useSame(sched ? allItems(sched, data).filter((x) => !(isAdded(x.no) && !x.text.trim())) : [])
  const waiting = cert.status === 'issued' || alone || !p ? [] : newObservations(p, data)
  const circuits = useSame(circuitsOn(alone ? undefined : p, data))
  // the ones that come with the app go by the Wiring Regulations
  const common = !sec.own || /\b7671\b/.test(form.standard)
  const setNow = useRef(set)
  setNow.current = set
  const against = useRef((item?: string) => item ?? '')
  against.current = (item) => itemHere(form, data, p?.certificates, item)
  const once = useOneOff()
  const act = useMemo<ObsActs>(
    () => ({
      // and the item or items it stands for on the inspection schedule are brought into step
      put: (i, to, box) =>
        setNow.current((d) => {
          const was = observations(d)[i]
          if (!was) return
          d.obs = observations(d).map((o, n) => (n === i ? { ...o, ...to, ...(to.item ? { item: against.current(to.item) } : {}) } : o))
          if (to.code !== undefined || to.item !== undefined) for (const item of new Set([was.item, observations(d)[i].item])) keepCode(d, item)
        }, box && `ob${box}${i}`),
      remove: (i, when) => {
        if (!once(when, 'off')) return
        // whichever takes its place is not one that has just been added
        setFresh(-1)
        setNow.current((d) => {
          const o = observations(d)[i]
          d.obs = observations(d).filter((_, n) => n !== i)
          if (o) keepCode(d, o.item)
        })
        said('Observation taken off')
      },
    }),
    [once],
  )
  const add = (o: Partial<ObsRow>) => {
    setFresh(o.text ? -1 : list.length)
    set((d) => bringIn(d, [{ code: 'C3', text: '', where: '', ...o, item: against.current(o.item) }]))
  }
  const order = numbered(list)
  const issued = cert.status === 'issued'
  const one = ({ o, i, n, says }: (typeof order)[number]) => (
    <OneObs
      key={o.oid ?? i}
      o={o}
      i={i}
      n={n}
      says={says}
      items={items}
      circuits={circuits}
      common={common}
      advised={isAdvice(form.id)}
      start={fresh === i}
      photos={!alone}
      sent={issued ? (cert.photos ?? []).filter((x) => x.item === n).length : undefined}
      danger={!bare && !issued && isDanger(o) && !!p?.observations.some((x) => x.id === o.oid)}
      act={act}
    />
  )
  if (only !== undefined) return <>{order.filter((x) => x.i === only).map(one)}</>
  const part = (codes: string[], title: string, sub: string) => {
    const mine = order.filter((x) => codes.includes(x.o.code))
    return (
      <div className="col gap8">
        <div className="row wrap">
          <b>{title}</b>
          <span className="tiny muted">{sub}</span>
        </div>
        {mine.length === 0 && <div className="small faint">None recorded.</div>}
        {mine.map(one)}
      </div>
    )
  }
  const asks = (form.assess || sec.asks) && (form.laid ?? 3) === 3 && !cert.from ? asksOn(isAdvice(form.id)).flatMap(([code, says]) => (order.some((x) => x.o.code === code) ? [[code, says, order.filter((x) => x.o.code === code).map((x) => x.says)] as const] : [])) : []
  return (
    <div className="col gap12">
      <div className="row wrap cx-edit" style={{ gap: 6 }}>
        <button type="button" className="btn sm" onClick={(e) => once(e.timeStamp, 'add') && add({})}>
          <Plus size={14} /> Add observation
        </button>
        {common && (
          <button type="button" className="btn sm" onClick={() => setLib(true)}>
            <BookOpen size={14} /> Common observations
          </button>
        )}
        {waiting.length > 0 && (
          <button type="button" className="btn sm" onClick={() => set((d) => bringIn(d, newObservations(p, d)))}>
            <DatabaseZap size={14} /> Bring in {waiting.length} from the build
          </button>
        )}
      </div>
      {list.length === 0 && !bare && (
        <div className="small muted">
          {locked ? '' : 'With none, it says: '}
          {saysNone(form, sec, cert)}
        </div>
      )}
      {list.length === 0 ? null : form.assess && !list.some((o) => o.n) ? (
        <>
          {part(['C1', 'C2'], 'Part 1 — C1 and C2', 'These make it unsatisfactory.')}
          {part(['C3', 'FI'], 'Part 2 — C3 and FI', 'Advisory: improvement recommended, or further investigation.')}
        </>
      ) : (
        order.map(one)
      )}
      {asks.length > 0 && (
        <div className="small cx-asked">
          {asks.map(([code, says, nos]) => (
            <div key={code}>
              <span className={`cx-code cx-${code.toLowerCase()}`}>{code}</span>
              <span>
                {nos.length === 1 ? says.replace(/items$/, 'item') : says} <b>{nos.join(', ')}</b>
              </span>
            </div>
          ))}
        </div>
      )}
      {lib && (
        <ObsLibrary
          onClose={() => setLib(false)}
          onPick={(o) => {
            add(o)
            setLib(false)
          }}
        />
      )}
    </div>
  )
}
