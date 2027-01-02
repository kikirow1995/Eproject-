// The words of a job's scene, over the drawing that they are about. Whoever makes the job puts them where they are least in the
// way, as big as they need to be, and goes back and forth between the scenes to put them right; whoever is to do the work reads
// them there, and goes back and forth in the same way. Under the drawing, while it is being made, is what there is to point out.

import { ArrowLeft, ArrowLeftRight, ArrowRight, Camera, Check, ChevronDown, ChevronUp, Eye, Gauge, GripVertical, MapPin, MousePointerClick, Pencil, Plus, Send, Spline, Trash2, Undo2, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as KE, type PointerEvent as PE, type ReactNode, type RefObject } from 'react'
import { useRole } from '../account/state'
import { DOINGS, beginning, editExplain, editStep, explainName } from '../model/explain'
import { firstOn, legBetween, litCalled, litOf, panelBox, panelFor, panelFrom, pulled, shapeOf, type PanelBox } from '../model/scenes'
import { jobCalled } from '../model/shown'
import { readOnly, useProject, useStore, useUi, type UI } from '../model/store'
import type { Explain, ExplainStep, Lit, ScenePhoto } from '../model/types'
import { typeOn } from '../ui/caret'
import { followDrag } from '../ui/floating'
import { dialogOpen } from '../ui/kit'
import { addScenePhotos, backToScene, canChange, change, closeJob, dropScene, finishExplaining, goThrough, keepScene, nextScene, putPanel, putRight, sendExplain, setLit, takeThisView, tick } from './explaining'
import { PhotoStep } from './Frames'
import { StepPicture } from './Marks'
import { beScene, beTyped, keepTyped, useScene } from './scene'
import { SceneSheets } from './SceneSheets'
import './explain.css'

/** How tall it is folded down to one line. */
const ROW = 46

/** Something that is being typed. It goes in when there is a pause, and at once when it is asked for, so that nothing said is lost whatever is pressed next. */
function useTyped(value: string, put: (x: string) => void): { text: string; type: (x: string) => void; keep: () => void } {
  const [typed, setTyped] = useState<string>()
  const held = useRef<{ typed?: string; put: (x: string) => void; timer?: ReturnType<typeof setTimeout> }>({ put })
  useLayoutEffect(() => {
    held.current.put = put
  })
  const keep = useCallback(() => {
    const h = held.current
    clearTimeout(h.timer)
    if (h.typed === undefined) return
    const x = h.typed
    h.typed = undefined
    h.put(x)
    setTyped(undefined)
  }, [])
  const type = (x: string) => {
    held.current.typed = x
    setTyped(x)
    clearTimeout(held.current.timer)
    held.current.timer = setTimeout(keep, 600)
  }
  useEffect(() => {
    const off = beTyped(keep)
    return () => {
      keep()
      off()
    }
  }, [keep])
  return { text: typed ?? value, type, keep }
}

/** The room that there is for it: the drawing, less what the bar along the bottom has of it. */
function useRoom(ref: RefObject<HTMLElement | null>, making: boolean): { w: number; h: number } {
  const [room, setRoom] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const over = ref.current?.parentElement
    if (!over) return
    const bar = making ? over.querySelector<HTMLElement>(':scope > .scene-bar') : null
    const look = () => {
      const h = bar?.offsetParent ? Math.min(over.clientHeight, bar.offsetTop - 2) : over.clientHeight
      setRoom((was) => (was.w === over.clientWidth && was.h === h ? was : { w: over.clientWidth, h }))
    }
    look()
    const seen = new ResizeObserver(look)
    seen.observe(over)
    if (bar) seen.observe(bar)
    return () => seen.disconnect()
  }, [ref, making])
  return room
}

const styleOf = (b: PanelBox): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h })
/** The edges and corners that it is made bigger or smaller by, by the way that each of them faces. */
const EDGES = ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw'] as const

export function ScenePanel() {
  const p = useProject()
  const t = useUi().through
  const e = t && p.explains?.find((x) => x.id === t.id)
  const s = e?.steps[t!.i]
  return t && e && s ? <Panel e={e} s={s} i={t.i} making={!!t.edit} /> : null
}

function Panel({ e, s, i, making }: { e: Explain; s: ExplainStep; i: number; making: boolean }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const role = useRole()
  const ref = useRef<HTMLDivElement>(null)
  const { w, h } = useRoom(ref, making)
  const mine = useScene((x) => x.mine)
  const folded = useScene((x) => !!x.folded)
  const moved = useScene((x) => !!x.moved)
  const n = e.steps.length
  const like = shapeOf(w)
  const at = (making ? undefined : mine?.[like]) ?? s.panel?.[like] ?? panelFor(w, h)
  const full = panelBox(at, w, h)
  const box: PanelBox = folded ? { ...full, h: ROW, y: Math.round(8 + Math.max(0, Math.min(1, at.y)) * Math.max(0, h - 16 - ROW)) } : full
  const where = w ? `${like} ${box.x} ${box.y} ${box.w} ${box.h}` : undefined
  // what is looked at is kept clear of it, and what is along the bottom of a narrow screen comes up above it
  const under = like === 'narrow' && !!w && box.w > w - 40 && box.y + box.h > h - 24
  // and what is along the top of a wide one goes beside it
  const beside = like === 'wide' && box.y < 64 && Math.max(box.x, w - box.x - box.w) > 260 ? (box.x + box.w / 2 < w / 2 ? 'l' : 'r') : undefined
  useLayoutEffect(() => {
    useScene.setState({ box: where })
    const over = ref.current?.parentElement
    if (!over) return
    const says = { '--sheet': under && box.h + 6, '--scene-l': beside === 'l' && box.x + box.w + 8, '--scene-r': beside === 'r' && w - box.x + 8 }
    for (const [name, px] of Object.entries(says)) if (px) over.style.setProperty(name, `${px}px`)
    return () => Object.keys(says).forEach((name) => over.style.removeProperty(name))
  }, [where, under, beside, w, box.h])
  useEffect(() => () => useScene.setState({ box: undefined }), [])

  useEffect(() => beScene(() => closeJob()), [])
  useEffect(() => {
    const every = setInterval(() => !document.hidden && keepScene(), 320)
    // put away in the middle of a word: it is kept before the rest of the job is
    const now = () => void (document.hidden && keepTyped())
    document.addEventListener('visibilitychange', now, true)
    window.addEventListener('pagehide', keepTyped, true)
    return () => {
      clearInterval(every)
      document.removeEventListener('visibilitychange', now, true)
      window.removeEventListener('pagehide', keepTyped, true)
    }
  }, [])

  const to = (x: number) => x >= 0 && x < n && x !== i && goThrough(e.id, x)
  useEffect(() => {
    const onKey = (k: KeyboardEvent) => {
      if ((k.key !== 'PageUp' && k.key !== 'PageDown') || dialogOpen()) return
      k.preventDefault()
      to(k.key === 'PageDown' ? i + 1 : i - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const put = (b: PanelBox) => putPanel(like, folded ? { ...panelFrom(b, w, h), h: at.h } : panelFrom(b, w, h))
  /** Take hold of it: by its heading to move it, or by an edge of it. */
  const hold = (edges: string) => (x: PE) => {
    if (x.button > 0 || (!edges && (x.target as Element).closest('button:not(.scene-called), input, textarea'))) return
    const el = ref.current!
    let b = box
    followDrag(
      el,
      x,
      (dx, dy) => {
        b = pulled(box, edges, dx, dy, w, h)
        Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` })
      },
      () => put(b),
    )
  }
  const byKeys = (k: KE) => {
    const by = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[k.key]
    if (!by) return
    k.preventDefault()
    k.stopPropagation()
    put(pulled(box, k.shiftKey ? 'es' : '', by[0], by[1], w, h))
  }

  const grip = (
    <span className="float-grip" role="button" tabIndex={0} aria-label="Move this: drag it, or use the arrow keys. With Shift they make it bigger or smaller" title="Drag to move it. Drag an edge to make it bigger or smaller" onKeyDown={byKeys}>
      <GripVertical size={16} />
    </span>
  )
  const fold = (
    <button className="icon-btn sm" onClick={() => useScene.setState({ folded: !folded })} aria-expanded={!folded} aria-label={folded ? 'Open it out' : 'Fold it away'} title={folded ? 'Open it out' : 'Fold it down to one line'}>
      {folded ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
    </button>
  )
  const close = (
    <button className="icon-btn sm" onClick={() => closeJob()} aria-label="Close this job" title={making ? 'Close it. What you have done is kept' : 'Close'} data-tour="scene-close">
      <X size={17} />
    </button>
  )
  const last = i === n - 1
  const unsent = ro && role === 'customer' && canChange(p, ro, e)
  const back = (
    <button className="btn sm scene-step" disabled={!i} onClick={() => to(i - 1)} aria-label="The scene before" title="The scene before" data-tour="scene-back">
      <ArrowLeft size={16} /> <span>Back</span>
    </button>
  )
  const next =
    last && !making ? (
      unsent ? (
        <button className="btn sm primary scene-step" onClick={() => void sendExplain(e.id)} data-tour="explain-send">
          <Send size={15} /> Send
        </button>
      ) : (
        <button className="btn sm primary scene-step" onClick={() => closeJob()}>
          <Check size={16} /> Close
        </button>
      )
    ) : (
      <button className={`btn sm scene-step ${making ? '' : 'primary'}`} disabled={last} onClick={() => to(i + 1)} aria-label="The next scene" title="The next scene" data-tour="through-next">
        <span>Next</span> <ArrowRight size={16} />
      </button>
    )
  /** The whole of it, from the scene that is up: to be named, shared, sent, or looked through as pictures. */
  const all = () => (closeJob(), useStore.getState().project?.explains?.some((x) => x.id === e.id) && useStore.getState().setUi({ explainId: e.id, explainAt: i }))

  if (folded)
    return (
      <>
        <div ref={ref} className="float scene-panel folded" style={styleOf(box)} role="region" aria-label="The job" onPointerDown={hold('')} data-tour="through-bar">
          {grip}
          <button className="icon-btn sm" disabled={!i} onClick={() => to(i - 1)} aria-label="The scene before">
            <ArrowLeft size={17} />
          </button>
          <button className="scene-called grow" onClick={() => useScene.setState({ folded: false })} title="Open it out">
            <b>{i + 1}</b>/{n} {s.words.trim() || explainName(e)}
          </button>
          {moved && (
            <button className="icon-btn sm" onClick={backToScene} aria-label="Back to this scene" title="Back to this scene">
              <Undo2 size={16} />
            </button>
          )}
          <button className="icon-btn sm" disabled={last} onClick={() => to(i + 1)} aria-label="The next scene">
            <ArrowRight size={17} />
          </button>
          {fold}
          {close}
        </div>
        <SceneSheets e={e} s={s} making={making} />
      </>
    )

  return (
    <>
      <div ref={ref} className={`float scene-panel ${under ? 'under' : ''} ${box.h < 240 ? 'low' : ''}`} style={{ ...styleOf(box), ...(w ? {} : { visibility: 'hidden' }) }} role="region" aria-label="The job" data-tour="through-bar">
        <div className="scene-head" onPointerDown={hold('')}>
          {grip}
          <Called key={e.id} e={e} s={s} making={making} />
          {!making && canChange(p, ro, e) && (
            <button className="icon-btn sm" onClick={putRight} aria-label="Change this job" title="Change this job" data-tour="scene-change">
              <Pencil size={15} />
            </button>
          )}
          {fold}
          {close}
        </div>
        <Body key={s.id} e={e} s={s} making={making} />
        {moved && (
          <div className="scene-moved" role="status">
            {making && (
              <button className="btn sm" onClick={takeThisView} title="Look at this scene from here from now on" data-tour="scene-view">
                <Eye size={15} /> Use this view
              </button>
            )}
            <button className="btn sm" onClick={backToScene}>
              <Undo2 size={15} /> {making ? 'Put it back' : 'Back to this scene'}
            </button>
          </div>
        )}
        <div className="scene-foot">
          {back}
          <button className="scene-at" onClick={all} title="See all of this job: its name, who it is for, sharing it and the pictures" data-tour="scene-all">
            <span className="scene-word">Scene </span>
            <b>{i + 1}</b> of {n}
          </button>
          {making && (
            <button className="icon-btn sm" onClick={dropScene} aria-label="Delete this scene" title="Delete this scene">
              <Trash2 size={15} />
            </button>
          )}
          {!making && !ro && (
            <button className={`btn sm scene-done ${s.done ? 'on' : ''}`} aria-pressed={!!s.done} onClick={() => tick(e.id, s.id)} title={s.done ? 'Not done after all' : 'This part of the job is done'} data-tour="scene-done">
              <Check size={15} /> <span>Done</span>
            </button>
          )}
          {next}
        </div>
        {EDGES.map((x) => (
          <span key={x} className={`scene-edge ${x}`} onPointerDown={hold(x)} aria-hidden />
        ))}
      </div>
      <SceneSheets e={e} s={s} making={making} />
    </>
  )
}

/** The building that it is for, and what the job is called: pressed by whoever is making it, it can be called something else. */
function Called({ e, s, making }: { e: Explain; s: ExplainStep; making: boolean }) {
  const p = useProject()
  const name = explainName(e)
  // one that is called by what is said in this scene has that right under it
  const same = !making && s.words.trim().startsWith(name.replace(/…$/, ''))
  const [naming, setNaming] = useState(false)
  const { text, type, keep } = useTyped(e.name, (x) => change((d) => editExplain(d, e.id, (y) => void (y.name = x)), `name:${e.id}`))
  const done = () => (keep(), setNaming(false))
  return (
    <div className="grow scene-name">
      <span className={same ? 'scene-called bold' : 'scene-build'}>{jobCalled(p)}</span>
      {making && naming ? (
        <input className="input" value={text} maxLength={180} placeholder="What is the job called?" autoFocus onChange={(x) => type(x.target.value)} onBlur={done} onKeyDown={(x) => (x.key === 'Enter' || x.key === 'Escape') && (x.stopPropagation(), done())} aria-label="What the job is called" />
      ) : making ? (
        <button className={`scene-called ${text.trim() ? '' : 'faint'}`} onClick={() => setNaming(true)} title="Call it something else" data-tour="scene-name">
          {text.trim() || 'Name this job'}
        </button>
      ) : (
        !same && <b className="scene-called">{name}</b>
      )}
    </div>
  )
}

/** What needs doing, what it is about, and its photos. */
function Body({ e, s, making }: { e: Explain; s: ExplainStep; making: boolean }) {
  const p = useProject()
  const customer = useRole() === 'customer'
  const words = useRef<HTMLTextAreaElement>(null)
  const { text, type, keep } = useTyped(s.words, (x) => change((d) => editStep(d, e.id, s.id, (y) => ({ ...y, words: x })), `words:${s.id}`))
  const lit = litOf(s)
  const about = firstOn(lit)?.on
  const ways = making && lit.length ? DOINGS.map((d) => ({ d, says: beginning(p, d, about) })) : []
  const fresh = !text.trim() || ways.some((x) => x.says === text)
  // what was drawn on the picture by hand is not on the drawing: that picture is to be seen with it
  const drawn = s.view !== 'photo' && (s.marks.length > 1 || s.marks.some((m) => m.t !== 'ring'))
  const shots: ScenePhoto[] = [...(drawn ? [{ id: s.pic, w: s.w, h: s.h, marks: s.marks }] : []), ...(s.photos ?? [])]
  // with a keyboard there to type on, straight to it. On a phone one would come up over the drawing
  useEffect(() => {
    if (making && useScene.getState().fresh === s.id && window.matchMedia('(pointer: fine)').matches) typeOn(words.current)
  }, [making, s.id])
  return (
    <div className="scene-body">
      {s.view === 'photo' && (
        <button className="scene-shot" onClick={() => useScene.setState({ photo: s.pic })} aria-label="See it bigger">
          <StepPicture s={s} />
        </button>
      )}
      {making ? (
        <textarea
          ref={words}
          className="input scene-words"
          value={text}
          maxLength={8000}
          placeholder={customer ? 'What would you like done here?' : 'What needs doing here?'}
          aria-label="What needs doing here"
          onChange={(x) => type(x.target.value)}
          onBlur={keep}
          onKeyDown={(x) => x.key === 'Escape' && (x.stopPropagation(), x.currentTarget.blur())}
          data-tour="scene-words"
        />
      ) : (
        !!s.words.trim() && <div className="step-words">{s.words.trim()}</div>
      )}
      {!making && !s.words.trim() && !lit.length && !shots.length && <div className="step-words faint">Nothing written for this one.</div>}
      {fresh && ways.length > 0 && (
        <div className="scene-chips" role="group" aria-label="Words to begin with">
          {ways.map((x) => (
            <button
              key={x.d}
              type="button"
              className={`chip ${text === x.says ? 'on' : ''}`}
              onClick={() => {
                type(x.says)
                const el = words.current
                el?.focus()
                requestAnimationFrame(() => el?.setSelectionRange(x.says.length, x.says.length))
              }}
            >
              {x.d}
            </button>
          ))}
        </div>
      )}
      {lit.length > 0 && <LitChips s={s} lit={lit} making={making} />}
      {shots.length > 0 && (
        <div className="scene-shots">
          {shots.map((x, n) => (
            <button key={x.id} className="scene-thumb" onClick={() => useScene.setState({ photo: x.id })} aria-label={`Photo ${n + 1}: see it bigger`}>
              <StepPicture s={{ w: x.w, h: x.h, marks: x.marks ?? [], pic: x.id }} small />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** What is lit up, one by one: what each is, and to whoever is making it the way to take it off again. */
function LitChips({ s, lit, making }: { s: ExplainStep; lit: readonly Lit[]; making: boolean }) {
  const p = useProject()
  const round = useMemo(() => new Map(making ? lit.flatMap((x) => (x.t === 'leg' ? [[x.id, legBetween(p, x.a, x.b, true)] as const] : [])) : []), [p, lit, making])
  const ask = (x: Lit) => (x.t === 'place' ? () => useScene.setState({ asking: { t: 'place', id: x.id } }) : x.t === 'reading' ? () => useScene.setState({ asking: { t: 'reading', on: x.on } }) : undefined)
  return (
    <div className="scene-chips" role="group" aria-label="What is highlighted">
      {making && (
        <button type="button" className={`chip ${s.alone ? 'on' : ''}`} aria-pressed={!!s.alone} onClick={() => setLit((x) => [...x], !s.alone)} title="Leave the rest of the electrics out of this scene, so that only what is highlighted is seen" data-tour="scene-alone">
          <Eye size={13} /> Only these
        </button>
      )}
      {lit.map((x) => {
        const press = making ? ask(x) : undefined
        const other = round.get(x.id)
        const called = x.t === 'place' && making && !x.kind && !x.say ? `${x.letter}: what goes here?` : litCalled(p, x)
        return (
          <span key={x.id} className={`chip lit-chip ${x.t}`}>
            {press ? (
              <button type="button" className="lit-what" onClick={press} title={x.t === 'place' ? 'Say what is to go here' : 'Show another reading'}>
                {called}
              </button>
            ) : (
              <span className="lit-what">{called}</span>
            )}
            {other && x.t === 'leg' && (
              <button type="button" className="lit-do" onClick={() => setLit((all) => all.map((y) => (y.id === x.id && y.t === 'leg' ? { ...y, cables: other } : y)))} aria-label="The other way round the ring" title="The other way round the ring">
                <ArrowLeftRight size={13} />
              </button>
            )}
            {making && (
              <button type="button" className="lit-do" onClick={() => setLit((all) => all.filter((y) => y.id !== x.id))} aria-label={`Take ${called} off`} title="Take it off">
                <X size={13} />
              </button>
            )}
          </span>
        )
      })}
    </div>
  )
}

const WAYS: { id: NonNullable<UI['lighting']>; tour: string; label: string; icon: ReactNode; title: string }[] = [
  { id: 'thing', tour: 'scene-thing', label: 'Item', icon: <MousePointerClick size={18} />, title: 'Highlight an accessory, a board, a cable or anything else on the drawing' },
  { id: 'leg', tour: 'scene-leg', label: 'Leg', icon: <Spline size={18} />, title: 'Highlight the cable between any two places' },
  { id: 'reading', tour: 'scene-reading', label: 'Reading', icon: <Gauge size={18} />, title: 'Show a test reading beside what it was taken at' },
  { id: 'place', tour: 'scene-place', label: 'Place', icon: <MapPin size={18} />, title: 'Put a letter where something is to go' },
]

/** What the next tap points out. What was said about the last one is over with, unless it is the way to take something back. */
function way(lighting: UI['lighting']): void {
  const s = useStore.getState()
  if (s.said && !s.said.undo) useStore.setState({ said: undefined })
  s.setUi({ lighting, legFrom: undefined, tool: 'explain' })
}

/** Along the bottom of the drawing while a job is being made: what there is to point out, and the next scene. */
export function SceneBar() {
  const ui = useUi()
  const ro = useStore(readOnly)
  const busy = useScene((x) => !!x.busy)
  const how = ui.lighting ?? 'thing'
  return (
    <div className="float wirebar scene-bar" role="toolbar" aria-label="Highlight something, or add a scene">
      {WAYS.filter((x) => x.id !== 'reading' || !ro).map((x) => (
        <button key={x.id} className={`tool ${how === x.id ? 'on' : ''}`} aria-pressed={how === x.id} title={x.title} onClick={() => way(x.id)} data-tour={x.tour}>
          {x.icon}
          <span>{x.label}</span>
        </button>
      ))}
      <PhotoStep icon={<Camera size={18} />} label="Photo" className="tool" many title="Add a photo to this scene: take one, or choose one that is on the device" onFiles={(f) => void addScenePhotos(f)} />
      <span className="scene-sep" />
      <button className="tool scene-new" disabled={busy} onClick={nextScene} title="The next part of the job: move to it, highlight it, and say what it is" data-tour="scene-new">
        <Plus size={18} />
        <span>New scene</span>
      </button>
      <button className="tool" disabled={busy} onClick={finishExplaining} title="Finish: name it, say who it is for, and send or share it" data-tour="explain-finish">
        <Check size={18} />
        <span>Finish</span>
      </button>
    </div>
  )
}
