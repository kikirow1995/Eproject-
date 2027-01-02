// Every build is given its job number here, in the background: as soon as it is made where there is a signal, and otherwise once there is one.
// The account gives them out, from the one series that the jobs and the quotes in Certiphase are numbered in, and gives the same build the same
// one however often it is asked. Without accounts, and while the app is being tried out or shown, they are numbered on the device.

import { hereAs, nextHere, withoutOne } from '../model/jobno'
import { barely, isAside, putIn, useStore } from '../model/store'
import { useTry, whoAsked } from '../try/state'
import { db } from './api'
import { accountsOn } from './config'
import { useAccount } from './state'

/** So many are asked for at a time. */
const MANY = 200
/** An account that has not been brought up to date gives out none. It is asked again after a while. */
let notBefore = 0

/** Whoever has builds of their own in the account, and can change them. */
const may = (): boolean => {
  const { me, phase, offline } = useAccount.getState()
  return phase === 'in' && !offline && !!me?.may && !me.madeUp && (me.role === 'creator' || me.role === 'engineer')
}
const madeUp = (): boolean => !accountsOn || isAside() || !!useTry.getState().on

async function ask(builds: string[]): Promise<Record<string, string>> {
  const { data, error } = await db.rpc('job_numbers', { builds })
  if (!error) return data as Record<string, string>
  // it has no place for them yet
  if (error.code === 'PGRST202' || error.code === '42883') notBefore = Date.now() + 10 * 60_000
  throw new Error(error.message)
}
function here(builds: string[]): Record<string, string> {
  const s = useStore.getState()
  const year = new Date().getFullYear() % 100
  const first = nextHere(s.index, s.settings.jobSeq, year)
  s.setSettings((x) => void (x.jobSeq = { year, next: first + builds.length }))
  return Object.fromEntries(builds.map((b, i) => [b, hereAs(first + i, year)]))
}

let going: Promise<void> | undefined
/** Give each that has none its number. It is no work of anybody's, so it never makes a second version of a build that somebody has changed elsewhere. */
export const numberThem = (): Promise<void> => (going ??= each().finally(() => (going = undefined)))
async function each(): Promise<void> {
  const still = whoAsked()
  const aside = isAside()
  while (still() && aside === isAside()) {
    const made = madeUp()
    if (!made && (!may() || Date.now() < notBefore)) return
    const todo = withoutOne(useStore.getState().index).slice(0, MANY).map((m) => m.id)
    if (!todo.length) return
    const got = made ? here(todo) : await ask(todo)
    let put = 0
    for (const id of todo) {
      if (!still() || aside !== isAside()) return
      // one that has been typed in the meantime stays
      if (got[id] && (await putIn(id, (p) => void (p.ref ||= got[id]), barely, true))) put++
    }
    // nothing could be written down, so there is no use in going round again
    if (!put) return
  }
}

let wait: ReturnType<typeof setTimeout> | undefined
const soon = (ms = 400): void => {
  clearTimeout(wait)
  wait = setTimeout(() => void numberThem().catch((e) => console.warn('The job numbers could not be given out:', e)), ms)
}
let on = false
/** Keeps the builds on this device numbered for as long as the app is open. It is fetched once the first page is up (App.tsx). */
export function keepNumbered(): void {
  if (on) return
  on = true
  const look = (ms?: number) => void (withoutOne(useStore.getState().index).length && soon(ms))
  useStore.subscribe((s, was) => s.index !== was.index && look())
  // let in, or back in reach: one that was made with no signal has still to have its own
  useAccount.subscribe((s, was) => (s.me?.id !== was.me?.id || s.phase !== was.phase || s.offline !== was.offline || s.synced !== was.synced) && look(800))
  look()
}
