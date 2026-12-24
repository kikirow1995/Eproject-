import { Building2, ChevronRight, CirclePlay, Clock, Copy, Download, Eye, FileText, FolderOpen, Home as HouseIcon, NotebookText, Plus, ReceiptText, Search, Send, Sparkles, Trash2, Upload, Zap } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { STANDARD } from '../elec/bs7671'
import { exportProject } from '../model/backup'
import { today } from '../model/ops'
import { JOB_STATUS, JOB_STATUSES } from '../model/progress'
import { BIN_DAYS, useStore } from '../model/store'
import { owing, paperRows, type PaperKind } from '../model/papers'
import { money } from '../model/quote'
import type { JobStatus, ProjectMeta } from '../model/types'
import { NewPaper } from './Papers'
import { Deleted } from './Deleted'
import { confirmDialog, fmtDate, Modal, Text } from '../ui/kit'
import { ProgressBar } from './ProgressTab'
import { OnThisDevice, useImport } from './OnThisDevice'
import { openTourMenu } from '../tour/state'
import { Logo } from '../ui/Company'
import { accountsOn } from '../account/config'
import { useAccount } from '../account/state'
import { twice } from '../ui/lazy'

const Offers = __ACCOUNTS__ ? lazy(() => twice(() => import('../account/Offers'))) : undefined
const StartCert = lazy(() => twice(() => import('../certs/StartCert')))

/** Never let a failed action pass silently. */
const run = (work: Promise<unknown>) =>
  void work.catch((e: unknown) => {
    console.error(e)
    useStore.getState().toast(`That did not work: ${e instanceof Error ? e.message : String(e)}`, 7000)
  })

export function Home() {
  const index = useStore((s) => s.index)
  const company = useStore((s) => s.settings.company)
  const storageKind = useStore((s) => s.storageKind)
  const { createProject, openProject, binProject, unbin, duplicateProject, setUi, toastWith } = useStore.getState()
  const [creating, setCreating] = useState(false)
  const [cert, setCert] = useState(false)
  const [paper, setPaper] = useState<PaperKind>()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'house' | 'site'>('house')
  const { pick, box } = useImport()
  const [only, setOnly] = useState<JobStatus | 'late'>()

  // the first time the app is opened, offer the demo: watch it, pick a part, or skip it
  // (signed in on another device, they have been offered it before: that is known once it has been in touch with the account)
  const known = useAccount((s) => !!s.synced) || !accountsOn
  useEffect(() => {
    if (known && !useStore.getState().settings.welcomed) void openTourMenu()
  }, [known])

  const offered = useAccount((s) => !!s.offers?.length)

  // one that is only a quote or an invoice is under Quotes, until there is more to it
  const mine = index.filter((m) => !m.sharedBy && !m.from && !(m.only === 'paper' && !m.counts.certificates))
  const owed = owing(paperRows(index))
  // another company's, still on its way back to them
  const theirs = index.filter((m) => m.from)
  const shared = index.filter((m) => m.sharedBy)
  const now = today()
  const late = (m: ProjectMeta) => (m.dues ?? []).filter((d) => d < now).length
  // only what some job here is at: with none set, there is nothing to choose between
  const chips: { id: JobStatus | 'late'; label: string; n: number }[] = [
    ...JOB_STATUSES.map((s) => ({ id: s.id, label: s.label, n: mine.filter((m) => m.status === s.id).length })),
    { id: 'late' as const, label: 'Overdue', n: mine.filter(late).length },
  ].filter((c) => c.n)
  const on = chips.some((c) => c.id === only) ? only : undefined
  const listed = on ? mine.filter((m) => (on === 'late' ? late(m) : m.status === on)) : mine
  const card = (m: ProjectMeta) => (
              <div key={m.id} className="card click col" onClick={() => run(openProject(m.id))} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && run(openProject(m.id))}>
                <div className="row" style={{ alignItems: 'flex-start' }}>
                  <div className="proj-ico" title={m.only ? 'Certificates only' : m.kind === 'site' ? 'A site of several buildings' : undefined}>
                    {m.only ? <FileText size={18} /> : m.kind === 'site' ? <Building2 size={18} /> : <HouseIcon size={18} />}
                  </div>
                  <div className="grow">
                    <div className="bold ellipsis" style={{ fontSize: 15 }}>
                      {m.name}
                    </div>
                    <div className="small muted ellipsis">{m.siteAddress || m.clientName || 'No address yet'}</div>
                  </div>
                  {m.sharedBy ? (
                    <span className="chip blue" title="A read-only copy that was shared with you">
                      <Eye size={12} /> {m.sharedBy}
                    </span>
                  ) : (
                    !!m.open && (
                      <span className="chip warn" title={`${m.open} note${m.open === 1 ? '' : 's'} still to deal with`}>
                        <NotebookText size={12} /> {m.open}
                      </span>
                    )
                  )}
                </div>
                <div className="row" style={{ gap: 14, marginTop: 4 }}>
                  {m.kind === 'site' && (
                    <div className="stat">
                      <b>{m.counts.buildings}</b>
                      <span className="tiny muted">buildings</span>
                    </div>
                  )}
                  {!m.only && (
                    <>
                      <div className="stat">
                        <b>{m.counts.circuits}</b>
                        <span className="tiny muted">circuits</span>
                      </div>
                      <div className="stat">
                        <b>{m.counts.points}</b>
                        <span className="tiny muted">points</span>
                      </div>
                    </>
                  )}
                  <div className="stat">
                    <b>{m.counts.certificates}</b>
                    <span className="tiny muted">certificate{m.counts.certificates === 1 ? '' : 's'}</span>
                  </div>
                  <span className="grow" />
                </div>
                {!m.sharedBy && (!!m.status || late(m) > 0) && (
                  <div className="row wrap" style={{ gap: 6 }}>
                    {m.status && <span className={`chip ${JOB_STATUS[m.status]?.tone ?? ''}`}>{JOB_STATUS[m.status]?.label ?? m.status}</span>}
                    {late(m) > 0 && (
                      <span className="chip bad">
                        <Clock size={12} /> {late(m)} overdue
                      </span>
                    )}
                  </div>
                )}
                {m.progress !== undefined && (
                  <div className="proj-bar" title="Progress on the job">
                    <ProgressBar value={m.progress} label={`${m.name}: progress on the job`} />
                    <span className="tiny muted nowrap">
                      <b style={{ color: 'var(--text)' }}>{m.progress}%</b> done
                    </span>
                  </div>
                )}
                <div className="row" style={{ marginTop: 2 }}>
                  <span className="tiny faint grow">Updated {fmtDate(m.updated)}</span>
                  {accountsOn && !m.sharedBy && (
                    <button
                      className="icon-btn sm"
                      title="Send it to a customer or an engineer"
                      aria-label={`Send ${m.name} to somebody`}
                      onClick={(e) => {
                        e.stopPropagation()
                        run(openProject(m.id).then(() => setUi({ tab: 'more', moreView: 'share' })))
                      }}
                    >
                      <Send size={15} />
                    </button>
                  )}
                  <button
                    className="icon-btn sm"
                    title="Back up this build"
                    aria-label={`Back up ${m.name}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      run(exportProject(m.id))
                    }}
                  >
                    <Download size={15} />
                  </button>
                  {!m.sharedBy && (
                    <button
                      className="icon-btn sm"
                      title="Duplicate"
                      aria-label={`Duplicate ${m.name}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        run(duplicateProject(m.id))
                      }}
                    >
                      <Copy size={15} />
                    </button>
                  )}
                  <button
                    className="icon-btn sm"
                    title="Delete"
                    aria-label={`Delete ${m.name}`}
                    onClick={async (e) => {
                      e.stopPropagation()
                      if (await confirmDialog(`Delete “${m.name}”?`, m.sharedBy ? 'This read-only copy will be removed from this device. Whoever shared it with you still has the job itself.' : `The model, test results and certificates in this project will be removed from ${accountsOn ? 'your account and every device you use' : 'this device'}. You can bring it back from Recently deleted for ${BIN_DAYS} days.`))
                        run(
                          binProject(m.id).then(() => {
                            const b = useStore.getState().bin.find((x) => x.meta.id === m.id)
                            if (b) toastWith(`${m.name} deleted`, { label: 'Undo', run: () => run(unbin(b.key).then(() => useStore.getState().toast('Brought back'))) })
                          }),
                        )
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
  )

  return (
    <div className="page">
      <div className="page-inner col gap16">
        <div className="hero">
          <div className="row" style={{ gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            {company.logo ? (
              <Logo src={company.logo} name={company.name} className="big" />
            ) : (
              <div className="brand-mark">
                <Zap size={28} />
              </div>
            )}
            <div className="grow" style={{ minWidth: 240 }}>
              {company.name.trim() && <div className="co-name">{company.name}</div>}
              <h1>Build it. Wire it. Certify it.</h1>
              <p className="muted" style={{ marginTop: 6, maxWidth: 640 }}>
                Draw the building, walk through it in 3D, wire every circuit with live design checks, find faults from point-to-point readings and issue the certificates — on your phone, tablet or laptop.
              </p>
              <div className="hero-acts">
                <button className="btn primary lg" onClick={() => setCreating(true)}>
                  <Plus size={18} /> New project
                </button>
                <button className="btn lg" onClick={() => setCert(true)} data-tour="cert-only" title="No drawing: just the certificate">
                  <FileText size={18} /> Just a certificate
                </button>
                <button className="btn lg" onClick={() => setPaper('quote')} data-tour="home-quote" title="For a job, or straight to a client">
                  <ReceiptText size={18} /> Quote or invoice
                </button>
                <button className="btn lg" onClick={() => void openTourMenu()} data-tour="demo">
                  <CirclePlay size={18} /> Guided demo
                </button>
                <button className="btn lg" onClick={() => run(createProject('', true))}>
                  <Sparkles size={18} /> Example house
                </button>
                <button className="btn lg" onClick={() => run(createProject('', 'site'))}>
                  <Building2 size={18} /> Example site
                </button>
                <button className="btn lg ghost" onClick={pick} title="A build, a backup, or certificates as PDFs or photos" data-tour="home-import">
                  <Upload size={18} /> Import
                </button>
                {box}
                <claude-share />
              </div>
            </div>
          </div>
        </div>
        {Offers && offered && (
          <Suspense>
            <Offers />
          </Suspense>
        )}
        <button className="card click row papers-card" onClick={() => setUi({ screen: 'papers' })} data-tour="home-papers">
          <ReceiptText size={22} color="var(--accent)" style={{ flex: '0 0 auto' }} />
          <span className="grow" style={{ minWidth: 0 }}>
            <span className="bold">Quotes and invoices</span>
            <span className="small muted">
              {owed.owed || owed.waiting
                ? [owed.waiting && `${money(owed.waiting)} waiting for an answer`, owed.owed && `${money(owed.owed)} to be paid`, owed.late && `${money(owed.late)} of it overdue`].filter(Boolean).join(', ')
                : 'See them all, send them, and keep track of what is owed.'}
            </span>
          </span>
          <ChevronRight size={18} />
        </button>

        {index.length > 0 && (
          <button className="find-open" onClick={() => setUi({ explorer: true, findFocus: true })} data-tour="home-find">
            <Search size={17} />
            <span className="grow">Search every build — a room, a circuit, an asset tag, a note…</span>
            <kbd className="desk-only">/</kbd>
          </button>
        )}

        {theirs.length > 0 && (
          <>
            <h2>Other companies’ jobs</h2>
            <p className="small muted">What you changed is still on its way to them. They go from here once it is there.</p>
            <div className="grid cards">{theirs.map((m) => card(m))}</div>
          </>
        )}

        {shared.length > 0 && (
          <>
            <div className="row between">
              <h2>Shared with you</h2>
              <span className="tiny faint">Read-only</span>
            </div>
            <div className="grid cards">{shared.map((m) => card(m))}</div>
          </>
        )}

        <div className="row between">
          <h2>{shared.length ? 'Your projects' : 'Projects'}</h2>
          <span className="tiny faint">{mine.length ? (accountsOn ? `${mine.length} in your account` : `${mine.length} saved on this device`) : ''}</span>
        </div>

        {mine.length === 0 ? (
          <div className="card">
            <div className="empty">
              <div className="ico">
                <FolderOpen size={26} />
              </div>
              <div className="bold" style={{ color: 'var(--text)', fontSize: 15 }}>
                No projects yet
              </div>
              <div style={{ maxWidth: 460 }}>Start a new project, or open an example: the house is a wired, tested two-storey home with a garage sub-main and a fault to find; the site has three buildings, roads, street lighting and a job in progress.</div>
            </div>
          </div>
        ) : (
          <>
            {chips.length > 0 && mine.length > 1 && (
              <div className="row wrap" style={{ gap: 6 }} role="group" aria-label="Which jobs to show">
                <button className={`find-chip ${!on ? 'on' : ''}`} aria-pressed={!on} onClick={() => setOnly(undefined)}>
                  All <b>{mine.length}</b>
                </button>
                {chips.map((c) => (
                  <button key={c.id} className={`find-chip ${on === c.id ? 'on' : ''}`} aria-pressed={on === c.id} onClick={() => setOnly(on === c.id ? undefined : c.id)}>
                    {c.label} <b>{c.n}</b>
                  </button>
                ))}
              </div>
            )}
            <div className="grid cards">{listed.map((m) => card(m))}</div>
          </>
        )}

        <Deleted />
        <OnThisDevice />

        <div className="grid c3">
          <button className="card click row" style={{ textAlign: 'left' }} onClick={() => setUi({ screen: 'library' })}>
            <FileText size={22} color="var(--accent)" style={{ flex: '0 0 auto' }} />
            <div>
              <div className="bold">Certificate library</div>
              <div className="small muted">Every certificate from every project, searchable.</div>
            </div>
          </button>
          <button className="card click row" style={{ textAlign: 'left' }} onClick={() => setUi({ screen: 'tools' })}>
            <Zap size={22} color="var(--accent)" style={{ flex: '0 0 auto' }} />
            <div>
              <div className="bold">Calculators</div>
              <div className="small muted">Cable size, voltage drop, Zs, adiabatic and more.</div>
            </div>
          </button>
          <button className="card click row" style={{ textAlign: 'left' }} onClick={() => setUi({ screen: 'settings' })}>
            <HouseIcon size={22} color="var(--accent)" style={{ flex: '0 0 auto' }} />
            <div>
              <div className="bold">Company and engineers</div>
              <div className="small muted">Details, signatures and instruments for your certificates.</div>
            </div>
          </button>
        </div>

        <p className="tiny faint" style={{ textAlign: 'center' }}>
          Design checks and forms follow {STANDARD}. {accountsOn
            ? 'Projects are saved on this device as you work, and to your account whenever there is a signal, so they are on every device you sign in on.'
            : `Projects are saved on this device (${storageKind === 'indexeddb' ? 'offline storage' : storageKind || 'local'}) — back them up to keep them safe, or to move them to another device.`}
        </p>
      </div>

      {paper && <NewPaper kind={paper} onClose={() => setPaper(undefined)} />}
      {cert && (
        <Suspense>
          <StartCert onClose={() => setCert(false)} />
        </Suspense>
      )}
      {creating && (
        <Modal
          title="New project"
          onClose={() => setCreating(false)}
          draft
          footer={
            <>
              <button className="btn" onClick={() => setCreating(false)}>
                Cancel
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  run(createProject(name.trim(), false, kind))
                  setCreating(false)
                  setName('')
                }}
              >
                Create
              </button>
            </>
          }
        >
          <Text label="Project name" value={name} placeholder={kind === 'site' ? 'e.g. Riverside Business Park' : 'e.g. 22 High Street rewire'} onChange={setName} />
          <div className="grid c2" style={{ marginTop: 12 }}>
            <button className={`card click kind-card ${kind === 'house' ? 'sel' : ''}`} aria-pressed={kind === 'house'} onClick={() => setKind('house')}>
              <HouseIcon size={22} />
              <div className="bold">A house or single building</div>
              <div className="small muted">One building, storey by storey. Outbuildings can be added later.</div>
            </button>
            <button className={`card click kind-card ${kind === 'site' ? 'sel' : ''}`} aria-pressed={kind === 'site'} onClick={() => setKind('site')}>
              <Building2 size={22} />
              <div className="bold">A site</div>
              <div className="small muted">Several buildings, each with its own code and assets, and grounds between them for roads, lighting columns and feeder pillars.</div>
            </button>
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>
            {kind === 'site'
              ? 'You will start on the site plan with one building. Add the others, draw the roads, then open each building to draw and wire it.'
              : 'You will start on an empty ground floor. Draw the rooms, place the consumer unit, then wire circuits point by point.'}
          </p>
        </Modal>
      )}
    </div>
  )
}
