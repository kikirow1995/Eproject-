// Certificate templates: the list of them, and the page where one is written.
// A template is filled in just as a certificate is, less everything that is
// about one job.

import { ArrowLeft, Copy, FilePlus2, LayoutTemplate, Plus, Redo2, Send, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { produce } from 'immer'
import { useStore } from '../model/store'
import type { Certificate, CertTemplate, ID } from '../model/types'
import { CertIcon } from '../ui/Kind'
import { Empty, fmtDate, Modal } from '../ui/kit'
import { sendTemplates } from './actions'
import { Boards } from './CertEditor'
import './certs.css'
import { Checklist } from './Checklist'
import { Fields, Observations, type SetFn } from './EditorParts'
import { FORM, FORM_CATEGORIES, inCut, pickId, pickName, pickOf, pickOn, PICKS } from './forms'
import { kindAt, kindOfForm } from './kinds'
import { SchedGrid } from './SchedGrid'
import { inOrder } from './order'
import { partsOn, rowsOf, tblKey } from './schema'
import { useOffered, useSteady } from './steady'
import { newTemplate, saysTemplate, templateSection, upToDate } from './templates'
import { said, undoOnTemplate } from './said'
import { carryAcross } from './life'

/** Pick the form, and give it a name. */
export function NewTemplate({ onClose, onMade }: { onClose: () => void; onMade: (id: ID) => void }) {
  const [formId, setFormId] = useState('eic')
  const [name, setName] = useState('')
  const make = () => {
    const t = newTemplate(formId, name || `${pickName(pickOf(formId)!)} template`)
    useStore.getState().setSettings((s) => void (s.templates = [t, ...(s.templates ?? [])]))
    onClose()
    onMade(t.id)
  }
  return (
    <Modal
      title="New template"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={make}>
            Fill it in
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        <div className="field">
          <label htmlFor="tpl-form">Which certificate or form</label>
          <select id="tpl-form" value={formId} onChange={(e) => setFormId(e.target.value)}>
            {FORM_CATEGORIES.map((cat) => (
              <optgroup key={cat} label={cat}>
                {PICKS.filter((f) => f.category === cat).map((f) => (
                  <option key={pickId(f)} value={pickId(f)}>
                    {pickName(f)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="tpl-new">Name</label>
          <input id="tpl-new" value={name} placeholder="e.g. Rented flat, new build 3 bed, extra socket" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && make()} />
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          You can also fill in a certificate on a build and press “Save as a template” on it.
        </p>
      </div>
    </Modal>
  )
}

export function TemplateList({ onUse }: { onUse: (t: CertTemplate) => void }) {
  const kept = useStore((s) => s.settings.templates)
  // the ones for one kind of certificate are side by side. One made with a newer version of the app, for a form that is not known here yet, is kept and not shown
  const list = useMemo(() => (kept ?? []).filter((t) => FORM[t.formId]).sort((a, b) => kindAt(kindOfForm(a.formId)) - kindAt(kindOfForm(b.formId)) || a.formId.localeCompare(b.formId)), [kept])
  const { setUi, setSettings, changeSettings, toast } = useStore.getState()
  const [adding, setAdding] = useState(false)
  const stop = (e: MouseEvent, fn: () => void) => {
    e.stopPropagation()
    fn()
  }
  const remove = (t: CertTemplate) => {
    changeSettings(`“${t.name}” deleted`, (s) => void (s.templates = (s.templates ?? []).filter((x) => x.id !== t.id)))
  }
  const copy = (t: CertTemplate) => {
    setSettings((s) => void (s.templates = (s.templates ?? []).flatMap((x) => (x.id === t.id ? [x, newTemplate(pickOn(t), `${t.name} (copy)`, JSON.parse(JSON.stringify(t.data)))] : [x]))))
    toast('Template copied')
  }
  const open = (t: CertTemplate) => setUi({ templateId: t.id })
  return (
    <>
      <div className="row wrap" style={{ gap: 8 }}>
        <p className="small muted cx-grow" style={{ margin: 0 }}>
          Fill in once what is the same every time. A certificate started from a template has it in already, and you add the rest.
        </p>
        {list.length > 0 && (
          <button className="btn" onClick={() => void sendTemplates(list)} title="Save them as a file, for others in the firm to import">
            <Send size={15} /> Send {list.length === 1 ? 'it' : 'them all'}
          </button>
        )}
        <button className="btn primary" onClick={() => setAdding(true)} data-tour="template-new">
          <Plus size={16} /> New template
        </button>
      </div>
      {list.length === 0 ? (
        <div className="card">
          <Empty icon={<LayoutTemplate size={26} />} title="No templates yet" text="Set one up for the jobs you do most: a new build, a rented flat, an extra socket. Wording, usual circuits, supply details, inspection outcomes and common observations can all be in it." />
        </div>
      ) : (
        <div className="grid cards">
          {list.map((t) => (
            <div key={t.id} className="card click col gap4 cx-card" role="button" tabIndex={0} onClick={() => open(t)} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && open(t)}>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <CertIcon formId={t.formId} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="bold two-lines">{t.name || 'No name'}</div>
                  <div className="tiny muted ellipsis">{pickName(inCut(t.formId, t.data.variant)!)}</div>
                </div>
              </div>
              <div className="small muted">{saysTemplate(inCut(t.formId, t.data.variant)!, t.data)}</div>
              <div className="tiny faint">Changed {fmtDate(t.updated)}</div>
              <span className="grow" />
              <div className="row" style={{ gap: 4, marginTop: 2 }}>
                <button className="btn sm primary" onClick={(e) => stop(e, () => onUse(t))}>
                  <FilePlus2 size={14} /> Use it
                </button>
                <span className="grow" />
                <button className="icon-btn sm" title="Make a copy to change" aria-label={`Copy ${t.name}`} onClick={(e) => stop(e, () => copy(t))}>
                  <Copy size={15} />
                </button>
                <button className="icon-btn sm" title="Send to someone in the firm" aria-label={`Send ${t.name}`} onClick={(e) => stop(e, () => void sendTemplates([t]))}>
                  <Send size={15} />
                </button>
                <button className="icon-btn sm" title="Delete" aria-label={`Delete ${t.name}`} onClick={(e) => stop(e, () => void remove(t))}>
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {adding && <NewTemplate onClose={() => setAdding(false)} onMade={(id) => setUi({ templateId: id })} />}
    </>
  )
}

export function TemplateEditor({ id, onUse }: { id: ID; onUse: (t: CertTemplate) => void }) {
  const kept = useStore((s) => s.settings.templates?.find((t) => t.id === id))
  const { setUi, setSettings } = useStore.getState()
  // held here while it is typed, and put by a moment after: Settings are written out whole each time. One from before its form was laid out anew is on the form of today here, and is kept like that once anything on it is changed
  const [t, setT] = useState(() => kept && upToDate(kept))
  const wait = useRef<number>(undefined)
  const latest = useRef(t)
  latest.current = t
  const write = useRef(() => {})
  write.current = () => {
    window.clearTimeout(wait.current)
    wait.current = undefined
    const now = latest.current
    if (now) setSettings((s) => void (s.templates = (s.templates ?? []).map((x) => (x.id === id ? now : x))))
  }
  useEffect(() => {
    const away = () => wait.current !== undefined && write.current()
    window.addEventListener('pagehide', away)
    return () => {
      window.removeEventListener('pagehide', away)
      away()
    }
  }, [])
  const soon = () => {
    window.clearTimeout(wait.current)
    wait.current = window.setTimeout(() => write.current(), 500)
  }
  // how it stood before each change, to step back through; a run of typing in one box is one step, and so is every press
  const [steps, setSteps] = useState<{ past: CertTemplate[]; future: CertTemplate[] }>({ past: [], future: [] })
  const at = useRef<{ when: number; key?: string }>({ when: 0 })
  const change = (fn: (t: CertTemplate) => void, key?: string) => {
    const was = latest.current
    if (!was) return
    const next = produce(was, (d) => (fn(d), void (d.updated = new Date().toISOString())))
    const now = Date.now()
    if (key === undefined || key !== at.current.key || now - at.current.when > 1500) setSteps((x) => ({ past: [...x.past.slice(-60), was], future: [] }))
    at.current = { when: now, key }
    latest.current = next
    setT(next)
    soon()
  }
  const step = useRef((_back: boolean) => {})
  step.current = (back) => {
    const [from, to] = back ? (['past', 'future'] as const) : (['future', 'past'] as const)
    const was = latest.current
    const go = steps[from][steps[from].length - 1]
    if (!was || !go) return
    setSteps({ ...steps, [from]: steps[from].slice(0, -1), [to]: [...steps[to], was] })
    at.current = { when: 0 }
    latest.current = go
    setT(go)
    soon()
  }
  useEffect(() => {
    undoOnTemplate(() => step.current(true))
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return
      e.preventDefault()
      step.current(!e.shiftKey)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      undoOnTemplate()
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  const form = t && inCut(t.formId, t.data.variant)
  // the parts of the editor take a certificate: this is one that never goes anywhere
  const cert: Certificate | undefined = t && { id: t.id, formId: t.formId, number: '', status: 'draft', created: t.created, updated: t.updated, data: t.data }
  // each part made once, so that only what is typed in is drawn again
  const whole = useMemo(() => new Map(form?.sections.map((s) => [s, templateSection(s)])), [form])
  const sections = form && cert ? inOrder(form, cert, partsOn(form, cert.data)).flatMap((s) => whole.get(s) ?? []) : []
  const room = useRef<HTMLDivElement>(null)
  useSteady(room)
  useOffered(room)
  if (!t || !form || !cert) return null
  const set: SetFn = (fn, key) => change((x) => fn(x.data), key)
  const hasObs = sections.some((s) => s.kind === 'observations')
  const close = () => {
    if (wait.current !== undefined) write.current()
    setUi({ templateId: undefined })
  }
  return (
    <>
      <div className="topbar cx-top">
        <button className="icon-btn" onClick={close} aria-label="Back to templates">
          <ArrowLeft size={19} />
        </button>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="title ellipsis">{t.name || 'Template'}</div>
          <div className="tiny muted ellipsis">Template · {pickName(form)}</div>
        </div>
        <span className="undo-redo">
          <button type="button" className="icon-btn" onClick={() => step.current(true)} disabled={!steps.past.length} aria-label="Undo" title="Undo (Ctrl+Z)">
            <Undo2 size={18} />
          </button>
          <button type="button" className={`icon-btn ${steps.future.length ? '' : 'none-left'}`} onClick={() => step.current(false)} disabled={!steps.future.length} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
            <Redo2 size={18} />
          </button>
        </span>
        <button
          className="btn primary"
          onClick={() => {
            write.current()
            onUse(latest.current ?? t)
          }}
        >
          <FilePlus2 size={16} /> Use it
        </button>
      </div>
      <div className="page cx-root" ref={room}>
        <div className="page-inner col gap12">
          <div className="cert-section card col gap8">
            <div className="field">
              <label htmlFor="tpl-title">Name of the template</label>
              <input id="tpl-title" value={t.name} onChange={(e) => change((x) => void (x.name = e.target.value), 'name')} />
            </div>
            <div className="field">
              <label htmlFor="tpl-form-is">For which certificate or form</label>
              <select
                id="tpl-form-is"
                value={pickId(form)}
                onChange={(e) => {
                  const to = pickOf(e.target.value)!
                  change((x) => {
                    const data: Record<string, unknown> = {}
                    carryAcross(x.data, form, to, data)
                    if (to.variant) data.variant = to.variant
                    x.formId = to.id
                    x.data = data
                  })
                  said(`Now a template for ${pickName(to)}`)
                }}
              >
                {FORM_CATEGORIES.map((cat) => (
                  <optgroup key={cat} label={cat}>
                    {PICKS.filter((f) => f.category === cat).map((f) => (
                      <option key={pickId(f)} value={pickId(f)}>
                        {pickName(f)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Fill in only what is the same every time, and leave the rest. The client, the address, dates, readings and signatures are different each time, so they are not here. It saves as you type.
            </p>
          </div>
          {sections.map((s) => (
            <section key={s.id} className="cert-section card">
              <header>
                <h2>{s.title}</h2>
              </header>
              {s.key && <p className="tiny muted cx-note">{s.key}</p>}
              {s.kind === 'fields' && <Fields form={form} sec={s} data={t.data} set={set} issued={false} />}
              {s.kind === 'boards' && <Boards bare data={t.data} set={set} locked={false} found={form.id === 'eicr'} />}
              {s.kind === 'table' && <SchedGrid columns={s.columns} rows={rowsOf(s, t.data)} addLabel={s.addLabel} fixed={s.fixed} numbered={s.numbered} groups={s.groups} mark={`t-${s.id}`} onChange={(r, key) => set((d) => void (d[tblKey(s.id)] = r), key && `t${s.id}${key}`)} />}
              {s.kind === 'checklist' && <Checklist bare form={form} sec={s} data={t.data} set={set} hasObs={hasObs} locked={false} />}
              {s.kind === 'observations' && <Observations bare form={form} sec={s} cert={cert} set={set} />}
            </section>
          ))}
        </div>
      </div>
    </>
  )
}
