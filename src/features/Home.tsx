// The front page: what there is to do today, the jobs that are being worked on, and how to begin something. Everything
// else is a page of its own on the menu.

import { Archive, ChevronRight, CirclePlay, FileText, Folders, House, Plus, ReceiptText, Search, Upload } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { accountsOn } from '../account/config'
import { onTeam, useAccount } from '../account/state'
import { TeamCard } from '../account/TeamBits'
import { inOrder, isListed } from '../model/arrange'
import { isAway, isPinned } from '../model/filing'
import type { PaperKind } from '../model/papers'
import { localToday } from '../model/progress'
import { useStore } from '../model/store'
import { nextStep } from '../model/today'
import { offerDemos, openTourMenu } from '../tour/state'
import { CompanyStrip } from '../ui/Company'
import { useIsPhone } from '../ui/kit'
import { twice } from '../ui/lazy'
import '../ui/arrange.css'
import { JobLine } from './JobLine'
import { showJobs, useFiling } from './jobs'
import { Examples, NewJob } from './NewJob'
import { KeepLines, useImport } from './OnThisDevice'
import { NewPaper } from './Papers'
import { TodayList, useToDo } from './Today'

const NewCertificate = lazy(() => twice(() => import('../certs/NewCert')))

type Start = 'job' | 'cert' | PaperKind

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
  useEffect(() => {
    if (known && !useStore.getState().settings.welcomed) void offerDemos()
  }, [known])

  const team = useAccount((s) => onTeam(s.me))
  const mine = index.filter((m) => isListed(m, f))
  const archived = index.some((m) => !m.from && isAway(f, m.id))
  // another company's, still on its way back to them
  const theirs = index.filter((m) => m.from)
  // the pinned ones, and then the ones worked on last. A job that has been paid for is over
  const ordered = inOrder(mine, 'worked', f)
  const going = ordered.filter((m) => m.status !== 'paid' || isPinned(f, m.id))
  const list = going.length ? going : ordered
  const room = phone ? 4 : 6
  // one over is no reason to send anybody to another page for it
  const shown = list.length <= room + 1 ? list : list.slice(0, room)
  const lines = useToDo()
  const said = new Set(lines.map((x) => `${x.m.id}:${x.next.does}`))
  // a quote or an invoice that is not among the jobs is still something to go back to
  const any = index.length > 0

  const begin = (
    <div className="begin">
      <button className="btn primary" onClick={() => setStart('job')} data-tour="new-job">
        <Plus size={17} /> New job
      </button>
      <button className="btn" onClick={() => setStart('cert')} data-tour="cert-only" title="No drawing: just the certificate">
        <FileText size={17} /> Certificate
      </button>
      <button className="btn" onClick={() => setStart('quote')} data-tour="home-quote" title="A quote or an invoice, for a job or straight to a client">
        <ReceiptText size={17} /> Quote
      </button>
      <button className="btn" onClick={pick} title="Bring in a job, a backup, or certificates as PDFs or photos" data-tour="home-import">
        <Upload size={17} /> Bring in files
      </button>
    </div>
  )

  return (
    <div className="page">
      <div className="page-inner col gap16 home">
        <CompanyStrip phone ask={any} />
        {box}
        {team && <TeamCard />}
        {!any && (
          <>
            <TodayList quiet lines={lines} />
            <First onStart={setStart} onFiles={pick} />
          </>
        )}
        {any && (
          <>
            {begin}
            <div className="home-two">
              <TodayList lines={lines} />
              <section className="home-jobs" data-tour="home-jobs">
                <div className="today-head">
                  <h2 className="grow">Jobs</h2>
                  {phone && (
                    <button className="icon-btn" onClick={() => setUi({ explorer: true, findFocus: true })} data-tour="home-find" aria-label="Find a job, or anything in one" title="Find a job, or anything in one">
                      <Search size={18} />
                    </button>
                  )}
                  {mine.length > 0 && (
                    <button className="btn sm ghost" onClick={() => showJobs()}>
                      All {mine.length} <ChevronRight size={15} />
                    </button>
                  )}
                </div>
                <div className="col gap8">
                  {shown.map((m) => (
                    <JobLine key={m.id} m={m} f={f} said={said.has(`${m.id}:${nextStep(m, localToday())?.does}`)} />
                  ))}
                </div>
                {!mine.length &&
                  (archived ? (
                    <Nothing icon={<Archive size={18} />} text="Every job is in the archive." onClick={() => showJobs('away')} />
                  ) : (
                    <Nothing icon={<Folders size={18} />} text="No jobs yet, only what is under Quotes." onClick={() => setUi({ screen: 'papers' })} />
                  ))}
              </section>
            </div>
          </>
        )}
        {theirs.length > 0 && (
          <section className="col gap8">
            <h2>Other companies’ jobs</h2>
            <p className="small muted">What you changed is still on its way to them. They go from here once it is there.</p>
            {theirs.map((m) => (
              <JobLine key={m.id} m={m} f={f} />
            ))}
          </section>
        )}
        {any && <KeepLines />}
        <claude-share />
      </div>

      {start === 'job' && <NewJob onClose={() => setStart(undefined)} />}
      {start === 'cert' && (
        <Suspense>
          <NewCertificate apart onClose={() => setStart(undefined)} />
        </Suspense>
      )}
      {(start === 'quote' || start === 'invoice') && <NewPaper kind={start} onClose={() => setStart(undefined)} />}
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
  { id: 'job', title: 'Draw a job', short: 'Draw a job', say: 'Rooms, sockets, lights and cables. Then test it and certify it.', icon: House, tour: 'new-job' },
  { id: 'cert', title: 'Fill in a certificate', short: 'Certificate', say: 'EICR, EIC, minor works and more, with nothing to draw.', icon: FileText, tour: 'cert-only' },
  { id: 'quote', title: 'Write a quote', short: 'Quote', say: 'Or an invoice. For anybody, whether or not there is a job.', icon: ReceiptText, tour: 'home-quote' },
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
        Have jobs or certificates already?{' '}
        <button className="link" onClick={onFiles} data-tour="home-import">
          Bring in your files
        </button>
        .{' '}
      </Examples>
    </div>
  )
}
