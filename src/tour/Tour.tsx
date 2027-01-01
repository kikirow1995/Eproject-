// What a demo puts on the screen: a bar along the top saying what is being done, with the controls; a ring round
// whatever is being pointed at and a hand that goes to it; and the list of demos to choose from.

import { ChevronDown, ChevronLeft, ChevronRight, CirclePlay, Clock, ListVideo, Pause, Play, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { dialogOpen, Modal, Seg, Toggle } from '../ui/kit'
import { bringUp, canSpeak, seen, usePointer } from './hand'
import { ICONS, showsFor } from './shows'
import { useTour } from './state'
import { howLong, minutes, titled, type Show } from './step'
import { aboutNav, askLeave, cancelLeave, canKeep, closeTourMenu, current, hadAGo, leaveTour, next, pauseTour, playTour, prev, setSpeed, setVoice, showMenu, startAt, startTour } from './tour'
import './tour.css'

/** A ring round whatever the demo is talking about. It follows the thing if the screen moves. */
function Ring({ selector }: { selector?: string }) {
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  useEffect(() => {
    if (!selector) return setBox(null)
    // unlike anything measured, so that a target that is not on the screen takes the mark of the step before away
    let last: string | undefined
    let shown = false
    const measure = () => {
      if (!shown) {
        const el = seen(selector, true)
        if (el) {
          bringUp(el)
          shown = true
        }
      }
      const found = seen(selector)?.getBoundingClientRect()
      const top = document.querySelector('.tourbar')?.getBoundingClientRect().bottom ?? 0
      const b = found
        ? (() => {
            const pad = 5
            const x = Math.max(2, found.left - pad)
            const y = Math.max(top + 2, found.top - pad)
            return { x, y, w: Math.min(window.innerWidth - 2, found.right + pad) - x, h: Math.min(window.innerHeight - 2, found.bottom + pad) - y }
          })()
        : null
      const key = b ? `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.w)},${Math.round(b.h)}` : ''
      if (key !== last) {
        last = key
        setBox(b && b.w > 6 && b.h > 6 ? b : null)
      }
    }
    measure()
    const id = setInterval(measure, 200)
    return () => clearInterval(id)
  }, [selector])
  if (!box) return null
  return <div className="tour-ring" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} aria-hidden="true" />
}

/** The hand that does the pressing. */
function HandOnIt() {
  const at = usePointer((s) => s.at)
  const [was, setWas] = useState(at)
  // it fades where it was, rather than flying off to a corner
  useEffect(() => void (at && setWas(at)), [at])
  const p = at ?? was
  if (!p) return null
  return (
    <div className={`tour-hand ${at ? '' : 'away'}`} style={{ transform: `translate(${p.x}px, ${p.y}px)` }} aria-hidden="true">
      {p.taps > 0 && at && <i key={`m${p.taps}`} />}
      <svg key={`h${p.taps}`} className={p.taps > 0 ? 'down' : ''} width="30" height="34" viewBox="0 0 30 34">
        <path
          d="M11 2.5c-1.9 0-3 1.4-3 3.2v13l-2.2-2.3c-1.3-1.4-3.2-1.4-4.3-.2-1 1.1-.9 2.7.1 4l6.6 8.6c1.8 2.3 4 3.4 7 3.4h3.3c5 0 8.5-3.4 8.5-8.4v-6.6c0-1.7-1.1-2.9-2.6-2.9-.7 0-1.3.2-1.8.7-.4-1.3-1.4-2.1-2.7-2.1-.8 0-1.5.3-2 .8-.5-1-1.4-1.6-2.5-1.6-.5 0-1 .1-1.4.4V5.7c0-1.8-1.1-3.2-3-3.2z"
          fill="#fff"
          stroke="#10151d"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}

function Bar() {
  const t = useTour()
  const ref = useRef<HTMLDivElement>(null)
  const show = current()!
  const step = show.steps[t.step]
  const section = show.sections[step.section]
  const last = t.step >= show.steps.length - 1
  // at the end, the next one that has not been watched
  const [then, setThen] = useState<Show>()
  useEffect(() => {
    if (last) void showsFor(t.role).then((all) => setThen(all.find((s) => s.id !== show.id && !useTour.getState().seen.includes(s.id))))
  }, [last, show, t.role])

  // the app is moved down to make room: nothing of it is ever under the bar
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const root = document.documentElement
    const tell = () => root.style.setProperty('--tour-h', `${el.offsetHeight}px`)
    root.classList.add('touring')
    tell()
    const ro = new ResizeObserver(tell)
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.classList.remove('touring')
      root.style.removeProperty('--tour-h')
    }
  }, [])

  // On a phone the tabs along the bottom are put away while the demo of a drawing plays — nothing can be tapped then
  // anyway — and the drawing has their room. They are back the moment it is paused, and for any step that is about them.
  const noNav = t.playing && !!show.fresh && !aboutNav(step)
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('tour-nonav', noNav)
    return () => root.classList.remove('tour-nonav')
  }, [noNav])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (useTour.getState().menu || useTour.getState().leaving) return
      // while somebody is having a go the keys are theirs: to close what they have open, press what they are on, or put a tool down
      const on = document.activeElement
      if (!useTour.getState().playing && (dialogOpen() || (on && on !== document.body && !on.closest('.tourbar')) || hadAGo())) return
      if (e.key === 'ArrowRight') void next()
      else if (e.key === 'ArrowLeft') void prev()
      else if (e.key === ' ') {
        e.preventDefault()
        if (useTour.getState().playing) pauseTour()
        else playTour()
      } else if (e.key === 'Escape') askLeave()
      else return
      // nor to a dialog the demo has open, which would close under it
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  return (
    <div className="tourbar" ref={ref} role="region" aria-label="Demo">
      <div className="tour-text" aria-live={t.voice ? 'off' : 'polite'}>
        <div className="tour-where">
          <CirclePlay size={13} />
          <span className="ellipsis">{show.sections.length > 1 ? `${step.section + 1}. ${section.title}` : show.title}</span>
          <span className="tour-count">
            {t.step - show.starts[step.section] + 1}/{section.steps.length}
          </span>
        </div>
        <div className="tour-say">
          <b>{titled(step)}</b> {step.say}
          {last && then && (
            <button className="tour-then" onClick={() => void startTour(then.id)}>
              Next: {then.title} <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>
      <div className="tour-ctl">
        <button className="icon-btn" onClick={() => void prev()} disabled={t.busy || t.step === 0} aria-label="Back a step" title="Back a step (←)">
          <ChevronLeft size={20} />
        </button>
        {last && !t.playing ? (
          <button className="btn primary tour-play" onClick={askLeave}>
            Finish
          </button>
        ) : t.playing ? (
          <button className="btn primary tour-play" onClick={pauseTour} title="Pause (space)">
            <Pause size={16} /> Pause
          </button>
        ) : (
          <button className="btn primary tour-play" onClick={playTour} title="Play (space)">
            <Play size={16} /> Play
          </button>
        )}
        <button className="icon-btn" onClick={() => void next()} disabled={t.busy || last} aria-label="Next step" title="Next step (→)">
          <ChevronRight size={20} />
        </button>
        <button className="btn tour-pick" onClick={() => void showMenu()} title="Choose another part, change the speed, or have it read out" aria-label="Demos">
          <ListVideo size={17} /> <span>Demos</span>
        </button>
        <button className="icon-btn" onClick={askLeave} aria-label="Leave the demo" title="Leave the demo (Esc)">
          <X size={19} />
        </button>
      </div>
      <div className="tour-progress" aria-hidden="true">
        <i style={{ width: `${((t.step + 1) / show.steps.length) * 100}%` }} />
        {show.starts.slice(1).map((n) => (
          <s key={n} style={{ left: `${(n / show.steps.length) * 100}%` }} />
        ))}
        {t.countdown > 0 && <b key={t.tick} style={{ animationDuration: `${t.countdown}ms` }} />}
      </div>
    </div>
  )
}

/** The demos there are for whoever is signed in: watch one through, or choose a part of it. */
function Menu() {
  const t = useTour()
  const [shows, setShows] = useState<Show[]>()
  const [open, setOpen] = useState<string | undefined>(t.on ? t.show : undefined)
  useEffect(() => void showsFor(t.role).then(setShows), [t.role])
  const last = !t.on && t.last && shows?.find((s) => s.id === t.last!.show)
  // the part that is about the page it was opened from, if there is one
  const here = !t.on && t.page ? shows?.flatMap((s) => s.sections.map((x, i) => ({ s, x, i }))).find(({ x }) => x.pages?.includes(t.page!)) : undefined
  const start = shows?.find((s) => !t.seen.includes(s.id))
  return (
    <Modal title="Demos" onClose={closeTourMenu} wide className="tour-own">
      <div className="col gap12">
        <div className="muted small">Watch how it is done, in the app itself. Tap anywhere to stop and have a go, then carry on. It is all made up: your own work is not touched.</div>
        {(last || here) && (
          <div className="row wrap" style={{ gap: 8 }}>
            {last && (
              <button className="btn primary" onClick={() => void startAt(last.id, t.last!.step)}>
                <Play size={16} /> Carry on with {last.title.toLowerCase()}
              </button>
            )}
            {here && (
              <button className="btn" onClick={() => void startTour(here.s.id, here.i)}>
                <Play size={16} /> About this page: {here.x.title.toLowerCase()}
              </button>
            )}
          </div>
        )}
        <div className="tour-shows">
          {shows?.map((s) => {
            const Icon = ICONS[s.id]
            const up = open === s.id
            return (
              <div key={s.id} className={`tour-show ${!t.on && !last && s === start ? 'next' : ''}`} data-show={s.id}>
                <div className="tour-show-head">
                  <span className="proj-ico">
                    <Icon size={19} />
                  </span>
                  <div className="tour-show-words">
                    <div className="bold">{s.title}</div>
                    <div className="small muted">{s.blurb}</div>
                    <div className="tiny muted row" style={{ gap: 5, marginTop: 3 }}>
                      <Clock size={12} /> about {minutes(s.steps)} minute{minutes(s.steps) === 1 ? '' : 's'}
                      {t.seen.includes(s.id) && <span>· watched</span>}
                    </div>
                  </div>
                  <div className="acts">
                    <button className={`btn ${!t.on && !last && s === start ? 'primary' : ''}`} onClick={() => void startTour(s.id)}>
                      <Play size={16} /> Watch
                    </button>
                    {s.sections.length > 1 && (
                      <button className="btn ghost" aria-expanded={up} onClick={() => setOpen(up ? undefined : s.id)}>
                        {s.sections.length} parts <ChevronDown size={16} style={{ transform: up ? 'rotate(180deg)' : undefined }} />
                      </button>
                    )}
                  </div>
                </div>
                {up && (
                  <div className="tour-list">
                    {s.sections.map((x, i) => (
                      <button key={x.id} className={`tour-item ${t.on && t.show === s.id && s.steps[t.step].section === i ? 'on' : ''}`} onClick={() => void startTour(s.id, i)}>
                        <span className="tour-num">{i + 1}</span>
                        <span className="col" style={{ minWidth: 0, gap: 1 }}>
                          <span className="bold small">{x.title}</span>
                          <span className="tiny muted">{x.blurb}</span>
                        </span>
                        <span className="tiny muted" style={{ flex: '0 0 auto' }}>
                          {howLong(x.steps)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <div className="tour-how">
          <Seg value={String(t.speed)} onChange={(v) => setSpeed(Number(v))} options={[{ value: '0.7', label: 'Slower' }, { value: '1', label: 'Normal' }, { value: '1.5', label: 'Faster' }]} />
          {canSpeak() && <Toggle label="Read it out to me" checked={t.voice} onChange={setVoice} />}
          <span className="grow" />
          <button className="btn ghost" onClick={closeTourMenu}>
            {t.on ? 'Carry on' : 'Not now'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function Leave() {
  return (
    <Modal title="Keep what it built?" onClose={cancelLeave} className="tour-own">
      <div className="col gap12">
        <div className="muted">It can go in with your own builds, to explore and change as you like. Or let it go: the demo can always build another.</div>
        <div className="col gap8">
          <button className="btn primary lg" onClick={() => void leaveTour(true)}>
            Keep it and explore it
          </button>
          <button className="btn lg" onClick={() => void leaveTour(false)}>
            Let it go
          </button>
          <button className="btn lg ghost" onClick={cancelLeave}>
            Carry on with the demo
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** Everything of the demo that goes on the screen. */
export function Tour() {
  const on = useTour((s) => s.on)
  const menu = useTour((s) => s.menu)
  const leaving = useTour((s) => s.leaving)
  const playing = useTour((s) => s.playing)
  const ring = useTour((s) => s.ring)
  const setting = useTour((s) => s.setting)
  const up = on && !menu && !leaving
  return (
    <>
      {on && current() && <Bar />}
      {/* while it plays, a tap on the app stops it there rather than landing on whatever was under the finger */}
      {up && playing && <div className="tour-shield" onPointerDown={pauseTour} title="Tap to stop and have a go" />}
      {setting && <div className="tour-setting">One moment…</div>}
      {up && !setting && <Ring selector={ring} />}
      {up && playing && !setting && <HandOnIt />}
      {menu && <Menu />}
      {leaving && canKeep() && <Leave />}
    </>
  )
}
