// A job explained one step at a time: at each, a picture of the drawing with a ring round what is meant, and in words what
// needs doing there. Made in whichever view suits, and gone through one after another by whoever is to do the work.

import { kindName } from './catalog'
import { openingWord } from './inwall'
import { nowIso, uid } from './ops'
import type { About, Explain, ExplainStep, ID, Looked, Mark, Note, Project } from './types'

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

export const stepsOf = (e: Pick<Explain, 'steps'>): string => `${e.steps.length} step${e.steps.length === 1 ? '' : 's'}`

/** What a step is about, or failing that what it shows. */
export const stepName = (s: Pick<ExplainStep, 'name' | 'view'>): string => s.name?.trim() || (s.view === 'photo' ? 'Photo' : s.view === 'plan' ? 'On the plan' : s.view === 'wall' ? 'On the wall' : 'In 3D')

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

export const isDone = (e: Pick<Explain, 'steps'>): boolean => e.steps.length > 0 && e.steps.every((s) => s.done)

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

const three = (x: unknown): x is [number, number, number] => Array.isArray(x) && x.length === 3 && x.every(num)
function readLooked(x: unknown): Looked | undefined {
  const l = x as Record<string, unknown> | null
  if (!l) return undefined
  if (l.mode === '2d' && name(l.buildingId) && name(l.levelId) && num(l.x) && num(l.y) && num(l.w) && l.w > 0) return { mode: '2d', buildingId: l.buildingId, levelId: l.levelId, x: l.x, y: l.y, w: l.w, ...(l.face === 'ceiling' || l.face === 'floor' ? { face: l.face } : {}) }
  const wall = l.mode === 'wall' ? (l.wall as { a?: { x?: unknown; y?: unknown }; b?: { x?: unknown; y?: unknown }; roomId?: unknown; side?: unknown; out?: unknown } | null) : undefined
  if (wall && name(l.buildingId) && name(l.levelId) && num(wall.a?.x) && num(wall.a.y) && num(wall.b?.x) && num(wall.b.y))
    return { mode: 'wall', buildingId: l.buildingId, levelId: l.levelId, wall: { a: { x: wall.a.x, y: wall.a.y }, b: { x: wall.b.x, y: wall.b.y }, ...(name(wall.roomId) ? { roomId: wall.roomId } : {}), ...(num(wall.side) ? { side: wall.side } : {}), ...(wall.out === true ? { out: true } : {}) } }
  if ((l.mode === '3d' || l.mode === 'walk') && three(l.eye) && three(l.to)) return { mode: l.mode, eye: l.eye, to: l.to, ...(name(l.buildingId) ? { buildingId: l.buildingId } : {}), ...(name(l.levelId) ? { levelId: l.levelId } : {}), ...(l.whole === true ? { whole: true } : {}) }
  return undefined
}

/** What a customer sent, as far as it is what it should be: it was written on somebody else's phone. */
export function readExplain(x: unknown): Explain | undefined {
  const e = x as { id?: unknown; name?: unknown; by?: unknown; created?: unknown; steps?: unknown } | null
  if (!e || !name(e.id) || !Array.isArray(e.steps)) return undefined
  const steps = e.steps.slice(0, 60).flatMap((y: unknown): ExplainStep[] => {
    const s = y as Record<string, unknown> | null
    if (!s || !name(s.id) || !name(s.pic) || !num(s.w) || !num(s.h) || s.w <= 0 || s.h <= 0 || typeof s.view !== 'string' || !VIEWS.has(s.view)) return []
    const [on, at, from] = [readAbout(s.on), readAt(s.at), readLooked(s.from)]
    return [
      {
        id: s.id,
        pic: s.pic,
        w: s.w,
        h: s.h,
        view: s.view as ExplainStep['view'],
        ...(on ? { on } : {}),
        ...(typeof s.name === 'string' && s.name ? { name: str(s.name, 200) } : {}),
        ...(at ? { at } : {}),
        marks: (Array.isArray(s.marks) ? s.marks : []).slice(0, 40).flatMap((m) => readMark(m) ?? []),
        words: str(s.words, 4000),
        ...(from ? { from } : {}),
      },
    ]
  })
  return steps.length ? { id: e.id, name: str(e.name, 200), ...(typeof e.by === 'string' && e.by ? { by: str(e.by, 200) } : {}), created: typeof e.created === 'string' ? str(e.created, 40) : nowIso(), steps } : undefined
}

/** A customer's own, as it goes with what they ask for. */
export const toSend = (e: Explain): Pick<Explain, 'id' | 'name' | 'created' | 'steps'> => ({ id: e.id, name: e.name.trim(), created: e.created, steps: e.steps.map(({ done: _done, ...s }) => s) })

/**
 * What a customer sent goes on the job, to be worked from: once, and brought up to date if they have changed it since. What has been
 * ticked off stays so. Gives back whether anything was put on.
 */
export function bringExplain(p: Project, ask: ID, x: unknown, by: string): boolean {
  const e = readExplain(x)
  if (!e) return false
  const had = p.explains?.find((y) => y.ask === ask || y.id === e.id)
  const done = new Map(had?.steps.map((s) => [s.id, s.done]))
  const steps = e.steps.map((s) => (done.get(s.id) ? { ...s, done: done.get(s.id) } : s))
  if (had) {
    Object.assign(had, { steps, ask })
    return false
  }
  p.explains = [{ ...e, id: p.explains?.some((y) => y.id === e.id) ? uid() : e.id, ...(by ? { by } : {}), steps, ask }, ...(p.explains ?? [])]
  return true
}

/** What a customer has explained on their copy and not sent yet, or is putting right. There is one at a time: the next thing they show goes on the end of it. */
export const notSent = (p: Pick<Project, 'explains'>, changing?: ID): Explain | undefined => p.explains?.find((e) => e.own && (!e.sent || e.sent === changing))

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
