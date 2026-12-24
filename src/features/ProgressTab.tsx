// Progress on the job: how much is done and how much is left, stage by stage
// (and building by building on a site), with the entry the engineer makes at
// the end of each working day.

import { CalendarCheck, Check, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Clock, Download, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { safeName, saveCsv } from '../model/actions'
import {
  addBuildingStages,
  addStage,
  BUILDING_STAGES,
  changeKind,
  editDay,
  fmtDate,
  forecast,
  groups,
  history,
  kindOf,
  lastDay,
  localToday,
  logDay,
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
import { buildingCode, realBuildings } from '../model/site'
import { readOnly, useProject, useStore } from '../model/store'
import type { DayLog, ID, JobProgress, JobStage, Project } from '../model/types'
import { confirmDialog, Empty, Modal, NumInput, Text } from '../ui/kit'
import { PhotosOn } from './Photos'
import { CompanyStrip } from '../ui/Company'
import { Heed } from '../ui/Heed'
import { UndoRedo } from '../ui/Undo'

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
  if (days.length < 2) return null
  const t = (iso: string) => new Date(`${iso}T12:00:00`).getTime()
  const first = days[0]
  const startPct = Math.max(0, first.overall - (first.gain ?? first.overall))
  const t0 = t(first.date) - 86400000
  const now = overall(pr)
  const lastT = t(days[days.length - 1].date)
  const end = Math.max(lastT, finish ? t(finish) : lastT, pr.due ? t(pr.due) : lastT)
  const W = 560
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

/** The end-of-day entry. */
function DaySheet({ day, onClose }: { day?: DayLog; onClose: () => void }) {
  const p = useProject()
  const engineers = useStore((s) => s.settings.engineers)
  const { mutate, toast } = useStore.getState()
  const pr = p.progress!
  const latest = lastDay(pr)
  // only the newest entry can move the stages: an older one is history
  const canStage = !day || day.id === latest?.id
  const gs = useMemo(() => groups(p), [p])
  const [date, setDate] = useState(day?.date ?? localToday())
  const [engineer, setEngineer] = useState(day?.engineer ?? latest?.engineer ?? engineers[0]?.name ?? '')
  /** An entry already made for this day by this engineer: saving brings it up to date, so the sheet starts from it. */
  const entryFor = (d: string, e: string) => (day ? undefined : pr.days.find((x) => x.date === d && x.engineer.trim().toLowerCase() === e.trim().toLowerCase()))
  const [first] = useState(() => entryFor(date, engineer))
  const [hours, setHours] = useState<number | undefined>(day?.hours ?? first?.hours ?? 8)
  const [people, setPeople] = useState<number | undefined>(day?.people ?? first?.people ?? latest?.people ?? 1)
  const [notes, setNotes] = useState(day?.notes ?? first?.notes ?? '')
  const [holdUps, setHoldUps] = useState(day?.holdUps ?? first?.holdUps ?? '')
  /** The date or the engineer has been changed to one that already has an entry: bring in what it says, without wiping what has been typed. */
  const adopt = (d: string, e: string) => {
    const hit = entryFor(d, e)
    if (!hit) return
    if (!notes.trim()) setNotes(hit.notes)
    if (!holdUps.trim()) setHoldUps(hit.holdUps)
    setHours(hit.hours)
    setPeople(hit.people)
  }
  const [vals, setVals] = useState<Record<ID, number>>(() => Object.fromEntries(pr.stages.map((s) => [s.id, s.done])))
  const [open, setOpen] = useState<Set<string>>(() => new Set(gs.length <= 2 ? gs.map((g) => g.key) : []))

  const was = overall(pr)
  const now = percent(pr.stages.map((s) => ({ ...s, done: vals[s.id] ?? s.done })))
  const same = pr.days.find((d) => d.id !== day?.id && d.date === date && d.engineer.trim().toLowerCase() === engineer.trim().toLowerCase())

  const save = () => {
    if (!date) return toast('Give the date of the working day.')
    if (canStage) {
      mutate((d) => void logDay(d, { date, engineer, hours: hours ?? 0, people: people ?? 1, notes, holdUps, stages: vals }, day?.id))
      const done = Math.round(now)
      toast(done >= 100 ? 'Logged — the job is finished.' : `Logged. The job stands at ${done}% — ${100 - done}% left.`)
    } else {
      mutate((d) => editDay(d, day!.id, { date, engineer, hours: hours ?? 0, people: people ?? 1, notes, holdUps }))
      toast('Entry corrected.')
    }
    onClose()
  }

  return (
    <Modal
      wide
      title={day ? `Entry for ${fmtDate(day.date)}` : 'End of day'}
      onClose={onClose}
      draft
      dirty={Object.entries(vals).some(([k, v]) => v !== pr.stages.find((s) => s.id === k)?.done)}
      footer={
        <>
          <div className="grow small">
            {canStage ? (
              <>
                The job will stand at <b>{pct(now)}</b>
                {Math.abs(now - was) >= 0.05 && <span className={now > was ? 'ok-text' : 'warn-text'}> ({now > was ? '+' : '−'}{Math.abs(now - was).toFixed(1)}% {day ? 'more' : 'today'})</span>}
              </>
            ) : (
              <span className="muted">An older entry: its figures stay as they were.</span>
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
          <div className="field">
            <label htmlFor="day-date">Date</label>
            <input id="day-date" type="date" value={date} max={localToday()} onChange={(e) => (setDate(e.target.value), adopt(e.target.value, engineer))} />
          </div>
          <div className="field">
            <label htmlFor="day-eng">Engineer</label>
            <input id="day-eng" list="day-engineers" value={engineer} placeholder="Who is filling this in" onChange={(e) => (setEngineer(e.target.value), adopt(date, e.target.value))} />
            <datalist id="day-engineers">
              {[...new Set([...engineers.map((e) => e.name), ...pr.days.map((d) => d.engineer)].filter(Boolean))].map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>
          <div className="field">
            <label>Hours worked</label>
            <div className="with-unit">
              <NumInput value={hours} min={0} onChange={setHours} />
              <span className="unit">h</span>
            </div>
            <span className="tiny faint">By everyone together</span>
          </div>
          <div className="field">
            <label>On the job</label>
            <div className="with-unit">
              <NumInput value={people} min={1} dp={0} onChange={setPeople} />
              <span className="unit">people</span>
            </div>
          </div>
        </div>
        {same && !day && (
          <div className="issue info">
            <div>There is already an entry for this day by {same.engineer || 'this engineer'}, and what it says is shown here. Saving brings that entry up to date rather than adding another.</div>
          </div>
        )}

        {canStage && (
          <div className="col gap8">
            <div className="section-title">Where each stage stands now</div>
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

        <Text label="What was done today" area rows={3} value={notes} placeholder="e.g. First fix finished upstairs; kitchen ring in; boarded out for the consumer unit" onChange={setNotes} />
        <Text label="Hold-ups, and what is needed for tomorrow" area rows={2} value={holdUps} placeholder="e.g. Waiting on the plasterer in the lounge; 100 m of 2.5 mm² T&E to order" onChange={setHoldUps} />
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

function Start() {
  const p = useProject()
  const { mutate } = useStore.getState()
  const [tpl, setTpl] = useState('install')
  const site = p.kind === 'site'
  const blds = realBuildings(p)
  return (
    <div className="card col gap12">
      <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
        <div className="proj-ico">
          <ClipboardList size={18} />
        </div>
        <div className="grow">
          <h2>Keep track of the job</h2>
          <p className="muted small" style={{ marginTop: 4, maxWidth: 620 }}>
            Split the work into stages, and at the end of each working day say how far on each one is. The bar shows how much is done and how much is left, and works out when the job will finish at the rate it is going.
            {site && ` On a site, each of the ${blds.length} building${blds.length === 1 ? '' : 's'} has its own stages and its own bar, with the roads, ducts and outdoor equipment kept as site works.`}
          </p>
        </div>
      </div>
      <div className="section-title">What kind of job is it?</div>
      <Kinds value={tpl} onPick={setTpl} />
      {site && (
        <p className="small muted">
          Site works: {SITE_STAGES.map((s) => s.name.toLowerCase()).join('; ')}.
        </p>
      )}
      <div className="row">
        <button className="btn primary lg" onClick={() => (mutate((d) => void startProgress(d, tpl)), useStore.getState().toastUndo('Progress is being tracked'))}>
          <CalendarCheck size={18} /> Start tracking
        </button>
        <span className="small muted">You can change the kind of job, rename and add stages, or stop, at any time.</span>
      </div>
    </div>
  )
}

export function ProgressTab() {
  const p = useProject()
  const ro = useStore(readOnly)
  const settings = useStore((s) => s.settings)
  const { mutate, toast } = useStore.getState()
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
  const todayDone = pr?.days.some((d) => d.date === localToday())

  const csv = () => {
    if (!pr) return
    const stages = pr.stages
    const name = (s: JobStage) => `${s.buildingId ? `${buildingCode(p, p.buildings.find((b) => b.id === s.buildingId))} ` : ''}${s.name} %`
    const rows: (string | number)[][] = [['Date', 'Engineer', 'Hours', 'People', 'Job % done', 'Gained %', 'What was done', 'Hold-ups', ...stages.map(name)]]
    for (const d of [...hist].reverse()) rows.push([d.date, d.engineer, d.hours, d.people, d.overall.toFixed(1), d.gained.toFixed(1), d.notes, d.holdUps, ...stages.map((s) => d.stages[s.id] ?? '')])
    saveCsv(rows, `${safeName(p.name)}-progress.csv`)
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
        <div className="title ellipsis grow">{p.name}</div>
        <UndoRedo />
        {has && (
          <>
            <button className="btn sm desk-only" onClick={csv} disabled={!hist.length} title="The daily log as a spreadsheet">
              <Download size={15} /> Log
            </button>
            <button className="btn sm" onClick={() => void report()} disabled={busy} title="A report to send to the client or the office">
              <FileText size={15} /> {busy ? 'Making…' : 'Report'}
            </button>
            <button className="btn primary sm" data-edit onClick={() => setSheet('new')}>
              <CalendarCheck size={15} /> End of day
            </button>
          </>
        )}
      </div>
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 900 }}>
          <CompanyStrip phone />
          {!has || !pr ? (
            ro ? (
              <div className="card">
                <Empty icon={<ClipboardList size={26} />} title="No progress to show" text="Progress on the job has not been shared in this copy." />
              </div>
            ) : (
              <Start />
            )
          ) : (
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
                <div className="row wrap facts">
                  <div className="stat">
                    <b>{f.daysWorked}</b>
                    <span className="tiny muted">day{f.daysWorked === 1 ? '' : 's'} worked</span>
                  </div>
                  <div className="stat">
                    <b>{Math.round(f.hours)}</b>
                    <span className="tiny muted">hours logged</span>
                  </div>
                  <div className="stat">
                    <b>{f.rate > 0 ? `${f.rate.toFixed(1)}%` : '—'}</b>
                    <span className="tiny muted">a day, so far</span>
                  </div>
                  <div className="stat">
                    <b>{f.daysLeft === undefined ? '—' : f.daysLeft}</b>
                    <span className="tiny muted">working day{f.daysLeft === 1 ? '' : 's'} left</span>
                  </div>
                  <div className="stat">
                    <b className="nowrap">{f.finish && f.done < 99.5 ? fmtDate(f.finish).replace(/ \d{4}$/, '') : f.done >= 99.5 ? 'Done' : '—'}</b>
                    <span className="tiny muted">finish, at this rate</span>
                  </div>
                </div>
                <div className="row wrap" style={{ gap: 12 }}>
                  <div className="field" style={{ width: 170 }}>
                    <label htmlFor="pr-start">Started</label>
                    <input id="pr-start" type="date" value={pr.start ?? ''} onChange={(e) => mutate((d) => void (d.progress!.start = e.target.value || undefined))} />
                  </div>
                  <div className="field" style={{ width: 170 }}>
                    <label htmlFor="pr-due">Due to finish</label>
                    <input id="pr-due" type="date" value={pr.due ?? ''} onChange={(e) => mutate((d) => void (d.progress!.due = e.target.value || undefined))} />
                  </div>
                  <span className="grow" />
                  {!todayDone && f.done < 99.5 && (
                    <button className="btn primary lg" data-edit style={{ alignSelf: 'flex-end' }} onClick={() => setSheet('new')}>
                      <CalendarCheck size={18} /> Fill in today
                    </button>
                  )}
                </div>
                {f.daysWorked === 0 && <p className="small muted">Nothing logged yet. At the end of the first day, press “End of day” and slide each stage to where it stands.</p>}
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

              <div className="col gap8">
                <div className="row">
                  <h2 className="grow">Daily log</h2>
                  <button className="btn sm" onClick={() => setSheet('hours')} disabled={!hist.length}>
                    <Clock size={15} /> Timesheet
                  </button>
                  <button className="btn sm" onClick={csv} disabled={!hist.length}>
                    <Download size={15} /> Spreadsheet
                  </button>
                </div>
                {hist.length === 0 ? (
                  <div className="card">
                    <div className="empty">
                      <div className="ico">
                        <CalendarCheck size={24} />
                      </div>
                      <div className="bold" style={{ color: 'var(--text)' }}>
                        No days logged yet
                      </div>
                      <div style={{ maxWidth: 420 }}>Each entry records who was on the job, the hours, what was done and where every stage stood when you left.</div>
                    </div>
                  </div>
                ) : (
                  hist.map((d) => (
                    <div key={d.id} className="card tight day-card">
                      <div className="row" style={{ gap: 10 }}>
                        <div className="grow" style={{ minWidth: 0 }}>
                          <div className="bold">{fmtDate(d.date)}</div>
                          <div className="small muted ellipsis">
                            {[d.engineer, `${d.hours} h`, `${d.people} on the job`].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                        <div className="day-gain">
                          <b className={d.gained > 0.05 ? 'ok-text' : d.gained < -0.05 ? 'warn-text' : 'muted'}>
                            {d.gained > 0.05 ? '+' : d.gained < -0.05 ? '−' : ''}
                            {Math.abs(d.gained).toFixed(1)}%
                          </b>
                          <span className="tiny muted">to {pct(d.overall)}</span>
                        </div>
                        <button className="icon-btn sm" data-edit title="Correct this entry" aria-label={`Correct the entry for ${fmtDate(d.date)}`} onClick={() => setSheet(d.id)}>
                          <Pencil size={15} />
                        </button>
                        <button
                          className="icon-btn sm"
                          data-edit
                          title="Delete this entry"
                          aria-label={`Delete the entry for ${fmtDate(d.date)}`}
                          onClick={async () => {
                            if (await confirmDialog(`Delete the entry for ${fmtDate(d.date)}?`, 'The stages stay where they are now. You can undo this.')) {
                              mutate((x) => removeDay(x, d.id))
                              useStore.getState().toastUndo('Entry deleted')
                            }
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <ProgressBar value={d.overall} was={d.overall - Math.max(0, d.gained)} label={`The job at the end of ${fmtDate(d.date)}`} />
                      {d.notes && <p className="small day-notes">{d.notes}</p>}
                      {d.holdUps && (
                        <p className="small day-hold">
                          <b>Hold-ups / next:</b> {d.holdUps}
                        </p>
                      )}
                      <PhotosOn on={{ t: 'day', id: d.id }} />
                    </div>
                  ))
                )}
              </div>

              <p className="tiny faint">Progress is a judgement by the engineer on site, weighted by the size of each stage.</p>
            </>
          )}
        </div>
      </div>
      {sheet === 'hours' && pr && <TimeSheet onClose={() => setSheet(false)} />}
      {sheet === 'kind' && pr && <KindSheet pr={pr} onClose={() => setSheet(false)} />}
      {sheet && sheet !== 'hours' && sheet !== 'kind' && pr && <DaySheet day={sheet === 'new' ? undefined : pr.days.find((d) => d.id === sheet)} onClose={() => setSheet(false)} />}
      {editing && gs.find((g) => g.key === editing) && <StageEditor g={gs.find((g) => g.key === editing)!} onClose={() => setEditing(null)} />}
    </>
  )
}
