// A certificate as one line of a list, for any job: what kind it is comes first, in its own colour, and then where it
// is for. Under a heading that says one of those already, it starts with the other.

import { AlertTriangle, CalendarClock, FileDown } from 'lucide-react'
import { inOneLine } from '../model/address'
import { dayShort } from '../model/dates'
import { today } from '../model/basics'
import { whoWhere } from '../model/party'
import type { CertLine, ProjectMeta } from '../model/types'
import '../ui/arrange.css'
import { CertIcon } from '../ui/Kind'
import { fmtDate } from '../ui/kit'
import { dueState, runsFrom } from './due'
import { kindOfForm, lineCut, lineTitle } from './kinds'
import { sentTo } from './sending'
import { resultWord, statusChip, statusLabel } from './standing'

/** A number stays on one line, on the next where there is no room for it on this one: it is not to be broken at its hyphen. */
const Num = ({ no }: { no: string }) => <span style={{ display: 'inline-block' }}>{no}</span>

export function CertRow({ m, c, said, twice, onOpen, onPdf }: { m: ProjectMeta; c: CertLine; /** What the heading over it says already: what kind it is, or which cut of that as well. */ said?: 'kind' | 'cut'; /** Its number is on another as well. */ twice?: boolean; onOpen: () => void; onPdf?: () => void }) {
  const now = today()
  const { what, no } = lineTitle(c)
  const cut = said === 'cut' ? '' : lineCut(c)
  const result = resultWord(c)
  const due = c.status === 'issued' ? c.due : undefined
  const state = dueState(due, now, runsFrom(c))
  // one for somewhere else than its job says where, and which job it is kept on
  const place = c.address ? inOneLine(c.address) : m.name || 'No name'
  const others = (c.address || c.client ? [c.client || m.clientName, c.address && m.name] : [whoWhere(m)]).filter(Boolean)
  const number = c.no.trim() || 'No number'
  return (
    <div className={`job-line ${c.old ? 'cx-gone' : ''}`} data-cert={c.id}>
      <button className="job-main" onClick={onOpen}>
        <CertIcon formId={c.formId} />
        <span className="job-words">
          {said ? (
            <span className="bold two-lines">{place}</span>
          ) : (
            <span className="two-lines">
              <b className={`fk-word fk fk-${kindOfForm(c.formId)}`}>{what}</b> {(no || cut) && (
                <span className="small muted">
                  {no && <Num no={no} />}
                  {no && cut && ' · '}
                  {cut}
                </span>
              )}
            </span>
          )}
          {said ? (
            <span className="tiny muted two-lines">
              <Num no={number} />
              {[cut, ...others].filter(Boolean).map((x) => ` · ${x}`)}
            </span>
          ) : (
            <span className="small two-lines">
              {place}
              {others.length > 0 && <span className="muted"> · {others.join(' · ')}</span>}
            </span>
          )}
        </span>
        <span className="job-chips">
          <span className={`chip ${statusChip(c)}`}>{statusLabel(c)}</span>
          {result && <span className={`chip ${result.cls}`}>{result.label}</span>}
          {c.notify && <span className="chip warn">To notify</span>}
          {twice && (
            <span className="chip warn">
              <AlertTriangle size={12} /> Number used twice
            </span>
          )}
          {due && (
            <span className={`chip ${state === 'overdue' ? 'bad' : state === 'soon' ? 'warn' : ''}`}>
              <CalendarClock size={12} /> {state === 'overdue' ? 'Was due' : 'Due'} {fmtDate(due)}
            </span>
          )}
          {c.sent && <span className="chip">Sent {sentTo({ sent: { ...c.sent, before: [] } })}</span>}
          {c.sent?.before?.slice(0, 2).map((s, i) => (
            <span key={i} className="chip">
              And {sentTo({ sent: s })}
            </span>
          ))}
        </span>
        <span className="job-side tiny faint nowrap" title={c.issued ? `${c.file ? 'Dated' : 'Issued'} ${fmtDate(c.issued)}` : `Last worked on ${fmtDate(c.updated)}`}>
          {c.issued ? fmtDate(c.issued) : dayShort(c.updated, now)}
        </span>
      </button>
      {onPdf && (
        <button className="icon-btn" title="See the PDF" aria-label={`See ${number === 'No number' ? what : number} as a PDF`} onClick={onPdf}>
          <FileDown size={18} />
        </button>
      )}
    </div>
  )
}
