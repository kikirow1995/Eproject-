// Clocking out, and recording how a job stands: completed or not, a note, photos, and a signature.

import { Camera, Check, CircleCheck, Clock, ImagePlus, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { clockOff, clockOn, useOn, usual, wrapUp } from '../data/acts'
import { addFile } from '../data/files'
import { add, del, listOf, set, useChoices, useCp, useMe, useRow, useRows } from '../data/store'
import { isFor, periodOf, resultFor, stepsFor, tidy } from '../model/bonus'
import { isHourly } from '../model/charge'
import { TIME_KIND } from '../model/choices'
import { breakFor, leftOn } from '../model/hours'
import { called, goesOn } from '../model/jobs'
import { measure } from '../model/measure'
import { pounds } from '../model/money'
import { sceneCalled } from '../model/scenes'
import type { ID, Job, Outcome } from '../model/types'
import { dayOf, endsAt, nextDay, saying, span, timeOf, today } from '../model/when'
import { Tag } from '../ui/brand'
import { BonusTrack } from '../ui/bonusbits'
import { Area, Btn, Chip, Field, Named, Note, Pick, Sheet, Tick, Toggle, useNow, useSome } from '../ui/kit'
import { useClientOf } from '../ui/jobbits'
import { close, open, oops, say, useShut } from '../ui/nav'
import { AddPhotos, isPhoto, Shots, Sign } from '../ui/photos'
import { tickScene, useWorks } from '../ui/scenes'
import { AfterVisit } from './Charges'
import { NotYet } from './Missing'
import { Breaks, TimeForm } from './Times'

const REASONS = ['Awaiting parts', 'Ran out of time', 'No access', 'Further fault found', 'Stopped at customer’s request']

/** The job has been completed: its number, and what that does for their bonus. */
function Completed({ job }: { job: Job }) {
  const all = useCp((s) => s.all)
  const me = useMe()
  const c = useClientOf(job)
  const b = listOf(all, 'bonuses').find((x) => x.active && x.metric === 'jobs' && x.who === 'each' && isFor(x, me))
  const p = b && periodOf(b.period, today())
  const r = b && p && resultFor(b, me.id, measure(all, p.from, p.to), { targets: listOf(all, 'targets'), counts: listOf(all, 'counts'), answers: [], ticks: [] }, p)
  return (
    <Sheet mid title="Job completed" loses={false} foot={<Btn as="lead" onClick={close}>Done</Btn>}>
      <div className="cp-row" style={{ gap: 14 }}>
        <span className="cp-done-mark"><Check size={17} /></span>
        <div className="cp-grow">
          <div className="cp-b">{called(job, c)}</div>
          <div className="cp-2 cp-sm">{[job.number, c?.name].filter(Boolean).join(' · ')}</div>
        </div>
      </div>
      <p className="cp-2">{me.boss ? 'The job is ready to review.' : 'Your manager has been notified.'}</p>
      {b && r && (
        <div>
          <div className="cp-row far" style={{ marginBottom: 9 }}>
            <span className="cp-b">{Math.round(r.value)} {r.value === 1 ? 'job' : 'jobs'} completed this {b.period}</span>
            <span className="cp-2 cp-sm">{r.next ? `${Math.ceil(r.toGo)} more for ${pounds(b.pays === 'sum' ? r.pence + r.next.pence : r.next.pence)}` : r.pence ? `${pounds(r.pence)} earned` : ''}</span>
          </div>
          <BonusTrack b={b} steps={tidy(stepsFor(b, me.id, listOf(all, 'targets')))} value={r.value} />
        </div>
      )}
      <NotYet job={job.id} invoice />
    </Sheet>
  )
}

export function ClockOff() {
  const on = useOn()
  const job = useRow('jobs', on?.job_id)
  if (!on) return null
  return job ? <WrapUp job={job} /> : <JustStop />
}

function useStop(starts: string | undefined) {
  const now = useNow()
  const long = starts ? (now - Date.parse(starts)) / 3600000 : 0
  const forgot = !!starts && leftOn(starts, now)
  /** The time they put in. Without one, it is now. */
  const [put, setPut] = useState<string | undefined>(forgot ? '' : undefined)
  const [rested, setRest] = useState<number>()
  const ends = !starts ? undefined : put === undefined ? new Date(now).toISOString() : put ? endsAt(starts, put, now + 60000) : undefined
  const hours = starts && ends ? (Date.parse(ends) - Date.parse(starts)) / 3600000 : 0
  const usually = usual().break_mins
  const rest = rested ?? breakFor(hours, usually)
  const wrong = ends && hours <= 0 ? 'This is before your start time.' : ends && Date.parse(ends) > now + 60000 ? 'This time is in the future.' : undefined
  const allBreak = !wrong && rest > 0 && hours * 60 <= rest
  return { forgot, until: put ?? timeOf(new Date(now)), now: put === undefined, /** They could have been at it all night, and have stopped only now. */ could: long <= 18, rest, setRest, usually, ends, wrong, allBreak, ok: !!ends && !wrong && !allBreak, set: setPut }
}
function Stopped({ s, starts }: { s: ReturnType<typeof useStop>; starts: string }) {
  return (
    <div className="cp-col">
      {s.forgot && <Note>You have been clocked in since {timeOf(starts)} {saying(dayOf(starts))}. Enter the time you finished.</Note>}
      <div className="cp-row wrap" style={{ gap: 14, alignItems: 'flex-start' }}>
        <div style={{ width: s.forgot && s.could ? 'auto' : 132 }}>
          <Field label="Finish time" bad={s.wrong} hint={s.ends && nextDay(starts, s.ends)}>
            {(id) => (
              <div className="cp-row tight">
                <input id={id} type="time" className="cp-input cp-num" style={{ width: 132 }} value={s.until} onChange={(e) => s.set(e.target.value)} />
                {s.forgot && s.could && <Chip on={s.now} press={() => s.set(undefined)}>Just now</Chip>}
              </div>
            )}
          </Field>
        </div>
        <div style={{ flex: '1 1 200px' }}>
          <Named label="Unpaid breaks">
            <Breaks value={s.rest} set={s.setRest} usually={s.usually} />
            {s.allBreak && <div className="cp-hint bad" role="alert">The break is as long as the time worked.</div>}
          </Named>
        </div>
      </div>
    </div>
  )
}

function JustStop() {
  const on = useOn()!
  const s = useStop(on.starts)
  return (
    <Sheet
      title="Clock out"
      foot={
        <Btn
          as="lead"
          big
          disabled={!s.ok}
          onClick={() => {
            close()
            const act = clockOff({ ends: s.ends, break_mins: s.rest })
            say(`Clocked out. ${span((Date.parse(s.ends!) - Date.parse(on.starts)) / 3600000 - s.rest / 60)} recorded.`, { name: 'Undo', act })
          }}
        >
          Clock out
        </Btn>
      }
    >
      <p className="cp-2">
        {TIME_KIND[on.kind]}{!s.forgot && `, clocked in at ${timeOf(on.starts)}.`}
      </p>
      <Stopped s={s} starts={on.starts} />
    </Sheet>
  )
}

/** How a job went. If they are clocked on to it, that is where they stop as well. */
export function WrapUp({ job: given, as }: { job: Job; as?: Outcome }) {
  const job = useRow('jobs', given.id) ?? given
  const on = useOn()
  const here = on?.job_id === job.id ? on : undefined
  const me = useMe()
  const c = useClientOf(job)
  const choices = useChoices()
  const [how, setHow] = useState<Outcome | 'later' | undefined>(as)
  const [note, setNote] = useState('')
  const [why, setWhy] = useState('')
  const [ticked, setTicked] = useState<string[]>([])
  const [signing, setSigning] = useState(false)
  const [signed, setSigned] = useState<Blob | null>(null)
  const [signer, setSigner] = useState(c?.contact || c?.name || '')
  const [busy, setBusy] = useState(false)
  const s = useStop(here?.starts)
  const files = useRows('files')
  const visits = useRows('visits')
  const photos = useMemo(() => files.filter((f) => f.job_id === job.id && isPhoto(f)).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)), [files, job.id])
  const tasks = useRows('tasks').filter((t) => t.job_id === job.id && !t.done_at)
  const scenes = useWorks(job.id).flatMap((w) => (w.closed ? [] : w.scenes.flatMap((s, i) => (s.done_at ? [] : [{ s, n: i + 1 }]))))
  const words = [why, note.trim()].filter(Boolean).join('. ')
  const ready = !!how && (!here || s.ok) && (how !== 'unfinished' || !!words)
  const shut = useShut()
  const save = async () => {
    if (!ready) return
    setBusy(true)
    try {
      if (how === 'later') {
        const said = note.trim() && add('notes', { job_id: job.id, text: note.trim() })
        const back = clockOff({ ends: s.ends, break_mins: s.rest, note: note.trim() })
        shut()
        return say('Clocked out', { name: 'Undo', act: () => (back(), said && del('notes', said)) })
      }
      if (signed) await addFile(new File([signed], 'Signature.png', { type: 'image/png' }), { job_id: job.id }, 'signature', { caption: signer.trim() })
      const more = !!here && goesOn(visits, job.id, s.ends ?? new Date().toISOString())
      wrapUp(job, how as Outcome, words, { ends: s.ends, break_mins: s.rest, ticked: how === 'finished' ? choices.wrap.filter((w) => ticked.includes(w)) : [] })
      shut()
      // what to charge is the next thing they will want to know
      if (me.boss && isHourly(useCp.getState().all.money[job.id])) open(<AfterVisit job={job.id} done={how === 'finished'} day={here && dayOf(here.starts)} />)
      else if (how === 'finished') open(<Completed job={{ ...job, status: 'finished' }} />)
      else say(more ? 'Saved. The next visit is already scheduled.' : me.boss ? 'Saved. A return visit is required.' : 'Saved. Your manager has been told that a return visit is required.')
    } catch (e) {
      oops(e)
      setBusy(false)
    }
  }
  return (
    <Sheet
      title={how === 'finished' ? 'Complete job' : here ? 'Clock out' : 'Update job status'}
      more={<Tag>{job.number}</Tag>}
      foot={
        how && (
          <Btn as="lead" big busy={busy} disabled={!ready} onClick={() => void save()}>
            {how === 'finished' ? 'Complete job' : how === 'unfinished' ? 'Save as incomplete' : 'Clock out'}
          </Btn>
        )
      }
    >
      {here && s.forgot && !how && <Note>You have been clocked in to this job since {timeOf(here.starts)} {saying(dayOf(here.starts))}. Clock out of it before you clock in to another.</Note>}
      <div className="cp-field">
        <span className="cp-label">Job status</span>
        <div className="cp-how" role="radiogroup" aria-label="Job status">
          <button type="button" role="radio" aria-checked={how === 'finished'} onClick={() => setHow('finished')}>
            <CircleCheck size={17} />
            <b>Completed</b>
            <span>All work is finished</span>
          </button>
          <button type="button" role="radio" className="no" aria-checked={how === 'unfinished'} onClick={() => setHow('unfinished')}>
            <RotateCcw size={17} />
            <b>Incomplete</b>
            <span>A return visit is needed</span>
          </button>
          {here && (
            <button type="button" role="radio" className="later" aria-checked={how === 'later'} onClick={() => setHow('later')}>
              <Clock size={17} />
              <b>Continuing later</b>
              <span>Clock out and leave the job in progress</span>
            </button>
          )}
        </div>
      </div>
      {here && how && <Stopped s={s} starts={here.starts} />}
      {how === 'unfinished' && (
        <div className="cp-field">
          <span className="cp-label">Reason</span>
          <Pick label="Reason" value={why} set={setWhy} options={REASONS} />
        </div>
      )}
      {how && (
        <Area
          label={how === 'finished' ? 'Completion notes' : how === 'unfinished' ? 'Outstanding work' : 'Note'}
          optional={how !== 'unfinished' || !!why}
          value={note}
          set={setNote}
          placeholder={how === 'unfinished' ? 'What still needs to be done, and any parts required' : 'Work carried out and anything the office should know'}
        />
      )}
      {how && how !== 'later' && (
        <div className="cp-field">
          <span className="cp-label">Photos{how === 'finished' && !photos.some((f) => f.kind === 'after') && <span className="cp-3">No completion photos added</span>}</span>
          <div className="cp-btns">
            <AddPhotos where={{ job_id: job.id }} kind={how === 'finished' ? 'after' : 'during'} camera>
              <Camera size={16} />
              Take photo
            </AddPhotos>
            <AddPhotos where={{ job_id: job.id }} kind={how === 'finished' ? 'after' : 'during'}>
              <ImagePlus size={16} />
              Upload photos
            </AddPhotos>
          </div>
          {photos.length > 0 && <Shots files={photos.slice(0, 6)} />}
        </div>
      )}
      {how === 'finished' && (
        <>
          {(choices.wrap.length > 0 || tasks.length > 0 || scenes.length > 0) && (
            <div className="cp-field">
              <span className="cp-label">Completion checklist</span>
              <div>
                {scenes.map(({ s, n }) => (
                  <Tick key={s.id} on={false} set={() => tickScene(s, true)}>
                    {sceneCalled(s, n)}
                  </Tick>
                ))}
                {tasks.map((t) => (
                  <Tick key={t.id} on={false} set={() => set('tasks', t.id, { done_at: new Date().toISOString() })}>
                    {t.text}
                  </Tick>
                ))}
                {choices.wrap.map((w) => (
                  <Tick key={w} on={ticked.includes(w)} set={(v) => setTicked(v ? [...ticked, w] : ticked.filter((x) => x !== w))}>
                    <span className="cp-strike">{w}</span>
                  </Tick>
                ))}
              </div>
            </div>
          )}
          <Toggle on={signing} set={setSigning} hint="The customer signs on screen to accept the completed work.">
            Customer signature
          </Toggle>
          {signing && (
            <div className="cp-col">
              <Field label="Name of signatory">{(id) => <input id={id} className="cp-input" value={signer} onChange={(e) => setSigner(e.target.value)} />}</Field>
              <Sign got={setSigned} />
            </div>
          )}
        </>
      )}
      {!here && how && me && <PutHours job={job} how={how} />}
    </Sheet>
  )
}
/** Not clocked in to it: they can still add the time they were there. */
function PutHours({ job, how }: { job: Job; how: string }) {
  const mine = useRows('times').some((t) => t.job_id === job.id && dayOf(t.starts) === today())
  if (mine || how === 'later') return null
  return (
    <div className="cp-row far">
      <p className="cp-hint">You were not clocked in to this job today.</p>
      <Btn small onClick={() => open(<TimeForm job={job.id} />)}>Add time</Btn>
    </div>
  )
}

/** What to clock in to: today's jobs, any other they have been given, or something that is not a job. */
export function ClockOnTo({ jobs, rest, instead, other }: { jobs: Job[]; rest: Job[]; /** They are clocked in to something, which stops. */ instead?: boolean; /** They asked for something that is not a job, so that comes before the jobs. */ other?: boolean }) {
  const [shown, more] = useSome(rest, 6)
  const pick = (job: ID | null, kind?: 'yard' | 'travel' | 'training') => {
    close()
    clockOn(job, kind)
  }
  const away = (
    <div className="cp-col tight">
      <span className="cp-label">Other activity</span>
      <div className="cp-btns">
        <Btn onClick={() => pick(null, 'travel')}>{TIME_KIND.travel}</Btn>
        <Btn onClick={() => pick(null, 'yard')}>{TIME_KIND.yard}</Btn>
        <Btn onClick={() => pick(null, 'training')}>{TIME_KIND.training}</Btn>
      </div>
    </div>
  )
  return (
    <Sheet title={instead ? 'Switch job' : 'Clock in'}>
      {instead && <p className="cp-2 cp-sm">You will be clocked out of your current activity and clocked in to your selection.</p>}
      {other && away}
      {jobs.length > 0 && <div className="cp-col tight">
        <span className="cp-label">Scheduled today</span>
        {jobs.map((j) => (
          <PickJob key={j.id} job={j} press={() => pick(j.id)} />
        ))}
      </div>}
      {rest.length > 0 && <div className="cp-col tight">
        <span className="cp-label">Other assigned jobs</span>
        {shown.map((j) => (
          <PickJob key={j.id} job={j} press={() => pick(j.id)} />
        ))}
        {more}
      </div>}
      {!other && away}
    </Sheet>
  )
}
function PickJob({ job, press }: { job: Job; press: () => void }) {
  const c = useClientOf(job)
  return (
    <button type="button" className="cp-pick" onClick={press}>
      <span className="cp-grow">
        <span className="cp-b cp-cut2">{called(job, c)}</span>
        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>{c?.name ?? job.site}</span>
      </span>
      <Tag>{job.number}</Tag>
    </button>
  )
}
