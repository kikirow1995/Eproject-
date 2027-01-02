// Learning: lessons for whoever is learning the trade with the creator, each gone through slide by slide on one of the app's own builds. The creator
// has those that wait for him first, to go through as they would and then say yes or no to. Nobody else sees one before he has said yes.

import { Archive, Check, GraduationCap, RotateCw, Send, ThumbsDown, ThumbsUp, Trash2, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { tryTo } from '../account/Account'
import { answerLessons, doneLesson, dropLesson, lookForLessons, seenAnswers, sendLesson, turnLesson, useLessons } from '../account/lessons'
import { useAccount } from '../account/state'
import { useAsk } from '../ai/state'
import { LEVEL_NAME, minutesOf, type Slide, SORT_NAME, type Sort, SORTS, typedIn } from '../model/lessons'
import { inWords, plural } from '../model/ops'
import { useStore } from '../model/store'
import { Chips, FindBox } from '../ui/Arrange'
import { afterIt } from '../ui/caret'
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
  const { rows, ready, unread, wrong, answered } = useLessons()
  useEffect(() => void lookForLessons(true), [])
  // sent here from somewhere else in the app, it begins with what is waiting, wherever it was left the last time
  useState(() => void (useStore.getState().ui.from && (at.shelf = undefined)))
  // what somebody has sent him is there to be answered, whether or not the ones that come with the app are
  const all = useMemo(() => shelves(rows, ready ?? (unread ? [] : undefined), me?.id, answered), [rows, ready, unread, me?.id, answered])
  // one that comes with the app goes by its own name until he has answered it, and is still found by that name afterwards
  const now = open ? (['wait', 'used', 'yours', 'away'] as const).flatMap((k) => all[k].filter((x) => x.id === open || x.row?.ready === open).map((x) => ({ open, k, x })))[0] : undefined
  // what he is asked about stays in front of him as it was when he opened it, whatever is done to it meanwhile by whoever wrote it: it is that one that he answers
  const [held, hold] = useState<typeof now>()
  if (held && held.open !== open) hold(undefined)
  else if (!held && now?.k === 'wait' && now.x.row?.by_id !== me?.id) hold(now)
  const one = held?.open === open ? held : now
  /** It could not be answered. Where that is because it has been changed, he has it as it is now, from the start, and the list where it has gone. */
  const again = () => {
    const was = held?.x.row
    const is = was && useLessons.getState().rows?.find((x) => x.id === was.id)
    if (!was || is?.v === was.v) return
    hold(undefined)
    useStore.getState().setUi(is ? { slide: 0 } : { lesson: undefined, slide: undefined })
  }
  if (!me) return null
  const creator = me.role === 'creator'
  /** The words of those that come with the app, which nobody but him has any use for. */
  const own = !creator || ready ? 'here' : unread ? 'none' : 'coming'
  if (one) return <Going key={held ? `${one.x.id} ${one.x.row?.v}` : one.x.id} x={one.x} shelf={one.k} again={again} />
  // the list is not shown and then taken away again under somebody who came straight to one of them
  if (open && !wrong && (!rows || own === 'coming')) return <div className="page muted">Loading…</div>
  return <List all={all} here={!!rows} creator={creator} own={own} />
}

// ───────────────────────── One of them ─────────────────────────

function Going({ x, shelf, again }: { x: One; shelf: Shelf; again: () => void }) {
  const slide = useStore((s) => s.ui.slide ?? 0)
  const [asking, ask] = useState(false)
  const { setUi } = useStore.getState()
  const go = useCallback((n: number) => useStore.getState().setUi({ slide: n }), [])
  const shut = useCallback(() => useStore.getState().setUi({ lesson: undefined, slide: undefined }), [])
  const waits = shelf === 'wait'
  const mine = shelf === 'yours' && (x.row?.state === 'draft' || x.row?.state === 'no')
  const done = () => {
    shut()
    void doneLesson(x.id, x.lesson.v).then((back) => undo(`“${x.lesson.title}” is ticked as done.`, back))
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
        finish={waits ? () => ask(true) : mine ? () => void send() : shelf === 'used' ? done : undefined}
        called={
          waits ? (
            'Say yes or no'
          ) : mine ? (
            <>
              <Send size={17} /> Send it
            </>
          ) : undefined
        }
        try={(s: Slide) => void tryTo(async () => (await import('./tryIt')).tryIt(x.lesson, s))}
        decide={waits ? () => ask(true) : undefined}
        end={
          waits ? (
            <Answer x={x} again={again} />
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
          <Answer x={x} again={again} />
        </Modal>
      )}
    </>
  )
}

/** What he has begun to say of one, until it is said: it is there again if he shuts it to have another look. */
const begun = new Map<string, string>()

/** Yes, or no with a few words. It is about the one that is open, as it was when it was opened. */
function Answer({ x, again }: { x: One; again: () => void }) {
  const me = useAccount((s) => s.me?.id)
  const [words, setWords] = useState(begun.get(x.id) ?? '')
  const [no, setNo] = useState(!!words)
  const [busy, setBusy] = useState(false)
  // whatever somebody writes is written for them by the AI, and there is no other way to write one
  const by = x.ready ? undefined : x.row?.by_id === me ? 'You' : x.row?.by_name || 'Somebody who works for you'
  const typed = by ? typedIn(x.lesson.slides) : []
  const say = async (yes: boolean) => {
    setBusy(true)
    const ok = await tryTo(async () => {
      const { undo: back } = await answerLessons([x], yes, words.trim())
      begun.delete(x.id)
      useStore.getState().setUi({ lesson: undefined, slide: undefined })
      undo(yes ? `“${x.lesson.title}” can be learned from now.` : `“${x.lesson.title}” is not used.`, back)
    })
    if (ok) return
    setBusy(false)
    again()
  }
  return (
    <div className="lesson-answer">
      <b>Can everybody who is learning use it?</b>
      <p className="small muted">
        {by ? `${by} had the AI write this. ` : 'It comes with the app. '}
        {x.changed ? 'It has been changed since you last answered. What you said then stands until you answer again.' : 'Nobody else can see it yet.'}
      </p>
      {!!typed.length && <p className="small muted">Figures in it that the app did not work out, for you to check: {typed.map(({ n, said }) => `${inWords(said)} on slide ${n}`).join('; ')}.</p>}
      {no && (
        <div className="field">
          <textarea
            rows={3}
            maxLength={500}
            value={words}
            autoFocus
            ref={afterIt}
            onChange={(e) => {
              begun.set(x.id, e.target.value)
              setWords(e.target.value)
            }}
            placeholder={x.row?.by_name && by !== 'You' ? `What is wrong with it, for ${x.row.by_name.split(' ')[0]} to read` : 'Why not, if you want that kept'}
            aria-label="Why not"
          />
        </div>
      )}
      <div className="lesson-answers">
        {no ? (
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => setNo(false)}>
              Back
            </button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void say(false)}>
              {by && by !== 'You' ? 'Send it back' : 'Leave it out'}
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
const ONCE = 'They are kept on this device from the first time that this page is opened with a signal.'
/** So many, and there is a box to find one by. */
const MANY = 12

function List({ all, here, creator, own }: { all: Shelves; here: boolean; creator: boolean; own: 'here' | 'coming' | 'none' }) {
  const { done, wrong } = useLessons()
  const offline = useAccount((s) => s.offline)
  const ask = useAsk()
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
  // until those that come with the app are here it goes by how many there were when they were last counted
  const counted = useLessons((s) => s.waits?.n)
  const first = creator && (all.wait.length || (own !== 'here' && counted !== 0)) ? 'wait' : 'used'
  const shelf = SHELVES.some((s) => s.value === picked) ? picked! : first
  const list = all[shelf]
  const lost = here && shelf === 'wait' && own === 'none'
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
      const { n, why, undo: back } = await answerLessons(ones, true)
      const left = ones.length - n
      undo(`${plural(n, 'lesson')} can be learned from now.${left ? ` ${left === 1 ? 'One still waits' : `${left} still wait`}. ${why}` : ''}`, back)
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
  const me = useAccount((s) => s.me?.id)
  const tag = ({ row, changed }: One) => {
    if (shelf === 'yours') return row ? MINE[row.state] : ''
    if (shelf !== 'wait') return ''
    return row ? `${changed ? 'Changed by' : 'By'} ${row.by_id === me ? 'you' : row.by_name || 'somebody'}, with AI` : changed ? 'Changed' : ''
  }
  const NONE: Record<Shelf, [string, string]> = {
    wait: ['Nothing is waiting for you', `One that somebody writes, or that comes with a new version of the app, waits here for you to say yes to.${ask ? ' So does one that you ask the AI for.' : ''}`],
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
          {wrong && here && !(lost && !list.length) && <p className="small muted">{offline ? 'There is no signal, so these are as they were the last time there was.' : 'This page cannot be brought up to date just now.'}</p>}
          {lost && !!list.length && <p className="small muted">Those that come with the app cannot be fetched just now. {ONCE}</p>}
          {!!all.not && <div className="issue warn">{plural(all.not, 'lesson')} cannot be shown by this version of the app. Close it and open it again to bring it up to date.</div>}
          {(!here && wrong) || (lost && !list.length) ? (
            <Empty icon={<GraduationCap size={26} />} title={lost ? 'Those that come with the app cannot be fetched just now' : 'The lessons cannot be fetched just now'} text={ONCE}>
              <button type="button" className="btn" disabled={busy} onClick={() => void go(() => lookForLessons(true))}>
                <RotateCw size={16} /> Try again
              </button>
            </Empty>
          ) : !here || (shelf === 'wait' && own === 'coming') ? (
            <p className="small muted">One moment…</p>
          ) : !list.length ? (
            <Empty icon={<GraduationCap size={26} />} title={NONE[shelf][0]} text={NONE[shelf][1]} />
          ) : (
            <>
              {list.length > MANY && <FindBox value={q} onChange={setQ} placeholder="Ring, isolate, consumer unit…" label="Find a lesson" mark="learning-search" />}
              <Chips label="Which sort" value={only ?? 'all'} onChange={(v) => setSort((at.sort = v))} all={[{ id: 'all' as const, label: 'All', n: list.length }, ...sorts.map((s) => ({ id: s, label: SORT_NAME[s], n: list.filter((x) => x.lesson.sort === s).length }))]} />
              {!found.length && (
                <div className="card muted">
                  None of them say “{q.trim()}”.{ask && ` Ask the AI to write one: nobody else has it until ${creator ? 'you have said yes' : 'it has been looked over'}.`}
                </div>
              )}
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
