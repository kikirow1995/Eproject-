// Starting a certificate: which form, who or what it is for, or which earlier one it starts from. It is the same window
// from the front page, from the library and inside a job. Only there it is known already which job it is for.
// Which form it is goes by its pick (see forms.ts), as a form may come in more than one cut.

import { ArrowLeft, Building2, Copy, LayoutTemplate, Upload, UserRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { JobBoxes, noJob, type JobStart } from '../features/JobBoxes'
import { openAt, run, startJob } from '../features/jobs'
import '../features/work.css'
import { inLines } from '../model/address'
import { useProject, useStore } from '../model/store'
import type { Certificate, CertTemplate, ID, ProjectMeta } from '../model/types'
import { KindMark } from '../ui/Kind'
import { fmtDate, Modal, Seg, Toggle } from '../ui/kit'
import { startCertificate, startFrom } from './actions'
import { DAY_READINGS } from './autofill'
import { jobAt } from './bring'
import { ScopePicker, WhichOne } from './CertDialogs'
import './certs.css'
import { beginsWith, coverSummary, takesCircuits } from './covers'
import { crosses } from './cuts'
import { equipmentAt, equipmentFor, equipmentWord } from './equipment'
import { FORM, inCut, pickId, pickName, pickOf, pickOn, VARIANTS } from './forms'
import { jobSays } from './gives'
import { PickCerts } from './ImportCerts'
import { startImport } from './importing'
import { JobPick } from './JobPick'
import { kindOfForm } from './kinds'
import { asksFirst } from './asks'
import { earlierOn, type Carry } from './life'
import { nameAndNo } from './names'
import { certNo } from './numbering'
import { useDown, usePageBack, type Looking } from './pickAt'
import { Named, PickForm, PickTitle, Row } from './PickForm'
import { givenBy, picksIn, WORK, type PageId } from './picking'
import { useOnePress } from './pressed'
import { statusLabel } from './register'
import type { FormDef } from './schema'
import { saysTemplate } from './templates'
import { opensQuick, openThisWay } from './way'

export interface Asked {
  /** Which form, and in which cut of it where it has more than one: "eicr", "eicr:full". */
  formId?: string
  /** Which cut of it is still to be said: it was asked for as a kind of certificate, and not picked from the forms. */
  cut?: boolean
  /** The page of the choice to begin on. */
  page?: PageId
  scope?: ID[]
  template?: CertTemplate
  /** What it is about, where it was asked for from that. */
  of?: ID
}

/** Somewhere new, or one of the jobs there are. */
type WayTo = 'new' | 'job'
const NOBODY = JSON.stringify(noJob('none'))

/** `apart`: it is not for the job that is open, and which one it is for is asked. */
export default function NewCertificate({ onClose, start, apart }: { onClose: () => void; start?: Asked; apart?: boolean }) {
  const [form, setForm] = useState<FormDef | undefined>(() => pickOf(start?.formId ?? (start?.template ? pickOn(start.template) : '')))
  const [tpl, setTpl] = useState<CertTemplate | undefined>(start?.template)
  const [src, setSrc] = useState<Certificate>()
  // the ones on this job are still laid out when one of them is gone back from
  const [earlier, setEarlier] = useState(false)
  const [at, setAt] = useState<Looking>({ q: '', page: start?.page })
  const down = useDown()
  // the choice has been seen, and is what is gone back to
  const [seen, setSeen] = useState(!form)
  // what was typed stays while another form is picked for it, and is asked about only where it would go with the window
  const [who, setWho] = useState(() => noJob('none'))
  const [way, setWay] = useState<WayTo>('new')
  const dirty = JSON.stringify(who) !== NOBODY
  const p = useStore((s) => (apart ? null : s.project))
  const back = usePageBack(at, setAt)
  useOnePress()
  const choose = (f: FormDef, t?: CertTemplate) => {
    if (p && !asksFirst(p, f.id)) {
      startCertificate(pickId(f), { template: t })
      return onClose()
    }
    setTpl(t)
    setForm(f)
  }
  const toForms = () => {
    setSeen(true)
    setForm(undefined)
  }
  if (src) return <NewFrom src={src} onClose={onClose} onBack={() => setSrc(undefined)} />
  if (!form)
    return (
      <Modal wide title={<PickTitle at={at} go={setAt}>New certificate</PickTitle>} onBack={back} onClose={onClose} dirty={dirty}>
        <PickForm at={at} go={setAt} down={down} onPick={choose}>
          {p && <Earlier open={earlier} setOpen={setEarlier} onPick={setSrc} />}
          <Mine onPick={choose} />
          <Done job={p?.id} onClose={onClose} />
        </PickForm>
      </Modal>
    )
  const rest = { form, tpl, onForm: start?.cut && !seen ? setForm : undefined, onForms: toForms, onBack: seen ? toForms : undefined, onClose }
  return apart ? <ForWhom {...rest} {...{ who, setWho, way, setWay, dirty }} /> : <ForWhat {...rest} {...(pickOf(start?.formId ?? '')?.id === form.id ? { scope: start?.scope, about: start?.of } : {})} />
}

// ───────── What else there is to begin from ─────────

/** How many of somebody's own templates stand on the first page. The rest are one press away, and all of them are found by what is typed. */
const FEW = 6

function Mine({ onPick }: { onPick: (f: FormDef, t: CertTemplate) => void }) {
  const templates = (useStore((x) => x.settings.templates) ?? []).filter((t) => FORM[t.formId])
  const [every, setEvery] = useState(false)
  if (!templates.length) return null
  return (
    <section>
      <div className="section-title">Your templates</div>
      <div className="cx-forms">
        {(every || templates.length <= FEW + 1 ? templates : templates.slice(0, FEW)).map((t) => {
          const f = pickOf(pickOn(t))!
          return <Row key={t.id} icon={<KindMark kind={kindOfForm(f.id)} size={20} />} title={t.name || 'No name'} small={`${pickName(f)} · ${saysTemplate(f, t.data)}`} onClick={() => onPick(f, t)} />
        })}
        {!every && templates.length > FEW + 1 && <Row icon={<LayoutTemplate size={20} />} title={`All ${templates.length} templates`} small="The newest first" onClick={() => setEvery(true)} />}
      </div>
    </section>
  )
}

/** One that has been done already is not done again. */
function Done({ job, onClose }: { job?: ID; onClose: () => void }) {
  return (
    <div className="pk-done">
      <span className="small muted">Done already, in another app or on paper?</span>
      <PickCerts
        onPick={(files) => {
          onClose()
          startImport({ files, own: [], job })
        }}
      >
        <Upload size={16} /> Add the PDF or a photo
      </PickCerts>
    </div>
  )
}

/** The certificates of this job that another can start from. One from outside has nothing filled in. */
function Earlier({ open, setOpen, onPick }: { open: boolean; setOpen: (on: boolean) => void; onPick: (c: Certificate) => void }) {
  const p = useProject()
  const list = p.certificates.filter((c) => FORM[c.formId] && !c.file)
  if (!list.length) return null
  return (
    <section className="col gap8">
      <button type="button" className="btn cx-self" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Copy size={15} /> Start from one already on this build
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
  /** Set where it was asked for as a kind of certificate: which cut of it can be said here. */
  onForm?: (f: FormDef) => void
  /** To the choice of a form. */
  onForms: () => void
  /** The same, where that is what this one came from. */
  onBack?: () => void
  onClose: () => void
}

/** Which way it opens. It is kept for the next one as well, and can be changed at any time from inside the certificate. */
function Way() {
  const [quick, setQuick] = useState(opensQuick)
  return (
    <div className="pk-way" role="group" aria-label="How it is filled in">
      <span className="tiny muted">Fill in</span>
      <Seg
        value={quick ? 'quick' : 'form'}
        onChange={(v) => {
          openThisWay(v === 'quick')
          setQuick(v === 'quick')
        }}
        options={[
          { value: 'quick', label: 'One thing at a time' },
          { value: 'form', label: 'The whole form' },
        ]}
      />
    </div>
  )
}

/** Which cut of the form it is to be, where that has not been said yet. */
function WhichCut({ form, onForm }: { form: FormDef; onForm?: (f: FormDef) => void }) {
  if (!onForm || !VARIANTS[form.id]) return null
  return (
    <div className="field">
      <label htmlFor="new-cut">Which {form.short}</label>
      <select id="new-cut" value={pickId(form)} onChange={(e) => onForm(pickOf(e.target.value)!)}>
        {[FORM[form.id], ...Object.values(VARIANTS[form.id])].map((f) => (
          <option key={pickId(f)} value={pickId(f)}>
            {pickName(f)}
          </option>
        ))}
      </select>
    </div>
  )
}

/** What it starts from, where there is anything: an earlier one of this job, or a template. One for another cut of the form will do, after those for this one. */
function StartFrom({ form, value, onChange, earlier = [] }: { form: FormDef; value: ID; onChange: (id: ID) => void; earlier?: readonly Certificate[] }) {
  const other = (t: CertTemplate) => pickOn(t) !== pickId(form)
  const templates = (useStore((x) => x.settings.templates) ?? []).filter((t) => t.formId === form.id).sort((a, b) => Number(other(a)) - Number(other(b)))
  const src = earlier.find((c) => c.id === value)
  const say = useMemo(() => src && givenBy(src, form), [src, form])
  if (!templates.length && !earlier.length) return null
  return (
    <div className="field">
      <label htmlFor="new-from">Start from</label>
      <select id="new-from" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{earlier.length ? 'Nothing' : 'No template'}</option>
        {earlier.map((c) => (
          <option key={c.id} value={c.id}>
            {/* the heading says which form it is: with that again there would be no room for the date on a phone */}
            {(c.formId === form.id && certNo(c).trim()) || nameAndNo(c)}, {c.issued ? `issued ${fmtDate(c.issued)}` : statusLabel(c).toLowerCase()}
          </option>
        ))}
        {templates.map((t) => (
          <option key={t.id} value={t.id}>
            Template: {t.name}
            {other(t) ? ` (${pickName(inCut(t.formId, t.data.variant)!)})` : ''}
          </option>
        ))}
      </select>
      {say && <span className="tiny faint">{say}</span>}
    </div>
  )
}
const templateOf = (id: ID) => useStore.getState().settings.templates?.find((t) => t.id === id)

/** From outside a job: somewhere new, with only a certificate to do there, or one of the jobs there are. */
function ForWhom({ form, tpl, onForm, onForms, onBack, onClose, who: v, setWho: setV, way, setWay, dirty }: Rest & { who: JobStart; setWho: (v: JobStart) => void; way: WayTo; setWay: (w: WayTo) => void; dirty: boolean }) {
  const index = useStore((s) => s.index)
  const jobs = useMemo(() => index.filter((m) => !m.sharedBy), [index])
  const [from, setFrom] = useState(tpl?.id ?? '')
  const [busy, setBusy] = useState(false)
  const there = way === 'new' ? jobAt(inLines(v.address, v.postcode), jobs) : undefined
  const same = there && jobs.find((m) => m.id === there)
  const go = (work: Promise<unknown>) => {
    setBusy(true)
    run(work.then(onClose).finally(() => setBusy(false)))
  }
  // a job with circuits is asked which of them it is for, as it is from inside it
  const on = (m: ProjectMeta) => go(openAt(m.id, { tab: 'certs', certId: undefined, certStart: { formId: pickId(form), template: from || undefined } }))
  const fresh = () => go(startJob(v).then((made) => made && startCertificate(pickId(form), { template: templateOf(from) })))
  return (
    <Modal
      title={`${pickName(form)}: who is it for?`}
      onBack={onBack}
      onClose={onClose}
      dirty={dirty}
      footer={
        <>
          <button className="btn" onClick={onForms}>
            <ArrowLeft size={15} /> Forms
          </button>
          {way === 'new' && (
            <button className="btn primary" disabled={busy} onClick={fresh} data-tour="cert-only-start">
              {busy ? 'Opening…' : 'Start it'}
            </button>
          )}
          <Way />
        </>
      }
    >
      <div className="cx-root col gap12">
        <WhichCut form={form} onForm={onForm} />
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
              <span className="bold">For a build</span>
              <span className="small muted">Choose one of yours.</span>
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
                  There is a build at this address: <b>{same.name}</b>
                </span>
                <button type="button" className="btn sm" disabled={busy} onClick={() => on(same)}>
                  Put it on that one
                </button>
              </div>
            )}
            <p className="tiny faint">All of it can be left for later, and the building can be drawn at any time.</p>
          </>
        )}
      </div>
    </Modal>
  )
}

/** In a job: which of its circuits or its equipment it is for or, with nothing drawn, which earlier one it starts from. */
function ForWhat({ form, tpl, onForm, onForms, onBack, onClose, scope: asked, about }: Rest & { scope?: ID[]; about?: ID }) {
  const p = useProject()
  const drawn = takesCircuits(form.id) && p.circuits.length > 0
  const one = form.id === 'meiwc'
  const [scope, setScope] = useState(() => beginsWith(form.id, p, asked))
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
      title={drawn || kit.length > 1 ? `${pickName(form)}: what is it for?` : pickName(form)}
      onBack={onBack}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onForms}>
            <ArrowLeft size={15} /> Forms
          </button>
          <button
            className="btn primary"
            disabled={none && !one}
            onClick={() => {
              startCertificate(pickId(form), { scope: none ? undefined : scope, afresh: repeat && afresh, template: templateOf(from), from: earlier.find((c) => c.id === from), of })
              onClose()
            }}
          >
            Start it
          </button>
          <Way />
        </>
      }
    >
      <div className="cx-root col gap12">
        <WhichCut form={form} onForm={onForm} />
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
            <Toggle label="Leave off the readings already in the build" checked={afresh} onChange={setAfresh} />
            <p className="tiny muted" style={{ marginTop: 4 }}>
              {tested.length ? `There ${tested.length === 1 ? 'is 1 circuit' : `are ${tested.length} circuits`} with readings` : 'The supply has been measured'}, and this build has been certified before. Leave them off for a new inspection.{tested.length ? ' Anything you type on the Test tab from now on can still be brought in.' : ''}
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
  const [to, setTo] = useState(() => pickOn(src))
  const [was, form] = [pickOf(pickOn(src))!, pickOf(to)!]
  const [c, setC] = useState<Carry>({ details: true, schedule: true, results: false, obs: false })
  const set = (patch: Partial<Carry>) => setC((x) => ({ ...x, ...patch }))
  /** Both forms have a part of this kind that is the same on each. */
  const both = (kind: FormDef['sections'][number]['kind'], same = false) => was.sections.some((s) => s.kind === kind && form.sections.some((x) => x.kind === kind && (!same || x.id === s.id)))
  const [circuits, one, found] = [both('boards'), crosses(was, form), both('observations') || (was.id === form.id && both('checklist'))]
  useOnePress()
  return (
    <Modal
      title={<Named>{`New one from ${nameAndNo(src)}`}</Named>}
      onBack={onBack}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onBack ?? onClose}>
            {onBack ? 'Back' : 'Cancel'}
          </button>
          <button
            className="btn primary"
            onClick={() => {
              startFrom(src, c, pickId(form))
              onClose()
            }}
          >
            Start it
          </button>
          <Way />
        </>
      }
    >
      <div className="cx-root col gap12">
        <div className="field">
          <label htmlFor="from-form">Which form</label>
          <select id="from-form" value={to} onChange={(e) => setTo(e.target.value)}>
            {WORK.map((w) => (
              <optgroup key={w.id} label={w.name}>
                {picksIn(w.id).map((f) => (
                  <option key={pickId(f)} value={pickId(f)}>
                    {pickName(f)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <span className="tiny faint">{was === form ? 'A new draft with a number of its own. Signatures and dates never come over.' : 'Whatever both forms ask for comes over. Signatures and dates never do.'}</span>
        </div>
        <Toggle label={circuits ? 'Client, address, supply and installation details' : 'Client, address and other details'} checked={c.details} onChange={(v) => set({ details: v })} />
        {(circuits || one || both('table', true)) && <Toggle label={circuits ? 'Boards and circuits on the schedules' : one ? 'The circuit that was worked on' : 'The items listed'} checked={c.schedule || c.results} onChange={(v) => set({ schedule: v, ...(v ? {} : { results: false }) })} />}
        <Toggle label="Readings and results" checked={c.results} onChange={(v) => set({ results: v })} />
        {c.results && <div className="small cx-warned">Only bring readings over if they still stand. They were taken for {nameAndNo(src)}, not for this one.</div>}
        {found && <Toggle label="Inspection outcomes and observations" checked={c.obs} onChange={(v) => set({ obs: v })} />}
      </div>
    </Modal>
  )
}
