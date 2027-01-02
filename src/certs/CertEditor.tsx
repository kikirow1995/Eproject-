// One certificate: written, checked, issued and — once issued — read. An
// issued certificate is a locked document; a change to it is an amendment,
// which is a certificate of its own with the next revision letter.

import { ArrowLeft, ArrowUpRight, ChevronDown, ChevronRight, ClipboardCheck, DatabaseZap, Eraser, FastForward, FileDown, ListPlus, Lock, MoreHorizontal, PenLine, Plus, RefreshCw, Send, Trash2, Wrench } from 'lucide-react'
import { original } from 'immer'
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { today, uid } from '../model/ops'
import { settingsOn } from '../model/company'
import { readOnly, useProject, useStore } from '../model/store'
import type { Certificate, ID } from '../model/types'
import { useKept } from '../platform/kept'
import { typeOn } from '../ui/caret'
import { confirmDialog, fmtDate, NumInput, PHONE, useIsPhone, useScreen } from '../ui/kit'
import { Logo } from '../ui/Company'
import { soon, twice } from '../ui/lazy'
import { CheckModal, PullModal, ScopeModal } from './CertDialogs'
import { LookedAt, WhySheet } from './CheckRows'
import { NewFrom } from './NewCert'
import { amend, deleteCertificate, lookAtPdf, ontoRegister, startRemedial } from './actions'
import { ChangeForm, MoveCert } from './ChangeForm'
import { said } from './said'
import { useSame } from './same'
import { Signatures } from './Signing'
import './certs.css'
import AcrossSheet from './AcrossSheet'
import { Area } from './Area'
import { lookOver, measuredAll } from './check'
import { coverSummary, takesCircuits } from './covers'
import { Checklist } from './Checklist'
import { Boxes, Sets } from './DetailBoxes'
import { CheckBar, MoreSheet, NOTHING, PartDot, PartHead, PartLeft, PartsBar, useLooked, type PartLine } from './EditorBits'
import { FieldInput, Fields, Observations, ToRead, type Data, type SetFn } from './EditorParts'
import { CertPhotos, NewerForm, PartsOff } from './Ends'
import { FileCert } from './FileCert'
import { onThisJob } from './absent'
import { formOf } from './forms'
import { CopiedFrom } from './CopiedFrom'
import { IssuedModal } from './Issued'
import { amendmentOf, certPhotos, changesIn, issueCert, issuer, photosWith } from './life'
import { catchUp, planPull, startAfresh, type PullOpts } from './merge'
import { followCert } from './both'
import { dayInFull, frontOf, tellBy } from './front'
import { groupsOf } from './groups'
import { saveCertificate } from './bring'
import { DiffersLine, useDiffers } from './Differs'
import { certNo, duplicateNumbers, isDuplicate, nextNumber, revLabel, seqOn } from './numbering'
import { hasFirm, hasNumbers, inOrder, numbersOn } from './order'
import { CompanyBlock, companyDone } from './CompanyBlock'
import { broughtFor, gist, isFinished, stateOf, WANTED, type At } from './parts'
import { gapsIn, workedOut } from './quick'
import { keepInStep } from './quickOffers'
import { followedBy, mayNotify, remedialsFor, statusChip, statusLabel, stillDue, toNotify, unsettled } from './register'
import { SchedGrid, type GoTo } from './SchedGrid'
import { askedFor, blank, BOARD_FIELDS, BOARD_RESULTS, boards, boxesFollow, CIRCUIT_COLS, expectedIn, FIRST_RESULT, hasReadings, isSpare, observations, partsOn, rowsOf, sectionProgress, str, tblKey, WIRING_CODES, type BoardSched, type FieldDef, type FormDef, type Row } from './schema'
import { freeWays, unlisted, upTo, withSpares } from './spare'
import { sentTo } from './sending'
import { useOffered, useSteady } from './steady'
import { headOf, tableOn } from './tables'
import { SaveTemplate, UseTemplate } from './TemplateSheets'
import { patTesterUsed } from './testers'
import { UsualSheet } from './UsualSheet'
import { opensQuick, openThisWay } from './way'
import { UndoRedo } from '../ui/Undo'
import { useOneOff } from './once'
import { useOnePress } from './pressed'
import { useWhereLeft } from './whereLeft'

/** One thing at a time, with everything filled in that can be: what a new certificate opens in. */
const QuickCert = soon(() => import('./QuickCert').then((m) => m.default), () => null)
/** Having the circuits filled in from photos of the board. It goes through the account, so it is there for whoever has one. */
const PhotoButton = __ACCOUNTS__ ? lazy(() => twice(() => import('../account/PhotoButton'))) : undefined

/** Who it is from is drawn again only when that changes, and not with each letter that is typed further down. */
const Company = memo(CompanyBlock)

/** A phone, whichever way it is held: the list of the parts beside the form gives its room to the form there, and there is a box to choose one from instead. The same words are in styles.css, by .cert-layout. */
const TIGHT = `${PHONE}, (max-height: 520px) and (max-width: 1000px)`

// ───────── Schedules of circuit details and test results ─────────

const PLAIN_COLS = CIRCUIT_COLS.slice(0, FIRST_RESULT)
const PLAIN_FIELDS = BOARD_FIELDS.filter((f) => !BOARD_RESULTS.has(f.id))

const TESTED_BY: FieldDef[] = [
  { id: 'byName', label: 'Tested by', type: 'text' },
  { id: 'byPosition', label: 'Position', type: 'text' },
  { id: 'byDate', label: 'Date tested', type: 'date' },
]

export function Boards({ data, set, locked, only, goto, onPull, onAcross, onAfresh, found, bare, photo }: { /** The button for filling the schedules in from a photo: whether there is nothing on them yet, and what to do once there is. */ photo?: (first: boolean, done: (board: ID) => void) => ReactNode; /** A template: what the boards and circuits are, with nowhere for readings. */ bare?: boolean; data: Data; set: SetFn; locked: boolean; /** Only the boxes that have been given something to say. */ only?: boolean; goto?: GoTo; /** Left out where the job has no circuits of its own. */ onPull?: () => void; onAcross?: () => void; onAfresh?: () => void; found: boolean }) {
  const list = boards(data)
  const [usual, setUsual] = useState(false)
  const once = useOneOff()
  const readings = list.some((b) => b.circuits.some(hasReadings))
  const [shown, setShown] = useState<Record<string, boolean>>({})
  const tight = useScreen(TIGHT)
  // a job with many boards opens on the first, not on every circuit of all of them
  const isOpen = (b: BoardSched, i: number) => shown[b.id] ?? (list.length <= 2 || i === 0)
  const upd = (i: number, fn: (b: BoardSched) => BoardSched, key?: string) => set((d) => void (d.boards = boards(d).map((b, n) => (n === i ? fn(b) : b))), key)
  const target = goto ? Number(/^b(\d+)/.exec(goto.mark)?.[1] ?? -1) : -1
  const toBox = !!goto && goto.row < 0
  useEffect(() => {
    const b = list[target]
    if (b) setShown((s) => ({ ...s, [b.id]: true, ...(toBox ? { [`f${b.id}`]: true } : {}) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goto?.n])
  return (
    <div className="col gap12">
      <div className="row wrap cx-edit" style={{ gap: 6 }}>
        {photo?.(!list.some((b) => b.circuits.length), (id) => setShown((s) => ({ ...s, [id]: true })))}
        {onPull && (
          <button type="button" className="btn sm" onClick={onPull} title="The boards, the circuits and the readings on the Test tab">
            <DatabaseZap size={14} /> Bring in from the build
          </button>
        )}
        {readings && onAcross && (
          <button type="button" className="btn sm" onClick={onAcross} data-tour="cert-across" title="What was read here goes in with the test results of the build">
            <ArrowUpRight size={14} /> Put these readings on the build
          </button>
        )}
        <button type="button" className="btn sm" onClick={(e) => once(e.timeStamp) && set((d) => void (d.boards = [...boards(d), { id: uid(), f: { name: `DB${boards(d).length + 1}` }, circuits: [] }]))}>
          <Plus size={14} /> Add a board
        </button>
        <button type="button" className="btn sm" onClick={() => setUsual(true)}>
          <ListPlus size={14} /> Add usual circuits
        </button>
        {readings && onAfresh && (
          <button type="button" className="btn sm" onClick={onAfresh}>
            <Eraser size={14} /> Start readings afresh
          </button>
        )}
      </div>
      {usual && (
        <UsualSheet
          data={data}
          set={set}
          found={found}
          onClose={() => setUsual(false)}
          onDone={(id) => {
            setUsual(false)
            setShown((s) => ({ ...s, [id]: true }))
          }}
        />
      )}
      {list.map((b, i) => {
        const open = isOpen(b, i)
        const details = shown[`f${b.id}`] ?? !tight
        const circuits = b.circuits.filter((r) => !isSpare(r)).length
        const gaps = bare ? 0 : b.circuits.reduce((n, r) => n + (gapsIn(r) ? 1 : 0), 0)
        return (
          <div key={b.id} className="card col gap12">
            <div className="cx-rowhead" role="button" tabIndex={0} aria-expanded={open} onClick={() => setShown((s) => ({ ...s, [b.id]: !open }))} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && setShown((s) => ({ ...s, [b.id]: !open }))}>
              {open ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
              <h3 className="grow two-lines">{b.f.name || 'Distribution board'}</h3>
              <span className="cx-holds">
                <span className="tiny muted">
                  {circuits} circuit{circuits === 1 ? '' : 's'}
                </span>
                {!locked && gaps > 0 && <span className="cx-gap">{gaps} with gaps</span>}
              </span>
              <button
                type="button"
                className="icon-btn sm cx-edit"
                aria-label={`Remove the schedule for ${b.f.name || 'this board'}`}
                title="Take this board off the certificate"
                onClick={async (e) => {
                  e.stopPropagation()
                  if (!b.circuits.length || (await confirmDialog('Take this board off the certificate?', `${b.f.name || 'The board'} and its ${b.circuits.length} circuit${b.circuits.length === 1 ? '' : 's'} come off this certificate. The build itself is not changed.`, 'Take it off'))) set((d) => void (d.boards = boards(d).filter((x) => x.id !== b.id)))
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
            {open && (
              <>
                {tight && (
                  <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setShown((s) => ({ ...s, [`f${b.id}`]: !details }))}>
                    {details ? 'Hide the board’s details' : 'The board’s details'}
                  </button>
                )}
                {details && (
                  <Sets
                    locked={locked}
                    list={groupsOf({ id: '' }, { id: 'boards' }, askedFor(bare ? PLAIN_FIELDS : BOARD_FIELDS, b.f).filter((f) => !only || b.f[f.id] !== undefined))}
                    more={
                      // somebody else tested this one, or on another day
                      (b.f.byName !== undefined || b.f.bySignature) && (
                        <Boxes locked={locked}>
                          {b.f.byName !== undefined &&
                            TESTED_BY.map((f) => (
                              <div key={f.id} className="w4">
                                <FieldInput f={f} mark={`b${i}:${f.id}`} value={b.f[f.id]} onChange={(v) => upd(i, (x) => ({ ...x, f: { ...x.f, [f.id]: str(v) } }), `b${i}${f.id}`)} />
                              </div>
                            ))}
                          {b.f.bySignature && <img className="cx-signed w4" src={b.f.bySignature} alt={`Signature of ${b.f.byName || 'whoever tested it'}`} />}
                        </Boxes>
                      )
                    }
                  >
                    {({ f, says, w }, how) => (
                      <div key={f.id} className={`w${w} ${how}`}>
                        <FieldInput level f={f} says={says} mark={`b${i}:${f.id}`} value={b.f[f.id]} onChange={(v) => upd(i, (x) => ({ ...x, f: { ...x.f, [f.id]: str(v) } }), f.type === 'select' || f.type === 'choice' ? undefined : `b${i}${f.id}`)} />
                      </div>
                    )}
                  </Sets>
                )}
                <SchedGrid columns={bare ? PLAIN_COLS : CIRCUIT_COLS} rows={b.circuits} addLabel="Add circuit" extra={bare ? undefined : <SpareWays board={b} onChange={(r) => upd(i, (x) => ({ ...x, circuits: r }))} />} mark={`b${i}`} split={bare ? undefined : FIRST_RESULT} gaps={bare ? undefined : gapsIn} work={bare ? undefined : (r, col) => workedOut(r, col, b.f)} locked={locked} goto={goto} onChange={(r, key) => upd(i, (x) => ({ ...x, circuits: r }), key && `bc${i}${key}`)} />
              </>
            )}
          </div>
        )
      })}
      {list.length === 0 && <div className="muted small">No schedules yet. {onPull ? 'Bring them in from the build: every circuit, its protective device, its cable and the readings you have recorded.' : 'Add the usual circuits and change what is different, or add a board and type them in.'}</div>}
      <Carried data={data} set={set} />
      <div className="tiny faint">{WIRING_CODES}</div>
    </div>
  )
}

/** The ways with nothing on them, listed as spare. How many there are is known where the board is drawn, and asked for where it is not. */
function SpareWays({ board, onChange }: { board: BoardSched; onChange: (rows: Row[]) => void }) {
  const p = useProject()
  const free = freeWays(p, board.id)
  const [ways, setWays] = useState<number>()
  const [asking, setAsking] = useState(false)
  const add = (of: string[]) => {
    const n = unlisted(board.circuits, of).length
    if (n) onChange(withSpares(board.circuits, of))
    said(n ? `${n} spare way${n === 1 ? '' : 's'} listed` : 'Every way has a line already')
    setAsking(false)
  }
  if (free && !unlisted(board.circuits, free).length) return null
  if (asking)
    return (
      <form className="row wrap" style={{ gap: 6 }} onSubmit={(e) => (e.preventDefault(), ways && add(upTo(Math.min(ways, 200))))}>
        <label className="row small" style={{ gap: 6 }}>
          Ways on this board
          <NumInput value={ways} onChange={setWays} min={1} className="input cx-ways" />
        </label>
        <button type="submit" className="btn sm primary" disabled={!ways}>
          List them
        </button>
        <button type="button" className="btn sm" onClick={() => setAsking(false)}>
          Cancel
        </button>
      </form>
    )
  return (
    <button type="button" className="btn sm" onClick={() => (free ? add(free) : setAsking(true))} title="A line for each way with nothing on it">
      <ListPlus size={14} /> Add spare ways
    </button>
  )
}

/** Expected figures standing in for readings, and the one press that says they were measured. */
function Carried({ data, set }: { data: Data; set: SetFn }) {
  const n = expectedIn(data).length + boards(data).reduce((t, b) => t + b.circuits.reduce((m, r) => m + expectedIn(r).length, 0), 0)
  if (!n) return null
  return (
    <div className="cx-banner cx-warn" style={{ marginTop: 0 }}>
      <div className="cx-grow">
        <b>
          {n} figure{n === 1 ? ' here is' : 's here are'} expected, not measured.
        </b>{' '}
        {n === 1 ? 'It prints' : 'They print'} with a * and a note that says so. Type over {n === 1 ? 'it' : 'each'} with what you read.
      </div>
      <button type="button" className="btn sm cx-edit" onClick={() => (set((d) => void Object.assign(d, measuredAll(d))), said('Marked as measured'))}>
        I measured {n === 1 ? 'it' : 'these'}
      </button>
    </div>
  )
}

// ───────── The editor ─────────

/**
 * Bring a box into view and mark it for a moment, or the head of its part where there is no such box. `want`: which thing in it is to be
 * in sight, where all of it may not fit: a declaration is taller than a phone. `again`: how long to wait before it is looked for again,
 * as a slow phone may still be opening out a large board.
 */
function flash(mark: string, section: string, want?: string, again: readonly number[] = [120, 400]) {
  // its number is not on the form itself: it is beside it or at the top of it, or in the sheet over it where there is no room for that
  const root = mark === 'number' ? document : document.querySelector('.cert-main')
  const box = mark ? [...(root?.querySelectorAll<HTMLElement>(`[data-f="${CSS.escape(mark)}"]`) ?? [])].at(mark === 'number' ? -1 : 0) : undefined
  const part = document.getElementById(`sec-${section}`)
  if (box) part?.classList.remove('cx-flash')
  else if (mark && again.length) window.setTimeout(() => flash(mark, section, want, again.slice(1)), again[0])
  const el = box ?? (again.length > 1 || !mark ? part : undefined)
  if (!el) return
  const wanted = want ? box?.querySelector<HTMLElement>(want) : undefined
  const input = wanted ?? (box?.matches('input,select,textarea,button') ? box : box?.querySelector<HTMLElement>('input,select,textarea,.outcomes > [tabindex="0"],.cx-whole'))
  ;(wanted ?? el).scrollIntoView({ block: box ? 'center' : 'start' })
  el.classList.remove('cx-flash')
  // read, so that the browser starts the animation afresh
  void el.offsetWidth
  el.classList.add('cx-flash')
  window.setTimeout(() => el.classList.remove('cx-flash'), 1700)
  typeOn(input)
}

export function CertEditor({ id }: { id: ID }) {
  const p = useProject()
  const cert = p.certificates.find((c) => c.id === id)
  const of = cert && formOf(cert)
  const form = of && onThisJob(of, p)
  if (cert?.file) return <FileCert key={id} cert={cert} />
  if (!cert || !form) return null
  // a certificate of its own: what was open and half-chosen on the last one does not follow
  return <Editor key={id} cert={cert} form={form} />
}

function Editor({ cert, form }: { cert: Certificate; form: FormDef }) {
  const p = useProject()
  const id = cert.id
  const own = useStore((x) => x.settings)
  const settings = useMemo(() => settingsOn(p, own), [p, own])
  const viewer = useStore((s) => readOnly(s))
  const { mutate, setUi } = useStore.getState()
  const phone = useIsPhone()
  // a phone, whichever way it is held, and half of one that opens out: the bar has room for one word on a button
  const brief = useScreen('(max-width: 760px)')
  const tight = useScreen(TIGHT)
  const [sheet, setSheet] = useState<'more' | 'form' | 'move' | 'check' | 'pull' | 'scope' | 'from' | 'issued' | 'send' | 'across' | 'expected' | 'template' | 'keep' | null>(null)
  const [pull, setPull] = useState<PullOpts>()
  /** What issuing it put on the records of the equipment it is about. */
  const [onRecord, setOnRecord] = useState<ReturnType<typeof ontoRegister>>()
  const record = onRecord && { ...onRecord, back: () => (onRecord.back(), setOnRecord(undefined)) }
  const [checked, setChecked] = useState(false)
  // what the check found, being gone through one thing at a time: where that has got to
  const [at, setAt] = useState<At>()
  const [busy, setBusy] = useState(false)
  const [goto, setGoto] = useState<GoTo>()
  const count = useRef(0)
  const data = cert.data
  const issued = cert.status === 'issued'
  /** One copied from another app can be put right where it was read wrong, once that is asked for. */
  const [fixing, setFixing] = useState(false)
  const mend = !!cert.from && fixing && !viewer
  /** `closed`: there is nothing left to do to it. `locked`: its boxes are only to be read. */
  const closed = issued || viewer
  const locked = closed && !mend
  // with nothing drawn there is nothing to fill it in from
  const build = !p.only || p.circuits.length > 0

  const setCert = (fn: (c: Certificate) => void, key?: string) =>
    mutate(
      (d) => {
        const c = d.certificates.find((x) => x.id === id)
        // an issued certificate does not change, whatever asks it to. A copy of one is not that, and may have been read wrong
        if (!c || (c.status === 'issued' && !c.from)) return
        const before = (original(c) ?? c).data
        fn(c)
        // what follows from another box goes on with it here as it does on the quick way through
        if (c.status !== 'issued') {
          keepInStep(form, before, c.data)
          boxesFollow(form, before, c)
        }
        // typed once: what the job has nothing for goes there from here
        followCert(d, before, c)
        c.updated = new Date().toISOString()
      },
      key ? `cert${id}${key}` : undefined,
    )
  const set: SetFn = (fn, key) => setCert((c) => fn(c.data), key)

  /** The parts that are on it as it stands, in the order that they are printed in: some of them wait for what a box says. */
  const on = useMemo(() => (hasNumbers(form, cert) ? inOrder(form, cert, partsOn(form, data)) : partsOn(form, data)), [form, cert, data])
  const hasObs = on.some((s) => s.kind === 'observations')
  const assessment = form.assess?.(data)
  const co = useSame(issuer(cert, p, settings))
  const older = cert.replaces ? p.certificates.find((c) => c.id === cert.replaces) : undefined
  const newer = cert.replacedBy ? p.certificates.find((c) => c.id === cert.replacedBy) : undefined
  const amendment = issued ? amendmentOf(p, id) : undefined
  const dup = isDuplicate(cert, useMemo(() => duplicateNumbers(p.certificates), [p.certificates]))
  const differs = useDiffers(p, cert, !closed)
  const due = stillDue(p, cert)
  const tell = tellBy(cert)
  // on one that can still be changed, a line that says nothing yet says so
  const covers = takesCircuits(form.id) && (p.circuits.length > 0 || cert.covers) ? coverSummary(p, cert) || (closed ? '' : 'no circuit chosen yet') : ''
  const later = issued ? followedBy(p, cert) : undefined
  const about = cert.about ? p.certificates.find((c) => c.id === cert.about) : undefined
  const remedials = form.id === 'eicr' ? remedialsFor(p, cert) : []
  const changes = useMemo(() => (cert.rev ? changesIn(p, cert, form) : []), [p, cert, form])
  const { open: found, fine } = useLooked(form, cert, p, settings.company, { on: !closed, typing: true })
  // as the check has it, which waits for whoever is typing: to find out goes through every appliance and light on the job
  const stale = [...found, ...fine].some((r) => r.code === 'moved')
  // once a check has been asked for, the list of the parts keeps count of what is left in each
  const left = useMemo(() => {
    const m = new Map<string, { n: number; bad: boolean }>()
    if (checked)
      for (const r of found) {
        if (r.level === 'info') continue
        const x = m.get(r.section) ?? { n: 0, bad: false }
        m.set(r.section, { n: x.n + 1, bad: x.bad || r.level === 'error' })
      }
    return m
  }, [checked, found])

  // a part that the certificate it was copied from never had is only there to be filled in
  const sections = on.filter((s) => !cert.from || mend || s.kind !== 'fields' || s.fields.some((f) => data[f.id] !== undefined))
  // ───── the parts, and which of them are folded away ─────
  const finished = useMemo(() => new Set([...(companyDone(co) ? ['company'] : []), ...on.filter((s) => isFinished(s, data, found)).map((s) => s.id)]), [co, on, data, found])
  const odd = (s: FormDef['sections'][number]) => s.kind === 'fields' && differs.some((x) => s.fields.some((f) => f.id === x.id))
  const [folds, setFolds] = useKept('cert-folds', 'on', ['on', 'off'])
  // what was filled in already when it was opened is folded away, never what somebody has just filled in. One that is only to be read shows all it says
  const [shut] = useState(() => new Set(folds === 'on' ? [...(finished.has('company') ? ['company'] : []), ...form.sections.filter((s) => finished.has(s.id) && !odd(s)).map((s) => s.id)] : []))
  const [opened, setOpened] = useState<Record<string, boolean>>({})
  const isOpen = (sid: string, text = false) => opened[sid] ?? !(shut.has(sid) && (!locked || sid === 'company' || text))
  const turn = (sid: string, on: boolean) => setOpened((x) => ({ ...x, [sid]: on }))
  const company = useRef(false)
  company.current = isOpen('company')
  const turnCompany = useCallback(() => setOpened((x) => ({ ...x, company: !company.current })), [])
  const pics = photosWith(p, cert).length
  const numbers = useMemo(() => numbersOn(form, cert, { firm: hasFirm(cert, co), photos: certPhotos(p, cert).length > 0 }), [form, cert, co, p])
  const parts: PartLine[] = [
    { id: 'company', no: numbers.get('company'), title: 'Company details', state: closed ? undefined : finished.has('company') ? 'done' : 'none', left: left.get('company') },
    ...sections.map((s): PartLine => ({ id: s.id, no: numbers.get(s.id), title: s.kind === 'observations' && observations(data).length ? `${s.title} (${observations(data).length})` : s.title, state: closed ? undefined : stateOf(s, data, finished.has(s.id)), left: left.get(s.id) })),
    ...(closed ? [] : [{ id: 'photos', no: numbers.get('photos'), title: pics ? `Photos (${pics})` : 'Photos', state: pics ? ('done' as const) : ('none' as const) }]),
  ]

  const openPull = (opts?: PullOpts) => {
    setPull(opts)
    setSheet('pull')
  }
  const jump = (sid: string) => {
    turn(sid, true)
    // once it is open
    window.setTimeout(() => {
      const el = document.getElementById(`sec-${sid}`)
      // a slide is only worth watching over a short way
      el?.scrollIntoView({ behavior: Math.abs(el.getBoundingClientRect().top) > window.innerHeight * 2 ? 'auto' : 'smooth', block: 'start' })
    }, 0)
  }
  const open = (cid: ID) => setUi({ certId: cid })

  /** A box is brought into view and marked, with what it is in opened out first. */
  const bring = (section: string, f: string, want?: string) => {
    turn(section, true)
    // a box on a schedule: its board, and on a phone its row, have to be opened first
    const cell = /^(b\d+|t-[^:]+):r(\d+):(.+)$/.exec(f)
    const box = /^(b\d+):(.+)$/.exec(f)
    if (cell) setGoto({ mark: cell[1], row: Number(cell[2]), col: cell[3], n: ++count.current })
    else if (box) setGoto({ mark: box[1], row: -1, col: '', n: ++count.current })
    window.setTimeout(() => flash(f, section, want), cell || box ? 140 : 30)
  }

  /** To what the check found, one thing at a time from there on where it is one of those that are gone through. */
  const go = (to: At) => {
    const r = to.row
    setAt(to.i < 0 ? undefined : to)
    setSheet(null)
    if (r.pull) return openPull()
    const f = r.field ?? ''
    if (f === 'number') {
      if (tight && !dup) setSheet('more')
      return void window.setTimeout(() => flash(f, ''), 60)
    }
    bring(r.section, f, WANTED[r.code])
  }
  const obsPart = on.find((s) => s.kind === 'observations')?.id

  const pdf = async () => {
    setBusy(true)
    await lookAtPdf(cert)
    setBusy(false)
  }
  const issue = (accepted: string[]) => {
    const s = settingsOn(p, useStore.getState().settings)
    mutate((d) => issueCert(d, id, s, form, accepted))
    if (form.id === 'pat') useStore.getState().setSettings((x) => patTesterUsed(x, cert.data, cert.pulled?.got))
    setOnRecord(ontoRegister(id))
    setSheet('issued')
    document.querySelector('.cert-main')?.scrollTo({ top: 0 })
  }
  /** Everything that is new in the job, with nothing written by hand touched. */
  const update = () => {
    const plan = planPull(form, cert, p, settings)
    let left = 0
    setCert((c) => void (left = catchUp(plan, c, form, p, settings)))
    const kept = cert.rev ? 0 : plan.goneThings.filter((x) => x.found).length
    said(
      [
        'Brought up to date',
        left && `${left === 1 ? 'One box' : `${left} boxes`} you changed here ${left === 1 ? 'was' : 'were'} left as ${left === 1 ? 'it was' : 'they were'}`,
        kept && `${kept === 1 ? 'One line' : `${kept} lines`} for what is no longer on the build ${kept === 1 ? 'was' : 'were'} left, as ${kept === 1 ? 'it says' : 'they say'} what was found`,
      ]
        .filter(Boolean)
        .join('. '),
    )
  }
  const remove = () => deleteCertificate(cert)
  const afresh = async () => {
    if (await confirmDialog('Start the readings afresh?', 'Every reading and result on the schedules is taken off, with Ze, Ipf and the main switch time, ready to test again. Circuits, devices and cables stay, and so do the readings kept in the build. You can undo this.', 'Take them off')) {
      setCert((c) => startAfresh(c, form, p, settings))
      said('Readings taken off')
    }
  }

  const numberBox = (
    <div className="field" data-f="number" style={{ marginBottom: tight ? 0 : 10 }}>
      <label>Certificate number</label>
      {locked || cert.rev ? (
        <div className="bold" style={{ padding: '6px 0' }}>
          {certNo(cert)}
        </div>
      ) : (
        <input className="input" value={cert.number} aria-label="Certificate number" onChange={(e) => setCert((c) => void (c.number = e.target.value), 'num')} />
      )}
      {dup && !locked && (
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            const s = useStore.getState()
            const n = nextNumber(form.prefix, p.certificates, seqOn(p, s.settings))
            setCert((c) => void (c.number = n.number))
            if (!p.example) s.setSettings((x) => void (x.certSeq = n.n + 1))
          }}
        >
          Already in use. Take the next free number
        </button>
      )}
    </div>
  )

  const readings = boards(data).some((b) => b.circuits.some(hasReadings)) || (form.id === 'meiwc' && ['r1r2', 'r2', 'irLL', 'irLE', 'zs'].some((k) => !blank(data[k])))
  const check = () => {
    setChecked(true)
    setSheet('check')
  }
  const place = frontOf(cert, p).address
  const main = useRef<HTMLDivElement>(null)
  // one that was begun a thing at a time goes on that way, wherever it is opened from
  const [asBegun] = useState(opensQuick)
  const quick = useStore((s) => s.ui.certQuick ?? (asBegun && !!cert.usual)) && !closed && !cert.from
  useSteady(main, !quick)
  useOffered(main, !quick)
  useWhereLeft(main, id, !quick && !closed, stale)
  useOnePress()

  // brought here to one box of it, from the job's own list of what looks out of place, or from something that was looked for
  const asked = useStore((s) => s.ui.certAt)
  const [quickTo, setQuickTo] = useState<At>()
  useEffect(() => {
    if (!asked) return
    setUi({ certAt: undefined })
    const to = broughtFor(form, closed && (viewer || !cert.from) ? NOTHING : lookOver(form, cert, p, undefined, cert.from ? undefined : settings.company, !cert.from), asked)
    if (to) (quick ? setQuickTo : go)(to)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for each time that somebody is brought here
  }, [asked])

  // that page has the whole screen, and the form behind it would be drawn again with each letter typed there
  if (quick)
    return (
      <>
        <QuickCert
          cert={cert}
          form={form}
          first={quickTo}
          setCert={setCert}
          onClose={(part) => {
            setUi({ certQuick: false })
            // who it is for and where is at the top of it, wherever the form was left
            if (part) jump(part)
            else window.setTimeout(() => main.current?.scrollTo({ top: 0 }), 0)
          }}
          onLeave={() => setUi({ certId: undefined, certQuick: undefined })}
          onBox={(to) => {
            setUi({ certQuick: false })
            go(to)
          }}
          onIssue={(accepted) => {
            setUi({ certQuick: false })
            issue(accepted)
          }}
        />
        <WhySheet />
      </>
    )
  return (
    <>
      <div className="topbar cx-top cx-ed-top">
        <button className="icon-btn" onClick={() => setUi({ certId: undefined, certQuick: undefined })} aria-label="Back to certificates">
          <ArrowLeft size={19} />
        </button>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="title ellipsis">{form.short}</div>
          <div className="tiny muted ellipsis">
            {certNo(cert)}
            {phone ? '' : ` · ${form.standard}`}
          </div>
        </div>
        {(!closed || mend) && <UndoRedo />}
        {!closed && build && !tight && (
          <button className="btn" onClick={() => openPull()} title="Fill in what is empty from the build, and see what is different">
            <DatabaseZap size={16} /> Bring in from the build
          </button>
        )}
        <button className={`btn ${viewer ? 'primary' : ''}`} onClick={() => void pdf()} disabled={busy}>
          <FileDown size={16} /> {busy ? 'Working…' : 'PDF'}
        </button>
        {!viewer && (
          <button className="icon-btn" onClick={() => setSheet('more')} aria-label="More" title="More: templates, a new one from this, the wrong form or build, delete" data-tour="cert-more">
            <MoreHorizontal size={19} />
          </button>
        )}
        {issued && !viewer && (
          <button className="btn primary" onClick={() => setSheet('send')} title="Send it, and what usually comes next">
            <Send size={16} /> Send
          </button>
        )}
        {!closed && !cert.from && (
          <button className={brief ? 'icon-btn' : 'btn'} onClick={() => (setGoto(undefined), openThisWay(true), setUi({ certQuick: true }))} aria-label="Quick fill" title="One thing at a time, with everything filled in that can be" data-tour="cert-quick">
            <FastForward size={brief ? 19 : 16} /> {brief ? '' : 'Quick fill'}
          </button>
        )}
        {!closed && (
          <button className="btn primary" data-tour="cert-check" onClick={check}>
            <ClipboardCheck size={16} /> {brief ? 'Issue' : 'Check and issue'}
          </button>
        )}
      </div>

      <div className="cert-layout cx-root">
        {!tight && (
          <div className="cert-nav">
            {numberBox}
            {parts.map((x) => {
              const s = form.sections.find((y) => y.id === x.id)
              const pr = s && s.kind !== 'text' && s.kind !== 'observations' ? sectionProgress(s, data) : undefined
              return (
                <button key={x.id} className="list-item" style={{ minHeight: 38, padding: '6px 8px' }} onClick={() => jump(x.id)}>
                  <PartDot state={x.state} />
                  {x.no !== undefined && <span className="cx-no">{x.no}</span>}
                  <span className="grow small" style={{ lineHeight: 1.25 }}>
                    {x.title}
                  </span>
                  {x.left ? (
                    <PartLeft left={x.left} />
                  ) : (
                    pr &&
                    x.state &&
                    x.state !== 'done' &&
                    pr.done < pr.total &&
                    pr.total > 1 && (
                      <span className="tiny faint mono">
                        {pr.done}/{pr.total}
                      </span>
                    )
                  )}
                </button>
              )
            })}
          </div>
        )}

        <div className="cert-main" ref={main}>
          <div className="cert-section">
            <div className="cx-head">
              {co.logo && <Logo src={co.logo} name={co.name} />}
              <div className="cx-grow">
                <h1 style={{ fontSize: phone ? 17 : 20, lineHeight: 1.25 }}>{form.title}</h1>
                {!tight && (
                  <div className="small muted" style={{ marginTop: 4 }}>
                    {co.name ? `${co.name} · ` : ''}
                    {form.standard}
                  </div>
                )}
                <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
                  <span className={`chip ${statusChip(cert)}`}>{statusLabel(cert)}</span>
                  {assessment && assessment.level !== 'none' && <span className={`chip ${assessment.level === 'ok' ? 'ok' : assessment.level === 'bad' ? 'bad' : 'warn'}`}>{assessment.label}</span>}
                  {due && <span className="chip">Next due {fmtDate(due)}</span>}
                </div>
              </div>
            </div>

            {(place || covers) && (
              <div className="row small" style={{ gap: 8, marginTop: 10, lineHeight: 1.4 }}>
                <div className="cx-grow">
                  {place && <div>{place}</div>}
                  {covers && (
                    <div>
                      <span className="muted">Covers: </span>
                      {covers}
                    </div>
                  )}
                </div>
                {!closed && covers && (
                  <button type="button" className="btn sm" onClick={() => setSheet('scope')} aria-label="Change what it covers">
                    Change
                  </button>
                )}
              </div>
            )}

            {cert.from && <CopiedFrom cert={cert} form={form} viewer={viewer} fixing={mend} onFix={setFixing} onAmend={newer ? undefined : () => amend(id)} going={amendment && `Go on with Rev ${revLabel(amendment.rev)}`} set={setCert} onGo={go} number={tight && mend ? numberBox : undefined} />}
            {issued && !newer && !cert.from && (
              <div className="cx-banner cx-ok">
                <Lock size={17} />
                <div className="cx-grow">
                  <b>Issued {fmtDate(cert.issued)}</b>
                  {cert.rev && cert.firstIssued ? `, first issued ${fmtDate(cert.firstIssued)}` : ''}.{cert.sent && !viewer ? ` Sent ${sentTo(cert)}.` : ''}{viewer ? '' : ' It is locked, and keeps your company details as they were that day. To change it, amend it: the amendment gets the next revision letter and is signed again.'}
                </div>
                {!viewer && (
                  <button type="button" className="btn sm" onClick={() => amend(id)}>
                    <PenLine size={14} /> {amendment ? `Go on with Rev ${revLabel(amendment.rev)}` : 'Amend'}
                  </button>
                )}
              </div>
            )}
            {newer && (
              <div className="cx-banner cx-warn">
                <RefreshCw size={17} />
                <div className="cx-grow">
                  <b>Superseded.</b> {certNo(newer)} took its place on {fmtDate(newer.issued)}.
                </div>
                <button type="button" className="btn sm" onClick={() => open(newer.id)}>
                  Open {certNo(newer)} <ArrowUpRight size={14} />
                </button>
              </div>
            )}
            {issued && !viewer && <LookedAt cert={cert} />}
            {older && (
              <div className="cx-banner">
                <div className="cx-grow">
                  {issued ? 'Replaces' : 'Amends'} <b>{certNo(older)}</b>, issued {fmtDate(older.issued)}.{issued ? '' : ' That one stands until this is issued.'}
                </div>
                <button type="button" className="btn sm" onClick={() => open(older.id)}>
                  Open it <ArrowUpRight size={14} />
                </button>
              </div>
            )}
            {!!cert.rev && (
              <div className="col gap8" style={{ marginTop: 10 }}>
                {locked ? (
                  cert.reason && (
                    <div className="small">
                      <span className="muted">Reason for this revision: </span>
                      {cert.reason}
                    </div>
                  )
                ) : (
                  <div className="field" data-f="rev-reason">
                    <label>Reason for this amendment</label>
                    <Area value={cert.reason ?? ''} rows={2} placeholder="e.g. Circuit 4 retested after the cooker switch was replaced" onChange={(v) => setCert((c) => void (c.reason = v), 'reason')} />
                    <span className="tiny faint">Printed under the revision letter, with the list of what has changed.</span>
                  </div>
                )}
                {(changes.length > 0 || !issued) && (
                  <details className="small">
                    <summary className="cx-sum">{changes.length ? `${changes.length} change${changes.length === 1 ? '' : 's'} from ${older ? certNo(older) : 'the one before'}` : 'Nothing has been changed yet'}</summary>
                    <ul className="cx-changes">
                      {changes.map((x, i) => (
                        <li key={i}>{x}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            )}
            {later && (
              <div className="cx-banner">
                <div className="cx-grow">
                  <b>{certNo(later)}</b>, issued {fmtDate(later.issued)}, has since covered the same ground, so this one no longer sets a date.
                </div>
                <button type="button" className="btn sm" onClick={() => open(later.id)}>
                  Open it <ArrowUpRight size={14} />
                </button>
              </div>
            )}
            {about && (
              <div className="cx-banner">
                <div className="cx-grow">
                  Follows <b>{certNo(about)}</b>, issued {fmtDate(about.issued)}.
                </div>
                <button type="button" className="btn sm" onClick={() => open(about.id)}>
                  Open it <ArrowUpRight size={14} />
                </button>
              </div>
            )}
            {remedials
              .filter((c) => c.status === 'issued')
              .map((c) => (
                <div key={c.id} className="cx-banner cx-ok">
                  <Wrench size={17} />
                  <div className="cx-grow">
                    <b>{certNo(c)}</b> confirms remedial work, issued {fmtDate(c.issued)}.
                  </div>
                  <button type="button" className="btn sm" onClick={() => open(c.id)}>
                    Open it <ArrowUpRight size={14} />
                  </button>
                </div>
              ))}
            {!viewer && unsettled(p, cert) && (
              <div className="cx-banner cx-warn">
                <Wrench size={17} />
                <div className="cx-grow">
                  <b>No remedial work is confirmed yet.</b> List what has been put right, and give the client a confirmation to keep with this report.
                </div>
                <button type="button" className="btn sm" onClick={() => startRemedial(cert)}>
                  {remedials.some((c) => c.status !== 'issued') ? 'Go on with it' : 'Start remedial work'}
                </button>
              </div>
            )}
            {!viewer && issued && !newer && !cert.from && mayNotify(form.id) && (
              <div className={`cx-banner ${toNotify(cert) ? 'cx-warn' : ''}`}>
                <div className="cx-grow">{toNotify(cert) ? <b>Building control has not been notified yet.</b> : cert.notice?.sent ? `Building control notified ${fmtDate(cert.notice.sent)}${cert.notice.ref ? `, reference ${cert.notice.ref}` : ''}.` : 'Does this work have to be notified to building control?'}</div>
                <button type="button" className="btn sm" onClick={() => setSheet('send')}>
                  {cert.notice?.needed ? 'Notification' : 'Keep track of it'}
                </button>
              </div>
            )}
            {!viewer && tell && (
              <div className="cx-banner cx-warn">
                <div className="cx-grow">
                  <b>The network operator has not been sent this yet.</b> The last day for it {tell < today() ? 'was' : 'is'} {dayInFull(tell)}.
                </div>
                <button type="button" className="btn sm" onClick={() => setSheet('send')}>
                  Send it
                </button>
              </div>
            )}
            {stale && (
              <div className="cx-banner cx-warn">
                <DatabaseZap size={17} />
                <div className="cx-grow">
                  <b>The build has moved on.</b> Something this draws on has changed since it was last filled from the build.
                </div>
                <span className="row wrap" style={{ gap: 6 }}>
                  <button type="button" className="btn sm" onClick={() => openPull()}>
                    See what is new
                  </button>
                  <button type="button" className="btn sm primary" onClick={update}>
                    Bring it up to date
                  </button>
                </span>
              </div>
            )}

            {!closed && <NewerForm cert={cert} />}

            {tight && dup && !locked && <div style={{ marginTop: 12 }}>{numberBox}</div>}
          </div>

          {tight && <PartsBar parts={parts} onGo={jump} />}

          <Company no={numbers.get('company')} co={co} locked={closed} viewer={viewer} open={isOpen('company')} onOpen={turnCompany} />
          <ToRead value={locked}>
          {sections.map((s) => {
            const on = isOpen(s.id, s.kind === 'text')
            const head = <PartHead no={numbers.get(s.id)} title={s.title} open={on} onOpen={() => turn(s.id, !on)} finished={!closed && s.kind !== 'text' && finished.has(s.id)} say={on ? undefined : !closed && odd(s) ? 'The build says something else' : gist(s, data)} />
            if (!on)
              return (
                <section key={s.id} id={`sec-${s.id}`} className="cert-section card cx-folded">
                  {head}
                </section>
              )
            return (
            <section key={s.id} id={`sec-${s.id}`} className="cert-section card">
              {head}
              {s.note && <p className="small muted cx-note">{s.note}</p>}
              {s.key && <p className="tiny muted cx-note">{s.key}</p>}
              {s.screenNote && !locked && <p className="small faint cx-note">{s.screenNote}</p>}
              {/* boards and rows still open and close on a locked certificate, so those are locked box by box */}
              {s.kind === 'boards' || s.kind === 'table' ? (
                <div className={locked ? 'cx-shut' : undefined}>
                  {s.kind === 'boards' ? (
                    <Boards data={data} set={set} locked={locked} only={!!cert.from && !mend} goto={goto} onPull={build && !mend ? () => openPull() : undefined} onAcross={closed || !p.circuits.length ? undefined : () => setSheet('across')} onAfresh={mend ? undefined : () => void afresh()} found={form.id === 'eicr'} photo={PhotoButton && !locked && !closed && !mend ? (first, done) => <Suspense><PhotoButton cert={cert.id} form={form.id} data={data} set={set} first={first} onDone={done} /></Suspense> : undefined} />
                  ) : (
                    <SchedGrid {...headOf(locked ? s : tableOn(s, data))} rows={rowsOf(s, data)} addLabel={s.addLabel} fixed={s.fixed} numbered={s.numbered} none={s.none} mark={`t-${s.id}`} locked={locked} goto={goto} onChange={(r, key) => set((d) => void (d[tblKey(s.id)] = r), key && `tbl${s.id}${key}`)} />
                  )}
                </div>
              ) : (
                <fieldset className="cx-lock" disabled={locked}>
                  {form.id === 'meiwc' && s.id === 'circuit' && !closed && cert.covers?.length === 1 && (
                    <div className="row wrap cx-edit" style={{ gap: 6, marginBottom: 10 }}>
                      <button type="button" className="btn sm" onClick={() => openPull()}>
                        <DatabaseZap size={14} /> Bring in from the build
                      </button>
                      {readings && (
                        <button type="button" className="btn sm" onClick={() => setSheet('across')} data-tour="cert-across">
                          <ArrowUpRight size={14} /> Put these readings on the build
                        </button>
                      )}
                    </div>
                  )}
                  {s.kind === 'fields' && <Fields form={form} sec={s} data={data} set={set} issued={issued} only={!!cert.from && !mend} />}
                  {s.kind === 'fields' && <DiffersLine cert={cert} list={differs.filter((x) => s.fields.some((f) => f.id === x.id))} />}
                  {form.id === 'meiwc' && s.kind === 'fields' && s.fields.some((f) => f.id === 'r1r2') && <Carried data={data} set={set} />}
                  {s.kind === 'fields' && s.id === 'summary' && assessment && (
                    <div className={`issue ${assessment.level === 'ok' || assessment.level === 'none' ? 'info' : assessment.level === 'bad' ? 'fail' : 'warn'} cx-edit`} style={{ marginTop: 10, alignItems: 'center' }}>
                      <div className="grow">
                        <b>From what is recorded: {assessment.label}.</b> {assessment.text}
                      </div>
                      {(assessment.level === 'ok' || assessment.level === 'bad') && data.overall !== assessment.label && (
                        <button type="button" className="btn sm" onClick={() => set((d) => void (d.overall = assessment.label))}>
                          Use
                        </button>
                      )}
                    </div>
                  )}
                  {s.kind === 'checklist' && <Checklist form={form} sec={s} data={data} set={set} hasObs={hasObs} locked={locked} copy={!!cert.from} onSee={obsPart ? (i) => bring(obsPart, `obs:${i}`) : undefined} />}
                  {s.kind === 'observations' && <Observations form={form} sec={s} cert={cert} set={set} locked={locked} />}
                  {s.kind === 'signatures' && <Signatures sec={s} data={data} set={set} locked={locked} company={co.name} />}
                  {s.kind === 'text' && (
                    <div className="col small muted">
                      {s.body.map((b, i) => (
                        <p key={i}>{b}</p>
                      ))}
                    </div>
                  )}
                </fieldset>
              )}
            </section>
            )
          })}
          </ToRead>

          <CertPhotos no={numbers.get('photos')} cert={cert} closed={closed} />
          {!closed && <PartsOff cert={cert} form={form} onBox={bring} />}

          {!closed && (
            <div className="cert-section row wrap" style={{ gap: 8 }}>
              <button type="button" className="btn primary" onClick={check}>
                <ClipboardCheck size={16} /> Check and issue
              </button>
            </div>
          )}
        </div>
      </div>
      {at && !closed && <CheckBar list={found} at={at} cert={cert} setCert={setCert} onGo={go} onList={check} onClose={() => setAt(undefined)} />}
      <WhySheet />

      {sheet === 'more' && (
        <MoreSheet
          cert={cert}
          number={tight && !locked && !cert.rev ? numberBox : undefined}
          can={{ pull: tight && !closed && build, across: readings && p.circuits.length > 0, template: !issued && !!settings.templates?.some((x) => x.formId === form.id) }}
          folds={folds === 'on'}
          onFolds={(v) => setFolds(v ? 'on' : 'off')}
          onGo={(s) => (s === 'pull' ? openPull() : setSheet(s))}
          onStatus={(v) => setCert((c) => void (c.status = v))}
          onFile={() => (setSheet(null), void saveCertificate(cert))}
          onDelete={() => (setSheet(null), void remove())}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'check' && <CheckModal cert={cert} form={form} setCert={setCert} at={at} onGo={go} onIssue={issue} onClose={() => setSheet(null)} />}
      {sheet === 'pull' && <PullModal cert={cert} form={form} setCert={setCert} start={pull} onExpected={takesCircuits(form.id) && p.circuits.length ? () => setSheet('expected') : undefined} onClose={() => setSheet(null)} />}
      {sheet === 'scope' && <ScopeModal cert={cert} form={form} setCert={setCert} onClose={() => setSheet(null)} onPull={openPull} />}
      {(sheet === 'issued' || sheet === 'send') && <IssuedModal cert={cert} p={p} fresh={sheet === 'issued'} onRecord={sheet === 'issued' ? record : undefined} onClose={() => setSheet(null)} />}
      {sheet === 'across' && <AcrossSheet start={{ from: { t: 'cert', id }, to: { t: 'tests' } }} onClose={() => setSheet(null)} />}
      {sheet === 'expected' && <AcrossSheet start={{ from: { t: 'expected' }, to: { t: 'cert', id } }} onClose={() => setSheet(null)} />}
      {sheet === 'template' && <UseTemplate cert={cert} form={form} setCert={setCert} onClose={() => setSheet(null)} />}
      {sheet === 'keep' && <SaveTemplate cert={cert} form={form} onClose={() => setSheet(null)} />}
      {sheet === 'form' && <ChangeForm cert={cert} onClose={() => setSheet(null)} />}
      {sheet === 'move' && <MoveCert cert={cert} onClose={() => setSheet(null)} />}
      {sheet === 'from' && <NewFrom src={cert} onClose={() => setSheet(null)} />}
    </>
  )
}
