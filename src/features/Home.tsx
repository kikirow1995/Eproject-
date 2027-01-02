// The front page: what there is to do today, the jobs that are being worked on, and how to begin something. Everything
// else is a page of its own on the menu.

import { Archive, ChevronRight, CirclePlay, ClipboardPlus, FileText, House, Plus, ReceiptText, Search, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { accountsOn } from '../account/config'
import { useAccount } from '../account/state'
import { Spent } from '../ai/Spent'
import { CertRow } from '../certs/CertRow'
import { SIDE, sideOf } from '../certs/kinds'
import { inOrder, isListed } from '../model/arrange'
import { isAway, isPinned } from '../model/filing'
import type { PaperKind } from '../model/papers'
import { localToday } from '../model/progress'
import { useStore } from '../model/store'
import { nextStep } from '../model/today'
import type { CertLine, ProjectMeta } from '../model/types'
import { offerDemos, openTourMenu } from '../tour/state'
import { CompanyStrip } from '../ui/Company'
import { PopUp } from '../ui/ErrorBoundary'
import { useIsPhone } from '../ui/kit'
import { OnItsWay, sheet, soon, withFirst } from '../ui/lazy'
import '../ui/arrange.css'
import { Examples } from './Examples'
import { JobLine } from './JobLine'
import { openCert, run, showJobs, useFiling, worksHere } from './jobs'
import { KeepLines } from './KeepLines'
import { TodayList, useToDo } from './Today'
import { useImport } from './useImport'

// what is begun from here. The first is what is pressed most by somebody new, and is small: it is fetched before anything else is
const NewJob = soon(() => withFirst(import('./NewJob')).then((m) => m.NewJob), OnItsWay, worksHere)
const JobOn = sheet(() => import('./JobOn').then((m) => m.JobOn), worksHere)
const NewPaper = sheet(() => import('./Papers').then((m) => m.NewPaper), worksHere)
const NewCertificate = sheet(() => import('../certs/NewCert').then((m) => m.default), worksHere)

/** 'work' is a job on a build that there is already. */
type Start = 'job' | 'work' | 'cert' | PaperKind

export function Home() {
  const index = useStore((s) => s.index)
  const f = useFiling()
  const phone = useIsPhone()
  const { setUi } = useStore.getState()
  const [start, setStart] = useState<Start>()
  const { pick, box } = useImport()

  // the first time the app is opened, offer the demo: watch it, pick a part, or skip it
  // (signed in on another device, they have been offered it before: that is known once it has been in touch with the account)
  const known = useAccount((s) => !!s.synced) || !accountsOn
  const pressed = useRef(false)
  useEffect(() => {
    const on = () => void (pressed.current = true)
    for (const k of ['pointerdown', 'keydown']) window.addEventListener(k, on, true)
    return () => ['pointerdown', 'keydown'].forEach((k) => window.removeEventListener(k, on, true))
  }, [])
  useEffect(() => {
    if (known && !useStore.getState().settings.welcomed) void offerDemos(() => pressed.current)
  }, [known])

  const mine = index.filter((m) => isListed(m, f))
  const archived = index.some((m) => !m.from && isAway(f, m.id))
  // another company's, still on its way back to them
  const theirs = index.filter((m) => m.from)
  const room = 3
  // one over is no reason to send anybody to another page for it
  const some = <T,>(list: readonly T[]) => (list.length <= room + 1 ? list : list.slice(0, room))
  // the pinned ones, and then the ones worked on last. A job that has been paid for is over
  const ordered = inOrder(mine, 'worked', f)
  const going = (list: readonly ProjectMeta[]) => {
    const now = list.filter((m) => m.status !== 'paid' || isPinned(f, m.id))
    return some(now.length ? now : list)
  }
  const builds = ordered.filter((m) => sideOf(m) === 'build')
  const quoted = ordered.filter((m) => sideOf(m) === 'paper')
  // every certificate, whichever job it is on, and any place that is down for one with none started yet
  const certs = mine.flatMap((m): { m: ProjectMeta; c?: CertLine; at: string }[] => {
    const lines = (m.certs ?? []).filter((c) => !c.old)
    return lines.length ? lines.map((c) => ({ m, c, at: c.updated })) : sideOf(m) === 'certs' ? [{ m, at: m.updated }] : []
  })
  const written = certs.filter((x) => x.c).length
  const latest = some(certs.sort((a, b) => b.at.localeCompare(a.at)))
  const lines = useToDo()
  const said = new Set(lines.map((x) => `${x.m.id}:${x.next.does}`))
  // a quote or an invoice that is not among the jobs is still something to go back to
  const any = index.length > 0

  const job = (m: ProjectMeta) => <JobLine key={m.id} m={m} f={f} said={said.has(`${m.id}:${nextStep(m, localToday())?.does}`)} />
  // the way to look for something is beside the first of them
  const first = builds.length ? SIDE.build : certs.length ? 'Certificates' : quoted.length ? SIDE.paper : 'Builds'
  const head = (title: string, n?: number, onAll?: () => void) => (
    <div className="today-head">
      <h2 className="grow">{title}</h2>
      {phone && title === first && (
        <button className="icon-btn" onClick={() => setUi({ explorer: true, findFocus: true })} data-tour="home-find" aria-label="Find a build, or anything in one" title="Find a build, or anything in one">
          <Search size={18} />
        </button>
      )}
      {onAll && (
        <button className="btn sm ghost" onClick={onAll} aria-label={`All ${n}: ${title}`}>
          All {n} <ChevronRight size={15} />
        </button>
      )}
    </div>
  )

  const begin = (
    <div className="begin">
      <button className="btn primary" onClick={() => setStart('job')} data-tour="new-job">
        <Plus size={17} /> New build
      </button>
      <button className="btn" onClick={() => setStart('work')} data-tour="home-job" title="Something to be done on one of your builds, shown scene by scene">
        <ClipboardPlus size={17} /> New job
      </button>
      <button className="btn" onClick={() => setStart('cert')} data-tour="cert-only" title="No drawing: just the certificate">
        <FileText size={17} /> Certificate
      </button>
      <button className="btn" onClick={() => setStart('quote')} data-tour="home-quote" title="A quote or an invoice, for a build or straight to a client">
        <ReceiptText size={17} /> Quote
      </button>
      <button className="btn" onClick={pick} title="Bring in a build, a backup, or certificates as PDFs or photos" data-tour="home-import">
        <Upload size={17} /> Bring in files
      </button>
    </div>
  )

  return (
    <div className="page">
      <div className="page-inner col gap16 home">
        <CompanyStrip phone ask={any} />
        {box}
        {!any && (
          <>
            <TodayList quiet lines={lines} />
            <First onStart={setStart} onFiles={pick} />
            <Spent />
          </>
        )}
        {any && (
          <>
            {begin}
            <div className="home-two">
              <div className="home-first">
                <TodayList lines={lines} />
                <Spent />
              </div>
              <div className="home-files">
                {builds.length > 0 && (
                  <section className="home-jobs" data-tour="home-jobs">
                    {head(SIDE.build, builds.length, () => showJobs(undefined, undefined, 'build'))}
                    <div className="col gap8">{going(builds).map(job)}</div>
                  </section>
                )}
                {certs.length > 0 && (
                  <section className="home-jobs" data-tour="home-certs">
                    {written ? head('Certificates', written, () => setUi({ screen: 'library', libView: 'certs', libKind: undefined })) : head('Certificates', certs.length, () => showJobs(undefined, undefined, 'certs'))}
                    <div className="col gap8">{latest.map(({ m, c }) => (c ? <CertRow key={`${m.id}:${c.id}`} m={m} c={c} onOpen={() => run(openCert(m.id, c.id))} /> : job(m)))}</div>
                  </section>
                )}
                {quoted.length > 0 && (
                  <section className="home-jobs">
                    {head(SIDE.paper, quoted.length, () => showJobs(undefined, undefined, 'paper'))}
                    <div className="col gap8">{going(quoted).map(job)}</div>
                  </section>
                )}
                {!mine.length && (
                  <section className="home-jobs">
                    {head('Builds')}
                    {archived ? (
                      <Nothing icon={<Archive size={18} />} text="Every build is in the archive." onClick={() => showJobs('away')} />
                    ) : (
                      <Nothing icon={<ReceiptText size={18} />} text="No builds yet, only what is under Documents." onClick={() => setUi({ screen: 'papers' })} />
                    )}
                  </section>
                )}
              </div>
            </div>
          </>
        )}
        {theirs.length > 0 && (
          <section className="col gap8">
            <h2>Other companies’ builds</h2>
            <p className="small muted">What you changed is still on its way to them. They go from here once it is there.</p>
            {theirs.map((m) => (
              <JobLine key={m.id} m={m} f={f} />
            ))}
          </section>
        )}
        {any && <KeepLines />}
        <claude-share />
      </div>

      {start && (
        <PopUp onGone={() => setStart(undefined)}>
          {start === 'job' ? <NewJob onClose={() => setStart(undefined)} /> : start === 'work' ? <JobOn onNew={() => setStart('job')} onClose={() => setStart(undefined)} /> : start === 'cert' ? <NewCertificate apart onClose={() => setStart(undefined)} /> : <NewPaper kind={start} onClose={() => setStart(undefined)} />}
        </PopUp>
      )}
    </div>
  )
}

const Nothing = ({ icon, text, onClick }: { icon: ReactNode; text: string; onClick: () => void }) => (
  <button className="today-money" onClick={onClick}>
    {icon}
    <span>{text}</span>
    <ChevronRight size={16} />
  </button>
)

const FIRST: { id: Start | 'demo'; title: string; short: string; say: string; icon: typeof House; tour: string }[] = [
  { id: 'job', title: 'Draw a build', short: 'Draw a build', say: 'Rooms, sockets, lights and cables. Then test it and certify it.', icon: House, tour: 'new-job' },
  { id: 'cert', title: 'Fill in a certificate', short: 'Certificate', say: 'EICR, EIC, minor works and more, with nothing to draw.', icon: FileText, tour: 'cert-only' },
  { id: 'quote', title: 'Write a quote', short: 'Quote', say: 'Or an invoice. For anybody, whether or not there is a build.', icon: ReceiptText, tour: 'home-quote' },
  { id: 'demo', title: 'Watch the demo', short: 'Demo', say: 'See how it is all done, and stop to have a go.', icon: CirclePlay, tour: 'demo' },
]

/** With nothing here yet: one row of ways to begin, and nothing about jobs that there are none of. */
function First({ onStart, onFiles }: { onStart: (s: Start) => void; onFiles: () => void }) {
  return (
    <div className="first">
      <h1>{'Build\u00a0it. Wire\u00a0it. Certify\u00a0it.'}</h1>
      <p className="muted">What would you like to do first?</p>
      <div className="first-row">
        {FIRST.map((x) => (
          <button key={x.id} className="card click first-pick" onClick={() => (x.id === 'demo' ? void openTourMenu() : onStart(x.id))} data-tour={x.tour}>
            <span className="proj-ico">
              <x.icon size={20} />
            </span>
            <b className="desk-only">{x.title}</b>
            <b className="phone-only">{x.short}</b>
            <span className="small muted desk-only">{x.say}</span>
          </button>
        ))}
      </div>
      <Examples>
        Have builds or certificates already?{' '}
        <button className="link" onClick={onFiles} data-tour="home-import">
          Bring in files
        </button>
        .{' '}
      </Examples>
    </div>
  )
}
