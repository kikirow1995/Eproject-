// Everything written down on the job, on one screen: notes, things to do,
// what is being waited on and snags — each pinned to the room, circuit or item
// it is about — together with the remarks typed against items, the observations
// on the plan and the hold-ups from the daily log. Tick them off as they are
// dealt with, or go straight to the place each is about.

import { CalendarPlus, Check, Eye, Footprints, MapPin, NotebookText, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { downloadText, safeName } from '../model/actions'
import { noteDates } from '../model/dates'
import { NOTE_KIND, ago, allNotes, setDone, setRemark, waitingOn, type NoteView } from '../model/notes'
import { readOnly, useProject, useStore } from '../model/store'
import { today } from '../model/ops'
import type { NoteKind } from '../model/types'
import { calendarFile } from '../platform/calendar'
import { OBS_COLOR } from '../plan/symbols'
import { Empty, Field, Modal, Seg, fmtDate } from '../ui/kit'
import { ObsEditor } from './Inspector'
import { NoteEditor, QuickNote } from './NoteBits'
import { CompanyStrip } from '../ui/Company'

type Show = 'open' | 'all' | 'done'
type KindFilter = 'any' | NoteKind | 'issue' | 'remark'

const act = () => useStore.getState()

function RemarkEditor({ v, onClose }: { v: NoteView; onClose: () => void }) {
  const [text, setText] = useState(v.text)
  return (
    <Modal
      title={`Remarks — ${v.about || 'the job'}`}
      onClose={onClose}
      footer={
        <button className="btn primary" onClick={onClose}>
          Done
        </button>
      }
    >
      <Field label="Remarks" hint="The same text as in the remarks box of its own panel.">
        <textarea
          rows={5}
          value={text}
          autoFocus
          onChange={(e) => {
            setText(e.target.value)
            act().mutate((d) => setRemark(d, v.on, e.target.value), `rm${v.key}`)
          }}
        />
      </Field>
    </Modal>
  )
}

function NoteCard({ v, ro, mark, onOpen }: { v: NoteView; ro: boolean; mark: boolean; onOpen: (v: NoteView) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (mark) ref.current?.scrollIntoView({ block: 'center' })
  }, [mark])
  const kind = v.kind === 'issue' ? undefined : NOTE_KIND[v.kind]
  const color = v.source === 'issue' ? OBS_COLOR[v.code ?? 'NOTE'] : kind?.color
  const tickable = !ro && ((v.source === 'notebook' && v.kind !== 'note') || (v.source === 'issue' && v.code !== 'NOTE'))
  const tick = () => {
    if (v.source === 'notebook') act().mutate((d) => setDone(d, v.id, !v.done))
    else if (v.source === 'issue')
      act().mutate((d) => {
        const o = d.observations.find((x) => x.id === v.id)
        if (o) o.resolved = !o.resolved
      })
  }
  const late = v.due && v.open && v.due < today()
  return (
    <div ref={ref} className={`note-card ${v.done ? 'done' : ''} ${mark ? 'mark' : ''}`} style={{ ['--k' as string]: color }} onClick={() => onOpen(v)}>
      {tickable ? (
        <button
          className={`note-tick ${v.done ? 'on' : ''}`}
          onClick={(e) => {
            e.stopPropagation()
            tick()
          }}
          aria-label={v.done ? 'Mark as not done' : 'Mark as done'}
          title={v.done ? 'Done — tap to bring it back' : 'Tick it off'}
        >
          {v.done && <Check size={15} />}
        </button>
      ) : (
        <span className="note-dot" />
      )}
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="note-text">{v.text || <span className="muted">Nothing written yet</span>}</div>
        <div className="note-meta">
          <span className="note-tag">{v.source === 'issue' ? (v.code === 'NOTE' ? 'Note on the plan' : `Issue ${v.code}`) : v.source === 'remark' ? 'Remark' : v.source === 'day' ? 'Daily log' : v.kind === 'waiting' ? `Waiting on ${v.who ?? 'someone'}` : kind?.label}</span>
          {(v.about || v.where) && (
            <span className="ellipsis">
              <MapPin size={12} style={{ verticalAlign: -2 }} /> {[v.about, v.where].filter(Boolean).join(' · ')}
            </span>
          )}
          {v.due && <span className={late ? 'bad-text bold' : ''}>{late ? 'overdue, was due' : v.due === today() ? 'due today,' : 'due'} {fmtDate(v.due)}</span>}
          {v.when && <span>{v.source === 'day' ? fmtDate(v.when) : ago(v.when)}</span>}
          {v.by && <span>{v.by}</span>}
          {v.client && v.source === 'notebook' && (
            <span title="The client sees this note">
              <Eye size={12} style={{ verticalAlign: -2 }} /> client
            </span>
          )}
        </div>
      </div>
      {v.target && (
        <>
          <button
            className="icon-btn sm"
            title="Show it on the plan"
            aria-label="Show it on the plan"
            onClick={(e) => {
              e.stopPropagation()
              act().goTo(v.target!)
            }}
          >
            <MapPin size={16} />
          </button>
          <button
            className="icon-btn sm"
            title="Teleport there in 3D"
            aria-label="Teleport there in 3D"
            onClick={(e) => {
              e.stopPropagation()
              act().goTo(v.target!, true)
            }}
          >
            <Footprints size={16} />
          </button>
        </>
      )}
    </div>
  )
}

export function NotesTab() {
  const p = useProject()
  const ro = useStore(readOnly)
  const marked = useStore((s) => s.ui.noteId)
  const [show, setShow] = useState<Show>('open')
  const [kind, setKind] = useState<KindFilter>('any')
  const [who, setWho] = useState<string>()
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<NoteView>()
  const all = useMemo(() => allNotes(p), [p])
  const waiting = useMemo(() => waitingOn(p), [p])
  const dates = useMemo(() => noteDates(p), [p])
  const nOpen = all.filter((v) => v.open).length
  const nDone = all.filter((v) => v.done).length

  // brought here to look at one note, or one has just been added: make sure it is in the list
  useEffect(() => {
    if (!marked) return
    const v = all.find((x) => x.key === marked)
    if (v && (show === 'open' ? !v.open : show === 'done' && !v.done)) setShow('all')
    setKind('any')
    setWho(undefined)
    setQ('')
    const t = setTimeout(() => act().setUi({ noteId: undefined }), 2600)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marked])

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return all.filter((v) => {
      // looked for by its words, it is found whether or not it is done with
      if (!s && show === 'open' && !v.open) return false
      if (!s && show === 'done' && !v.done) return false
      if (kind !== 'any') {
        if (kind === 'issue' ? v.source !== 'issue' : kind === 'remark' ? v.source !== 'remark' : v.kind !== kind || v.source === 'issue' || v.source === 'remark') return false
      }
      if (who && (v.who?.trim() || 'Someone') !== who) return false
      if (s && !`${v.text} ${v.about} ${v.where} ${v.who ?? ''} ${v.by ?? ''}`.toLowerCase().includes(s)) return false
      return true
    })
  }, [all, show, kind, who, q])

  const open = (v: NoteView) => {
    if (ro) {
      if (v.target) act().goTo(v.target)
      return
    }
    if (v.source === 'day') act().setUi({ tab: 'progress' })
    else setEditing(v)
  }
  const cur = editing && all.find((x) => x.key === editing.key)

  return (
    <>
      <div className="topbar">
        <div className="title ellipsis">Notes</div>
        <span className="grow" />
        <Seg<Show>
          value={show}
          onChange={setShow}
          options={[
            { value: 'open', label: `To deal with${nOpen ? ` ${nOpen}` : ''}` },
            { value: 'all', label: 'All' },
            { value: 'done', label: `Done${nDone ? ` ${nDone}` : ''}` },
          ]}
        />
      </div>
      <div className="page">
        <div className="page-inner col gap12" style={{ maxWidth: 900 }}>
          <CompanyStrip phone />
          {!ro && <QuickNote pick onAdded={(n) => act().setUi({ noteId: `n:${n.id}` })} />}
          <div className="row wrap" style={{ gap: 6 }}>
            <div className="find-box" style={{ flex: '1 1 200px', maxWidth: 320 }}>
              <Search size={15} className="find-glass" />
              <input className="input" placeholder="Search the notes" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the notes" data-free />
              {q && (
                <button className="icon-btn sm find-clear" onClick={() => setQ('')} aria-label="Clear">
                  <X size={14} />
                </button>
              )}
            </div>
            {dates.length > 0 && !ro && (
              <button className="icon-btn" title="Put these dates in your calendar" aria-label="Put these dates in your calendar" onClick={() => downloadText(calendarFile(dates), `${safeName(p.name)}-to-do.ics`, 'text/calendar')}>
                <CalendarPlus size={18} />
              </button>
            )}
            <div className="find-chips" style={{ padding: 0, flex: '1 1 auto' }}>
              {(
                [
                  ['any', 'Everything'],
                  ['todo', 'To do'],
                  ['waiting', 'Waiting on'],
                  ['snag', 'Snags'],
                  ['note', 'Notes'],
                  ['issue', 'Issues'],
                  ['remark', 'Remarks'],
                ] as [KindFilter, string][]
              ).map(([id, label]) => (
                <button key={id} className={`find-chip ${kind === id ? 'on' : ''}`} onClick={() => (setKind(id), setWho(undefined))}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {waiting.length > 0 && show !== 'done' && (
            <div className="row wrap" style={{ gap: 6 }}>
              <span className="tiny faint">Waiting on</span>
              {waiting.map((w) => (
                <button key={w.who} className={`find-chip ${who === w.who ? 'on' : ''}`} style={{ ['--k' as string]: NOTE_KIND.waiting.color }} onClick={() => (setWho(who === w.who ? undefined : w.who), setKind('any'))}>
                  {w.who}
                  <b>{w.n}</b>
                </button>
              ))}
            </div>
          )}
          {list.length === 0 ? (
            all.length === 0 ? (
              <Empty icon={<NotebookText size={26} />} title="Nothing written down yet" text="Leave a note on the job, or on any room, circuit, item or asset from its own panel. Notes that ask for something — a thing to do, something you are waiting on, a snag — stay on this list until they are ticked off." />
            ) : (
              <div className="card muted">{q.trim() ? `No note here says “${q.trim()}”.` : show === 'open' && kind === 'any' && !who ? 'Nothing left to deal with.' : 'Nothing of that kind here.'}</div>
            )
          ) : (
            <div className="col" style={{ gap: 6 }}>
              {list.map((v) => (
                <NoteCard key={v.key} v={v} ro={ro} mark={marked === v.key} onOpen={open} />
              ))}
            </div>
          )}
        </div>
      </div>
      {cur?.source === 'notebook' && <NoteEditor id={cur.id} onClose={() => setEditing(undefined)} />}
      {cur?.source === 'remark' && <RemarkEditor v={cur} onClose={() => setEditing(undefined)} />}
      {cur?.source === 'issue' && (
        <Modal title="Issue" onClose={() => setEditing(undefined)}>
          <div className="col gap12">
            <ObsEditor key={cur.id} id={cur.id} />
          </div>
        </Modal>
      )}
    </>
  )
}
