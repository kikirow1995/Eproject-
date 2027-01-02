// Everything there is for one client, on one page: how to reach them, their jobs, their certificates and when the next
// test is due, and what they have been quoted and still owe.

import { Building2, Plus, ReceiptText } from 'lucide-react'
import { useMemo, useState } from 'react'
import { dueState, runsFrom } from '../certs/due'
import { nextWord } from '../certs/names'
import { inOneLine } from '../model/address'
import { clientNamed, nameKey } from '../model/party'
import { owing, paperRows, STATE_WORD, type PaperKind } from '../model/papers'
import { fmtDate, JOB_STATUS, localToday } from '../model/progress'
import { money } from '../model/quote'
import { useStore } from '../model/store'
import { certName, doneSince } from '../model/today'
import type { CertLine, ProjectMeta } from '../model/types'
import { Some } from '../ui/Arrange'
import { Modal } from '../ui/kit'
import { openCert, run, shutClient, useClientPage } from './jobs'
import { CertIcon, JobIcon, PaperIcon } from '../ui/Kind'
import { NewJob } from './NewJob'
import { NewPaper } from './Papers'
import { nameOf } from '../certiphase/model/doc'
import { useDocuments } from './docList'
import { DocIcon, openListed } from './Documents'
import { openPaper } from './papers'
import { openCustomer } from '../account/Sides'
import { Reach, useAllClients } from './Who'
import './work.css'

export function ClientHost() {
  const name = useClientPage((s) => s.name)
  return name ? <ClientPage key={name} name={name} /> : null
}

function ClientPage({ name }: { name: string }) {
  const all = useAllClients()
  const c = useMemo(() => clientNamed(all, name), [all, name])
  const [making, setMaking] = useState<'job' | PaperKind>()
  const docs = useDocuments()
  const today = localToday()
  if (!c) return null
  if (making === 'job') return <NewJob client={c.name} onClose={shutClient} />
  if (making) return <NewPaper kind={making} client={c.name} onClose={shutClient} />
  const papers = paperRows(c.jobs, today)
  const sums = owing(papers)
  // the next one due comes first, then the newest. What another of their jobs has done since is due no more
  const done = doneSince(c.jobs)
  const certs = c.jobs
    .flatMap((m) => (m.certs ?? []).filter((x) => !x.old).map((x) => ({ m, x: done.has(x.id) ? { ...x, due: undefined } : x })))
    .sort((a, b) => (a.x.due ?? '9').localeCompare(b.x.due ?? '9') || (b.x.issued ?? b.x.updated).localeCompare(a.x.issued ?? a.x.updated))
  // what was made for them in Certiphase, for whoever has both
  const there = docs.filter((d) => d.from === 'certiphase' && nameKey(d.who) === nameKey(c.name))
  const go = (work: Promise<unknown>) => {
    shutClient()
    run(work)
  }
  return (
    <Modal title={c.name} wide onClose={shutClient}>
      <div className="col gap16">
        <div className="col gap8">
          {inOneLine(c.address, c.postcode) && <p className="small muted">{inOneLine(c.address, c.postcode)}</p>}
          <Reach phone={c.phone} email={c.email} address={inOneLine(c.address, c.postcode)} />
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn primary" onClick={() => setMaking('job')}>
              <Plus size={16} /> New build for them
            </button>
            <button className="btn" onClick={() => setMaking('quote')}>
              <ReceiptText size={16} /> New quote
            </button>
            {c.there && (
              <button className="btn" onClick={() => (shutClient(), openCustomer(c.there!))}>
                <Building2 size={16} /> Open in Certiphase
              </button>
            )}
          </div>
        </div>
        {(sums.owed > 0 || sums.waiting > 0) && (
          <div className="paper-sums">
            {sums.owed > 0 && <Sum label={sums.late > 0 ? `To be paid, ${money(sums.late)} of it late` : 'To be paid'} value={sums.owed} bad={sums.late > 0} />}
            {sums.waiting > 0 && <Sum label="Quoted, waiting for an answer" value={sums.waiting} />}
          </div>
        )}
        {!c.jobs.length && <p className="small muted">There is no build for them in EProject yet. Their details came from Certiphase.</p>}
        {c.jobs.length > 0 && (
          <Part title="Builds" n={c.jobs.length}>
            <Some rows={c.jobs} first={8}>
              {(rows) => rows.map((m) => <Row key={m.id} icon={<JobIcon m={m} />} name={m.name || 'No name'} say={jobSays(m)} side={m.status && <span className={`chip ${JOB_STATUS[m.status].tone}`}>{JOB_STATUS[m.status].label}</span>} onClick={() => go(useStore.getState().openProject(m.id))} />)}
            </Some>
          </Part>
        )}
        {certs.length > 0 && (
          <Part title="Certificates" n={certs.length}>
            <Some rows={certs} first={6}>
              {(rows) =>
                rows.map(({ m, x }) => (
                  <Row key={`${m.id}:${x.id}`} icon={<CertIcon formId={x.formId} />} name={certName(x)} say={[x.address ? inOneLine(x.address) : inOneLine(m.siteAddress) || m.name, x.issued ? fmtDate(x.issued) : 'Not issued yet'].join(' · ')} side={<Due x={x} today={today} />} onClick={() => go(openCert(m.id, x.id))} />
                ))
              }
            </Some>
          </Part>
        )}
        {papers.length > 0 && (
          <Part title="Quotes and invoices" n={papers.length}>
            <Some rows={papers} first={6}>
              {(rows) => rows.map((r) => <Row key={r.key} icon={<PaperIcon kind={r.kind} />} name={`${r.kind === 'invoice' ? 'Invoice' : 'Quote'} ${r.no}`.trim()} say={[r.title, fmtDate(r.date)].join(' · ')} side={<span className="tiny muted nowrap">{money(r.left || r.total)} · {STATE_WORD[r.state].toLowerCase()}</span>} onClick={() => go(openPaper({ job: r.job.id, paper: r.line.id, kind: r.kind }))} />)}
            </Some>
          </Part>
        )}
        {there.length > 0 && (
          <Part title="Made in Certiphase" n={there.length}>
            <Some rows={there} first={6}>
              {(rows) => rows.map((d) => <Row key={d.key} icon={<DocIcon d={d} />} name={nameOf(d)} say={[d.title, d.on && fmtDate(d.on)].filter(Boolean).join(' · ')} side={<span className="tiny muted nowrap">{[d.pence !== undefined && money((d.left || d.pence) / 100), d.is?.name.toLowerCase()].filter(Boolean).join(' · ')}</span>} onClick={() => run(openListed(d))} />)}
            </Some>
          </Part>
        )}
      </div>
    </Modal>
  )
}

const jobSays = (m: ProjectMeta) => [inOneLine(m.siteAddress, m.postcode) || 'No address yet', m.booked ? `booked in for ${fmtDate(m.booked.day)}` : fmtDate(m.updated.slice(0, 10))].join(' · ')

function Due({ x, today }: { x: CertLine; today: string }) {
  const s = dueState(x.due, today, runsFrom(x))
  if (s === 'none') return x.status === 'issued' ? null : <span className="chip">Draft</span>
  return <span className={`chip ${s === 'overdue' ? 'bad' : s === 'soon' ? 'warn' : ''}`}>Next {nextWord(x.formId)} {s === 'overdue' ? 'was due ' : ''}{fmtDate(x.due!)}</span>
}

const Sum = ({ label, value, bad }: { label: string; value: number; bad?: boolean }) => (
  <div className="card tight">
    <span className="tiny muted">{label}</span>
    <b style={bad ? { color: 'var(--bad)' } : undefined}>{money(value)}</b>
  </div>
)

const Part = ({ title, n, children }: { title: string; n: number; children: React.ReactNode }) => (
  <section className="col gap8">
    <h3 className="section-title" style={{ margin: 0 }}>
      {title} <span className="faint">{n}</span>
    </h3>
    <div className="pick-jobs">{children}</div>
  </section>
)

const Row = ({ icon, name, say, side, onClick }: { icon: React.ReactNode; name: string; say: string; side?: React.ReactNode; onClick: () => void }) => (
  <button className="pick-job" onClick={onClick}>
    {icon}
    <span className="paper-words">
      <span className="bold two-lines">{name}</span>
      <span className="tiny muted two-lines">{say}</span>
    </span>
    {side}
  </button>
)
