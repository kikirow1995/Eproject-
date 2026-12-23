// A certificate with no build: pick the form or a template, say who and where,
// and it opens ready to fill in. It can go on a job already here instead.

import { FileText } from 'lucide-react'
import { useState } from 'react'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { Modal } from '../ui/kit'
import { startCertificate } from './actions'
import './certs.css'
import { FORM, FORM_CATEGORIES, FORMS } from './forms'
import { jobName, splitAddress } from './jobs'
import { saysTemplate } from './templates'

export default function StartCert({ onClose, template, formId = 'eicr' }: { onClose: () => void; template?: ID; formId?: string }) {
  const templates = (useStore((s) => s.settings.templates) ?? []).filter((t) => FORM[t.formId])
  const index = useStore((s) => s.index).filter((m) => !m.sharedBy)
  const here = useStore((s) => (s.project && !s.project.shared ? s.project.id : ''))
  const { createProject, openProject, mutate, setUi, toast } = useStore.getState()
  const [what, setWhat] = useState(template && templates.some((t) => t.id === template) ? `t:${template}` : `f:${formId}`)
  const [job, setJob] = useState(here)
  const [v, setV] = useState({ client: '', address: '', name: '' })
  const [busy, setBusy] = useState(false)
  const tpl = what.startsWith('t:') ? templates.find((t) => t.id === what.slice(2)) : undefined
  const form = FORM[tpl?.formId ?? what.slice(2)] ?? FORMS[0]
  const start = async () => {
    setBusy(true)
    try {
      if (job) {
        if (useStore.getState().project?.id !== job) await openProject(job)
        // a job with circuits is asked which of them it is for, as it is from inside the job
        if (useStore.getState().project?.id === job) setUi({ screen: 'project', tab: 'certs', certId: undefined, certStart: { formId: form.id, template: tpl?.id } })
      } else {
        const site = splitAddress(v.address)
        await createProject(v.name.trim() || jobName(v.client, v.address), false, 'certs')
        mutate((d) => {
          d.client.name = v.client.trim()
          d.siteAddress = site.address
          d.sitePostcode = site.postcode
        })
        startCertificate(form.id, { template: tpl })
      }
      onClose()
    } catch (e) {
      console.error(e)
      setBusy(false)
      toast('That did not work. Please try again.')
    }
  }
  return (
    <Modal
      title="New certificate"
      onClose={onClose}
      draft
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy} onClick={() => void start()} data-tour="cert-only-start">
            <FileText size={16} /> {busy ? 'Opening…' : 'Start it'}
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        <div className="field">
          <label htmlFor="sc-form">Which certificate or form</label>
          <select id="sc-form" value={what} onChange={(e) => setWhat(e.target.value)}>
            {templates.length > 0 && (
              <optgroup label="Your templates">
                {templates.map((t) => (
                  <option key={t.id} value={`t:${t.id}`}>
                    {t.name} ({FORM[t.formId].short})
                  </option>
                ))}
              </optgroup>
            )}
            {FORM_CATEGORIES.map((cat) => (
              <optgroup key={cat} label={cat}>
                {FORMS.filter((f) => f.category === cat).map((f) => (
                  <option key={f.id} value={`f:${f.id}`}>
                    {f.short}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <span className="tiny faint">{tpl ? saysTemplate(form, tpl.data) : form.title}</span>
        </div>
        {index.length > 0 && (
          <div className="field">
            <label htmlFor="sc-job">Which job</label>
            <select id="sc-job" value={job} onChange={(e) => setJob(e.target.value)}>
              <option value="">A new job, with nothing to draw</option>
              {index.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {!job && (
          <>
            <div className="field">
              <label htmlFor="sc-client">Client</label>
              <input id="sc-client" value={v.client} autoComplete="off" onChange={(e) => setV({ ...v, client: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="sc-address">Address of the installation, with its postcode</label>
              <textarea id="sc-address" rows={3} value={v.address} onChange={(e) => setV({ ...v, address: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="sc-name">Name of the job</label>
              <input id="sc-name" value={v.name} placeholder={jobName(v.client, v.address)} onChange={(e) => setV({ ...v, name: e.target.value })} />
              <span className="tiny faint">Leave any of these for later if you like. You can add a build to the job at any time.</span>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
