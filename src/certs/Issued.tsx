// What comes after a certificate is issued: sending it, the date to put in the
// calendar, telling building control, and putting right what a report found.

import { CalendarPlus, Eye, FileDown, Send, Wrench } from 'lucide-react'
import { showPdf } from '../ui/pdf'
import { useEffect, useState } from 'react'
import { downloadBlob } from '../model/actions'
import { today } from '../model/ops'
import { readOnly, useStore } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { canSend } from '../platform/send'
import { fmtDate, Modal, Toggle } from '../ui/kit'
import { covering, makePdf, sendPdf, startRemedial, toCalendar } from './actions'
import './certs.css'
import { Boxes } from './DetailBoxes'
import { called } from './names'
import { mayNotify, registerRow, remedialsFor, unsettled } from './register'

/** Notifiable work: kept beside the certificate and never printed on it, so it can be filled in after the certificate is issued. */
export function Notice({ cert }: { cert: Certificate }) {
  const viewer = useStore((s) => readOnly(s))
  const { mutate } = useStore.getState()
  const n = cert.notice
  const set = (patch: Partial<NonNullable<Certificate['notice']>>, key?: string) =>
    mutate((d) => {
      const c = d.certificates.find((x) => x.id === cert.id)
      if (!c) return
      c.notice = { needed: false, ...c.notice, ...patch }
      if (!c.notice.needed) delete c.notice
      else if (!c.notice.sent) delete c.notice.sent
    }, key && `note${cert.id}${key}`)
  if (viewer) return null
  return (
    <div className="col gap8">
      <Toggle label="This work has to be notified to building control" checked={!!n?.needed} onChange={(v) => set({ needed: v })} />
      {n?.needed && (
        <>
          <Boxes>
            <div className="w6 field">
              <label>Notified on</label>
              <input type="date" value={n.sent ?? ''} onChange={(e) => set({ sent: e.target.value }, 'sent')} />
              {!n.sent && (
                <div className="cx-chips">
                  <button type="button" className="cx-chip" onClick={() => set({ sent: today() })}>
                    Today
                  </button>
                </div>
              )}
            </div>
            <div className="w6 field">
              <label>Reference they gave you</label>
              <input value={n.ref ?? ''} onChange={(e) => set({ ref: e.target.value }, 'ref')} />
            </div>
          </Boxes>
          <span className="tiny muted">{n.sent ? '' : 'Until it has a date it stays under “To notify” in the certificate library. '}If you are in a scheme, notify through it: check there what counts and how long you have. It is usually 30 days from finishing the work.</span>
        </>
      )}
    </div>
  )
}

export function IssuedModal({ cert, p, fresh, onClose }: { cert: Certificate; p: Project; fresh: boolean; onClose: () => void }) {
  const viewer = useStore((s) => readOnly(s))
  const [file, setFile] = useState<{ blob: Blob; name: string }>()
  const no = called(cert)
  // made while the sheet is being read: a phone will only open its Share sheet straight after a tap
  useEffect(() => {
    let live = true
    void makePdf(cert, p).then((f) => live && setFile(f))
    return () => {
      live = false
    }
  }, [cert, p])
  const row = registerRow(p, cert)
  const due = cert.status === 'issued' ? row?.due : undefined
  const share = canSend()
  const faults = cert.status === 'issued' && !viewer && unsettled(p, cert)
  return (
    <Modal
      title={fresh ? `${no} is issued` : share ? `Send ${no}` : no}
      onClose={onClose}
      footer={
        <button className="btn" onClick={onClose}>
          Done
        </button>
      }
    >
      <div className="cx-root col gap12">
        {fresh && <p className="small muted">It is locked and dated today. To change it, amend it.</p>}
        {cert.status !== 'issued' && <p className="small muted">This has not been issued, and every page says so.</p>}
        <div className="row wrap" style={{ gap: 8 }}>
          {share && (
            <button className="btn primary" disabled={!file} onClick={() => file && void sendPdf(cert, p, file)}>
              <Send size={16} /> {file ? 'Send the PDF' : 'Getting it ready…'}
            </button>
          )}
          <button className="btn" disabled={!file} onClick={() => file && showPdf({ ...file, ...covering(cert, p) })}>
            <Eye size={16} /> Look at it
          </button>
          <button className={`btn ${share ? '' : 'primary'}`} disabled={!file} onClick={() => file && void downloadBlob(file.blob, file.name)}>
            <FileDown size={16} /> {file ? 'Save the PDF' : 'Getting it ready…'}
          </button>
        </div>
        {due && row && (
          <div className="card tight row wrap" style={{ gap: 8 }}>
            <span className="small cx-grow">
              Next due <b>{fmtDate(due)}</b>
            </span>
            <button className="btn" onClick={() => toCalendar([row], `${no}-next-due`)}>
              <CalendarPlus size={16} /> Add to calendar
            </button>
          </div>
        )}
        {cert.status === 'issued' && mayNotify(cert.formId) && !viewer && (
          <div className="card tight">
            <Notice cert={cert} />
          </div>
        )}
        {faults && (
          <div className="cx-banner cx-warn" style={{ marginTop: 0 }}>
            <div className="cx-grow">
              <b>The report is unsatisfactory.</b> When the C1, C2 and FI items are put right, the client needs that in writing to keep with it.
            </div>
            <button
              className="btn"
              onClick={() => {
                onClose()
                startRemedial(cert)
              }}
            >
              <Wrench size={16} /> {remedialsFor(p, cert).some((c) => c.status !== 'issued') ? 'Go on with the remedial work' : 'Start remedial work'}
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}
