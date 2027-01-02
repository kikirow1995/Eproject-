// The chat with the AI, whichever side of the app it is on. It is beside the page where there is room for both, over the right-hand
// side of it where there is not, and over all of it on a phone, with the menu still there. While something is being done on the page
// it is one line along the bottom. What is not the same for the two sides is given to it in `parts`.

import { ArrowUp, Check, ChevronLeft, CircleAlert, History, Images, Pencil, Plus, RotateCw, SlidersHorizontal, Sparkles, Square, SquarePen, Tag, Trash2, X } from 'lucide-react'
import { type ClipboardEvent, type DragEvent, Fragment, memo, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { shut } from '../../supabase/functions/_shared/chatSay'
import { EFFORT, MODELS } from '../../supabase/functions/_shared/models'
import { AiSteps } from '../account/AiSteps'
import { sorry } from '../account/api'
import { useAccount } from '../account/state'
import { idleFor } from '../platform/beside'
import { useTry } from '../try/state'
import { typeOn } from '../ui/caret'
import { fmtDate, useScreen } from '../ui/kit'
import './ai.css'
import { KIND } from './Choose'
import { type Front, useDoing, useFront } from './front'
import { type Att, BESIDE, besidePage, type Pic, type Said } from './state'
import { inPence, pounds2 } from './text'
import { Words } from './Words'

export interface Parts {
  /** What it can be asked, before anything has been. */
  start: ReactNode
  /** Before there is a key for it, for whoever runs the app: what it can do. */
  what: string
  /** Under the last of what was said about something that it made: the way to it, or how it looks now. */
  made: (id: string) => ReactNode
  /** Under the last answer: where what was done is to be seen, and the way back from it. */
  after?: ReactNode
  /** Ways of putting a picture with what is being written. `done`: one of them has been taken. */
  tiles: (done: () => void) => ReactNode
  /** What the button is called that they are behind. */
  add: string
  /** Whether a picture that nobody has said anything about wants saying what it is. */
  asks?: (p: Att) => boolean
  onModel: () => void
  onPics: (at: number) => void
  /** Where whoever pays for it puts right that no more can be used. */
  onLimit?: () => void
  /** What is said once it has been at it for a while. */
  long: string
}

/** `children`: whatever is open over it. */
export function ChatPanel({ parts, children }: { parts: Parts; children?: ReactNode }) {
  const { store: useChat, hold, engine } = useFront()
  const strip = useChat((s) => s.up === 'strip')
  useEffect(() => {
    void hold.findDraft()
    void engine.begin()
  }, [hold, engine])
  return strip ? <Strip /> : <Panel parts={parts}>{children}</Panel>
}

/** Seconds since it was begun, once it has been long enough to wonder. */
function useSecs(): number {
  const { store: useChat } = useFront()
  const since = useChat((s) => s.since)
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
  const { store: useChat, engine, open, close } = useFront()
  const doing = useDoing()
  const busy = useChat((s) => s.busy)
  const trouble = useChat((s) => s.trouble)
  const last = useChat((s) => s.said.at(-1)?.words)
  const opening = useChat((s) => s.opening)
  // it had nothing to say in the end
  useEffect(() => {
    if (!busy && !opening && !trouble && !last) close()
  }, [busy, opening, trouble, last, close])
  return (
    <div className={`ai-strip ${doing ? '' : 'over'}`} role="status">
      <button type="button" className="ai-strip-go" onClick={open}>
        <Sparkles size={17} className={doing ? 'ai-pulse' : ''} />
        <span className="ellipsis grow">{doing ?? trouble ?? last?.replace(/\*\*/g, '') ?? 'One moment'}</span>
        {!doing && !opening && <b>Read it</b>}
      </button>
      {doing ? (
        <button type="button" className="btn sm" onClick={() => void engine.stop()} disabled={busy === 'stopping'}>
          Stop
        </button>
      ) : (
        <button type="button" className="icon-btn sm" onClick={close} aria-label="Put it away">
          <X size={16} />
        </button>
      )}
    </div>
  )
}

// ───────────────────────── all of it ─────────────────────────

/** Something is going on: it is stopped first, if they say so. */
function free({ engine, ask }: Front, act: () => void): void {
  if (!engine.atWork()) return act()
  ask({ title: 'Stop what it is doing?', words: 'It is still at work on the last thing you asked for. What it has done so far stays as it is.', yes: 'Stop it', act: () => void engine.stop().then(() => void (engine.atWork() || act())) })
}

function Panel({ parts, children }: { parts: Parts; children?: ReactNode }) {
  const front = useFront()
  const { store: useChat, engine, hold, away, under, useBack } = front
  const [list, setList] = useState(false)
  const [over, setOver] = useState(false)
  const beside = useScreen(BESIDE)
  const title = useChat((s) => s.title)
  const can = useChat((s) => s.can)
  const said = useChat((s) => s.said.length > 0 || !!s.busy || !!s.opening)
  const owner = useAccount((s) => s.me?.role === 'creator')
  const box = useRef<HTMLElement>(null)

  const take = (e: DragEvent, on: boolean) => {
    if (![...e.dataTransfer.types].includes('Files')) return
    e.preventDefault()
    setOver(on)
  }
  const dropped = (e: DragEvent) => {
    take(e, false)
    if (e.dataTransfer.files.length) void hold.addFiles([...e.dataTransfer.files])
  }
  const pasted = (e: ClipboardEvent) => {
    const files = [...e.clipboardData.files]
    if (!files.length) return
    e.preventDefault()
    void hold.addFiles(files)
  }
  const back = list ? () => setList(false) : undefined
  // beside the page it is no part of it, and Back is for the page
  useBack(beside ? undefined : (back ?? away))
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
        if (e.key !== 'Escape' || under()) return
        e.stopPropagation()
        if (back) back()
        else away()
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
              free(front, () => {
                engine.newChat()
                setList(false)
              })
            }
            aria-label="New chat"
            title="New chat"
          >
            <SquarePen size={19} />
          </button>
        )}
        <button type="button" className="icon-btn" onClick={away} aria-label="Put the chat away" title={beside ? 'Put it away' : 'Back to the page'}>
          <X size={20} />
        </button>
      </header>
      {can && !can.on && owner ? (
        <SwitchOn what={parts.what} />
      ) : list ? (
        <Chats onOpen={() => setList(false)} />
      ) : (
        <>
          <Talk parts={parts} />
          <Box parts={parts} />
        </>
      )}
      {over && <div className="ai-drop">Drop them here</div>}
      {children}
    </aside>
  )
}

/** Before there is a key for it: what the creator has to do. */
function SwitchOn({ what }: { what: string }) {
  const { look, toast } = useFront()
  const [busy, setBusy] = useState(false)
  const again = async () => {
    setBusy(true)
    const can = await look()
    setBusy(false)
    if (!can?.on) toast(can ? 'It is not switched on yet. It is as soon as “Set up accounts” has finished.' : 'There is no connection just now.')
  }
  return (
    <div className="ai-said">
      <div className="col gap12 ai-start">
        <p>{what} It needs a key of your own from Anthropic, who charge you for what is used.</p>
        <AiSteps />
        <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={() => void again()}>
          <RotateCw size={16} /> Look again
        </button>
      </div>
    </div>
  )
}

// ───────────────────────── what has been said ─────────────────────────

function Talk({ parts }: { parts: Parts }) {
  const { store: useChat, engine } = useFront()
  const chat = useChat((s) => s.chat)
  const said = useChat((s) => s.said)
  const coming = useChat((s) => s.coming)
  const busy = useChat((s) => s.busy)
  const opening = useChat((s) => s.opening)
  const sending = useChat((s) => (s.busy === 'sending' ? s.draft : undefined))
  const trouble = useChat((s) => s.trouble)
  const again = useChat((s) => s.again)
  const box = useRef<HTMLDivElement>(null)
  /** They are at the end of it, so what comes next is kept in sight. */
  const end = useRef(true)
  const down = useCallback(() => {
    const [el, s] = [box.current, useChat.getState()]
    // with nothing said yet there is only the page to start from, which is read from the top
    if (el) el.scrollTop = s.said.length || s.busy ? el.scrollHeight : 0
  }, [useChat])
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
      {start && parts.start}
      {opening && <p className="muted small">Fetching it…</p>}
      {said.map((m, i) => (
        <Fragment key={m.id}>
          {/* the same thing done twice over is said once */}
          <Line m={m} again={m.who === 'did' && said[i - 1]?.who === 'did' && said[i - 1].words === m.words} />
          {m.more?.made && last.get(m.more.made) === m.id && parts.made(m.more.made)}
        </Fragment>
      ))}
      {sending && <Yours words={sending.words} pics={sending.pics} />}
      {coming && (
        <div className="ai-line">
          <Words text={coming.text} />
        </div>
      )}
      {busy && <Working long={parts.long} />}
      {!busy && !opening && !trouble && said.at(-1)?.who === 'you' && <p className="ai-note">Stopped.</p>}
      {!busy && trouble && (
        <div className="issue fail" role="alert">
          <CircleAlert size={16} />
          <span className="grow">{trouble}</span>
          {again && (
            <button type="button" className="btn sm" onClick={engine.lookAgain}>
              Look again
            </button>
          )}
        </div>
      )}
      {!busy && parts.after}
      {!busy && <Cost />}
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
function Working({ long }: { long: string }) {
  const { store: useChat, engine } = useFront()
  const doing = useDoing()
  const busy = useChat((s) => s.busy)
  const secs = useSecs()
  return (
    <div className="ai-working" role="status">
      <Sparkles size={16} className="ai-pulse" />
      <div className="grow">
        <span>{doing}</span>
        {busy !== 'there' && secs >= 8 && <span className="muted"> {clock(secs)}</span>}
        {busy !== 'there' && secs >= 25 && <div className="tiny muted">{long}</div>}
      </div>
      {busy === 'there' && (
        <button type="button" className="btn sm" onClick={engine.takeOver}>
          Carry on here
        </button>
      )}
    </div>
  )
}

/** What the last answer came to, for whoever pays for it. */
function Cost() {
  const { store: useChat } = useFront()
  const last = useChat((s) => s.spent?.last)
  const can = useChat((s) => s.can)
  const news = useChat((s) => s.said.at(-1)?.who === 'ai')
  const owner = useAccount((s) => s.me?.role === 'creator')
  if (!news || !last || !(can?.pays || owner)) return null
  return (
    <p className="ai-cost">
      {can?.pays ? `That was ${inPence(last)}.` : `That cost you about ${inPence(last)}.`}
      {can?.pays && can.card && can.week !== undefined && can.limit !== undefined && ` ${pounds2(can.week)} of ${pounds2(can.limit)} used this week.`}
      {can?.pays && !can.card && can.pence !== undefined && ` You have ${inPence(Math.max(0, can.pence))} left.`}
    </p>
  )
}

/** What there is to ask, each of them one press from being written. */
export function Asks({ of }: { of: readonly string[] }) {
  const { hold } = useFront()
  return (
    <div className="ai-asks">
      {of.map((q) => (
        <button
          key={q}
          type="button"
          onClick={() => {
            hold.say(q)
            document.querySelector<HTMLTextAreaElement>('.ai-box textarea')?.focus()
          }}
        >
          {q}
        </button>
      ))}
    </div>
  )
}
/** Where what is sent goes, and what it is worth. */
export const Sent = ({ made }: { /** What the one that is made up really does. */ made: string }) => {
  const trying = useTry((s) => !!s.on)
  return <p className="tiny muted">{trying ? `This one is made up. What you send goes to nobody and costs nothing. ${made}` : 'What you send goes to Anthropic, who make Claude. It can get things wrong, so check anything that matters.'}</p>
}

// ───────────────────────── what they are writing ─────────────────────────

function Box({ parts }: { parts: Parts }) {
  const { store: useChat, engine, hold, under } = useFront()
  const draft = useChat((s) => s.draft)
  const busy = useChat((s) => s.busy)
  const can = useChat((s) => s.can)
  const model = useChat((s) => s.model)
  const effort = useChat((s) => s.effort)
  const offline = useAccount((s) => s.offline)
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
    if (fine && idleFor() < 3000 && !under()) typeOn(area.current)
  }, [fine, under])
  if (can?.may === false) return <p className="ai-shut">The AI is not switched on for your account. Ask whoever set the app up for you.</p>
  if (can?.why) return <Shut onLimit={parts.onLimit} />
  const ready = !busy && !offline && (!!words.trim() || pics.length > 0)
  const go = () => {
    if (!ready) return
    setAdding(false)
    if (!fine) area.current?.blur()
    void engine.send()
  }
  const blank = pics.filter((p) => !p.label && parts.asks?.(p)).length
  const name = MODELS.find((m) => m.id === model)?.name.replace('Claude ', '')
  return (
    <div className="ai-box">
      {pics.length > 0 && (
        <div className="ai-pics">
          {pics.map((p, i) => (
            <figure key={p.key}>
              <button type="button" onClick={() => parts.onPics(i)} aria-label={`${p.label || KIND[p.kind]}: say what it is`}>
                <img src={p.thumb} alt="" />
              </button>
              <figcaption className="ellipsis">{p.label || KIND[p.kind]}</figcaption>
              <button type="button" className="icon-btn" onClick={() => void hold.drop([p.key])} aria-label={`Take off ${p.label || KIND[p.kind]}`}>
                <X size={13} />
              </button>
            </figure>
          ))}
          {blank > 0 && (
            <button type="button" className="ai-label" onClick={() => parts.onPics(pics.findIndex((p) => !p.label && parts.asks?.(p)))}>
              <Tag size={15} />
              Say what {pics.length === 1 ? 'it is' : 'each is'}
            </button>
          )}
        </div>
      )}
      {adding && <div className="ai-tiles">{parts.tiles(() => setAdding(false))}</div>}
      <textarea
        ref={area}
        rows={1}
        value={words}
        readOnly={sending}
        placeholder={busy ? 'Say something next' : 'Ask anything'}
        aria-label="Your message"
        enterKeyHint={fine ? 'send' : 'enter'}
        onChange={(e) => hold.say(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey || !fine || e.nativeEvent.isComposing) return
          e.preventDefault()
          go()
        }}
      />
      <div className="ai-foot">
        <button type="button" className={`icon-btn ${adding ? 'on' : ''}`} onClick={() => setAdding(!adding)} aria-expanded={adding} aria-label={parts.add} title={parts.add}>
          <Plus size={20} />
        </button>
        <button type="button" className="ai-pick" onClick={parts.onModel} title="Which Claude, and how hard it thinks">
          <SlidersHorizontal size={14} />
          <span className="ellipsis">
            {name}, {EFFORT[effort].name.toLowerCase()}
          </span>
        </button>
        <span className="grow" />
        {offline && <span className="tiny warn-text">No connection</span>}
        {busy ? (
          <button type="button" className="ai-send stop" onClick={() => void engine.stop()} disabled={busy === 'stopping' || busy === 'there'} aria-label="Stop" title="Stop">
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
function Shut({ onLimit }: { onLimit?: () => void }) {
  const { store: useChat, look, away } = useFront()
  const can = useChat((s) => s.can)
  const [busy, setBusy] = useState(false)
  if (!can?.why) return null
  const words = can.why === 'month' ? 'That is as much as you can have from the AI this month. It starts again on the 1st.' : (can.said ?? shut(can))
  const todo = { month: undefined, credit: 'Add a card', card: 'Put it right', week: 'Change the limit', busy: undefined }[can.why]
  return (
    <div className="ai-shut">
      <span className="grow">{words}</span>
      {can.why === 'busy' && (
        <button type="button" className="btn sm" disabled={busy} onClick={() => (setBusy(true), void look().finally(() => setBusy(false)))}>
          Try again
        </button>
      )}
      {can.owner && todo && onLimit && (
        <button
          type="button"
          className="btn sm primary"
          onClick={() => {
            onLimit()
            if (!besidePage()) away()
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
  const front = useFront()
  const { store: useChat, engine, ask, toast } = front
  const list = useChat((s) => s.list)
  const chat = useChat((s) => s.chat)
  const pays = useChat((s) => !!s.can?.pays)
  const [bad, setBad] = useState<string>()
  const [naming, setNaming] = useState<{ id: string; title: string }>()
  useEffect(() => {
    engine.lookForChats().catch((e) => setBad(sorry(e)))
  }, [engine])
  const open = (id: string) => {
    if (id === chat) return onOpen()
    free(front, () => {
      void engine.openChat(id)
      onOpen()
    })
  }
  const name = async () => {
    const x = naming
    setNaming(undefined)
    if (!x?.title.trim() || x.title.trim() === list?.find((c) => c.id === x.id)?.title) return
    await engine.renameChat(x.id, x.title.trim().slice(0, 120)).catch((e) => toast(sorry(e)))
  }
  const gone = (id: string) =>
    ask({
      title: 'Delete this chat?',
      words: `What was said in it goes, and the pictures that were sent${useTry.getState().on ? '' : ', here and at Anthropic'}. Anything it built stays.`,
      yes: 'Delete',
      bad: true,
      act: () => void engine.deleteChat(id).catch((e) => toast(sorry(e))),
    })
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
            <input autoFocus value={naming.title} maxLength={120} aria-label="What to call it" onChange={(e) => setNaming({ id: c.id, title: e.target.value })} onBlur={() => void name()} onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setNaming(undefined))} />
          </form>
        ) : (
          <div key={c.id} className={`ai-chat ${c.id === chat ? 'on' : ''}`}>
            <button type="button" className="grow" onClick={() => open(c.id)}>
              <span className="ellipsis">{c.title}</span>
              <span className="tiny muted ellipsis">{[when(c.last_at), c.job_name, pays && Number(c.pence) > 0 && inPence(Number(c.pence)), c.status !== 'idle' && 'still going'].filter(Boolean).join(' · ')}</span>
            </button>
            <button type="button" className="icon-btn sm" onClick={() => setNaming({ id: c.id, title: c.title })} aria-label={`Rename ${c.title}`} title="Rename">
              <Pencil size={15} />
            </button>
            <button type="button" className="icon-btn sm" onClick={() => gone(c.id)} aria-label={`Delete ${c.title}`} title="Delete">
              <Trash2 size={15} />
            </button>
          </div>
        ),
      )}
    </div>
  )
}
