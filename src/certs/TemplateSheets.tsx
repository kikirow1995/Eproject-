// The two sheets that go between a certificate and the templates: keep what is
// on this one as a template, and put a template on this one.

import { useMemo, useState } from 'react'
import { useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { Modal, Seg, Toggle } from '../ui/kit'
import { templateFor } from './autofill'
import './certs.css'
import { pickId, pickName, pickOf, pickOn } from './forms'
import { onOwnForm } from './life'
import { pickedCircuit } from './merge'
import type { FormDef } from './schema'
import { ALL_PARTS, listsAny, newTemplate, partsOf, putTemplate, saysTemplate, templateData, templatesFor, upToDate, type Parts } from './templates'

const WORDS: [keyof Parts, string][] = [
  ['words', 'Wording and details'],
  ['supply', 'Supply, earthing and main switch'],
  ['schedule', 'Boards, circuits and items listed'],
  ['outcomes', 'Inspection outcomes'],
  ['obs', 'Observations'],
]

function PartsPicker({ has, value, onChange }: { has: Parts; value: Parts; onChange: (v: Parts) => void }) {
  return (
    <div className="col gap8">
      {WORDS.filter(([k]) => has[k]).map(([k, label]) => (
        <Toggle key={k} label={label} checked={value[k]} onChange={(v) => onChange({ ...value, [k]: v })} />
      ))}
    </div>
  )
}

export function SaveTemplate({ cert, form, onClose }: { cert: Certificate; form: FormDef; onClose: () => void }) {
  const kept = useStore((s) => s.settings.templates)
  const mine = templatesFor(kept, pickId(form)).filter((t) => pickOn(t) === pickId(form))
  const { changeSettings } = useStore.getState()
  // what was copied from another app is put the way the form here has it
  const onIt = useMemo(() => (cert.from ? onOwnForm(structuredClone(cert.data)) : cert.data), [cert])
  const has = partsOf(form, onIt)
  // what was found on one job is not usually what will be found on the next
  const [keep, setKeep] = useState<Parts>({ ...ALL_PARTS, outcomes: false, obs: false })
  const [over, setOver] = useState('')
  const [name, setName] = useState('')
  const some = WORDS.some(([k]) => has[k] && keep[k])
  const save = () => {
    const data = templateData(form, onIt, keep)
    const saidIt = `${over ? 'Template brought up to date' : 'Template saved'}. It is offered whenever you start “${pickName(form)}”.`
    if (over)
      changeSettings(saidIt, (s) => {
        const t = s.templates?.find((x) => x.id === over)
        if (t) Object.assign(t, { data, updated: new Date().toISOString() })
      })
    else changeSettings(saidIt, (s) => void (s.templates = [newTemplate(pickId(form), name || `${pickName(form)} template`, data), ...(s.templates ?? [])]))
    onClose()
  }
  return (
    <Modal
      title="Save as a template"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!some} onClick={save} data-tour="template-save">
            {over ? 'Write over it' : 'Save it'}
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        {mine.length > 0 && (
          <div className="field">
            <label htmlFor="tpl-over">Save it as</label>
            <select id="tpl-over" value={over} onChange={(e) => setOver(e.target.value)}>
              <option value="">A new template</option>
              {mine.map((t) => (
                <option key={t.id} value={t.id}>
                  In place of “{t.name}”
                </option>
              ))}
            </select>
          </div>
        )}
        {!over && (
          <div className="field">
            <label htmlFor="tpl-name">Name</label>
            <input id="tpl-name" value={name} placeholder={`e.g. ${form.id === 'eicr' ? 'Rented flat' : form.id === 'meiwc' ? 'Extra socket' : 'New build, 3 bed'}`} onChange={(e) => setName(e.target.value)} />
          </div>
        )}
        <div>
          <div className="section-title">What to keep</div>
          {WORDS.some(([k]) => has[k]) ? <PartsPicker has={has} value={keep} onChange={setKeep} /> : <div className="small muted">There is nothing on this certificate to keep yet.</div>}
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          The client, the address, dates, readings and signatures are never kept.
        </p>
      </div>
    </Modal>
  )
}

export function UseTemplate({ cert, form, setCert, onClose }: { cert: Certificate; form: FormDef; setCert: (fn: (c: Certificate) => void) => void; onClose: () => void }) {
  const kept = useStore((s) => s.settings.templates)
  const mine = useMemo(() => templatesFor(kept, pickId(form)).map((x) => (form.laid === undefined ? upToDate(x) : x)), [kept, form])
  const { toastUndo } = useStore.getState()
  const [id, setId] = useState(mine[0]?.id ?? '')
  const [over, setOver] = useState(false)
  const t = mine.find((x) => x.id === id) ?? mine[0]
  // circuits already listed stay as they are, unless more are asked for
  const listed = listsAny(form, cert.data)
  const [parts, setParts] = useState<Parts>({ ...ALL_PARTS, schedule: !listed })
  if (!t) return null
  /** The cut of the form that it is for, where that is another than this one. */
  const cut = (x: (typeof mine)[number]) => (pickOn(x) === pickId(form) ? '' : ` (${pickName(pickOf(pickOn(x)) ?? form)})`)
  const has = partsOf(form, t.data)
  return (
    <Modal
      title="Use a template"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!WORDS.some(([k]) => has[k] && parts[k])}
            onClick={() => {
              const p = useStore.getState().project
              setCert((c) => putTemplate(form, c.data, over || !p ? t : templateFor(t, form, p, c.data, pickedCircuit(c, form, p)), { over, parts }))
              onClose()
              toastUndo(`Filled in from “${t.name}”`)
            }}
          >
            Fill it in
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        <div className="field">
          <label htmlFor="tpl-pick">Template</label>
          <select id="tpl-pick" value={t.id} onChange={(e) => setId(e.target.value)}>
            {mine.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {cut(x)}
              </option>
            ))}
          </select>
          <span className="tiny faint">{saysTemplate(form, t.data)}</span>
        </div>
        <Seg
          value={over ? 'over' : 'blank'}
          onChange={(v) => setOver(v === 'over')}
          options={[
            { value: 'blank', label: 'Only fill what is blank' },
            { value: 'over', label: 'Write over what is there' },
          ]}
        />
        <PartsPicker has={has} value={parts} onChange={setParts} />
        {listed && has.schedule && parts.schedule && <p className="small muted" style={{ margin: 0 }}>There are circuits or items listed already. They stay, and the template’s are added after them.</p>}
      </div>
    </Modal>
  )
}
