// Notes, and jobs explained step by step, that go between engineers: what has been shared with whoever is signed in, and what
// their company has shared. The creator has everybody's here as well, without being sent them. Each has a way to the place itself.

import { Footprints, ListVideo, MapPin, Share2, X } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { explainName } from '../model/explain'
import { ago, NOTE_KIND, writer } from '../model/notes'
import { useStore } from '../model/store'
import type { ID, NoteKind } from '../model/types'
import { keep, kept } from '../platform/kept'
import { FindBox, Some } from '../ui/Arrange'
import { confirmDialog, Empty, fmtDate, Seg } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { called, dropShown, type EveryLine, fromWho, lookForShown, openEvery, openShown, seenEvery, type ShownLine, stopShowing, useShown } from './shown'
import { useAccount } from './state'

type Which = 'every' | 'mine' | 'sent'
const STEPS = '#a78bfa'

/** One line of any of the lists. `go`: to where it is on the drawing, or in it. */
function Line({ kind, color, text, tag, meta, place, fresh, done, busy, go, more, onAway }: { kind: ShownLine['kind']; color: string; text: string; tag: string; meta: string[]; place?: string; fresh?: boolean; done?: boolean; busy: boolean; go: (walk: boolean) => void; more?: ReactNode; onAway?: { say: string; run: () => void } }) {
  return (
    <div className={`note-card wraps ${done ? 'done' : ''}`} style={{ ['--k' as string]: color }} onClick={() => !busy && go(false)}>
      <div className="note-main">
        <span className="note-dot" />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="note-text said-so">
            {fresh && <span className="chip accent new-chip">New</span>}
            {text || <span className="muted">Nothing written</span>}
          </div>
          <div className="note-meta">
            <span className="note-tag">{tag}</span>
            {place && (
              <span className="note-where">
                <MapPin size={12} /> <span className="two-lines">{place}</span>
              </span>
            )}
            {meta.filter(Boolean).map((m, i) => (
              <span key={i}>{m}</span>
            ))}
          </div>
          {more}
        </div>
      </div>
      <div className="note-do" onClick={(e) => e.stopPropagation()}>
        {kind === 'steps' ? (
          <button className="btn sm" disabled={busy} onClick={() => go(false)}>
            <ListVideo size={16} /> Go through it
          </button>
        ) : (
          <>
            <button className="icon-btn sm" title="Show it on the plan" aria-label="Show it on the plan" disabled={busy} onClick={() => go(false)}>
              <MapPin size={16} />
            </button>
            <button className="icon-btn sm" title="Walk to it in 3D" aria-label="Walk to it in 3D" disabled={busy} onClick={() => go(true)}>
              <Footprints size={16} />
            </button>
          </>
        )}
        {onAway && (
          <button className="icon-btn sm" title={onAway.say} aria-label={onAway.say} disabled={busy} onClick={onAway.run}>
            <X size={15} />
          </button>
        )}
      </div>
    </div>
  )
}

const has = (q: string, ...words: (string | undefined)[]) => {
  const all = words.join(' ').toLowerCase()
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((w) => all.includes(w))
}

export default function SharedScreen() {
  const me = useAccount((s) => s.me)
  const synced = useAccount((s) => s.synced)
  const offline = useAccount((s) => s.offline)
  const { mine, sent, every, before, wrong } = useShown()
  const creator = me?.role === 'creator'
  // what has just been shared with them comes first, and otherwise the list that they were on the last time
  const [which, setWhich] = useState<Which>(() => {
    const was = kept<Which>('shared-list')
    return useAccount.getState().shown ? 'mine' : was && (creator || was !== 'every') ? was : creator ? 'every' : 'mine'
  })
  useEffect(() => keep('shared-list', which), [which])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  /** What the creator calls themselves on their own notes: those are never new to them. */
  const self = useStore((s) => writer(s.settings))
  const load = useCallback(() => lookForShown(true), [])
  useEffect(() => void load(), [load, synced])
  // what is new since everybody's was last looked at stays marked until the page is left
  useEffect(() => () => useShown.setState({ before: undefined }), [])
  const seen = which === 'every' && !!every
  useEffect(() => void (seen && seenEvery()), [seen])
  if (!me) return null

  const go = async (fn: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    await tryTo(fn)
    setBusy(false)
  }
  const m = (mine ?? []).filter((x) => has(q, x.title, x.place, x.job_name, x.by_name, x.by_firm))
  const e = (every ?? []).filter((x) => has(q, x.item.text, x.item.name, x.item.place, x.job, x.firm, x.item.by, ...(x.item.steps ?? []).map((s) => s.words)))
  // one that has been shared with several people is one line, with each of them on it
  const by = new Map<ID, ShownLine[]>()
  for (const x of sent ?? []) if (has(q, x.title, x.place, x.job_name, x.to_name, x.to_email)) by.set(x.item_id, [...(by.get(x.item_id) ?? []), x])
  const rows = which === 'mine' ? m.length : which === 'sent' ? by.size : e.length
  const ready = which === 'mine' ? mine : which === 'sent' ? sent : every
  const tagOf = (k?: NoteKind) => NOTE_KIND[k ?? 'note'] ?? NOTE_KIND.note

  const everyRow = (x: EveryLine) => {
    const n = x.item
    const steps = x.kind === 'steps'
    const kind = steps ? { label: `Explained in ${n.steps?.length ?? 0} step${n.steps?.length === 1 ? '' : 's'}`, color: STEPS } : tagOf(n.kind)
    return <Line key={`${x.firm_id}:${x.job_id}:${n.id}`} kind={x.kind} color={kind.color} text={steps ? explainName(n) : (n.text?.trim() ?? '')} tag={kind.label} place={n.place} meta={[x.job, x.of_mine ? (n.by ?? 'You') : [n.by, x.firm === n.by ? '' : x.firm].filter(Boolean).join(', '), ago(x.made)]} fresh={!!before && !n.ask && new Date(x.made) > new Date(before) && !(x.of_mine && (!n.by || n.by === self))} done={n.done} busy={busy} go={(walk) => void go(() => openEvery(x, walk))} />
  }
  const mineRow = (x: ShownLine) => (
    <Line
      key={x.id}
      kind={x.kind}
      color={x.kind === 'steps' ? STEPS : NOTE_KIND.note.color}
      text={x.title}
      tag={x.kind === 'steps' ? `Explained in ${x.place}` : `From ${fromWho(x)}`}
      place={x.kind === 'steps' ? undefined : x.place}
      meta={[x.kind === 'steps' ? `From ${fromWho(x)}` : '', x.job_name, fmtDate(x.sent_at)]}
      fresh={!x.seen_at}
      busy={busy}
      go={(walk) => void go(() => openShown(x, walk))}
      onAway={{
        say: 'Take it off my list',
        run: () => void confirmDialog('Take this off your list?', `${fromWho(x)} still has it, and can share it with you again.`, 'Take it off').then((ok) => (ok ? go(() => dropShown(x)) : undefined)),
      }}
    />
  )
  const sentRow = (list: ShownLine[]) => {
    const x = list[0]
    return (
      <Line
        key={x.item_id}
        kind={x.kind}
        color={x.kind === 'steps' ? STEPS : NOTE_KIND.note.color}
        text={x.title}
        tag={x.kind === 'steps' ? `Explained in ${x.place}` : x.job_name}
        place={x.kind === 'steps' ? undefined : x.place}
        meta={[x.kind === 'steps' ? x.job_name : '', x.by_name === me.name ? '' : `Shared by ${x.by_name}`]}
        busy={busy}
        go={(walk) => void go(() => openShown(x, walk))}
        more={
          <div className="shown-with" onClick={(ev) => ev.stopPropagation()}>
            {list.map((y) => (
              <span key={y.id} className="chip">
                <span className="ellipsis">
                  {called(y)} · {y.seen_at ? `looked ${fmtDate(y.seen_at)}` : 'not looked at yet'}
                </span>
                <button className="chip-x" title={`Stop sharing it with ${called(y)}`} aria-label={`Stop sharing it with ${called(y)}`} disabled={busy || offline} onClick={() => void go(async () => (await stopShowing(y), useStore.getState().toast(`${called(y)} no longer has it.`)))}>
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
        }
      />
    )
  }
  const NONE: Record<Which, [string, string]> = {
    every: ['No notes yet', 'Every note that you or your engineers write on a job is listed here, with a way straight to the place it is about.'],
    mine: ['Nothing has been shared with you yet', 'When another engineer shares a note, or explains a job step by step, it is here with the drawing it is on.'],
    sent: ['You have not shared any yet', 'Open a note on a job and press Share. Whoever you choose gets the drawing with that note on it, and nothing else of the job.'],
  }
  return (
    <>
      <div className="topbar">
        <div className="title">Shared notes</div>
        <div className="grow" />
      </div>
      <div className="page">
        <div className="page-inner col gap12" style={{ maxWidth: 900 }}>
          <Seg<Which>
            value={which}
            onChange={(v) => (setWhich(v), setQ(''))}
            options={[
              ...(creator ? [{ value: 'every' as const, label: 'Everybody’s' }] : []),
              { value: 'mine' as const, label: `With you${mine?.some((x) => !x.seen_at) ? ` ${mine.filter((x) => !x.seen_at).length}` : ''}` },
              { value: 'sent' as const, label: 'By you' },
            ]}
          />
          {wrong && <div className="issue warn">This page cannot be brought up to date just now.</div>}
          {(ready?.length ?? 0) > 5 && <FindBox value={q} onChange={setQ} placeholder="Words, a job, a name…" label="Search these notes" mark="shared-search" />}
          {!ready ? (
            !wrong && <p className="small muted">One moment…</p>
          ) : !ready.length ? (
            <Empty icon={<Share2 size={26} />} title={NONE[which][0]} text={NONE[which][1]} />
          ) : !rows ? (
            <div className="card muted">Nothing here says “{q.trim()}”.</div>
          ) : (
            <div className="col" style={{ gap: 6 }}>
              {which === 'every' && <Some rows={e} first={40} every={q}>{(r) => r.map(everyRow)}</Some>}
              {which === 'mine' && <Some rows={m} first={40} every={q}>{(r) => r.map(mineRow)}</Some>}
              {which === 'sent' && <Some rows={[...by.values()]} first={40} every={q}>{(r) => r.map(sentRow)}</Some>}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
