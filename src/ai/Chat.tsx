// The chat with the AI. It is beside the page where there is room for both, over the right-hand side of it where there is not, and
// over all of it on a phone, with the menu still there. While something is being done on the page it is one line along the bottom.

import {
  ArrowUp,
  Camera,
  Check,
  ClipboardCheck,
  ChevronLeft,
  CircleAlert,
  FileText,
  History,
  House,
  Images,
  Monitor,
  Pencil,
  PencilRuler,
  Plus,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  SquarePen,
  Tag,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { type ClipboardEvent, type DragEvent, Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { shut } from '../../supabase/functions/_shared/chatSay'
import { EFFORT, MODELS } from '../../supabase/functions/_shared/models'
import { AiSteps } from '../account/AiSteps'
import { sorry } from '../account/api'
import { useAccount } from '../account/state'
import { idleFor } from '../platform/beside'
import { openJob } from '../features/explaining'
import { readOnly, useStore } from '../model/store'
import type { ID } from '../model/types'
import { useTry } from '../try/state'
import { confirmDialog, dialogOpen, fmtDate, useOver, useScreen } from '../ui/kit'
import { lookForAi } from './ask'
import { addFiles, addView, drop, findDraft, say } from './attach'
import { BuildAsk } from './BuildAsk'
import { atWork, begin, canUndo, deleteChat, lookAgain, lookForChats, newChat, openChat, renameChat, send, stop, takeOver, undoAll } from './chat'
import './ai.css'
import { Choose, KIND } from './Choose'
import { jobMade } from './doing'
import { MadeCard } from './MadeCard'
import { Pics } from './Pics'
import { PickModel } from './PickModel'
import { SketchSheet } from './SketchSheet'
import { openMySpend } from './spend'
import { type Att, BESIDE, closeAi, does, openAi, type Pic, putAway, type Said, useAi } from './state'
import { inPence, pounds2 } from './text'
import { Words } from './Words'

const toast = (words: string) => useStore.getState().toast(words)

export default function Chat() {
  const strip = useAi((s) => s.up === 'strip')
  useEffect(() => {
    void findDraft()
    void begin()
  }, [])
  return strip ? <Strip /> : <Panel />
}

/** What is going on, in two or three words. */
function useDoing(): string | undefined {
  const busy = useAi((s) => s.busy)
  const doing = useAi((s) => s.doing)
  const gone = useAi((s) => s.gone)
  if (!busy) return undefined
  if (busy === 'sending') return gone ? `Sending the pictures: ${gone[0]} of ${gone[1]}` : 'Sending'
  return { thinking: 'Thinking', writing: 'Writing', doing: doing ?? 'Working on it', there: 'Your other device is doing this', stopping: 'Stopping', line: 'Waiting for signal' }[busy]
}
/** Seconds since it was begun, once it has been long enough to wonder. */
function useSecs(): number {
  const since = useAi((s) => s.since)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return since ? Math.max(0, Math.floor((now - since) / 1000)) : 0
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

// ───────────────────────── one line of it ─────────────────────────

function Strip() {
  const doing = useDoing()
  const busy = useAi((s) => s.busy)
  const trouble = useAi((s) => s.trouble)
  const last = useAi((s) => s.said.at(-1)?.words)
  const opening = useAi((s) => s.opening)
  // it had nothing to say in the end
  useEffect(() => {
    if (!busy && !opening && !trouble && !last) closeAi()
  }, [busy, opening, trouble, last])
  return (
    <div className={`ai-strip ${doing ? '' : 'over'}`} role="status">
      <button type="button" className="ai-strip-go" onClick={openAi}>
        <Sparkles size={17} className={doing ? 'ai-pulse' : ''} />
        <span className="ellipsis grow">{doing ?? trouble ?? last?.replace(/\*\*/g, '') ?? 'One moment'}</span>
        {!doing && !opening && <b>Read it</b>}
      </button>
      {doing ? (
        <button type="button" className="btn sm" onClick={() => void stop()} disabled={busy === 'stopping'}>
          Stop
        </button>
      ) : (
        <button type="button" className="icon-btn sm" onClick={closeAi} aria-label="Put it away">
          <X size={16} />
        </button>
      )}
    </div>
  )
}

// ───────────────────────── all of it ─────────────────────────

/** Something is going on: it is stopped first, if they say so. */
async function free(): Promise<boolean> {
  if (!atWork()) return true
  if (!(await confirmDialog('Stop what it is doing?', 'It is still at work on the last thing you asked for. What it has done so far stays as it is.', 'Stop it', false))) return false
  await stop()
  return !atWork()
}

function Panel() {
  const [list, setList] = useState(false)
  const [sheet, setSheet] = useState<'build' | 'model' | { draw?: Att } | { pics: number }>()
  const [over, setOver] = useState(false)
  const beside = useScreen(BESIDE)
  const title = useAi((s) => s.title)
  const can = useAi((s) => s.can)
  const said = useAi((s) => s.said.length > 0 || !!s.busy || !!s.opening)
  const owner = useAccount((s) => s.me?.role === 'creator')
  const box = useRef<HTMLElement>(null)
  const shut = () => setSheet(undefined)

  const take = (e: DragEvent, on: boolean) => {
    if (![...e.dataTransfer.types].includes('Files')) return
    e.preventDefault()
    setOver(on)
  }
  const dropped = (e: DragEvent) => {
    take(e, false)
    if (e.dataTransfer.files.length) void addFiles([...e.dataTransfer.files])
  }
  const pasted = (e: ClipboardEvent) => {
    const files = [...e.clipboardData.files]
    if (!files.length) return
    e.preventDefault()
    void addFiles(files)
  }
  const back = list ? () => setList(false) : undefined
  // beside the page it is no part of it, and Back is for the page
  useOver(beside ? undefined : (back ?? putAway))
  return (
    <aside
      ref={box}
      className={`ai ${over ? 'taking' : ''}`}
      aria-label="Ask AI"
      onDragEnter={(e) => take(e, true)}
      onDragOver={(e) => take(e, true)}
      onDragLeave={(e) => !box.current?.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={dropped}
      onPaste={pasted}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || dialogOpen()) return
        e.stopPropagation()
        if (back) back()
        else putAway()
      }}
    >
      <header className="ai-head">
        {back ? (
          <button type="button" className="icon-btn" onClick={back} aria-label="Back to the chat">
            <ChevronLeft size={20} />
          </button>
        ) : (
          <button type="button" className="icon-btn" onClick={() => setList(true)} aria-label="Earlier chats" title="Earlier chats">
            <History size={19} />
          </button>
        )}
        <h2 className="ellipsis grow">{list ? 'Earlier chats' : title || 'Ask AI'}</h2>
        {(said || list) && (
          <button
            type="button"
            className="icon-btn"
            onClick={() =>
              void free().then((ok) => {
                if (!ok) return
                newChat()
                setList(false)
              })
            }
            aria-label="New chat"
            title="New chat"
          >
            <SquarePen size={19} />
          </button>
        )}
        <button type="button" className="icon-btn" onClick={putAway} aria-label="Put the chat away" title={beside ? 'Put it away' : 'Back to the page'}>
          <X size={20} />
        </button>
      </header>
      {can && !can.on && owner ? (
        <SwitchOn />
      ) : list ? (
        <Chats onOpen={() => setList(false)} />
      ) : (
        <>
          <Talk onBuild={() => setSheet('build')} />
          <Box onSheet={setSheet} />
        </>
      )}
      {over && <div className="ai-drop">Drop them here</div>}
      {sheet === 'build' && <BuildAsk onClose={shut} onSend={() => (shut(), void send())} />}
      {sheet === 'model' && <PickModel onClose={shut} />}
      {typeof sheet === 'object' && 'pics' in sheet && <Pics at={sheet.pics} onClose={shut} onDraw={(att) => setSheet({ draw: att })} />}
      {typeof sheet === 'object' && 'draw' in sheet && <SketchSheet was={sheet.draw} onClose={shut} />}
    </aside>
  )
}
export type Sheet = 'build' | 'model' | { draw?: Att } | { pics: number }

/** Before there is a key for it: what the creator has to do. */
function SwitchOn() {
  const [busy, setBusy] = useState(false)
  const again = async () => {
    setBusy(true)
    const can = await lookForAi()
    setBusy(false)
    if (!can?.on) toast(can ? 'It is not switched on yet. It is as soon as “Set up accounts” has finished.' : 'There is no connection just now.')
  }
  return (
    <div className="ai-said">
      <div className="col gap12 ai-start">
        <p>
          Claude can answer questions, work out sizes, and build a whole property from photos and plans. It needs a key of your own from Anthropic, who charge you for what is used.
        </p>
        <AiSteps />
        <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={() => void again()}>
          <RotateCw size={16} /> Look again
        </button>
      </div>
    </div>
  )
}

// ───────────────────────── what has been said ─────────────────────────

function Talk({ onBuild }: { onBuild: () => void }) {
  const chat = useAi((s) => s.chat)
  const said = useAi((s) => s.said)
  const coming = useAi((s) => s.coming)
  const busy = useAi((s) => s.busy)
  const opening = useAi((s) => s.opening)
  const sending = useAi((s) => (s.busy === 'sending' ? s.draft : undefined))
  const trouble = useAi((s) => s.trouble)
  const again = useAi((s) => s.again)
  const box = useRef<HTMLDivElement>(null)
  /** They are at the end of it, so what comes next is kept in sight. */
  const end = useRef(true)
  const down = useCallback(() => {
    const [el, s] = [box.current, useAi.getState()]
    // with nothing said yet there is only the page to start from, which is read from the top
    if (el) el.scrollTop = s.said.length || s.busy ? el.scrollHeight : 0
  }, [])
  useLayoutEffect(() => {
    // another chat starts at its end, wherever they were in the last one
    end.current = true
    down()
  }, [chat, down])
  useLayoutEffect(() => {
    if (end.current) down()
  }, [said, coming, busy, trouble, down])
  useLayoutEffect(() => {
    // whatever they have just said is at the end of it, wherever they were reading
    if (!sending) return
    end.current = true
    down()
  }, [sending, down])
  useEffect(() => {
    // the keyboard comes up, or the phone is opened out
    const el = box.current
    if (!el) return
    const see = new ResizeObserver(() => end.current && down())
    see.observe(el)
    return () => see.disconnect()
  }, [down])
  /** The last that was said of each thing that has been made, which is where it is shown as it is now. */
  const last = useMemo(() => new Map(said.flatMap((m) => (m.more?.made ? [[m.more.made, m.id] as const] : []))), [said])
  const start = !said.length && !busy && !opening
  return (
    <div
      ref={box}
      className="ai-said"
      onScroll={(e) => {
        const el = e.currentTarget
        end.current = el.scrollHeight - el.scrollTop - el.clientHeight < 70
      }}
    >
      {start && <Start onBuild={onBuild} />}
      {opening && <p className="muted small">Fetching it…</p>}
      {said.map((m, i) => (
        <Fragment key={m.id}>
          {/* the same thing done twice over is said once */}
          <Line m={m} again={m.who === 'did' && said[i - 1]?.who === 'did' && said[i - 1].words === m.words} />
          {m.more?.made && last.get(m.more.made) === m.id && (jobMade(m.more.made) ? <JobMade id={jobMade(m.more.made)!} /> : <MadeCard id={m.more.made} />)}
        </Fragment>
      ))}
      {sending && <Yours words={sending.words} pics={sending.pics} />}
      {coming && (
        <div className="ai-line">
          <Words text={coming.text} />
        </div>
      )}
      {busy && <Working />}
      {!busy && !opening && !trouble && said.at(-1)?.who === 'you' && <p className="ai-note">Stopped.</p>}
      {!busy && trouble && (
        <div className="issue fail" role="alert">
          <CircleAlert size={16} />
          <span className="grow">{trouble}</span>
          {again && (
            <button type="button" className="btn sm" onClick={lookAgain}>
              Look again
            </button>
          )}
        </div>
      )}
      {!busy && <After />}
    </div>
  )
}

const Line = memo(function Line({ m, again }: { m: Said; again: boolean }) {
  if (again) return null
  if (m.who === 'you') return <Yours words={m.words} pics={m.more?.files} />
  if (m.who === 'note') return <p className="ai-note">{m.words}</p>
  if (m.who === 'did')
    return m.words ? (
      <p className={`ai-did ${m.more?.wrong ? 'not' : ''}`}>
        {m.more?.wrong ? <CircleAlert size={14} /> : <Check size={14} />}
        <span>{m.words}</span>
      </p>
    ) : null
  return (
    <div className="ai-line">
      <Words text={m.words} />
    </div>
  )
})

/** A job that it has made or changed, for as long as it is on the build that is open: the way to it. */
function JobMade({ id }: { id: ID }) {
  const there = useStore((s) => !!s.project?.explains?.some((e) => e.id === id))
  if (!there) return null
  const go = () => {
    if (!window.matchMedia(BESIDE).matches) putAway()
    openJob(id)
  }
  return (
    <div className="ai-made">
      <button type="button" className="btn sm" onClick={go}>
        <ClipboardCheck size={15} /> Go through it
      </button>
    </div>
  )
}

const SHOWN = 6
function Yours({ words, pics }: { words: string; pics?: readonly (Pic | Att)[] }) {
  const [all, setAll] = useState(false)
  const list = all || !pics || pics.length <= SHOWN ? pics : pics.slice(0, SHOWN - 1)
  return (
    <div className="ai-yours">
      {!!list?.length && (
        <div className="ai-thumbs">
          {list.map((p, i) => (
            <figure key={i} title={p.note || p.label || p.name}>
              {p.thumb ? <img src={p.thumb} alt={p.label || KIND[p.kind]} /> : <Images size={20} />}
              <figcaption className="ellipsis">{p.label || KIND[p.kind]}</figcaption>
            </figure>
          ))}
          {pics!.length > list.length && (
            <button type="button" className="ai-more" onClick={() => setAll(true)}>
              {pics!.length - list.length} more
            </button>
          )}
        </div>
      )}
      {words && <p>{words}</p>}
    </div>
  )
}

/** What it is doing, for how long it has been at it, and what can be done meanwhile. */
function Working() {
  const doing = useDoing()
  const busy = useAi((s) => s.busy)
  const secs = useSecs()
  return (
    <div className="ai-working" role="status">
      <Sparkles size={16} className="ai-pulse" />
      <div className="grow">
        <span>{doing}</span>
        {busy !== 'there' && secs >= 8 && <span className="muted"> {clock(secs)}</span>}
        {busy !== 'there' && secs >= 25 && <div className="tiny muted">A whole property takes a few minutes. You can use the rest of the app meanwhile, but keep it open.</div>}
      </div>
      {busy === 'there' && (
        <button type="button" className="btn sm" onClick={takeOver}>
          Carry on here
        </button>
      )}
    </div>
  )
}

/** Under the last answer: where to see what was done, the way back from it, and what it came to. */
function After() {
  const turn = useAi((s) => s.turn)
  const spent = useAi((s) => s.spent)
  const can = useAi((s) => s.can)
  const news = useAi((s) => s.said.at(-1)?.who === 'ai')
  const job = useStore((s) => s.project?.id)
  const drawn = useStore((s) => !!s.project && !s.project.only)
  const undoable = useStore(() => canUndo())
  const owner = useAccount((s) => s.me?.role === 'creator')
  const see = (mode: '2d' | '3d' | 'walk') => {
    useStore.getState().setUi({ screen: 'project', tab: 'model', mode, ...(mode === '2d' ? { face: 'plan' as const } : {}), selection: null })
    if (!window.matchMedia(BESIDE).matches) putAway()
  }
  const made = !!turn?.drawn && turn.job === job && drawn
  const last = spent?.last
  return (
    <>
      {(made || undoable) && (
        <div className="ai-made">
          {made && (
            <>
              <button type="button" className="btn sm" onClick={() => see('2d')}>
                Plan
              </button>
              <button type="button" className="btn sm" onClick={() => see('3d')}>
                3D
              </button>
              <button type="button" className="btn sm" onClick={() => see('walk')}>
                Walk
              </button>
            </>
          )}
          <span className="grow" />
          {undoable && (
            <button type="button" className="btn sm" onClick={undoAll}>
              <Undo2 size={15} /> Undo it all
            </button>
          )}
        </div>
      )}
      {news && !!last && (can?.pays || owner) && (
        <p className="ai-cost">
          {can?.pays ? `That was ${inPence(last)}.` : `That cost you about ${inPence(last)}.`}
          {can?.pays && can.card && can.week !== undefined && can.limit !== undefined && ` ${pounds2(can.week)} of ${pounds2(can.limit)} used this week.`}
          {can?.pays && !can.card && can.pence !== undefined && ` You have ${inPence(Math.max(0, can.pence))} left.`}
        </p>
      )}
    </>
  )
}

/** What it can be asked, before anything has been. */
function Start({ onBuild }: { onBuild: () => void }) {
  const role = useAccount((s) => s.me?.role)
  const job = useStore((s) => s.project)
  const locked = useStore(readOnly)
  const can = useAi((s) => s.can)
  const shut = !!can?.why || can?.may === false
  const trying = useTry((s) => !!s.on)
  const trade = role !== 'customer'
  /** One that has it do something is only there where it does that for them. */
  const asks = (
    trade
      ? job && !locked
        ? ['Check the circuits on this build against BS 7671', ['Put a double socket each side of the bed in bedroom 1', 'change'], ['Make a job for putting a double socket in the kitchen', 'jobs'], ['Make a gaming chair for my library', 'library'], 'What is still to be done on this build?']
        : ['What cable does a 9.5 kW shower need, 18 m from the board?', 'What do I need to put right before I can issue an EICR?', ['Make a gaming chair for my library', 'library'], 'How do I send a build to another engineer?']
      : job
        ? ['What is each fuse for?', ['I would like another double socket in the kitchen', 'suggest'], ['Make a job that shows where I want a light in the hall', 'show_job'], 'Where is the fuse board?']
        : ['What do C1, C2 and C3 mean on a report?', 'How do I ask for some work to be done?', 'What is an RCD, and how do I test mine?']
  ).flatMap((x) => (typeof x === 'string' ? [x] : does(can, x[1]) ? [x[0]] : []))
  const builds = does(can, 'build')
  return (
    <div className="ai-start">
      <p>{trade ? (builds || does(can, 'change') ? 'Ask about a build, the regs or this app, or have it do the work for you. Whatever it does can be undone.' : 'Ask about a build, the regs or this app.') : 'Ask about your build, a report, or this app.'}</p>
      {trade && builds && !shut && (
        <button type="button" className="ai-build" onClick={onBuild}>
          <House size={22} />
          <span>
            <b>Build a property</b>
            <span className="small muted">From photos, a floor plan, or what you tell it</span>
          </span>
        </button>
      )}
      <div className="ai-asks">
        {(shut ? [] : asks).map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => {
              say(q)
              document.querySelector<HTMLTextAreaElement>('.ai-box textarea')?.focus()
            }}
          >
            {q}
          </button>
        ))}
      </div>
      <p className="tiny muted">{trying ? 'This one is made up. What you send goes to nobody and costs nothing. It only knows how to do a few things, but what it does to the build is really done.' : 'What you send goes to Anthropic, who make Claude. It can get things wrong, so check anything that matters.'}</p>
    </div>
  )
}

// ───────────────────────── what they are writing ─────────────────────────

function Box({ onSheet }: { onSheet: (s: Sheet) => void }) {
  const draft = useAi((s) => s.draft)
  const busy = useAi((s) => s.busy)
  const can = useAi((s) => s.can)
  const model = useAi((s) => s.model)
  const effort = useAi((s) => s.effort)
  const role = useAccount((s) => s.me?.role)
  const offline = useAccount((s) => s.offline)
  const drawing = useStore((s) => s.ui.screen === 'project' && s.ui.tab === 'model' && !!s.project && !s.project.only)
  const [adding, setAdding] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const sending = busy === 'sending'
  const words = sending ? '' : draft.words
  const pics = sending ? [] : draft.pics
  // as tall as what is in it, up to a point
  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [words])
  const fine = window.matchMedia('(pointer: fine)').matches
  useEffect(() => {
    // on a laptop there is nothing else to press first. On a phone the keyboard would come up over it
    if (fine && idleFor() < 3000 && !dialogOpen()) area.current?.focus({ preventScroll: true })
  }, [fine])
  if (can?.may === false) return <p className="ai-shut">The AI is not switched on for your account. Ask whoever set the app up for you.</p>
  if (can?.why) return <Shut />
  const ready = !busy && !offline && (!!words.trim() || pics.length > 0)
  const go = () => {
    if (!ready) return
    setAdding(false)
    if (!fine) area.current?.blur()
    void send()
  }
  const blank = pics.filter((p) => p.kind !== 'view' && p.kind !== 'sketch' && !p.label).length
  const name = MODELS.find((m) => m.id === model)?.name.replace('Claude ', '')
  const added = () => setAdding(false)
  return (
    <div className="ai-box">
      {pics.length > 0 && (
        <div className="ai-pics">
          {pics.map((p, i) => (
            <figure key={p.key}>
              <button type="button" onClick={() => onSheet({ pics: i })} aria-label={`${p.label || KIND[p.kind]}: say what it is`}>
                <img src={p.thumb} alt="" />
              </button>
              <figcaption className="ellipsis">{p.label || KIND[p.kind]}</figcaption>
              <button type="button" className="icon-btn" onClick={() => void drop([p.key])} aria-label={`Take off ${p.label || KIND[p.kind]}`}>
                <X size={13} />
              </button>
            </figure>
          ))}
          {blank > 0 && (
            <button type="button" className="ai-label" onClick={() => onSheet({ pics: pics.findIndex((p) => p.kind !== 'view' && p.kind !== 'sketch' && !p.label) })}>
              <Tag size={15} />
              Say what {pics.length === 1 ? 'it is' : 'each is'}
            </button>
          )}
        </div>
      )}
      {adding && (
        <div className="ai-tiles">
          <Choose icon={<Camera size={20} />} label="Take a photo" camera onFiles={added} />
          <Choose icon={<Images size={20} />} label="Photos" onFiles={added} />
          <Choose icon={<FileText size={20} />} label="Floor plan" as="plan" pdf onFiles={added} />
          <button type="button" className="ai-tile" onClick={() => (added(), onSheet({}))}>
            <PencilRuler size={20} />
            <span>Draw a plan</span>
          </button>
          {drawing && (
            <button type="button" className="ai-tile" onClick={() => (added(), void addView())}>
              <Monitor size={20} />
              <span>My drawing</span>
            </button>
          )}
          {role !== 'customer' && does(can, 'build') && (
            <button type="button" className="ai-tile" onClick={() => (added(), onSheet('build'))}>
              <House size={20} />
              <span>Build a property</span>
            </button>
          )}
        </div>
      )}
      <textarea
        ref={area}
        rows={1}
        value={words}
        readOnly={sending}
        placeholder={busy ? 'Say something next' : 'Ask anything'}
        aria-label="Your message"
        enterKeyHint={fine ? 'send' : 'enter'}
        onChange={(e) => say(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey || !fine || e.nativeEvent.isComposing) return
          e.preventDefault()
          go()
        }}
      />
      <div className="ai-foot">
        <button type="button" className={`icon-btn ${adding ? 'on' : ''}`} onClick={() => setAdding(!adding)} aria-expanded={adding} aria-label="Add photos or a plan" title="Add photos or a plan">
          <Plus size={20} />
        </button>
        <button type="button" className="ai-pick" onClick={() => onSheet('model')} title="Which Claude, and how hard it thinks">
          <SlidersHorizontal size={14} />
          <span className="ellipsis">
            {name}, {EFFORT[effort].name.toLowerCase()}
          </span>
        </button>
        <span className="grow" />
        {offline && <span className="tiny warn-text">No connection</span>}
        {busy ? (
          <button type="button" className="ai-send stop" onClick={() => void stop()} disabled={busy === 'stopping' || busy === 'there'} aria-label="Stop" title="Stop">
            <Square size={15} fill="currentColor" />
          </button>
        ) : (
          <button type="button" className="ai-send" onClick={go} disabled={!ready} aria-label="Send" title="Send">
            <ArrowUp size={20} />
          </button>
        )}
      </div>
    </div>
  )
}

/** Nothing more can be asked just now, and what there is to do about it. */
function Shut() {
  const can = useAi((s) => s.can)
  const [busy, setBusy] = useState(false)
  if (!can?.why) return null
  const words = can.why === 'month' ? 'That is as much as you can have from the AI this month. It starts again on the 1st.' : (can.said ?? shut(can))
  const todo = { month: undefined, credit: 'Add a card', card: 'Put it right', week: 'Change the limit', busy: undefined }[can.why]
  return (
    <div className="ai-shut">
      <span className="grow">{words}</span>
      {can.why === 'busy' && (
        <button type="button" className="btn sm" disabled={busy} onClick={() => (setBusy(true), void lookForAi().finally(() => setBusy(false)))}>
          Try again
        </button>
      )}
      {can.owner && todo && (
        <button
          type="button"
          className="btn sm primary"
          onClick={() => {
            openMySpend()
            if (!window.matchMedia(BESIDE).matches) putAway()
          }}
        >
          {todo}
        </button>
      )}
    </div>
  )
}

// ───────────────────────── the ones before ─────────────────────────

const today = () => new Date().toDateString()
const when = (iso: string) => {
  const d = new Date(iso)
  return d.toDateString() === today() ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : fmtDate(iso)
}
function Chats({ onOpen }: { onOpen: () => void }) {
  const list = useAi((s) => s.list)
  const chat = useAi((s) => s.chat)
  const pays = useAi((s) => !!s.can?.pays)
  const [bad, setBad] = useState<string>()
  const [naming, setNaming] = useState<{ id: string; title: string }>()
  useEffect(() => {
    lookForChats().catch((e) => setBad(sorry(e)))
  }, [])
  const open = async (id: string) => {
    if (id !== chat) {
      if (!(await free())) return
      void openChat(id)
    }
    onOpen()
  }
  const name = async () => {
    const x = naming
    setNaming(undefined)
    if (!x?.title.trim() || x.title.trim() === list?.find((c) => c.id === x.id)?.title) return
    await renameChat(x.id, x.title.trim().slice(0, 120)).catch((e) => toast(sorry(e)))
  }
  const away = async (id: string) => {
    if (!(await confirmDialog('Delete this chat?', `What was said in it goes, and the pictures that were sent${useTry.getState().on ? '' : ', here and at Anthropic'}. Anything it built stays.`))) return
    await deleteChat(id).catch((e) => toast(sorry(e)))
  }
  if (!list) return <div className="ai-said"><p className="muted small">{bad ?? 'Fetching them…'}</p></div>
  return (
    <div className="ai-said ai-chats">
      {!list.length && <p className="muted small">There are none yet.</p>}
      {list.map((c) =>
        naming?.id === c.id ? (
          <form
            key={c.id}
            className="ai-naming"
            onSubmit={(e) => {
              e.preventDefault()
              void name()
            }}
          >
            {/* eslint-disable-next-line jsx-a11y/no-autofocus -- it has just been asked for */}
            <input autoFocus value={naming.title} maxLength={120} aria-label="What to call it" onChange={(e) => setNaming({ id: c.id, title: e.target.value })} onBlur={() => void name()} />
          </form>
        ) : (
          <div key={c.id} className={`ai-chat ${c.id === chat ? 'on' : ''}`}>
            <button type="button" className="grow" onClick={() => void open(c.id)}>
              <span className="ellipsis">{c.title}</span>
              <span className="tiny muted ellipsis">{[when(c.last_at), c.job_name, pays && Number(c.pence) > 0 && inPence(Number(c.pence)), c.status !== 'idle' && 'still going'].filter(Boolean).join(' · ')}</span>
            </button>
            <button type="button" className="icon-btn sm" onClick={() => setNaming({ id: c.id, title: c.title })} aria-label={`Rename ${c.title}`} title="Rename">
              <Pencil size={15} />
            </button>
            <button type="button" className="icon-btn sm" onClick={() => void away(c.id)} aria-label={`Delete ${c.title}`} title="Delete">
              <Trash2 size={15} />
            </button>
          </div>
        ),
      )}
    </div>
  )
}
