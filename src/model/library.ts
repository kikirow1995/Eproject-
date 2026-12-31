// Everything there is to put in a building or to face it with that is not wired: furniture and equipment, finishes, and doors, windows
// and other pieces of a building with all about them chosen. What comes with the app is on its own shelf (shelf/index.ts). People make
// more, or have the AI make it, and a job takes a copy with it of each of those that it uses, so that it looks the same wherever it goes.
//
// Each is numbers, colours and words, and there is nothing in one that could run. Nothing that has come from outside is given to anybody
// here before it has been read (readthing.ts). What reads it is fetched with the shelf, since the first page has no need of either. This
// file is in front of that page: it stays small, and brings in nothing that is not there already.

import { freeze, isDraft, original } from 'immer'
import { kept, keptFor } from '../geom/still'
import type { Look3, P2 } from './look3'
import type { readThing } from './readthing'
import type { TextureSpec } from './surfaces'
import type { Asset, Elec, ID, Opening, OpeningStyle, Project, Roof, Room, Wall, WallMake } from './types'

export type LibKind = 'item' | 'asset' | 'texture' | 'part'
/** The shelves, as people see them. */
export const SHELVES: { id: LibKind; label: string }[] = [
  { id: 'item', label: 'Items' },
  { id: 'asset', label: 'Assets' },
  { id: 'texture', label: 'Finishes' },
  { id: 'part', label: 'Building parts' },
]

export interface LibThing {
  /** One of the app's own has a plain name for an id, which is for ever. */
  id: ID
  /** Goes up by one each time that it is changed. */
  v: number
  kind: LibKind
  name: string
  /** What it is, and what else it is called: it is found by these. */
  words?: string
  /** What it is filed under: Seating, Brick, Garage doors. */
  group: string
  spec: ModelSpec | TextureSpec | PartSpec
  made?: 'app' | 'ai' | 'you'
  /** Who made it, as the account has it. */
  by?: string
  /** How it stands with whoever runs the app, who can give it to everybody, and what they said. Only the account can say so. */
  state?: 'mine' | 'offered' | 'taken' | 'no' | 'shared'
  answer?: string
  updated?: string
}

/** What stands, hangs or lies about in a room. */
export interface ModelSpec extends Look3 {
  t: 'model'
  /** Across, deep and high, metres: measured from its shapes, whatever anybody says of it. */
  w: number
  d: number
  ht: number
  /** What it is put on or against: 'top' is a desk or a worktop. */
  stands: 'floor' | 'wall' | 'ceiling' | 'top'
  /** How high its foot is put, where that is not on what it stands on. */
  h?: number
  /** Things can be stood on it. */
  top?: true
  /** It is walked round. */
  solid?: true
  /** What its number starts with: OCH-003 is the third office chair. */
  code: string
  /** It plugs in, and can be PAT tested. */
  elec?: Elec
  /** Of what is wired and not plugged in: the kind of item that it is wired, counted and priced as, and what it takes. What can be either has elec as well, and is an asset until somebody says that it is wired in. */
  like?: string
  kw?: number
  /** Its outlines on the plan, where those of its shapes will not do. */
  above?: P2[][]
}

/** A form filled in ready. The fields are those of the door, the window, the wall or the rooms that it is put in as: they are written on them there, and nothing is looked up here afterwards. */
export type PartSpec = { t: 'part' } & (OpeningPart | WallPart | ConservatoryPart | PiecePart)
export type OpeningPart = { of: 'door' | 'window'; style: OpeningStyle } & Pick<Opening, 'width' | 'height' | 'sill' | 'open' | 'panels' | 'colour' | 'out' | 'bars' | 'frosted'>
export type WallPart = { of: 'wall' } & WallMake
export interface ConservatoryPart {
  of: 'conservatory'
  style: 'leanto' | 'edwardian' | 'victorian' | 'gable'
  /** Along the wall that it is built against, and out from it. */
  width: number
  depth: number
  /** How high the low wall is, and where the roof starts. */
  dwarf: number
  top: number
  doors: 'french' | 'bifold' | 'sliding' | 'single' | 'none'
  roof: 'glass' | 'poly' | 'solid'
  colour?: string
}
/** Any other piece of a building: a porch, a bay, a carport. It is set out from the middle of the wall that it goes against, x along it and y out from it, or from its own middle where it stands by itself. */
export interface PiecePart {
  of: 'piece'
  against: 'wall' | 'open'
  rooms: Pick<Room, 'name' | 'type' | 'poly' | 'unwalled' | 'make' | 'floor' | 'walls' | 'ceiling'>[]
  walls?: Omit<Wall, 'id'>[]
  openings?: Omit<Opening, 'id' | 'lib'>[]
  roof?: Roof
  /** What the outside of it is faced with, where that is not what the house has. */
  clad?: ID
  /** How high its walls are, metres, where it stands by itself. Against a house they are as high as the storey. */
  high?: number
}

/** The most there may be of anything. A thing in a room is no work of art: there may be three hundred of them, and they have to be walked round on a phone. */
export const LIMITS = {
  name: 60,
  words: 300,
  group: 30,
  /** Shapes, all of them with each one of a row or a ring counted, the corners they come to, and the points to an outline. */
  parts: 80,
  pieces: 240,
  corners: 3000,
  pts: 32,
  tints: 4,
  /** The longest that anything is, metres. */
  size: 30,
  /** All of a spec, written down. */
  letters: 12000,
  /** Copies that one job has with it, or things that come in one file: far more than anybody has, and few enough for a file that was made to do harm to be opened all the same. */
  lib: 1000,
  rooms: 6,
  walls: 24,
  openings: 24,
} as const

// ───────────────────────── The shelf ─────────────────────────

let shelf: ReadonlyMap<ID, LibThing> = new Map()
let reader: typeof readThing | undefined
const told = new Set<() => void>()

/** What there is of the app's own by now: nothing, until it has been asked for and has come. The families come by the alphabet, as the names of what a file gives always do: whoever shows them says which is first. */
export const shelfNow = (): ReadonlyMap<ID, LibThing> => shelf

/** To be told when it has come, and when what a job has of its own can be read. Gives back the way to stop. */
export function onShelf(tell: () => void): () => void {
  told.add(tell)
  return () => void told.delete(tell)
}

let coming: Promise<void> | undefined
/**
 * Fetch it, and what reads the rest. Nobody has to wait for it, and it never fails: with no signal there is nothing yet, and it is asked
 * for again the next time that it is wanted, and by itself once there is a signal, for whoever is looking at plain boxes in the meantime.
 */
export function loadShelf(): Promise<void> {
  const get = () => import('./shelf')
  return (coming ??= get()
    .catch(() => new Promise((done) => setTimeout(done, 900)).then(get))
    .then(
      (all) => {
        reader = all.readThing
        // what is worked out from a thing is kept for as long as the thing is, and so it has to stay as it is
        shelf = new Map(Object.values(all).flatMap((x) => (Array.isArray(x) ? x : [])).map((t) => [t.id, freeze(t, true)]))
        for (const tell of [...told]) tell()
      },
      () => {
        coming = undefined
        globalThis.addEventListener?.('online', () => void loadShelf(), { once: true })
      },
    ))
}

const isBag = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const idOf = (x: unknown): unknown => (isBag(x) ? x.id : undefined)
const read = new WeakMap<object, LibThing | false>()
/** Something from outside as it is once it has been read, or nothing: it cannot be, or not yet. */
function sound(raw: unknown): LibThing | undefined {
  const x: unknown = isDraft(raw) ? original(raw) : raw
  if (!isBag(x)) return undefined
  let t = read.get(x)
  if (t === undefined && reader) {
    t = reader(x).thing ?? false
    read.set(x, t)
    if (t) read.set(freeze(t, true), t)
  }
  return t || undefined
}

const byId = new WeakMap<LibThing[], Map<ID, LibThing>>()
/** The thing that goes by an id: one of the app's own, or the copy that the job has, the first that reads if it has two. Undefined where there is neither, or not yet: whatever is that thing is then drawn as a plain one of its size. */
export function libOf(p: Pick<Project, 'lib'> | undefined, id: ID | undefined): LibThing | undefined {
  if (!id) return undefined
  const own = shelf.get(id)
  const lib = p?.lib
  if (own || !reader || !Array.isArray(lib)) return own
  if (keptFor(byId, lib)) return kept(byId, lib, () => new Map(thingsIn(lib).map((t) => [t.id, t] as const).reverse())).get(id)
  return sound(lib.find((t) => idOf(t) === id && sound(t)))
}

const lists = new WeakMap<object, LibThing[]>()
/** Those of a list from outside that can be read: what somebody has made and keeps with their settings, say. None, until what reads them is here. */
export function thingsIn(list: unknown): LibThing[] {
  if (!Array.isArray(list) || !reader) return []
  return kept(lists, list, () => list.flatMap((x) => sound(x) ?? []))
}

const changed = (t: LibThing | undefined): string => (typeof t?.updated === 'string' ? t.updated : '')
/** Two sets of things that somebody has made as one: where both have the same one, the later of the two. For what a backup has of them. */
export function joinThings(mine: readonly LibThing[] | undefined, theirs: unknown): LibThing[] {
  const all = new Map((Array.isArray(mine) ? (mine as readonly LibThing[]) : []).map((t) => [idOf(t), t]))
  for (const x of Array.isArray(theirs) ? (theirs as unknown[]).slice(0, LIMITS.lib) : []) {
    const t = reader ? sound(x) : typeof idOf(x) === 'string' ? (x as LibThing) : undefined
    const had = t && all.get(t.id)
    if (t && (!had || changed(t) > changed(had))) all.set(t.id, t)
  }
  return [...all.values()]
}

// ───────────────────────── On a job ─────────────────────────

/** Furniture and fittings: with a number and a place, and no more said of it than that. */
export const isPlain = (a: Pick<Asset, 'plain'>): boolean => !!a.plain
/** Equipment: what is counted, dated, inspected and tested. */
export const onRegister = (a: Pick<Asset, 'plain'>): boolean => !a.plain

/** What a thing is on a job: an asset like any other, of a sort that every copy of the app knows of, however old. */
export function assetFrom(t: LibThing & { spec: ModelSpec }, tints?: readonly string[]): Pick<Asset, 'lib' | 'name' | 'w' | 'd' | 'ht' | 'plain' | 'tints' | 'elec'> & { kind: 'appliance' | 'other'; category: 'appliance' | 'other' } {
  const { w, d, ht, elec } = t.spec
  const kind = elec ? 'appliance' : 'other'
  return { lib: t.id, kind, category: kind, name: t.name, w, d, ht, ...(t.kind === 'item' ? { plain: true } : {}), ...(tints?.length ? { tints: [...tints] } : {}), ...(elec ? { elec: structuredClone(elec) } : {}) }
}

/** What the number of something out of the library starts with. Its own say it, and so does the number that it has already where they are not here yet. */
export function lettersOf(a: Partial<Pick<Asset, 'lib' | 'tag'>>, p?: Pick<Project, 'lib'>): string | undefined {
  if (!a.lib) return undefined
  const spec = libOf(p, a.lib)?.spec
  return spec?.t === 'model' ? spec.code : /^[A-Z0-9]{1,8}-([A-Z]{1,4})-\d{3,}$/.exec(a.tag ?? '')?.[1]
}

/** The finishes that a thing is covered with, read or not. */
function coversOf(t: unknown): ID[] {
  const parts = isBag(t) && isBag(t.spec) ? t.spec.parts : undefined
  return (Array.isArray(parts) ? (parts as unknown[]) : []).flatMap((q) => (isBag(q) && typeof q.skin === 'string' ? [q.skin] : []))
}

type Using = Partial<Pick<Project, 'buildings' | 'assets' | 'points' | 'roads' | 'ground' | 'lib'>>
/** Every thing out of the library that a job uses, wherever it is used, and whatever those are covered with in their turn. */
export function usesOf(p: Using): Set<ID> {
  const used = new Set<ID | undefined>()
  for (const b of p.buildings ?? []) {
    used.add(b.clad).add(b.roof?.cover)
    for (const r of b.roofParts ?? []) used.add(r.roof.cover)
    for (const l of b.levels ?? []) {
      for (const r of l.rooms ?? []) used.add(r.floor).add(r.walls).add(r.ceiling).add(r.built).add(r.roof?.cover)
      for (const w of [...(l.walls ?? []), ...(l.facings ?? [])]) used.add(w.clad)
      // and those that a room had before it was made of glass, which are put back once its walls are solid again
      for (const o of [...(l.openings ?? []), ...(l.rooms ?? []).flatMap((r) => r.had?.windows ?? [])]) used.add(o?.lib)
    }
  }
  for (const x of [...(p.assets ?? []), ...(p.points ?? [])]) used.add(x.lib)
  for (const x of [...(p.roads ?? []), ...(p.ground ?? [])]) used.add(x.look)
  // a job may have been written by anybody, and have anything there
  for (const id of used) if (!id || typeof id !== 'string') used.delete(id)
  for (const id of [...used]) for (const x of coversOf(shelf.get(id!))) used.add(x)
  // a copy that has not been read yet has its covers all the same, and they are not to be lost
  for (const t of Array.isArray(p.lib) ? (p.lib as unknown[]) : []) if (used.has(idOf(t) as ID)) for (const x of coversOf(t)) used.add(x)
  return used as Set<ID>
}

/**
 * Give a job a copy of a thing that it is to use, or of a later one than it has, in the same change as it is put to use in. `others`: where
 * whatever that is covered with is to be had, which goes along with it. What comes with the app is not copied: every copy of the app has it.
 */
export function addLib(p: Pick<Project, 'lib'>, thing: LibThing, others: Iterable<LibThing> = []): void {
  const covers = new Set(coversOf(thing))
  if (covers.size) for (const x of others) if (covers.has(x.id)) addLib(p, x)
  if (shelf.has(thing.id)) return
  const at = p.lib?.findIndex((x) => idOf(x) === thing.id) ?? -1
  // one that cannot be read gives way, whatever number it has
  if (at >= 0 && (!reader || sound(p.lib![at])) && p.lib![at].v >= thing.v) return
  // how it stands in the account is no part of any job
  const { state: _state, answer: _answer, ...copy } = thing
  if (at >= 0) p.lib![at] = copy
  else (p.lib ??= []).push(copy)
}

/**
 * Those of the copies that a job has come with that something on it uses, each of them once, and as they came. One that cannot be read may
 * be from a later copy of the app, which is not to find it gone, or half of it, because this one has had the job open: nobody is given
 * anything here that has not been read, and that is enough. The same list, if there are no others in it.
 */
export function libIn(p: Using): LibThing[] {
  if (!Array.isArray(p.lib)) return []
  const used = usesOf(p)
  let out = (p.lib as unknown[]).filter((x) => used.has(idOf(x) as ID)).slice(0, LIMITS.lib)
  // of two with one id it is the first that reads, and which that is nobody knows until they can be read
  if (reader) {
    const one = new Map<unknown, unknown>()
    for (const x of out) if (!one.has(idOf(x)) || (sound(x) && !sound(one.get(idOf(x))))) one.set(idOf(x), x)
    out = [...one.values()]
  }
  return out.length === p.lib.length ? p.lib : (out as LibThing[])
}

/** Take out the copies that nothing on the job uses. `from`: the same job as it stands outside of the change, where it is quicker to go through. */
export function sweepLib(p: Project, from: Project = p): void {
  if (from.lib === undefined) return
  const left = libIn(from)
  if (!left.length) delete p.lib
  else if (left !== from.lib) p.lib = left
}

/** The pictures that finishes among these are made of. */
export function finishPictures(list: unknown): ID[] {
  return (Array.isArray(list) ? (list as unknown[]) : []).flatMap((t) => {
    const look = isBag(t) && isBag(t.spec) ? t.spec.look : undefined
    return isBag(look) && look.kind === 'picture' && typeof look.pic === 'string' ? [look.pic] : []
  })
}
