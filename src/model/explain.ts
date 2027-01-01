// The jobs on a build. Each is told in scenes, one after another: the drawing as it is looked at, in whichever view suits, with
// what is meant lit up on it, and in words what needs doing there. Whoever is to do the work is taken from one to the next.
// (In what is kept they are still called what they were to begin with: a job explained step by step.)

import { kindName } from './catalog'
import { openingWord } from './inwall'
import { nowIso, today, uid } from './ops'
import { hasPlaces } from './quotefor'
import { firstOn, inShort, litCalled, litOf, nextPlace } from './scenes'
import type { About, Explain, ExplainStep, ID, JobToDo, Lit, Looked, Mark, NodeRef, Note, PanelAt, PanelPlaces, Project, ScenePhoto } from './types'

/** What most often needs doing to a thing, to begin the words with. */
export const DOINGS = ['Replace', 'Move', 'Add', 'Remove', 'Repair', 'Check'] as const

export const VIEW: Record<ExplainStep['view'], string> = { plan: 'Plan', wall: 'Wall', '3d': '3D', walk: 'Walk', photo: 'Photo' }

/** How big a ring is to begin with, as a part of the width of the picture: much the same on the screen whatever shape that is. */
export const ringSize = (w: number, h: number): number => Math.min(0.2, (Math.min(w, h) * 0.12) / w)

/** Taller than this for its width, or wider, and there is more round what is meant than there is of it. */
const TALL = 1.2
const WIDE = 1.75
/**
 * How much of a view goes in the picture: the whole of it, but for what is far above and below on a phone held upright, or far
 * out to the sides on a wide screen. What was tapped is kept in the middle as far as can be, and all of `keep` stays in it: the
 * whole length of a cable, say. In parts of the view, as `at` is.
 */
export function partOf(w: number, h: number, at?: { x: number; y: number }, keep?: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
  const wide = Math.min(1, (h * WIDE) / w)
  const high = Math.min(1, w / TALL / h)
  /** Along one side: where it begins, and how long it is. */
  const side = (long: number, mid: number, k0?: number, k1?: number): [number, number] => {
    if (long >= 1) return [0, 1]
    let [a, b] = [mid - long / 2, mid + long / 2]
    if (k0 !== undefined && k1 !== undefined) {
      const need = [Math.max(0, k0 - 0.04), Math.min(1, k1 + 0.04)]
      if (need[1] - need[0] >= long) [a, b] = need
      else if (a > need[0]) [a, b] = [need[0], need[0] + long]
      else if (b < need[1]) [a, b] = [need[1] - long, need[1]]
    }
    const kept = Math.min(1, b - a)
    return [Math.max(0, Math.min(1 - kept, a)), kept]
  }
  const [x, pw] = side(wide, at?.x ?? 0.5, keep?.x, keep && keep.x + keep.w)
  const [y, ph] = side(high, at?.y ?? 0.5, keep?.y, keep && keep.y + keep.h)
  return { x, y, w: pw, h: ph }
}

export const stepsOf = (e: { steps: readonly unknown[] }): string => `${e.steps.length} scene${e.steps.length === 1 ? '' : 's'}`

/** What a scene is about, or failing that what it shows. What a customer has only said in words shows nothing until somebody has been to look. */
export const stepName = (s: Pick<ExplainStep, 'name' | 'view'> & Partial<Pick<ExplainStep, 'pic' | 'lit' | 'from' | 'words'>>): string =>
  s.name?.trim() || (s.view === 'photo' ? 'Photo' : s.pic === '' && !s.lit?.length && !s.from && s.words?.trim() ? 'In words' : s.view === 'plan' ? 'On the plan' : s.view === 'wall' ? 'On the wall' : s.view === 'walk' ? 'On foot' : 'In 3D')

/** What is pointed out in it over and above what it is called after. */
export const alsoShown = (p: Project | null | undefined, s: ExplainStep): Lit[] => {
  const named = new Set([stepName(s), ...stepName(s).split(' · ')])
  return litOf(s).filter((x) => !named.has(litCalled(p, x)))
}

/** What it is called until it has been given a name: what it begins by saying. */
export function explainName(e: { name?: string; steps?: readonly { name?: string; words?: string }[] }): string {
  if (e.name?.trim()) return e.name.trim()
  const first = e.steps?.find((s) => s.words?.trim()) ?? e.steps?.[0]
  const said = first?.words?.trim().split(/\n|(?<=[.!?])\s/)[0]
  const words = said || (first?.name ? `Work to ${first.name}` : 'Work to be done')
  return words.length > 70 ? `${words.slice(0, 67).trimEnd()}…` : words.replace(/[.,;:]$/, '')
}

const WRONG =
  /\b(?:fail(?:ed|s|ing|ure)?|broken?|fault(?:y|s)?|dead|blown|blew|tripp?(?:s|ed|ing)?|flicker(?:s|ed|ing)?|buzz(?:es|ed|ing)?|spark(?:s|ed|ing)?|burn(?:s|t|ed|ing)?|scorched|smell(?:s|ing)?|crack(?:s|ed)?|damaged?|leak(?:s|ed|ing)?|loose|overheat(?:s|ed|ing)?|no power|repair(?:s|ed|ing)?|(?:gone|goes|going|went|keeps) (?:off|out|wrong|dead))\b|(?:\bnot|n['’]?t|\bnever|\bstopped) (?:\w+ ){0,2}(?:work|turn|switch|com|light|charg|heat|open|clos)(?:e|s|ed|ing)?\b/i
/** Whether what has been said in it sounds like something gone wrong, rather than something they would like. Only a guess: whoever sends it can say otherwise. */
export const soundsWrong = (e: { name?: string; steps?: readonly { words?: string }[] }): boolean => WRONG.test([e.name, ...(e.steps ?? []).map((s) => s.words)].filter(Boolean).join('\n'))

const find = (p: Pick<Project, 'explains'>, id: ID) => p.explains?.find((e) => e.id === id)

/** Every picture of it: what each scene looks like, and the photos that go with them. */
export const picturesOf = (e: Pick<Explain, 'steps'>): ID[] => [...new Set(e.steps.flatMap((s) => [s.pic, ...(s.photos ?? []).map((x) => x.id)]).filter(Boolean))]

/** What is pointed out in a scene, changed: with what it is called, and is about, for whoever has only its words and its picture. */
export function light(p: Project, s: ExplainStep, lit: Lit[], alone = s.alone): ExplainStep {
  const { name: _name, on: _on, at: _at, alone: _alone, ...rest } = s
  const named = lit.map((x) => (x.t === 'place' ? x : { ...x, name: (x.t === 'reading' ? litCalled(p, { ...x, say: '' }) : litCalled(p, x)).slice(0, 200) }))
  const about = firstOn(named)
  const called = [...new Set(named.map((x) => litCalled(p, x)))].join(' · ')
  return { ...rest, lit: named, ...(alone && named.length ? { alone: true } : {}), ...(called ? { name: called.length > 190 ? `${called.slice(0, 189)}…` : called } : {}), ...(about?.on ? { on: about.on } : {}), ...(about?.at ? { at: about.at } : {}) }
}

/** Put a step in: after those that are there, or before the one that is `at` a place among them. What it belongs to is begun with its first. */
export function addStep(p: Project, id: ID, s: ExplainStep, o: { at?: number; by?: string; own?: boolean } = {}): void {
  let e = find(p, id)
  if (!e) {
    e = { id, name: '', ...(o.by ? { by: o.by } : {}), created: nowIso(), steps: [], ...(o.own ? { own: true } : {}) }
    p.explains = [e, ...(p.explains ?? [])]
  }
  e.steps.splice(o.at === undefined ? e.steps.length : Math.max(0, Math.min(e.steps.length, o.at)), 0, s)
  e.updated = nowIso()
}

export function editStep(p: Project, id: ID, step: ID, fn: (s: ExplainStep) => ExplainStep): void {
  const e = find(p, id)
  if (!e) return
  e.steps = e.steps.map((s) => (s.id === step ? fn(s) : s))
  e.updated = nowIso()
}

/** A step put another way: what is pointed out on it, what it is, and what needs doing. */
export function sayIt(s: ExplainStep, x: Pick<ExplainStep, 'marks' | 'words' | 'name'>): ExplainStep {
  const { name: _, ...rest } = s
  return { ...rest, marks: x.marks, words: x.words, ...(x.name ? { name: x.name } : {}) }
}

/** With its last step gone there is nothing left of it. */
export function removeStep(p: Project, id: ID, step: ID): void {
  const e = find(p, id)
  if (!e) return
  e.steps = e.steps.filter((x) => x.id !== step)
  e.updated = nowIso()
  if (!e.steps.length) removeExplain(p, id)
}

/** `by`: how many places later it is to come, or earlier. */
export function shiftStep(p: Project, id: ID, step: ID, by: number): void {
  const e = find(p, id)
  const i = e?.steps.findIndex((x) => x.id === step) ?? -1
  const to = i + by
  if (!e || i < 0 || to < 0 || to >= e.steps.length) return
  const [s] = e.steps.splice(i, 1)
  e.steps.splice(to, 0, s)
  e.updated = nowIso()
}

export function editExplain(p: Project, id: ID, fn: (e: Explain) => void): void {
  const e = find(p, id)
  if (!e) return
  fn(e)
  e.updated = nowIso()
}

export function removeExplain(p: Project, id: ID): void {
  const left = p.explains?.filter((e) => e.id !== id)
  if (left?.length) p.explains = left
  else delete p.explains
}

/** The letter that the next place marked on a picture goes by. */
export const nextLetter = (marks: readonly Mark[]): string => {
  const had = new Set(marks.flatMap((m) => (m.t === 'pin' ? [m.name] : [])))
  return [...'ABCDEFGHJKLMNPQRSTUVWXYZ'].find((c) => !had.has(c)) ?? '•'
}

/** Every scene of it has been ticked, or it has been closed whatever was ticked. */
export const isDone = (e: Pick<Explain, 'steps' | 'closed'>): boolean => !!e.closed || (e.steps.length > 0 && e.steps.every((s) => s.done))

/** All of it is done, whatever has been ticked; and taken back, none of it is. */
export function finishIt(e: Explain, done: boolean): void {
  if (done) return void (e.closed = today())
  delete e.closed
  if (e.steps.every((s) => s.done)) for (const s of e.steps) delete s.done
}

/** The names of whoever is to do it, however they were put: "Sam and Jo", or with a comma. The account reads them the same way, to find them in Certiphase. */
const namesIn = (who: string | undefined): string[] => (who ?? '').split(/\s*(?:[,;/&+]|\band\b)\s*/i).filter(Boolean)
const plainly = (x: string): string => x.trim().replace(/\s+/g, ' ').toLowerCase()
const firstOf = (x: string): string => plainly(x).split(' ')[0]
/** Whether this is somebody by the whole of their name, or by the first of it where nobody else on the list has the same. */
const isThem = (said: string, name: string, all: readonly string[]): boolean => plainly(said) === plainly(name) || (plainly(said) === firstOf(name) && all.filter((x) => firstOf(x) === firstOf(name)).length === 1)
/** Whether they are one of those who are to do it. `all`: everybody that it could be given to. */
export const isOnIt = (who: string | undefined, name: string, all: readonly string[]): boolean => namesIn(who).some((x) => isThem(x, name, all))
/** With them put on it, or taken off where they were on it. */
export function putOnIt(who: string | undefined, name: string, all: readonly string[]): string | undefined {
  const had = namesIn(who)
  return (isOnIt(who, name, all) ? had.filter((x) => !isThem(x, name, all)) : [...had, name]).join(', ') || undefined
}

/** How many of the jobs on a build there is still something to do of. */
export const jobsToDo = (p: Pick<Project, 'explains'>): number => (p.explains ?? []).filter((e) => !isDone(e)).length
/** The same ones, as they stand in the lists of all the builds there are: what each is called, for when and for whom. */
export const jobLines = (p: Pick<Project, 'explains'>): JobToDo[] =>
  (p.explains ?? []).flatMap((e) => (isDone(e) ? [] : [{ id: e.id, name: explainName(e).slice(0, 120), ...(e.due ? { due: e.due } : {}), ...(e.urgent ? { urgent: true as const } : {}), ...(e.who ? { who: e.who.slice(0, 80) } : {}) }])).slice(0, 200)

/** Nothing has been said in it, lit up or added: one that was begun by a slip of the finger. */
export const isBare = (e: Pick<Explain, 'name' | 'steps'>): boolean => !e.name.trim() && e.steps.every((s) => !s.words.trim() && !s.lit?.length && !s.photos?.length && !s.marks.length && s.view !== 'photo' && !(s.on && !s.lit))

/** The folders that the jobs on a build are in, by name. */
export const foldersOf = (p: Pick<Project, 'explains'>): string[] => [...new Set((p.explains ?? []).flatMap((e) => e.folder?.trim() || []))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }))
/** A folder called something else, or with no name emptied: the jobs in it stay. */
export function renameFolder(p: Project, from: string, to: string): void {
  for (const e of p.explains ?? []) {
    if (e.folder?.trim() !== from) continue
    if (to.trim()) e.folder = to.trim()
    else delete e.folder
  }
}

// ───────────────────────── one that has come from somebody else ─────────────────────────

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const part = (x: unknown): x is number => num(x) && x >= -0.5 && x <= 1.5
const str = (x: unknown, most: number): string => (typeof x === 'string' ? x.slice(0, most) : '')
const name = (x: unknown): x is ID => typeof x === 'string' && /^[\w-]{1,60}$/.test(x)
const VIEWS = new Set<string>(Object.keys(VIEW))
const ABOUT = new Set<string>(['job', 'building', 'level', 'room', 'wall', 'opening', 'roof', 'roofwin', 'stair', 'board', 'circuit', 'point', 'cable', 'asset', 'road', 'ground'])

function readMark(x: unknown): Mark | undefined {
  const m = x as { t?: unknown; x?: unknown; y?: unknown; r?: unknown; x2?: unknown; y2?: unknown; pts?: unknown; name?: unknown } | null
  if (m?.t === 'ring' && part(m.x) && part(m.y) && num(m.r) && m.r > 0 && m.r <= 1) return { t: 'ring', x: m.x, y: m.y, r: m.r }
  if (m?.t === 'arrow' && part(m.x) && part(m.y) && part(m.x2) && part(m.y2)) return { t: 'arrow', x: m.x, y: m.y, x2: m.x2, y2: m.y2 }
  if (m?.t === 'pin' && part(m.x) && part(m.y)) return { t: 'pin', x: m.x, y: m.y, name: str(m.name, 3) || 'A' }
  if (m?.t === 'line' && Array.isArray(m.pts) && m.pts.length >= 4 && m.pts.length % 2 === 0 && m.pts.length <= 1200 && m.pts.every(part)) return { t: 'line', pts: m.pts as number[] }
  return undefined
}

function readAbout(x: unknown): About | undefined {
  const a = x as { t?: unknown; id?: unknown; side?: unknown; part?: unknown } | null
  if (!a || typeof a.t !== 'string' || !ABOUT.has(a.t) || (a.t !== 'job' && !name(a.id))) return undefined
  return { t: a.t as About['t'], ...(name(a.id) ? { id: a.id } : {}), ...(a.side === 'wall' || a.side === 'floor' || a.side === 'ceiling' ? { side: a.side } : {}), ...(num(a.part) ? { part: a.part } : {}) }
}

function readAt(x: unknown): Note['at'] | undefined {
  const a = x as { buildingId?: unknown; levelId?: unknown; x?: unknown; y?: unknown; h?: unknown } | null
  return a && name(a.buildingId) && name(a.levelId) && num(a.x) && num(a.y) ? { buildingId: a.buildingId, levelId: a.levelId, x: a.x, y: a.y, ...(num(a.h) ? { h: a.h } : {}) } : undefined
}

/** As many scenes as anybody will ever want, and short of what would stop the app. */
export const MOST = { scenes: 1000, marks: 200, lit: 200, photos: 40, words: 8000 }

const readNode = (x: unknown): NodeRef | undefined => {
  const n = x as { t?: unknown; id?: unknown } | null
  return n && (n.t === 'b' || n.t === 'p') && name(n.id) ? { t: n.t, id: n.id } : undefined
}
function readLit(x: unknown): Lit | undefined {
  const l = x as Record<string, unknown> | null
  if (!l || !name(l.id)) return undefined
  const called = typeof l.name === 'string' && l.name ? { name: str(l.name, 200) } : {}
  const on = readAbout(l.on)
  if (l.t === 'thing') return on && { id: l.id, t: 'thing', on, ...called }
  if (l.t === 'reading') return on && typeof l.say === 'string' && l.say ? { id: l.id, t: 'reading', on, ...(typeof l.key === 'string' && l.key ? { key: str(l.key, 40) } : {}), say: str(l.say, 200), ...called } : undefined
  if (l.t === 'leg') {
    const [a, b] = [readNode(l.a), readNode(l.b)]
    return a && b && Array.isArray(l.cables) ? { id: l.id, t: 'leg', a, b, cables: l.cables.filter(name).slice(0, 400), ...called } : undefined
  }
  if (l.t === 'place') {
    const at = readAt(l.at)
    return at && { id: l.id, t: 'place', at, letter: str(l.letter, 3) || 'A', ...(typeof l.kind === 'string' && l.kind ? { kind: str(l.kind, 60) } : {}), ...(typeof l.say === 'string' && l.say ? { say: str(l.say, 200) } : {}) }
  }
  return undefined
}
const share = (x: unknown): x is number => num(x) && x >= 0 && x <= 1
const readPanel = (x: unknown): PanelAt | undefined => {
  const a = x as Record<string, unknown> | null
  return a && share(a.x) && share(a.y) && share(a.w) && share(a.h) && a.w > 0 && a.h > 0 ? { x: a.x, y: a.y, w: a.w, h: a.h } : undefined
}
function readPanels(x: unknown): PanelPlaces | undefined {
  const a = x as Record<string, unknown> | null
  const [wide, narrow] = [readPanel(a?.wide), readPanel(a?.narrow)]
  return wide || narrow ? { ...(wide ? { wide } : {}), ...(narrow ? { narrow } : {}) } : undefined
}
const readPhoto = (x: unknown): ScenePhoto | undefined => {
  const a = x as Record<string, unknown> | null
  if (!a || !name(a.id) || !num(a.w) || !num(a.h) || a.w <= 0 || a.h <= 0) return undefined
  const marks = marksIn(a.marks)
  return { id: a.id, w: a.w, h: a.h, ...(marks.length ? { marks } : {}) }
}

const three = (x: unknown): x is [number, number, number] => Array.isArray(x) && x.length === 3 && x.every(num)
/** How many metres of it there were to be seen. */
const size = (l: Record<string, unknown>) => ({ ...(num(l.w) && l.w > 0 ? { w: l.w } : {}), ...(num(l.h) && l.h > 0 ? { h: l.h } : {}) })
function readLooked(x: unknown): Looked | undefined {
  const l = x as Record<string, unknown> | null
  if (!l) return undefined
  if (l.mode === '2d' && name(l.buildingId) && name(l.levelId) && num(l.x) && num(l.y) && num(l.w) && l.w > 0) return { mode: '2d', buildingId: l.buildingId, levelId: l.levelId, x: l.x, y: l.y, w: l.w, ...size(l), ...(l.face === 'ceiling' || l.face === 'floor' ? { face: l.face } : {}) }
  const wall = l.mode === 'wall' ? (l.wall as { a?: { x?: unknown; y?: unknown }; b?: { x?: unknown; y?: unknown }; roomId?: unknown; side?: unknown; out?: unknown } | null) : undefined
  if (wall && name(l.buildingId) && name(l.levelId) && num(wall.a?.x) && num(wall.a.y) && num(wall.b?.x) && num(wall.b.y))
    return { mode: 'wall', buildingId: l.buildingId, levelId: l.levelId, wall: { a: { x: wall.a.x, y: wall.a.y }, b: { x: wall.b.x, y: wall.b.y }, ...(name(wall.roomId) ? { roomId: wall.roomId } : {}), ...(num(wall.side) ? { side: wall.side } : {}), ...(wall.out === true ? { out: true } : {}) } }
  if ((l.mode === '3d' || l.mode === 'walk') && three(l.eye) && three(l.to)) return { mode: l.mode, eye: l.eye, to: l.to, ...size(l), ...(name(l.buildingId) ? { buildingId: l.buildingId } : {}), ...(name(l.levelId) ? { levelId: l.levelId } : {}), ...(l.whole === true ? { whole: true } : {}) }
  return undefined
}

export const marksIn = (x: unknown): Mark[] => (Array.isArray(x) ? x : []).slice(0, MOST.marks).flatMap((m) => readMark(m) ?? [])

/** What a customer sent, as far as it is what it should be: it was written on somebody else's phone. */
export function readExplain(x: unknown): Explain | undefined {
  const e = x as { id?: unknown; name?: unknown; by?: unknown; created?: unknown; steps?: unknown } | null
  if (!e || !name(e.id) || !Array.isArray(e.steps)) return undefined
  const steps = e.steps.slice(0, MOST.scenes).flatMap((y: unknown): ExplainStep[] => {
    const s = y as Record<string, unknown> | null
    if (!s || !name(s.id) || !num(s.w) || !num(s.h) || s.w <= 0 || s.h <= 0 || typeof s.view !== 'string' || !VIEWS.has(s.view)) return []
    // (the picture of one that nobody has been to yet is still to be taken; a photo is its picture)
    if (!name(s.pic) && (s.pic !== '' || s.view === 'photo')) return []
    const [on, at, from, panel] = [readAbout(s.on), readAt(s.at), readLooked(s.from), readPanels(s.panel)]
    const photos = (Array.isArray(s.photos) ? s.photos : []).slice(0, MOST.photos).flatMap((x) => readPhoto(x) ?? [])
    return [
      {
        id: s.id,
        pic: s.pic as ID,
        w: s.w,
        h: s.h,
        view: s.view as ExplainStep['view'],
        ...(on ? { on } : {}),
        ...(typeof s.name === 'string' && s.name ? { name: str(s.name, 200) } : {}),
        ...(at ? { at } : {}),
        marks: marksIn(s.marks),
        words: str(s.words, MOST.words),
        ...(from ? { from } : {}),
        ...(Array.isArray(s.lit) ? { lit: s.lit.slice(0, MOST.lit).flatMap((x) => readLit(x) ?? []) } : {}),
        ...(s.alone === true ? { alone: true } : {}),
        ...(panel ? { panel } : {}),
        ...(photos.length ? { photos } : {}),
        ...(typeof s.shows === 'string' && s.shows ? { shows: str(s.shows, 20) } : {}),
      },
    ]
  })
  return steps.length ? { id: e.id, name: str(e.name, 200), ...(typeof e.by === 'string' && e.by ? { by: str(e.by, 200) } : {}), created: typeof e.created === 'string' ? str(e.created, 40) : nowIso(), steps } : undefined
}

/** A customer's own, as it goes with what they ask for. */
export const toSend = (e: Explain): Pick<Explain, 'id' | 'name' | 'created' | 'steps'> => ({ id: e.id, name: e.name.trim(), created: e.created, steps: e.steps.map(({ done: _done, told: _told, ...s }) => s) })

/** Without what says which job it is in Certiphase: on a copy that somebody else has, or a second version of the build, it is none of those. */
export function untied(e: Explain): Explain {
  if (e.over === undefined && !e.within && !e.told && !e.steps.some((s) => s.told)) return e
  const { over: _over, within: _within, told: _told, ...rest } = e
  return { ...rest, steps: e.steps.map(({ told: _t, ...s }) => s) }
}

/** What goes with what a customer has asked for, over and above what they have shown. */
export interface Asked {
  name?: string
  say?: string
  /** The day that has been settled on. */
  due?: string
}

/** What it is called, where that is not only what it begins by saying. */
const named = (name: string | undefined, steps: readonly ExplainStep[]): string => (name && name.trim() !== explainName({ steps }) ? name.trim().slice(0, 200) : '')

/**
 * What a customer sent goes on the build as a job, to be worked from: once, and brought up to date if they have changed it since.
 * What has been ticked off stays so, and so does all that has been changed or put in here. Gives back whether anything was put on.
 */
export function bringExplain(p: Project, ask: ID, x: unknown, by: string, more: Asked = {}): boolean {
  const e = readExplain(x)
  if (!e) return false
  const came = inShort(e.steps)
  const had = p.explains?.find((y) => y.ask === ask || y.id === e.id)
  if (had) {
    had.ask = ask
    if (more.due) had.due = more.due
    if (!had.name) had.name = named(more.name, had.steps)
    if (more.say && had.say === undefined) had.say = more.say
    // as they sent it, as far as they are concerned
    if (had.came === came) return false
    const was = had.steps
    const steps = e.steps.map((s): ExplainStep => {
      const [w, as] = [was.find((y) => y.id === s.id), inShort(s)]
      return w?.came === as ? w : { ...s, came: as, ...(w?.done ? { done: w.done } : {}) }
    })
    // one that was put in here is still after the one that it was put after
    if (had.came)
      for (const [i, s] of was.entries()) {
        if (s.came || steps.includes(s)) continue
        const after = steps.findIndex((y) => y.id === was[i - 1]?.id)
        steps.splice(i && after < 0 ? steps.length : after + 1, 0, s)
      }
    Object.assign(had, { steps, came })
    return false
  }
  p.explains = [
    {
      ...e,
      id: p.explains?.some((y) => y.id === e.id) ? uid() : e.id,
      name: e.name || named(more.name, e.steps),
      ...(more.say ? { say: more.say } : {}),
      ...(by ? { by } : {}),
      ...(more.due ? { due: more.due } : {}),
      steps: e.steps.map((s) => ({ ...s, came: inShort(s) })),
      ask,
      came,
    },
    ...(p.explains ?? []),
  ]
  return true
}

/**
 * What has been asked for in words is a job like any other. It has a scene to begin with: of wherever they have put something
 * that they would like, for each storey that they have, or of the building as a whole. The pictures are taken as they are gone to.
 * Where nothing is drawn yet it is their photo that is looked at, if they sent one. The others go with it.
 */
export function askedJob(p: Project, ask: ID, by: string, more: Asked, places: readonly { at: NonNullable<Note['at']>; kind?: string; say?: string }[] = [], photos: readonly ScenePhoto[] = []): void {
  const had = p.explains?.find((e) => e.ask === ask)
  if (had) return void (more.due && (had.due = more.due))
  const own = places.length || hasPlaces(p) ? undefined : photos[0]
  const rest = photos.filter((x) => x !== own)
  const storeys = [...new Set(places.map((x) => x.at.levelId))]
  const words = more.say || more.name || ''
  const steps = (storeys.length ? storeys : [undefined]).map((level, i): ExplainStep => {
    const lit: Lit[] = []
    for (const { at, kind, say } of places) if (at.levelId === level) lit.push({ id: uid(), t: 'place', at, letter: nextPlace(lit), ...(kind ? { kind } : {}), ...(say ? { say: say.slice(0, 200) } : {}) })
    if (!i && own) return { id: uid(), pic: own.id, w: own.w, h: own.h, view: 'photo', marks: [], words, ...(rest.length ? { photos: rest } : {}) }
    return light(p, { id: uid(), pic: '', w: 4, h: 3, view: 'plan', marks: [], words: i ? '' : words, shows: '', ...(!i && rest.length ? { photos: rest } : {}) }, lit)
  })
  // what it is called is said in its scene already where there is nothing more to say
  p.explains = [{ id: uid(), name: more.say && more.name ? more.name.slice(0, 200) : '', ...(by ? { by } : {}), created: nowIso(), ...(more.due ? { due: more.due } : {}), steps, ask }, ...(p.explains ?? [])]
}

/** What was asked for is not to be done after all: what was put on to be looked at goes again, unless something has been made of it here. */
export function dropAsked(p: Project, ask: ID): void {
  const e = p.explains?.find((x) => x.ask === ask)
  if (e && e.steps.every((s) => s.came && !s.done)) removeExplain(p, e.id)
  p.wishes = p.wishes?.filter((w) => w.ask !== ask || w.got)
  if (!p.wishes?.length) delete p.wishes
}

/** What was asked for is done, or is not after all. */
export function finishAsked(p: Project, ask: ID, done: boolean): void {
  const e = p.explains?.find((x) => x.ask === ask)
  if (e && isDone(e) !== done) finishIt(e, done)
}

/** The next job of a customer's own on their copy that is not sent yet; or of something that they sent and are putting right (`changing`), the job that goes with that. */
export const notSent = (p: Pick<Project, 'explains'>, changing?: ID): Explain | undefined => p.explains?.find((e) => e.own && e.sent === changing)
/** All of the ones that are not sent: each goes by itself. */
export const allNotSent = (p: Pick<Project, 'explains'>): Explain[] => (p.explains ?? []).filter((e) => e.own && !e.sent)

/** Their own on their copy goes by what they have asked for, on whichever of their devices that was: what is over with, or was turned down, is gone, and what they took back is theirs again, not sent. */
export function settleExplains(p: Project, asks: readonly { id: ID; explain?: unknown; gone: boolean }[], changing?: ID): void {
  const by = new Map(asks.map((a) => [a.id, a]))
  const left = (p.explains ?? []).filter((e) => !e.own || !e.sent || !by.get(e.sent)?.gone)
  for (const e of left) if (e.own && e.sent && !by.has(e.sent) && e.sent !== changing) delete e.sent
  for (const a of asks) {
    const e = a.gone ? undefined : readExplain(a.explain)
    if (!e) continue
    const had = left.find((x) => x.own && (x.sent === a.id || x.id === e.id))
    if (had) Object.assign(had, { name: e.name, steps: e.steps, sent: a.id })
    else if (!left.some((x) => x.id === e.id)) left.push({ ...e, own: true, sent: a.id })
  }
  if (left.length) p.explains = left
  else delete p.explains
}

/** What has just been sent with a request, or has come back from it to be changed. The rest of what they have sent stays as it is. */
export const putWith = (p: Project, ask: ID, explain: unknown): void =>
  settleExplains(p, [...(p.explains ?? []).flatMap((e) => (e.sent && e.sent !== ask ? [{ id: e.sent, gone: false }] : [])), { id: ask, explain, gone: false }])

/** The ones on a customer's copy that they made themselves, for the next copy that comes of it: one the electrician has since put on the job comes with that instead. */
export function stillTheirs(had: readonly Explain[] | undefined, next: Pick<Project, 'explains'>): Explain[] | undefined {
  const mine = (had ?? []).filter((e) => e.own && !next.explains?.some((x) => x.id === e.id))
  const all = [...mine, ...(next.explains ?? [])]
  return all.length ? all : undefined
}

// ───────────────────────── putting it in words ─────────────────────────

/** What sort of thing a step is about, in a word: for "Replace this cable". */
function nounOf(p: Project, on: About | undefined): string {
  const id = on?.id
  if (on?.t === 'cable') return 'cable'
  if (on?.t === 'board') return 'board'
  if (on?.t === 'wall') return 'wall'
  if (on?.t === 'roof') return 'roof'
  if (on?.t === 'stair') return 'staircase'
  if (on?.t === 'room') return on.side === 'floor' ? 'floor' : on.side === 'ceiling' ? 'ceiling' : 'room'
  if (on?.t === 'point') {
    const kind = p.points.find((x) => x.id === id)?.kind
    // a TV point is not a tv point
    return kind ? kindName(kind).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()) : ''
  }
  if (on?.t === 'opening') {
    const o = p.buildings.flatMap((b) => b.levels.flatMap((l) => l.openings)).find((x) => x.id === id)
    return o ? (o.kind === 'gap' ? 'opening' : openingWord(o)) : ''
  }
  return ''
}

/** The words to begin with, for the person to finish: where it is to be moved to, why it is to be replaced. */
export function beginning(p: Project | null, doing: (typeof DOINGS)[number], on: About | undefined): string {
  if (doing === 'Add') return 'Add '
  const noun = p ? nounOf(p, on) : ''
  return `${doing} this${noun ? ` ${noun}` : ''}${doing === 'Move' ? ' to ' : ' '}`
}
