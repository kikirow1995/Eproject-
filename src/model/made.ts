// What people have made for the library, besides what the app comes with: their company's own, and what everybody has been given. With no
// account their own is kept with their settings. With one it is in the account, and what keeps it in step there (account/library.ts) says
// here what there is, and does here whatever is done to it. So everything that a thing is chosen from asks in one place, account or not.
//
// This is in front of the first page, as library.ts is: it stays small, and brings in nothing that is not there already.

import { create } from 'zustand'
import { LIMITS, thingsIn, type LibThing } from './library'
import { nowIso } from './ops'
import { STOPPED, useStore } from './store'
import type { ID } from './types'

/** How one of a company's own stands with the account. */
export interface Stand {
  state: NonNullable<LibThing['state']>
  /** What was said when everybody was to have it, or was not. */
  answer?: string
  /** Everybody has it as it is here, or as it was before it was last changed. */
  everybody?: 'this' | 'before'
  /** It has not reached the account yet; and why, where that is not for want of a signal. */
  waits?: true
  why?: string
  /** Whoever is signed in made it, and has not read what was said about it. */
  news?: true
}

/** One that somebody has asked for everybody to have, as whoever runs the app is shown it. */
export interface Asked {
  thing: LibThing
  /** Which one it is, as the account has it: a yes is for this one, and not for whatever has been made of it since. */
  seen: string
  /** Everybody has it as it was before. */
  before?: true
  /** Who made it. Nobody else is told. */
  name: string
  firm: string
  email: string
}

/** What an account does about them. */
export interface Ways {
  /** A new one, or a later one of the same. It is here at once, and in the account when it can be. */
  keep: (t: LibThing) => void
  drop: (id: ID) => void
  /** Why no more can be kept, in words, if that is so. */
  cannot: () => string | undefined
  /** See what there is now, for a page about them that has just been opened. */
  look: () => Promise<void>
  /** Ask for everybody to have it. Throws, in words, where that cannot be sent. */
  offer: (id: ID) => Promise<void>
  /** Think better of it, while it is still waiting to be looked at. */
  unoffer: (id: ID) => Promise<void>
  /** They have read what was said about theirs. */
  read: () => void
  /** For whoever runs the app: yes or no, and why. */
  decide: (x: Asked, yes: boolean, said: string) => Promise<void>
  /** Take one that everybody has away from them again, and say why to whoever made it. */
  takeBack: (id: ID, said: string) => Promise<void>
}

interface Made {
  /** Theirs, as the account has them, with all that has been done to them here since. Not set with no account, or before it has been read. */
  own?: LibThing[]
  /** What everybody has been given, but for what is theirs. */
  everybody: LibThing[]
  stands: ReadonlyMap<ID, Stand>
  asked?: Asked[]
  ways?: Ways
}
/** A list that nobody changes, so that what has been read out of it is remembered with it. */
const NONE = Object.freeze([] as LibThing[]) as LibThing[]
/** Nothing in the lists has been read yet: see thingsIn. */
export const useMade = create<Made>(() => ({ everybody: NONE, stands: new Map() }))

/** The most that there are of anybody's own. */
export const MOST = 500

let last: { own?: LibThing[]; kept?: LibThing[]; all: LibThing[] } = { all: NONE }
/** Those in the account and those with the settings as one list, which stays the same one for as long as they do. */
function both(own: LibThing[] | undefined, kept: LibThing[] | undefined): LibThing[] {
  // the settings can have been written by anybody, and have anything there
  const mine = Array.isArray(kept) && kept.length ? kept : undefined
  if (!mine || !own?.length) return mine ?? own ?? NONE
  if (last.own !== own || last.kept !== mine) {
    const has = new Set(own.map((t) => t.id))
    last = { own, kept: mine, all: Object.freeze([...own, ...mine.filter((t) => !has.has((t as LibThing | null)?.id ?? ''))]) as LibThing[] }
  }
  return last.all
}

/** What somebody has made of their own. For a list on the screen, which then keeps up with it. */
export function useMine(): LibThing[] {
  const own = useMade((s) => s.own)
  const kept = useStore((s) => s.settings.myThings)
  return both(own, kept)
}
/** The same as it stands now. */
export const mineNow = (): LibThing[] => both(useMade.getState().own, useStore.getState().settings.myThings)
/** What everybody has been given, for a list on the screen. */
export const useEverybodys = (): LibThing[] => useMade((s) => s.everybody)

/** All of it, read: theirs first, so that whatever is looked for in it is found there. */
export const madeNow = (): LibThing[] => [...thingsIn(mineNow()), ...thingsIn(useMade.getState().everybody)]
/** The one that goes by an id. */
export const madeBy = (id: ID | undefined): LibThing | undefined => (id ? (thingsIn(mineNow()).find((t) => t.id === id) ?? thingsIn(useMade.getState().everybody).find((t) => t.id === id)) : undefined)

/** Why none of theirs can be changed, taken out or offered, in words, if that is so. */
export const cannotChange = (): string | undefined => (useStore.getState().locked ? STOPPED : undefined)

/** Why no more can be kept, in words, if that is so. */
export function cannotKeep(): string | undefined {
  const stopped = cannotChange()
  if (stopped) return stopped
  if (mineNow().length >= MOST) return `Your library is full: ${MOST} is the most. Take out what you do not use.`
  return useMade.getState().ways?.cannot()
}

/** Keep one of their own: a new one, or a later one of the same. */
export function keepMine(t: LibThing): void {
  const x: LibThing = { ...t, updated: nowIso() }
  const { ways } = useMade.getState()
  // one made of a photo stays with the settings, where its picture is looked after
  if (ways && !ofPhoto(x)) return ways.keep(x)
  useStore.getState().setSettings((s) => {
    if (!Array.isArray(s.myThings)) s.myThings = []
    const at = s.myThings.findIndex((y) => y?.id === x.id)
    if (at >= 0) s.myThings[at] = x
    else s.myThings.push(x)
  })
}

/** Take one of their own out. Whatever job has it keeps the copy that it has. */
export function dropMine(id: ID): void {
  const { settings, setSettings } = useStore.getState()
  if (Array.isArray(settings.myThings) && settings.myThings.some((x) => x?.id === id))
    setSettings((s) => {
      s.myThings = s.myThings?.filter((x) => x?.id !== id)
      if (!s.myThings?.length) delete s.myThings
    })
  useMade.getState().ways?.drop(id)
}

/** A name for another like one that goes by this: the same, with a number after it that no other has yet. */
export function anotherName(name: string): string {
  const taken = new Set(madeNow().map((t) => t.name.toLowerCase()))
  const bare = name.replace(/ \(\d+\)$/, '')
  for (let n = 2; ; n++) {
    const end = ` (${n})`
    let x = bare
    // cut where there is no room for both, and never through the middle of a letter that is written as two
    while (x.length + end.length > LIMITS.name) x = [...x].slice(0, -1).join('').trimEnd()
    if (!taken.has((x + end).toLowerCase())) return x + end
  }
}

/** A finish that is a photo: what it is made of is on the device, and is no part of it. */
export const ofPhoto = (t: LibThing): boolean => t.spec.t === 'texture' && t.spec.look.kind === 'picture'
