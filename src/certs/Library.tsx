// The register: every certificate in every job on this device, in a drawer for
// each kind, to find one again and to see what falls due for its next
// inspection. It is listed by what is kept with the list of jobs: a job is read
// only for what that does not hold, once somebody asks for it.

import { CalendarPlus, ChevronLeft, FileText, Plus, Table2, Upload } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { openCert, run } from '../features/jobs'
import { downloadText } from '../model/actions'
import { hasWords, monthOf, underHeadings, whenOf, type Heading } from '../model/arrange'
import { buildOf } from '../model/backup'
import { byName, filingOf, folderOf, isAway, pathName } from '../model/filing'
import { withJob } from '../model/job'
import { today } from '../model/ops'
import { migrate, useStore } from '../model/store'
import { doneSince } from '../model/today'
import type { Certificate, CertLine, Filing, ID, Project, ProjectMeta } from '../model/types'
import { useKept } from '../platform/kept'
import { Chips, FindBox, Heads, Pick, Some, Under } from '../ui/Arrange'
import { KindMark } from '../ui/Kind'
import { Empty, Seg, useIsPhone } from '../ui/kit'
import { useImport } from '../features/OnThisDevice'
import { lookAtPdf, toCalendar } from './actions'
import { CertRow } from './CertRow'
import './certs.css'
import { CERT_KINDS, certKind, kindAt, kindOfForm, saysAll, type CertKind } from './kinds'
import { certLines } from './lines'
import { convertAll, convertBack, wasTried } from './convert'
import { EASYCERT } from './easycert'
import { pickId, pickName } from './forms'
import NewCertificate, { type Asked } from './NewCert'
import { picksIn } from './picking'
import { listed, numberedTwice, registerCsv, registerRow, statusLabel, type Listed, type RegisterRow } from './register'
import { TemplateEditor, TemplateList } from './Templates'
import { CompanyStrip } from '../ui/Company'

type Sort = 'edited' | 'issued' | 'due' | 'number' | 'client'
const SORT: { value: Sort; label: string }[] = [
  { value: 'edited', label: 'Last edited' },
  { value: 'issued', label: 'Last issued' },
  { value: 'due', label: 'Next due' },
  { value: 'number', label: 'Number' },
  { value: 'client', label: 'Client, A to Z' },
]
type By = 'type' | 'when' | 'client' | 'job' | 'folder' | 'status' | 'due' | 'none'
const BY: { value: By; label: string }[] = [
  { value: 'type', label: 'Type' },
  { value: 'when', label: 'Date' },
  { value: 'client', label: 'Client' },
  { value: 'job', label: 'Build' },
  { value: 'folder', label: 'Folder' },
  { value: 'status', label: 'Status' },
  { value: 'due', label: 'Next due' },
  { value: 'none', label: 'One long list' },
]
const values = <T extends string>(x: readonly { value: T }[]) => x.map((o) => o.value)
type Show = 'all' | 'overdue' | 'soon' | 'notify' | 'twice' | 'old' | 'in' | Certificate['status']

const clientOf = (r: Listed) => r.c.client || r.m.clientName.trim()
const STATUS = ['Draft', 'Complete', 'Issued', 'Imported', 'Superseded']

/** `kind`: the drawer that is open. Inside it a type is the form itself. */
function headingOf(r: Listed, by: Exclude<By, 'none'>, f: Filing, kind?: CertKind): Heading {
  if (by === 'when') return whenOf(r.c.issued || r.c.updated)
  if (by === 'client') return clientOf(r) ? { label: clientOf(r) } : { label: 'No client on it', at: 1 }
  if (by === 'job') return { label: r.m.name || 'No name', key: r.m.id }
  if (by === 'type') return kind ? { label: pickName(r.form) } : { label: certKind(kindOfForm(r.c.formId)).name, key: kindOfForm(r.c.formId), at: kindAt(kindOfForm(r.c.formId)) }
  if (by === 'status') return { label: statusLabel(r.c), at: STATUS.indexOf(statusLabel(r.c)) }
  if (by === 'due') return r.state === 'overdue' ? { label: 'Overdue', at: -1 } : monthOf(r.c.status === 'issued' ? r.c.due : undefined, true, 'Nothing due')
  const at = folderOf(f, r.m.id)
  return at ? { label: pathName(f, at) } : isAway(f, r.m.id) ? { label: 'Builds in the archive', at: 2 } : { label: 'Builds that are not in a folder', at: 1 }
}

/** Certificates and templates, for every job on the device. */
export function LibraryScreen() {
  const view = useStore((s) => s.ui.libView ?? 'certs')
  const editing = useStore((s) => (s.settings.templates?.some((t) => t.id === s.ui.templateId) ? s.ui.templateId : undefined))
  const [starting, setStarting] = useState<Asked>()
  const phone = useIsPhone()
  const use = (template: Asked['template']) => setStarting({ template })
  const nav = (
    <Seg
      value={view}
      onChange={(libView) => useStore.getState().setUi({ libView })}
      options={[
        { value: 'certs', label: 'Certificates' },
        { value: 'templates', label: 'Templates' },
      ]}
    />
  )
  return (
    <>
      {editing ? (
        <TemplateEditor key={editing} id={editing} onUse={use} />
      ) : view === 'templates' ? (
        <>
          <div className="topbar cx-top">
            <div className="title ellipsis">Certificate templates</div>
            {!phone && nav}
            <span className="grow" />
          </div>
          <div className="page cx-root">
            <div className="page-inner col gap12">
              {phone && nav}
              <TemplateList onUse={use} />
            </div>
          </div>
        </>
      ) : (
        <Register nav={nav} phone={phone} onNew={setStarting} />
      )}
      {starting && <NewCertificate apart start={starting} onClose={() => setStarting(undefined)} />}
    </>
  )
}

const readJob = async (id: ID): Promise<Project | undefined> => {
  const [p] = await Promise.all([buildOf(id), withJob()])
  return p && migrate(p)
}
/** These certificates with their jobs, for what has all of it: a spreadsheet, or the calendar. */
async function whole(list: readonly Listed[]): Promise<RegisterRow[]> {
  const jobs = new Map(await Promise.all([...new Set(list.map((r) => r.m.id))].map(async (id) => [id, await readJob(id)] as const)))
  const day = today()
  return list.flatMap((r) => {
    const p = jobs.get(r.m.id)
    const c = p?.certificates.find((x) => x.id === r.c.id)
    return (p && c && registerRow(p, c, day)) || []
  })
}

/** The certificates of every job. One whose line in the list of jobs is from before they were kept there is read for them. */
function useListed(): Listed[] | undefined {
  const index = useStore((s) => s.index)
  // the open one may have changes that are not saved yet
  const open = useStore((s) => s.own ?? s.project)
  // those on an example are made up. Its line in the list has none, and so there are none of it here while it is the one that is open
  const now = useMemo(() => (open && !open.example ? certLines(open) : undefined), [open])
  const [read, setRead] = useState<Record<string, CertLine[]>>({})
  const key = (m: ProjectMeta) => `${m.id}@${m.updated}`
  const without = useMemo(() => index.filter((m) => !m.certs || m.certs.some((c) => c.file && c.by === undefined)), [index])
  useEffect(() => {
    let live = true
    const left = without.filter((m) => !read[key(m)])
    if (left.length) void Promise.all(left.map(async (m) => [key(m), await readJob(m.id).then((p) => (p ? certLines(p) : (m.certs ?? []))).catch(() => m.certs ?? [])] as const)).then((got) => live && setRead((r) => ({ ...r, ...Object.fromEntries(got) })))
    return () => {
      live = false
    }
  }, [without, read])
  return useMemo(() => {
    const day = today()
    const all = index.map((m) => ({ ...m, certs: open?.id === m.id && now ? now : (read[key(m)] ?? m.certs ?? []) }))
    // what another job has done since is due no more
    const done = doneSince(all)
    const out = all.flatMap((m, i) => listed(index[i], m.certs.map((c) => (done.has(c.id) ? { ...c, due: undefined } : c)), day))
    return out.length || without.every((m) => read[key(m)]) ? out : undefined
  }, [index, open?.id, now, read, without])
}

/** How many of the ones worked on last are under the drawers. */
const LATELY = 6

/** Another of what is in a drawer: which of them, or that one where there is only the one. */
function another(kind?: CertKind): Asked {
  if (!kind || kind === 'other') return {}
  const of = picksIn(`drawer-${kind}`)
  return of.length === 1 ? { formId: pickId(of[0]) } : { page: `drawer-${kind}` }
}

function Register({ nav, phone, onNew }: { nav: ReactNode; phone: boolean; onNew: (what: Asked) => void }) {
  const entries = useListed()
  const kind = useStore((s) => s.ui.libKind)
  const { setUi } = useStore.getState()
  const [q, setQ] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [sort, setSort] = useKept<Sort>('certs-order', 'edited', values(SORT))
  const [by, setBy] = useKept<By>('certs-shown', 'type', values(BY))
  const f = useStore((s) => filingOf(s.settings))
  const { pick, box } = useImport()
  const open = (libKind?: CertKind) => {
    setUi({ libKind })
    setShow('all')
  }

  const twice = useMemo(() => numberedTwice(entries ?? []), [entries])
  const is = (r: Listed, v: Show): boolean => {
    if (v === 'all') return true
    if (v === 'overdue' || v === 'soon') return r.state === v
    if (v === 'notify') return !!r.c.notify
    if (v === 'twice') return twice.has(r.c.id)
    if (v === 'old') return !!r.c.old
    if (v === 'in') return !!r.c.file
    if (v === 'issued' && r.c.file) return false
    return r.c.status === v && !r.c.old
  }
  // what was looked for, in the drawer that is open: the figure on each of the chips is out of these
  const found = useMemo(
    () => (entries ?? []).filter((r) => (!kind || kindOfForm(r.c.formId) === kind) && hasWords(q, `${r.no} ${r.form.title} ${pickName(r.form)} ${r.m.name} ${r.m.ref} ${r.m.siteAddress} ${r.m.postcode ?? ''} ${r.m.clientName} ${r.c.client ?? ''} ${r.c.address ?? ''} ${r.c.by ?? ''} ${pathName(f, folderOf(f, r.m.id))}`)),
    [entries, q, kind, f],
  )
  const list = useMemo(() => {
    const hits = found.filter((r) => is(r, show))
    const by: Record<Sort, (a: Listed, b: Listed) => number> = {
      edited: (a, b) => b.c.updated.localeCompare(a.c.updated),
      // one not issued yet goes to the end
      issued: (a, b) => (b.c.issued ?? '').localeCompare(a.c.issued ?? '') || b.c.updated.localeCompare(a.c.updated),
      // what is due first comes first; anything with no date goes to the end
      due: (a, b) => (a.c.due ?? '9999').localeCompare(b.c.due ?? '9999'),
      number: (a, b) => byName(a.no, b.no),
      client: (a, b) => byName(clientOf(a) || a.m.name, clientOf(b) || b.m.name) || b.c.updated.localeCompare(a.c.updated),
    }
    return hits.sort(by[sort])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found, show, sort, twice])

  const looking = !!q.trim()
  // the drawers themselves, until one of them is opened or something is asked for
  const drawers = by === 'type' && !kind && !looking && show === 'all'
  // one drawer may hold several forms, such as a fire alarm put in and the same one serviced
  const several = useMemo(() => !!kind && new Set((entries ?? []).flatMap((r) => (kindOfForm(r.c.formId) === kind ? [pickName(r.form)] : []))).size > 1, [entries, kind])
  const flat = by === 'none' || looking || (by === 'type' && !!kind && !several)
  const groups = useMemo(() => (flat || drawers ? undefined : underHeadings(list, (r) => headingOf(r, by as Exclude<By, 'none'>, f, kind))), [flat, drawers, list, by, f, kind])
  /** What the page or the heading says already is not said again on each line. */
  const said = (r: Listed) => (kind && several && groups && by === 'type' ? 'cut' : (!!kind || (!!groups && by === 'type')) && saysAll(r.c.formId) ? 'kind' : undefined)
  const count = (v: Show) => found.filter((r) => is(r, v)).length

  // back from it is back to this list, not to the certificates of the job it is on
  const go = (r: Listed) => run(openCert(r.m.id, r.c.id))
  const pdf = async (r: Listed) => {
    const [row] = await whole([r])
    if (row) await lookAtPdf(row.c, row.p)
  }
  const lines = (rows: readonly Listed[]) => (
    <Some rows={rows} every={`${by}:${sort}:${show}:${kind}:${q}`}>
      {(some) => (
        <div className="col gap8">
          {some.map((r) => (
            <CertRow key={`${r.m.id}:${r.c.id}`} m={r.m} c={r.c} said={said(r)} twice={is(r, 'twice')} onOpen={() => go(r)} onPdf={() => run(pdf(r))} />
          ))}
        </div>
      )}
    </Some>
  )
  // with one kind of form in it, the drawer is a list and nothing more
  const ways = kind && !several ? BY.filter((x) => x.value !== 'none').map((x) => (x.value === 'type' ? { ...x, label: 'One long list' } : x)) : BY

  // in the bar where there is room for them, and under it on a phone
  const others = (
    <>
      {list.some((r) => r.c.due && r.c.status === 'issued') && (
        <button className="btn" title="Put the next inspections in this list in a calendar" aria-label="Put the next inspections in this list in a calendar" onClick={() => run(whole(list.filter((r) => r.c.due)).then((rows) => toCalendar(rows, 'next-inspections')))}>
          <CalendarPlus size={16} /> <span className="cx-word">Calendar</span>
        </button>
      )}
      {!!list.length && (
        <button className="btn" title="Save this list as a spreadsheet" aria-label="Save this list as a spreadsheet" onClick={() => run(whole(list).then((rows) => downloadText(registerCsv(rows), `certificate-register-${today()}.csv`, 'text/csv')))}>
          <Table2 size={16} /> <span className="cx-word">Spreadsheet</span>
        </button>
      )}
      <button className="btn" title="Import certificates: PDFs, or photos of paper ones" aria-label="Import certificates" onClick={pick} data-tour="lib-import">
        <Upload size={16} /> <span className="cx-word">Import</span>
      </button>
    </>
  )
  /** The ones that came in as PDFs, turned into certificates where that can be done. */
  const pdfs = show === 'in' ? list.filter((r) => r.c.file && !wasTried(r.c.id) && !r.m.sharedBy && !r.m.from) : []
  const [turning, setTurning] = useState('')
  const convert = async () => {
    setTurning('Reading them…')
    const got = await convertAll([...new Set(pdfs.map((r) => r.m.id))], (n, of) => setTurning(`Reading ${n} of ${of}…`)).finally(() => setTurning(''))
    const [n, { toast, toastWith }] = [got.done.length, useStore.getState()]
    const look = got.look ? ` ${n === 1 ? 'It has' : got.look === 1 ? 'One of them has' : `${got.look} of them have`} something to look at: it is said at the top of ${n === 1 || got.look === 1 ? 'it' : 'each'}.` : ''
    const rest = `${look}${got.left ? ` ${got.left} ${got.left === 1 ? 'stays a PDF, as it was' : 'stay PDFs, as they were'} not made in ${EASYCERT}, or could not be read.` : ''}`
    if (!n) return toast(`Nothing was converted.${rest}`, 7000)
    setShow('all')
    toastWith(`${n === 1 ? 'One is' : `${n} are`} your own certificate${n === 1 ? '' : 's'} now.${rest}`, { label: 'Undo', run: () => void convertBack(got).then(() => useStore.getState().toast('Back to PDFs')) })
  }
  const search = <FindBox value={q} onChange={setQ} placeholder={kind ? 'Search in here' : 'Number, client, address, build…'} label={kind ? `Search ${certKind(kind).name}` : 'Search certificates'} />

  return (
    <>
      <div className="topbar cx-top">
        {kind && (
          <button className="icon-btn" onClick={() => open()} aria-label="Back to every kind of certificate">
            <ChevronLeft size={20} />
          </button>
        )}
        {kind ? (
          <div className="title ellipsis drawer-title">
            <KindMark kind={kind} size={19} /> <span className="ellipsis">{certKind(kind).name}</span>
          </div>
        ) : (
          <div className="title ellipsis desk-only">Certificates</div>
        )}
        {!phone && !kind && nav}
        {(!phone || !kind) && search}
        <span className={kind ? 'grow' : 'desk-only'} style={{ flex: 1 }} />
        {!phone && others}
        {box}
        <button className="btn primary" onClick={() => onNew(another(kind))} title="New certificate" aria-label="New certificate" data-tour="lib-new">
          <Plus size={16} /> <span className="desk-only cx-word">New certificate</span>
        </button>
      </div>
      {/* each drawer starts at the top of what is in it */}
      <div className="page cx-root" key={kind ?? 'all'}>
        <div className="page-inner col gap12">
          {phone && (
            <div className="cx-acts">
              {kind ? search : nav}
              {others}
            </div>
          )}
          {!kind && <CompanyStrip ask />}
          {!entries ? (
            <div className="muted">Loading…</div>
          ) : entries.length === 0 ? (
            <div className="card">
              <Empty icon={<FileText size={26} />} title="No certificates stored yet" text="Every certificate you write in any build is kept here, so you can find it by number, client or address and open or download it again. You do not need to draw anything to write one.">
                <div className="row wrap" style={{ gap: 8, justifyContent: 'center' }}>
                  <button className="btn primary" onClick={() => onNew({})}>
                    New certificate
                  </button>
                  <button className="btn" onClick={pick}>
                    <Upload size={16} /> Import some: PDFs or photos
                  </button>
                </div>
              </Empty>
            </div>
          ) : (
            <>
              <Chips<Show>
                label="Which certificates to show"
                value={show}
                onChange={setShow}
                all={(
                  [
                    ['all', 'All'],
                    ['overdue', 'Overdue'],
                    ['soon', 'Due soon'],
                    ['notify', 'To notify'],
                    ['twice', 'Number used twice'],
                    ['draft', 'Draft'],
                    ['complete', 'Complete'],
                    ['issued', 'Issued'],
                    ['in', 'Imported'],
                    ['old', 'Superseded'],
                  ] as [Show, string][]
                ).map(([id, label]) => ({ id, label, n: count(id) }))}
              />
              <div className="arr" data-tour="lib-arrange">
                <Pick label="Show by" value={ways.some((x) => x.value === by) ? by : 'type'} onChange={setBy} options={ways} />
                <Pick label="Order" value={sort} onChange={setSort} options={SORT} />
              </div>
              {pdfs.length > 0 && (
                <div className="cx-banner" style={{ marginTop: 0 }}>
                  <div className="cx-grow">Those made in {EASYCERT} can become your own certificates, with everything that is on them. The originals are kept.</div>
                  <button type="button" className="btn sm" disabled={!!turning} onClick={() => run(convert())}>
                    {turning || 'Convert them'}
                  </button>
                </div>
              )}
              {show === 'twice' && <p className="small muted">These numbers are on more than one certificate. Give a draft the next free number from inside it. One already issued keeps its number: amend it if it has to be told apart.</p>}
              {show === 'notify' && <p className="small muted">Issued work marked as notifiable, with no date yet for telling building control. Open one to put the date in.</p>}
              {drawers && (
                <>
                  <div className="folders drawers" data-tour="lib-drawers">
                    {CERT_KINDS.map((k) => ({ k, rows: found.filter((r) => kindOfForm(r.c.formId) === k.id) })).map(
                      ({ k, rows }) =>
                        rows.length > 0 && (
                          <div key={k.id} className={`folder fk fk-${k.id}`}>
                            <button className="folder-main" onClick={() => open(k.id)}>
                              <KindMark kind={k.id} size={22} />
                              <span className="drawer-words">
                                <span className="folder-name">{k.name}</span>
                                <Waiting rows={rows} say={k.say} />
                              </span>
                              <span className="under-n">{rows.length}</span>
                            </button>
                          </div>
                        ),
                    )}
                  </div>
                  <Under label={list.length > LATELY + 1 ? SORTED[sort] : 'All of them'} n={list.length > LATELY + 1 ? undefined : list.length}>
                    {lines(list.slice(0, list.length > LATELY + 1 ? LATELY : undefined))}
                  </Under>
                </>
              )}
              {groups && (
                <Heads groups={groups} every={`${by}:${show}:${kind}`}>
                  {(g, folded) => (
                    <Under key={`${by}:${g.key}`} label={g.label} n={g.rows.length} folded={folded} icon={by === 'type' && !kind ? <KindMark kind={g.key as CertKind} /> : undefined}>
                      {lines(g.rows)}
                    </Under>
                  )}
                </Heads>
              )}
              {!groups && !drawers && lines(list)}
              {list.length === 0 && <div className="muted small">{looking ? 'Nothing matches that search.' : 'There are none of those.'}</div>}
            </>
          )}
        </div>
      </div>
    </>
  )
}

/** The first few of them all, by the order that was asked for. */
const SORTED: Record<Sort, string> = { edited: 'Worked on last', issued: 'Issued last', due: 'Due next', number: 'By number', client: 'By client' }

/** What in a drawer is waiting for something, or else what the drawer is for. */
function Waiting({ rows, say }: { rows: readonly Listed[]; say: string }) {
  const n = (is: (r: Listed) => boolean) => rows.filter(is).length
  const [late, soon, open] = [n((r) => r.state === 'overdue'), n((r) => r.state === 'soon'), n((r) => r.c.status !== 'issued' && !r.c.old)]
  if (!late && !soon && !open) return <small className="desk-only">{say}</small>
  return (
    <small>
      {late > 0 && (
        <b className="nowrap" style={{ color: 'var(--bad)' }}>
          {late} overdue
        </b>
      )}
      {late > 0 && (soon > 0 || open > 0) && ', '}
      {soon > 0 && (
        <b className="nowrap" style={{ color: 'var(--warn)' }}>
          {soon} due soon
        </b>
      )}
      {soon > 0 && open > 0 && ', '}
      {open > 0 && <span className="nowrap">{open} not issued</span>}
    </small>
  )
}
