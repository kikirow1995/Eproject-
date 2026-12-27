// Starting a certificate: which form, who or what it is for, or which earlier one it starts from. It is the same window
// from the front page, from the library and inside a job. Only there it is known already which job it is for.

import { ArrowLeft, Building2, Copy, Upload, UserRound } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { JobBoxes, noJob } from '../features/JobBoxes'
import { openAt, run, startJob } from '../features/jobs'
import '../features/work.css'
import { inLines } from '../model/address'
import { hasWords } from '../model/arrange'
import { useProject, useStore } from '../model/store'
import type { Certificate, CertTemplate, ID, ProjectMeta } from '../model/types'
import { FindBox } from '../ui/Arrange'
import { KindMark } from '../ui/Kind'
import { fmtDate, Modal, Toggle } from '../ui/kit'
import { startCertificate, startFrom } from './actions'
import { DAY_READINGS } from './autofill'
import { jobAt } from './bring'
import { ScopePicker, WhichOne } from './CertDialogs'
import './certs.css'
import { coverSummary, takesCircuits, uncertified } from './covers'
import { equipmentAt, equipmentFor, equipmentWord } from './equipment'
import { FORM, FORM_CATEGORIES, FORMS } from './forms'
import { jobSays } from './gives'
import { PickCerts } from './ImportCerts'
import { startImport } from './importing'
import { JobPick } from './JobPick'
import { kindOfForm } from './kinds'
import { asksFirst, earlierOn, samePlace, type Carry } from './life'
import { nameAndNo } from './names'
import { statusLabel } from './register'
import { boards, type FormDef } from './schema'
import { saysTemplate } from './templates'

interface Asked {
  formId?: string
  scope?: ID[]
  template?: CertTemplate
  /** What it is about, where it was asked for from that. */
  of?: ID
}

/** `apart`: it is not for the job that is open, and which one it is for is asked. */
export default function NewCertificate({ onClose, start, apart }: { onClose: () => void; start?: Asked; apart?: boolean }) {
  const [form, setForm] = useState<FormDef | undefined>(FORM[start?.template?.formId ?? start?.formId ?? ''])
  const [tpl, setTpl] = useState<CertTemplate | undefined>(start?.template)
  const [src, setSrc] = useState<Certificate>()
  const p = useStore((s) => (apart ? null : s.project))
  const choose = (f: FormDef, t?: CertTemplate) => {
    if (p && !asksFirst(p, f.id)) {
      startCertificate(f.id, { template: t })
      return onClose()
    }
    setTpl(t)
    setForm(f)
  }
  if (src) return <NewFrom src={src} onClose={onClose} onBack={() => setSrc(undefined)} />
  if (!form) return <PickForm onPick={choose} onFrom={p ? setSrc : undefined} job={p?.id} onClose={onClose} />
  const rest = { form, tpl, onBack: () => setForm(undefined), onClose }
  return apart ? <ForWhom {...rest} /> : <ForWhat {...rest} {...(start?.formId === form.id ? { scope: start.scope, about: start.of } : {})} />
}

// ───────── Which form ─────────

/** The forms filled in lately on any job, for whoever does not fill in the first ones in the list. */
function usedLately(index: readonly ProjectMeta[]): FormDef[] {
  const lines = index.flatMap((m) => (m.sharedBy ? [] : (m.certs ?? []))).sort((a, b) => b.updated.localeCompare(a.updated))
  const ids = [...new Set(lines.map((c) => c.formId))].filter((id) => FORM[id])
  return ids
    .slice(0, 3)
    .map((id) => FORM[id])
    .filter((f) => f.category !== FORM_CATEGORIES[0])
}

const Row = ({ icon, title, small, onClick, tip }: { icon: ReactNode; title: string; small: string; onClick: () => void; tip?: string }) => (
  <button type="button" className="cx-form" onClick={onClick} title={tip}>
    {icon}
    <span>
      <b>{title}</b>
      <small>{small}</small>
    </span>
  </button>
)

function PickForm({ onPick, onFrom, job, onClose }: { onPick: (f: FormDef, t?: CertTemplate) => void; /** To another certificate of the job that is open. */ onFrom?: (c: Certificate) => void; /** The job that is open. */ job?: ID; onClose: () => void }) {
  const templates = useStore((x) => x.settings.templates) ?? []
  const index = useStore((s) => s.index)
  const [q, setQ] = useState('')
  const typed = q.trim()
  const mine = templates.filter((t) => FORM[t.formId] && hasWords(q, `${t.name} ${FORM[t.formId].short} ${FORM[t.formId].title}`))
  const lately = useMemo(() => usedLately(index), [index])
  const row = (f: FormDef) => <Row key={f.id} icon={<KindMark kind={kindOfForm(f.id)} size={20} />} title={f.short} small={f.title} tip={f.description} onClick={() => onPick(f)} />
  const lists: [string, FormDef[]][] = [...(typed ? [] : [['Used lately', lately] as [string, FormDef[]]]), ...FORM_CATEGORIES.map((cat): [string, FormDef[]] => [cat, FORMS.filter((f) => f.category === cat && hasWords(q, `${f.title} ${f.short} ${f.standard} ${f.description}`))])]
  const none = !mine.length && !lists.some(([, l]) => l.length)
  return (
    <Modal wide title="New certificate" onClose={onClose}>
      <div className="cx-root col gap12">
        <FindBox value={q} onChange={setQ} placeholder="Find a form" label="Find a form" />
        {!typed && (
          <div className="cx-banner" style={{ marginTop: 0 }}>
            <div className="cx-grow">
              <b>Already done it in another app, or on paper?</b> Add the PDF or a photo. It is kept as it is, with nothing to do again.
            </div>
            <PickCerts
              onPick={(files) => {
                onClose()
                startImport({ files, own: [], job })
              }}
            >
              <Upload size={16} /> Upload it
            </PickCerts>
          </div>
        )}
        {onFrom && !typed && <Earlier onPick={onFrom} />}
        {mine.length > 0 && (
          <section>
            <div className="section-title">Your templates</div>
            <div className="cx-forms">
              {mine.map((t) => (
                <Row key={t.id} icon={<KindMark kind={kindOfForm(t.formId)} size={20} />} title={t.name || 'No name'} small={`${FORM[t.formId].short} · ${saysTemplate(FORM[t.formId], t.data)}`} onClick={() => onPick(FORM[t.formId], t)} />
              ))}
            </div>
          </section>
        )}
        {lists.map(
          ([title, list]) =>
            list.length > 0 && (
              <section key={title}>
                <div className="section-title">{title}</div>
                <div className="cx-forms">{list.map(row)}</div>
              </section>
            ),
        )}
        {none && <p className="small muted">No form matches that.</p>}
      </div>
    </Modal>
  )
}

/** The certificates of this job that another can start from. One from outside has nothing filled in. */
function Earlier({ onPick }: { onPick: (c: Certificate) => void }) {
  const p = useProject()
  const [open, setOpen] = useState(false)
  const list = p.certificates.filter((c) => FORM[c.formId] && !c.file)
  if (!list.length) return null
  return (
    <section className="col gap8">
      <button type="button" className="btn cx-self" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Copy size={15} /> Start from one already on this job
      </button>
      {open && (
        <div className="cx-forms">
          {list.map((c) => (
            <Row key={c.id} icon={<KindMark kind={kindOfForm(c.formId)} size={20} />} title={nameAndNo(c)} small={[statusLabel(c), c.issued && fmtDate(c.issued), coverSummary(p, c)].filter(Boolean).join(' · ')} onClick={() => onPick(c)} />
          ))}
        </div>
      )}
    </section>
  )
}

// ───────── Who, or what, it is for ─────────

interface Rest {
  form: FormDef
  /** The template picked for it in the list of forms. */
  tpl?: CertTemplate
  onBack: () => void
  onClose: () => void
}

const many = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`

/** What an earlier one gives this one, in a few words. */
function gives(src: Certificate, form: FormDef): string {
  const d = samePlace(src, form)
  const circuits = boards(d).reduce((n, b) => n + b.circuits.length, 0)
  const listed = form.sections.reduce((n, x) => n + (x.kind === 'table' ? ((d[`tbl:${x.id}`] as unknown[] | undefined)?.length ?? 0) : 0), 0)
  const what = [boards(d).length && many(boards(d).length, 'board'), circuits && many(circuits, 'circuit'), listed && `the ${many(listed, 'item')} listed`].filter(Boolean)
  return `Its details${what.length ? `, with ${what.join(' and ')}` : ''}. No readings or results.`
}

/** What it starts from, where there is anything: an earlier one of this job, or a template. */
function StartFrom({ form, value, onChange, earlier = [] }: { form: FormDef; value: ID; onChange: (id: ID) => void; earlier?: readonly Certificate[] }) {
  const templates = (useStore((x) => x.settings.templates) ?? []).filter((t) => t.formId === form.id)
  const src = earlier.find((c) => c.id === value)
  const say = useMemo(() => src && gives(src, form), [src, form])
  if (!templates.length && !earlier.length) return null
  return (
    <div className="field">
      <label htmlFor="new-from">Start from</label>
      <select id="new-from" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{earlier.length ? 'Nothing' : 'No template'}</option>
        {earlier.map((c) => (
          <option key={c.id} value={c.id}>
            {nameAndNo(c)}
            {c.issued ? `, issued ${fmtDate(c.issued)}` : ''}
          </option>
        ))}
        {templates.map((t) => (
          <option key={t.id} value={t.id}>
            Template: {t.name}
          </option>
        ))}
      </select>
      {say && <span className="tiny faint">{say}</span>}
    </div>
  )
}
const templateOf = (id: ID) => useStore.getState().settings.templates?.find((t) => t.id === id)

/** From outside a job: somewhere new, with only a certificate to do there, or one of the jobs there are. */
function ForWhom({ form, tpl, onBack, onClose }: Rest) {
  const index = useStore((s) => s.index)
  const jobs = useMemo(() => index.filter((m) => !m.sharedBy), [index])
  const [way, setWay] = useState<'new' | 'job'>('new')
  const [v, setV] = useState(() => noJob('none'))
  const [from, setFrom] = useState(tpl?.id ?? '')
  const [busy, setBusy] = useState(false)
  const there = way === 'new' ? jobAt(inLines(v.address, v.postcode), jobs) : undefined
  const same = there && jobs.find((m) => m.id === there)
  const go = (work: Promise<unknown>) => {
    setBusy(true)
    run(work.then(onClose).finally(() => setBusy(false)))
  }
  // a job with circuits is asked which of them it is for, as it is from inside it
  const on = (m: ProjectMeta) => go(openAt(m.id, { tab: 'certs', certId: undefined, certStart: { formId: form.id, template: from || undefined } }))
  const fresh = () => go(startJob(v).then((made) => made && startCertificate(form.id, { template: templateOf(from) })))
  return (
    <Modal
      title={`${form.short}: who is it for?`}
      onClose={onClose}
      draft
      footer={
        <>
          <button className="btn" onClick={onBack}>
            <ArrowLeft size={15} /> Forms
          </button>
          {way === 'new' && (
            <button className="btn primary" disabled={busy} onClick={fresh} data-tour="cert-only-start">
              {busy ? 'Opening…' : 'Start it'}
            </button>
          )}
        </>
      }
    >
      <div className="cx-root col gap12">
        <StartFrom form={form} value={from} onChange={setFrom} />
        {jobs.length > 0 && (
          <div className="grid c2 kind-two">
            <button type="button" className={`card click kind-card ${way === 'new' ? 'sel' : ''}`} aria-pressed={way === 'new'} onClick={() => setWay('new')}>
              <UserRound size={20} />
              <span className="bold">Somewhere new</span>
              <span className="small muted">With nothing to draw.</span>
            </button>
            <button type="button" className={`card click kind-card ${way === 'job' ? 'sel' : ''}`} aria-pressed={way === 'job'} onClick={() => setWay('job')}>
              <Building2 size={20} />
              <span className="bold">For a job</span>
              <span className="small muted">Pick one of yours.</span>
            </button>
          </div>
        )}
        {way === 'job' ? (
          <JobPick jobs={jobs} onPick={on} busy={busy} />
        ) : (
          <>
            <JobBoxes value={v} onChange={setV} />
            {same && (
              <div className="note-line soft" role="status">
                <span className="small">
                  There is a job at this address: <b>{same.name}</b>
                </span>
                <button type="button" className="btn sm" disabled={busy} onClick={() => on(same)}>
                  Put it on that one
                </button>
              </div>
            )}
            <p className="tiny faint">All of it can be left for later, and the job can be drawn at any time.</p>
          </>
        )}
      </div>
    </Modal>
  )
}

/** In a job: which of its circuits or its equipment it is for or, with nothing drawn, which earlier one it starts from. */
function ForWhat({ form, tpl, onBack, onClose, scope: asked, about }: Rest & { scope?: ID[]; about?: ID }) {
  const p = useProject()
  const drawn = takesCircuits(form.id) && p.circuits.length > 0
  const one = form.id === 'meiwc'
  const [scope, setScope] = useState<ID[] | undefined>(() => {
    if (!one) return asked
    const added = asked ?? uncertified(p).map((c) => c.id)
    return added.length === 1 ? added : []
  })
  const earlier = useMemo(() => earlierOn(p, form.id), [p, form.id])
  const [from, setFrom] = useState(tpl?.id ?? earlier[0]?.id ?? '')
  const [afresh, setAfresh] = useState(true)
  const kit = equipmentFor(p, form.id)
  const [of, setOf] = useState((about && (equipmentAt(p, form.id, about)?.id ?? about)) || kit[0]?.id)
  const tested = p.circuits.filter((c) => Object.entries(c.test ?? {}).some(([k, v]) => k !== 'marks' && k !== 'remarks' && k !== 'date' && v !== undefined))
  // a report on a job that already has a certificate: those readings are most likely from the last time
  const again = form.id === 'eicr' && p.certificates.some((c) => c.status === 'issued' && takesCircuits(c.formId))
  const repeat = again && (tested.length > 0 || Object.keys(jobSays(p, form.id)).some((k) => DAY_READINGS.has(k)))
  const none = !!scope && scope.length === 0
  return (
    <Modal
      title={drawn || kit.length > 1 ? `${form.short}: what is it for?` : `New ${form.short}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onBack}>
            <ArrowLeft size={15} /> Forms
          </button>
          <button
            className="btn primary"
            disabled={none && !one}
            onClick={() => {
              startCertificate(form.id, { scope: none ? undefined : scope, afresh: repeat && afresh, template: templateOf(from), from: earlier.find((c) => c.id === from), of })
              onClose()
            }}
          >
            Start it
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        {kit.length > 1 && (
          <div className="field">
            <label htmlFor="new-of">Which {equipmentWord(form.id)}</label>
            <WhichOne id="new-of" list={kit} value={of ?? ''} onChange={setOf} />
          </div>
        )}
        <StartFrom form={form} value={from} onChange={setFrom} earlier={earlier} />
        {drawn && one && <p className="small muted">A Minor Works certificate is for an addition or alteration to one circuit. Choose which, or start it blank.</p>}
        {drawn && <ScopePicker value={scope} onChange={setScope} one={one} />}
        {repeat && (
          <div className="card tight">
            <Toggle label="Leave off the readings already in the job" checked={afresh} onChange={setAfresh} />
            <p className="tiny muted" style={{ marginTop: 4 }}>
              {tested.length ? `There ${tested.length === 1 ? 'is 1 circuit' : `are ${tested.length} circuits`} with readings` : 'The supply has been measured'}, and this job has been certified before. Leave them off for a new inspection.{tested.length ? ' Anything you type on the Test tab from now on can still be brought in.' : ''}
            </p>
          </div>
        )}
      </div>
    </Modal>
  )
}

// ───────── From an earlier one ─────────

/** What to bring over from an earlier certificate, onto the same form or another. */
export function NewFrom({ src, onClose, onBack }: { src: Certificate; onClose: () => void; onBack?: () => void }) {
  const [to, setTo] = useState(src.formId)
  const [was, form] = [FORM[src.formId], FORM[to]]
  const [c, setC] = useState<Carry>({ details: true, schedule: true, results: false, obs: false })
  const set = (patch: Partial<Carry>) => setC((x) => ({ ...x, ...patch }))
  /** Both forms have a part of this kind that is the same on each. */
  const both = (kind: FormDef['sections'][number]['kind'], same = false) => was.sections.some((s) => s.kind === kind && form.sections.some((x) => x.kind === kind && (!same || x.id === s.id)))
  const [circuits, found] = [both('boards'), both('observations') || (was === form && both('checklist'))]
  return (
    <Modal
      title={`New one from ${nameAndNo(src)}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onBack ?? onClose}>
            {onBack ? 'Back' : 'Cancel'}
          </button>
          <button
            className="btn primary"
            onClick={() => {
              startFrom(src, c, form.id)
              onClose()
            }}
          >
            Start it
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        <div className="field">
          <label htmlFor="from-form">Which form</label>
          <select id="from-form" value={to} onChange={(e) => setTo(e.target.value)}>
            {FORM_CATEGORIES.map((cat) => (
              <optgroup key={cat} label={cat}>
                {FORMS.filter((f) => f.category === cat).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.short}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <span className="tiny faint">{was === form ? 'A new draft with a number of its own. Signatures and dates never come over.' : 'Whatever both forms ask for comes over. Signatures and dates never do.'}</span>
        </div>
        <Toggle label="Client, address, supply and installation details" checked={c.details} onChange={(v) => set({ details: v })} />
        {(circuits || both('table', true)) && <Toggle label={circuits ? 'Boards and circuits on the schedules' : 'The items listed'} checked={c.schedule || c.results} onChange={(v) => set({ schedule: v, ...(v ? {} : { results: false }) })} />}
        <Toggle label="Readings and results" checked={c.results} onChange={(v) => set({ results: v })} />
        {c.results && <div className="small cx-warned">Only bring readings over if they still stand. They were taken for {nameAndNo(src)}, not for this one.</div>}
        {found && <Toggle label="Inspection outcomes and observations" checked={c.obs} onChange={(v) => set({ obs: v })} />}
      </div>
    </Modal>
  )
}
