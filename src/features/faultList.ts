// What the app has pointed out on the job that is open, for the number beside Notes, the button on the Test page and a thing's
// own panel. It is worked out once the job has been left alone for a moment, and never while a finger is dragging something: the
// rules it goes by are fetched then, and gone through a family at a time, so nobody who goes on working waits for it. The number
// is kept on the job's line in the list of jobs as well. A customer has none of it, nor any sign that there is some.

import { useEffect, useState } from 'react'
import { create } from 'zustand'
import type { Fault, Lots } from '../elec/faults'
import { settingsOn } from '../model/company'
import { today } from '../model/basics'
import { readOnly, setLooks, useStore } from '../model/store'
import type { Certificate, Project, Settings } from '../model/types'
import { twice } from '../ui/lazy'

export interface Seen {
  /** The state of the job that it was worked out for. */
  of?: Project
  lots?: Lots
  /** How many are to be put right or checked: until that has been worked out, what it came to the last time. */
  n: number
}
export const useSeen = create<Seen>(() => ({ n: 0 }))

/** It has been worked out, here or on the page that lists it all. */
export function keepSeen(p: Project, lots: Lots, n: number): void {
  const s = useStore.getState()
  const was = useSeen.getState()
  if (s.project !== p || p.shared || (was.of === p && was.lots === lots)) return
  useSeen.setState({ of: p, lots, n })
  if (!readOnly(s)) void setLooks(p.id, n)
}

// ───────── What the certificates have to say ─────────

const NONE: readonly Fault[] = []
let certs: typeof import('../certs/faults') | undefined
/** Whether there is one that can still be put right. What has been issued here is never gone over again, and a customer's copy is not gone over at all. */
const some = (p: Project) => !p.shared && p.certificates.some((c: Certificate) => c.status !== 'issued' || !!c.from)
/** What goes through them needs every form there is, so it is fetched only where there is one to go through. With no signal it is done without, and asked for again the next time. */
const fetchCerts = async (p: Project): Promise<void> => {
  if (certs || !some(p)) return
  certs = await twice(() => import('../certs/faults')).catch(() => undefined)
}

const had = new WeakMap<Project, { company: Settings['company']; day: string; list: readonly Fault[] }>()
/** The very same list for whoever asks, so that nothing which hangs on it is worked out twice. */
function certsOf(p: Project, s: Settings): readonly Fault[] {
  if (!certs || !some(p)) return NONE
  const day = today()
  const was = had.get(p)
  if (was && was.company === s.company && was.day === day) return was.list
  const list = certs.certFaults(p, settingsOn(p, s).company, day)
  had.set(p, { company: s.company, day, list })
  return list
}

/** What goes through them is still on its way: how many there are of everything is not known until it is here, and the number stays as it was. */
export const certsToCome = (p: Project): boolean => !certs && some(p)

/** What the certificates of the job have to say: nothing yet, for as long as what goes through them is on its way. `on`: false where the list is held as it was, so that a key pressed on a big job does not have them all gone through. */
export function useCertFaults(p: Project, on = true): readonly Fault[] {
  const settings = useStore((s) => s.settings)
  const [here, setHere] = useState(!!certs)
  const wants = !here && some(p)
  useEffect(() => {
    if (!wants) return
    let live = true
    void fetchCerts(p).then(() => live && setHere(!!certs))
    return () => void (live = false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wants])
  return on ? certsOf(p, settings) : NONE
}

// ───────── Worked out while nobody is waiting ─────────

/** The job that is open, where there is anything to be said about it to whoever is looking. */
const openJob = (): Project | undefined => {
  const { project: p, own } = useStore.getState()
  return p && !own && !p.shared ? p : undefined
}

/** How everything stands now, for an answer that has just been given from somewhere other than the list. */
export async function listNow(): Promise<Lots | undefined> {
  const p = openJob()
  if (!p) return undefined
  const [rules] = await Promise.all([twice(() => import('../elec/faults')), fetchCerts(p)])
  if (openJob() !== p) return listNow()
  const lots = rules.sortFaults(p, certsOf(p, useStore.getState().settings))
  keepSeen(p, lots, rules.stillOpen(lots.on))
  return lots
}

const idle = (): Promise<void> => new Promise((done) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => done(), { timeout: 1500 }) : setTimeout(done, 30)))
/** Fingers and mouse buttons that are down. */
const down = new Set<number>()

/** How much of it is done before whoever is waiting is let in, milliseconds. */
const GO = 12
/** A part at a time, for as long as the job is left as it is. */
async function lookThrough(p: Project): Promise<void> {
  const still = () => openJob() === p && !down.size
  const { FAMILIES, wayOf } = await twice(() => import('../elec/looks'))
  if (!p.only) {
    // how every cable goes is most of the work on a big job, all of the families go by it, and it is kept with the cable: so that is done first, a few of them at a time
    let till = 0
    for (const k of p.cables) {
      if (performance.now() > till) {
        await idle()
        if (!still()) return
        till = performance.now() + GO
      }
      wayOf(p, k)
    }
    for (const family of Object.values(FAMILIES)) {
      await idle()
      if (!still()) return
      family(p)
    }
  }
  await idle()
  if (still()) await listNow()
}

/** How long a job has to have been left alone. On the way round, what has been put right by hand is wanted sooner than that. */
const WAIT = 1200
const SOON = 350
/** Somebody is typing, and a pause between two letters is not the end of it. */
export const typing = (): boolean => typeof document !== 'undefined' && !!document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"]')

/** Keeps it up to date for as long as the app is open. Gives back what stops it. */
export function watchFaults(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const later = () => {
    clearTimeout(timer)
    timer = setTimeout(go, useStore.getState().ui.looking && !typing() ? SOON : WAIT)
  }
  const go = () => {
    const p = openJob()
    if (!p || useSeen.getState().of === p || useStore.getState().ui.screen !== 'project') return
    // it has been touched meanwhile, or is being dragged about: in a while, then
    if (down.size) return later()
    lookThrough(p).then(
      () => useSeen.getState().of !== p && openJob() === p && later(),
      (e: unknown) => console.warn('What looks out of place could not be worked out:', e),
    )
  }
  const tell = () => {
    const p = openJob()
    if (!p) {
      clearTimeout(timer)
      if (useSeen.getState().of || useSeen.getState().n) useSeen.setState({ of: undefined, lots: undefined, n: 0 })
      return
    }
    // another job: what it came to the last time does until it has been gone through
    if (useSeen.getState().of?.id !== p.id) useSeen.setState({ of: undefined, lots: undefined, n: useStore.getState().index.find((m) => m.id === p.id)?.look ?? 0 })
    later()
  }
  const off = useStore.subscribe((s, was) => {
    if (s.project !== was.project || s.own !== was.own || s.ui.screen !== was.ui.screen) tell()
    // what has just been taken back on the way round is there to be gone back to at once
    if (s.ui.looking && s.future.length > was.future.length) void listNow()
  })
  // a finger that goes off the edge of the screen may never be heard of again: the next one down starts afresh
  const put = (e: PointerEvent) => (e.isPrimary && down.clear(), void down.add(e.pointerId))
  const lift = (e: PointerEvent) => void down.delete(e.pointerId)
  const on = { capture: true, passive: true }
  window.addEventListener('pointerdown', put, on)
  window.addEventListener('pointerup', lift, on)
  window.addEventListener('pointercancel', lift, on)
  tell()
  return () => {
    clearTimeout(timer)
    off()
    down.clear()
    window.removeEventListener('pointerdown', put, on)
    window.removeEventListener('pointerup', lift, on)
    window.removeEventListener('pointercancel', lift, on)
  }
}

// ───────── Asking who says that it is fine, and why ─────────

export interface Asking {
  list: readonly Fault[]
  /** The others like it: one reason may do for all of them. */
  like: readonly Fault[]
  /** Nobody has said yet whose phone this is. */
  who: boolean
  /** A reason is wanted. */
  why: boolean
  then?: () => void
}
/** What is being asked just now: the sheet for it is there once, over whatever it was asked from (see answer.ts). */
export const useFine = create<{ on?: Asking }>(() => ({}))
export const askNoMore = (): void => useFine.setState({ on: undefined })
