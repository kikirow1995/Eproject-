// What has been said in Certiphase about the jobs on a build: a scene of one has been ticked off there, or is not done after all, or the whole job has been finished or
// opened again. The build takes it in, on whichever device that has both hears of it first. The account knows what a build has still to hear, and goes on saying so
// until the build has been saved with it, so that nothing is missed by a phone that was off at the time.

import { useCp } from '../certiphase/data/store'
import type { Scene } from '../certiphase/model/types'
import { dayOf } from '../certiphase/model/when'
import { isDone } from '../model/explain'
import { isAside, putIn, useStore } from '../model/store'
import type { ID, Project } from '../model/types'
import { jobAt, mine } from './certiphaseDb'
import { stampOf } from './decide'
import { both } from './theirs'

type Said = Pick<Scene, 'eproject' | 'explain' | 'step' | 'done_at' | 'closed_at' | 'ticked_at' | 'shut_at' | 'to_hear'>
const later = (a: string, b: string | undefined): boolean => !b || Date.parse(a) > Date.parse(b)

/** What was said there is taken in on a build that has not heard it yet. What somebody does on the build after that stands. Gives when the last of it was said, where there was any. */
export function takeIn(p: Pick<Project, 'explains'>, said: readonly Said[]): string | undefined {
  let when: string | undefined
  const heard = (at: string) => void (when = when && !later(at, when) ? when : at)
  for (const e of p.explains ?? []) {
    const here = said.filter((r) => r.to_hear && r.explain === e.id)
    for (const s of e.steps) {
      const r = here.find((x) => x.step === s.id)
      if (!r?.ticked_at || !later(r.ticked_at, s.told?.at)) continue
      if (r.done_at) s.done ??= dayOf(r.done_at)
      else delete s.done
      s.told = { at: r.ticked_at, done: !!r.done_at }
      heard(r.ticked_at)
    }
    const shut = here.filter((r) => r.shut_at).sort((a, b) => Date.parse(b.shut_at!) - Date.parse(a.shut_at!))[0]
    if (!shut?.shut_at || !later(shut.shut_at, e.told?.at)) continue
    // with every scene of it ticked it is done as it is
    if (!shut.closed_at) delete e.closed
    else if (!isDone(e)) e.closed = dayOf(shut.closed_at)
    e.told = { at: shut.shut_at, done: !!e.closed }
    heard(shut.shut_at)
  }
  return when
}

/** What each build was last told, as it then was: the same is not gone through again. */
const gone = new Map<ID, string>()
async function each(): Promise<void> {
  const { all, queue, phase, me } = useCp.getState()
  // what is still on its way to the account from here has not been said yet: when it was said is for the account to say
  if (phase !== 'ready' || both() !== me.id || isAside() || queue.some((o) => o.do !== 'up')) return
  const by = new Map<ID, Scene[]>()
  for (const s of Object.values(all.scenes)) if (s.to_hear) by.set(s.eproject, [...(by.get(s.eproject) ?? []), s])
  if (!by.size) return
  for (const m of mine()) {
    const said = by.get(m.id)
    if (!said) continue
    const is = JSON.stringify([m.updated, said.map((s) => [s.id, s.ticked_at, s.shut_at])])
    if (gone.get(m.id) === is) continue
    const p = await jobAt(m.id)
    const when = p && takeIn({ explains: structuredClone(p.explains) }, said)
    if (when) await putIn(m.id, (d) => void takeIn(d, said), (was) => stampOf(was, when), true)
    gone.set(m.id, when ? '' : is)
  }
}
let last: Promise<void> = Promise.resolve()
export const hearThem = (): Promise<void> => (last = last.catch(() => {}).then(each))

let wait: ReturnType<typeof setTimeout> | undefined
function soon(): void {
  clearTimeout(wait)
  wait = setTimeout(() => void hearThem().catch((e) => console.warn('What was said in Certiphase could not be put on a build:', e)), 700)
}
let on = false
/** From now on, for as long as the app is open. */
export function hearOfScenes(): void {
  if (on) return
  on = true
  useCp.subscribe((s, was) => void ((s.all.scenes !== was.all.scenes || s.queue !== was.queue || s.phase !== was.phase) && soon()))
  // one that has only just come to this device
  useStore.subscribe((s, was) => void (s.index !== was.index && soon()))
  soon()
}
