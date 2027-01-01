// A lesson being gone through: what is seen, the words that go with it, and Back and Next where a thumb is. Stood up, the words are under the
// picture; on its side, and on a laptop, they are beside it. There is one 3D view for the whole of it (Stage), which is only fetched for a
// lesson that has anything to be seen in it.

import { ArrowLeft, ArrowRight, Check, ChevronDown, CircleCheck, Compass, TriangleAlert, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent } from 'react'
import { filled, isSolid, type Lesson, type Look, type Slide, sumsFor } from '../model/lessons'
import { useStore } from '../model/store'
import type { Project, Settings } from '../model/types'
import { dialogOpen, useSize } from '../ui/kit'
import Ask from './Ask'
import { idle, useBuild } from './build'
import { Flat, Quiet, Stage } from './drawn'
import type { FlatLook } from './Flat'
import Show from './Show'
import './learn.css'

export default function Player({ lesson, theme, at, go, shut, finish, called, try: tryIt, decide, end }: {
  lesson: Lesson
  /** The colours that the building is shown in, for a page that does not go by the app's own. */
  theme?: Settings['theme']
  at: number
  go: (at: number) => void
  shut: () => void
  /** What there is to do at the end of it, in the place of Next, and what that is called where it is not "Done". Left out, there is nothing. */
  finish?: () => void
  called?: ReactNode
  /** Open the build at what the slide is about. */
  try?: (s: Slide) => void
  /** For the creator: say yes or no to it before he has got to the end. */
  decide?: () => void
  /** Under the words of the last slide. */
  end?: ReactNode
}) {
  const [asked, ask] = useState(0)
  const p = useBuild(lesson.build, asked)
  const n = lesson.slides.length
  const i = Math.max(0, Math.min(n - 1, at))
  const s = useMemo(() => (p ? filled(p, lesson.slides[i]) : undefined), [p, lesson, i])
  const [picked, setPicked] = useState<Record<number, number>>({})
  const last = i === n - 1
  const to = useCallback((x: number) => x >= 0 && x < n && go(x), [n, go])

  // all that the rest of it is drawn with is got ready as soon as it is opened, so that from then on it can be gone through where there is no signal
  useEffect(() => {
    if (!p) return
    let live = true
    const looks = lesson.slides.flatMap((x) => (x.look ? [x.look] : []))
    const all = async () => {
      if (looks.some((x) => isSolid(x))) await import('./Stage')
      if (looks.every((x) => isSolid(x))) return
      const { pageOf } = await import('./Flat')
      for (const x of looks) if (live && x.view === 'certificate') await idle().then(() => pageOf(p, filled(p, x)))
    }
    // each slide has another go of its own when it is come to
    all().catch(() => {})
    return () => void (live = false)
  }, [lesson, p])

  // the 3D view listens for the arrows as well, to be walked about in: here they turn the page
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey || dialogOpen()) return
      const step = e.key === 'ArrowRight' || e.key === 'PageDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'PageUp' ? -1 : 0
      if (e.key === 'Escape') shut()
      else if (step) to(i + step)
      else return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [i, to, shut])

  // on a small screen the words can go on under the edge with none of them cut through to show it, and it may be the one that matters: an arrow says so
  const foot = useRef<HTMLSpanElement>(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    const el = foot.current
    if (!el) return
    const o = new IntersectionObserver((x) => setMore(!x[x.length - 1].isIntersecting), { root: el.parentElement, rootMargin: '0px 0px 8px' })
    o.observe(el)
    return () => o.disconnect()
  }, [i])
  const down = () => {
    const box = foot.current?.parentElement
    box?.scrollBy({ top: box.clientHeight * 0.8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  // a finger drawn across the words turns the page. On the 3D view it turns the building
  const from = useRef<{ x: number; y: number } | undefined>(undefined)
  const swipe = {
    onTouchStart: (e: TouchEvent) => void (from.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : undefined),
    onTouchEnd: (e: TouchEvent) => {
      const [a, b] = [from.current, e.changedTouches[0]]
      from.current = undefined
      if (!a || !b) return
      const [dx, dy] = [b.clientX - a.x, b.clientY - a.y]
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.8) to(i + (dx < 0 ? 1 : -1))
    },
  }
  return (
    <section className="lesson" aria-label={lesson.title}>
      <div className={`lesson-in${s?.look && s.show ? ' both' : s?.show || (s?.look && !isSolid(s.look) && s.look.view !== 'certificate') ? ' drawn' : ''}`}>
        <header className="lesson-top">
          <button type="button" className="icon-btn" onClick={shut} aria-label="Close the lesson" title="Close">
            <X size={20} />
          </button>
          <span className="grow ellipsis">{lesson.title}</span>
          <span className="lesson-n" aria-label={`Slide ${i + 1} of ${n}`}>
            {i + 1} of {n}
          </span>
        </header>
        <ol className="lesson-bar" aria-hidden="true">
          {lesson.slides.map((_, k) => (
            <li key={k} className={k <= i ? 'on' : ''} />
          ))}
        </ol>
        <div className="lesson-see">
          <See lesson={lesson} p={p} s={s} i={i} swipe={swipe} theme={theme} />
        </div>
        <div className="lesson-say" {...swipe} key={i} aria-live="polite">
          {s ? (
            <Say s={s} />
          ) : p === false ? (
            <>
              <p>This one cannot be opened just now. It needs a signal the first time.</p>
              <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => ask((x) => x + 1)}>
                Try again
              </button>
            </>
          ) : (
            <p className="muted">Loading…</p>
          )}
          {s?.ask && <Ask ask={joined(s.ask)} picked={picked[i]} pick={(k) => setPicked((x) => ({ ...x, [i]: k }))} />}
          {last && end}
          <span ref={foot} className="lesson-end" />
        </div>
        {more && (
          <button type="button" className="lesson-more" onClick={down} aria-label="More below" title="There is more below">
            <ChevronDown size={18} />
          </button>
        )}
        <footer className="lesson-foot">
          <button type="button" className="btn lesson-back" disabled={!i} onClick={() => to(i - 1)} aria-label="Back">
            <ArrowLeft size={18} /> <span>Back</span>
          </button>
          <span className="lesson-mid">
            {decide && !last && (
              <button type="button" className="btn" onClick={decide}>
                Say yes or no
              </button>
            )}
            {tryIt && s && (
              <button type="button" className="btn lesson-try" onClick={() => tryIt(s)} title="Open this build at the same place. There is a way back to the lesson">
                <Compass size={17} />{' '}
                <span>
                  Try it<span className="lesson-wide"> on this build</span>
                </span>
              </button>
            )}
          </span>
          {last && finish ? (
            <button type="button" className="btn primary lesson-next" onClick={finish}>
              {called ?? (
                <>
                  <Check size={18} /> Done
                </>
              )}
            </button>
          ) : (
            <button type="button" className="btn primary lesson-next" disabled={last} onClick={() => to(i + 1)}>
              Next <ArrowRight size={18} />
            </button>
          )}
        </footer>
      </div>
    </section>
  )
}

/** A figure stays with its unit at the end of a line. */
const together = (x: string) => x.replace(/(\d) (?=(?:mm²?|km|cm|m²?|[kM]?Ω|[kmM]?[AVW]|kWh|ms|°C)(?![\w²]))/g, '$1\u00a0')
/** The same for what is asked and what is answered. */
const joined = (a: NonNullable<Slide['ask']>): NonNullable<Slide['ask']> => ({ ...a, q: together(a.q), answers: a.answers.map((x) => together(x)), why: together(a.why) })
/** The words of one. A line that begins with a dash is a point, and an empty line starts another paragraph. */
function Say({ s }: { s: Slide }) {
  const parts: (string | string[])[] = []
  for (const line of s.words.split('\n').map((x) => x.trim()).filter(Boolean)) {
    const point = /^[-•] /.test(line) ? line.slice(2) : undefined
    const now = parts[parts.length - 1]
    if (point === undefined) parts.push(line)
    else if (Array.isArray(now)) now.push(point)
    else parts.push([point])
  }
  return (
    <>
      {s.warn && (
        <p className="lesson-warn" role="note">
          <TriangleAlert size={18} aria-label="Take care" />
          <span>{together(s.warn)}</span>
        </p>
      )}
      <h2>{together(s.title)}</h2>
      {parts.map((x, i) =>
        Array.isArray(x) ? (
          <ul key={i}>
            {x.map((y, k) => (
              <li key={k}>{together(y)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{together(x)}</p>
        ),
      )}
      {s.check && (
        <p className="lesson-check">
          <CircleCheck size={18} aria-label="What you should see" />
          <span>{together(s.check)}</span>
        </p>
      )}
    </>
  )
}

/** What is seen: the build, what is in the hands, or the one over the other. */
function See({ lesson, p, s, i, swipe, theme }: { lesson: Lesson; p: Project | undefined | false; s?: Slide; i: number; swipe: object; theme?: Settings['theme'] }) {
  const own = useStore((x) => x.settings.theme)
  const [box, size] = useSize<HTMLDivElement>()
  const solid = useMemo(() => lesson.slides.some((x) => isSolid(x.look)), [lesson])
  // one is turned about for as long as it is looked at, so the last of them stays as it was while something flat is over it
  const [held, hold] = useState<{ look: Look; on?: Slide['on'] }>()
  const now = isSolid(s?.look) ? { look: s!.look!, on: s!.on } : undefined
  if (now && (held?.look !== now.look || held?.on !== now.on)) hold(now)
  const flat = s?.look && !isSolid(s.look) ? (s.look as FlatLook) : undefined
  const wide = size.w && size.h ? Math.round((size.w / size.h) * 20) / 20 : 0
  return (
    <>
      <div className="lesson-view" ref={box} hidden={!!s && !s.look}>
        {p && s && solid && held && (
          <Quiet>
            <Stage p={p} look={held.look} on={held.on} theme={theme ?? own} away={!now} label={said(s)} />
          </Quiet>
        )}
        {p && flat && wide > 0 && (
          <div className="lesson-flat" key={i} {...swipe}>
            <Quiet>
              <Flat p={p} look={flat} on={s?.on ?? []} wide={wide} px={size.w - 16} />
            </Quiet>
          </div>
        )}
      </div>
      {p && s?.show && (
        <div className="lesson-show" key={`show${i}`} {...swipe}>
          <Show show={s.show} sums={sumsFor(p, s.show)} />
        </div>
      )}
    </>
  )
}

/** A picture, for whoever cannot see it: what is ringed in it, and where that is. */
function said(s: Slide): string {
  const on = (s.on ?? []).map((w) => w.name ?? w.t)
  const where = s.look && 'room' in s.look && s.look.room ? ` in the ${s.look.room}` : ''
  return `The building${where}${on.length ? `, with ${on.join(', ')} ringed` : ''}`
}
