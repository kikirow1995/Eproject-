import { ArrowLeft, Check, ChevronDown, ChevronRight, DatabaseZap, FileDown, Plus, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { circuitRef, today } from '../model/ops'
import { useProject, useStore } from '../model/store'
import type { Certificate, ID } from '../model/types'
import { confirmDialog, fmtDate, Modal, Toggle, useIsPhone } from '../ui/kit'
import { SignaturePad } from '../ui/Signature'
import { autofill, boardSchedule, minorWorksValues, projectObservations } from './autofill'
import { FORM } from './forms'
import {
  allItems,
  BOARD_FIELDS,
  boards,
  chkKey,
  CIRCUIT_COLS,
  isCode,
  observations,
  rows,
  sectionProgress,
  sigKey,
  str,
  tblKey,
  WIRING_CODES,
  type BoardSched,
  type CheckItem,
  type ColumnDef,
  type FieldDef,
  type ObsRow,
  type Row,
  type SectionDef,
} from './schema'

type Data = Record<string, unknown>
type SetFn = (fn: (d: Data) => void, key?: string) => void

// ───────── Fields ─────────

function FieldInput({ f, value, onChange }: { f: FieldDef; value: unknown; onChange: (v: unknown) => void }) {
  const v = str(value)
  if (f.type === 'check') return <Toggle label={f.label} checked={value === true || value === 'Yes'} onChange={onChange} />
  let input: ReactNode
  if (f.type === 'area') input = <textarea rows={Math.max(2, Math.min(8, v.split('\n').length + 1))} value={v} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />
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
          <button key={o} className={v === o ? `on ${o === 'No' ? 'c2' : o === 'N/A' || o === 'Not apparent' ? 'na' : ''}` : ''} onClick={() => onChange(v === o ? '' : o)}>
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
    <div className="field">
      <label>{f.label}</label>
      {input}
      {f.hint && <span className="tiny faint">{f.hint}</span>}
    </div>
  )
}

function Fields({ fields, data, set, prefix = '' }: { fields: FieldDef[]; data: Data; set: SetFn; prefix?: string }) {
  return (
    <div className="cert-fields">
      {fields.map((f) => (
        <div key={f.id} className={f.w ? `w${f.w}` : ''}>
          <FieldInput f={f} value={data[prefix + f.id]} onChange={(v) => set((d) => void (d[prefix + f.id] = v), prefix + f.id)} />
        </div>
      ))}
    </div>
  )
}

// ───────── Checklist ─────────

const outcomeClass = (o: string) => (o === 'C1' ? 'c1' : o === 'C2' || o === '✗' ? 'c2' : o === 'C3' ? 'c3' : o === 'FI' ? 'fi' : o === 'N/A' ? 'na' : o === 'LIM' ? 'lim' : o === 'N/V' ? 'nv' : '')

function Checklist({ sec, data, set, hasObs }: { sec: Extract<SectionDef, { kind: 'checklist' }>; data: Data; set: SetFn; hasObs: boolean }) {
  const items = allItems(sec, data)
  const real = items.filter((i) => !i.head)
  const remaining = real.filter((i) => !str(data[chkKey(sec.id, i.no)])).length
  const pick = (it: CheckItem, o: string) =>
    set((d) => {
      const k = chkKey(sec.id, it.no)
      const next = d[k] === o ? '' : o
      d[k] = next
      if (!hasObs) return
      const list = [...observations(d)]
      const idx = list.findIndex((x) => x.item === it.no)
      if (isCode(next)) {
        if (idx >= 0) list[idx] = { ...list[idx], code: next }
        else list.push({ code: next, text: it.text, where: '', item: it.no })
      } else if (idx >= 0 && list[idx].text === it.text) list.splice(idx, 1)
      d.obs = list
    })
  const fill = (o: string) =>
    set((d) => {
      for (const it of real) if (!str(d[chkKey(sec.id, it.no)])) d[chkKey(sec.id, it.no)] = o
    })
  const extra = (data[`extra:${sec.id}`] as CheckItem[] | undefined) ?? []
  return (
    <div>
      <div className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
        <span className="small muted grow">{remaining ? `${remaining} of ${real.length} still to record` : `All ${real.length} items recorded`}</span>
        {remaining > 0 && (
          <>
            <button className="btn sm" onClick={() => fill('✓')} title="Record every item not yet marked as satisfactory">
              <Check size={14} /> Rest ✓
            </button>
            {sec.outcomes.includes('N/A') && (
              <button className="btn sm" onClick={() => fill('N/A')}>
                Rest N/A
              </button>
            )}
          </>
        )}
      </div>
      {items.map((it) =>
        it.head ? (
          <div key={`h${it.no}`} className="check-row head" style={{ gridTemplateColumns: '48px minmax(0,1fr)' }}>
            <span className="no">{it.no}</span>
            <span>
              {it.text}
              {it.ref && <span className="tiny faint"> ({it.ref})</span>}
            </span>
          </div>
        ) : (
          <div key={it.no} className="check-row">
            <span className="no">{it.no}</span>
            <span className="small">
              {it.no.startsWith('X') ? (
                <input
                  className="input"
                  style={{ height: 32 }}
                  value={it.text}
                  placeholder="Describe the item inspected"
                  onChange={(e) =>
                    set((d) => {
                      d[`extra:${sec.id}`] = extra.map((x) => (x.no === it.no ? { ...x, text: e.target.value } : x))
                    }, `x${it.no}`)
                  }
                />
              ) : (
                <>
                  {it.text}
                  {it.ref && <span className="tiny faint"> ({it.ref})</span>}
                </>
              )}
            </span>
            <span className="outcomes">
              {sec.outcomes.map((o) => (
                <button key={o} className={data[chkKey(sec.id, it.no)] === o ? `on ${outcomeClass(o)}` : ''} onClick={() => pick(it, o)}>
                  {o}
                </button>
              ))}
            </span>
          </div>
        ),
      )}
      <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => set((d) => void (d[`extra:${sec.id}`] = [...extra, { no: `X${extra.length + 1}`, text: '' }]))}>
        <Plus size={14} /> Add an item
      </button>
    </div>
  )
}

// ───────── Free tables ─────────

function Cell({ col, value, onChange }: { col: ColumnDef; value: string; onChange: (v: string) => void }) {
  if (col.type === 'tick')
    return (
      <button className="btn sm" style={{ width: 34, padding: 0, color: value === '✓' ? 'var(--ok)' : value === '✗' ? 'var(--bad)' : 'var(--faint)' }} onClick={() => onChange(value === '' ? '✓' : value === '✓' ? '✗' : value === '✗' ? 'N/A' : '')} aria-label={col.label}>
        {value || '–'}
      </button>
    )
  if (col.type === 'select')
    return (
      <select className="input" style={{ height: 32, minWidth: (col.w ?? 4) * 13 }} value={value} onChange={(e) => onChange(e.target.value)} aria-label={col.label}>
        <option value="">—</option>
        {col.options?.map((o) => <option key={o}>{o}</option>)}
      </select>
    )
  return <input className="input" style={{ height: 32, minWidth: (col.w ?? 4) * 13, padding: '0 7px' }} value={value} onChange={(e) => onChange(e.target.value)} aria-label={col.label} />
}

function RowTable(props: { columns: ColumnDef[]; rows: Row[]; onChange: (rows: Row[]) => void; addLabel?: string; keyId: string }) {
  const phone = useIsPhone()
  const [open, setOpen] = useState<number | null>(null)
  const upd = (i: number, k: string, v: string) => props.onChange(props.rows.map((r, n) => (n === i ? { ...r, [k]: v } : r)))
  const add = () => {
    props.onChange([...props.rows, Object.fromEntries(props.columns.map((c) => [c.id, '']))])
    setOpen(props.rows.length)
  }
  const del = (i: number) => props.onChange(props.rows.filter((_, n) => n !== i))
  const addBtn = (
    <button className="btn sm" style={{ marginTop: 8 }} onClick={add}>
      <Plus size={14} /> {props.addLabel ?? 'Add row'}
    </button>
  )
  if (phone)
    return (
      <div className="col gap4">
        {props.rows.map((r, i) => {
          const isOpen = open === i
          const head = props.columns
            .slice(0, 3)
            .map((c) => r[c.id])
            .filter(Boolean)
            .join(' · ')
          return (
            <div key={i} className="card tight">
              <div className="row" onClick={() => setOpen(isOpen ? null : i)} style={{ cursor: 'pointer' }}>
                {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                <b className="grow ellipsis">{head || `Row ${i + 1}`}</b>
                <button
                  className="icon-btn sm"
                  aria-label="Delete row"
                  onClick={(e) => {
                    e.stopPropagation()
                    del(i)
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              {isOpen && (
                <div className="grid c2" style={{ marginTop: 8 }}>
                  {props.columns.map((c) => (
                    <div key={c.id} className="field">
                      <label>{c.label}</label>
                      <Cell col={{ ...c, w: 1 }} value={r[c.id] ?? ''} onChange={(v) => upd(i, c.id, v)} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
        {addBtn}
      </div>
    )
  return (
    <div>
      <div className="table-wrap">
        <table className="tbl sched">
          <thead>
            <tr>
              {props.columns.map((c) => (
                <th key={c.id} title={c.label}>
                  {c.short ?? c.label}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {props.rows.map((r, i) => (
              <tr key={i}>
                {props.columns.map((c) => (
                  <td key={c.id}>
                    <Cell col={c} value={r[c.id] ?? ''} onChange={(v) => upd(i, c.id, v)} />
                  </td>
                ))}
                <td>
                  <button className="icon-btn sm" aria-label="Delete row" onClick={() => del(i)}>
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
            {props.rows.length === 0 && (
              <tr>
                <td colSpan={props.columns.length + 1} className="muted">
                  Nothing entered yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {addBtn}
    </div>
  )
}

// ───────── Board schedules ─────────

function Boards({ data, set }: { data: Data; set: SetFn }) {
  const p = useProject()
  const list = boards(data)
  const upd = (i: number, fn: (b: BoardSched) => BoardSched, key?: string) => set((d) => void (d.boards = boards(d).map((b, n) => (n === i ? fn(b) : b))), key)
  return (
    <div className="col gap16">
      <div className="row wrap" style={{ gap: 6 }}>
        <button
          className="btn sm primary"
          onClick={async () => {
            if (list.length && !(await confirmDialog('Replace the schedules?', 'The schedules on this certificate will be rebuilt from the project’s boards, circuits and recorded test results. Anything typed into them by hand will be lost.', 'Replace', false))) return
            set((d) => void (d.boards = p.boards.map((b) => boardSchedule(p, b))))
          }}
        >
          <DatabaseZap size={14} /> {list.length ? 'Rebuild from project' : 'Pull boards and circuits from project'}
        </button>
        <button className="btn sm" onClick={() => set((d) => void (d.boards = [...boards(d), { id: `m${Date.now()}`, f: { name: `DB${list.length + 1}` }, circuits: [] }]))}>
          <Plus size={14} /> Blank schedule
        </button>
      </div>
      {list.map((b, i) => (
        <div key={b.id} className="card col gap12">
          <div className="row">
            <span className="chip accent">DB</span>
            <h3 className="grow ellipsis">{b.f.name || 'Distribution board'}</h3>
            <button className="icon-btn sm" aria-label="Remove schedule" title="Remove this schedule" onClick={() => set((d) => void (d.boards = boards(d).filter((_, n) => n !== i)))}>
              <Trash2 size={15} />
            </button>
          </div>
          <div className="cert-fields">
            {BOARD_FIELDS.map((f) => (
              <div key={f.id} className={f.w ? `w${f.w}` : ''}>
                <FieldInput f={f} value={b.f[f.id]} onChange={(v) => upd(i, (x) => ({ ...x, f: { ...x.f, [f.id]: str(v) } }), `b${i}${f.id}`)} />
              </div>
            ))}
          </div>
          <RowTable keyId={b.id} columns={CIRCUIT_COLS} rows={b.circuits} addLabel="Add circuit" onChange={(r) => upd(i, (x) => ({ ...x, circuits: r }), `bc${i}`)} />
        </div>
      ))}
      {list.length === 0 && <div className="muted small">No schedules yet. Pull them from the project to fill in every circuit, its protective device, cable and the readings you have recorded.</div>}
      <div className="tiny faint">{WIRING_CODES}</div>
    </div>
  )
}

// ───────── Observations ─────────

const CODE_TEXT: Record<string, string> = { C1: 'Danger present — risk of injury, immediate remedial action required', C2: 'Potentially dangerous — urgent remedial action required', C3: 'Improvement recommended', FI: 'Further investigation' }

function Observations({ data, set }: { data: Data; set: SetFn }) {
  const p = useProject()
  const list = observations(data)
  const upd = (i: number, patch: Partial<ObsRow>, key?: string) => set((d) => void (d.obs = observations(d).map((o, n) => (n === i ? { ...o, ...patch } : o))), key)
  const part = (codes: string[], title: string, sub: string) => {
    const mine = list.map((o, i) => ({ o, i })).filter((x) => codes.includes(x.o.code))
    return (
      <div className="col gap4">
        <div className="row">
          <b>{title}</b>
          <span className="tiny muted">{sub}</span>
        </div>
        {mine.length === 0 && <div className="small faint">None recorded.</div>}
        {mine.map(({ o, i }) => (
          <div key={i} className="card tight col gap4" style={{ borderLeft: `3px solid var(--${o.code === 'C1' || o.code === 'C2' ? 'bad' : 'warn'})` }}>
            <div className="row">
              <span className="outcomes">
                {['C1', 'C2', 'C3', 'FI'].map((c) => (
                  <button key={c} className={o.code === c ? `on ${outcomeClass(c)}` : ''} title={CODE_TEXT[c]} onClick={() => upd(i, { code: c })}>
                    {c}
                  </button>
                ))}
              </span>
              {o.item && <span className="chip">item {o.item}</span>}
              <span className="grow" />
              <button className="icon-btn sm" aria-label="Delete observation" onClick={() => set((d) => void (d.obs = observations(d).filter((_, n) => n !== i)))}>
                <Trash2 size={14} />
              </button>
            </div>
            <textarea className="input" style={{ height: 'auto', padding: 8 }} rows={2} value={o.text} placeholder="Observation" onChange={(e) => upd(i, { text: e.target.value }, `ot${i}`)} />
            <input className="input" style={{ height: 34 }} value={o.where} placeholder="Location" onChange={(e) => upd(i, { where: e.target.value }, `ow${i}`)} />
          </div>
        ))}
      </div>
    )
  }
  return (
    <div className="col gap12">
      <div className="row wrap" style={{ gap: 6 }}>
        <button className="btn sm" onClick={() => set((d) => void (d.obs = [...observations(d), { code: 'C3', text: '', where: '', item: '' }]))}>
          <Plus size={14} /> Add observation
        </button>
        {p.observations.some((o) => o.code !== 'NOTE' && !o.resolved) && (
          <button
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
    </div>
  )
}

// ───────── Signatures ─────────

function Signatures({ sec, data, set }: { sec: Extract<SectionDef, { kind: 'signatures' }>; data: Data; set: SetFn }) {
  const s = useStore((x) => x.settings)
  return (
    <div className="col gap12">
      {sec.roles.map((r) => {
        const k = (part: string) => sigKey(r.id, part)
        return (
          <div key={r.id} className="card col">
            <div className="row wrap">
              <b className="grow">{r.label}</b>
              {s.engineers.length > 0 && r.id !== 'customer' && (
                <select
                  className="input"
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
                <FieldInput f={{ id: 'n', label: 'Name (capitals)', type: 'text' }} value={data[k('name')]} onChange={(v) => set((d) => void (d[k('name')] = v), k('name'))} />
              </div>
              <div className="w4">
                <FieldInput f={{ id: 'p', label: 'Position', type: 'text' }} value={data[k('position')]} onChange={(v) => set((d) => void (d[k('position')] = v), k('position'))} />
              </div>
              <div className="w4">
                <FieldInput f={{ id: 'd', label: 'Date', type: 'date' }} value={data[k('date')]} onChange={(v) => set((d) => void (d[k('date')] = v), k('date'))} />
              </div>
              {r.id !== 'customer' && (
                <div className="w12">
                  <FieldInput f={{ id: 'c', label: 'For and on behalf of', type: 'text', placeholder: s.company.name }} value={data[k('company')]} onChange={(v) => set((d) => void (d[k('company')] = v), k('company'))} />
                </div>
              )}
            </div>
            <SignaturePad key={str(data[k('signature')]).length > 0 ? 'has' : 'none'} value={str(data[k('signature')]) || undefined} onChange={(v) => set((d) => void (d[k('signature')] = v))} />
          </div>
        )
      })}
    </div>
  )
}

// ───────── Editor ─────────

export function CertEditor({ id }: { id: ID }) {
  const p = useProject()
  const settings = useStore((x) => x.settings)
  const { mutate, setUi, toast } = useStore.getState()
  const phone = useIsPhone()
  const [pull, setPull] = useState(false)
  const [busy, setBusy] = useState(false)
  const cert = p.certificates.find((c) => c.id === id)
  const form = cert ? FORM[cert.formId] : undefined
  if (!cert || !form) return null
  const data = cert.data
  const setCert = (fn: (c: Certificate) => void, key?: string) =>
    mutate((d) => {
      const c = d.certificates.find((x) => x.id === id)
      if (!c) return
      fn(c)
      c.updated = new Date().toISOString()
    }, key ? `cert${id}${key}` : undefined)
  const set: SetFn = (fn, key) => setCert((c) => fn(c.data), key)
  const hasObs = form.sections.some((s) => s.kind === 'observations')
  const assessment = form.assess?.(data)
  const jump = (sid: string) => document.getElementById(`sec-${sid}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const pdf = async () => {
    setBusy(true)
    try {
      const m = await import('./pdf')
      await m.exportPdf(cert, form, p, settings)
    } catch (e) {
      console.error(e)
      toast('The PDF could not be created on this device.')
    }
    setBusy(false)
  }

  return (
    <>
      <div className="topbar">
        <button className="icon-btn" onClick={() => setUi({ certId: undefined })} aria-label="Back to certificates">
          <ArrowLeft size={19} />
        </button>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="title ellipsis">{form.short}</div>
          <div className="tiny muted ellipsis">
            {cert.number} · {form.standard}
          </div>
        </div>
        <select
          className="input"
          style={{ width: phone ? 92 : 120, height: 34, padding: phone ? '0 22px 0 8px' : undefined, fontSize: phone ? 13 : undefined, flex: '0 0 auto' }}
          value={cert.status}
          aria-label="Status"
          onChange={(e) =>
            setCert((c) => {
              c.status = e.target.value as Certificate['status']
              c.issued = c.status === 'issued' ? today() : undefined
            })
          }
        >
          <option value="draft">Draft</option>
          <option value="complete">Complete</option>
          <option value="issued">Issued</option>
        </select>
        <button className="btn" onClick={() => setPull(true)} title="Fill from the project">
          <DatabaseZap size={16} /> <span className="desk-only">Pull from project</span>
        </button>
        <button className="btn primary" onClick={() => void pdf()} disabled={busy}>
          <FileDown size={16} /> {busy ? 'Working…' : 'PDF'}
        </button>
      </div>

      <div className="cert-layout">
        <div className="cert-nav">
          <div className="field" style={{ marginBottom: 10 }}>
            <label>Certificate number</label>
            <input className="input" value={cert.number} onChange={(e) => setCert((c) => void (c.number = e.target.value), 'num')} />
          </div>
          {form.sections.map((s) => {
            const pr = sectionProgress(s, data)
            const done = pr.total > 0 && pr.done >= pr.total
            return (
              <button key={s.id} className="list-item" style={{ minHeight: 38, padding: '6px 8px' }} onClick={() => jump(s.id)}>
                <span className="dot" style={{ background: done ? 'var(--ok)' : pr.done ? 'var(--warn)' : 'var(--line-2)' }} />
                <span className="grow small" style={{ lineHeight: 1.25 }}>
                  {s.title}
                </span>
                {s.kind !== 'text' && s.kind !== 'observations' && pr.total > 1 && (
                  <span className="tiny faint mono">
                    {pr.done}/{pr.total}
                  </span>
                )}
              </button>
            )
          })}
          <div className="divider" />
          <button
            className="btn sm ghost danger"
            onClick={async () => {
              if (!(await confirmDialog('Delete this certificate?', `${cert.number} will be removed from this project. You can undo this.`))) return
              setUi({ certId: undefined })
              mutate((d) => void (d.certificates = d.certificates.filter((c) => c.id !== id)))
            }}
          >
            <Trash2 size={14} /> Delete certificate
          </button>
        </div>

        <div className="cert-main">
          <div className="cert-section">
            <div className="row wrap" style={{ gap: 10 }}>
              <h1 className="grow" style={{ fontSize: 20 }}>
                {form.title}
              </h1>
              {assessment && assessment.level !== 'none' && <span className={`chip ${assessment.level === 'ok' ? 'ok' : assessment.level === 'bad' ? 'bad' : 'warn'}`}>{assessment.label}</span>}
            </div>
            <div className="small muted" style={{ marginTop: 4 }}>
              {form.standard} · created {fmtDate(cert.created)}
              {cert.issued ? ` · issued ${fmtDate(cert.issued)}` : ''}
            </div>
            {phone && (
              <div className="row" style={{ marginTop: 10 }}>
                <select className="input grow" value="" onChange={(e) => jump(e.target.value)} aria-label="Jump to section">
                  <option value="">Jump to section…</option>
                  {form.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
                <input className="input" style={{ width: 120 }} value={cert.number} aria-label="Certificate number" onChange={(e) => setCert((c) => void (c.number = e.target.value), 'num')} />
              </div>
            )}
          </div>

          {form.sections.map((s) => (
            <section key={s.id} id={`sec-${s.id}`} className="cert-section card">
              <header>
                <h2>{s.title}</h2>
              </header>
              {'note' in s && s.note && (
                <p className="small muted" style={{ marginBottom: 10 }}>
                  {s.note}
                </p>
              )}
              {s.kind === 'fields' && <Fields fields={s.fields} data={data} set={set} />}
              {s.kind === 'fields' && s.id === 'summary' && assessment && (
                <div className={`issue ${assessment.level === 'ok' ? 'info' : assessment.level === 'bad' ? 'fail' : 'warn'}`} style={{ marginTop: 10, alignItems: 'center' }}>
                  <div className="grow">
                    <b>From what is recorded: {assessment.label}.</b> {assessment.text}
                  </div>
                  {(assessment.level === 'ok' || assessment.level === 'bad') && data.overall !== assessment.label && (
                    <button className="btn sm" onClick={() => set((d) => void (d.overall = assessment.label))}>
                      Use
                    </button>
                  )}
                </div>
              )}
              {s.kind === 'checklist' && <Checklist sec={s} data={data} set={set} hasObs={hasObs} />}
              {s.kind === 'table' && <RowTable keyId={s.id} columns={s.columns} rows={rows(data, s.id)} addLabel={s.addLabel} onChange={(r) => set((d) => void (d[tblKey(s.id)] = r), `tbl${s.id}`)} />}
              {s.kind === 'boards' && <Boards data={data} set={set} />}
              {s.kind === 'observations' && <Observations data={data} set={set} />}
              {s.kind === 'signatures' && <Signatures sec={s} data={data} set={set} />}
              {s.kind === 'text' && (
                <div className="col small muted">
                  {s.body.map((b, i) => (
                    <p key={i}>{b}</p>
                  ))}
                </div>
              )}
            </section>
          ))}
          {phone && (
            <div className="cert-section">
              <button
                className="btn ghost danger"
                onClick={async () => {
                  if (!(await confirmDialog('Delete this certificate?', `${cert.number} will be removed from this project. You can undo this.`))) return
                  setUi({ certId: undefined })
                  mutate((d) => void (d.certificates = d.certificates.filter((c) => c.id !== id)))
                }}
              >
                <Trash2 size={15} /> Delete certificate
              </button>
            </div>
          )}
        </div>
      </div>

      {pull && (
        <Modal title="Pull from project" onClose={() => setPull(false)}>
          <div className="list">
            <button
              className="list-item"
              onClick={() => {
                const fresh = autofill(form, p, settings)
                set((d) => {
                  for (const [k, v] of Object.entries(fresh)) if (k !== 'boards' && k !== 'obs' && !k.startsWith('tbl:') && str(d[k]).trim() === '') d[k] = v
                })
                setPull(false)
                toast('Empty boxes filled from the project')
              }}
            >
              <div>
                <div className="bold">Fill the empty boxes</div>
                <div className="small muted">Client, address, supply, earthing, main switch and instruments. Nothing you have typed is changed.</div>
              </div>
            </button>
            {form.sections.some((s) => s.kind === 'boards') && (
              <button
                className="list-item"
                onClick={() => {
                  set((d) => void (d.boards = p.boards.map((b) => boardSchedule(p, b))))
                  setPull(false)
                  toast('Schedules rebuilt from the project')
                }}
              >
                <div>
                  <div className="bold">Rebuild the schedules of circuit details and test results</div>
                  <div className="small muted">Every board and circuit with the readings recorded on the Test tab. Replaces what is on the certificate now.</div>
                </div>
              </button>
            )}
            {hasObs && (
              <button
                className="list-item"
                onClick={() => {
                  set((d) => {
                    const cur = observations(d)
                    d.obs = [...cur, ...projectObservations(p).filter((x) => !cur.some((y) => y.text === x.text))]
                  })
                  setPull(false)
                }}
              >
                <div>
                  <div className="bold">Add the project’s open observations</div>
                  <div className="small muted">Coded observations pinned on the plan or listed under Issues.</div>
                </div>
              </button>
            )}
          </div>
          {form.sections.some((s) => s.kind === 'fields' && s.fields.some((f) => f.id === 'circuitRef')) && p.circuits.length > 0 && (
            <>
              <div className="section-title" style={{ marginTop: 12 }}>
                Fill the circuit details and readings from
              </div>
              <div className="list" style={{ maxHeight: 260, overflow: 'auto' }}>
                {p.circuits.map((c) => (
                  <button
                    key={c.id}
                    className="list-item"
                    onClick={() => {
                      const vals = minorWorksValues(p, c.id)
                      set((d) => {
                        for (const [k, v] of Object.entries(vals)) if (str(v) !== '') d[k] = v
                      })
                      setPull(false)
                    }}
                  >
                    <span className="swatch" style={{ background: c.color }} />
                    <span className="grow">
                      {p.boards.find((b) => b.id === c.boardId)?.name} · {circuitRef(p, c)}. {c.name}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  )
}
