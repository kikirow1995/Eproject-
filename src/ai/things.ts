// Furniture and appliances for the AI: found by what they are called in the library, stood where it was said or where one of those goes,
// and a room or a whole floor furnished with what is usual. All of it is worked out on the job as it is, which nothing is done to, and is
// then put in as one change. What was not done just as it was asked for is said in words.

import { current, isDraft } from 'immer'
import { bbox, roomForItem, toSite, v } from '../geom/geom'
import { lotName, lots, numbersOf, typeName } from '../model/assets'
import { setAssetType } from '../model/assettype'
import { hasBath } from '../model/catalog'
import { colour } from '../model/fields'
import { doingIn, furnishedWords, furnishingBy, putIn, roomsOf } from '../model/furnish'
import { bodyFrom, bodyOf, isClear, landing, stoodOn } from '../model/landing'
import { addLib, libOf, onRegister, shelfNow, thingsIn, type LibThing } from '../model/library'
import { inWords, uid } from '../model/ops'
import { sizeSpan, stretches } from '../model/putting'
import { isHome } from '../model/roomuse'
import { forRoom } from '../model/roomthings'
import { setDown, type Where } from '../model/setdown'
import { codeWhereItIs, ensureGrounds, groundsOf, groundsPlace, whoHas } from '../model/site'
import { laid, type Model, type Planned, type Size } from '../model/space'
import { letDown, looksAlong, resized, takeAlong, under } from '../model/stand'
import { findThings, inOurWords } from '../model/thingsearch'
import type { Asset, Building, ID, Level, Placed, Project, Room, RoomType, Vec2 } from '../model/types'
import { standPlace } from './electrics'
import { equipmentType, justItem, kindOf, looksSaid, ownType, text, type OnShelf, type PlanAsset, type PlanSpot, type Side } from './plan'
import { nameKey, roomNamed } from './where'

const WAYS: Record<Side, Vec2> = { top: v(0, -1), right: v(1, 0), bottom: v(0, 1), left: v(-1, 0) }
const back = (a: Vec2): Vec2 => v(-a.x, -a.y)
/** The way round that something is for its front to look a way. */
const turnedTo = (look: Vec2): number => Math.atan2(-look.x, look.y) + 0
const isModel = (t: LibThing | undefined): t is Model => t?.spec.t === 'model'
const m = (n: number) => (Math.round(n * 100) / 100).toString()
const at2 = (q: Vec2) => `[${m(q.x)}, ${m(q.y)}]`
/** Out of doors, however that was said. */
const isOut = (x: PlanSpot) => !!x.outside || /^(outside|garden|outdoors)$/i.test(x.room ?? '')
/** The job without its wrappers, where it is being changed: these are gone through many times over. */
const asIs = (p: Project): Project => (isDraft(p) ? current(p) : p)
/** Why there is nothing out of the library when it could not be fetched. */
const NO_SHELF = 'the furniture has not come yet, as it does when there is no signal'

// ───────────────────────── By its name ─────────────────────────

/** All that there is to choose from: the app's own, what somebody has made, and what came with this job. */
const models = (p: Pick<Project, 'lib'> | null, mine?: unknown): Model[] => [...new Map([...shelfNow().values(), ...thingsIn(mine), ...(p?.lib ?? [])].map((t) => [t.id, t])).values()].filter(isModel)
const headOf = (name: string) => nameKey(name.split(',')[0])
/** What a thing is, before what it has or is for. A fridge-freezer is one thing, and is no freezer. */
const itself = (name: string) => nameKey(name.split(/,|\s(?:with|for|and|on|in)\s/i)[0].replace(/(\w)-(?=\w)/g, '$1').replace(/fridge freezer/i, 'fridgefreezer'))
/** Every word of it as there is one of them. */
const single = (words: string) => words.replace(/(?<=\w[^s\W])s\b/g, '')
/** Whether that is what was said: an office chair is a chair, and a garden table with four chairs is not one. */
const isOne = (name: string, key: string) => ` ${single(itself(name))} `.includes(` ${key} `)
/** How soon a word comes among the other names of a thing: what it is known by comes first there, and what only goes with it further on. Not at all, for a word that is in its own name for something else, or that is so far on. */
const alsoAt = (t: Model, word: string) => (` ${nameKey(t.name)}`.includes(` ${word}`) ? -1 : nameKey(t.words ?? '').split(' ').slice(0, 5).findIndex((w) => single(w) === word))
const SMALL = new Set(['a', 'an', 'the', 'and', 'or', 'with', 'for', 'of', 'in', 'on', 'to'])
/** Words for how one is to look, which say nothing of what it is. Its colours are asked for by themselves. */
const LOOKS = new Set('big large huge little small tiny nice new old modern comfy cosy plain simple good black white grey gray red blue navy green yellow orange purple pink brown beige cream silver gold leather wooden'.split(' '))
/** And what they mean by it in one sort of room and not in another. `alone`: nothing else was said of it, for a shoe cupboard is that in a bedroom too. */
const meansIn = (type: RoomType, word: string, alone: boolean): string | undefined => {
  if (word === 'sink') return hasBath(type) ? 'basin' : undefined
  if (!alone) return undefined
  // one in a kitchen or a bathroom is a fan, and not the machine that takes the dust off a saw
  if (word === 'extractor') return hasBath(type) || type === 'kitchen' || type === 'utility' || type === 'wc' ? 'extractor fan' : undefined
  if (type === 'bedroom') return word === 'cupboard' || word === 'closet' ? 'wardrobe' : undefined
  if (type !== 'garage' && type !== 'store' && type !== 'plant') return undefined
  return word === 'router' ? 'plunge router' : /^shel(f|ve)$/.test(word) ? 'shelving' : undefined
}
const SEATS = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
/** "2 seater sofa" is a sofa with two seats. */
const inSeats = (said: string) => said.replace(/\b([2-8])[ -]?seat(?:er|s)?\b/gi, (_, n: string) => `${SEATS[Number(n)]} seats`)

export interface Named {
  t?: Model
  /** It is what that one is called: it was not only made out from other words, or from those that it is looked for by, or taken for one sort of several. */
  sure?: boolean
  /** One that has the word in its name and is something else: a pump for an air mattress, for a mattress. Or that only goes with what is an item by itself: the alarm that has a pendant. It is among the nearest, and is not put in for what was asked. */
  not?: Model
  /** Others that could have been meant as well. */
  or: string[]
  /** The nearest there are, where nothing is called that. */
  near: string[]
}
/**
 * The thing that is meant: by its id, by its very name, by the name before what sort of one it is ("Sofa" for "Sofa, three seats"), or by
 * words. Where several are called that it is the one that is most usual in the room it is for, or out of doors, and what else there is of
 * that name is given.
 */
export function thingNamed(p: Pick<Project, 'lib' | 'premises'>, as: string, w: { r?: Room; b?: Building; out?: boolean; mine?: unknown; /** It is in the library's words already. */ ours?: boolean } = {}): Named {
  const { r, b, out, mine } = w
  const all = models(p, mine)
  const said = inSeats(as)
  const key = nameKey(said)
  // the id of one can be a word that people have for another: a router for wood, and the one that the computers are on
  const id = !key.includes(' ') && inOurWords(key) !== key ? undefined : said.trim()
  // "doormat" is a door mat, and a "dart board" a dartboard
  const run = (s: string) => nameKey(s).replaceAll(' ', '')
  const very = all.find((t) => t.id === id) ?? all.filter((t) => nameKey(t.name) === key).pop() ?? all.filter((t) => run(t.name) === run(said)).pop()
  if (very) return { t: very, sure: true, or: [], near: [] }
  const one = single(itself(said) || key)
  const asked = key.split(' ').filter((w) => !SMALL.has(w))
  // of "garden chair" it is the chair that matters: a table that has chairs is not one, though it answers to both of the words
  const what = one.split(' ').pop()!
  if (!w.ours) {
    const inRoom = r && meansIn(r.type, what, asked.length < 2)
    // a couch is a sofa, but one for massage is what is called a couch and answers to massage
    const own = asked.length > 1 && all.some((t) => ` ${nameKey(t.name)} `.includes(` ${what} `) && asked.every((q) => single(q) === what || ` ${nameKey(`${t.name} ${t.words ?? ''}`)}`.includes(` ${single(q)}`)))
    const ours = inRoom ? key.replace(new RegExp(`\\b${what}(e?s)?\\b`), inRoom) : inOurWords(key, own ? what : undefined)
    if (ours !== key) return { ...thingNamed(p, ours, { ...w, ours: true }), sure: false }
  }
  // a black office chair is an office chair, before it is any other that answers to black
  const bare = asked.filter((q) => !LOOKS.has(q)).join(' ')
  const plain = bare && bare !== asked.join(' ') ? all.filter((t) => nameKey(t.name) === bare).pop() : undefined
  if (plain) return { t: plain, sure: false, or: [], near: [] }
  const same = all.filter((t) => [run(key), run(one)].includes(run(headOf(t.name))))
  const found = findThings(all, said)
  const got = [...new Set([...same, ...found])]
  const usual = r ? forRoom(r.type, b ? isHome(p, b) : true) : out ? forRoom('outdoor', true) : []
  // what is usual there, and then others of the same sort: a glass one for dining at, before a glass one for coffee
  const sorts = new Set(all.filter((t) => usual.includes(t.id)).map((t) => headOf(t.name)))
  const here = [...usual.flatMap((id) => got.find((t) => t.id === id) ?? []), ...got.filter((t) => sorts.has(headOf(t.name)) || (out && t.group === 'Garden'))]
  // the first of that name there is, where several of the same name are called it as well
  const known = (list: Model[]) => {
    const all = list.map((t) => ({ t, i: alsoAt(t, what) })).filter((x) => x.i >= 0)
    const best = [...all].sort((x, y) => x.i - y.i)[0]?.t
    return best && all.find((x) => headOf(x.t.name) === headOf(best.name))?.t
  }
  /** One that is what was said by its last word, and answers to another of the words by where it is filed or by what else it is called. */
  const kin = (list: Model[], by: (t: Model) => string) => list.find((x) => isOne(x.name, what) && asked.some((w) => single(w) !== what && nameKey(by(x)).includes(single(w))))
  // of several toilets, the one for the disabled where that was said
  const those = asked.length > 1 ? found.filter((x) => same.includes(x)) : []
  const t =
    here.find((x) => those.includes(x)) ?? those[0] ?? here.find((x) => same.includes(x)) ?? here.find((x) => isOne(x.name, one)) ?? (one === what ? undefined : got.find((x) => isOne(x.name, one)))
    ?? here.find((x) => isOne(x.name, what)) ?? same[0]
    // a couch is a sofa where there is usually a sofa
    ?? known(here) ?? here.find((x) => itself(x.name).split(' ').some((w) => w.endsWith(what)))
    ?? got.find((x) => isOne(x.name, one)) ?? kin(got, (x) => x.group) ?? got.find((x) => isOne(x.name, what)) ?? kin(all, (x) => `${x.group} ${x.words ?? ''}`)
    ?? known(got) ?? got.find((x) => nameKey(x.words ?? '').includes(one))
  if (!t && bare && bare !== asked.join(' ')) return { ...thingNamed(p, bare, { ...w, ours: true }), sure: false }
  if (!t) return { or: [], near: [...new Set(asked.filter((w) => w.length > 2).flatMap((w) => all.filter((x) => ` ${nameKey(x.name)}`.includes(` ${single(w)}`)).slice(0, 4).map((x) => x.name)))].slice(0, 8) }
  const [is, also] = [single(itself(t.name).split(' by ')[0]), ` ${single(nameKey(t.words ?? ''))} `]
  // what a thing is comes last in what it is called: an office chair is a chair, and what is called an air mattress pump is no mattress
  const ofIt = [is, is.split(' of ')[0]].some((x) => x.endsWith(what)) || also.includes(` ${what} `) || asked.some((w) => single(w) !== what && also.includes(` ${single(w)} `))
  if (!same.includes(t) && (!ofIt || (!isOne(t.name, what) && justItem(said)))) return { not: t, or: [], near: [...new Set([t, ...got].map((x) => x.name))].slice(0, 6) }
  const sure = same.includes(t) || is === one || (single(headOf(t.name)) === what && asked.every((w) => ` ${nameKey(t.name)}`.includes(` ${w.replace(/(?<=..)e?s$/, '')}`)))
  return { t, sure, or: got.filter((x) => headOf(x.name) !== headOf(t.name) && isOne(x.name, one)).slice(0, 6).map((x) => x.name), near: [] }
}
/** What the library has to say to a name that is no type of equipment: see readPlan. */
export const onShelf = (p: Pick<Project, 'lib' | 'premises'>, mine?: unknown): OnShelf => (said) => {
  if (!shelfNow().size) return 'unknown'
  const { t, sure, not } = thingNamed(p, said, { mine })
  return t && sure ? 'named' : t || not ? 'like' : undefined
}

/** What there is that answers to some words, for `find`: each with how big it is. */
export const thingsFound = (p: Project | null, said: string, mine?: unknown): string[] =>
  findThings(models(p, mine), said)
    .slice(0, 12)
    .map(({ name, spec }) => `${name} (${m(spec.w)} wide, ${m(spec.d)} deep, ${m(spec.ht)} high${spec.elec ? ', plugs in' : ''})`)

// ───────────────────────── Its size and its colours ─────────────────────────

const DIM = { w: 'wide', d: 'deep', ht: 'high' } as const
/** The size that one is to be, as near to what was asked for as it can be had, and what to say where it is not that. `t`: nothing for equipment, which is any size. */
function sizeFor(name: string, t: Model | undefined, now: Required<Size>, want: Size): { size?: Required<Size>; why?: string } {
  const { dims, whole } = stretches(t)
  const to = { ...now }
  const not = (['w', 'd', 'ht'] as const).filter((k) => {
    if (want[k] === undefined) return false
    if (!dims.includes(k)) return Math.abs(want[k] - now[k]) > 0.02
    const [least, most] = sizeSpan(t, k)
    to[k] = Math.max(least, Math.min(most, want[k]))
    return false
  })
  // a plant is taller and broader all at once
  if (whole && t && want.ht !== undefined) Object.assign(to, { w: (t.spec.w * to.ht) / t.spec.ht, d: (t.spec.d * to.ht) / t.spec.ht })
  const changed = (['w', 'd', 'ht'] as const).some((k) => Math.abs(to[k] - now[k]) > 0.001)
  const can = dims.map((k) => DIM[k])
  return {
    ...(changed && { size: to }),
    ...(not.length && !(whole && changed) && { why: `${name} is ${m(to.w)} wide, ${m(to.d)} deep and ${m(to.ht)} high${can.length ? `: only how ${inWords(can)} it is can be changed` : ', and comes in no other size'}` }),
  }
}
/** The colours that were given, one for each part that can be coloured. A part that nothing was said of keeps the one it has. */
function tintsFor(name: string, t: Model | undefined, said: readonly string[], now?: readonly string[]): { tints?: string[]; why?: string } {
  const parts = t?.spec.tints
  if (!parts?.length) return { why: `${name} comes in the one colour` }
  const hex = said.map((x) => colour(x.replace(/^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i, '#$1$1$2$2$3$3')))
  if (!hex.some(Boolean)) return { why: `${name}: a colour is given like #8a5a3c, one for each of ${inWords(parts.map((x) => x.name.toLowerCase()))}` }
  return { tints: parts.map((x, i) => hex[i] ?? colour(now?.[i]) ?? x.tone) }
}

// ───────────────────────── What was asked for ─────────────────────────

/** What is to come out of the library when the walls are up: the things that were asked for by name, and the rooms to be furnished. */
export interface Wants {
  asked: { b: ID; l: ID; x: PlanAsset }[]
  furnish: { b: ID; l: ID; rooms: 'all' | string[] }[]
}
export interface Laid {
  /** Puts it all in, and says what went where, by its numbers. */
  put(d: Project): string[]
  /** What was not done as it was asked for. */
  look: string[]
  n: number
}

type Spot = PlanSpot & Pick<PlanAsset, 'towards'>
const whereOf = (x: Spot, more: Where): Where => ({
  ...(x.wall && { wall: back(WAYS[x.wall]) }),
  ...(x.wall && x.along !== undefined && { along: x.along }),
  ...(x.at && { at: x.at }),
  ...(x.towards && { look: WAYS[x.towards] }),
  ...(x.h !== undefined && { h: x.h }),
  ...more,
})
const KEPT = 'with the doors, and what is there already, kept clear'
/**
 * What is stood on the floor is there before what goes up to it, over it or on top of it, and what was given a place has it before what
 * goes wherever there is room. Beds and sofas come before the rest of it, and the tables for either side of a bed before a wardrobe is
 * stood there. Chairs come after the board that they look at.
 */
const turn = ({ name, spec }: Model, x: PlanAsset) =>
  spec.stands === 'top' ? 7 : spec.stands !== 'floor' ? (x.at || x.wall || /board|screen/i.test(name) ? 4 : 6) : x.at ? 0 : x.wall ? 1 : /^(CHR|OCH|STL)$/.test(spec.code) ? 5 : /^(BED|SOF)$/.test(spec.code) ? 1.5 : /^bedside/i.test(name) ? 1.7 : spec.w * spec.d < 0.4 ? 3 : 2

/** Where all that was asked for goes. The job is only looked at. `pause`: something else is let happen in between, for a whole house takes a second or two. */
export async function layOut(p: Project, { asked, furnish }: Wants, mine?: unknown, pause?: () => Promise<unknown>): Promise<Laid> {
  const copy: Project = { ...p, assets: [...p.assets], buildings: [...p.buildings] }
  const [planned, look]: [Planned[], string[]] = [[], []]
  const lost = shelfNow().size ? [] : [...new Set([...asked.map(({ x }) => x.said ?? ''), ...(furnish.length ? ['what is usual in each room'] : [])])]
  if (lost.length) return { look: [`${inWords(lost)} ${lost.length === 1 ? 'was' : 'were'} not put in: ${NO_SHELF}. Ask again when there is one.`], n: 0, put: () => [] }

  const known = asked.flatMap(({ b: bid, l: lid, x }) => {
    const b = p.buildings.find((q) => q.id === bid)
    const l = b?.levels.find((q) => q.id === lid)
    if (!b || !l) return []
    const said = x.said ?? ''
    const r = isOut(x) ? undefined : x.room ? roomNamed(l, x.room) : x.at && roomForItem(l, { x: x.at.x, y: x.at.y })
    const { t, sure, or, near } = thingNamed(p, said, { r, b, out: !r && (isOut(x) || !!x.at), mine })
    const item = t ? undefined : kindOf(said)
    if (!t) look.push(`There is nothing called "${said}" in the library, so none was put in${near.length ? `. The nearest are ${inWords(near)}` : ''}.${item ? ` As an item it is ${item}.` : ''} find { words } says what there is.`)
    else if (or.length || !sure) look.push(`"${said}" was taken to be ${t.name}${sure ? '' : ', the nearest there is: say so'}.${or.length ? ` There are also ${inWords(or)}.` : ''}`)
    return t ? [{ b, l, x, r, t }] : []
  })
  for (const [i, { b, l, x, r, t }] of known.sort((p1, p2) => turn(p1.t, p1.x) - turn(p2.t, p2.x)).entries()) {
    if (i % 8 === 7) await pause?.()
    if (x.room && !isOut(x) && !r) {
      look.push(`${t.name} was not put in: there is no room called "${x.room}" on the ${l.name} (it has ${inWords(l.rooms.map((q) => q.name)) || 'none'}).`)
      continue
    }
    const { size, why } = x.size ? sizeFor(t.name, t, t.spec, x.size) : {}
    const { tints, why: plain } = x.colours ? tintsFor(t.name, t, x.colours) : {}
    look.push(...[why, plain].filter((q): q is string => !!q).map((q) => `${q}.`))
    const where = whereOf(x, { ...(size && { size }), ...(tints && { tints }), ...(x.name && { name: x.name }) })
    const said = { ...(x.make && { make: x.make }), ...(x.model && { model: x.model }), ...(x.serial && { serial: x.serial }), ...(x.notes && { notes: x.notes }) }
    let some: Planned[]
    if (x.on) {
      // on the side of a pillar, or of something else that stands there
      const to = standPlace(copy, b, l, x, bodyFrom(t, size))
      some = typeof to === 'string' ? [] : [{ thing: t, asset: laid(t, to, where, uid()), room: r?.id ?? '' }]
      if (typeof to === 'string') look.push(`${t.name} was not put in: ${to}.`)
      else if (to.fixed) some[0].asset.fixed = to.fixed
      copy.assets.push(...some.map((q) => q.asset))
    } else if (!r) {
      some = x.at ? outside(copy, b, t, x.at, x.n, where) : []
      if (!x.at) look.push(`${t.name} was not put in: say which room it is for, or where it is outside with at: [x, y].`)
    } else {
      const d = doingIn(copy, { b, l, r })
      const stood = setDown(d, t, x.n, where).map((q) => q.a)
      some = d.s.planned
      const wall = x.wall ? ` on the ${x.wall} wall` : ''
      if (!stood.length) look.push(t.spec.code === 'CUR' && !x.at && x.along === undefined ? `${t.name} was not put in ${r.name}: there is no window${wall} with nothing at it.` : `${t.name} was not put in ${r.name}: there is no room for ${x.n > 1 ? 'any of them' : 'it'}${wall}${x.at ? ` by ${at2(x.at)}` : ''} ${KEPT}.`)
      else if (stood.length < x.n) look.push(`Only ${stood.length} of the ${x.n} of ${t.name} went in ${r.name}: there is no room for more${wall} ${KEPT}.`)
      const [one] = stood
      if (one && t.spec.stands === 'top' && one.h < 0.05) look.push(`There is nothing in ${r.name} with room on it for the ${t.name}, so it is on the floor.`)
      // where it was said has something else at it: it is as near as it could be had
      const bb = bbox(r.poly)
      const off = !one ? 0 : x.at ? Math.hypot(one.x - x.at.x, one.y - x.at.y) : x.wall && x.along !== undefined ? Math.abs((x.wall === 'top' || x.wall === 'bottom' ? one.x - bb.minX : one.y - bb.minY) - x.along) : 0
      if (off > 0.5) look.push(`${t.name} is at ${at2(one)} in ${r.name}, ${m(off)} m from where it was asked for: there was no room for it there ${KEPT}.`)
    }
    for (const q of some) Object.assign(q.asset, said)
    planned.push(...some)
  }

  let rooms = 0
  const from = planned.length
  for (const { b: bid, l: lid, rooms: which } of furnish) {
    const b = p.buildings.find((q) => q.id === bid)
    const l = b?.levels.find((q) => q.id === lid)
    if (!b || !l) continue
    const at = which === 'all' ? roomsOf(b, lid) : which.flatMap((name) => {
      const r = roomNamed(l, name)
      if (!r) look.push(`There is no room called "${name}" on the ${l.name} to furnish.`)
      return r ? [{ b, l, r }] : []
    })
    const go = furnishingBy(copy, at)
    let step = go.next()
    while (!step.done) {
      await pause?.()
      step = go.next()
    }
    const got = step.value
    copy.assets.push(...got.planned.map((q) => q.asset))
    planned.push(...got.planned)
    rooms += got.rooms
    for (const q of got.left) look.push(`There was no room in ${q.room} for ${inWords(q.what)}.`)
    const bare = which === 'all' ? [] : at.filter(({ r }) => !got.planned.some((q) => q.room === r.id) && !got.left.some((q) => q.room === r.name)).map(({ r }) => r.name)
    if (bare.length) look.push(`Nothing was put in ${inWords(bare)}: what is usual there is in already, or nothing says what the room is for. Ask for things by name, or give the room a type.`)
  }

  return {
    look,
    n: planned.length,
    put(d) {
      // what stands out of doors is in the grounds, which there may not have been
      const yard = groundsOf(copy)
      if (yard && !groundsOf(d) && planned.some((q) => q.asset.buildingId === yard.id)) d.buildings.push(structuredClone(yard))
      const made = putIn(d, planned, thingsIn(mine)).map((id) => d.assets.find((a) => a.id === id)!)
      const usual = planned.slice(from)
      return [...(from ? [`Put in: ${roomLines(d, made.slice(0, from)).join('; ')}`] : []), ...(usual.length ? [`Furnished ${rooms === 1 ? 'one room' : `${rooms} rooms`} with what is usual: ${furnishedWords(usual)}`] : [])]
    },
  }
}

/** "Lounge: Sofa, three seats SOF-001, 2 × Armchair ARM-001, 002". */
function roomLines(p: Project, list: readonly Asset[]): string[] {
  const by = new Map<string, Asset[]>()
  for (const a of list) {
    const room = roomForItem(p.buildings.find((b) => b.id === a.buildingId)?.levels.find((q) => q.id === a.levelId), a)?.name ?? 'Outside'
    by.set(room, [...(by.get(room) ?? []), a])
  }
  return [...by].map(([room, of]) => `${room}: ${lots(of).map((x) => `${lotName(x)} ${numbersOf(x.items)}`).join(', ')}`)
}

/** Out of doors it is stood just where it was said, and more of them in a row from there. */
function outside(copy: Project, b: Building, t: Model, at: Vec2, n: number, w: Where): Planned[] {
  ensureGrounds(copy)
  const angle = w.look ? turnedTo(w.look) : 0
  const by = (w.size?.w ?? t.spec.w) + 0.1
  return Array.from({ length: n }, (_, i) => {
    const q = groundsPlace(copy, toSite(b, v(at.x + Math.cos(angle) * by * i, at.y + Math.sin(angle) * by * i)), w.h ?? t.spec.h ?? 0)
    const asset = laid(t, { ...q, angle: angle + (b.rotation * Math.PI) / 180 }, w, `f${copy.assets.length}`)
    copy.assets.push(asset)
    return { thing: t, asset, room: '' }
  })
}

// ───────────────────────── One that is there already ─────────────────────────

/**
 * Where something goes that is told to move: one out of the library as it would if it were put in there now, with itself and what stands on
 * it out of the way, and equipment as standPlace has it. Told only which way to look, it is turned round where it is. In place of that, the
 * words for why it cannot.
 */
export function assetPlace(p: Project, it: Asset, b: Building, l: Level, spot: PlanSpot, towards: Side | undefined, on: readonly Asset[]): Placed | string {
  const not = new Set([it.id, ...on.map((a) => a.id)])
  if (spot.on) return standPlace(p, b, l, spot, bodyOf(p, it))
  const r = spot.room ? roomNamed(l, spot.room) : roomForItem(l, spot.at ? { x: spot.at.x, y: spot.at.y } : it)
  const to: PlanSpot = spot.room || spot.at || spot.outside ? spot : spot.wall ? { ...spot, room: r?.name } : { ...spot, at: v(it.x, it.y) }
  const job = asIs(p)
  const t = libOf(job, it.lib)
  if (!isModel(t) || !r || isOut(spot)) return standPlace(p, b, l, to, bodyOf(p, it), { turn: towards ? turnedTo(WAYS[towards]) : it.angle, not })
  const at = { b: job.buildings.find((q) => q.id === b.id)!, l: job.buildings.find((q) => q.id === b.id)!.levels.find((q) => q.id === l.id)! }
  const d = doingIn({ ...job, assets: job.assets.filter((a) => !not.has(a.id)) }, { ...at, r: at.l.rooms.find((q) => q.id === r.id)! })
  const [one] = setDown(d, t, 1, whereOf({ ...to, towards }, { size: { w: it.w, d: it.d, ht: it.ht } }))
  return one ? { buildingId: b.id, levelId: l.id, x: one.a.x, y: one.a.y, h: one.a.h, angle: one.a.angle } : `there is no room for it${spot.wall ? ` on the ${spot.wall} wall of` : ' in'} ${r.name} ${KEPT}`
}

const isSeat = (p: Project, a: Asset) => ((spec) => spec?.t === 'model' && /^(CHR|OCH|STL)$/.test(spec.code))(libOf(p, a.lib)?.spec)
/** What goes along with a thing that is moved: what stands on it, and the chairs that are up to it. */
export const goingAlong = (p: Project, a: Asset): Asset[] => [
  ...stoodOn(p, a.id),
  ...p.assets.filter((x) => x.id !== a.id && x.levelId === a.levelId && isSeat(p, x) && ((f) => under(a, v(x.x + (f.x * x.d) / 2, x.y + (f.y * x.d) / 2), 0.12))(looksAlong(x))),
]
/** And where that is then. A chair that would be in the wall, or in something else, is as near to there as there is room for it. */
export function goAlong(p: Project, was: Asset, now: Asset, on: readonly Asset[]) {
  takeAlong(p, was, now, on)
  if (was.buildingId !== now.buildingId) for (const a of [now, ...on]) codeWhereItIs(p, a)
  const b = p.buildings.find((x) => x.id === now.buildingId)
  const l = b?.levels.find((x) => x.id === now.levelId)
  for (const a of on) {
    if (!b || !l || !isSeat(p, a) || isClear(p, bodyOf(p, a), a, new Set([a.id, now.id]))) continue
    const to = assetPlace(p, a, b, l, { at: v(a.x, a.y) }, undefined, [])
    if (typeof to !== 'string') Object.assign(a, to)
  }
}

/** What is said of a thing that is on the job besides where it is: what it is now, its number, its size and its colours. The words for what came of it, and for what did not. */
export function alter(p: Project, a: Asset, told: Record<string, unknown>, mine?: unknown): { said: string[]; wrong: string[] } {
  const [said, wrong]: [string[], string[]] = [[], []]
  const type = text(told.type)
  if (type) {
    const why = retype(p, a, type, mine)
    if (why) wrong.push(why)
    else said.push(`now ${typeName(a, p)}`)
  }
  const tag = text(told.number ?? told.tag)
  if (tag) {
    const has = whoHas(p, tag, a.id)
    if (has) wrong.push(`${tag} is the number of ${has.name}, and no two have the same: it is ${a.tag ? `still ${a.tag}` : 'without one still'}`)
    else {
      a.tag = tag
      said.push(`numbered ${tag}`)
    }
  }
  const { size: want, colours } = looksSaid(told)
  const own = libOf(p, a.lib)
  const t = isModel(own) ? own : undefined
  if (want) {
    const { size, why } = sizeFor(a.name, t, a, want)
    if (why) wrong.push(why)
    if (size) {
      const l = p.buildings.find((b) => b.id === a.buildingId)?.levels.find((q) => q.id === a.levelId)
      const [was, on] = [a.ht, stoodOn(p, a.id)]
      Object.assign(a, l && resized(l, a, size), size)
      // what is on it is as high as the top of it is now
      for (const x of on) x.h += size.ht - was
      said.push(`${m(a.w)} wide, ${m(a.d)} deep and ${m(a.ht)} high`)
    }
  }
  if (colours) {
    const { tints, why } = tintsFor(a.name, t, colours, a.tints)
    if (why) wrong.push(why)
    if (tints) {
      a.tints = tints
      said.push('coloured')
    }
  }
  return { said, wrong }
}

/** One made into another, by the name of a type of equipment or of anything in the library. What was written down of it stays with it, and it is stood there as that would be. */
function retype(p: Project, a: Asset, said: string, mine?: unknown): string | undefined {
  const job = asIs(p)
  const b = job.buildings.find((x) => x.id === a.buildingId)
  const { t, sure, near } = thingNamed(job, said, { r: roomForItem(b?.levels.find((x) => x.id === a.levelId), a), b, mine })
  // a combi boiler is a boiler, and a fridge freezer is one off the shelf
  const type = ownType(said) ?? (sure ? undefined : equipmentType(said))
  if (type) return void setAssetType(p, a, type)
  if (!t) return `there is no type of equipment called "${said}", and ${shelfNow().size ? `nothing in the library is${near.length ? `: the nearest are ${inWords(near)}` : ''}` : NO_SHELF}`
  if (a.pointId || a.boardId) return 'it goes with an item that is wired: change that'
  const [was, on] = [{ ...a }, stoodOn(p, a.id)]
  const named = a.name !== typeName(a, p)
  const { lib, kind, category, plain, tints, elec, name, w, d, ht } = laid(t, a, named ? { name: a.name } : {}, a.id)
  const to = landing(job, bodyFrom(t), { buildingId: a.buildingId, levelId: a.levelId, x: a.x, y: a.y }, { turn: a.angle, not: new Set([a.id, ...on.map((x) => x.id)]) })
  for (const k of ['kind', 'plain', 'tints', 'elec', 'front'] as const) delete a[k]
  Object.assign(a, { lib, kind, category, name, w, d, ht, h: t.spec.h ?? 0, ...(plain && { plain }), ...(tints && { tints }), ...(elec && { elec }), ...(to && { x: to.x, y: to.y, h: to.h, angle: to.angle }) })
  addLib(p, t, thingsIn(mine))
  // what stood on it is on this one now, or on the floor where it has no top to it
  if (t.spec.top) for (const x of on) x.h += a.h + a.ht - was.h - was.ht
  else letDown(p, was, on)
  codeWhereItIs(p, a)
  return undefined
}

// ───────────────────────── In words ─────────────────────────

/** What stands somewhere out of the library, in a line: what there is several of together, each by its reference. One by itself with where it is, and the side of the page that it looks to. */
export function thingsLine(list: readonly Asset[], ref: (id: ID) => string): string {
  const side = (a: Asset) => ((f) => (Math.abs(f.x) > Math.abs(f.y) ? (f.x > 0 ? 'right' : 'left') : f.y > 0 ? 'bottom' : 'top'))(looksAlong(a))
  return lots(list)
    .map((x) => `${lotName(x)} ${numbersOf(x.items)} (${x.items.map((a) => ref(a.id)).join(' ')}${x.items.length === 1 ? ` ${at2(x.items[0])} looking ${side(x.items[0])}` : ''})`)
    .join('; ')
}
/** Whether it goes in with the furniture, and not in the list of what is looked after. */
export const isThing = (a: Asset): boolean => !!a.lib || !onRegister(a)
