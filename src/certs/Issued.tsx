// What comes after a certificate is issued: sending it, the date to put in the
// calendar, telling building control, putting right what a report found, and getting paid.

import { CalendarPlus, Check, ChevronRight, CircleCheck, PanelTop, ReceiptText, Wrench } from 'lucide-react'
import { lazy, Suspense, type ReactNode } from 'react'
import { openPaper } from '../features/papers'
import '../features/work.css'
import { today } from '../model/ops'
import { paperId, papersOf } from '../model/papers'
import { moveOn } from '../model/progress'
import { readOnly, useStore } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { fmtDate, Modal, Toggle } from '../ui/kit'
import { twice } from '../ui/lazy'
import { showDoorChart } from '../print/doorChart'
import { invoiceFor, quoteFor, startRemedial, toCalendar } from './actions'
import './certs.css'
import { takesCircuits } from './covers'
import { Boxes } from './DetailBoxes'
import { called } from './names'
import { certNo } from './numbering'
import { mayNotify, registerRow, remedialsFor, unsettled } from './register'
import { SendBoxes } from './SendCert'

/** Whether the customer's own copy has it yet, where there are accounts to have one in. */
const TheirCopy = __ACCOUNTS__ ? lazy(() => twice(() => import('../account/CopyLine'))) : undefined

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

interface Step {
  key: string
  icon: ReactNode
  label: string
  say: string
  /** It has been done: the line says so, and leads to it. */
  done?: boolean
  run?: () => void
}

/** What usually comes next for the job once this is finished, as far as it has not been done. */
function stepsAfter(p: Project, cert: Certificate, faults: boolean): Step[] {
  const all = papersOf(p)
  const no = certNo(cert).trim()
  // the quote for putting right goes by the number of the report
  const mine = no ? all.find((q) => !q.direct && q.title?.includes(no)) : undefined
  const rest = all.filter((q) => q !== mine && !q.part)
  const bill = rest.find((q) => q.invoice && !q.invoice.sent) ?? rest.find((q) => q.invoice)
  const quote = rest.find((q) => q.accepted && !q.invoice) ?? rest.find((q) => !q.invoice && !q.declined)
  const see = (paper: string, kind: 'quote' | 'invoice') => () => void openPaper({ job: p.id, paper, kind })
  const over = p.status === 'finished' || p.status === 'invoiced' || p.status === 'paid'
  return [
    ...(faults
      ? [
          mine
            ? { key: 'price', icon: <Wrench size={18} />, label: `Quote ${mine.number} is for putting it right`, say: mine.sent ? `Sent ${fmtDate(mine.sent.at)}` : 'Not sent yet', done: !!mine.sent, run: see(paperId(mine), 'quote') }
            : { key: 'price', icon: <Wrench size={18} />, label: 'Quote for putting it right', say: 'A line for each thing coded C1, C2 or FI, for you to put a price to', run: () => void quoteFor(cert) },
        ]
      : []),
    bill
      ? { key: 'bill', icon: <ReceiptText size={18} />, label: `Invoice ${bill.invoice!.number}`, say: bill.invoice!.sent ? `Sent ${fmtDate(bill.invoice!.sent)}` : 'Made, and not sent yet', done: !!bill.invoice!.sent, run: see(paperId(bill), 'invoice') }
      : { key: 'bill', icon: <ReceiptText size={18} />, label: 'Make the invoice', say: quote ? `From quote ${quote.number}` : 'Nothing has been charged for on this job yet', run: () => void invoiceFor(cert, quote) },
    ...(takesCircuits(cert.formId) && p.circuits.length ? [{ key: 'chart', icon: <PanelTop size={18} />, label: 'Print the chart for the board door', say: 'Every circuit, and when they were last inspected', run: () => void showDoorChart() }] : []),
    over
      ? { key: 'over', icon: <CircleCheck size={18} />, label: 'The job is finished', say: 'That is how it is marked in your list of jobs', done: true }
      : {
          key: 'over',
          icon: <CircleCheck size={18} />,
          label: 'The job is finished',
          say: 'Mark it as finished in your list of jobs',
          run: () => {
            const { mutate, toastUndo } = useStore.getState()
            mutate((d) => moveOn(d, 'finished'))
            toastUndo('Marked as finished')
          },
        },
  ]
}

/** A notice, a record of isolating or an assessment is part of the work, not the end of it. */
const ends = (formId: string) => !['danger', 'isolation', 'risk'].includes(formId)

function After({ cert, p, faults, onGo }: { cert: Certificate; p: Project; faults: boolean; onGo: () => void }) {
  return (
    <div>
      <div className="section-title">What usually comes next</div>
      <div className="list cx-next">
        {stepsAfter(p, cert, faults).map((s) => (
          <button
            key={s.key}
            type="button"
            className="list-item"
            disabled={!s.run}
            onClick={() => {
              // these two stay where they are; the others go to another page
              if (s.key !== 'over' && s.key !== 'chart') onGo()
              s.run?.()
            }}
          >
            <span className={`proj-ico ${s.done ? 'cx-did' : ''}`}>{s.done ? <Check size={18} /> : s.icon}</span>
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="bold">{s.label}</span>
              <span className="small muted">{s.say}</span>
            </span>
            {s.run && <ChevronRight size={16} color="var(--faint)" />}
          </button>
        ))}
      </div>
    </div>
  )
}

/** `onRecord`: what it put on the records of the equipment it is about, and how to take that back. */
export function IssuedModal({ cert, p, fresh, onRecord, onClose }: { cert: Certificate; p: Project; fresh: boolean; onRecord?: { n: number; back: () => void }; onClose: () => void }) {
  const viewer = useStore((s) => readOnly(s))
  const no = called(cert)
  const row = registerRow(p, cert)
  const due = cert.status === 'issued' ? row?.due : undefined
  const issued = cert.status === 'issued'
  const faults = issued && !viewer && unsettled(p, cert)
  return (
    <Modal
      title={fresh ? `${no} is issued` : `Send ${no}`}
      onClose={onClose}
      footer={
        <button className="btn" onClick={onClose}>
          Done
        </button>
      }
    >
      <div className="cx-root col gap12">
        {fresh && <p className="small muted">It is locked and dated today. To change it, amend it.</p>}
        {!issued && <p className="small muted">This has not been issued, and every page says so.</p>}
        <SendBoxes cert={cert} p={p} />
        {onRecord && (
          <div className="note-line soft" role="status">
            <span className="small">{onRecord.n === 1 ? 'What it is about has been brought up to date with it under Assets.' : `${onRecord.n} records under Assets have been brought up to date with it.`}</span>
            <button type="button" className="btn sm" onClick={onRecord.back}>
              Take it back
            </button>
          </div>
        )}
        {TheirCopy && cert.status === 'issued' && !viewer && (
          <Suspense>
            <TheirCopy p={p} certs now={`${no} for ${p.name} is in your account on EProject now.`} onGo={onClose} />
          </Suspense>
        )}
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
        {issued && mayNotify(cert.formId) && !viewer && (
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
        {issued && !viewer && ends(cert.formId) && <After cert={cert} p={p} faults={faults} onGo={onClose} />}
      </div>
    </Modal>
  )
}
