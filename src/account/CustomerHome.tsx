import { CalendarClock, CalendarPlus, CirclePlay, Footprints, FileText, HandHelping, House as HouseIcon, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Spent } from '../ai/Spent'
import { dueState, runsFrom } from '../certs/due'
import { nextWord } from '../certs/names'
import { kindOfForm, lineShort, SIDE, sideOf } from '../certs/kinds'
import { inOneLine } from '../model/address'
import { hasWords } from '../model/arrange'
import { byName } from '../model/filing'
import { today } from '../model/ops'
import { useStore } from '../model/store'
import type { CertLine, ID, ProjectMeta } from '../model/types'
import { OnThisDevice } from '../features/OnThisDevice'
import { keep, kept, useKept } from '../platform/kept'
import { openTour } from '../tour/state'
import { FindBox, Pick, Some } from '../ui/Arrange'
import { JobIcon, KindMark } from '../ui/Kind'
import { Empty, fmtDate } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { Choose, OtherDays, useWho } from './DaySheets'
import { YourElectrician } from './Electrician'
import MyPapers from './MyPapers'
import { propose } from './proposing'
import { inForce, testedSince, usePack } from './packs'
import { askFor, inOrder, KIND, lookForRequests, type Request, stands, useRequests } from './requests'
import { useAccount } from './state'
import { useTested } from './tested'

/** The first page a customer sees: what is waiting for them, their own buildings, and who looks after them. Nothing to do with running a business. */
export default function CustomerHome() {
  const index = useStore((s) => s.index)
  const me = useAccount((s) => s.me)
  const synced = useAccount((s) => s.synced)
  const [typed, setTyped] = useState('')
  const [order, setOrder] = useKept<'new' | 'name'>('builds-order', 'new', ['new', 'name'])
  const shown = index.filter((m) => hasWords(typed, `${m.name} ${m.siteAddress} ${m.postcode ?? ''} ${m.sharedBy ?? ''}`)).sort((a, b) => (order === 'name' ? byName(a.name, b.name) : (b.sharedAt ?? '').localeCompare(a.sharedAt ?? '')))
  const first = me?.name.trim().split(' ')[0]
  // somewhere to look round is one thing, and certificates by themselves are another
  const builds = index.filter((m) => sideOf(m) === 'build').length
  const pack = usePack()
  const since = useMemo(() => testedSince(pack, index.map(inForce)), [index, pack])
  // the certificates of the place say it as well
  useEffect(() => useTested.setState(since, true), [since])
  const cards = (rows: ProjectMeta[]) => (
    <Some rows={rows} every={`${order}:${typed}`}>
      {(some) => (
        <div className="grid cards">
          {some.map((m) => (
            <Build key={m.id} m={m} since={since} />
          ))}
        </div>
      )}
    </Some>
  )
  return (
    <div className="page">
      <div className="page-inner col gap16" style={{ maxWidth: 900 }}>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <h1 className="grow" style={{ fontSize: 22 }}>
            {first ? `Hello ${first}` : 'Hello'}
          </h1>
          <button className="btn primary" onClick={() => askFor()} data-tour="ask-job">
            <CalendarPlus size={16} /> Request a job
          </button>
        </div>
        <HowItWorks />
        <DaysToChoose />
        <MyPapers only="waiting" />
        <Asked />
        <Spent />
        <div className="col gap12" data-tour="builds">
          {(builds || !index.length) && <h2>{builds === 1 ? 'Your build' : 'Your builds'}</h2>}
          {!index.length && <Empty icon={<HouseIcon size={28} />} title={synced ? 'Nothing here yet' : 'Fetching your builds…'} text={synced ? `Your electrician has to share it with ${me?.email}. It will show here as soon as they do.` : undefined} />}
          {index.length > 4 && (
            <div className="arr wide">
              <FindBox value={typed} onChange={setTyped} placeholder="An address, a postcode, a name…" label="Search your builds" />
              <Pick
                label="Order"
                value={order}
                onChange={setOrder}
                options={[
                  { value: 'new', label: 'Newest first' },
                  { value: 'name', label: 'Name, A to Z' },
                ]}
              />
            </div>
          )}
          {index.length > 0 && !shown.length && <p className="small muted">Nothing matches that.</p>}
          {cards(shown.filter((m) => sideOf(m) === 'build'))}
        </div>
        {builds < index.length && (
          <div className="col gap12" data-tour="only-certs">
            <h2>{builds ? SIDE.certs : 'Your certificates'}</h2>
            {cards(shown.filter((m) => sideOf(m) !== 'build'))}
          </div>
        )}
        <YourElectrician />
        <MyPapers only="rest" />
        <OnThisDevice look />
        <p className="small muted">
          Not sure how something works?{' '}
          <button className="link" onClick={() => void openTour('customer')}>
            Watch the demo
          </button>
          , with somebody else’s house in it.
        </p>
      </div>
    </div>
  )
}

/** For the first time somebody is here: until they have watched it, or put it away. */
function HowItWorks() {
  const known = useAccount((s) => !!s.synced)
  const seen = useStore((s) => s.settings.welcomed)
  if (!known || seen) return null
  return (
    <div className="card who-line" data-tour="how-it-works">
      <span className="proj-ico">
        <CirclePlay size={19} />
      </span>
      <div className="grow">
        <div className="bold">New to this?</div>
        <div className="small muted">See how to look round, find your certificates and ask for work. It takes three minutes.</div>
      </div>
      <button className="btn primary" onClick={() => void openTour('customer')}>
        Show me
      </button>
      <button className="icon-btn" aria-label="No thanks" title="No thanks" onClick={() => useStore.getState().setSettings((s) => void (s.welcomed = true))}>
        <X size={18} />
      </button>
    </div>
  )
}

/** Days that somebody can come on, for them to tap one there and then. */
function DaysToChoose() {
  const list = useRequests((s) => s.list)
  const choose = list ? inOrder(list).choose : []
  if (!choose.length) return null
  return (
    <div className="col gap12">
      <h2>Choose a day</h2>
      {choose.map((r) => (
        <OneToChoose key={r.id} r={r} />
      ))}
    </div>
  )
}
function OneToChoose({ r }: { r: Request }) {
  const by = useWho(r)
  const [other, setOther] = useState(false)
  return (
    <div className="card who">
      <div>
        <div className="bold two-lines">{r.title}</div>
        <div className="tiny muted two-lines">{[KIND[r.kind], r.job_name].filter(Boolean).join(' · ')}</div>
      </div>
      <Choose r={r} by={by} onOther={() => setOther(true)} />
      {other && <OtherDays r={r} by={by} onClose={() => setOther(false)} />}
    </div>
  )
}

/** The rest of what they have asked for that is not over with yet, a line each. All of it is on its own page. */
function Asked() {
  const list = useRequests((s) => s.list)
  const synced = useAccount((s) => s.synced)
  useEffect(() => void lookForRequests(), [synced])
  if (!list) return null
  const { answer, coming, over } = inOrder(list)
  const open = [...over.filter((r) => r.status === 'draft'), ...answer, ...coming]
  if (!open.length) return null
  const now = today()
  return (
    <div className="col gap12" data-tour="asked">
      <h2>What you have asked for</h2>
      <div className="pick-list">
        <Some rows={open} first={4}>
          {(rows) =>
            rows.map((r) => {
              const [tone, words] = stands(r, false, now)
              return (
                <button key={r.id} className="who-row" onClick={() => useStore.getState().setUi({ screen: 'requests' })}>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="bold two-lines">{r.title}</span>
                    <span className="tiny muted two-lines">{[KIND[r.kind], r.job_name].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className={`chip ${tone}`}>{words}</span>
                </button>
              )
            })
          }
        </Some>
      </div>
    </div>
  )
}

const RESULT: Record<NonNullable<CertLine['result']>, [string, string]> = { ok: ['ok', 'Satisfactory'], warn: ['warn', 'Some work left to do'], bad: ['bad', 'Work needed'] }

/** Newer than when it was last opened on this device: `New` where it never has been. */
function news(m: ProjectMeta): string | undefined {
  const at = kept<string>(`looked:${m.id}`)
  if (at) return (m.sharedAt ?? '') > at ? 'Updated' : undefined
  // on a second phone, one they have had for years is not new to them
  return Date.now() - Date.parse(m.sharedAt ?? '') < 30 * 86400000 ? 'New' : undefined
}

function Build({ m, since }: { m: ProjectMeta; /** What has been tested since, and when the next is due. */ since: Record<ID, string> }) {
  const now = today()
  const certs = inForce(m)
  const last = certs.filter((c) => c.issued).sort((a, b) => b.issued!.localeCompare(a.issued!))[0]
  const next = certs.flatMap((c) => (c.due ? [{ ...c, due: since[c.id] ?? c.due }] : [])).sort((a, b) => a.due.localeCompare(b.due))[0]
  const when = dueState(next?.due, now, next && runsFrom(next))
  const fresh = news(m)
  // most are called after where they are, which is said once
  const at = inOneLine(m.siteAddress, m.postcode)
  const where = at.toLowerCase().startsWith(`${m.name.trim().toLowerCase()}, `) ? at.slice(m.name.trim().length + 2) : at
  const open = (tab: 'model' | 'certs') =>
    tryTo(async () => {
      const { openProject, setUi, setLayers } = useStore.getState()
      await openProject(m.id)
      keep(`looked:${m.id}`, m.sharedAt ?? '')
      if (tab === 'certs' || m.only) return setUi({ tab: 'certs' })
      // straight in at the front door, on foot, with the wiring left out until it is asked for
      setLayers({ plain: true })
      setUi({ tab: 'model', mode: 'walk', round: true })
    })
  const n = m.counts
  return (
    <div className="card who" data-build={m.id}>
      <div className="who-line">
        <JobIcon m={m} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold two-lines" style={{ fontSize: 15 }}>
            {m.name}
          </div>
          <div className="small muted two-lines">{where || `From ${m.sharedBy}`}</div>
        </div>
        {fresh && <span className="chip accent">{fresh}</span>}
      </div>
      {last && (
        <div className="row small" style={{ gap: 8 }}>
          <KindMark kind={kindOfForm(last.formId)} />
          <span className="grow">
            {lineShort(last)}, {fmtDate(last.issued)}
          </span>
          {/* one for new work has no result: it is what was put in, not what was found */}
          {last.result && <span className={`chip ${RESULT[last.result][0]}`}>{RESULT[last.result][1]}</span>}
        </div>
      )}
      {next && (
        <div className="row small" style={{ gap: 8 }}>
          <CalendarClock size={16} color="var(--muted)" style={{ flex: 'none' }} />
          <span className={`grow ${when === 'overdue' ? 'due-late' : ''}`}>
            Next {nextWord(next.formId)} {when === 'overdue' ? 'was due' : 'due'} {fmtDate(next.due)}{since[next.id] && '. The new report has not been shared with you yet'}
          </span>
          {(when === 'overdue' || when === 'soon') && (
            <button className="btn sm" onClick={() => askFor({ kind: 'test', copy: m.id, title: `The next ${nextWord(next.formId)}, due ${fmtDate(next.due)}` })}>
              {nextWord(next.formId) === 'service' ? 'Ask for a service' : 'Ask for a test'}
            </button>
          )}
        </div>
      )}
      <div className="tiny muted">
        {[!m.only && n.circuits && `${n.circuits} circuit${n.circuits === 1 ? '' : 's'}`, !m.only && n.points && `${n.points} point${n.points === 1 ? '' : 's'}`, n.certificates && `${n.certificates} certificate${n.certificates === 1 ? '' : 's'}`].filter(Boolean).join(', ')}
        {n.circuits + n.points + n.certificates > 0 ? '. ' : ''}From {m.sharedBy}, {fmtDate(m.sharedAt)}.
      </div>
      <div className="acts build-acts">
        {!m.only && (
          <button className="btn primary" onClick={() => void open('model')} data-tour="look-round">
            <Footprints size={16} /> Look round
          </button>
        )}
        {!m.only && (
          <button className="btn" onClick={() => void tryTo(() => propose(m.id))} title="Show where you would like a socket, a light, or anything else" data-tour="propose-work">
            <HandHelping size={16} /> Propose work
          </button>
        )}
        {(m.only || n.certificates > 0) && (
          <button className="btn" onClick={() => void open('certs')} data-tour="their-certs">
            <FileText size={16} /> Certificates
          </button>
        )}
      </div>
    </div>
  )
}
