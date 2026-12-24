import { Archive, Building2, ChevronRight, CirclePlay, FileText, Folder, Folders, FolderOpen, Home as HouseIcon, Pin, Plus, ReceiptText, Search, Sparkles, Upload, Zap } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { STANDARD } from '../elec/bs7671'
import { inOrder, isListed, lateOn, type JobsShow } from '../model/arrange'
import { foldersIn, isAway, isPinned, isWithin } from '../model/filing'
import { today } from '../model/ops'
import { JOB_STATUSES } from '../model/progress'
import { useStore } from '../model/store'
import { owing, paperRows, type PaperKind } from '../model/papers'
import { money } from '../model/quote'
import type { ProjectMeta } from '../model/types'
import { NewPaper } from './Papers'
import { useIsPhone } from '../ui/kit'
import { JobCard, JobLine } from './JobLine'
import { run, showJobs, useFiling } from './jobs'
import { NewJob } from './NewJob'
import { OnThisDevice, useImport } from './OnThisDevice'
import { openTourMenu } from '../tour/state'
import { Logo } from '../ui/Company'
import { accountsOn } from '../account/config'
import { useAccount } from '../account/state'
import { twice } from '../ui/lazy'

const Offers = __ACCOUNTS__ ? lazy(() => twice(() => import('../account/Offers'))) : undefined
const StartCert = lazy(() => twice(() => import('../certs/StartCert')))

/** The front page has the jobs in hand on it, and no more of them than can be taken in: the rest are on the page of jobs, in their folders. */
const ROOM = 6

export function Home() {
  const index = useStore((s) => s.index)
  const company = useStore((s) => s.settings.company)
  const storageKind = useStore((s) => s.storageKind)
  const f = useFiling()
  const phone = useIsPhone()
  const { createProject, setUi } = useStore.getState()
  const [creating, setCreating] = useState(false)
  const [cert, setCert] = useState(false)
  const [paper, setPaper] = useState<PaperKind>()
  const { pick, box } = useImport()

  // the first time the app is opened, offer the demo: watch it, pick a part, or skip it
  // (signed in on another device, they have been offered it before: that is known once it has been in touch with the account)
  const known = useAccount((s) => !!s.synced) || !accountsOn
  useEffect(() => {
    if (known && !useStore.getState().settings.welcomed) void openTourMenu()
  }, [known])

  const offered = useAccount((s) => !!s.offers?.length)

  const mine = index.filter((m) => isListed(m, f))
  /** There is something to go back to, if only in the archive. */
  const any = mine.length > 0 || index.some((m) => !m.from && isAway(f, m.id))
  const owed = owing(paperRows(index))
  // another company's, still on its way back to them
  const theirs = index.filter((m) => m.from)
  const now = today()
  const ordered = inOrder(mine, 'worked', f)
  const pins = ordered.filter((m) => isPinned(f, m.id))
  const others = ordered.filter((m) => !isPinned(f, m.id))
  // one or two over is no reason to send anybody to another page for them
  const room = Math.max(3, ROOM - pins.length)
  const recent = others.length <= room + 2 ? others : others.slice(0, room)
  const top = foldersIn(f, undefined)
  const chips: { id: JobsShow; label: string; n: number }[] = [...JOB_STATUSES.map((s) => ({ id: s.id as JobsShow, label: s.label, n: mine.filter((m) => !m.sharedBy && m.status === s.id).length })), { id: 'late' as const, label: 'Overdue', n: mine.filter((m) => !m.sharedBy && lateOn(m, now)).length }].filter((c) => c.n)
  const lines = (list: ProjectMeta[]) =>
    phone ? (
      <div className="col gap8">
        {list.map((m) => (
          <JobLine key={m.id} m={m} f={f} where />
        ))}
      </div>
    ) : (
      <div className="grid cards">
        {list.map((m) => (
          <JobCard key={m.id} m={m} f={f} where />
        ))}
      </div>
    )

  const examples = (
    <>
      <button className="btn lg" onClick={() => void openTourMenu()} data-tour="demo">
        <CirclePlay size={18} /> Guided demo
      </button>
      <button className="btn lg" onClick={() => run(createProject('', true))}>
        <Sparkles size={18} /> Example house
      </button>
      <button className="btn lg" onClick={() => run(createProject('', 'site'))}>
        <Building2 size={18} /> Example site
      </button>
    </>
  )

  return (
    <div className="page">
      <div className="page-inner col gap16">
        {/* once there are jobs, what it is all for need not be said again: the ways to start something stay, and the rest is at the foot of the page */}
        <div className={`hero ${any ? 'in-use' : ''}`}>
          <div className="row" style={{ gap: 14 }}>
            {company.logo ? (
              <Logo src={company.logo} name={company.name} className="big" />
            ) : (
              <div className="brand-mark">
                <Zap size={28} />
              </div>
            )}
            <div className="grow" style={{ minWidth: 0 }}>
              {company.name.trim() && <div className="co-name">{company.name}</div>}
              <h1>{'Build\u00a0it. Wire\u00a0it. Certify\u00a0it.'}</h1>
              {!any && (
                <p className="muted" style={{ marginTop: 6, maxWidth: 640 }}>
                  Draw the building, walk through it in 3D, wire every circuit with live design checks, find faults from point-to-point readings and issue the certificates — on your phone, tablet or laptop.
                </p>
              )}
            </div>
          </div>
          <div className="hero-acts">
            <button className="btn primary lg" onClick={() => setCreating(true)} data-tour="new-job">
              <Plus size={18} /> New job
            </button>
            <button className="btn lg" onClick={() => setCert(true)} data-tour="cert-only" title="No drawing: just the certificate">
              <FileText size={18} /> Just a certificate
            </button>
            <button className="btn lg" onClick={() => setPaper('quote')} data-tour="home-quote" title="For a job, or straight to a client">
              <ReceiptText size={18} /> Quote or invoice
            </button>
            {!any && examples}
            <button className={`btn lg ${any ? '' : 'ghost'}`} onClick={pick} title="A build, a backup, or certificates as PDFs or photos" data-tour="home-import">
              <Upload size={18} /> Import
            </button>
            {box}
            <claude-share />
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
            <span className="grow ellipsis">Search every job — a room, a circuit, an asset tag, a note…</span>
            <kbd className="desk-only">/</kbd>
          </button>
        )}

        {theirs.length > 0 && (
          <>
            <h2>Other companies’ jobs</h2>
            <p className="small muted">What you changed is still on its way to them. They go from here once it is there.</p>
            {lines(theirs)}
          </>
        )}

        <div className="row between" style={{ gap: 8 }}>
          <h2>Jobs</h2>
          {any && (
            <button className="btn sm" onClick={() => showJobs()} data-tour="home-jobs">
              <Folders size={15} /> {mine.length > 1 ? `All ${mine.length} jobs` : 'All jobs'} <ChevronRight size={15} />
            </button>
          )}
        </div>

        {!any ? (
          <div className="card">
            <div className="empty">
              <div className="ico">
                <FolderOpen size={26} />
              </div>
              <div className="bold" style={{ color: 'var(--text)', fontSize: 15 }}>
                No jobs yet
              </div>
              <div style={{ maxWidth: 460 }}>Start a new job, or open an example: the house is a wired, tested two-storey home with a garage sub-main and a fault to find; the site has three buildings, roads, street lighting and a job in progress.</div>
            </div>
          </div>
        ) : (
          <>
            {chips.length > 0 && mine.length > 1 && (
              <div className="chip-row" role="group" aria-label="Go to the jobs at one stage">
                {chips.map((c) => (
                  <button key={c.id} className="find-chip" onClick={() => showJobs(undefined, c.id)}>
                    {c.label} <b>{c.n}</b>
                  </button>
                ))}
              </div>
            )}
            {top.length > 0 && (
              <div className="folders" data-tour="home-folders">
                {top.slice(0, phone ? 6 : 9).map((id) => (
                  <div key={id} className="folder">
                    <button className="folder-main" onClick={() => showJobs(id)}>
                      <Folder size={22} />
                      <span className="folder-name">{f.folders[id].name}</span>
                      <span className="under-n">{mine.filter((m) => isWithin(f, m.id, id)).length}</span>
                    </button>
                  </div>
                ))}
                {top.length > (phone ? 6 : 9) && (
                  <div className="folder new">
                    <button className="folder-main" onClick={() => showJobs()}>
                      <Folders size={20} />
                      <span className="folder-name">All {top.length} folders</span>
                    </button>
                  </div>
                )}
              </div>
            )}
            {pins.length > 0 && (
              <>
                <div className="section-title row" style={{ margin: '4px 0 -6px', gap: 6 }}>
                  <Pin size={13} /> Pinned
                </div>
                {lines(pins)}
              </>
            )}
            {recent.length > 0 && (
              <>
                {(pins.length > 0 || top.length > 0 || recent.length < others.length) && (
                  <div className="section-title" style={{ margin: '4px 0 -6px' }}>
                    Last worked on
                  </div>
                )}
                {lines(recent)}
              </>
            )}
            {!mine.length && (
              <button className="card click row" style={{ textAlign: 'left' }} onClick={() => showJobs('away')}>
                <Archive size={20} color="var(--faint)" style={{ flex: '0 0 auto' }} />
                <div className="small">Every job is in the archive. Tap to see them.</div>
              </button>
            )}
            {recent.length < others.length && (
              <button className="btn" style={{ alignSelf: 'center' }} onClick={() => showJobs()}>
                See all {mine.length} jobs <ChevronRight size={16} />
              </button>
            )}
          </>
        )}

        <OnThisDevice />

        {any && (
          <div className="col gap8">
            <h2>Learn it, or show somebody</h2>
            <div className="hero-acts" style={{ marginTop: 0 }}>
              {examples}
            </div>
          </div>
        )}

        <div className="grid c3">
          <button className="card click row" style={{ textAlign: 'left' }} onClick={() => setUi({ screen: 'library' })}>
            <FileText size={22} color="var(--accent)" style={{ flex: '0 0 auto' }} />
            <div>
              <div className="bold">Certificate library</div>
              <div className="small muted">Every certificate from every job, searchable.</div>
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
            ? 'Jobs are saved on this device as you work, and to your account whenever there is a signal, so they are on every device you sign in on.'
            : `Jobs are saved on this device (${storageKind === 'indexeddb' ? 'offline storage' : storageKind || 'local'}) — back them up to keep them safe, or to move them to another device.`}
        </p>
      </div>

      {paper && <NewPaper kind={paper} onClose={() => setPaper(undefined)} />}
      {cert && (
        <Suspense>
          <StartCert onClose={() => setCert(false)} />
        </Suspense>
      )}
      {creating && <NewJob onClose={() => setCreating(false)} />}
    </div>
  )
}
