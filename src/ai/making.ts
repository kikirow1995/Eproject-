// The tool `make`: something that the app has not got, written down by the AI as numbers, colours and words, kept in the library that it
// belongs in, and looked at. The library is all that this has hold of, and only by the few things that a Keeper can do: there is no job here,
// no page, no setting, nothing of anybody else's, and nothing that runs. What has been made is put into a building as everything else that
// there is, by its name, with `build` and `change`.

import { ASSET_CATEGORY, POINT_KINDS } from '../model/catalog'
import { bag, type Bag } from '../model/fields'
import { LIMITS, SHELVES, shelfNow, type LibKind, type LibThing } from '../model/library'
import { readThing, type Know } from '../model/readthing'
import * as TONES from '../model/shelf/tones'
import { ASSET_TYPES, typeCode } from '../model/site'
import { findThings } from '../model/thingsearch'
import type { AssetCategory, ID } from '../model/types'
import type { Picture } from '../platform/pictures'
import { colourSaid } from './doors'
import { byRef, refOf } from './latest'
import { rulesFor } from './makingRules'
import { kindOf, text } from './plan'
import type { Told } from './tools'

/** The library, as far as it can be reached from here. */
export interface Keeper {
  /** Theirs. Only these can be changed, offered or thrown away. */
  theirs: () => readonly LibThing[]
  /** What everybody has that did not come with the app. */
  everybodys: () => readonly LibThing[]
  /** How one of theirs stands with whoever runs the app, once it has been sent to be looked at. */
  standOf: (id: ID) => LibThing['state']
  /** One that is new, or a later one of theirs. */
  keep: (t: LibThing) => void
  drop: (id: ID) => void
  /** Whoever is asking runs the app, and decides what everybody has. */
  decides: () => boolean
  /** To whoever runs the app, who decides whether everybody has it. */
  offer: (id: ID) => Promise<void>
  /** Why nothing can be done to it just now, in words for whoever is asking. */
  stopped: () => string | undefined
  /** Why there can be no more of them, which is no reason for one that is there not to be put right. */
  cannotKeep: () => string | undefined
}
/** A picture of one of them, with what can be seen in it. Nothing, where none can be drawn. */
export type Draw = (t: LibThing) => Promise<{ pic: Picture; words: string } | undefined>

const no = (words: string): Told => ({ text: words, wrong: true })
const KINDS: readonly string[] = SHELVES.map((s) => s.id)
const shelfOf = (t: Pick<LibThing, 'kind'>) => SHELVES.find((s) => s.id === t.kind)!.label
/** Whether one could be what was asked for as that kind. What plugs in is an asset and what does not is an item, and nobody has to know beforehand which it is. */
const alike = (asked: LibKind | undefined, kind: LibKind): boolean => !asked || asked === kind || ![asked, kind].some((k) => k === 'texture' || k === 'part')
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const mm = (n: number) => Math.round(n * 1000) / 1000
/** What something was called, or looked for by. It is said back, so there is an end to it. */
const short = (x: unknown) => text(x)?.slice(0, 80)

// ───────────────────────── What was sent ─────────────────────────

/** Lists of things that are known by their number. Those of a layer are not among them: a speckle has an n of its own. */
const LISTS = new Set(['parts', 'tints', 'rooms', 'walls', 'openings'])
/** What was sent, laid over what there was: nothing takes a field away, and of a list whose things say which they are (n) only those are changed. `wrong`: where one that is not there is said, for whoever sent it. */
export function mended(was: Bag, now: Bag, wrong: string[] = []): Bag {
  const out: Bag = { ...was }
  for (const [k, x] of Object.entries(now)) {
    if (k === '__proto__') continue
    const old = was[k]
    if (x === null) delete out[k]
    else if (LISTS.has(k) && Array.isArray(x) && x.some((q) => bag(q).n !== undefined)) {
      const list: (Bag | undefined)[] = (Array.isArray(old) ? old : []).map((q) => ({ ...bag(q) }))
      const all = list.length
      for (const q of x) {
        const { n, gone, ...rest } = bag(q)
        // it may have come as a word, as "new" does
        const at = (typeof n === 'string' && /^\d+$/.test(n) ? Number(n) : typeof n === 'number' ? n : 0) - 1
        const had = list[at]
        if (n === undefined || n === 'new') list.push(rest)
        // it is not taken for a new one: that would be half of a part that nobody asked for
        else if (!had) wrong.push(`${k}: there is no number ${short(String(n))}. ${all ? `They go from 1 to ${all}` : 'There are none yet'}, and n: "new" adds one`)
        else if (gone === true) list[at] = undefined
        // another shape altogether has nothing of the old one's sizes about it
        else list[at] = rest.s !== undefined && rest.s !== had.s ? { at: had.at, tone: had.tone, ...rest } : mended(had, rest, wrong)
      }
      out[k] = list.filter(Boolean)
    }
    // nor has another way of drawing a finish anything of the last one
    else if (k === 'look' && bag(x).kind !== undefined && bag(x).kind !== bag(old).kind) out[k] = x
    else out[k] = x && typeof x === 'object' && !Array.isArray(x) && old && typeof old === 'object' && !Array.isArray(old) ? mended(bag(old), bag(x), wrong) : x
  }
  return out
}

const NAMED: Record<string, string> = { gray: TONES.GREY, light_gray: TONES.LIGHT_GREY, brown: TONES.WALNUT, wood: TONES.OAK, silver: TONES.STAINLESS, gold: TONES.BRASS, metal: TONES.STEEL, clear: TONES.GLASS, beige: TONES.OATMEAL, pink: TONES.BLUSH, purple: '#6b5480' }
/** A colour however it was said: #abc, one of those that the app's own things are made in by its name, or one that paint is sold under. */
function toned(x: string): string {
  if (/^#[0-9a-f]{3}$/i.test(x)) return `#${[...x.slice(1)].map((c) => c + c).join('')}`.toLowerCase()
  const key = x.trim().toLowerCase().replace(/[^a-z]+/g, '_')
  return (Object.entries(TONES).find(([k]) => k.toLowerCase() === key)?.[1] as string | undefined) ?? NAMED[key] ?? colourSaid(x) ?? x
}
const COLOURED = new Set(['tone', 'tones', 'colour', 'colours', 'base', 'joint', 'joints', 'gaps', 'to', 'veins'])
/** The same with every colour in it as the reader has them. Nothing that is right has more than a few things inside of one another. */
function coloured(x: unknown, key = '', deep = 0): unknown {
  if (typeof x === 'string') return COLOURED.has(key) && !/^t[1-4]$/.test(x) ? toned(x) : x
  if (deep > 9) return x
  if (Array.isArray(x)) return x.map((q) => coloured(q, key, deep + 1))
  return x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, coloured(v, k, deep + 1)])) : x
}
/** What was sent as a spec. It may have come written down inside of a line of words. */
function specSaid(x: unknown): Bag | undefined {
  let spec = x
  if (typeof x === 'string')
    try {
      spec = JSON.parse(x)
    } catch {
      return undefined
    }
  return spec && typeof spec === 'object' && !Array.isArray(spec) ? (coloured(spec) as Bag) : undefined
}

// ───────────────────────── What nobody has to say ─────────────────────────

let known: Know | undefined
/** What there is of wired items, and the letters that they and listed equipment are numbered with. */
const know = (): Know & { codes: ReadonlySet<string> } =>
  (known ??= {
    kinds: new Set(POINT_KINDS.map((k) => k.id)),
    codes: new Set([...ASSET_TYPES.map((t) => t.code), ...POINT_KINDS.map((k) => k.short), ...(Object.keys(ASSET_CATEGORY) as AssetCategory[]).map((category) => typeCode({ category })), 'APP']),
  }) as Know & { codes: ReadonlySet<string> }

/** What something is, out of what it is called: without what it is for or has, or what sets it apart. */
const headOf = (name: string) => name.split(/,|\s(?:and|for|in|of|on|with)\s/i)[0].trim() || name.trim()

/** The letters that its number starts with: those asked for, those of what it is one of, or some out of its name. */
function lettersFor(said: unknown, name: string, all: readonly LibThing[]): string {
  const { codes } = know()
  const asked = typeof said === 'string' ? said.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) : ''
  if (asked && !codes.has(asked)) return asked
  const last = (s: string) => headOf(s).split(/\s+/).at(-1)!.toLowerCase()
  const like = findThings(all.filter((t) => t.spec.t === 'model'), name).find((t) => last(t.name) === last(name) && t.spec.t === 'model' && !codes.has(t.spec.code))
  if (like?.spec.t === 'model') return like.spec.code
  const words = name.normalize('NFD').toUpperCase().match(/[A-Z]+/g) ?? ['MADE']
  const main = words.find((w) => w === last(name).toUpperCase()) ?? words.at(-1)!
  const tries = [main.slice(0, 3), words.map((w) => w[0]).join('').slice(0, 4), main.slice(0, 4), main.slice(0, 2), 'MAD']
  return tries.find((c) => c && !codes.has(c)) ?? 'MADE'
}

/** What a piece of building goes under where there is nothing of its sort to file it with. */
const GROUPS: Record<string, string> = { door: 'Doors', window: 'Windows', wall: 'Walls of glass', conservatory: 'Conservatories', piece: 'Extensions and carports' }
/** What it is filed under: as it was asked for, or with what it is most like. */
function groupFor(said: string | undefined, name: string, kind: LibKind, spec: Bag, all: readonly LibThing[]): string {
  let on = all.filter((t) => alike(kind, t.kind))
  if (said) return on.find((t) => same(t.group, said))?.group ?? said
  if (kind === 'part') on = on.filter((t) => t.spec.t === 'part' && t.spec.of === spec.of && (!('style' in t.spec) || t.spec.style === spec.style))
  // by all of its name, then without what sets it apart, and then by what it is and no more
  const is = headOf(name)
  for (const words of [name, is, is.split(/\s+/).at(-1)!]) {
    const like = findThings(on, words)[0]
    if (like) return like.group
  }
  return (kind === 'part' ? (on[0]?.group ?? GROUPS[String(spec.of)]) : undefined) ?? 'Other'
}

/** The finishes in a piece of building by their ids, whatever they were called by. Only the app's own are to be had: a job takes a copy of what is put up on it, and not of what that is faced with. */
function faced(spec: Bag, all: Iterable<LibThing>, wrong: string[]): Bag {
  const finishes = [...all].filter((t) => t.spec.t === 'texture')
  const one = (x: Bag, keys: readonly string[], at: string): Bag => {
    const out = { ...x }
    for (const k of keys) {
      const said = text(out[k])
      if (!said) continue
      const t = finishes.find((q) => q.id === said || same(q.name, said)) ?? findThings(finishes, said)[0]
      if (t) out[k] = t.id
      else wrong.push(`${at}${k}: there is no finish of the app’s own called "${said}". list has them`)
    }
    return out
  }
  const each = (x: unknown, keys: readonly string[], at: string) => (Array.isArray(x) ? { [at]: x.map((q, i) => one(bag(q), keys, `${at} ${i + 1}, `)) } : {})
  // only a piece has these: the roof of a conservatory is a word
  if (spec.of !== 'piece') return spec
  return { ...one(spec, ['clad'], ''), ...each(spec.rooms, ['floor', 'walls', 'ceiling'], 'rooms'), ...each(spec.walls, ['clad'], 'walls'), ...(spec.roof ? { roof: one(bag(spec.roof), ['cover'], 'roof.') } : {}) }
}

// ───────────────────────── Said of one ─────────────────────────

function sizeOf(t: LibThing): string {
  const { spec } = t
  if (spec.t === 'model') return `${mm(spec.w)} across, ${mm(spec.d)} deep, ${mm(spec.ht)} high`
  if (spec.t === 'texture') return `for ${spec.use.join(', ')}`
  if (spec.of === 'door' || spec.of === 'window') return `${spec.of}, ${spec.style}, ${spec.width} by ${spec.height}`
  if (spec.of === 'conservatory') return `${spec.style}, ${spec.width} by ${spec.depth}`
  return 'rooms' in spec ? `building part, ${spec.rooms.length === 1 ? 'one room' : `${spec.rooms.length} rooms`}` : 'wall of glass'
}
/** How what they have sent to be looked at stands. */
const STANDS: Partial<Record<NonNullable<LibThing['state']>, string>> = { offered: ', sent to be looked at', no: ', sent and not taken', taken: ', and everybody has one like it', shared: ', and everybody has it' }

/** What the ones on a shelf go under, and how many there are of each. */
function groupsOf(list: readonly LibThing[]): string {
  const n = new Map<string, number>()
  for (const t of list) n.set(t.group, (n.get(t.group) ?? 0) + 1)
  return [...n].map(([g, k]) => `${g} (${k})`).join(', ')
}

/** The most that a list has in it. What is further down is less like what was asked for, and is paid for all the same. */
const MOST = 40

/** What the AI asked to have done to the library, done. */
export async function make(x: Bag, keeper: Keeper, draw: Draw): Promise<Told> {
  const kind = KINDS.find((k) => k === text(x.kind)?.toLowerCase()) as LibKind | undefined
  const theirs = keeper.theirs()
  const mine = new Set(theirs.map((t) => t.id))
  const shelf = shelfNow()
  const others = keeper.everybodys().filter((t) => !mine.has(t.id))
  const all = [...theirs, ...others, ...shelf.values()]
  const said = short(x.id) ?? (text(x.do) === 'new' ? undefined : short(x.name))
  const line = (t: LibThing) => `${shelf.has(t.id) ? '' : `${refOf(t)} `}${t.name} (${t.kind}, ${t.group}, ${sizeOf(t)}${mine.has(t.id) ? `, theirs${STANDS[keeper.standOf(t.id) ?? 'mine'] ?? ''}` : shelf.has(t.id) ? '' : ', everybody has it'})`

  /** The one that is meant, by its id, the start of it or its name. */
  const which = (): LibThing | undefined => {
    if (!said) return undefined
    return byRef(said, [...theirs, ...others]) ?? shelf.get(said.toLowerCase()) ?? all.find((t) => alike(kind, t.kind) && same(t.name, said))
  }
  const none = (): Told => {
    if (!said) return no('Say which one, with id.')
    const near = findThings(all.filter((t) => alike(kind, t.kind)), said).slice(0, 5)
    return no(`There is nothing in the library called "${said}".${near.length ? ` The nearest are:\n${near.map(line).join('\n')}` : ''}`)
  }

  /** Why one of theirs is to be left as it is. What everybody has is the same one: whatever is done to it is done to theirs as well, and that is for whoever runs the app to do with their own hands. */
  const held = (t: LibThing): string | undefined => keeper.stopped() ?? (keeper.standOf(t.id) === 'shared' ? `everybody has ${t.name}, so what is done to it is done for all of them. That is for them to do themselves, on its page in the Library.` : undefined)

  /** Read, kept and looked at. `wrong`: what there is to be said about how it was sent, before it is read. `was`: the one that it is a later one of. */
  const put = async (raw: Bag & { name: string; kind: LibKind }, wrong: string[], was?: LibThing): Promise<Told> => {
    const notes: string[] = []
    let spec = bag(raw.spec)
    if (raw.kind === 'part') spec = faced(spec, shelf.values(), wrong)
    else if (raw.kind === 'texture') {
      // one that is there already may be called something else, and goes on being of the same photo
      if (bag(spec.look).kind === 'picture' && JSON.stringify(spec.look) !== JSON.stringify(bag(was?.spec).look)) wrong.push('look.kind: a picture is only for a photo that they put in themselves')
    } else {
      const { w: _w, d: _d, ht: _ht, ...rest } = spec
      const [like, asked] = [kindOf(spec.like), text(spec.code)?.toUpperCase()]
      spec = { ...rest, ...(like ? { like } : {}), ...(spec.elec ? {} : { code: lettersFor(asked, raw.name, all) }) }
      if (asked && spec.code !== asked) notes.push(`code: ${asked} is not to be had for it, so it is ${spec.code}`)
    }
    const got = readThing({ ...raw, spec }, know())
    wrong.push(...got.wrong)
    if (!got.thing || wrong.length) return no(`Nothing was ${was ? 'changed' : 'kept'}. Put these right and send it again:\n${wrong.map((w) => `- ${w}`).join('\n')}`)
    const t = got.thing
    if (was && [t, was].map(({ kind: k, name, words: w, group, spec: s }) => JSON.stringify([k, name, w, group, s])).every((q, _, [a]) => q === a))
      return { text: [`Nothing about ${t.name} is different from what it was, so it was left alone. look says how it is written now.`, ...notes, ...got.eased].join('\n') }
    keeper.keep(t)
    mine.add(t.id)
    // it is in the library by now, whatever becomes of the picture
    const seen = await draw(t).catch(() => undefined)
    notes.push(...got.eased)
    return {
      text: [
        `${was ? 'Changed' : 'Kept'}: ${line(t)}. It is in their library, under ${shelfOf(t)}.`,
        ...(seen ? [seen.words, 'Hold it against what they asked for, and put right with change what is not as it should be.'] : ['No picture of it could be drawn here: go by its sizes.']),
        ...(notes.length ? ['Not as you sent it:', ...notes.map((w) => `- ${w}`)] : []),
        ...(was ? [] : ['It is not on the drawing yet: that is for build or change, by its name.']),
      ].join('\n'),
      ...(seen ? { pics: [seen.pic] } : {}),
      did: `${was ? 'Changed' : 'Made'} ${t.name}`,
      made: t.id,
    }
  }

  const what = text(x.do)?.toLowerCase()
  switch (what) {
    case 'rules': {
      const on = kind ? [...shelf.values()].filter((t) => alike(kind, t.kind)) : []
      return { text: rulesFor(kind, shelf, groupsOf(on)) }
    }
    case 'list': {
      const words = short(x.words) ?? short(x.name) ?? short(x.group)
      const on = all.filter((t) => alike(kind, t.kind))
      if (!words) {
        const own = on.filter((t) => !shelf.has(t.id))
        const by = SHELVES.filter((s) => alike(kind, s.id)).flatMap((s) => {
          const g = groupsOf([...shelf.values()].filter((t) => t.kind === s.id))
          return g ? [`${s.label}: ${g}`] : []
        })
        return {
          text: [
            ...(own.length ? [`Not from the app itself:`, ...own.slice(0, MOST).map(line), ...(own.length > MOST ? [`and ${own.length - MOST} more`] : [])] : ['They have made nothing of their own yet.']),
            ...(by.length ? ['With the app, by what they go under. Give words for which:', ...by] : []),
          ].join('\n'),
        }
      }
      const got = findThings(on, words)
      return {
        text: got.length
          ? [`${got.length === 1 ? 'One' : got.length > MOST ? `The first ${MOST} of ${got.length}` : got.length}, the likeliest first:`, ...got.slice(0, MOST).map(line)].join('\n')
          : `There is nothing like "${words}" in the library${kind ? ` under ${shelfOf({ kind })}` : ''}. It can be made: do "rules" with its kind says how.`,
      }
    }
    case 'new': {
      const full = keeper.cannotKeep()
      if (full) return no(`Nothing was kept: ${full}`)
      const name = text(x.name)?.slice(0, LIMITS.name * 2)
      if (!name) return no('Give it a name: what it is, and what sets it apart, such as "Office chair, high back".')
      const from = text(x.id) ? which() : undefined
      if (text(x.id) && !from) return none()
      const sent = specSaid(x.spec)
      if (!sent && !from) return no('Give its spec: do "rules" with its kind says how that is written.')
      // a finish has a look and a piece of building says what it is of: what somebody forgets to say of a chair is that it is an item
      const of = kind ?? from?.kind ?? (sent?.look ? 'texture' : sent?.of ? 'part' : 'item')
      const had = all.find((t) => same(t.name, name) && alike(of, t.kind))
      if (had) return no(`There is one of that name already: ${line(had)}. Use that one${mine.has(had.id) ? ', change it,' : ','} or give this one a name that says what sets it apart.`)
      const wrong: string[] = []
      const spec = from && alike(of, from.kind) ? mended(bag(from.spec), sent ?? {}, wrong) : (sent ?? {})
      return put({ id: crypto.randomUUID(), v: 1, kind: of, name, words: x.words ?? from?.words, group: groupFor(text(x.group) ?? from?.group, name, of, spec, all), spec, made: 'ai', updated: new Date().toISOString() }, wrong)
    }
    case 'change': {
      const t = which()
      if (!t) return none()
      if (!mine.has(t.id)) return no(`${t.name} is not theirs to change: it ${shelf.has(t.id) ? 'comes with the app' : 'is everybody’s'}. do "new" with its name as id, a name of its own and what is to be different in spec makes them one like it.`)
      const stopped = held(t)
      if (stopped) return no(`Nothing was changed: ${stopped}`)
      if (x.spec !== undefined && !specSaid(x.spec)) return no('spec has to be { } with what is different in it.')
      const name = text(x.id) ? text(x.name) : undefined
      const had = name && !same(name, t.name) ? all.find((q) => q.id !== t.id && same(q.name, name) && alike(t.kind, q.kind)) : undefined
      if (had) return no(`There is one of that name already: ${line(had)}. Give it another.`)
      const wrong: string[] = []
      const spec = mended(bag(t.spec), specSaid(x.spec) ?? {}, wrong)
      const { state: _state, answer: _answer, ...rest } = t
      return put({ ...rest, v: t.v + 1, kind: kind && alike(kind, t.kind) ? kind : t.kind, name: name ?? t.name, ...(x.words === undefined ? {} : { words: x.words }), group: text(x.group) ? groupFor(text(x.group), t.name, t.kind, spec, all) : t.group, spec, updated: new Date().toISOString() }, wrong, t)
    }
    case 'look': {
      const t = which()
      if (!t) return none()
      const seen = await draw(t).catch(() => undefined)
      // its measurements and what it is are not to be sent back, and it is only what can be that is of any use in putting it right
      const { t: _t, w: _w, d: _d, ht: _ht, ...spec } = t.spec as unknown as Bag
      return { text: [`${line(t)}.`, seen?.words ?? 'No picture of it could be drawn here.', `spec: ${JSON.stringify(spec)}`].join('\n'), ...(seen ? { pics: [seen.pic] } : {}), did: `Looked at ${t.name}`, made: t.id }
    }
    case 'offer': {
      const t = which()
      if (!t) return none()
      if (!mine.has(t.id)) return no(`${t.name} is everybody’s already.`)
      if (keeper.decides()) return no(`It was not given to everybody: they are the one who decides that, and they do it themselves, on its page in the Library.`)
      const stopped = held(t)
      if (stopped) return no(`It was not sent: ${stopped}`)
      if (keeper.standOf(t.id) === 'offered') return no(`${t.name} has been sent already. Whoever runs the app has not said yet, and it is only they who can.`)
      try {
        await keeper.offer(t.id)
      } catch (e) {
        return no(`It was not sent: ${e instanceof Error ? e.message : 'something went wrong'}`)
      }
      return { text: `${t.name} has been sent to whoever runs the app. It is for them to say whether everybody has it, and nobody else sees it before that.`, did: `Sent ${t.name} to be looked at` }
    }
    case 'delete': {
      const t = which()
      if (!t) return none()
      if (!mine.has(t.id)) return no(`${t.name} is not theirs to throw away: it ${shelf.has(t.id) ? 'comes with the app' : 'is everybody’s'}.`)
      const stopped = held(t)
      if (stopped) return no(`It was left where it is: ${stopped}`)
      keeper.drop(t.id)
      return { text: `${t.name} is out of their library. Builds that have it keep their own copy. A button in the chat puts it back, for as long as the app is open and no longer: say so.`, did: `Took ${t.name} out of the library`, made: t.id }
    }
    default:
      return no('do is one of rules, list, new, change, look, offer, delete.')
  }
}
