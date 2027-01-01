// The jobs on a build, for the AI: making them, changing them and going to them, by the same code as the buttons. A job is told in scenes, and
// the AI says what each is about, in its words and by what is lit up in it. Where it is looked at from is worked out here (see views.ts). Each
// is then gone to on the screen, as whoever does the work will see it, for its picture to be taken: and that the AI gets back, to look at.

import { useAccount } from '../account/state'
import { byMe, canChange, change, closeJob, goesWith, goThrough, legFor, litFrom, mayMake, nodeOf, openJob, picturesIn } from '../features/explaining'
import { sceneNow } from '../features/spotlight'
import { add, mul } from '../geom/geom'
import { roomMiddle } from '../geom/regions'
import { readingsAt } from '../elec/readingsAt'
import { pointKind } from '../model/catalog'
import { addStep, editExplain, explainName, finishIt, isDone, light, MOST, removeExplain, stepsOf } from '../model/explain'
import { fromFace } from '../model/faces'
import { inWords, plural, today, uid } from '../model/ops'
import { addPhoto, photoOn } from '../model/photos'
import { canLight, isMarked, isStale, legBetween, litOf, nextPlace } from '../model/scenes'
import { readOnly, useStore } from '../model/store'
import type { Explain, ExplainStep, ID, Lit, Note, Project, ScenePhoto } from '../model/types'
import { getPicture, putPicture, type Picture } from '../platform/pictures'
import { useTry } from '../try/state'
import { sentLately, pictureFor } from './attach'
import { jobLine } from './describe'
import { asMade, doingOf } from './doing'
import { placesFor } from './electrics'
import { kindOf, num, placeSaid, sideOf, text } from './plan'
import { onOf, refsOf, refTo } from './refs'
import { floorOf, roomOf } from './seeing'
import { canvas, jpeg, loaded, onSheets, put, sheetsOf, type Drawn } from './sheet'
import type { Told } from './tools'
import { lookAt, sees, type Ask, type Look, type Where } from './views'
import { nameKey, onWall } from './where'

type Bag = Record<string, unknown>
const st = () => useStore.getState()
const no = (words: string): Told => ({ text: words, wrong: true })
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
const isBag = (x: unknown): x is Bag => !!x && typeof x === 'object' && !Array.isArray(x)
const listOf = (x: unknown): unknown[] => (Array.isArray(x) ? x : x === undefined || x === null || x === '' ? [] : [x])
const yes = (x: unknown): boolean => x === true || /^(true|yes)$/i.test(String(x))
/** The number of a scene, as it is said. */
const nth = (x: unknown): number | undefined => {
  const n = num(x)
  return n !== undefined && Number.isInteger(n) ? n : undefined
}
const isDay = (x: string) => /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x))

const VIEWS: Record<string, Ask['view']> = { plan: 'plan', floor: 'plan', '2d': 'plan', wall: 'wall', '3d': '3d', walk: 'walk', foot: 'walk', room: 'walk' }
/** The most scenes that are gone to for their pictures at one time. Any after that have theirs taken by whoever comes to them first. */
const SHOTS = 24
/** The most pictures that go back at once. */
const PICS = 4

// ───────────────────────── which job ─────────────────────────

const listed = (p: Project) => {
  const all = p.explains ?? []
  const some = all.filter((e) => !isDone(e)).concat(all.filter(isDone)).slice(0, 20)
  return some.length ? `There ${all.length === 1 ? 'is' : 'are'}: ${some.map((e) => jobLine(p, e)).join('; ')}${all.length > some.length ? `; and ${all.length - some.length} more` : ''}.` : 'There are no jobs on this build yet.'
}
/** The job that is meant: by its reference or by what it is called, and where nothing is said the one that is up, or the only one there is. */
export function whichJob(p: Project, said: unknown): Explain | string {
  const all = p.explains ?? []
  const words = text(said)
  if (!words) {
    const { ui } = st()
    return all.find((e) => e.id === (ui.through?.id ?? ui.explainId)) ?? (all.length === 1 ? all[0] : all.length ? `Say which job, by its reference. ${listed(p)}` : listed(p))
  }
  const id = refTo(p, words, ['job'])?.id
  const k = nameKey(words)
  const called = all.filter((e) => nameKey(explainName(e)) === k)
  const like = k ? all.filter((e) => nameKey(explainName(e)).includes(k)) : []
  return all.find((e) => e.id === id) ?? (called.length === 1 ? called[0] : like.length === 1 ? like[0] : `No one job here goes by "${words}". ${listed(p)}`)
}

// ───────────────────────── what is said of a scene ─────────────────────────

/** The storey and the room that were said. Nothing: neither was. In place of them, why they cannot be found. */
function whereSaid(p: Project, x: Bag): Where | string | undefined {
  const room = text(x.room)
  if (!room && !text(x.floor) && !text(x.building)) return undefined
  const at = floorOf(p, x)
  if (typeof at === 'string' || !room) return at
  // with no floor said it is the one that has a room of that name, the one on the screen before the others
  const levels = [at, ...(text(x.floor) ? [] : p.buildings.flatMap((b) => b.levels.map((l) => ({ b, l }))))]
  for (const { l } of levels) {
    const got = roomOf(p, l, room)
    const b = got && p.buildings.find((q) => q.levels.some((y) => y.id === got.l.id))
    if (got && b) return { b, l: got.l, r: got.r }
  }
  return `there is no room called "${room}"${text(x.floor) ? ` on ${at.l.name}` : ''} (${at.l.name} has ${inWords(at.l.rooms.map((r) => r.name)) || 'none'})`
}

/** How far out from a wall the place for something on it is, as it is where one is tapped: on the line itself it might as well be for the room on the other side. */
const OFF_WALL = 0.04

/** A spot with a letter to go by: where something is to go in, or anywhere else there is nothing to light up. */
function spotSaid(p: Project, x: Bag, home: Where | undefined): { at: NonNullable<Note['at']>; kind?: string; say?: string } | string {
  const said = whereSaid(p, { ...x, ...(text(x.floor) || !home ? {} : { floor: home.l.name, building: home.b.name }) }) ?? home
  const where = said ?? floorOf(p, {})
  if (typeof where === 'string') return where
  const { b, l, r }: Where = where
  const spot = placeSaid(x)
  const kind = kindOf(x.kind)
  // what is not in the catalogue is said in words beside the letter
  const say = [kind ? undefined : text(x.kind), text(x.say)].filter(Boolean).join(': ').slice(0, 200)
  const on = { buildingId: b.id, levelId: l.id }
  const is = { ...(kind ? { kind } : {}), ...(say ? { say } : {}) }
  if (kind) {
    // where the app itself would put one that is asked for like this: on the wall at the usual height, clear of the door
    const got = placesFor(p, b, r ? { ...l, rooms: [r, ...l.rooms.filter((q) => q !== r)] } : l, { kind, n: 1, ...spot, ...(r && !spot.outside ? { room: r.name } : {}) })
    const q = typeof got === 'string' ? undefined : got[0]
    if (!q) return typeof got === 'string' ? got : 'there is nowhere clear for it'
    const wall = pointKind(kind).mount === 'wall'
    const off = wall ? OFF_WALL : 0
    return { at: { buildingId: q.buildingId, levelId: q.levelId, x: q.x + Math.cos(q.angle) * off, y: q.y + Math.sin(q.angle) * off, ...(spot.h !== undefined || wall ? { h: q.h } : {}) }, ...is }
  }
  const h = spot.h === undefined ? {} : { h: spot.h }
  if (spot.at && !spot.wall) return { at: { ...on, x: spot.at.x, y: spot.at.y, ...h }, ...is }
  if (!r) return 'say where it is: its room, with the wall and how far along it, or at: [x, y]'
  const to = spot.wall ? onWall(r, spot) : undefined
  if (spot.wall && !to) return `${r.name} has no wall on that side`
  const q = to ? add(fromFace(to.f, to.s), mul(to.f.n, OFF_WALL)) : roomMiddle(l, r)
  return { at: { ...on, x: q.x, y: q.y, ...h }, ...is }
}

/** One thing to be lit up, put with the others. What cannot be is told of, and the rest of the scene is made without it. */
function lightSaid(p: Project, said: unknown, home: Where | undefined, lit: Lit[], tell: (words: string) => void): void {
  const x: Bag = isBag(said) ? said : { id: said }
  const id = text(x.id) ?? (isBag(said) ? undefined : text(said))
  const lost = (why: string) => tell(`${why}, so that is not lit up`)
  if (!id) {
    const got = spotSaid(p, x, home)
    if (typeof got === 'string') return lost(got)
    lit.push({ id: uid(), t: 'place', letter: nextPlace(lit), ...got })
    return
  }
  const thing = (ref: string) => {
    const got = refTo(p, ref)
    return got && { kind: got.t, on: onOf(got) }
  }
  const a = thing(id)
  if (!a) return lost(`there is nothing on the build with the reference ${id}`)
  const to = text(x.to)
  if (to) {
    const b = thing(to)
    if (!b) return lost(`there is nothing on the build with the reference ${to}`)
    const [from, end] = [nodeOf(p, a.on), nodeOf(p, b.on)]
    if (!from || !end) return lost(`a cable goes between accessories and boards, and ${from ? to : id} is neither`)
    const cables = yes(x.other) ? legBetween(p, from, end, true) : undefined
    if (yes(x.other) && !cables) tell(`there is only one way from ${id} to ${to}, and that is the one that is lit up`)
    const leg: Lit | undefined = cables ? { id: uid(), t: 'leg', a: from, b: end, cables } : legFor(p, from, end)
    if (!leg) return lost(`no cable goes between ${id} and ${to}`)
    lit.push(leg)
    return
  }
  const { on } = a
  const whole = litFrom(p, on)
  if (!canLight(on) || !whole) return lost(`${id} is a ${a.kind}, which is not something to light up`)
  const wanted = listOf(x.reading ?? x.readings)
  if (!wanted.length) return void lit.push(whole)
  if (p.shared) return lost('the readings are for the trade')
  const has = readingsAt(p, on)
  for (const w of wanted) {
    const k = nameKey(String(w))
    const got = has.find((r) => r.key === w || nameKey(r.label) === k) ?? has.find((r) => k.length > 1 && (nameKey(r.label).includes(k) || nameKey(r.say).includes(k)))
    if (got) lit.push({ id: uid(), t: 'reading', on, key: got.key, say: got.say })
    else lost(has.length ? `${id} has no reading called ${String(w)} (it has ${inWords(has.map((r) => r.label))})` : `there is no reading at ${id}`)
  }
}

/** A picture that they have sent, by its number in the last message that had any or by what it is called: kept on the device from now on, as the photo of a scene. */
async function photoSaid(said: unknown): Promise<ScenePhoto | string> {
  const all = await sentLately().catch(() => [])
  if (!all.length) return 'they have not sent any pictures lately'
  const n = nth(said) ?? nth(/(\d+)\s*$/.exec(String(said))?.[1])
  const k = nameKey(String(said))
  const called = all.flat().filter((x) => [x.label, x.name].some((q) => nameKey(q) === k))
  const got = called[0] ?? all[0].find((x) => x.n === n)
  const data = got && (await pictureFor(got.key).catch(() => undefined))
  if (!data) return `there is no picture ${String(said)} in the last message that had any (it had ${plural(all[0].length, 'picture')})`
  const photo = { id: uid(), w: got.w, h: got.h }
  await putPicture(photo.id, data)
  return photo
}

/** What is asked for of one scene, with what it was before, if it was there. */
interface Said {
  x: Bag
  was?: ExplainStep
  photos: ScenePhoto[]
  /** Something of its picture is changed, and it has to be taken again. */
  moved?: boolean
}

/** One scene as it is to be: what is lit up in it, and where it is looked at from for that to be seen. */
function sceneFor(p: Project, s: Said, panel: ExplainStep['panel'], tell: (words: string) => void): ExplainStep {
  const { x, was } = s
  const words = typeof x.words === 'string' ? x.words.trim().slice(0, MOST.words) : (was?.words ?? '')
  const view = VIEWS[text(x.view)?.toLowerCase() ?? '']
  if (text(x.view) && !view) tell(`${text(x.view)} is not one of the views: plan, wall, 3d, walk`)
  const at = whereSaid(p, x)
  if (typeof at === 'string') tell(at)
  const where = typeof at === 'string' ? undefined : at
  const asked = x.light !== undefined
  const lit: Lit[] = asked ? [] : [...(was ? litOf(was) : [])]
  if (asked) {
    for (const q of listOf(x.light).slice(0, MOST.lit)) lightSaid(p, q, where, lit, tell)
  }
  const alone = x.only === undefined ? !!was?.alone : yes(x.only)
  const placed = !!view || !!where || [x.towards, x.from, x.whole].some((q) => q !== undefined)
  const photos = [...(was?.photos ?? []), ...s.photos].slice(0, MOST.photos)
  const kept = photos.length ? { photos } : {}
  // nothing is drawn: it is the photo that is the scene
  if (p.only) {
    if (was) return { ...was, words, ...kept }
    const [own, ...more] = photos
    return { id: uid(), pic: own.id, w: own.w, h: own.h, view: 'photo', marks: [], words, ...(more.length ? { photos: more } : {}) }
  }
  s.moved = !was || asked || placed || alone !== !!was.alone
  if (was && !s.moved) return { ...was, words, ...kept }

  const ask: Ask = { view: view ?? (was && was.view !== 'photo' ? was.view : 'plan'), at: where, way: sideOf(x.towards), from: sideOf(x.from), whole: yes(x.whole) }
  // with all of it in sight from where it is looked at now, it goes on being looked at from there
  let look: Look | string = was && !placed && was.view !== 'photo' && (!asked || sees(p, was.from, lit)) ? { from: was.from } : lookAt(p, lit, ask)
  if (typeof look === 'string' && ask.view !== 'plan') {
    tell(`${look}. It is on the plan instead`)
    ask.view = 'plan'
    look = lookAt(p, lit, ask)
  }
  if (typeof look === 'string') {
    // with nothing to go by it is the storey that is on the screen
    if (lit.length || where || !words) tell(look)
    const here = floorOf(p, {})
    look = typeof here === 'string' ? {} : lookAt(p, [], { view: 'plan', at: here })
    ask.view = 'plan'
  }
  const { from, on, name, say } = typeof look === 'string' ? ({} as Look) : look
  if (say) tell(say)
  // its picture is taken again. A photo that the scene was goes with it from now on, and so does a picture that somebody has drawn on
  const old = was?.pic && (was.view === 'photo' || isMarked(was)) ? [{ id: was.pic, w: was.w, h: was.h, ...(was.marks.length ? { marks: was.marks } : {}) }] : []
  const base: Omit<ExplainStep, 'view' | 'words'> = was ?? { id: uid(), pic: '', w: 4, h: 3, marks: [], ...(panel ? { panel } : {}) }
  const { from: _from, photos: _photos, ...rest } = base
  const all = was?.view === 'photo' ? [...old, ...photos] : [...photos, ...old]
  const next: ExplainStep = { ...rest, pic: '', marks: [], view: ask.view, words, ...(from ? { from } : {}), ...(all.length ? { photos: all } : {}), shows: '' }
  const done = light(p, next, lit, alone)
  return lit.length || !on ? done : { ...done, on, ...(name ? { name } : {}) }
}

// ───────────────────────── what is said of the job ─────────────────────────

const LINES = { name: 180, who: 120, folder: 120, say: 4000 } as const
/** What it is called, and whatever else goes on its page. A customer's goes to their electrician, for whom all but the name is. Gives back what to do to the job. */
function aboutIt(p: Project, x: Bag, tell: (words: string) => void): ((e: Explain) => void)[] {
  const out: ((e: Explain) => void)[] = []
  const name = text(x.name)
  if (name) out.push((e) => void (e.name = name.slice(0, LINES.name)))
  const theirs = ['who', 'say', 'folder', 'due', 'urgent'].filter((k) => x[k] !== undefined)
  if (p.shared) {
    if (theirs.length) tell(`${inWords(theirs)}: that is not theirs to put on it. What days suit them, and anything else there is to say, goes on the form that Send opens`)
    return out
  }
  for (const k of ['who', 'say', 'folder'] as const) {
    if (typeof x[k] !== 'string') continue
    const said = x[k].trim().slice(0, LINES[k])
    out.push((e) => {
      if (said) e[k] = said
      else delete e[k]
    })
  }
  if (x.due !== undefined) {
    const due = text(x.due)
    if (due && !isDay(due)) tell(`${due} is not a date, so it is not down as wanted by then: dates are yyyy-mm-dd`)
    else
      out.push((e) => {
        if (due) e.due = due
        else delete e.due
      })
  }
  if (x.urgent !== undefined)
    out.push((e) => {
      if (yes(x.urgent)) e.urgent = true
      else delete e.urgent
    })
  return out
}

// ───────────────────────── its pictures ─────────────────────────

/** A scene that has been gone to has its picture taken by the app once the view has come to rest. */
async function taken(build: ID, id: ID, step: ID, most: number): Promise<'there' | 'late' | 'gone'> {
  for (let t = 0; t < most; t += 100) {
    await wait(100)
    const { project, ui } = st()
    const s = project?.id === build ? sceneNow(project, ui) : undefined
    if (!project || ui.through?.id !== id || s?.id !== step) return 'gone'
    if (s.pic && !isStale(s)) return 'there'
  }
  return 'late'
}
/** Each of them in turn on the screen, for as long as it takes. Gives back those that there is a picture of now. */
async function takeAll(build: ID, id: ID, steps: readonly ID[], own: boolean): Promise<{ there: ID[]; gone: boolean }> {
  const there: ID[] = []
  let late = 0
  for (const step of steps.slice(0, SHOTS)) {
    const i = st().project?.explains?.find((e) => e.id === id)?.steps.findIndex((s) => s.id === step) ?? -1
    if (i < 0) continue
    // on a copy that somebody was given, it is only whoever is changing it that leaves a picture there
    goThrough(id, i, own)
    const how = await taken(build, id, step, there.length || late ? 6000 : 12000)
    if (how === 'gone') return { there, gone: true }
    if (how === 'there') there.push(step)
    // no view is coming up at all: the app is not in front of anybody
    else if (++late > 1 && !there.length) break
  }
  return { there, gone: false }
}
async function drawn(id: ID): Promise<Drawn | undefined> {
  const data = id ? await getPicture(id).catch(() => undefined) : undefined
  const of = data ? await loaded(data).catch(() => undefined) : undefined
  return of && { of, w: of.naturalWidth, h: of.naturalHeight }
}
const ONE = 1100
/** Some of its scenes for the AI to look at: a few by themselves, and more of them on sheets with the number of each over it. */
async function picturesOf(steps: readonly { n: number; pic: ID }[]): Promise<Picture[]> {
  const all: { says: string; pic?: Drawn }[] = []
  for (const s of steps.slice(0, onSheets(PICS))) all.push({ says: `Scene ${s.n}`, pic: await drawn(s.pic) })
  if (all.length > PICS - 1) return sheetsOf(all)
  return all.flatMap(({ pic }) => {
    if (!pic) return []
    const k = Math.min(1, ONE / Math.max(pic.w, pic.h))
    const [c, x] = canvas(pic.w * k, pic.h * k)
    put(x, pic, { x: 0, y: 0, w: c.width, h: c.height })
    return [jpeg(c)]
  })
}

// ───────────────────────── making and changing ─────────────────────────

/** The scenes of a job as they are to be, and what there is to say of it. Nothing is changed by it yet. */
interface Plan {
  steps: ExplainStep[]
  /** Those that there is to be a new picture of. */
  fresh: ID[]
  made: number
  changed: number
  gone: number
  photos: { step: ID; photo: ScenePhoto }[]
  bad: string[]
}

/** The photos that were said to go with each of the scenes, or why one of them cannot. They are waited for before anything else, for the rest of it to be done at one go. */
async function photosFor(scenes: readonly Bag[]): Promise<(ScenePhoto | string)[][]> {
  const out: (ScenePhoto | string)[][] = []
  for (const x of scenes) out.push(await Promise.all(listOf(x.photos).slice(0, MOST.photos).map(photoSaid)))
  return out
}

function planned(p: Project, job: Explain | undefined, scenes: readonly Bag[], sent: readonly (ScenePhoto | string)[][]): Plan {
  const bad: string[] = []
  const had = job?.steps ?? []
  const all: (Said & { label: string })[] = []
  let made = 0
  scenes.forEach((x, at) => {
    const n = job ? nth(x.n) : undefined
    const was = n === undefined ? undefined : had[n - 1]
    if (n !== undefined && !was) return void bad.push(`There is no scene ${n}: it has ${had.length}. Leave n out for a new one.`)
    const label = was ? `Scene ${n}` : `New scene ${++made}`
    const photos: ScenePhoto[] = []
    for (const got of sent[at] ?? []) {
      if (typeof got === 'string') bad.push(`${label}: ${got}.`)
      else photos.push(got)
    }
    if (p.only && !was && !photos.length && !yes(x.delete)) return void bad.push(`${label}: nothing is drawn on this build, so a scene is a photo that they have sent: say which with photos.`)
    all.push({ x, was, photos, label })
  })
  const steps = [...had]
  const fresh: ID[] = []
  const pinned: Plan['photos'] = []
  const count = { made: 0, changed: 0, gone: 0 }
  /** What was put in after a scene, so that two that are to go after the same one are in the order they were said in. */
  const behind = new Map<number, ID>()
  const moves: { id: ID; to: number }[] = []
  for (const s of all) {
    const tell = (words: string) => void bad.push(`${s.label}: ${words}.`)
    const i = s.was ? steps.findIndex((q) => q.id === s.was!.id) : -1
    if (s.was && yes(s.x.delete)) {
      if (i >= 0) steps.splice(i, 1)
      count.gone++
      continue
    }
    const after = s.was ? undefined : nth(s.x.after)
    const before = behind.get(after ?? -1) ?? (after === undefined ? steps.at(-1)?.id : had[after - 1]?.id)
    const near = steps.find((q) => q.id === before)
    const next = sceneFor(p, s, near?.panel, tell)
    if (s.was) {
      steps[i] = next
      count.changed++
    } else {
      steps.splice(before === undefined ? (after === 0 ? 0 : steps.length) : steps.findIndex((q) => q.id === before) + 1, 0, next)
      if (after !== undefined) behind.set(after, next.id)
      count.made++
    }
    if (s.moved) fresh.push(next.id)
    for (const photo of s.photos) pinned.push({ step: next.id, photo })
    const to = nth(s.x.to)
    if (to !== undefined && (s.was || after === undefined)) moves.push({ id: next.id, to })
  }
  for (const { id, to } of moves) {
    const i = steps.findIndex((q) => q.id === id)
    const [s] = i < 0 ? [] : steps.splice(i, 1)
    if (s) steps.splice(Math.max(0, Math.min(steps.length, to - 1)), 0, s)
  }
  return { steps: steps.slice(0, MOST.scenes), fresh, ...count, photos: pinned, bad }
}

/** One that there is no way to put anything in, or to change, in words that can be said to them. */
const notTheirs = (p: Project): string =>
  p.shared
    ? 'NOT done: that job is not theirs to change. It came from their electrician, or they have sent it already. They can show a new one, or ask for a change to what they sent from Requests on their page.'
    : 'NOT done: this build can be looked at but not changed here, so no job can be put on it.'

async function make(x: Bag, was: Project, had: Explain | undefined): Promise<Told> {
  const scenes = listOf(x.scenes ?? (had ? undefined : x.scene)).filter(isBag)
  if (!had && !scenes.length) return no('Nothing was made: a job has at least one scene. Give scenes, each with its words and what is lit up in it.')
  const sent = await photosFor(scenes)
  // the picture of a scene that was up is still being put by, and would go in place of the one that is about to be taken
  await picturesIn()
  // it is the build as it is by now that is changed
  const p = st().project
  const job = had && p?.explains?.find((e) => e.id === had.id)
  if (p?.id !== was.id || (had && !job)) return no('NOT done: the build was closed, or the job was deleted, while this was being got ready.')
  const plan = planned(p, job, scenes, sent)
  const tell = (words: string) => void plan.bad.push(`${words.charAt(0).toUpperCase()}${words.slice(1)}.`)
  const about = aboutIt(p, x, tell)
  if (!plan.made && !plan.changed && !plan.gone && !about.length) return no(['Nothing was done.', ...plan.bad].join('\n'))
  if (!job && !plan.steps.length) return no(['Nothing was made.', ...plan.bad].join('\n'))
  const id = job?.id ?? uid()
  const own = !!p.shared
  // whichever scene of it is up is still up afterwards, wherever it is in the order by then
  const up = st().ui.through?.id === id ? sceneNow(p, st().ui)?.id : undefined
  change((d) => {
    if (!job) for (const s of plan.steps) addStep(d, id, s, { by: byMe(), own })
    else editExplain(d, id, (e) => void (e.steps = plan.steps))
    editExplain(d, id, (e) => {
      for (const fn of about) fn(e)
    })
    const e = d.explains?.find((q) => q.id === id)
    if (e && !job) goesWith(d, e)
    if (e && !e.steps.length) removeExplain(d, id)
    // an electrician's photos are on the build as well, each on what its scene is about
    if (!own) for (const { step, photo } of plan.photos) addPhoto(d, { ...photo, on: photoOn(d, plan.steps.find((s) => s.id === step) ?? {}) })
  })
  const now = st().project
  const e = now?.explains?.find((q) => q.id === id)
  const [{ ui }, i] = [st(), e && up ? e.steps.findIndex((s) => s.id === up) : -1]
  if (ui.through && i >= 0 && i !== ui.through.i) st().setUi({ through: { ...ui.through, i } })
  if (!now || !e) return { text: 'That was the last scene in it, so the job has gone. They can bring it back with Undo.', did: 'Deleted the job', changed: true }

  const ref = refsOf(now)('job', id)
  const called = `“${explainName(e)}”`
  const said = [
    plan.made && job ? `${plural(plan.made, 'scene')} added` : '',
    plan.changed ? `${plural(plan.changed, 'scene')} changed` : '',
    plan.gone ? `${plural(plan.gone, 'scene')} taken out` : '',
  ].filter(Boolean)
  const did = job ? `Changed the job ${called}${said.length ? `: ${said.join(', ')}` : ''}` : `Made the job ${called}, ${stepsOf(e)}`
  const first = job ? `Done: ${ref} ${said.join(', ') || 'changed'}. It has ${stepsOf(e)} now.` : `Made: ${ref} ${called}, ${stepsOf(e)}. It is on the Jobs page of this build.`
  // nothing of what is on the drawing is any different: there is nothing to be looked at again
  if (!plan.fresh.length || now.only || useTry.getState().busy) return { text: [first, ...plan.bad, sending(own)].filter(Boolean).join('\n'), did, changed: true, made: asMade(id) }

  const { there, gone } = await takeAll(now.id, id, plan.fresh, own)
  const after = st().project
  const last = after?.id === now.id ? after.explains?.find((q) => q.id === id) : undefined
  const shown = (last?.steps ?? []).flatMap((s, i) => (there.includes(s.id) ? [{ n: i + 1, pic: s.pic }] : []))
  const pics = await picturesOf(shown).catch((err) => {
    console.warn('The scenes could not be looked at:', err)
    return []
  })
  // and it is left at the first of what was made, for them to go through
  const at = last?.steps.findIndex((s) => s.id === plan.fresh[0]) ?? -1
  if (!gone && at >= 0 && st().ui.through?.id === id) goThrough(id, at, false)
  const without = plan.fresh.length - there.length
  return {
    text: [
      first,
      ...plan.bad,
      gone ? 'They have gone somewhere else on the screen since.' : `It is on their screen, at scene ${at + 1}, for them to go through with Next and Back.`,
      pics.length ? `${shown.length > PICS - 1 ? 'The sheets show' : 'The pictures are'} ${shown.length === 1 ? 'scene' : 'scenes'} ${inWords(shown.slice(0, onSheets(PICS)).map((s) => String(s.n)))}: look whether each shows what its words are about, large enough to follow, and put right any that does not.` : '',
      without > 0 ? `${plural(without, 'scene')} ${without === 1 ? 'has' : 'have'} no picture yet: ${without === 1 ? 'its' : 'theirs'} is taken the first time somebody goes to it.` : '',
      sending(own),
    ]
      .filter(Boolean)
      .join('\n'),
    ...(pics.length ? { pics } : {}),
    did,
    changed: true,
    made: asMade(id),
  }
}
const sending = (own: boolean): string => (own ? 'Their electrician has not seen any of it: it goes when they press Send on it.' : '')

// ───────────────────────── looking, going, and being done with ─────────────────────────

/** Some of it to look at, from the pictures that are kept of it: nothing on the screen is moved for that. */
async function lookOver(x: Bag, p: Project, e: Explain): Promise<Told> {
  const n = nth(x.scene)
  const ref = refsOf(p)('job', e.id)
  if (n !== undefined) {
    const s = e.steps[n - 1]
    if (!s) return no(`There is no scene ${n}: it has ${e.steps.length}.`)
    const ids = [s.pic, ...(s.photos ?? []).map((q) => q.id)].filter(Boolean).slice(0, PICS)
    const pics: Picture[] = []
    for (const id of ids) pics.push(...(await picturesOf([{ n, pic: id }])))
    if (!pics.length) return { text: `There is no picture of scene ${n} yet. do: "go" takes them to it, and its picture is taken then.` }
    return { text: `Scene ${n} of ${ref}${s.photos?.length ? `: ${s.pic ? 'the drawing first, then the photos' : 'the photos'} that go with it${s.photos.length > PICS - 1 ? ', the first of them' : ''}` : ''}.${isStale(s) && s.pic ? ' It has been changed since this was taken.' : ''}`, pics }
  }
  const has = e.steps.flatMap((s, i) => (s.pic ? [{ n: i + 1, pic: s.pic }] : []))
  if (!has.length) return { text: `There are no pictures of ${ref} yet: each is taken the first time somebody goes to its scene. Go by its words (read_build { part: "jobs", id: "${ref}" }).` }
  const pics = await picturesOf(has)
  const none = e.steps.length - has.length
  return { text: [`${ref} ${stepsOf(e)}.`, none ? `${plural(none, 'scene')} ${none === 1 ? 'has' : 'have'} no picture yet.` : '', has.length > onSheets(PICS) ? `These are the first ${onSheets(PICS)}: say which scene for one of the others.` : ''].filter(Boolean).join(' '), pics }
}

function goTo(x: Bag, e: Explain): Told {
  const n = nth(x.scene)
  if (n !== undefined && !e.steps[n - 1]) return no(`There is no scene ${n}: it has ${e.steps.length}.`)
  const i = openJob(e.id, n === undefined ? undefined : n - 1)
  return { text: `They are at scene ${i + 1} of ${e.steps.length} of “${explainName(e)}” on their screen now, and go through it with Next and Back.` }
}

/** It has been done, or not after all: one scene of it, or the whole. */
function ticked(x: Bag, p: Project, e: Explain, done: boolean): Told {
  if (p.shared) return no('Whoever does the work says when it is done: it is not for them to tick off.')
  if (readOnly(st())) return no(notTheirs(p))
  const n = nth(x.scene)
  if (n !== undefined && !e.steps[n - 1]) return no(`There is no scene ${n}: it has ${e.steps.length}.`)
  change((d) =>
    editExplain(d, e.id, (q) => {
      if (n === undefined) return finishIt(q, done)
      const s = q.steps[n - 1]
      if (done) s.done = today()
      else delete s.done
    }),
  )
  const what = n === undefined ? `“${explainName(e)}”` : `Scene ${n} of “${explainName(e)}”`
  const told = e.ask && done && n === undefined ? ' The customer who asked for it is told.' : ''
  return { text: `${what} is down as ${done ? 'done' : 'not done'}.${told}`, did: `${what}: ${done ? 'done' : 'not done'}`, changed: true }
}

function dropIt(x: Bag, p: Project, e: Explain): Told {
  if (!canChange(p, readOnly(st()), e)) return no(notTheirs(p))
  const n = nth(x.scene)
  if (n !== undefined && !e.steps[n - 1]) return no(`There is no scene ${n}: it has ${e.steps.length}.`)
  const whole = n === undefined || e.steps.length === 1
  const { ui, setUi } = st()
  // it is put down first, for nothing of it to be left up
  if (ui.through?.id === e.id) closeJob()
  if (ui.explainId === e.id && whole) setUi({ explainId: undefined })
  change((d) => {
    if (whole) return removeExplain(d, e.id)
    editExplain(d, e.id, (q) => void q.steps.splice(n - 1, 1))
  })
  const did = whole ? `Deleted the job “${explainName(e)}”` : `Took scene ${n} out of “${explainName(e)}”`
  return { text: `${did}. They can bring it back with Undo.`, did, changed: true }
}

/** The jobs on the build that is open: one made, changed, looked over, gone to, or done with. */
export async function jobs(x: Bag, p: Project): Promise<Told> {
  const how = doingOf(x)
  if (!how) return no('do is one of new, change, look, go, done, undone, delete. What there is on the build, and what is in each, is in read_build { part: "jobs" }.')
  const ro = readOnly(st())
  if (how === 'new') return mayMake(p, ro, useAccount.getState().me?.role) ? make(x, p, undefined) : no(notTheirs(p))
  const e = whichJob(p, x.id)
  if (typeof e === 'string') return no(e)
  if (how === 'change') return canChange(p, ro, e) ? make(x, p, e) : no(notTheirs(p))
  if (how === 'look') return lookOver(x, p, e)
  if (how === 'go') return goTo(x, e)
  return how === 'delete' ? dropIt(x, p, e) : ticked(x, p, e, how === 'done')
}
