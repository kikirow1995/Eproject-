// Everything found and everything written down on the job, on one screen: the
// faults the app can see, the observations for the report — whether they are on
// the job or only on a certificate — and the notes, things to do, hold-ups and
// snags, each pinned to what it is about. Tick them off as they are dealt with,
// or, where the job is drawn, go straight to the place each is about.

import { CalendarPlus, Check, Eye, FileText, Footprints, MapPin, NotebookText, Plus, Search, Share2, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { downloadText, safeName } from '../model/actions'
import { noteDates } from '../model/dates'
import { NOTE_KIND, ago, allNotes, dropLine, setDealt, setDone, waitingOn, type NoteView } from '../model/notes'
import { readOnly, useProject, useStore, type UI } from '../model/store'
import { addObservation, today } from '../model/ops'
import { calendarFile } from '../platform/calendar'
import { OBS_COLOR } from '../plan/symbols'
import { Empty, Modal, Seg, fmtDate } from '../ui/kit'
import { FaultCard, useFaults } from './Faults'
import { ExplainList } from './ExplainBits'
import { ObsEditor } from './Inspector'
import { NoteEditor, QuickNote, Remarks } from './NoteBits'
import { SharedWith } from './SharedWith'
import { shareIt } from './shareNote'
import { CompanyStrip } from '../ui/Company'
import { PutAway, ScaleOffer } from '../ui/Heed'
import { putAway } from '../model/away'
import { keepCode } from '../certs/schema'
import { Some } from '../ui/Arrange'
import { UndoRedo } from '../ui/Undo'

type Show = 'open' | 'all' | 'done'
type KindFilter = NonNullable<UI['noteShow']>

const act = () => useStore.getState()

function RemarkEditor({ v, onClose }: { v: NoteView; onClose: () => void }) {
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
      <Remarks on={v.on} alone onMoved={onClose} />
    </Modal>
  )
}

function NoteCard({ v, ro, mark, onOpen }: { v: NoteView; ro: boolean; mark: boolean; onOpen: (v: NoteView) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (mark) ref.current?.scrollIntoView({ block: 'center' })
  }, [mark])
  const kind = v.kind === 'issue' ? undefined : NOTE_KIND[v.kind]
  const drawn = useStore((s) => !s.project?.only)
  const color = v.source === 'issue' || v.source === 'cert' ? OBS_COLOR[v.code || 'NOTE'] : kind?.color
  const tickable = !ro && ((v.source === 'notebook' && v.kind !== 'note') || (v.source === 'issue' && v.code !== 'NOTE') || v.source === 'cert')
  const tick = () => {
    if (v.source === 'notebook') act().mutate((d) => setDone(d, v.id, !v.done))
    else if (v.source === 'issue')
      act().mutate((d) => {
        const o = d.observations.find((x) => x.id === v.id)
        if (o) o.resolved = !o.resolved
      })
    else if (v.source === 'cert') act().mutate((d) => setDealt(d, v.id, v.text, !v.done))
  }
  // what an issued certificate says stays said, and the daily log is changed on its own page
  const issued = useStore((s) => v.source === 'cert' && s.project?.certificates.find((c) => c.id === v.id)?.status === 'issued')
  const canDrop = !ro && v.source !== 'day' && !issued
  const mine = !ro && v.source === 'notebook'
  const late = v.due && v.open && v.due < today()
  return (
    <div ref={ref} className={`note-card wraps ${v.done ? 'done' : ''} ${mark ? 'mark' : ''}`} style={{ ['--k' as string]: color }} onClick={() => onOpen(v)}>
      <div className="note-main">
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
            <span className="note-tag">{v.source === 'issue' || v.source === 'cert' ? (v.code === 'NOTE' ? 'Note on the plan' : v.code ? `Observation ${v.code}` : 'Observation, no code yet') : v.source === 'remark' ? 'Remark' : v.source === 'day' ? 'Daily log' : v.kind === 'waiting' ? `Waiting on ${v.who ?? 'someone'}` : kind?.label}</span>
            {(v.about || v.where) && (
              <span className="note-where">
                <MapPin size={12} /> <span className="two-lines">{[v.about, v.where].filter(Boolean).join(' · ')}</span>
              </span>
            )}
            {v.due && <span className={late ? 'bad-text bold' : ''}>{late ? 'overdue, was due' : v.due === today() ? 'due today,' : 'due'} {fmtDate(v.due)}</span>}
            {v.when && <span>{v.source === 'day' ? fmtDate(v.when) : ago(v.when)}</span>}
            {v.by && <span>{v.by}</span>}
            {v.client && !ro && (v.source === 'notebook' || v.source === 'remark') && (
              <span title={`The client sees this ${v.source === 'remark' ? 'remark' : 'note'}`}>
                <Eye size={12} style={{ verticalAlign: -2 }} /> client
              </span>
            )}
            {mine && <SharedWith id={v.id} />}
          </div>
        </div>
      </div>
      <div className="note-do">
        {v.on.t === 'cert' && (
          <button
            className="icon-btn sm"
            title="Open the certificate"
            aria-label="Open the certificate"
            onClick={(e) => {
              e.stopPropagation()
              act().jump({ tab: 'certs', certId: v.on.id })
            }}
          >
            <FileText size={16} />
          </button>
        )}
        {drawn && v.target && (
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
        {mine && (
          <button
            className="icon-btn sm"
            title="Share this note"
            aria-label="Share this note"
            onClick={(e) => {
              e.stopPropagation()
              shareIt({ kind: 'note', id: v.id })
            }}
          >
            <Share2 size={16} />
          </button>
        )}
        {canDrop && (
          <button
            className="icon-btn sm"
            title="Delete it"
            aria-label="Delete it"
            onClick={(e) => {
              e.stopPropagation()
              act().mutate((d) => {
                const c = v.source === 'cert' ? d.certificates.find((x) => x.id === v.id) : undefined
                const was = c && (c.data.obs as { item?: string }[] | undefined)?.map((o) => o.item)
                dropLine(d, v)
                // the item on the inspection schedule it was made against follows
                if (c) for (const item of new Set(was)) keepCode(c.data, item)
              })
              act().toastUndo(v.source === 'remark' ? 'Remark cleared' : v.source === 'notebook' ? 'Note deleted' : 'Observation deleted')
            }}
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
    </div>
  )
}

/** One that was opened and never written in is not left behind for the next report. */
function dropBlank(id: string) {
  const o = act().project?.observations.find((x) => x.id === id)
  if (!o || o.text.trim() || o.where.trim() || o.x !== undefined || act().project?.photos?.some((x) => x.on.t === 'obs' && x.on.id === id)) return
  act().mutate((d) => void (d.observations = d.observations.filter((x) => x.id !== id)))
}

export function NotesTab() {
  const p = useProject()
  const ro = useStore(readOnly)
  const marked = useStore((s) => s.ui.noteId)
  const [show, setShow] = useState<Show>('open')
  const drawn = !p.only
  /** Only what one other engineer has shared is here: there is nothing to pick out. */
  const look = !!p.shared?.look
  const kind = useStore((s) => s.ui.noteShow ?? 'any')
  const setKind = (noteShow: KindFilter) => act().setUi({ noteShow })
  const [allFaults, setAllFaults] = useState(false)
  const everyFault = useFaults()
  const [who, setWho] = useState<string>()
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<NoteView>()
  const all = useMemo(() => allNotes(p), [p])
  const waiting = useMemo(() => waitingOn(p), [p])
  const dates = useMemo(() => noteDates(p), [p])
  // on the one list, what is only not finished yet would bury the rest: it is under Faults
  const [nFail, nWarn, nInfo] = (['fail', 'warn', 'info'] as const).map((l) => everyFault.filter((f) => f.level === l).length)
  const nOpen = all.filter((v) => v.open).length + (ro ? 0 : nFail + nWarn)
  const nDone = all.filter((v) => v.done).length

  // brought here to look at one note, or one has just been added: make sure it is in the list
  useEffect(() => {
    if (!marked) return
    const v = all.find((x) => x.key === marked)
    if (v && (show === 'open' ? v.done : show === 'done' && !v.done)) setShow('all')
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
      // what asks for nothing — a pipe lies here, this wall is plasterboard — is kept in sight under what does
      if (!s && show === 'open' && v.done && !look) return false
      if (!s && show === 'done' && !v.done) return false
      if (kind !== 'any') {
        if (kind === 'fault') return false
        if (kind === 'issue' ? v.source !== 'issue' && v.source !== 'cert' : kind === 'remark' ? v.source !== 'remark' : v.kind !== kind || v.source === 'issue' || v.source === 'cert' || v.source === 'remark') return false
      }
      if (who && (v.who?.trim() || 'Someone') !== who) return false
      if (s && !`${v.text} ${v.about} ${v.where} ${v.who ?? ''} ${v.by ?? ''}`.toLowerCase().includes(s)) return false
      return true
    })
  }, [all, show, kind, who, q, look])

  const faults = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (who || (kind !== 'any' && kind !== 'fault') || (show === 'done' && !s)) return []
    return everyFault.filter((f) => (kind === 'fault' || f.level !== 'info') && (!s || `${f.title} ${f.text} ${f.where}`.toLowerCase().includes(s)))
  }, [everyFault, show, kind, who, q])
  const FEW = 5
  const [toDo, toKnow] = show === 'open' && !q.trim() ? [list.filter((v) => v.open), list.filter((v) => !v.open)] : [list, []]
  const cut = kind === 'any' && !allFaults && !q.trim() && faults.length > FEW + 1

  const editObs = (id: string) => {
    setShow('all')
    setEditing(allNotes(act().project!).find((v) => v.key === `o:${id}`))
  }
  const addObs = () => {
    let id = ''
    act().mutate((d) => void (id = addObservation(d, {}).id))
    setKind('issue')
    editObs(id)
  }

  const open = (v: NoteView) => {
    if (v.source === 'cert') return act().jump({ tab: 'certs', certId: v.id })
    if (ro) {
      if (v.target && drawn) act().goTo(v.target)
      return
    }
    if (v.source === 'day') act().jump({ tab: 'progress' })
    else setEditing(v)
  }
  const cur = editing && all.find((x) => x.key === editing.key)
  // the one somebody has been brought here to look at is on the page however far down it is
  const cards = (rows: readonly NoteView[]) => (
    <Some rows={rows} every={`${show}:${kind}:${who}:${q}`} asFar={marked ? rows.findIndex((v) => v.key === marked) : -1}>
      {(some) => some.map((v) => <NoteCard key={v.key} v={v} ro={ro} mark={marked === v.key} onOpen={open} />)}
    </Some>
  )

  return (
    <>
      <div className="topbar">
        <div className={`title ellipsis ${look ? '' : 'desk-only'}`}>{look ? 'Shared with you' : drawn ? 'Notes, observations and faults' : 'Notes and observations'}</div>
        <span className="grow" />
        <UndoRedo />
        {!look && (
          <Seg<Show>
            value={show}
            onChange={setShow}
            options={[
              { value: 'open', label: `To deal with${nOpen ? ` ${nOpen}` : ''}` },
              { value: 'all', label: 'All' },
              { value: 'done', label: `Done${nDone ? ` ${nDone}` : ''}` },
            ]}
          />
        )}
      </div>
      <div className="page">
        <div className="page-inner col gap12" style={{ maxWidth: 900 }}>
          <CompanyStrip phone />
          {!ro && <QuickNote pick onAdded={(n) => act().setUi({ noteId: `n:${n.id}` })} />}
          <ExplainList />
          <div className="row wrap" style={{ gap: 6 }} hidden={look}>
            <div className="find-box" style={{ flex: '1 1 180px' }}>
              <Search size={15} className="find-glass" />
              <input className="input" placeholder="Search this page" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search notes, observations and faults" data-free />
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
            {!ro && (
              <button className="btn" onClick={addObs} data-tour="obs-add">
                <Plus size={16} /> Observation
              </button>
            )}
            <div className="find-chips" style={{ padding: 0, flex: '1 1 100%' }}>
              {(
                [
                  ['any', 'Everything'],
                  ...(drawn ? [['fault', 'Faults']] : []),
                  ['issue', 'Observations'],
                  ['todo', 'To do'],
                  ['waiting', 'Waiting on'],
                  ['snag', 'Snags'],
                  ['note', 'Notes'],
                  ['remark', 'Remarks'],
                ] as [KindFilter, string][]
              ).map(([id, label]) => (
                <button key={id} className={`find-chip ${kind === id ? 'on' : ''}`} onClick={() => (setKind(id), setWho(undefined))}>
                  {label}
                  {id === 'fault' && nFail + nWarn > 0 && <b>{nFail + nWarn}</b>}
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
          {kind === 'fault' && faults.length > 0 && (
            <div className="row wrap" style={{ gap: 6 }}>
              {nFail > 0 && <span className="chip bad">{nFail} to put right</span>}
              {nWarn > 0 && <span className="chip warn">{nWarn} to check</span>}
              {nInfo > 0 && <span className="chip">{nInfo} to finish</span>}
            </div>
          )}
          {kind === 'any' || kind === 'fault' ? <ScaleOffer list={faults} /> : null}
          {faults.length > 0 && (
            <div className="col" style={{ gap: 6 }}>
              <Some rows={cut ? faults.slice(0, FEW) : faults} every={`${kind}:${q}`}>
                {(some) => some.map((f) => <FaultCard key={f.key} f={f} ro={ro} onWriteUp={editObs} />)}
              </Some>
              <div className="row wrap" style={{ gap: 6 }}>
                {cut && (
                  <button className="btn ghost" onClick={() => setAllFaults(true)}>
                    Show {faults.length - FEW} more faults
                  </button>
                )}
                {!ro && faults.length > 1 && (
                  <button
                    className="btn ghost"
                    title="Put away every fault in this list. You can bring them back."
                    onClick={() => {
                      act().mutate((d) => faults.forEach((f) => putAway(d, f.key, f.title, f.text)))
                      act().toastUndo(`${faults.length} put away`)
                    }}
                  >
                    <X size={15} /> Get rid of all {faults.length}
                  </button>
                )}
              </div>
            </div>
          )}
          {list.length === 0 && faults.length > 0 ? null : list.length === 0 ? (
            kind === 'fault' && !q.trim() ? (
              <Empty icon={<NotebookText size={26} />} title="No faults that the app can see" text="Design checks pass and the readings recorded agree with the cable lengths. Faults found by testing appear here as you record readings, each with the place to go to." />
            ) : all.length === 0 && !q.trim() ? (
              <Empty icon={<NotebookText size={26} />} title="Nothing written down yet" text={`${drawn ? 'Leave a note on the job, or on any room, circuit, item or asset from its own panel.' : 'Leave a note on the job or on any of its certificates.'} Observations written on a certificate are listed here too. Whatever asks for something — a thing to do, something you are waiting on, a snag — stays on this list until it is ticked off.`} />
            ) : (
              <div className="card muted">{q.trim() ? `Nothing here says “${q.trim()}”.` : show === 'open' && kind === 'any' && !who ? 'Nothing left to deal with.' : 'Nothing of that kind here.'}</div>
            )
          ) : (
            <div className="col" style={{ gap: 6 }}>
              {cards(toDo)}
              {toKnow.length > 0 && toDo.length + faults.length > 0 && <div className="tiny faint note-know">Good to know</div>}
              {cards(toKnow)}
            </div>
          )}
          <PutAway />
        </div>
      </div>
      {cur?.source === 'notebook' && <NoteEditor id={cur.id} onClose={() => setEditing(undefined)} />}
      {/* a remark with nothing in it is not in the list: its box stays open while another is typed */}
      {editing?.source === 'remark' && <RemarkEditor key={editing.key} v={cur ?? editing} onClose={() => setEditing(undefined)} />}
      {cur?.source === 'issue' && (
        <Modal title="Observation" onClose={() => (dropBlank(cur.id), setEditing(undefined))}>
          <div className="col gap12">
            <ObsEditor key={cur.id} id={cur.id} />
          </div>
        </Modal>
      )}
    </>
  )
}
