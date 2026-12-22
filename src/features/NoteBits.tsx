// The pieces notes are made of: the line a note is written on, the sheet it is
// changed in, and the list of notes that goes in every item's own panel.

import { ClipboardList, Check, Eye, EyeOff, Footprints, MapPin, Pin, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { NOTE_KIND, NOTE_KINDS, WAITING_ON, addNote, ago, editNote, guessKind, notesOn, removeNote, setDone, subjectOf } from '../model/notes'
import { buildIndex, find, type Found } from '../model/search'
import { readOnly, useProject, useStore } from '../model/store'
import type { ID, Note, NoteKind, NoteOn } from '../model/types'
import { Field, Modal, Toggle, confirmDialog, fmtDate } from '../ui/kit'
import { today } from '../model/ops'
import { addDays } from '../model/quote'
import { PhotosOn } from './Photos'

const act = () => useStore.getState()

/** Remember a trade that was typed in, so it can be picked next time. */
function rememberTrade(who: string | undefined) {
  const w = who?.trim()
  if (!w || WAITING_ON.some((x) => x.toLowerCase() === w.toLowerCase())) return
  act().setSettings((s) => {
    s.trades = [w, ...(s.trades ?? []).filter((x) => x.toLowerCase() !== w.toLowerCase())].slice(0, 20)
  })
}

const NOTE_ON: Partial<Record<Found['type'], NoteOn>> = { building: 'building', level: 'level', room: 'room', stair: 'stair', board: 'board', circuit: 'circuit', point: 'point', cable: 'cable', asset: 'asset', road: 'road', ground: 'ground', cert: 'cert' }

/** Choose what a note is about, by searching for it. */
export function PinPicker({ onPick, onClose }: { onPick: (on: { t: NoteOn; id?: ID }) => void; onClose: () => void }) {
  const p = useProject()
  const [q, setQ] = useState('')
  const index = useMemo(() => buildIndex(p).filter((f) => NOTE_ON[f.type]), [p])
  const list = useMemo(() => (q.trim() ? find(index, q, { limit: 40 }) : index.filter((f) => f.type === 'room' || f.type === 'building' || f.type === 'board').slice(0, 40)), [index, q])
  return (
    <Modal title="What is the note about?" onClose={onClose}>
      <div className="col gap8">
        <div className="find-box">
          <Search size={16} className="find-glass" />
          <input className="input" autoFocus placeholder="A room, a circuit, a socket, an asset…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search for what the note is about" data-free />
        </div>
        <button className="list-item" onClick={() => onPick({ t: 'job' })}>
          <ClipboardList size={17} color="var(--accent)" />
          <div className="grow">
            <div className="bold">The job as a whole</div>
            <div className="tiny muted">Not about any one place</div>
          </div>
        </button>
        <div className="col" style={{ maxHeight: '46vh', overflow: 'auto' }}>
          {list.map((f) => (
            <button key={f.key} className="list-item" onClick={() => onPick({ t: NOTE_ON[f.type]!, id: f.id })}>
              <span className="swatch" style={{ background: f.color ?? 'var(--line-2)' }} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="ellipsis">{f.title}</div>
                <div className="ellipsis tiny muted">{[f.sub, f.where].filter(Boolean).join(' — ')}</div>
              </div>
            </button>
          ))}
          {q.trim() && !list.length && <div className="muted small" style={{ padding: 10 }}>Nothing matches “{q}”.</div>}
        </div>
      </div>
    </Modal>
  )
}

function KindPicker({ value, onChange }: { value: NoteKind; onChange: (k: NoteKind) => void }) {
  return (
    <div className="note-kinds" role="radiogroup" aria-label="Kind of note">
      {NOTE_KINDS.map((k) => (
        <button key={k.id} role="radio" aria-checked={value === k.id} className={`note-kind ${value === k.id ? 'on' : ''}`} style={{ ['--k' as string]: k.color }} onClick={() => onChange(k.id)} title={k.hint}>
          {k.label}
        </button>
      ))}
    </div>
  )
}

function WhoInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const trades = useStore((s) => s.settings.trades)
  const all = [...(trades ?? []), ...WAITING_ON]
  return (
    <>
      <input className="input" list="note-trades" placeholder="Who? Plumber, builder, client…" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Waiting on whom" style={{ maxWidth: 220 }} />
      <datalist id="note-trades">
        {all.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
    </>
  )
}

/** The days a thing is most often wanted by, a tap each. */
export function DuePicks({ value, onChange }: { value: string | undefined; onChange: (v: string | undefined) => void }) {
  const t = today()
  const picks: [string, string][] = [
    ['Today', t],
    ['Tomorrow', addDays(t, 1)],
    ['In a week', addDays(t, 7)],
  ]
  return (
    <div className="due-picks" role="group" aria-label="To be done by">
      {picks.map(([label, day]) => (
        <button key={label} type="button" className={`find-chip ${value === day ? 'on' : ''}`} aria-pressed={value === day} onClick={() => onChange(value === day ? undefined : day)}>
          {label}
        </button>
      ))}
    </div>
  )
}

/** Notes started and not added yet, by what they are about: tapping something else on the plan, or another screen, does not lose them. */
const unsaved = new Map<string, { text: string; kind: NoteKind; who: string; client: boolean; due?: string; pin: { t: NoteOn; id?: ID } }>()

/** Write a note in one line. With `on`, it is pinned to that; without, to the job — or to whatever is picked. */
export function QuickNote({ on, placeholder, pick, onAdded }: { on?: { t: NoteOn; id?: ID }; placeholder?: string; pick?: boolean; onAdded?: (n: Note) => void }) {
  const p = useProject()
  const draft = useStore((s) => s.ui.noteDraft)
  const key = `${p.id}:${on ? `${on.t}:${on.id ?? ''}` : 'any'}`
  const had = unsaved.get(key)
  const [text, setText] = useState(had?.text ?? '')
  const [kind, setKind] = useState<NoteKind>(draft?.kind ?? had?.kind ?? 'note')
  const [who, setWho] = useState(had?.who ?? '')
  const [client, setClient] = useState(had?.client ?? false)
  const [due, setDue] = useState(had?.due)
  const [pin, setPin] = useState<{ t: NoteOn; id?: ID }>(on ?? draft?.on ?? had?.pin ?? { t: 'job' })
  const [picking, setPicking] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const subject = pin.t === 'job' ? undefined : subjectOf(p, pin)

  useEffect(() => {
    if (text.trim()) unsaved.set(key, { text, kind, who, client, due, pin })
    else unsaved.delete(key)
  }, [key, text, kind, who, client, due, pin])

  // asked for from somewhere else ("add a note about this"): start writing straight away
  useEffect(() => {
    if (!pick || !draft) return
    setPin(draft.on)
    if (draft.kind) setKind(draft.kind)
    input.current?.focus()
    act().setUi({ noteDraft: undefined })
  }, [draft, pick])

  const save = () => {
    const t = text.trim()
    if (!t) return
    const guess = kind === 'note' ? guessKind(t) : undefined
    const k = guess?.kind ?? kind
    const w = k === 'waiting' ? (who.trim() || guess?.who) : undefined
    const by = act().settings.engineers.length === 1 ? act().settings.engineers[0].name : undefined
    let made: Note | undefined
    act().mutate((d) => {
      made = { ...addNote(d, { text: t, kind: k, who: w, on: on ?? pin, client: client || undefined, by, ...(due && k !== 'note' ? { due } : {}) }) }
    })
    rememberTrade(w)
    if (guess) act().toast(guess.kind === 'waiting' ? `Saved as waiting on ${w ?? 'someone'}` : `Saved as ${NOTE_KIND[guess.kind].label.toLowerCase()}`)
    setText('')
    setWho('')
    setDue(undefined)
    if (made) onAdded?.(made)
  }

  return (
    <div className="note-add" data-edit>
      <div className="row" style={{ gap: 6 }}>
        <input
          ref={input}
          className="input grow"
          placeholder={placeholder ?? 'Write a note…  e.g. Waiting for the plumber to move the pipework'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          aria-label="New note"
          data-tour="note-input"
        />
        <button className="btn primary" onClick={save} disabled={!text.trim()} aria-label="Add the note">
          <Plus size={16} /> <span className="desk-only">Add</span>
        </button>
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        <KindPicker value={kind} onChange={setKind} />
        {kind === 'waiting' && <WhoInput value={who} onChange={setWho} />}
        {kind !== 'note' && <DuePicks value={due} onChange={setDue} />}
        <span className="grow" />
        {pick && (
          <button className="btn sm ghost" onClick={() => setPicking(true)} title="Choose what the note is about">
            <Pin size={14} /> <span className="ellipsis" style={{ maxWidth: 180 }}>{subject?.name ?? 'The job'}</span>
          </button>
        )}
        <button className={`btn sm ghost ${client ? 'on' : ''}`} onClick={() => setClient(!client)} title={client ? 'The client will see this note' : 'Only you see this note'} aria-pressed={client}>
          {client ? <Eye size={14} /> : <EyeOff size={14} />} <span className="desk-only">{client ? 'Client sees it' : 'Private'}</span>
        </button>
      </div>
      {picking && (
        <PinPicker
          onClose={() => setPicking(false)}
          onPick={(o) => {
            setPin(o)
            setPicking(false)
          }}
        />
      )}
    </div>
  )
}

export function NoteEditor({ id, onClose }: { id: ID; onClose: () => void }) {
  const p = useProject()
  const n = (p.notebook ?? []).find((x) => x.id === id)
  const [picking, setPicking] = useState(false)
  if (!n) return null
  const set = (fn: (x: Note) => void, key?: string) => act().mutate((d) => editNote(d, id, fn), key)
  const s = subjectOf(p, n.on)
  return (
    <Modal
      title={NOTE_KIND[n.kind].label}
      onClose={onClose}
      footer={
        <>
          <button
            className="btn danger"
            onClick={() =>
              void confirmDialog('Delete this note?', n.text.slice(0, 140)).then((ok) => {
                if (!ok) return
                act().mutate((d) => removeNote(d, id))
                act().toastUndo('Note deleted')
                onClose()
              })
            }
          >
            <Trash2 size={15} /> Delete
          </button>
          <span className="grow" />
          <button className="btn primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div className="col gap12">
        <Field label="Note">
          <textarea rows={4} value={n.text} onChange={(e) => set((x) => void (x.text = e.target.value), `nt${id}`)} autoFocus={!n.text} />
        </Field>
        <KindPicker value={n.kind} onChange={(k) => set((x) => void (x.kind = k))} />
        {n.kind === 'waiting' && (
          <Field label="Waiting on">
            <WhoInput
              value={n.who ?? ''}
              onChange={(v) => {
                set((x) => void (x.who = v || undefined), `nw${id}`)
              }}
            />
          </Field>
        )}
        <div className="grid c2">
          <Field label="About">
            <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => setPicking(true)}>
              <Pin size={15} /> <span className="ellipsis">{n.on.t === 'job' ? 'The job as a whole' : s?.name ?? 'Something no longer there'}</span>
            </button>
          </Field>
          <Field label="To be done by">
            <input type="date" value={n.due ?? ''} onChange={(e) => set((x) => void (x.due = e.target.value || undefined))} />
          </Field>
        </div>
        {n.kind !== 'note' && <DuePicks value={n.due} onChange={(v) => set((x) => void (x.due = v))} />}
        <PhotosOn on={{ t: 'note', id }} />
        {n.kind !== 'note' && <Toggle label={n.done ? `Done${n.doneAt ? ` — ${fmtDate(n.doneAt)}` : ''}` : 'Done'} checked={!!n.done} onChange={(v) => act().mutate((d) => setDone(d, id, v))} />}
        <Toggle label="Show this note to the client" checked={!!n.client} onChange={(v) => set((x) => void (x.client = v || undefined))} />
        <div className="tiny faint">
          Written {ago(n.created)}
          {n.by ? ` by ${n.by}` : ''}
          {n.updated ? ` · changed ${ago(n.updated)}` : ''}
        </div>
        {s?.target && (
          <div className="row" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => (onClose(), act().goTo(s.target!))}>
              <MapPin size={15} /> Show it on the plan
            </button>
            <button className="btn sm" onClick={() => (onClose(), act().goTo(s.target!, true))}>
              <Footprints size={15} /> Walk there
            </button>
          </div>
        )}
      </div>
      {picking && (
        <PinPicker
          onClose={() => setPicking(false)}
          onPick={(o) => {
            set((x) => void (x.on = o))
            setPicking(false)
          }}
        />
      )}
    </Modal>
  )
}

/** The notes pinned to one thing, in that thing's own panel — with a line to add another. */
export function NotesOn({ on }: { on: { t: NoteOn; id?: ID } }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const [editing, setEditing] = useState<ID>()
  const list = notesOn(p, on)
  if (ro && !list.length) return <PhotosOn on={on} />
  return (
    <div className="notes-on">
      <PhotosOn on={on} />
      <div className="section-title" style={{ margin: '6px 0 2px' }}>
        Notes{list.length ? ` · ${list.length}` : ''}
      </div>
      {list.map((n) => (
        <div key={n.id} className={`note-card mini ${n.done ? 'done' : ''}`} style={{ ['--k' as string]: NOTE_KIND[n.kind].color }} onClick={() => !ro && setEditing(n.id)}>
          {n.kind !== 'note' && !ro ? (
            <button
              className={`note-tick ${n.done ? 'on' : ''}`}
              onClick={(e) => {
                e.stopPropagation()
                act().mutate((d) => setDone(d, n.id, !n.done))
              }}
              aria-label={n.done ? 'Mark as not done' : 'Mark as done'}
            >
              {n.done && <Check size={14} />}
            </button>
          ) : (
            <span className="note-dot" />
          )}
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="note-text">{n.text}</div>
            <div className="note-meta">
              <span className="note-tag">{n.kind === 'waiting' ? `Waiting on ${n.who ?? 'someone'}` : NOTE_KIND[n.kind].label}</span>
              <span>{ago(n.created)}</span>
              {n.client && (
                <span title="The client sees this note">
                  <Eye size={12} style={{ verticalAlign: -2 }} />
                </span>
              )}
            </div>
          </div>
        </div>
      ))}
      {!ro && <QuickNote key={`${on.t}:${on.id ?? ''}`} on={on} placeholder="Leave a note about this…" />}
      {editing && <NoteEditor id={editing} onClose={() => setEditing(undefined)} />}
    </div>
  )
}
