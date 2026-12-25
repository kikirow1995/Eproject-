// Progress on the job: what was done each day, who by and for how long, and for whoever wants it how far on the job is,
// stage by stage (and building by building on a site).

import { CalendarCheck, Check, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Clock, Download, FileText, Package, Pencil, Plus, PoundSterling, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { safeName, saveCsv } from '../model/actions'
import { logToBill } from '../model/extras'
import { isOpen } from '../model/notes'
import { paperId, papersOf } from '../model/papers'
import {
  addBuildingStages,
  addStage,
  BUILDING_STAGES,
  changeKind,
  daysSorted,
  fmtDate,
  forecast,
  groups,
  history,
  JOB_STATUS,
  kindOf,
  lastDay,
  localToday,
  overall,
  percent,
  removeDay,
  removeStage,
  share,
  SITE_STAGES,
  startProgress,
  timesheet,
  timesheetRows,
  weekOf,
  weeksLogged,
  type Group,
} from '../model/progress'
import { tradeOf } from '../model/quote'
import { buildingCode, realBuildings } from '../model/site'
import { readOnly, useProject, useStore } from '../model/store'
import type { DayLog, ID, JobProgress, JobStage, Project } from '../model/types'
import { addWords, movesStages, putUsed, saveDay } from '../model/worklog'
import { knownHere, whoIsHere } from '../platform/me'
import { CompanyStrip } from '../ui/Company'
import { Heed } from '../ui/Heed'
import { Empty, Field, Fold, Modal, Num, NumInput, Text, useIsPhone } from '../ui/kit'
import { UndoRedo } from '../ui/Undo'
import { BookedFor } from './Booking'
import { useLogging, useSought } from './jobs'
import { Extras } from './Materials'
import { PhotosOn } from './Photos'
import './work.css'

const pct = (n: number) => `${Math.round(n)}%`
const tone = (n: number) => (n >= 99.5 ? 'done' : n > 0 ? 'on' : 'none')

/** The bar itself: what is done, and — lighter — what an entry being made would add. */
export function ProgressBar({ value, was, big, label }: { value: number; was?: number; big?: boolean; label?: string }) {
  const v = Math.max(0, Math.min(100, value))
  const w = was === undefined ? v : Math.max(0, Math.min(100, was))
  return (
    <div className={`pbar ${big ? 'big' : ''} ${tone(v)}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} aria-label={label ?? 'Progress'}>
      {v > w && <i className="gain" style={{ width: `${v}%` }} />}
      <i style={{ width: `${Math.min(v, w)}%` }} />
    </div>
  )
}

/** One stage: a slider for how far on it is. */
function StageRow({ s, value, was, shareOf, onChange }: { s: JobStage; value: number; was?: number; shareOf: number; onChange: (v: number) => void }) {
  return (
    <div className={`stage ${tone(value)}`}>
      <div className="row" style={{ gap: 8 }}>
        <div className="grow stage-name">{s.name}</div>
        <span className="tiny faint nowrap" title="How much of the whole job this stage is">
          {shareOf >= 9.95 ? Math.round(shareOf) : shareOf.toFixed(1)}% of the job
        </span>
      </div>
      <div className="row" style={{ gap: 10 }}>
        <input
          className="range grow"
          type="range"
          min={0}
          max={100}
          step={5}
          value={value}
          aria-label={`${s.name}: per cent complete`}
          style={{ ['--v' as string]: `${value}%` }}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <span className="stage-pct">
          {was !== undefined && was !== value && <span className="faint">{pct(was)} → </span>}
          {pct(value)}
        </span>
        <button data-edit className={`icon-btn sm ${value >= 100 ? 'on' : ''}`} title={value >= 100 ? 'Finished' : 'Mark as finished'} aria-label={`Mark ${s.name} as finished`} onClick={() => onChange(value >= 100 ? (was !== undefined && was < 100 ? was : 0) : 100)}>
          <Check size={15} />
        </button>
      </div>
    </div>
  )
}

/** How the job has gone day by day, and where it is heading. */
function BurnUp({ pr, finish }: { pr: JobProgress; finish?: string }) {
  const days = useMemo(() => [...pr.days].sort((a, b) => a.date.localeCompare(b.date)), [pr.days])
  // drawn narrower on a phone, so that the words on it stay the size they are
  const phone = useIsPhone()
  if (days.length < 2) return null
  const t = (iso: string) => new Date(`${iso}T12:00:00`).getTime()
  const first = days[0]
  const startPct = Math.max(0, first.overall - (first.gain ?? first.overall))
  const t0 = t(first.date) - 86400000
  const now = overall(pr)
  const lastT = t(days[days.length - 1].date)
  const end = Math.max(lastT, finish ? t(finish) : lastT, pr.due ? t(pr.due) : lastT)
  const W = phone ? 340 : 560
  const H = 150
  const L = 30
  const R = 8
  const T = 8
  const B = 20
  const x = (ms: number) => L + ((ms - t0) / Math.max(1, end - t0)) * (W - L - R)
  const y = (p: number) => T + (1 - p / 100) * (H - T - B)
  const line = [`${x(t0)},${y(startPct)}`, ...days.map((d) => `${x(t(d.date))},${y(d.overall)}`)].join(' ')
  return (
    <svg className="burnup" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Per cent complete, day by day">
      {[0, 25, 50, 75, 100].map((g) => (
        <g key={g}>
          <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} className="grid" />
          <text x={L - 5} y={y(g) + 3} textAnchor="end">
            {g}
          </text>
        </g>
      ))}
      {pr.due && t(pr.due) >= t0 && (
        <g>
          <line x1={x(t(pr.due))} x2={x(t(pr.due))} y1={T} y2={H - B} className="due" />
          <text x={Math.min(W - R - 2, x(t(pr.due)) + 4)} y={T + 9} textAnchor={x(t(pr.due)) > W - 70 ? 'end' : 'start'} className="due-t" dx={x(t(pr.due)) > W - 70 ? -8 : 0}>
            due
          </text>
        </g>
      )}
      {finish && now < 99.5 && <line x1={x(lastT)} y1={y(now)} x2={x(t(finish))} y2={y(100)} className="ahead" />}
      <polyline points={`${x(t0)},${y(0)} ${line} ${x(lastT)},${y(0)}`} className="fill" />
      <polyline points={line} className="line" />
      {days.map((d) => (
        <circle key={d.id} cx={x(t(d.date))} cy={y(d.overall)} r={3} className="dot">
          <title>{`${fmtDate(d.date)}: ${pct(d.overall)}`}</title>
        </circle>
      ))}
      <text x={x(t(first.date))} y={H - 5} textAnchor="start">
        {fmtDate(first.date).replace(/ \d{4}$/, '')}
      </text>
      <text x={W - R} y={H - 5} textAnchor="end">
        {fmtDate(new Date(end).toISOString().slice(0, 10)).replace(/ \d{4}$/, '')}
      </text>
    </svg>
  )
}

function GroupHead({ p, g, open, onToggle, value, was }: { p: Project; g: Group; open: boolean; onToggle: () => void; value: number; was?: number }) {
  return (
    <button className="group-head" onClick={onToggle} aria-expanded={open}>
      {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      {g.building && p.kind === 'site' && <span className="code-chip">{buildingCode(p, g.building)}</span>}
      <span className="bold ellipsis" style={{ minWidth: 0 }}>
        {g.label}
      </span>
      <span className="grow" />
      <span className="group-bar">
        <ProgressBar value={value} was={was} label={`${g.label}: progress`} />
      </span>
      <b className="group-pct">{pct(value)}</b>
    </button>
  )
}

const NOTHING: JobProgress = { stages: [], days: [] }
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** Where to start from: what this person put down the last time they were on the job. */
const lastOf = (pr: JobProgress, who: string) => [...daysSorted(pr)].reverse().find((d) => sameName(d.engineer, who))

/** The end-of-day entry. `day`: one that is being put right. */
function DaySheet({ day, onClose }: { day?: DayLog; onClose: () => void }) {
  const p = useProject()
  const settings = useStore((s) => s.settings)
  const { mutate, toast, toastUndo } = useStore.getState()
  const pr = p.progress ?? NOTHING
  const staged = pr.stages.length > 0
  const canStage = staged && movesStages(p, day?.id)
  const gs = useMemo(() => groups(p), [p])
  /** The entry there is for this day by this person already, which saving brings up to date: the sheet says what it says. */
  const entryFor = (d: string, e: string) => (day ? undefined : pr.days.find((x) => x.date === d && sameName(x.engineer, e)))
  const usedOn = (d: string) => (p.extras ?? []).filter((x) => x.day === d)

  const [date, setDate] = useState(day?.date ?? localToday())
  const [engineer, setEngineer] = useState(() => day?.engineer ?? ((knownHere(settings) ? whoIsHere(settings)?.name : lastDay(pr)?.engineer) || whoIsHere(settings)?.name || ''))
  const [from, setFrom] = useState(() => day ?? entryFor(date, engineer))
  const [hours, setHours] = useState<number | undefined>(() => (from ?? lastOf(pr, engineer))?.hours ?? 8)
  const [people, setPeople] = useState<number | undefined>(() => (from ?? lastOf(pr, engineer))?.people ?? 1)
  const [notes, setNotes] = useState(from?.notes ?? '')
  const [holdUps, setHoldUps] = useState(from?.holdUps ?? '')
  const [used, setUsed] = useState(() => ({ had: usedOn(date), now: usedOn(date) }))
  const [vals, setVals] = useState<Record<ID, number>>(() => Object.fromEntries(pr.stages.map((s) => [s.id, s.done])))
  const [open, setOpen] = useState<Set<string>>(() => new Set(gs.length <= 2 ? gs.map((g) => g.key) : []))

  /** It is about another day, or somebody else's: what is there already comes up, and what was typed for the one before stays. */
  const turnTo = (d: string, e: string) => {
    setDate(d)
    setEngineer(e)
    if (day) return
    const hit = entryFor(d, e)
    const next = (typed: string, was?: string, is?: string) => (typed === (was ?? '') ? (is ?? '') : addWords(is ?? '', typed))
    setNotes(next(notes, from?.notes, hit?.notes))
    setHoldUps(next(holdUps, from?.holdUps, hit?.holdUps))
    if (hit) {
      setHours(hit.hours)
      setPeople(hit.people)
    }
    setFrom(hit)
    if (d !== date && used.now === used.had) setUsed({ had: usedOn(d), now: usedOn(d) })
  }

  const was = overall(pr)
  const now = percent(pr.stages.map((s) => ({ ...s, done: vals[s.id] ?? s.done })))

  const save = () => {
    if (!date) return toast('Give the date of the working day.')
    const before = p.status
    mutate((d) => {
      saveDay(d, { date, engineer, hours: hours ?? 0, people: people ?? 1, notes, holdUps, stages: canStage ? vals : {} }, day?.id)
      if (used.now !== used.had || (day && date !== day.date)) putUsed(d, used.had, used.now, date)
    })
    const status = useStore.getState().project?.status
    const said = [day ? 'Entry put right' : canStage ? (now >= 99.5 ? 'Logged. Everything on the job is done' : `Logged. The job stands at ${Math.round(now)}%`) : 'Logged']
    if (status && status !== before) said.push(`it is down as “${JOB_STATUS[status].label}” now`)
    if (holdUps.trim() && holdUps.trim() !== (from?.holdUps ?? '')) said.push('what is holding it up is on its notes, to be ticked off')
    toastUndo(said.join(', and '))
    onClose()
  }

  return (
    <Modal
      wide
      title={day ? `Entry for ${fmtDate(day.date)}` : 'End of day'}
      onClose={onClose}
      draft
      dirty={used.now !== used.had || pr.stages.some((s) => vals[s.id] !== s.done)}
      footer={
        <>
          <div className="grow small">
            {canStage ? (
              <>
                The job will stand at <b>{pct(now)}</b>
                {Math.abs(now - was) >= 0.05 && <span className={now > was ? 'ok-text' : 'warn-text'}> ({now > was ? '+' : '−'}{Math.abs(now - was).toFixed(1)}% {day ? 'more' : 'today'})</span>}
              </>
            ) : (
              staged && <span className="muted">An older day: how far on the job was stays as it is.</span>
            )}
          </div>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={save}>
            <Check size={16} /> {day ? 'Save' : 'Log the day'}
          </button>
        </>
      }
    >
      <div className="col gap12">
        <div className="grid c4 day-top">
          <Field label="Date">
            <input type="date" value={date} max={localToday()} onChange={(e) => turnTo(e.target.value, engineer)} />
          </Field>
          <Field label="Engineer">
            <input list="day-engineers" value={engineer} placeholder="Who is filling this in" onChange={(e) => turnTo(date, e.target.value)} />
            <datalist id="day-engineers">
              {[...new Set([...settings.engineers.map((e) => e.name), ...pr.days.map((d) => d.engineer)].filter(Boolean))].map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </Field>
          <Num label="Hours worked" unit="h" value={hours} min={0} hint="By everyone together" onChange={setHours} />
          <Num label="On the job" unit="people" value={people} min={1} dp={0} onChange={setPeople} />
        </div>
        {from && !day && <p className="small muted">There is an entry for this day already, and this is what it says. Saving brings it up to date.</p>}
        <Text label="What was done" area rows={3} value={notes} placeholder="Such as: first fix finished upstairs, kitchen ring in, boarded out for the consumer unit" onChange={setNotes} />
        <Text label="What is holding the job up" area rows={2} value={holdUps} placeholder="Such as: waiting on the plasterer in the lounge" onChange={setHoldUps} />

        {canStage && (
          <div className="col gap8">
            <div className="section-title">How far on it is now</div>
            <ProgressBar big value={now} was={was} label="The whole job" />
            {gs.map((g) => {
              const isOpen = open.has(g.key)
              const gNow = percent(g.stages.map((s) => ({ ...s, done: vals[s.id] ?? s.done })))
              return (
                <div key={g.key} className="group-card">
                  {gs.length > 1 && (
                    <GroupHead
                      p={p}
                      g={g}
                      open={isOpen}
                      value={gNow}
                      was={g.percent}
                      onToggle={() =>
                        setOpen((o) => {
                          const n = new Set(o)
                          if (!n.delete(g.key)) n.add(g.key)
                          return n
                        })
                      }
                    />
                  )}
                  {(isOpen || gs.length === 1) && (
                    <div className="col">
                      {g.stages.map((s) => (
                        <StageRow key={s.id} s={s} value={vals[s.id] ?? s.done} was={s.done} shareOf={share(pr, s)} onChange={(v) => setVals((x) => ({ ...x, [s.id]: v }))} />
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        <div className="card tight col gap12">
          <Fold
            icon={<Package size={18} color="var(--muted)" />}
            title="Materials used or needed"
            say={used.now.length ? `${used.now.length} put down` : 'What was used can go straight on the invoice, and what is needed on the list to order'}
            start={used.had.length > 0}
          >
            <Extras list={used.now} at="used" day={date} prices={tradeOf(settings).prices} onChange={(now) => setUsed((x) => ({ ...x, now }))} />
          </Fold>
        </div>
      </div>
    </Modal>
  )
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const hrs = (n: number) => (n ? String(Math.round(n * 100) / 100) : '–')

/** Who worked what, a week at a time. */
function TimeSheet({ onClose }: { onClose: () => void }) {
  const p = useProject()
  const pr = p.progress
  const weeks = useMemo(() => weeksLogged(pr), [pr])
  const [week, setWeek] = useState(weeks[0] ?? weekOf(localToday()))
  const rows = useMemo(() => timesheet(pr, week), [pr, week])
  const at = weeks.indexOf(week)
  return (
    <Modal
      title="Timesheet"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={() => saveCsv(timesheetRows(pr), `${safeName(p.name)}-timesheet.csv`)}>
            <Download size={16} /> Every week, as a spreadsheet
          </button>
          <span className="grow" />
          <button className="btn primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div className="col gap12">
        <div className="row between">
          <button className="icon-btn" aria-label="The week before" disabled={at < 0 || at >= weeks.length - 1} onClick={() => setWeek(weeks[at + 1])}>
            <ChevronLeft size={18} />
          </button>
          <b aria-live="polite">Week starting {fmtDate(week)}</b>
          <button className="icon-btn" aria-label="The week after" disabled={at <= 0} onClick={() => setWeek(weeks[at - 1])}>
            <ChevronRight size={18} />
          </button>
        </div>
        {rows.map((r) => (
          <div key={r.engineer} className="card tight col gap8">
            <div className="row between">
              <b className="ellipsis">{r.engineer}</b>
              <b className="nowrap">{hrs(r.total)} h</b>
            </div>
            <dl className="week-row">
              {DAYS.map((d, i) => (
                <div key={d} className={r.days[i] ? 'on' : ''}>
                  <dt>{d}</dt>
                  <dd>{hrs(r.days[i])}</dd>
                </div>
              ))}
            </dl>
            {r.shared && <div className="tiny muted">Includes the hours of others on the job on those days.</div>}
          </div>
        ))}
        {!rows.length && <p className="muted small">Nothing logged that week.</p>}
        <p className="tiny faint">Taken from the daily log on this job: hours are put against whoever is named as the engineer on each entry.</p>
      </div>
    </Modal>
  )
}

/** Stage names and weights. */
function StageEditor({ g, onClose }: { g: Group; onClose: () => void }) {
  const p = useProject()
  const { mutate, toastUndo } = useStore.getState()
  const pr = p.progress!
  const stages = pr.stages.filter((s) => (g.building ? s.buildingId === g.building.id : g.stages.some((x) => x.id === s.id)))
  const total = stages.reduce((n, s) => n + Math.max(0, s.weight), 0)
  return (
    <Modal
      title={`Stages — ${g.label}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={() => mutate((d) => void addStage(d, g.building?.id))}>
            <Plus size={16} /> Add a stage
          </button>
          <span className="grow" />
          <button className="btn primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <p className="small muted" style={{ marginBottom: 10 }}>
        The weight is how big a stage is against the others — hours, days or a rough share all work, as long as they are in the same unit. It sets how far the bar moves when the stage is done.
      </p>
      <div className="col gap8">
        {stages.map((s) => (
          <div key={s.id} className="row stage-edit" style={{ gap: 8 }}>
            <input className="grow" value={s.name} aria-label="Stage name" onChange={(e) => mutate((d) => void (d.progress!.stages.find((x) => x.id === s.id)!.name = e.target.value), `sn${s.id}`)} />
            <span className="with-unit" style={{ width: 96, flex: '0 0 auto' }}>
              <NumInput value={s.weight} min={0} onChange={(v) => mutate((d) => void (d.progress!.stages.find((x) => x.id === s.id)!.weight = v ?? 0), `sw${s.id}`)} />
              <span className="unit">{total > 0 ? `${Math.round((Math.max(0, s.weight) / total) * 100)}%` : ''}</span>
            </span>
            <button
              className="icon-btn sm"
              title="Remove this stage"
              aria-label={`Remove ${s.name}`}
              disabled={pr.stages.length <= 1}
              onClick={() => (mutate((d) => removeStage(d, s.id)), toastUndo(`${s.name} removed`))}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
    </Modal>
  )
}

/** The kinds of job there are, each with its stages. */
function Kinds({ value, onPick }: { value?: string; onPick: (id: string) => void }) {
  return (
    <div className="grid c3">
      {Object.entries(BUILDING_STAGES).map(([id, t]) => (
        <button key={id} className={`card click tpl ${value === id ? 'sel' : ''}`} onClick={() => onPick(id)} aria-pressed={value === id}>
          <div className="bold row" style={{ gap: 6 }}>
            {t.label} {value === id && <Check size={16} />}
          </div>
          <ol className="small muted">
            {t.stages.map((s) => (
              <li key={s.name}>{s.name}</li>
            ))}
          </ol>
        </button>
      ))}
    </div>
  )
}

/** Picked the wrong kind of job, or not wanted after all: put right in a tap. */
function KindSheet({ pr, onClose }: { pr: JobProgress; onClose: () => void }) {
  const { mutate, toastUndo } = useStore.getState()
  const now = kindOf(pr)
  return (
    <Modal
      title="What kind of job is it?"
      wide
      onClose={onClose}
      footer={
        <>
          <button
            className="btn"
            onClick={() => {
              mutate((d) => void (d.progress!.stages = []))
              toastUndo('Progress is no longer being tracked')
              onClose()
            }}
          >
            Stop tracking
          </button>
          <span className="grow" />
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
        </>
      }
    >
      <p className="small muted" style={{ marginBottom: 10 }}>
        Tap the right one. The daily log and the dates stay as they are, what is done carries over to any stage with the same name, and stages of your own are kept.
      </p>
      <Kinds
        value={now}
        onPick={(id) => {
          if (id !== now) {
            mutate((d) => changeKind(d, id))
            toastUndo(`Now ${BUILDING_STAGES[id].label.toLowerCase().replace('(eicr)', '(EICR)')}`)
          }
          onClose()
        }}
      />
    </Modal>
  )
}

/** Stages are for whoever wants them: the daily log does without. */
function Track() {
  const p = useProject()
  const { mutate, toastUndo } = useStore.getState()
  const site = p.kind === 'site'
  const n = realBuildings(p).length
  return (
    <div className="card col gap12">
      <Fold icon={<ClipboardList size={18} color="var(--accent)" />} title="Keep track of how far on it is" say="What is done, what is left, and the day it will be finished at the rate it is going">
        <p className="small muted">
          Tap the kind of job it is. The work is split into stages, and at the end of each day you say how far on each of them is.
          {site && ` Each of the ${n} building${n === 1 ? '' : 's'} has stages and a bar of its own, and so do the site works: ${SITE_STAGES.map((s) => s.name.toLowerCase()).join('; ')}.`} You can rename them, add your own, or stop at any time.
        </p>
        <Kinds
          onPick={(id) => {
            mutate((d) => void startProgress(d, id))
            toastUndo('Stages put on the job')
          }}
        />
      </Fold>
    </div>
  )
}

export function ProgressTab() {
  const p = useProject()
  const ro = useStore(readOnly)
  const settings = useStore((s) => s.settings)
  const { mutate, toast, jump } = useStore.getState()
  const pr = p.progress
  const gs = useMemo(() => groups(p), [p])
  const [sheet, setSheet] = useState<false | 'new' | 'hours' | 'kind' | ID>(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [shut, setShut] = useState<Set<string>>(() => new Set(gs.length > 2 ? gs.map((g) => g.key) : []))
  const [busy, setBusy] = useState(false)
  const has = !!pr?.stages.length
  const f = forecast(pr, localToday())
  const hist = pr ? history(pr) : []
  const missing = has && p.kind === 'site' ? realBuildings(p).filter((b) => !pr!.stages.some((s) => s.buildingId === b.id)) : []
  const bill = ro ? undefined : logToBill(p)

  // asked for from the front page, or from the job's line in a list
  const asked = useLogging((s) => s.job === p.id)
  useEffect(() => {
    if (!asked) return
    useLogging.setState({ job: undefined })
    if (!ro) setSheet('new')
  }, [asked, ro])

  const csv = () => {
    if (!pr) return
    const stages = pr.stages
    const name = (s: JobStage) => `${s.buildingId ? `${buildingCode(p, p.buildings.find((b) => b.id === s.buildingId))} ` : ''}${s.name} %`
    const rows: (string | number)[][] = [['Date', 'Engineer', 'Hours', 'People', ...(has ? ['Job % done', 'Gained %'] : []), 'What was done', 'Hold-ups', ...stages.map(name)]]
    for (const d of [...hist].reverse()) rows.push([d.date, d.engineer, d.hours, d.people, ...(has ? [d.overall.toFixed(1), d.gained.toFixed(1)] : []), d.notes, d.holdUps, ...stages.map((s) => d.stages[s.id] ?? '')])
    saveCsv(rows, `${safeName(p.name)}-daily-log.csv`)
  }

  const report = async () => {
    setBusy(true)
    try {
      const m = await import('../certs/progressPdf')
      await m.exportProgressPdf(p, settings)
    } catch (e) {
      console.error(e)
      toast('The report could not be made. Try again.')
    }
    setBusy(false)
  }

  return (
    <>
      <div className="topbar">
        <div className="title ellipsis grow">Progress</div>
        <UndoRedo />
        {(has || hist.length > 0) && (
          <button className="btn sm" onClick={() => void report()} disabled={busy} title="A report to send to the client or the office">
            <FileText size={15} /> {busy ? 'Making…' : 'Report'}
          </button>
        )}
        {!ro && (has || hist.length > 0) && (
          <button className="btn primary sm" onClick={() => setSheet('new')}>
            <CalendarCheck size={15} /> End of day
          </button>
        )}
      </div>
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 900 }}>
          <CompanyStrip phone />
          {ro && !has && !hist.length && (
            <div className="card">
              <Empty icon={<ClipboardList size={26} />} title="No progress to show" text="Progress on the job has not been shared in this copy." />
            </div>
          )}
          {!ro && !has && (
            <>
              <div className="card tight row wrap" style={{ gap: 10 }}>
                <span className="grow bold">Booked in for</span>
                <BookedFor m={p} />
              </div>
              <Track />
            </>
          )}
          {has && pr && (
            <>
              {!ro && (
                <button className="card click tight row" style={{ textAlign: 'left', gap: 10 }} data-edit onClick={() => setSheet('kind')} data-tour="progress-kind">
                  <ClipboardList size={18} color="var(--accent)" style={{ flex: '0 0 auto' }} />
                  <span className="grow small" style={{ minWidth: 0 }}>
                    <span className="muted">Kind of job: </span>
                    <b>{BUILDING_STAGES[kindOf(pr) ?? '']?.label ?? 'Your own stages'}</b>
                  </span>
                  <span className="chip">Change or stop</span>
                </button>
              )}
              <div className="card col gap12 progress-hero">
                <div className="row" style={{ alignItems: 'flex-end', gap: 12 }}>
                  <div className="big-pct">
                    {Math.round(f.done)}
                    <span>%</span>
                  </div>
                  <div className="grow col" style={{ gap: 2, paddingBottom: 6 }}>
                    <b>done</b>
                    <span className="small muted">{f.done >= 99.5 ? 'The job is finished.' : `${Math.round(f.left)}% left to do`}</span>
                  </div>
                  {f.slip !== undefined && f.done < 99.5 && <span className={`chip ${f.slip > 0 ? 'bad' : 'ok'}`}>{f.slip > 0 ? `${f.slip} day${f.slip === 1 ? '' : 's'} late` : f.slip < 0 ? `${-f.slip} day${f.slip === -1 ? '' : 's'} ahead` : 'On time'}</span>}
                </div>
                <ProgressBar big value={f.done} label="The whole job" />
                {f.daysWorked > 0 && (
                  <div className="row wrap facts">
                    <div className="stat">
                      <b>{f.daysWorked}</b>
                      <span className="tiny muted">day{f.daysWorked === 1 ? '' : 's'} worked</span>
                    </div>
                    <div className="stat">
                      <b>{Math.round(f.hours)}</b>
                      <span className="tiny muted">hours logged</span>
                    </div>
                    {f.rate > 0 && (
                      <div className="stat">
                        <b>{f.rate.toFixed(1)}%</b>
                        <span className="tiny muted">a day, so far</span>
                      </div>
                    )}
                    {f.daysLeft !== undefined && f.done < 99.5 && (
                      <div className="stat">
                        <b>{f.daysLeft}</b>
                        <span className="tiny muted">working day{f.daysLeft === 1 ? '' : 's'} left</span>
                      </div>
                    )}
                    {f.finish && f.done < 99.5 && (
                      <div className="stat">
                        <b className="nowrap">{fmtDate(f.finish).replace(/ \d{4}$/, '')}</b>
                        <span className="tiny muted">finish, at this rate</span>
                      </div>
                    )}
                  </div>
                )}
                <div className="job-days">
                  {!ro && (
                    <Field label="Booked in for">
                      <BookedFor m={p} />
                    </Field>
                  )}
                  <Field label="Started">
                    <input type="date" value={pr.start ?? ''} onChange={(e) => mutate((d) => void (d.progress!.start = e.target.value || undefined))} />
                  </Field>
                  <Field label="Due to finish">
                    <input type="date" value={pr.due ?? ''} onChange={(e) => mutate((d) => void (d.progress!.due = e.target.value || undefined))} />
                  </Field>
                </div>
                <BurnUp pr={pr} finish={f.finish} />
              </div>

              {missing.length > 0 && (
                <Heed k={`p:missing:${missing.map((b) => b.id).join('+')}`} level="info" title="Progress" text={`${missing.map((b) => b.name).join(', ')} ${missing.length === 1 ? 'has' : 'have'} no stages yet.`}>
                  <span style={{ marginRight: 8 }}>
                    {missing.map((b) => b.name).join(', ')} {missing.length === 1 ? 'has' : 'have'} no stages yet.
                  </span>
                  <button className="btn sm" data-edit onClick={() => mutate((d) => missing.forEach((b) => addBuildingStages(d, b.id)))}>
                    <Plus size={15} /> Add {missing.length === 1 ? 'them for it' : 'them'}
                  </button>
                </Heed>
              )}

              <div className="col gap8">
                <div className="row">
                  <h2 className="grow">{gs.length > 1 ? 'By building' : 'Stages'}</h2>
                  <span className="tiny faint" data-edit>
                    Slide a stage to correct it at any time
                  </span>
                </div>
                {gs.map((g) => {
                  const open = !shut.has(g.key)
                  return (
                    <div key={g.key} className="card tight group-card">
                      {gs.length > 1 ? (
                        <GroupHead
                          p={p}
                          g={g}
                          open={open}
                          value={g.percent}
                          onToggle={() =>
                            setShut((o) => {
                              const n = new Set(o)
                              if (!n.delete(g.key)) n.add(g.key)
                              return n
                            })
                          }
                        />
                      ) : null}
                      {(open || gs.length === 1) && (
                        <div className="col">
                          {g.stages.map((s) => (
                            <StageRow key={s.id} s={s} value={s.done} shareOf={share(pr, s)} onChange={(v) => mutate((d) => void (d.progress!.stages.find((x) => x.id === s.id)!.done = v), `sd${s.id}`)} />
                          ))}
                          <div className="row" data-edit style={{ padding: '8px 12px 10px' }}>
                            <button className="btn sm ghost" onClick={() => setEditing(g.key)}>
                              <Pencil size={14} /> Edit stages
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}

          {(!ro || hist.length > 0) && (
            <div className="col gap8">
              <div className="row wrap">
                <h2 className="grow">Daily log</h2>
                {hist.length > 0 && (
                  <>
                    {bill && bill.hours > 0 && (
                      <button className="btn sm" title="Put the hours that are on no invoice yet on one" onClick={() => jump({ tab: 'more', moreView: 'prices', pricePage: 'invoice', paperId: undefined })}>
                        <PoundSterling size={15} /> Invoice {bill.hours} h
                      </button>
                    )}
                    <button className="btn sm" onClick={() => setSheet('hours')}>
                      <Clock size={15} /> Timesheet
                    </button>
                    <button className="btn sm" onClick={csv} aria-label="The daily log as a spreadsheet" title="The daily log as a spreadsheet">
                      <Download size={15} /> <span className="desk-only">Spreadsheet</span>
                    </button>
                  </>
                )}
              </div>
              {hist.length === 0 ? (
                <div className="card">
                  <Empty icon={<CalendarCheck size={24} />} title="No days logged yet" text={`Each day says who was there, the hours, what was done and what is holding the job up. The hours and what was used can go straight on the invoice${has ? '' : ', and all of it on a job sheet'}.`}>
                    <button className="btn primary" onClick={() => setSheet('new')}>
                      <CalendarCheck size={16} /> Write up today
                    </button>
                  </Empty>
                </div>
              ) : (
                hist.map((d) => <DayCard key={d.id} d={d} staged={has} first={hist.find((x) => x.date === d.date) === d} onEdit={() => setSheet(d.id)} />)
              )}
            </div>
          )}
          {has && <p className="tiny faint">Progress is a judgement by the engineer on site, weighted by the size of each stage.</p>}
        </div>
      </div>
      {sheet === 'hours' && pr && <TimeSheet onClose={() => setSheet(false)} />}
      {sheet === 'kind' && pr && <KindSheet pr={pr} onClose={() => setSheet(false)} />}
      {sheet && sheet !== 'hours' && sheet !== 'kind' && <DaySheet key={sheet} day={sheet === 'new' ? undefined : pr?.days.find((d) => d.id === sheet)} onClose={() => setSheet(false)} />}
      {editing && gs.find((g) => g.key === editing) && <StageEditor g={gs.find((g) => g.key === editing)!} onClose={() => setEditing(null)} />}
    </>
  )
}

/** One day in the log. `first`: the only one of that date, or the topmost of them, which says what was used for all. */
function DayCard({ d, staged, first, onEdit }: { d: DayLog & { gained: number }; staged: boolean; first: boolean; onEdit: () => void }) {
  const p = useProject()
  const box = useRef<HTMLDivElement>(null)
  const sought = useSought((s) => s.id === d.id)
  useEffect(() => {
    if (!sought) return
    useSought.setState({ id: undefined })
    box.current?.scrollIntoView({ block: 'center' })
  }, [sought])
  const used = first ? (p.extras ?? []).filter((x) => x.at === 'used' && x.day === d.date && x.text.trim()) : []
  const note = d.held ? p.notebook?.find((n) => n.id === d.held) : undefined
  const over = !!d.held && !(note && isOpen(note))
  const bill = d.billed ? papersOf(p).find((q) => paperId(q) === d.billed)?.invoice : undefined
  return (
    <div ref={box} className="card tight day-card">
      <div className="row" style={{ gap: 10 }}>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold">{fmtDate(d.date)}</div>
          <div className="small muted">{[d.engineer, `${d.hours} h`, d.people > 1 && `${d.people} on the job`, bill && `on invoice ${bill.number}`].filter(Boolean).join(' · ')}</div>
        </div>
        {staged && (
          <div className="day-gain">
            <b className={d.gained > 0.05 ? 'ok-text' : d.gained < -0.05 ? 'warn-text' : 'muted'}>
              {d.gained > 0.05 ? '+' : d.gained < -0.05 ? '−' : ''}
              {Math.abs(d.gained).toFixed(1)}%
            </b>
            <span className="tiny muted">to {pct(d.overall)}</span>
          </div>
        )}
        <button className="icon-btn sm" data-edit title="Put this day right" aria-label={`Put the entry for ${fmtDate(d.date)} right`} onClick={onEdit}>
          <Pencil size={15} />
        </button>
        <button
          className="icon-btn sm"
          data-edit
          title="Delete this day"
          aria-label={`Delete the entry for ${fmtDate(d.date)}`}
          onClick={() => {
            useStore.getState().mutate((x) => removeDay(x, d.id))
            useStore.getState().toastUndo(staged ? 'Day deleted. The stages stay where they are' : 'Day deleted')
          }}
        >
          <Trash2 size={15} />
        </button>
      </div>
      {staged && <ProgressBar value={d.overall} was={d.overall - Math.max(0, d.gained)} label={`The job at the end of ${fmtDate(d.date)}`} />}
      {d.notes && <p className="small day-notes">{d.notes}</p>}
      {d.holdUps && (
        <p className="small day-hold" style={over ? { background: 'var(--panel-2)', color: 'var(--muted)' } : undefined}>
          <b>{over ? 'Held it up, dealt with now:' : d.held ? 'Holding it up:' : 'Hold-ups:'}</b> {d.holdUps}
        </p>
      )}
      {used.length > 0 && (
        <p className="small muted">
          Used: {used.map((x) => `${x.qty} × ${x.text}`).join(', ')}
        </p>
      )}
      <PhotosOn on={{ t: 'day', id: d.id }} title={false} />
    </div>
  )
}
