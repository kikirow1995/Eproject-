// Learning: lessons for whoever is learning the trade with the creator, each gone through slide by slide on one of the app's own builds. The creator
// has those that wait for him first, to go through as they would and then say yes or no to. Nobody else sees one before he has said yes.

import { Archive, Check, GraduationCap, Send, ThumbsDown, ThumbsUp, Trash2, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { tryTo } from '../account/Account'
import { answerLessons, doneLesson, dropLesson, lookForLessons, seenAnswers, sendLesson, turnLesson, useLessons } from '../account/lessons'
import { useAccount } from '../account/state'
import { LEVEL_NAME, minutesOf, type Slide, SORT_NAME, type Sort, SORTS } from '../model/lessons'
import { plural } from '../model/ops'
import { useStore } from '../model/store'
import { Chips, FindBox } from '../ui/Arrange'
import { Empty, Modal, Seg } from '../ui/kit'
import Cover from './Cover'
import './learning.css'
import Player from './Player'
import { type One, shelves, type Shelves } from './shelf'

type Shelf = 'wait' | 'used' | 'yours' | 'away'
/** Where the list was, to come back to from a lesson. */
const at: { shelf?: Shelf; sort?: Sort | 'all'; down: number } = { down: 0 }

const undo = (text: string, back: () => Promise<unknown>) => useStore.getState().toastWith(text, { label: 'Undo', run: () => void tryTo(back) })

export default function Learning() {
  const me = useAccount((s) => s.me)
  const open = useStore((s) => s.ui.lesson)
  const { rows, ready, wrong } = useLessons()
  useEffect(() => void lookForLessons(true), [])
  const all = useMemo(() => shelves(rows, ready, me?.id), [rows, ready, me?.id])
  // one that comes with the app goes by its own name until he has answered it, and is still found by that name afterwards
  const one = open ? (['wait', 'used', 'yours', 'away'] as const).map((k) => ({ k, x: all[k].find((y) => y.id === open || y.row?.ready === open) })).find((y) => y.x) : undefined
  if (!me) return null
  if (one?.x) return <Going key={one.x.id} x={one.x} shelf={one.k} />
  // the list is not shown and then taken away again under somebody who came straight to one of them
  if (open && !rows && !wrong) return <div className="page muted">Loading…</div>
  return <List all={all} here={!!rows || !!wrong} creator={me.role === 'creator'} />
}

// ───────────────────────── One of them ─────────────────────────

function Going({ x, shelf }: { x: One; shelf: Shelf }) {
  const slide = useStore((s) => s.ui.slide ?? 0)
  const [asking, ask] = useState(false)
  const { setUi } = useStore.getState()
  const go = useCallback((n: number) => useStore.getState().setUi({ slide: n }), [])
  const shut = useCallback(() => useStore.getState().setUi({ lesson: undefined, slide: undefined }), [])
  const waits = shelf === 'wait'
  const mine = shelf === 'yours' && (x.row?.state === 'draft' || x.row?.state === 'no')
  const done = () => {
    void doneLesson(x.id, x.lesson.v)
    shut()
    undo(`“${x.lesson.title}” is ticked as done.`, () => doneLesson(x.id, x.lesson.v, true))
  }
  const send = async () => {
    if (await tryTo(() => sendLesson(x.id), 'It has gone to be looked over.')) setUi({ lesson: undefined, slide: undefined })
  }
  return (
    <>
      <Player
        lesson={x.lesson}
        at={slide}
        go={go}
        shut={shut}
        finish={shelf === 'used' ? done : undefined}
        try={(s: Slide) => void tryTo(async () => (await import('./tryIt')).tryIt(x.lesson, s))}
        middle={
          waits ? (
            <button type="button" className="btn" onClick={() => ask(true)}>
              Yes or no
            </button>
          ) : undefined
        }
        end={
          waits ? (
            <Answer x={x} />
          ) : mine ? (
            <div className="lesson-answer">
              <p className="small muted">Nobody else has this one yet. It can be learned from once it has been looked over.</p>
              <button type="button" className="btn primary" onClick={() => void send()}>
                <Send size={16} /> Send it to be looked over
              </button>
            </div>
          ) : undefined
        }
      />
      {asking && (
        <Modal title={x.lesson.title} onClose={() => ask(false)}>
          <Answer x={x} />
        </Modal>
      )}
    </>
  )
}

/** Yes, or no with a few words. It is about the one that is open, as it was when it was opened. */
function Answer({ x }: { x: One }) {
  const [no, setNo] = useState(false)
  const [words, setWords] = useState('')
  const [busy, setBusy] = useState(false)
  const say = async (yes: boolean) => {
    setBusy(true)
    const ok = await tryTo(async () => {
      const back = await answerLessons([x], yes, words.trim())
      useStore.getState().setUi({ lesson: undefined, slide: undefined })
      undo(yes ? `“${x.lesson.title}” can be learned from now.` : `“${x.lesson.title}” is not used.`, back)
    })
    if (!ok) setBusy(false)
  }
  const by = x.row?.by_name
  return (
    <div className="lesson-answer">
      <b>Can everybody who is learning use it?</b>
      <p className="small muted">{x.changed ? 'Its words have been changed since you last looked. Until you say yes, they stay with the one before it.' : by ? `Written by ${by}. Nobody else can see it yet.` : 'It comes with the app. Nobody else can see it yet.'}</p>
      {no && (
        <div className="field">
          <textarea rows={3} maxLength={500} value={words} autoFocus onChange={(e) => setWords(e.target.value)} placeholder={by ? `What is wrong with it, for ${by.split(' ')[0]} to read` : 'Why not, if you want that kept'} aria-label="Why not" />
        </div>
      )}
      <div className="lesson-answers">
        {no ? (
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => setNo(false)}>
              Back
            </button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void say(false)}>
              {by ? 'Send it back' : 'Leave it out'}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => setNo(true)}>
              <ThumbsDown size={16} /> No
            </button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void say(true)}>
              <ThumbsUp size={16} /> Yes, use it
            </button>
          </>
        )}
      </div>
    </div>
  )
}

// ───────────────────────── All of them ─────────────────────────

const has = (q: string, x: One) => {
  const all = [x.lesson.title, x.lesson.about, SORT_NAME[x.lesson.sort], LEVEL_NAME[x.lesson.level], x.row?.by_name].join(' ').toLowerCase()
  return q.toLowerCase().split(/\s+/).every((w) => all.includes(w))
}
/** So many, and there is a box to find one by. */
const MANY = 12

function List({ all, here, creator }: { all: Shelves; here: boolean; creator: boolean }) {
  const { done, wrong } = useLessons()
  const offline = useAccount((s) => s.offline)
  const [picked, pick] = useState<Shelf | undefined>(at.shelf)
  const [sort, setSort] = useState<Sort | 'all'>(at.sort ?? 'all')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const page = useRef<HTMLDivElement>(null)
  // back from a lesson, the list is where it was left
  useLayoutEffect(() => {
    const el = page.current!
    el.scrollTop = at.down
    return () => void (at.down = el.scrollTop)
  }, [])
  const SHELVES: { value: Shelf; label: string }[] = [
    ...(creator ? [{ value: 'wait' as const, label: `To approve${all.wait.length ? ` ${all.wait.length}` : ''}` }] : []),
    { value: 'used', label: creator ? 'In use' : 'Lessons' },
    ...(all.yours.length ? [{ value: 'yours' as const, label: 'Yours' }] : []),
    ...(creator && all.away.length ? [{ value: 'away' as const, label: 'Not used' }] : []),
  ]
  const first = creator && all.wait.length ? 'wait' : 'used'
  const shelf = SHELVES.some((s) => s.value === picked) ? picked! : first
  const list = all[shelf]
  const sorts = SORTS.filter((s) => list.some((x) => x.lesson.sort === s))
  const only = sorts.includes(sort as Sort) ? (sort as Sort) : undefined
  const found = list.filter((x) => (!only || x.lesson.sort === only) && has(q, x))
  const turn = (s: Shelf) => {
    at.shelf = s
    pick(s)
    setQ('')
    page.current!.scrollTop = 0
  }
  // what was said to one of theirs has been read once it is in front of them
  useEffect(() => void (shelf === 'yours' && seenAnswers().catch(() => {})), [shelf])

  const go = async (fn: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    await tryTo(fn)
    setBusy(false)
  }
  const open = (x: One) => useStore.getState().setUi({ lesson: x.id, slide: 0 })
  const yesTo = (ones: One[]) =>
    void go(async () => {
      const back = await answerLessons(ones, true)
      undo(`${plural(ones.length, 'lesson')} can be learned from now.`, back)
    })
  const away = (x: One, on: boolean) =>
    void go(async () => {
      await turnLesson(x.id, on)
      undo(on ? `“${x.lesson.title}” can be learned from again.` : `“${x.lesson.title}” has been taken away from everybody.`, () => turnLesson(x.id, !on))
    })
  const drop = (x: One) => void go(async () => undo(`“${x.lesson.title}” has been thrown away.`, await dropLesson(x.id)))
  const small = (label: string, icon: ReactNode, onClick: () => void) => (
    <button type="button" className="btn sm" disabled={busy || offline} onClick={onClick}>
      {icon} {label}
    </button>
  )
  const acts = (x: One): ReactNode => {
    if (shelf === 'used' && creator) return small('Take it away', <Archive size={14} />, () => away(x, false))
    if (shelf === 'away')
      return (
        <>
          {x.row?.answer && <p className="learn-said">“{x.row.answer}”</p>}
          {small('Use it', <Undo2 size={14} />, () => away(x, true))}
        </>
      )
    // one that is in use already is the creator’s to take away
    if (shelf !== 'yours' || !x.row || x.row.state === 'taken') return null
    return (
      <>
        {x.row.state === 'no' && x.row.answer && <p className="learn-said">“{x.row.answer}”</p>}
        {(x.row.state === 'draft' || x.row.state === 'no') && small('Send it', <Send size={14} />, () => void go(() => sendLesson(x.id)))}
        {small('Throw it away', <Trash2 size={14} />, () => drop(x))}
      </>
    )
  }
  const MINE = { draft: 'Not sent yet', sent: 'Being looked over', taken: 'In use', no: 'Not used', used: '', away: '' } as const
  const tag = (x: One) => (shelf === 'wait' ? (x.changed ? 'Changed' : x.row?.by_name ? `By ${x.row.by_name}` : '') : shelf === 'yours' && x.row ? MINE[x.row.state] : '')
  const NONE: Record<Shelf, [string, string]> = {
    wait: ['Nothing is waiting for you', 'One that somebody writes, or that comes with a new version of the app, waits here for you to say yes to.'],
    used: creator ? ['None of them are in use yet', 'Say yes to one, and everybody who works with you can learn from it.'] : ['There are no lessons yet', 'They are here as soon as there are any.'],
    yours: ['You have not written any', ''],
    away: ['There are none', ''],
  }
  return (
    <>
      <div className="topbar">
        <div className="title">Learning</div>
        <div className="grow" />
      </div>
      <div className="page" ref={page}>
        <div className="page-inner col gap12 learn-page">
          {SHELVES.length > 1 && <Seg<Shelf> value={shelf} onChange={turn} options={SHELVES} />}
          {wrong && <p className="small muted">{offline ? 'There is no signal, so these are as they were the last time there was.' : 'This page cannot be brought up to date just now.'}</p>}
          {!!all.not && <div className="issue warn">{plural(all.not, 'lesson')} cannot be shown by this version of the app. Close it and open it again to bring it up to date.</div>}
          {!here ? (
            <p className="small muted">One moment…</p>
          ) : !list.length ? (
            <Empty icon={<GraduationCap size={26} />} title={NONE[shelf][0]} text={NONE[shelf][1]} />
          ) : (
            <>
              {list.length > MANY && <FindBox value={q} onChange={setQ} placeholder="Ring, isolate, consumer unit…" label="Find a lesson" mark="learning-search" />}
              <Chips label="Which sort" value={only ?? 'all'} onChange={(v) => setSort((at.sort = v))} all={[{ id: 'all' as const, label: 'All', n: list.length }, ...sorts.map((s) => ({ id: s, label: SORT_NAME[s], n: list.filter((x) => x.lesson.sort === s).length }))]} />
              {!found.length && <div className="card muted">None of them say “{q.trim()}”.</div>}
              {SORTS.filter((s) => found.some((x) => x.lesson.sort === s)).map((s) => {
                const of = found.filter((x) => x.lesson.sort === s)
                const did = of.filter((x) => done[x.id]).length
                return (
                  <section key={s} className="learn-sort">
                    <header>
                      <h2>{SORT_NAME[s]}</h2>
                      <span className="muted small">{shelf === 'used' && did ? `${did} of ${of.length} done` : of.length}</span>
                      <span className="grow" />
                      {shelf === 'wait' && of.length > 1 && small('Yes to all of these', <Check size={14} />, () => yesTo(of))}
                    </header>
                    <div className="learn-grid">
                      {of.map((x) => (
                        <Card key={x.id} x={x} done={shelf === 'used' && !!done[x.id]} tag={tag(x)} open={() => open(x)}>
                          {acts(x)}
                        </Card>
                      ))}
                    </div>
                  </section>
                )
              })}
            </>
          )}
        </div>
      </div>
    </>
  )
}

function Card({ x: { lesson: l }, done, tag, open, children }: { x: One; done: boolean; tag: string; open: () => void; children?: ReactNode }) {
  return (
    <article className="learn-card">
      <button type="button" className="learn-open" onClick={open}>
        <Cover lesson={l} />
        <span className="learn-words">
          <b>{l.title}</b>
          <span className="learn-about">{l.about}</span>
          <span className="learn-meta">
            {done && (
              <span className="learn-done">
                <Check size={13} /> Done
              </span>
            )}
            {tag && <span className="chip accent">{tag}</span>}
            <span>{LEVEL_NAME[l.level]}</span>
            <span>{minutesOf(l)} min</span>
          </span>
        </span>
      </button>
      {children && <div className="learn-acts">{children}</div>}
    </article>
  )
}
