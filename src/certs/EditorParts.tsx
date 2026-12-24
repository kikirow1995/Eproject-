// The parts of the certificate editor that are boxes to fill in: fields,
// inspection schedules, observations and declarations. Each box carries a
// `data-f` mark so the check before issue can take the user straight to it.

import { BookOpen, Camera, Check, DatabaseZap, Plus, Search, Trash2 } from 'lucide-react'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { PhotosOn } from '../features/Photos'
import { today } from '../model/ops'
import { photosOn } from '../model/photos'
import { useProject, useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { Modal, Toggle } from '../ui/kit'
import { SignaturePad } from '../ui/Signature'
import { mayBeAbsent, type Absent } from './absent'
import './certs.css'
import { addMonths } from './due'
import { codedSchedule, keepCode, newObservations } from './merge'
import { libraryText, OBS_KEY, phraseKey, remember, saved, searchLibrary, suggest } from './phrases'
import { allItems, blank, boxValue, chkKey, codeFor, counted, extraItems, isAdded, isCode, isExpectedIn, itemLabel, markExpected, numbered, observations, OPTIONAL_ROLES, sigKey, str, type CheckItem, type FieldDef, type FormDef, type ObsRow, type SectionDef } from './schema'
import { said } from './said'

export type Data = Record<string, unknown>
export type SetFn = (fn: (d: Data) => void, key?: string) => void

/** A row of chips that put a value in a box. They keep the keyboard where it is. */
export function Chips({ options, onPick, on }: { options: readonly string[]; onPick: (v: string) => void; on?: string }) {
  if (!options.length) return null
  return (
    <div className="cx-chips cx-edit">
      {options.map((o) => (
        <button key={o} type="button" className={`cx-chip ${on === o ? 'cx-on' : ''}`} onPointerDown={(e) => e.preventDefault()} onClick={() => onPick(o)}>
          {o}
        </button>
      ))}
    </div>
  )
}

/**
 * A long text box that remembers. What is typed is kept in Settings when the
 * box is left, and offered again — here and on later certificates — as it is
 * typed.
 */
export function Area(props: { value: string; onChange: (v: string) => void; phrase?: string; rows?: number; placeholder?: string; className?: string; style?: CSSProperties; label?: string }) {
  const list = useStore((s) => (props.phrase ? s.settings.phrases?.[props.phrase] : undefined))
  const [open, setOpen] = useState(false)
  const start = useRef('')
  const hits = open && list ? suggest(list, props.value) : []
  return (
    <>
      <textarea
        className={props.className}
        style={props.style}
        rows={props.rows ?? Math.max(2, Math.min(8, props.value.split('\n').length + 1))}
        value={props.value}
        placeholder={props.placeholder}
        aria-label={props.label}
        onFocus={() => {
          start.current = props.value
          setOpen(true)
        }}
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 180)
          const key = props.phrase
          // only wording that was typed here is worth keeping, not what the project filled in
          if (key && props.value.trim() !== start.current.trim()) useStore.getState().setSettings((s) => void remember(s, key, props.value))
        }}
        onChange={(e) => props.onChange(e.target.value)}
      />
      {hits.length > 0 && (
        <div className="cx-sugg cx-edit">
          {hits.map((h) => (
            <button key={h} type="button" className="cx-sugg-item" title={h} onPointerDown={(e) => e.preventDefault()} onClick={() => props.onChange(h)}>
              {h}
            </button>
          ))}
        </div>
      )}
    </>
  )
}

// ───────── Fields ─────────

/** Values offered as chips under a box, where a few answers cover most jobs. */
const QUICK: Record<string, string[]> = {
  nextInspection: ['1 year', '3 years', '5 years', '10 years'],
  departures: ['None'],
  nextReason: ['Type of installation and its use', 'Change of occupancy', 'Condition of the installation'],
  wiringAge: ['Not known'],
}
/** Long boxes that are addresses, not wording. */
const NOT_WORDING = new Set(['siteAddress', 'clientAddress'])

export function FieldInput({ f, value, onChange, mark, formId, quick, expected }: { /** Only the expected figure, not a reading. */ expected?: boolean; f: FieldDef; value: unknown; onChange: (v: unknown) => void; mark?: string; formId?: string; quick?: ReactNode }) {
  const v = str(value)
  if (f.type === 'check')
    return (
      <div data-f={mark ?? f.id}>
        <Toggle label={f.label} checked={value === true || value === 'Yes'} onChange={onChange} />
      </div>
    )
  let input: ReactNode
  if (f.type === 'area') input = <Area value={v} placeholder={f.placeholder} phrase={formId && !NOT_WORDING.has(f.id) ? phraseKey(formId, f.id) : undefined} onChange={onChange} />
  else if (f.type === 'select')
    input = (
      <select value={v} onChange={(e) => onChange(e.target.value)}>
        {!f.options?.includes('') && <option value="">—</option>}
        {v && !f.options?.includes(v) && <option value={v}>{v}</option>}
        {f.options?.map((o) => (
          <option key={o} value={o}>
            {o || '—'}
          </option>
        ))}
      </select>
    )
  else if (f.type === 'choice')
    input = (
      <div className="outcomes">
        {f.options?.map((o) => (
          <button key={o} type="button" className={v === o ? `on ${o === 'No' ? 'c2' : o === 'N/A' || o === 'Not apparent' ? 'na' : ''}` : ''} onClick={() => onChange(v === o ? '' : o)}>
            {o}
          </button>
        ))}
      </div>
    )
  else {
    const el = <input type={f.type === 'date' ? 'date' : 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined} value={v} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />
    input = f.unit ? (
      <div className="with-unit">
        {el}
        <span className="unit">{f.unit}</span>
      </div>
    ) : (
      el
    )
  }
  return (
    <div className={`field ${expected ? 'cx-expbox' : ''}`} data-f={mark ?? f.id}>
      <label>
        {f.label}
        {expected && <span className="cx-exptag"> · expected, not measured</span>}
      </label>
      {input}
      {quick}
      {!quick && f.type === 'date' && f.id !== 'lastInspection' && !v && <Chips options={['Today']} onPick={() => onChange(today())} />}
      {!quick && QUICK[f.id] && !v && <Chips options={QUICK[f.id]} onPick={onChange} />}
      {f.hint && <span className="tiny faint">{f.hint}</span>}
    </div>
  )
}

/** The boxes on "Test instruments used": one tester that does everything is entered once. */
const TESTERS = ['instContinuity', 'instInsulation', 'instLoop', 'instRcd', 'instElectrode']

export function Fields({ fields, data, set, formId, issued }: { fields: FieldDef[]; data: Data; set: SetFn; formId: string; issued: boolean }) {
  // the next inspection is so many years on from this one
  const base = /^\d{4}-\d{2}-\d{2}$/.test(str(data.inspDateTo)) ? str(data.inspDateTo) : today()
  const years = [1, 3, 5, 10]
  // and the next service or test so many months on from this visit
  const visit = /^\d{4}-\d{2}-\d{2}$/.test(str(data.visitDate)) ? str(data.visitDate) : today()
  const months: [string, number][] = [['1 month', 1], ['6 months', 6], ['1 year', 12]]
  return (
    <div className="cert-fields">
      {fields.map((f) => (
        <div key={f.id} className={f.w ? `w${f.w}` : ''}>
          {f.auto && counted(f.id, data) !== undefined ? (
            // counted from the certificate itself, so it cannot be left wrong
            <div className="field" data-f={f.id}>
              <label>{f.label}</label>
              <div className="cx-counted">{str(boxValue(f, data, issued))}</div>
            </div>
          ) : (
          <FieldInput
            f={f}
            formId={formId}
            value={data[f.id]}
            expected={isExpectedIn(data, f.id)}
            onChange={(v) =>
              set((d) => {
                d[f.id] = v
                // what is typed is what was found
                if (d.exp) markExpected(d, f.id, false)
              }, f.id)
            }
            quick={
              f.id === 'instMft' && !blank(data.instMft) && TESTERS.some((id) => str(data[id]) !== str(data.instMft)) ? (
                <button type="button" className="btn sm cx-edit" onClick={() => set((d) => void TESTERS.forEach((id) => (d[id] = d.instMft)))}>
                  Same tester for every test
                </button>
              ) : f.id === 'nextVisit' ? (
                <Chips options={months.map(([t]) => t)} on={months.find(([, n]) => addMonths(visit, n) === str(data[f.id]))?.[0]} onPick={(o) => set((d) => void (d[f.id] = addMonths(visit, months.find(([t]) => t === o)![1])), f.id)} />
              ) : f.id === 'nextInspectionDate' ? (
                <Chips options={years.map((y) => `${y} year${y === 1 ? '' : 's'}`)} on={years.map((y) => (addMonths(base, y * 12) === str(data[f.id]) ? `${y} year${y === 1 ? '' : 's'}` : '')).find(Boolean)} onPick={(o) => set((d) => void (d[f.id] = addMonths(base, parseInt(o) * 12)), f.id)} />
              ) : undefined
            }
          />
          )}
        </div>
      ))}
    </div>
  )
}

// ───────── Checklist ─────────

export const outcomeClass = (o: string) => (o === 'C1' ? 'c1' : o === 'C2' || o === '✗' ? 'c2' : o === 'C3' ? 'c3' : o === 'FI' ? 'fi' : o === 'N/A' ? 'na' : o === 'LIM' ? 'lim' : o === 'N/V' ? 'nv' : '')

/**
 * An inspection schedule. Where the form has observations, an item given a
 * code gets an observation of its own, and the two are kept in step from both
 * ends: the code can be changed here or on the observation.
 */
export function Checklist({ form, sec, data, set, hasObs, locked, bare }: { /** A template: there is no job to look at. */ bare?: boolean; form: FormDef; sec: Extract<SectionDef, { kind: 'checklist' }>; data: Data; set: SetFn; hasObs: boolean; locked: boolean }) {
  const p = useProject()
  const [asking, setAsking] = useState(false)
  const items = allItems(sec, data)
  const real = items.filter((i) => !i.head)
  // an added item with nothing written on it is not an item yet
  const counted = real.filter((i) => !(isAdded(i.no) && !i.text.trim()))
  const remaining = counted.filter((i) => !str(data[chkKey(sec.id, i.no)])).length
  const sync = hasObs && sec.outcomes.includes('C1')
  const pick = (it: CheckItem, o: string) =>
    set((d) => {
      const k = chkKey(sec.id, it.no)
      const next = d[k] === o ? '' : o
      d[k] = next
      if (!sync) return
      const list = [...observations(d)]
      // the one that gives the item its code now, where there are several against it
      const was = codeFor(list, it.no)
      const idx = list.findIndex((x) => x.item === it.no && x.code === was)
      if (isCode(next)) {
        if (idx >= 0) list[idx] = { ...list[idx], code: next }
        else list.push({ code: next, text: it.text, where: '', item: it.no })
      } else if (idx >= 0 && (list[idx].text.trim() === it.text.trim() || !list[idx].text.trim())) list.splice(idx, 1)
      d.obs = list
      if (isCode(next)) keepCode(form, d, it.no)
    })
  const fill = (o: string, only: readonly CheckItem[] = counted) => {
    const n = only.filter((it) => !str(data[chkKey(sec.id, it.no)])).length
    set((d) => {
      for (const it of only) if (!str(d[chkKey(sec.id, it.no)])) d[chkKey(sec.id, it.no)] = o
    })
    if (n) said(`${n} item${n === 1 ? '' : 's'} marked ${o}`)
  }
  const absent = locked || bare || !p ? [] : mayBeAbsent(form, sec, data, p)
  /** The items under each heading that are still to be recorded. */
  const under = new Map<string, CheckItem[]>()
  let head = ''
  for (const it of items) {
    if (it.head) head = it.no
    else if (head && !str(data[chkKey(sec.id, it.no)]) && !(isAdded(it.no) && !it.text.trim())) under.set(head, [...(under.get(head) ?? []), it])
  }
  const addItem = () =>
    set((d) => {
      const extra = extraItems(d, sec.id)
      const top = extra.reduce((n, x) => Math.max(n, Number(x.no.slice(1)) || 0), 0)
      d[`extra:${sec.id}`] = [...extra, { no: `X${top + 1}`, text: '' }]
    })
  const removeItem = (it: CheckItem) => {
    said('Item taken off')
    set((d) => {
      d[`extra:${sec.id}`] = extraItems(d, sec.id).filter((x) => x.no !== it.no)
      delete d[chkKey(sec.id, it.no)]
      // its observation goes with it, unless that has been written up in words of its own
      if (sync)
        d.obs = observations(d)
          .filter((o) => !(o.item === it.no && (o.text.trim() === it.text.trim() || !o.text.trim())))
          .map((o) => (o.item === it.no ? { ...o, item: '' } : o))
    })
  }
  return (
    <div>
      <div className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
        <span className="small muted grow">{remaining ? `${remaining} of ${counted.length} still to record` : `All ${counted.length} items recorded`}</span>
        {remaining > 0 && (
          <span className="row cx-edit" style={{ gap: 6 }}>
            <button type="button" className="btn sm" onClick={() => fill('✓')} title="Record every item not yet marked as satisfactory">
              <Check size={14} /> Rest ✓
            </button>
            {sec.outcomes.includes('N/A') && (
              <button type="button" className="btn sm" onClick={() => fill('N/A')}>
                Rest N/A
              </button>
            )}
          </span>
        )}
      </div>
      {absent.length > 0 && (
        <button type="button" className="btn sm cx-edit" style={{ marginBottom: 8 }} onClick={() => setAsking(true)}>
          Mark N/A what the job does not have…
        </button>
      )}
      {asking && (
        <AbsentModal
          list={absent}
          onClose={() => setAsking(false)}
          onDone={(nos) => {
            fill(
              'N/A',
              real.filter((x) => nos.includes(x.no)),
            )
            setAsking(false)
          }}
        />
      )}
      {items.map((it) =>
        it.head ? (
          <div key={`h${it.no}`} className="check-row head" style={{ gridTemplateColumns: '48px minmax(0,1fr)' }}>
            <span className="no">{itemLabel(it.no)}</span>
            <span className="row wrap" style={{ gap: '4px 8px' }}>
              <span className="cx-grow">
                {it.text}
                {it.ref && <span className="tiny faint"> ({it.ref})</span>}
              </span>
              {!locked && (under.get(it.no)?.length ?? 0) > 1 && (
                <span className="cx-rest cx-edit">
                  {['✓', 'N/A']
                    .filter((o) => sec.outcomes.includes(o))
                    .map((o) => (
                      <button key={o} type="button" title={`Record the rest of this part as ${o === '✓' ? 'satisfactory' : 'not applicable'}`} aria-label={`${it.text}: rest ${o}`} onClick={() => fill(o, under.get(it.no))}>
                        Rest {o}
                      </button>
                    ))}
                </span>
              )}
            </span>
          </div>
        ) : (
          <div key={it.no} className="check-row" data-f={chkKey(sec.id, it.no)}>
            <span className="no">{itemLabel(it.no)}</span>
            <span className="small">
              {isAdded(it.no) ? (
                <span className="row" style={{ gap: 4 }}>
                  <input
                    className="input"
                    style={{ height: 32 }}
                    value={it.text}
                    placeholder="Describe the item inspected"
                    aria-label={`Added item ${itemLabel(it.no)}`}
                    onChange={(e) =>
                      set((d) => {
                        d[`extra:${sec.id}`] = extraItems(d, sec.id).map((x) => (x.no === it.no ? { ...x, text: e.target.value } : x))
                      }, `x${it.no}`)
                    }
                  />
                  <button type="button" className="icon-btn sm cx-edit" aria-label={`Remove added item ${itemLabel(it.no)}`} title="Remove this item" onClick={() => removeItem(it)}>
                    <Trash2 size={14} />
                  </button>
                </span>
              ) : (
                <>
                  {it.text}
                  {it.ref && <span className="tiny faint"> ({it.ref})</span>}
                </>
              )}
            </span>
            <span className="outcomes">
              {sec.outcomes.map((o) => (
                <button key={o} type="button" className={data[chkKey(sec.id, it.no)] === o ? `on ${outcomeClass(o)}` : ''} onClick={() => pick(it, o)}>
                  {o}
                </button>
              ))}
            </span>
          </div>
        ),
      )}
      <button type="button" className="btn sm ghost cx-edit" style={{ marginTop: 8 }} onClick={addItem}>
        <Plus size={14} /> Add an item
      </button>
    </div>
  )
}

/** What the job may not have, to be marked N/A in one go. What the project shows is not there starts ticked. */
function AbsentModal({ list, onClose, onDone }: { list: Absent[]; onClose: () => void; onDone: (items: string[]) => void }) {
  const [on, setOn] = useState(() => new Set(list.filter((x) => x.sure).map((x) => x.what)))
  const items = list.filter((x) => on.has(x.what)).flatMap((x) => x.items)
  return (
    <Modal
      title="What does the job not have?"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!items.length} onClick={() => onDone(items)}>
            Mark {items.length} item{items.length === 1 ? '' : 's'} N/A
          </button>
        </>
      }
    >
      <div className="cx-root col gap4">
        <p className="small muted">Ticked ones are not in this project. Untick anything that is really there. Items already recorded are left alone.</p>
        {list.map((x) => (
          <label key={x.what} className="cx-tickrow">
            <input
              type="checkbox"
              checked={on.has(x.what)}
              onChange={() =>
                setOn((s) => {
                  const n = new Set(s)
                  if (!n.delete(x.what)) n.add(x.what)
                  return n
                })
              }
            />
            <span className="grow small">
              No {x.what}
              <span className="tiny faint" style={{ display: 'block' }}>
                {x.items.length === 1 ? 'Item' : 'Items'} {x.items.join(', ')}
                {x.sure ? '' : ' · the project does not say'}
              </span>
            </span>
          </label>
        ))}
      </div>
    </Modal>
  )
}

// ───────── Observations ─────────

const CODE_TEXT: Record<string, string> = { C1: 'Danger present — risk of injury, immediate remedial action required', C2: 'Potentially dangerous — urgent remedial action required', C3: 'Improvement recommended', FI: 'Further investigation' }
const CODES = ['C1', 'C2', 'C3', 'FI']

/** Common coded observations, and the user's own wording, to search and drop in. */
function ObsLibrary({ onPick, onClose }: { onPick: (o: ObsRow) => void; onClose: () => void }) {
  const mine = useStore((s) => saved(s.settings, OBS_KEY))
  const [q, setQ] = useState('')
  const [code, setCode] = useState('')
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const own = mine.filter((t) => words.every((w) => t.toLowerCase().includes(w)))
  const hits = searchLibrary(q, code || undefined)
  return (
    <Modal wide title="Common observations" onClose={onClose}>
      <div className="cx-root col gap12">
        <div style={{ position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--faint)' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Search: bonding, RCD, 411.3.3…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search observations" />
        </div>
        <div className="cx-chips">
          {['', ...CODES].map((c) => (
            <button key={c} type="button" className={`cx-chip ${code === c ? 'cx-on' : ''}`} onClick={() => setCode(c)}>
              {c || 'All'}
            </button>
          ))}
        </div>
        {own.length > 0 && !code && (
          <div>
            <div className="section-title">Your wording</div>
            {own.map((t) => (
              <button key={t} type="button" className="cx-lib" onClick={() => onPick({ code: 'C3', text: t, where: '', item: '' })}>
                <span className="cx-code">—</span>
                <span>{t}</span>
              </button>
            ))}
          </div>
        )}
        <div>
          <div className="section-title">With the regulation each goes against</div>
          {hits.map((o) => (
            <button key={o.text} type="button" className="cx-lib" onClick={() => onPick({ code: o.code, text: libraryText(o), where: '', item: '' })}>
              <span className={`cx-code cx-${o.code.toLowerCase()}`}>{o.code}</span>
              <span>
                {o.text} <span className="tiny faint">({o.reg})</span>
              </span>
            </button>
          ))}
          {hits.length === 0 && <div className="small muted">Nothing in the list matches. Add the observation in your own words; they will be offered next time.</div>}
        </div>
        <p className="tiny faint">The code shown is the one such a finding is usually given. It is yours to decide from what you found: change it on the observation.</p>
      </div>
    </Modal>
  )
}

/** The photos put with an observation in the project, and the button that adds one. */
function ObsPhotos({ oid, cert, n }: { oid?: string; cert: Certificate; n: number }) {
  const p = useProject()
  const [open, setOpen] = useState(false)
  if (cert.status === 'issued') {
    const sent = (cert.photos ?? []).filter((x) => x.item === n).length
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
    <div>
      <button type="button" className="btn sm" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Camera size={14} /> {list.length ? `${list.length} photo${list.length === 1 ? '' : 's'}` : 'Add a photo'}
      </button>
      {kept > 0 && <span className="tiny muted"> {kept === list.length ? 'Kept' : `${kept} kept`} out of the client’s copy, so not printed</span>}
      {open && <PhotosOn on={{ t: 'obs', id: oid }} title={false} />}
    </div>
  )
}

export function Observations({ form, cert, set, bare }: { form: FormDef; cert: Certificate; set: SetFn; /** A template: there is no job to look at. */ bare?: boolean }) {
  const p = useProject()
  const [lib, setLib] = useState(false)
  const { data } = cert
  const list = observations(data)
  const sched = codedSchedule(form)
  const items = sched ? allItems(sched, data).filter((x) => !(isAdded(x.no) && !x.text.trim())) : []
  const waiting = cert.status === 'issued' || bare || !p ? [] : newObservations(p, data)
  const upd = (i: number, patch: Partial<ObsRow>, key?: string) => set((d) => void (d.obs = observations(d).map((o, n) => (n === i ? { ...o, ...patch } : o))), key)
  /** Change an observation, and bring the item or items it stands for on the inspection schedule into step. */
  const settle = (i: number, patch: Partial<ObsRow>) =>
    set((d) => {
      const was = observations(d)[i]
      d.obs = observations(d).map((o, n) => (n === i ? { ...o, ...patch } : o))
      keepCode(form, d, was.item)
      if (patch.item) keepCode(form, d, patch.item)
    })
  const remove = (i: number) => {
    set((d) => {
      const o = observations(d)[i]
      d.obs = observations(d).filter((_, n) => n !== i)
      if (o) keepCode(form, d, o.item)
    })
    said('Observation taken off')
  }
  const order = numbered(list)
  const part = (codes: string[], title: string, sub: string) => {
    const mine = order.filter((x) => codes.includes(x.o.code))
    return (
      <div className="col gap4">
        <div className="row wrap">
          <b>{title}</b>
          <span className="tiny muted">{sub}</span>
        </div>
        {mine.length === 0 && <div className="small faint">None recorded.</div>}
        {mine.map(({ o, i, n }) => (
          <div key={i} className="card tight col gap4" data-f={`obs:${i}`} style={{ borderLeft: `3px solid var(--${o.code === 'C1' || o.code === 'C2' ? 'bad' : 'warn'})` }}>
            <div className="row">
              <b className="small mono" title="Its number on the printed report">
                {n}
              </b>
              <span className="outcomes">
                {CODES.map((c) => (
                  <button key={c} type="button" className={o.code === c ? `on ${outcomeClass(c)}` : ''} title={CODE_TEXT[c]} onClick={() => settle(i, { code: c })}>
                    {c}
                  </button>
                ))}
              </span>
              <span className="grow" />
              <button type="button" className="icon-btn sm cx-edit" aria-label={`Delete observation ${n}`} onClick={() => remove(i)}>
                <Trash2 size={14} />
              </button>
            </div>
            <Area className="input" style={{ height: 'auto', padding: 8 }} rows={2} value={o.text} placeholder="Observation" label={`Observation ${n}`} phrase={OBS_KEY} onChange={(v) => upd(i, { text: v }, `ot${i}`)} />
            <input className="input" style={{ height: 34 }} value={o.where} placeholder="Location" aria-label={`Location of observation ${n}`} onChange={(e) => upd(i, { where: e.target.value }, `ow${i}`)} />
            {items.length > 0 && (
              <select className="input" style={{ height: 34 }} value={o.item} aria-label={`Item on the inspection schedule for observation ${n}`} onChange={(e) => settle(i, { item: e.target.value })}>
                <option value="">Which item is it against?</option>
                {o.item && !items.some((x) => x.no === o.item) && <option value={o.item}>Item {itemLabel(o.item)}</option>}
                {items.map((x) =>
                  x.head ? (
                    <option key={x.no} disabled>
                      — {x.text} —
                    </option>
                  ) : (
                    <option key={x.no} value={x.no}>
                      {itemLabel(x.no)} {x.text}
                    </option>
                  ),
                )}
              </select>
            )}
            {!bare && <ObsPhotos oid={o.oid} cert={cert} n={n} />}
          </div>
        ))}
      </div>
    )
  }
  return (
    <div className="col gap12">
      <div className="row wrap cx-edit" style={{ gap: 6 }}>
        <button type="button" className="btn sm" onClick={() => set((d) => void (d.obs = [...observations(d), { code: 'C3', text: '', where: '', item: '' }]))}>
          <Plus size={14} /> Add observation
        </button>
        <button type="button" className="btn sm" onClick={() => setLib(true)}>
          <BookOpen size={14} /> Common observations
        </button>
        {waiting.length > 0 && (
          <button type="button" className="btn sm" onClick={() => set((d) => void (d.obs = [...observations(d), ...newObservations(p, d)]))}>
            <DatabaseZap size={14} /> Bring in {waiting.length} from the project
          </button>
        )}
      </div>
      {list.length === 0 && !bare && <div className="issue info">No remedial action is required — no observations recorded.</div>}
      {part(['C1', 'C2'], 'Part 1 — C1 and C2', 'These make the installation unsatisfactory.')}
      {part(['C3', 'FI'], 'Part 2 — C3 and FI', 'Advisory: improvement recommended, or further investigation.')}
      {lib && (
        <ObsLibrary
          onClose={() => setLib(false)}
          onPick={(o) => {
            set((d) => void (d.obs = [...observations(d), o]))
            setLib(false)
          }}
        />
      )}
    </div>
  )
}

// ───────── Signatures ─────────

export function Signatures({ sec, data, set, locked, company }: { sec: Extract<SectionDef, { kind: 'signatures' }>; data: Data; set: SetFn; locked: boolean; company: string }) {
  const s = useStore((x) => x.settings)
  // the people who can be the same one: not the customer, nor whoever is asked to authorise it
  const ours = sec.roles.filter((r) => !OPTIONAL_ROLES.has(r.id))
  const [one, ...others] = ours
  const parts = ['name', 'position', 'date', 'signature', 'company']
  const signed = !!one && !!str(data[sigKey(one.id, 'name')]).trim() && !!str(data[sigKey(one.id, 'signature')])
  const alike = others.every((r) => parts.every((k) => str(data[sigKey(r.id, k)]) === str(data[sigKey(one.id, k)])))
  return (
    <div className="col gap12">
      {others.length > 0 && !locked && !alike && (
        <div className="cx-banner cx-edit" style={{ marginTop: 0 }}>
          <div className="cx-grow">
            <b>Same person for {others.length === 1 ? 'both' : `all ${others.length + 1}`}?</b> {signed ? `Put ${str(data[sigKey(one.id, 'name')])}’s name, date and signature on every one.` : `Sign “${one.label}” first, then come back here.`}
          </div>
          <button type="button" className="btn sm" disabled={!signed} onClick={() => (set((d) => void others.forEach((r) => parts.forEach((k) => (d[sigKey(r.id, k)] = d[sigKey(one.id, k)] ?? '')))), said('Signed on every one'))}>
            Same person signs {others.length === 1 ? 'both' : `all ${others.length + 1}`}
          </button>
        </div>
      )}
      {sec.roles.map((r) => {
        const k = (part: string) => sigKey(r.id, part)
        return (
          <div key={r.id} className="card col" data-f={`sig:${r.id}`}>
            <div className="row wrap">
              <b className="grow">{r.label}</b>
              {s.engineers.length > 0 && r.id !== 'customer' && (
                <select
                  className="input cx-edit"
                  style={{ width: 190, height: 32 }}
                  value=""
                  aria-label="Use a saved engineer"
                  onChange={(e) => {
                    const eng = s.engineers.find((x) => x.id === e.target.value)
                    if (!eng) return
                    set((d) => {
                      d[k('name')] = eng.name
                      d[k('position')] = eng.position
                      d[k('signature')] = eng.signature
                      d[k('company')] = s.company.name
                      // dated the day it is signed, where the engineer is
                      if (!d[k('date')]) d[k('date')] = today()
                    })
                  }}
                >
                  <option value="">Sign as…</option>
                  {s.engineers.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name || 'Unnamed engineer'}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {r.declaration && <p className="small muted">{r.declaration}</p>}
            <div className="cert-fields">
              <div className="w4">
                <FieldInput f={{ id: 'n', label: 'Name (capitals)', type: 'text' }} mark={k('name')} value={data[k('name')]} onChange={(v) => set((d) => void (d[k('name')] = v), k('name'))} />
              </div>
              <div className="w4">
                <FieldInput f={{ id: 'p', label: 'Position', type: 'text' }} mark={k('position')} value={data[k('position')]} onChange={(v) => set((d) => void (d[k('position')] = v), k('position'))} />
              </div>
              <div className="w4">
                <FieldInput f={{ id: 'd', label: 'Date', type: 'date' }} mark={k('date')} value={data[k('date')]} onChange={(v) => set((d) => void (d[k('date')] = v), k('date'))} />
              </div>
              {r.id !== 'customer' && (
                <div className="w12">
                  <FieldInput f={{ id: 'c', label: 'For and on behalf of', type: 'text', placeholder: company }} mark={k('company')} value={data[k('company')]} onChange={(v) => set((d) => void (d[k('company')] = v), k('company'))} />
                </div>
              )}
            </div>
            <SignaturePad
              locked={locked}
              value={str(data[k('signature')]) || undefined}
              onChange={(v) =>
                set((d) => {
                  d[k('signature')] = v
                  if (v && !d[k('date')]) d[k('date')] = today()
                })
              }
            />
          </div>
        )
      })}
    </div>
  )
}
