// The parts of the certificate editor that are boxes to fill in: fields,
// inspection schedules and observations. Each box carries a `data-f` mark so
// the check before issue can take the user straight to it.

import { BookOpen, Camera, Check, DatabaseZap, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { PhotosOn } from '../features/Photos'
import { today } from '../model/ops'
import { photosOn } from '../model/photos'
import { useProject, useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { Modal, Toggle } from '../ui/kit'
import { mayBeAbsent, type Absent } from './absent'
import { Area, Chips } from './Area'
import './certs.css'
import { Boxes } from './DetailBoxes'
import { addMonths } from './due'
import { daysInFull, testedOn } from './front'
import { bringIn, newObservations } from './merge'
import { circuitsOn, DangerNotice, isDanger, ObsFields, ObsLibrary, type Found } from './ObsFields'
import { phraseKey } from './phrases'
import { allItems, askedFor, blank, boxValue, chkKey, codedSchedule, codeFor, counted, extraItems, isAdded, isCode, isExpectedIn, itemLabel, keepCode, markExpected, numbered, observations, rows, sayKey, str, type CheckItem, type FieldDef, type FormDef, type ObsRow, type SectionDef } from './schema'
import { said } from './said'
import { carries, keepTester, testersKnown } from './testers'

export type Data = Record<string, unknown>
export type SetFn = (fn: (d: Data) => void, key?: string) => void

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
  if (f.type === 'check' && !f.na)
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
  else if (f.type === 'check') {
    // there, not there to be bonded, or nothing said yet
    const on = value === true || value === 'Yes' ? '✓' : v
    input = (
      <div className="outcomes">
        {['✓', 'N/A'].map((o) => (
          <button key={o} type="button" className={on === o ? `on ${o === 'N/A' ? 'na' : ''}` : ''} onClick={() => onChange(on === o ? '' : o === '✓' ? true : o)}>
            {o}
          </button>
        ))}
      </div>
    )
  } else if (f.type === 'date' && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) input = <input type="text" value={v} onChange={(e) => onChange(e.target.value)} />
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
      {!quick && f.type === 'date' && f.na && (!v || v === 'N/A') && <Chips options={['N/A']} on={v || undefined} onPick={(o) => onChange(v ? '' : o)} />}
      {!quick && f.type === 'date' && f.id !== 'lastInspection' && !v && <Chips options={['Today']} onPick={() => onChange(today())} />}
      {!quick && QUICK[f.id] && !v && <Chips options={QUICK[f.id]} onPick={onChange} />}
      {f.hint && <span className="tiny faint">{f.hint}</span>}
    </div>
  )
}

/** The boxes on "Test instruments used": one tester that does everything is entered once. */
const TESTERS = ['instContinuity', 'instInsulation', 'instLoop', 'instRcd', 'instElectrode']

/** Under the box for the tester: the others there are, keeping one that has just been typed, and the one press for a tester that does everything. */
function WhichTester({ value, onPick, all }: { value: string; onPick: (v: string) => void; all?: () => void }) {
  const s = useStore((x) => x.settings)
  const known = testersKnown(s)
  const v = value.trim()
  const others = known.filter((x) => x !== v).slice(0, 4)
  return (
    <>
      <Chips
        options={others}
        onPick={(x) => {
          onPick(x)
          // the next certificate on this device starts with it
          carries(x)
        }}
      />
      {v && (all || !known.includes(v)) && (
        <div className="cx-chips cx-edit">
          {all && (
            <button type="button" className="btn sm" onClick={all}>
              Same tester for every test
            </button>
          )}
          {!known.includes(v) && (
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => {
                carries(v)
                useStore.getState().changeSettings('Kept in Settings. The next certificate starts with it', (d) => keepTester(d, v))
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

/** `only`: the boxes that have been given something to say, as one copied from another app never had the rest. */
export function Fields({ fields, data, set, formId, issued, only }: { fields: FieldDef[]; data: Data; set: SetFn; formId: string; issued: boolean; only?: boolean }) {
  // the next inspection is so many years on from this one
  const base = [str(data.inspDateTo), str(data.inspDateFrom)].find((v) => /^\d{4}-\d{2}-\d{2}$/.test(v)) ?? today()
  const years = [1, 3, 5, 10]
  // and the next service or test so many months on from this visit
  const visit = /^\d{4}-\d{2}-\d{2}$/.test(str(data.visitDate)) ? str(data.visitDate) : today()
  const months: [string, number][] = [['1 month', 1], ['6 months', 6], ['1 year', 12]]
  const taken = useMemo(() => testedOn(data), [data])
  /** What is offered under a box, where the rest of the certificate says what it is likely to be. */
  const quick = (f: FieldDef): ReactNode => {
    const v = str(data[f.id])
    if (f.id === 'instMft') return <WhichTester value={v} onPick={(x) => set((d) => void (d.instMft = x))} all={fields.some((x) => TESTERS.includes(x.id)) && TESTERS.some((id) => str(data[id]) !== v) ? () => set((d) => void TESTERS.forEach((id) => (d[id] = d.instMft))) : undefined} />
    if (f.id === 'nextVisit') return <Chips options={months.map(([t]) => t)} on={months.find(([, n]) => addMonths(visit, n) === v)?.[0]} onPick={(o) => set((d) => void (d[f.id] = addMonths(visit, months.find(([t]) => t === o)![1])), f.id)} />
    if (f.id === 'nextInspectionDate')
      return <Chips options={years.map((y) => `${y} year${y === 1 ? '' : 's'}`)} on={years.map((y) => (addMonths(base, y * 12) === v ? `${y} year${y === 1 ? '' : 's'}` : '')).find(Boolean)} onPick={(o) => set((d) => void (d[f.id] = addMonths(base, parseInt(o) * 12)), f.id)} />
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
    const lit = f.id === 'elCount' ? rows(data, 'luminaires').length : 0
    if (lit && v.trim() !== String(lit)) return <Chips options={[`${lit} listed below`]} onPick={() => set((d) => void (d[f.id] = String(lit)))} />
    if (f.id === 'agreedWith' && !v) return <Chips options={[...new Set([str(data.clientName).trim(), str(data.occupier).trim()].filter(Boolean))]} onPick={(o) => set((d) => void (d[f.id] = o))} />
    return undefined
  }
  return (
    <Boxes>
      {askedFor(fields, data).filter((f) => !only || data[f.id] !== undefined).map((f) => (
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
            quick={quick(f)}
          />
          )}
        </div>
      ))}
    </Boxes>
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
      if (isCode(next)) keepCode(d, it.no)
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
    if (it.note) continue
    if (it.head) head = it.no
    // a part that is one item has nothing under it
    else if (it.as?.endsWith('.0')) head = ''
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
        it.note ? (
          <p key={it.no} className="tiny faint cx-inlist">
            {it.text}
          </p>
        ) : it.head ? (
          <div key={`h${it.no}`} className="check-row head" style={{ gridTemplateColumns: '48px minmax(0,1fr)' }}>
            <span className="no">{it.as ?? itemLabel(it.no)}</span>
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
            <span className="no">{it.as ?? itemLabel(it.no)}</span>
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
              ) : it.typed && !locked ? (
                <input
                  className="input"
                  style={{ height: 32 }}
                  value={str(data[sayKey(sec.id, it.no)])}
                  placeholder={it.typed}
                  aria-label={`Item ${it.as ?? itemLabel(it.no)}: ${it.text}`}
                  onChange={(e) => set((d) => void (d[sayKey(sec.id, it.no)] = e.target.value), `say${it.no}`)}
                />
              ) : (
                <>
                  {it.text}
                  {it.ref && <span className="tiny faint"> ({it.ref})</span>}
                  {it.covers && !locked && <span className="tiny faint cx-covers">{it.covers}</span>}
                </>
              )}
            </span>
            <span className="outcomes">
              {(it.cross ? [...sec.outcomes, '✗'] : sec.outcomes).map((o) => (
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
        <p className="small muted">Ticked ones are not in this job. Untick anything that is really there. Items already recorded are left alone.</p>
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
                {x.items.length === 1 ? 'Item' : 'Items'} {x.says.filter(Boolean).join(', ')}
                {x.sure ? '' : ' · the job does not say'}
              </span>
            </span>
          </label>
        ))}
      </div>
    </Modal>
  )
}

// ───────── Observations ─────────

/** The photos put with an observation: added while the report is being written, and counted once it has gone out. */
function ObsPhotos({ oid, cert, n }: { oid?: string; cert: Certificate; n: number }) {
  const p = useProject()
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
    <div className="cx-edit">
      <PhotosOn on={{ t: 'obs', id: oid }} title={false} />
      {kept > 0 && <span className="tiny muted">{kept === list.length ? 'Kept' : `${kept} kept`} out of the client’s copy, so not printed</span>}
    </div>
  )
}

export function Observations({ form, cert, set, bare }: { form: FormDef; cert: Certificate; set: SetFn; /** A template: there is no job to look at. */ bare?: boolean }) {
  const p = useProject()
  const [lib, setLib] = useState(false)
  const [fresh, setFresh] = useState(-1)
  const { data } = cert
  const list = observations(data)
  const sched = codedSchedule(form)
  const items = sched ? allItems(sched, data).filter((x) => !(isAdded(x.no) && !x.text.trim())) : []
  const waiting = cert.status === 'issued' || bare || !p ? [] : newObservations(p, data)
  const circuits = useMemo(() => circuitsOn(bare ? undefined : p, data), [bare, p, data])
  /** Change an observation, and bring the item or items it stands for on the inspection schedule into step. */
  const put = (i: number) => (to: Partial<Found>, box?: string) =>
    set((d) => {
      const was = observations(d)[i]
      if (!was) return
      d.obs = observations(d).map((o, n) => (n === i ? { ...o, ...to } : o))
      if (to.code !== undefined || to.item !== undefined) for (const item of new Set([was.item, observations(d)[i].item])) keepCode(d, item)
    }, box && `ob${box}${i}`)
  const add = (o: Partial<ObsRow>) => {
    setFresh(o.text ? -1 : list.length)
    set((d) => bringIn(d, [{ code: 'C3', text: '', where: '', item: '', ...o }]))
  }
  const remove = (i: number) => {
    set((d) => {
      const o = observations(d)[i]
      d.obs = observations(d).filter((_, n) => n !== i)
      if (o) keepCode(d, o.item)
    })
    said('Observation taken off')
  }
  const order = numbered(list)
  const part = (codes: string[], title: string, sub: string) => {
    const mine = order.filter((x) => codes.includes(x.o.code))
    return (
      <div className="col gap8">
        <div className="row wrap">
          <b>{title}</b>
          <span className="tiny muted">{sub}</span>
        </div>
        {mine.length === 0 && <div className="small faint">None recorded.</div>}
        {mine.map(({ o, i, n, says }) => (
          <div key={o.oid ?? i} className="card tight" data-f={`obs:${i}`} style={{ borderLeft: `3px solid var(--${o.code === 'C1' || o.code === 'C2' ? 'bad' : 'warn'})` }}>
            <ObsFields
              v={{ code: o.code, text: o.text, where: o.where, item: o.item, circuit: o.circuit ?? '' }}
              put={put(i)}
              name={`observation ${n}`}
              circuits={circuits}
              items={items}
              start={fresh === i}
              before={
                <b className="small mono" title="Its number on the printed report">
                  {says}
                </b>
              }
              after={
                <button type="button" className="icon-btn sm cx-edit" aria-label={`Delete observation ${n}`} onClick={() => remove(i)}>
                  <Trash2 size={14} />
                </button>
              }
              photos={!bare && <ObsPhotos oid={o.oid} cert={cert} n={n} />}
            />
            {!bare && cert.status !== 'issued' && o.oid && isDanger(o) && p?.observations.some((x) => x.id === o.oid) && <DangerNotice of={o.oid} />}
          </div>
        ))}
      </div>
    )
  }
  return (
    <div className="col gap12">
      <div className="row wrap cx-edit" style={{ gap: 6 }}>
        <button type="button" className="btn sm" onClick={() => add({})}>
          <Plus size={14} /> Add observation
        </button>
        <button type="button" className="btn sm" onClick={() => setLib(true)}>
          <BookOpen size={14} /> Common observations
        </button>
        {waiting.length > 0 && (
          <button type="button" className="btn sm" onClick={() => set((d) => bringIn(d, newObservations(p, d)))}>
            <DatabaseZap size={14} /> Bring in {waiting.length} from the job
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
            add(o)
            setLib(false)
          }}
        />
      )}
    </div>
  )
}
