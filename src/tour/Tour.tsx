// What the guided demo puts on the screen: a bar along the top saying what is
// being done, with the controls; a ring round whatever is being pointed at; and
// the list of sections to choose from.

import { ChevronLeft, ChevronRight, CirclePlay, Clock, Gauge, ListVideo, Pause, Play, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Modal } from '../ui/kit'
import { OR, SECTIONS, SECTION_START, STEPS, howLong, minutes } from './script'
import { useTour } from './state'
import { aboutNav, askLeave, cancelLeave, closeTourMenu, cycleSpeed, hasOrigin, leaveTour, next, pauseTour, playTour, prev, showMenu, startAt, startTour } from './tour'

/** A ring round whatever the demo is talking about. It follows the thing if the screen moves. */
function Ring({ selector }: { selector?: string }) {
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  useEffect(() => {
    if (!selector) {
      setBox(null)
      return
    }
    // unlike anything measured, so that a target that is not on the screen takes the mark of the step before away
    let last: string | undefined
    let shown = false
    const measure = () => {
      let found: DOMRect | undefined
      try {
        for (const el of selector.split(OR).flatMap((one) => [...document.querySelectorAll(one)])) {
          // inside a dialog, a page or a row of buttons that scrolls, bring it into view first (that one only: nothing else is moved)
          const body = shown ? null : el.closest('.modal-body, .page, .inspector .body, .nav')
          if (body) {
            const r0 = el.getBoundingClientRect()
            const b0 = body.getBoundingClientRect()
            if (r0.top < b0.top || r0.bottom > b0.bottom) body.scrollTop += r0.top - b0.top - Math.max(8, (b0.height - r0.height) / 2)
            shown = true
          }
          const r = el.getBoundingClientRect()
          // under a sheet that has come up over it, as things are on a phone
          const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.modal')
          if (over && !over.contains(el)) continue
          if (r.width > 2 && r.height > 2 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth) {
            found = r
            break
          }
        }
      } catch {
        found = undefined
      }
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

function Bar() {
  const t = useTour()
  const ref = useRef<HTMLDivElement>(null)
  const step = STEPS[t.step]
  const section = SECTIONS[step.section]
  const inSection = t.step - SECTION_START[step.section] + 1
  const last = t.step >= STEPS.length - 1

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

  // On a phone the tabs along the bottom are put away while the demo plays — nothing can be tapped then anyway —
  // and the drawing has their room. They are back the moment it is paused, and for any step that is about them.
  const noNav = t.playing && !aboutNav(step)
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
    <div className="tourbar" ref={ref} role="region" aria-label="Guided demo">
      <div className="tour-text" aria-live="polite">
        <div className="tour-where">
          <CirclePlay size={13} />
          <span className="ellipsis">
            {step.section + 1}. {section.title}
          </span>
          <span className="tour-count">
            {inSection}/{section.steps.length}
          </span>
        </div>
        <div className="tour-say">
          <b>{step.title}.</b> {step.say}
        </div>
      </div>
      <div className="tour-ctl">
        <button className="icon-btn" onClick={() => void prev()} disabled={t.busy || t.step === 0} aria-label="Back a step" title="Back a step (←)">
          <ChevronLeft size={20} />
        </button>
        {t.playing ? (
          <button className="btn primary tour-play" onClick={pauseTour} title="Pause (space)">
            <Pause size={16} /> Pause
          </button>
        ) : (
          <button className="btn primary tour-play" onClick={playTour} title="Play (space)">
            <Play size={16} /> {last ? 'Again' : 'Play'}
          </button>
        )}
        <button className="icon-btn" onClick={() => void next()} disabled={t.busy || last} aria-label="Next step" title="Next step (→)">
          <ChevronRight size={20} />
        </button>
        <button className="icon-btn" onClick={cycleSpeed} aria-label={`Speed ${t.speed}×`} title="Change the speed">
          {t.speed === 1 ? <Gauge size={18} /> : <span className="tour-speed">{t.speed}×</span>}
        </button>
        <button className="btn tour-sections" onClick={() => void showMenu()} title="Choose a section">
          <ListVideo size={17} /> <span>Sections</span>
        </button>
        <button className="icon-btn" onClick={askLeave} aria-label="Leave the demo" title="Leave the demo (Esc)">
          <X size={19} />
        </button>
      </div>
      <div className="tour-progress" aria-hidden="true">
        <i style={{ width: `${((t.step + 1) / STEPS.length) * 100}%` }} />
        {t.countdown > 0 && <b key={t.tick} style={{ animationDuration: `${t.countdown}ms` }} />}
      </div>
    </div>
  )
}

/** The list of sections: watch it all, pick one, or leave it for now. */
function Menu() {
  const t = useTour()
  const cur = t.on ? STEPS[t.step].section : -1
  return (
    <Modal title="Guided demo" onClose={closeTourMenu} wide className="tour-own">
      <div className="col gap12">
        <div className="muted">
          Watch a three-bedroom house with a garage and a garden being built, wired, tested and certified — one action at a time, each one explained. Sit through it all, pick the part you want, or leave it for now: it is always one tap away — the play button at the top of the Model and More tabs (on a phone, under More in the tools), the side bar, and the home screen.
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          {!t.on && !!t.last && (
            <button className="btn primary lg" onClick={() => void startAt(t.last!)}>
              <Play size={18} /> Carry on where you left off
            </button>
          )}
          <button className={`btn lg ${!t.on && t.last ? '' : 'primary'}`} onClick={() => void startTour(0)}>
            <Play size={18} /> Watch the whole demo
          </button>
          <span className="chip">
            <Clock size={12} /> about {minutes(STEPS)} minutes
          </span>
          <span className="grow" />
          <button className="btn lg ghost" onClick={closeTourMenu}>
            {t.on ? 'Carry on' : 'Skip the demo'}
          </button>
        </div>
        {!t.on && !!t.last && (
          <div className="small muted">
            You had got to “{STEPS[t.last].title}”, in part {STEPS[t.last].section + 1}: {SECTIONS[STEPS[t.last].section].title}.
          </div>
        )}
        <div className="section-title" style={{ marginTop: 4 }}>
          Or pick a section
        </div>
        <div className="tour-list">
          {SECTIONS.map((s, i) => (
            <button key={s.id} className={`tour-item ${cur === i ? 'on' : ''}`} onClick={() => void startTour(i)}>
              <span className="tour-num">{i + 1}</span>
              <span className="col" style={{ minWidth: 0, gap: 1 }}>
                <span className="bold ellipsis">{s.title}</span>
                <span className="small muted">{s.blurb}</span>
              </span>
              <span className="tiny faint" style={{ flex: '0 0 auto' }}>
                {howLong(s.steps)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  )
}

function Leave() {
  const back = hasOrigin()
  return (
    <Modal title="Leave the demo?" onClose={cancelLeave} className="tour-own">
      <div className="col gap12">
        <div className="muted">The house the demo has built so far is a real job. Keep it to explore and change, and it is yours for good. Or clear it away: the demo can always build another.</div>
        <div className="col gap8">
          <button className="btn primary lg" onClick={() => void leaveTour(true)}>
            Keep the demo house and explore it
          </button>
          <button className="btn lg" onClick={() => void leaveTour(false)}>
            {back ? 'Clear it away and go back to my job' : 'Clear it away and go to the home screen'}
          </button>
          <button className="btn lg ghost" onClick={cancelLeave}>
            Carry on with the demo
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** The app was closed part-way through the demo and has been opened again. */
function Back() {
  const step = STEPS[useTour((s) => s.step)]
  const back = hasOrigin()
  return (
    <Modal title="Carry on with the demo?" onClose={() => void leaveTour(true)} className="tour-own">
      <div className="col gap12">
        <div className="muted">
          The app was closed part-way through the guided demo, at “{step.title}” in part {step.section + 1}: {SECTIONS[step.section].title}. This is the house it had built.
        </div>
        <div className="col gap8">
          <button className="btn primary lg" onClick={() => void startAt(useTour.getState().step)}>
            <Play size={18} /> Carry on where I left off
          </button>
          <button className="btn lg" onClick={() => void leaveTour(true)}>
            Keep the house as it is and explore it
          </button>
          <button className="btn lg" onClick={() => void leaveTour(false)}>
            {back ? 'Clear it away and go back to my job' : 'Clear it away and go to the home screen'}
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
  const back = useTour((s) => s.back)
  if (!on && !menu && !back) return null
  return (
    <>
      {on && <Bar />}
      {/* while it plays, a tap on the app stops it there rather than landing on whatever was under the finger */}
      {on && playing && !menu && !leaving && <div className="tour-shield" onPointerDown={pauseTour} title="Tap to pause the demo" />}
      {on && !menu && !leaving && <Ring selector={ring} />}
      {menu && <Menu />}
      {leaving && <Leave />}
      {back && !on && <Back />}
    </>
  )
}
