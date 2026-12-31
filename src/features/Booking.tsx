// The day a job is booked in for, and word to a client that a test is due. Both are sheets over whatever page is up, so
// that they can be come to from any list of jobs.

import { CalendarDays, CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { downloadText } from '../model/actions'
import { inOneLine } from '../model/address'
import { formTitle, nextWord } from '../certs/names'
import { alsoOn, putAwayToo } from '../model/today'
import { bookedDates, bookedWord, daysOf, dayTitle, dayWord } from '../model/dates'
import { fmtDate, localToday } from '../model/progress'
import { addDays } from '../model/quote'
import { useStore } from '../model/store'
import type { ProjectMeta } from '../model/types'
import { calendarFile } from '../platform/calendar'
import { Field, Modal, Num } from '../ui/kit'
import '../ui/arrange.css'
import { bookIn, jobSheet, run, shutJobSheet, useJobSheet } from './jobs'
import { CopyJob } from './NewJob'
import { SendWords } from './Words'

/** Whichever of the sheets about one job is up. */
export function JobSheetHost() {
  const up = useJobSheet((s) => s.up)
  const m = useStore((s) => (up ? s.index.find((x) => x.id === up.job) : undefined))
  if (!up || !m) return null
  if (up.does === 'book') return <Book key={m.id} m={m} />
  if (up.does === 'copy') return <CopyJob key={m.id} m={m} onClose={shutJobSheet} />
  return <Tell key={up.cert} m={m} certId={up.cert} line={up.line} />
}

function Book({ m }: { m: ProjectMeta }) {
  const index = useStore((s) => s.index)
  const today = localToday()
  const [day, setDay] = useState(m.booked?.day ?? '')
  const [days, setDays] = useState<number | undefined>(m.booked?.days ?? 1)
  const n = Math.max(1, Math.round(days ?? 1))
  const on = { day, ...(n > 1 ? { days: n } : {}) }
  const good = /^\d{4}-\d{2}-\d{2}$/.test(day)
  const also = good ? alsoOn(index, m.id, day, n) : []
  const last = good ? daysOf(on)[n - 1] : ''
  // the first few working days there are, to be tapped
  const soon = [1, 2, 3, 4, 5, 6, 7].map((i) => addDays(today, i)).filter((d) => ![0, 6].includes(new Date(`${d}T12:00:00`).getDay()))
  return (
    <Modal
      title={`Book in ${m.name || 'the job'}`}
      onClose={shutJobSheet}
      footer={
        <>
          {m.booked && (
            <button
              className="btn ghost"
              onClick={() => {
                shutJobSheet()
                run(bookIn(m, undefined))
              }}
            >
              Take the day off
            </button>
          )}
          <span className="grow" />
          <button className="btn" onClick={shutJobSheet}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!good}
            onClick={() => {
              shutJobSheet()
              run(bookIn(m, on))
            }}
          >
            Book it in
          </button>
        </>
      }
    >
      <div className="col gap12">
        <div className="grid c2 day-two">
          <Field label="Day">
            <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
          <Num label="For how many days" value={days} min={1} dp={0} onChange={setDays} />
        </div>
        <div className="chip-row" role="group" aria-label="One of the next few days">
          {soon.map((d) => (
            <button key={d} type="button" className={`find-chip ${d === day ? 'on' : ''}`} aria-pressed={d === day} onClick={() => setDay(d)}>
              {dayTitle(d, today)}
            </button>
          ))}
        </div>
        {n > 1 && good && <p className="small muted">Until {fmtDate(last)}{last !== addDays(day, n - 1) ? ', with weekends left out' : ''}.</p>}
        {also.length > 0 && (
          <div className="note-line soft">
            <span className="small">
              Also booked in then: {also.slice(0, 3).map((x) => `${x.name} (${bookedWord(x.booked!, today)})`).join(', ')}
              {also.length > 3 ? ` and ${also.length - 3} more` : ''}.
            </span>
          </div>
        )}
        {good && (
          <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => void downloadText(calendarFile(bookedDates({ ...m, booked: on })), 'booked-in.ics', 'text/calendar')}>
            <CalendarPlus size={16} /> Put it in my calendar
          </button>
        )}
      </div>
    </Modal>
  )
}

/** The day a job is booked in for, beside its stage: pressed to put one in, or to change it. */
export function BookedFor({ m }: { m: Pick<ProjectMeta, 'id' | 'booked'> }) {
  return (
    <button type="button" className="btn booked-for" onClick={() => jobSheet({ does: 'book', job: m.id })}>
      <CalendarDays size={16} /> <span className="ellipsis">{m.booked ? bookedWord(m.booked, localToday()).replace(/^./, (c) => c.toUpperCase()) : 'Put a day to it'}</span>
    </button>
  )
}

/** Word to a client that the next inspection, service or test is due, ready to be sent however suits. */
function Tell({ m, certId, line }: { m: ProjectMeta; certId?: string; line?: string }) {
  const company = useStore((s) => s.settings.company)
  const c = m.certs?.find((x) => x.id === certId)
  const today = localToday()
  const name = c?.client || m.clientName
  const where = inOneLine(c?.address ?? m.siteAddress)
  const what = c ? nextWord(c.formId) : 'inspection'
  const [text, setText] = useState(() =>
    [
      name.trim() ? `Hello ${name.trim()},` : 'Hello,',
      `Your ${c ? formTitle(c.formId) : 'certificate'}${c?.no ? ` (${c.no})` : ''}${where ? ` for ${where}` : ''} says the next ${what} ${c?.due && c.due < today ? 'was' : 'is'} due by ${c?.due ? fmtDate(c.due) : 'now'}. Would you like me to book it in?`,
      [company.name, company.phone].map((x) => x.trim()).filter(Boolean).join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n'),
  )
  /** Told: the line has done its job. The certificate still says when it is due. */
  const told = () => {
    shutJobSheet()
    if (line) useStore.getState().changeSettings('Put away. It is still under Certs, by the day it is due', (s) => void (s.putBy = putAwayToo(s.putBy, line)))
  }
  return (
    <Modal title={c?.due ? `Next ${what} ${c.due < today ? 'was due' : 'due'} ${dayWord(c.due, today)}` : `Next ${what}`} onClose={shutJobSheet}>
      <SendWords name={name} text={text} onText={setText} phone={m.client?.phone} email={m.client?.email} subject={what === 'inspection' ? 'Your next electrical inspection' : `Your next ${what}`} onSent={told} />
    </Modal>
  )
}
