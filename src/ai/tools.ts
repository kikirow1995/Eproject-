// What the AI can do in the app, and nothing else: each of these is one thing it can ask for, carried out here, in the app of
// whoever is asking, on their own job, by the same code as the buttons they press. There is none that reaches the app itself, the
// server, or anybody else's work. What each is for, and how it is asked for, is told to the AI in supabase/ai/tools.mjs.

import { startJob } from '../features/jobs'
import { pageCalled, pagesFound } from '../features/pages'
import { MOST_PICS, useTelling, type FeedbackKind, KINDS } from '../features/feedback'
import { useAccount } from '../account/state'
import { askFor } from '../account/requests'
import { kindName } from '../model/catalog'
import { noJob } from '../model/jobstart'
import { addNote, writer } from '../model/notes'
import { addObservation, inWords, plural } from '../model/ops'
import { buildIndex, find, terms, type Found } from '../model/search'
import { readOnly, useStore } from '../model/store'
import { realBuildings } from '../model/site'
import type { About, ObsCode, Placed, Project } from '../model/types'
import { addWish, wishesOf } from '../model/wishes'
import type { Picture } from '../platform/pictures'
import { buildPlan, type Built } from './build'
import { applyChanges, type Changed } from './change'
import { checks, describeCircuit, describeElectrics, describeFloor, describeJob, describeMaterials, describeNotes, describeOutside, describeProgress, describeRegister } from './describe'
import { placeOf } from './electrics'
import { howTo } from './how'
import { certificate, quote } from './papers'
import { kindOf, placeSaid, type Plan, readPlan, text } from './plan'
import { refTo, refsOf, type RefKind } from './refs'
import { floorOf, look, show } from './seeing'
import { workSum } from './sums'

type Bag = Record<string, unknown>
/** What comes back from one: words for the AI, a picture where it asked to look, and a line for whoever is watching. */
export interface Told {
  text: string
  pics?: Picture[]
  /** What was done, for the chat to show: "Drew 6 rooms on the ground floor". */
  did?: string
  wrong?: boolean
  /** The job was changed by it, so there is something to undo. */
  changed?: boolean
}

const st = () => useStore.getState()
const NO_JOB = 'There is no job open. Start one with job { do: "new", name }, or open one with job { do: "open", id }.'
const LOCKED = 'This job can be looked at but not changed: it is a copy they were sent.'
const no = (words: string): Told => ({ text: words, wrong: true })

const lines = (s: string) => s.split('\n')
/** The most of anything that is sent back at once, in letters: a big site is asked for a floor at a time. */
const MOST = 30000
const cut = (s: string) => (s.length > MOST ? `${s.slice(0, MOST)}\n(There is more: ask for a part of it.)` : s)

type Run = (x: Bag, p: Project | null) => Told | Promise<Told>

// ───────────────────────── Reading ─────────────────────────

const read_job: Run = (x, p) => {
  if (!p) return no(NO_JOB)
  const { settings } = st()
  const part = text(x.part) ?? 'overview'
  switch (part) {
    case 'overview':
      return { text: cut(describeJob(p, settings, readOnly(st()))) }
    case 'floor': {
      const at = floorOf(p, x)
      return typeof at === 'string' ? no(at) : at.b.grounds ? { text: cut(describeOutside(p)) } : { text: cut(describeFloor(p, at.b, at.l)) }
    }
    case 'electrics':
      return { text: cut(describeElectrics(p)) }
    case 'circuit': {
      const ref = refTo(p, x.id)
      const c = p.circuits.find((q) => (ref?.t === 'circuit' ? q.id === ref.id : ref?.t === 'item' ? q.id === p.points.find((i) => i.id === ref.id)?.circuitId : false))
      return c ? { text: describeCircuit(p, c) } : no('Say which circuit, by its reference: read_job { part: "electrics" } lists them.')
    }
    case 'garden':
      return { text: cut(describeOutside(p)) }
    case 'register':
      return { text: cut(describeRegister(p)) }
    case 'notes':
      return { text: cut(describeNotes(p)) }
    case 'materials':
      return { text: cut(describeMaterials(p)) }
    case 'progress':
      return { text: describeProgress(p) }
    case 'details': {
      const c = p.client
      return { text: [`Job: ${p.name}${p.ref ? `, reference ${p.ref}` : ''}`, `For: ${[c.name, c.address, c.postcode, c.phone, c.email].filter(Boolean).join(', ') || 'nobody yet'}`, `Where: ${[p.siteAddress, p.sitePostcode].filter(Boolean).join(', ') || 'not given'}`, ...(p.notes ? [`Notes: ${p.notes}`] : [])].join('\n') }
    }
    default:
      return no('part is one of overview, floor, electrics, circuit, garden, register, notes, materials, progress, details.')
  }
}

const REF_OF: Partial<Record<Found['type'], RefKind>> = { building: 'building', level: 'floor', room: 'room', stair: 'stairs', board: 'board', circuit: 'circuit', point: 'item', asset: 'asset', ground: 'ground', road: 'road', note: 'note', issue: 'observation', cert: 'certificate', quote: 'quote', invoice: 'quote' }

const seek: Run = (x, p) => {
  const words = text(x.words)
  if (!words) return no('Say what to look for.')
  const role = useAccount.getState().me?.role
  const ref = p && refsOf(p)
  const got = find([...(p ? buildIndex(p) : []), ...pagesFound(role, p ?? undefined)], words, { limit: 20 })
  const line = (f: Found) => {
    const t = REF_OF[f.type]
    return `${t && ref ? `${ref(t, f.id)} ` : f.type === 'page' ? `page ${f.id}: ` : ''}${f.title}${f.sub ? `, ${f.sub}` : ''}${f.where ? `, ${f.where}` : ''}`
  }
  return { text: got.length ? got.map(line).join('\n') : `Nothing${p ? ' on this job' : ''} answers to "${words}", and no page is called that. For how something is done, use how.` }
}

const how: Run = async (x) => {
  const words = text(x.words)
  return words ? { text: await howTo(words, useAccount.getState().me?.role) } : no('Say what they want to do.')
}

const work_out: Run = (x) => ({ text: workSum(x), did: 'Worked it out' })

// ───────────────────────── Seeing ─────────────────────────

const see: Run = async (x, p) => {
  if (!p) return no(NO_JOB)
  if (p.only) return no('Nothing is drawn on this job: there is nothing to look at.')
  const got = await look(p, x)
  const at = text(x.view)
  return got.pic ? { text: got.text, pics: [got.pic], did: at === '3d' ? 'Looked at it in 3D' : at === 'room' ? `Looked round ${text(x.room) ?? 'a room'}` : 'Looked at the plan' } : no(got.text)
}

const display: Run = (x, p) => (p ? { text: show(p, x), did: 'Showed you' } : no(NO_JOB))

// ───────────────────────── Building and changing ─────────────────────────

/** What was built, for whoever asked for it. The AI is told where each wall went: they have it in front of them. */
function builtWords(plan: Plan, was: Project, now: Project): string {
  const more = (n: (p: Project) => number) => Math.max(0, n(now) - n(was))
  // the space under a roof is no room, unless one was asked for up there
  const asked = new Set(plan.buildings.flatMap((b) => b.floors.flatMap((f) => f.rooms.map((r) => r.name.toLowerCase()))))
  const rooms = more((p) => realBuildings(p).reduce((sum, b) => sum + b.levels.reduce((s, l) => s + l.rooms.filter((r) => !l.attic || asked.has(r.name.toLowerCase())).length, 0), 0))
  const roofs = more((p) => realBuildings(p).filter((b) => b.roof).length)
  const items = more((p) => p.points.length)
  const circuits = more((p) => p.circuits.length)
  const floors = plan.buildings.reduce((n, b) => n + b.floors.length, 0)
  const parts = [
    rooms && `${plural(rooms, 'room')}${floors > 1 ? ` on ${floors} floors` : ''}`,
    roofs && (roofs > 1 ? plural(roofs, 'roof') : 'a roof'),
    items && plural(items, 'item'),
    circuits && plural(circuits, 'circuit'),
    plan.outside.length && 'what is outside',
  ].filter((q): q is string => !!q)
  return parts.length ? `Built ${inWords(parts)}` : 'Built it'
}

const build: Run = async (x, p) => {
  if (!p) return no(NO_JOB)
  if (readOnly(st())) return no(LOCKED)
  const { plan, wrong } = readPlan(x)
  if (!plan.buildings.length && !plan.outside.length && !plan.circuits.length) return no(wrong.join('\n'))
  let made: Built | undefined
  const usual = st().settings.usual
  const was = p
  st().mutate((d) => {
    // a job that had nothing drawn on it has from now on
    if (d.only) delete d.only
    made = buildPlan(d, plan, usual)
  })
  if (!made) return no('It could not be built.')
  const at = made.at
  const after = st().project!
  const had = new Set(was.buildings.flatMap((b) => b.levels.map((l) => l.id)))
  const lofts = realBuildings(after).flatMap((b) => b.levels).filter((l) => l.attic && !had.has(l.id) && !plan.buildings.some((b) => b.floors.some((f) => /attic|loft|roof/i.test(f.name))))
  if (lofts.length) made.made.push(`${inWords(lofts.map((l) => l.name))}: the empty space under the roof, which any pitched roof with the height for it has. It is not one of the rooms`)
  if (after.circuits.length) {
    const found = checks(after)
    made.made.push(...(found.length ? [] : [`The design checks are met on ${after.circuits.length === 1 ? 'the circuit' : `all ${after.circuits.length} circuits`}`]))
    made.look.push(...found)
  }
  const out: Told = {
    text: [`Done, as one step that they can undo.`, ...made.made.map((m) => `- ${m}`), ...(wrong.length || made.look.length ? ['Look at these:', ...[...wrong, ...made.look].map((m) => `- ${m}`)] : ['Nothing needs another look.'])].join('\n'),
    did: builtWords(plan, was, st().project!),
    changed: true,
  }
  // the drawing it made comes back with it: it is always looked at next
  const pics: Picture[] = []
  const now = st().project!
  const floors = plan.buildings.flatMap((b) => b.floors.map((f) => ({ building: b.name, floor: f.name })))
  for (const f of floors.slice(0, 3)) {
    const got = await look(now, { ...f, building: f.building ?? now.buildings.find((q) => q.id === at?.buildingId)?.name }).catch(() => undefined)
    if (got?.pic) pics.push(got.pic)
  }
  if (pics.length) Object.assign(out, { pics, text: `${out.text}\nThe plan of ${pics.length === 1 ? 'that floor' : 'each floor, in the order you gave them,'} as it is now comes with this. Compare it with what they sent.` })
  return out
}

const change: Run = (x, p) => {
  if (!p) return no(NO_JOB)
  if (readOnly(st())) return no(LOCKED)
  let got: Changed | undefined
  const was = new Set(checks(p))
  st().mutate((d) => {
    got = applyChanges(d, x.changes ?? x)
  })
  const { done, wrong } = got!
  // what the design checks find now that they did not before it
  const found = done.length ? checks(st().project!).filter((q) => !was.has(q)) : []
  return {
    text: [...(done.length ? ['Done, as one step that they can undo:', ...done.map((q) => `- ${q}`)] : []), ...(wrong.length ? ['Not done:', ...wrong.map((q) => `- ${q}`)] : []), ...(found.length ? ['The design checks now find:', ...found.map((q) => `- ${q}`)] : [])].join('\n'),
    did: done.length ? `${done.slice(0, 2).join('. ')}${done.length > 2 ? `, and ${done.length - 2} more` : ''}` : 'Nothing was changed',
    wrong: !done.length,
    changed: done.length > 0,
  }
}

const ABOUT: Partial<Record<RefKind, About['t']>> = { item: 'point', board: 'board', asset: 'asset', circuit: 'circuit', room: 'room', building: 'building', floor: 'level' }
const CODES: readonly string[] = ['C1', 'C2', 'C3', 'FI'] satisfies ObsCode[]

const note: Run = (x, p) => {
  if (!p) return no(NO_JOB)
  if (readOnly(st())) return no(LOCKED)
  const words = text(x.text)
  if (!words) return no('Say what the note is to say.')
  const ref = refTo(p, x.id)
  const code = text(x.code)?.toUpperCase()
  const thing = ref && (p.points.find((q) => q.id === ref.id) ?? p.boards.find((q) => q.id === ref.id) ?? p.assets.find((q) => q.id === ref.id))
  const t = ref && ABOUT[ref.t]
  st().mutate((d) => {
    if (code && CODES.includes(code)) {
      addObservation(d, {
        code: code as ObsCode,
        text: words,
        ...(text(x.where) ? { where: text(x.where)! } : {}),
        ...(thing ? { buildingId: thing.buildingId, levelId: thing.levelId, x: thing.x, y: thing.y } : {}),
        ...(ref?.t === 'circuit' ? { circuitId: ref.id } : {}),
        ...(t === 'point' || t === 'board' || t === 'asset' ? { on: { t, id: ref!.id } } : {}),
      })
      return
    }
    const kind = text(x.kind)
    const due = text(x.due)
    const by = writer(st().settings)
    addNote(d, { text: words, kind: kind === 'todo' || kind === 'waiting' || kind === 'snag' ? kind : 'note', on: t && ref ? ({ t, id: ref.id } as About) : { t: 'job' }, ...(due && /^\d{4}-\d{2}-\d{2}$/.test(due) ? { due } : {}), ...(text(x.who) ? { who: text(x.who) } : {}), ...(by ? { by } : {}) })
  })
  return { text: 'Put down.', did: code && CODES.includes(code) ? `Put down ${code === 'FI' ? 'an FI' : `a ${code}`}` : 'Made a note', changed: true }
}

const undo: Run = (_x, p) => {
  if (!p) return no(NO_JOB)
  if (!st().past.length) return no('There is nothing to undo.')
  st().undo()
  return { text: 'The last step has been undone.', did: 'Undid the last step', changed: true }
}

// ───────────────────────── Papers ─────────────────────────

const cert: Run = (x, p) => {
  if (!p) return no(NO_JOB)
  const said = certificate(p, x, readOnly(st()))
  const what = text(x.do)
  return { text: cut(said), ...(what === 'start' ? { did: 'Started a certificate', changed: true } : what === 'set' ? { did: 'Filled in the certificate', changed: true } : {}) }
}

const price: Run = async (x, p) => {
  if (!p) return no(NO_JOB)
  const said = await quote(p, x, readOnly(st()))
  const what = text(x.do)
  return { text: said, ...(what === 'start' ? { did: 'Started a quote', changed: true } : what === 'set' ? { did: 'Changed the quote', changed: true } : {}) }
}

// ───────────────────────── Jobs and pages ─────────────────────────

const job: Run = async (x, p) => {
  const what = text(x.do) ?? 'list'
  const { index } = st()
  if (what === 'list') {
    const words = terms(text(x.words) ?? '')
    const got = index.filter((m) => words.every((w) => `${m.name} ${m.ref} ${m.siteAddress} ${m.postcode ?? ''} ${m.clientName}`.toLowerCase().includes(w)))
    return { text: got.length ? got.slice(0, 40).map((m) => `${m.id}: ${m.name}${m.clientName && !m.name.includes(m.clientName) ? `, for ${m.clientName}` : ''}${m.siteAddress && !m.name.includes(m.siteAddress) ? `, ${m.siteAddress}` : ''}${m.only === 'certs' ? ' (certificates only)' : m.only === 'paper' ? ' (a quote only)' : `, ${plural(m.counts.circuits, 'circuit')}`}${m.id === p?.id ? ' — OPEN NOW' : ''}`).join('\n') + (got.length > 40 ? `\nand ${got.length - 40} more` : '') : 'There are none.' }
  }
  if (what === 'open') {
    const m = index.find((q) => q.id === text(x.id))
    if (!m) return no('There is no job by that id: job { do: "list" } gives them.')
    await st().openProject(m.id)
    return st().project?.id === m.id ? { text: `Open now.\n${cut(describeJob(st().project!, st().settings, readOnly(st())))}`, did: `Opened ${m.name}` } : no('It could not be opened.')
  }
  if (what === 'new') {
    const c = (x.client && typeof x.client === 'object' ? x.client : {}) as Bag
    const kind = text(x.kind)
    const v = noJob(kind === 'site' ? 'site' : kind === 'certificates' ? 'none' : 'house')
    for (const k of ['name', 'address', 'postcode', 'phone', 'email'] as const) if (text(c[k])) v.client = { ...v.client, [k]: text(c[k])! }
    const made = await startJob({ ...v, name: text(x.name) ?? '', address: text(x.address) ?? text(c.address) ?? '', postcode: text(x.postcode) ?? text(c.postcode) ?? '', there: !text(x.address) || text(x.address) === text(c.address) })
    return made ? { text: `Started "${made.name}", and it is open now with nothing drawn on it.`, did: `Started ${made.name}` } : no('The job could not be started.')
  }
  return no('do is list, open or new.')
}

const open_page: Run = (x, p) => {
  if (!text(x.page)) return no('Say which page.')
  const role = useAccount.getState().me?.role
  const f = pageCalled(text(x.page)!, role, p ?? undefined) ?? find(pagesFound(role, p ?? undefined), text(x.page)!, { limit: 1 })[0]
  if (!f?.run) return no(`There is no page called "${text(x.page)}" that they can open${p ? '' : ' with no job open'}.`)
  f.run()
  return { text: `${f.title} is on their screen now.`, did: `Opened ${f.title}` }
}

const feedback: Run = (x) => {
  const words = text(x.words)
  if (!words) return no('Say what it is to say.')
  const kind = (Object.keys(KINDS) as FeedbackKind[]).find((k) => k === text(x.kind)) ?? 'problem'
  const was = useTelling.getState().draft
  useTelling.setState({ up: true, draft: { kind, words, place: was?.place ?? 'Somewhere else', pics: was?.pics.slice(0, MOST_PICS) ?? [] } })
  return { text: 'It is written on the feedback sheet for them to look over. It is not sent until they press Send.', did: 'Wrote it on the feedback sheet' }
}

// ───────────────────────── What only a customer has ─────────────────────────

const suggest: Run = (x, p) => {
  if (!p) return no('They have no build open: job { do: "list" } gives theirs.')
  if (!p.shared || st().own) return no('This is a job of their own, not a copy they were sent, so things are put on it with build or change.')
  const list = (Array.isArray(x.items) ? x.items : []) as Bag[]
  if (!list.length) return no('Give items: [{ kind, room, wall, along, words }].')
  const wrong: string[] = []
  const places: { kind: string; at: Placed; words?: string }[] = []
  for (const q of list) {
    const kind = kindOf(q.kind) ?? 'other'
    const at = floorOf(p, q)
    if (typeof at === 'string') {
      wrong.push(at)
      continue
    }
    const spot = placeSaid(q)
    const put = placeOf(p, at.b, at.l, spot, kind === 'other' ? 'socket2' : kind, spot.h)
    const middle = put === 'usual' ? placeOf(p, at.b, at.l, { ...spot, wall: 'top', along: undefined }, kind === 'other' ? 'socket2' : kind, spot.h) : put
    if (typeof middle === 'string') wrong.push(`${text(q.kind) ?? 'One'}: ${middle === 'usual' ? 'say which room it is for' : middle}`)
    else places.push({ kind, at: middle, words: text(q.words) })
  }
  if (places.length)
    st().propose((d) => {
      for (const w of places) addWish(d, { kind: w.kind, ...(w.words || w.kind === 'other' ? { words: w.words ?? 'Something here' } : {}), ...w.at })
    })
  const waiting = wishesOf(st().project!).filter((w) => !w.ask && !w.offer).length
  return {
    text: [places.length ? `Put on their build where they can see ${places.length === 1 ? 'it' : 'them'}: ${inWords(places.map((w) => (w.kind === 'other' ? (w.words ?? 'something') : kindName(w.kind))))}. NOT sent: ${waiting > 1 ? `there are ${waiting} waiting, and they send them` : 'they send it'} by pressing Send on their build.` : '', ...wrong].filter(Boolean).join('\n'),
    did: places.length ? `Put ${plural(places.length, 'thing')} on your build, to look over and send` : 'Nothing was put on',
    wrong: !places.length,
    changed: places.length > 0,
  }
}

const ask_for_job: Run = (x) => {
  const kind = text(x.kind)
  const title = text(x.what)
  if (!title) return no('Say what they would like done.')
  askFor({ kind: kind === 'fault' || kind === 'test' ? kind : 'work', title, ...(text(x.where) ? { place: text(x.where) } : {}), ...(text(x.details) ? { details: text(x.details) } : {}), ...(st().project?.shared ? { copy: st().project!.id } : {}) })
  return { text: 'The form for asking their electrician is on their screen, filled in with that. They can put days on it that suit them, and it is not sent until they press Send.', did: 'Filled in the form for you to send' }
}

// ───────────────────────── All of them ─────────────────────────

export const TOOLS: Record<string, Run> = { read_job, find: seek, how, work_out, look: see, show: display, build, change, note, undo, certificate: cert, quote: price, job, open_page, feedback, suggest, ask_for_job }

/** What only somebody with jobs of their own has. A customer's copy cannot be changed in any case: this is so that it is said plainly. */
const OWNERS = new Set(['build', 'change', 'note', 'undo', 'certificate', 'quote'])

/** What the chat says while one is under way. */
export const DOING: Record<string, string> = {
  read_job: 'Reading the job',
  find: 'Looking for it',
  how: 'Looking up how it is done',
  work_out: 'Working it out',
  look: 'Having a look',
  show: 'Taking you there',
  build: 'Building',
  change: 'Making the changes',
  note: 'Making a note',
  undo: 'Undoing',
  certificate: 'On the certificate',
  quote: 'On the quote',
  job: 'Finding the job',
  open_page: 'Opening the page',
  feedback: 'Writing it down',
  suggest: 'Putting it on your build',
  ask_for_job: 'Filling in the form',
}

/** One thing asked for, done. Whatever goes wrong with it is said in words, so that the AI can put it right or say so. */
export async function runTool(name: string, input: unknown): Promise<Told> {
  const run = TOOLS[name]
  // the AI knows of something that this copy of the app does not: it is an older one, still open
  if (!run) return no('This copy of the app is older than that. Ask them to close the app and open it again, which brings it up to date, and then to ask once more.')
  const me = useAccount.getState().me
  if (me?.role === 'customer' && OWNERS.has(name)) return no('A customer cannot do that: use suggest, or ask_for_job.')
  try {
    return await run(input && typeof input === 'object' && !Array.isArray(input) ? (input as Bag) : {}, st().project)
  } catch (e) {
    console.error(e)
    return no(`That did not work: ${lines(e instanceof Error ? e.message : String(e))[0].slice(0, 300)}. Nothing was changed by it.`)
  }
}
