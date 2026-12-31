// The picture that a lesson is known by in a list: one of its own slides, standing still. What is in the hands, or drawn flat, is there at once. A
// place in the building has to be put up in 3D and photographed, so that is done one at a time, once it is about to be seen, and it is kept on
// the device until the next version of the app.

import { AppWindow, Hammer, Search, ShieldCheck, Zap } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { coverOf, filled, isSolid, type Lesson, type Slide, type Sort, sumsFor } from '../model/lessons'
import { storage } from '../platform/storage'
import { twice } from '../ui/lazy'
import { buildOf, idle, useBuild } from './build'
import type { FlatLook } from './Flat'
import Show from './Show'

const Flat = lazy(() => twice(() => import('./Flat')))
export const SORT_ICON: Record<Sort, (size: number) => ReactNode> = {
  safety: (n) => <ShieldCheck size={n} />,
  testing: (n) => <Zap size={n} />,
  installing: (n) => <Hammer size={n} />,
  faults: (n) => <Search size={n} />,
  app: (n) => <AppWindow size={n} />,
}

/** Nearly on the screen, or been there. */
function useNear<T extends HTMLElement>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  const [near, set] = useState(false)
  useEffect(() => {
    if (near || !ref.current) return
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && set(true), { rootMargin: '240px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [near])
  return [ref, near]
}

export default function Cover({ lesson }: { lesson: Lesson }) {
  const [ref, near] = useNear<HTMLSpanElement>()
  const s = lesson.slides[coverOf(lesson)]
  return (
    <span className="learn-pic" ref={ref} aria-hidden="true">
      {near && (s.show ? <Hands lesson={lesson} s={s} /> : isSolid(s.look) ? <Place lesson={lesson} s={s} /> : <OnPaper lesson={lesson} s={s} />)}
    </span>
  )
}
const Bare = ({ sort }: { sort: Sort }) => <span className="learn-bare">{SORT_ICON[sort](30)}</span>

function Hands({ lesson, s }: { lesson: Lesson; s: Slide }) {
  // only one with a figure of the build on it has to wait for the build
  const needs = s.show!.t === 'ring' || s.show!.t === 'path' || /\{[a-z]/i.test(JSON.stringify(s.show))
  return needs ? <Figured lesson={lesson} s={s} /> : <Show show={s.show!} still />
}
function Figured({ lesson, s }: { lesson: Lesson; s: Slide }) {
  const p = useBuild(lesson.build)
  const show = useMemo(() => (p ? filled(p, s.show!) : undefined), [p, s])
  return p && show ? <Show show={show} sums={sumsFor(p, show)} still /> : <Bare sort={lesson.sort} />
}
function OnPaper({ lesson, s }: { lesson: Lesson; s: Slide }) {
  const p = useBuild(lesson.build)
  return p ? (
    <Suspense fallback={<Bare sort={lesson.sort} />}>
      <Flat p={p} look={s.look as FlatLook} on={s.on ?? []} wide={1.6} />
    </Suspense>
  ) : (
    <Bare sort={lesson.sort} />
  )
}
function Place({ lesson, s }: { lesson: Lesson; s: Slide }) {
  const [src, set] = useState<string>()
  useEffect(() => {
    let live = true
    void photo(lesson.build, s, () => live).then((x) => live && set(x))
    return () => void (live = false)
  }, [lesson.build, s])
  return src ? <img src={src} alt="" /> : <Bare sort={lesson.sort} />
}

// ───────────────────────── Photographs ─────────────────────────

interface Kept {
  /** The version of the app that they were taken with: a build may be another one in the next. */
  app: string
  pics: Record<string, string>
}
const KEEP = 'lesson-covers'
let kept: Promise<Kept> | undefined
const pictures = (): Promise<Kept> =>
  (kept ??= storage()
    .then((kv) => kv.get<Kept>(KEEP))
    .catch(() => undefined)
    .then((k) => (k?.app === __BUILD__ ? k : { app: __BUILD__, pics: {} })))

let line: Promise<unknown> = Promise.resolve()
/** One at a time, and only those that somebody is still looking at the list for. */
function photo(build: Lesson['build'], s: Slide, wanted: () => boolean): Promise<string | undefined> {
  const id = JSON.stringify([build, s.look, s.on])
  const take = async (): Promise<string | undefined> => {
    const all = await pictures()
    if (all.pics[id] || !wanted()) return all.pics[id]
    await idle()
    const [p, { stillsOf }] = await Promise.all([buildOf(build), import('../three/still')])
    if (!wanted()) return undefined
    const [c] = await stillsOf(p, [{ look: s.look!, on: s.on }], 480, 300)
    if (!c) return undefined
    all.pics[id] = c.toDataURL('image/jpeg', 0.82)
    void storage().then((kv) => kv.set(KEEP, all)).catch(() => {})
    return all.pics[id]
  }
  const mine = line.then(take).catch(() => undefined)
  line = mine
  return mine
}
