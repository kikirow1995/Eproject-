// The parts of the certificate editor that are boxes to fill in: fields,
// inspection schedules, observations and declarations. Each box carries a
// `data-f` mark so the check before issue can take the user straight to it.

import { BookOpen, Check, DatabaseZap, Plus, Search, Trash2 } from 'lucide-react'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { today } from '../model/ops'
import { useProject, useStore } from '../model/store'
import { Modal, Toggle } from '../ui/kit'
import { SignaturePad } from '../ui/Signature'
import { projectObservations } from './autofill'
import './certs.css'
import { addMonths } from './due'
import { libraryText, OBS_KEY, phraseKey, remember, saved, searchLibrary, suggest } from './phrases'
import { allItems, chkKey, extraItems, isAdded, isCode, itemLabel, observations, sigKey, str, type CheckItem, type FieldDef, type ObsRow, type SectionDef } from './schema'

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

export function FieldInput({ f, value, onChange, mark, formId, quick }: { f: FieldDef; value: unknown; onChange: (v: unknown) => void; mark?: string; formId?: string; quick?: ReactNode }) {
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
    <div className="field" data-f={mark ?? f.id}>
      <label>{f.label}</label>
      {input}
      {quick}
      {!quick && f.type === 'date' && !v && <Chips options={['Today']} onPick={() => onChange(today())} />}
      {!quick && QUICK[f.id] && !v && <Chips options={QUICK[f.id]} onPick={onChange} />}
      {f.hint && <span className="tiny faint">{f.hint}</span>}
    </div>
  )
}

export function Fields({ fields, data, set, formId }: { fields: FieldDef[]; data: Data; set: SetFn; formId: string }) {
  // the next inspection is so many years on from this one
  const base = /^\d{4}-\d{2}-\d{2}$/.test(str(data.inspDateTo)) ? str(data.inspDateTo) : today()
  const years = [1, 3, 5, 10]
  return (
    <div className="cert-fields">
      {fields.map((f) => (
        <div key={f.id} className={f.w ? `w${f.w}` : ''}>
          <FieldInput
            f={f}
            formId={formId}
            value={data[f.id]}
            onChange={(v) => set((d) => void (d[f.id] = v), f.id)}
            quick={
              f.id === 'nextInspectionDate' ? (
                <Chips options={years.map((y) => `${y} year${y === 1 ? '' : 's'}`)} on={years.map((y) => (addMonths(base, y * 12) === str(data[f.id]) ? `${y} year${y === 1 ? '' : 's'}` : '')).find(Boolean)} onPick={(o) => set((d) => void (d[f.id] = addMonths(base, parseInt(o) * 12)), f.id)} />
              ) : undefined
            }
          />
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
export function Checklist({ sec, data, set, hasObs }: { sec: Extract<SectionDef, { kind: 'checklist' }>; data: Data; set: SetFn; hasObs: boolean }) {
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
      const idx = list.findIndex((x) => x.item === it.no)
      if (isCode(next)) {
        if (idx >= 0) list[idx] = { ...list[idx], code: next }
        else list.push({ code: next, text: it.text, where: '', item: it.no })
      } else if (idx >= 0 && (list[idx].text.trim() === it.text.trim() || !list[idx].text.trim())) list.splice(idx, 1)
      d.obs = list
    })
  const fill = (o: string) =>
    set((d) => {
      for (const it of counted) if (!str(d[chkKey(sec.id, it.no)])) d[chkKey(sec.id, it.no)] = o
    })
  const addItem = () =>
    set((d) => {
      const extra = extraItems(d, sec.id)
      const top = extra.reduce((n, x) => Math.max(n, Number(x.no.slice(1)) || 0), 0)
      d[`extra:${sec.id}`] = [...extra, { no: `X${top + 1}`, text: '' }]
    })
  const removeItem = (it: CheckItem) =>
    set((d) => {
      d[`extra:${sec.id}`] = extraItems(d, sec.id).filter((x) => x.no !== it.no)
      delete d[chkKey(sec.id, it.no)]
      // its observation goes with it, unless that has been written up in words of its own
      if (sync)
        d.obs = observations(d)
          .filter((o) => !(o.item === it.no && (o.text.trim() === it.text.trim() || !o.text.trim())))
          .map((o) => (o.item === it.no ? { ...o, item: '' } : o))
    })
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
      {items.map((it) =>
        it.head ? (
          <div key={`h${it.no}`} className="check-row head" style={{ gridTemplateColumns: '48px minmax(0,1fr)' }}>
            <span className="no">{itemLabel(it.no)}</span>
            <span>
              {it.text}
              {it.ref && <span className="tiny faint"> ({it.ref})</span>}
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

/** `schedId` is the inspection schedule whose items the observations are tied to, where the form has one. */
export function Observations({ data, set, schedId }: { data: Data; set: SetFn; schedId?: string }) {
  const p = useProject()
  const [lib, setLib] = useState(false)
  const list = observations(data)
  const upd = (i: number, patch: Partial<ObsRow>, key?: string) => set((d) => void (d.obs = observations(d).map((o, n) => (n === i ? { ...o, ...patch } : o))), key)
  const recode = (i: number, code: string) =>
    set((d) => {
      const o = observations(d)[i]
      d.obs = observations(d).map((x, n) => (n === i ? { ...x, code } : x))
      // the item on the inspection schedule takes the same code
      if (o?.item && schedId) d[chkKey(schedId, o.item)] = code
    })
  const remove = (i: number) =>
    set((d) => {
      const o = observations(d)[i]
      d.obs = observations(d).filter((_, n) => n !== i)
      // with its observation gone the item is no longer coded: it is left to be recorded afresh
      if (o?.item && schedId && d[chkKey(schedId, o.item)] === o.code) d[chkKey(schedId, o.item)] = ''
    })
  const part = (codes: string[], title: string, sub: string) => {
    const mine = list.map((o, i) => ({ o, i })).filter((x) => codes.includes(x.o.code))
    return (
      <div className="col gap4">
        <div className="row wrap">
          <b>{title}</b>
          <span className="tiny muted">{sub}</span>
        </div>
        {mine.length === 0 && <div className="small faint">None recorded.</div>}
        {mine.map(({ o, i }) => (
          <div key={i} className="card tight col gap4" data-f={`obs:${i}`} style={{ borderLeft: `3px solid var(--${o.code === 'C1' || o.code === 'C2' ? 'bad' : 'warn'})` }}>
            <div className="row">
              <span className="outcomes">
                {CODES.map((c) => (
                  <button key={c} type="button" className={o.code === c ? `on ${outcomeClass(c)}` : ''} title={CODE_TEXT[c]} onClick={() => recode(i, c)}>
                    {c}
                  </button>
                ))}
              </span>
              {o.item && <span className="chip">item {itemLabel(o.item)}</span>}
              <span className="grow" />
              <button type="button" className="icon-btn sm cx-edit" aria-label="Delete observation" onClick={() => remove(i)}>
                <Trash2 size={14} />
              </button>
            </div>
            <Area className="input" style={{ height: 'auto', padding: 8 }} rows={2} value={o.text} placeholder="Observation" label="Observation" phrase={OBS_KEY} onChange={(v) => upd(i, { text: v }, `ot${i}`)} />
            <input className="input" style={{ height: 34 }} value={o.where} placeholder="Location" aria-label="Location" onChange={(e) => upd(i, { where: e.target.value }, `ow${i}`)} />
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
        {p.observations.some((o) => o.code !== 'NOTE' && !o.resolved) && (
          <button
            type="button"
            className="btn sm"
            onClick={() =>
              set((d) => {
                const cur = observations(d)
                d.obs = [...cur, ...projectObservations(p).filter((x) => !cur.some((y) => y.text === x.text))]
              })
            }
          >
            <DatabaseZap size={14} /> Pull from the project
          </button>
        )}
      </div>
      {list.length === 0 && <div className="issue info">No remedial action is required — no observations recorded.</div>}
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
  return (
    <div className="col gap12">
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
