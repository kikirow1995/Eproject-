// What the AI can do in the app, and nothing else: each of these is one thing it can ask for, carried out here, in the app of
// whoever is asking, on their own job, by the same code as the buttons they press. There is none that reaches the app itself, the
// server, or anybody else's work. What each is for, and how it is asked for, is told to the AI in supabase/ai/tools.mjs.

import type { Fault } from '../elec/faults'
import { spotOf } from '../features/answer'
import { startJob } from '../features/jobs'
import { pageCalled, pagesFound } from '../features/pages'
import { pageNow, troubleLately, useTelling, type FeedbackKind, KINDS } from '../features/feedback'
import { learns, useAccount } from '../account/state'
import { askFor, type Asking } from '../account/requests'
import { kindName } from '../model/catalog'
import { noJob } from '../model/jobstart'
import { loadShelf, onRegister, usesOf } from '../model/library'
import { addNote, inWords as inOneLine, subjectOf, writer } from '../model/notes'
import { madeBy, madeNow } from '../model/made'
import { isOlder, isPutUp } from '../model/newer'
import { addObservation, inWords, plural, uid } from '../model/ops'
import { buildIndex, find, terms, type Found } from '../model/search'
import { lookedAt, readOnly, useStore, type Target } from '../model/store'
import { realBuildings } from '../model/site'
import type { About, ObsCode, Placed, Project } from '../model/types'
import { addWish, wishesOf } from '../model/wishes'
import type { Picture } from '../platform/pictures'
import { buildPlan, type Built } from './build'
import { applyChanges, type Changed } from './change'
import { fabricOf } from '../model/fabric'
import { describeCircuit, describeElectrics, describeFloor, describeJob, describeJobs, describeMaterials, describeNotes, describeOne, describeOutside, describeProgress, describeRegister } from './describe'
import { placeOf } from './electrics'
import { finishesFound, outOfLibrary } from './finishes'
import { howTo } from './how'
import { refOf as libRef, toLatest } from './latest'
import { panelOf } from './panel'
import { certificate, quote } from './papers'
import { kindOf, placeSaid, type Plan, readPlan, text } from './plan'
import { partsFound } from './readymade'
import { onOf, refTo, refsOf, type RefKind } from './refs'
import { floorOf, look, show } from './seeing'
import { workSum } from './sums'
import { layOut, onShelf, thingsFound } from './things'
import { nameKey } from './where'
import { dealtWith, isWrong, lotsOn, newSince, wrongLines } from './wrong'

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
  /** Which one in the library it was about, for the chat to show. */
  made?: string
}

const st = () => useStore.getState()
/** Nothing is open to do it to. A customer has only the builds that they have been sent, and starts none. */
const noneOpen = () => no(`There is no build open. ${useAccount.getState().me?.role === 'customer' ? 'Open the one that they mean with builds { do: "open", id }: list has the ids.' : 'Start one with builds { do: "new", name }, or open one with builds { do: "open", id }.'}`)
/** Why nothing can be changed on the job that is open. */
const locked = () => no(lookedAt(st()) ? 'This is one of the app’s own examples, and it is only being looked at, so nothing on it can be changed. They can press “Keep a copy” in the strip over it, and then it can be.' : 'This build can be looked at but not changed: it is a copy they were sent.')
const no = (words: string): Told => ({ text: words, wrong: true })
/** What was asked for was about one job, and that is not the one that is open: nothing is done to the other. `of`: the job that it was about, where there was one. */
export const notHere = (of: string | undefined): Told =>
  st().project
    ? no('NOT done: they have opened another build since they asked for this, and this was about the one that was open before. Do nothing to the one that is open now. Stop here, and tell them to open the build again and say "carry on" if they still want it.')
    : of
      ? no('NOT done: they have closed the build that this was about. Stop here, and tell them to open it again and say "carry on" if they still want it.')
      : noneOpen()
/** They have gone to another job while something was waited for. */
const left = (p: Project) => st().project?.id !== p.id

const lines = (s: string) => s.split('\n')
/** The most of anything that is sent back at once, in letters: a big site is asked for a floor at a time. */
const MOST = 30000
const cut = (s: string) => (s.length > MOST ? `${s.slice(0, MOST)}\n(There is more: ask for a part of it.)` : s)

type Run = (x: Bag, p: Project | null) => Told | Promise<Told>

// ───────────────────────── Reading ─────────────────────────

const read_build: Run = async (x, p) => {
  if (!p) return noneOpen()
  // what is out of the library is told of by its name
  if (usesOf(p).size) await loadShelf()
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
    case 'panel': {
      const id = text(x.id)
      const ref = id === 'supply' || id === 'build' ? id : refTo(p, id)
      const said = ref && panelOf(p, ref)
      if (!ref) return no(`There is nothing on the build called "${id ?? ''}": give id, the reference of the thing, or "supply" or "build".`)
      return said ? { text: cut(`All that can be set on ${id}, as it is now, and in brackets what it can be. change { set } with any of these by name:\n${said}`) } : no('That has no panel: jobs, certificates and quotes have tools of their own.')
    }
    case 'circuit': {
      const ref = refTo(p, x.id)
      const id = ref?.t === 'item' ? p.points.find((i) => i.id === ref.id)?.circuitId : ref?.id
      // its name does as well, where only one is called that
      const said = nameKey(text(x.id) ?? '')
      const of = p.circuits.filter((q) => (ref ? q.id === id : !!said && nameKey(q.name) === said))
      if (of.length === 1) return { text: describeCircuit(p, of[0]) }
      return no(`Say which circuit, by its reference: ${of.length ? of.map((c) => `${refsOf(p)('circuit', c.id)} on way ${c.way} of ${p.boards.find((b) => b.id === c.boardId)?.name}`).join('; ') : 'read_build { part: "electrics" } lists them'}.`)
    }
    case 'garden':
      return { text: cut(describeOutside(p)) }
    case 'register':
      return { text: cut(describeRegister(p)) }
    case 'jobs': {
      if (!text(x.id)) return { text: cut(describeJobs(p)) }
      const e = (await import('./jobs')).whichJob(p, x.id)
      return typeof e === 'string' ? no(e) : { text: cut(describeOne(p, e)) }
    }
    case 'notes':
      return { text: cut(describeNotes(p, settings)) }
    case 'materials':
      return { text: cut(describeMaterials(p)) }
    case 'progress':
      return { text: describeProgress(p) }
    case 'details': {
      const c = p.client
      return { text: [`Build: ${p.name}${p.ref ? `, job number ${p.ref}` : ''}`, `For: ${[c.name, c.address, c.postcode, c.phone, c.email].filter(Boolean).join(', ') || 'nobody yet'}`, `Where: ${[p.siteAddress, p.sitePostcode].filter(Boolean).join(', ') || 'not given'}`, ...(p.notes ? [`Notes: ${p.notes}`] : [])].join('\n') }
    }
    default:
      return no('part is one of overview, floor, panel, electrics, circuit, garden, register, jobs, notes, materials, progress, details.')
  }
}

const REF_OF: Partial<Record<Found['type'], RefKind>> = { building: 'building', level: 'floor', room: 'room', opening: 'opening', stair: 'stairs', board: 'board', circuit: 'circuit', point: 'item', asset: 'asset', ground: 'ground', road: 'road', note: 'note', work: 'job', issue: 'observation', cert: 'certificate', quote: 'quote', invoice: 'quote' }

const seek: Run = async (x, p) => {
  const words = text(x.words)
  if (!words) return no('Say what to look for.')
  const role = useAccount.getState().me?.role
  // a customer puts nothing in
  if (role !== 'customer') await loadShelf()
  const ready = role === 'customer' ? [] : partsFound(p, words, madeNow())
  const finishes = role === 'customer' ? [] : finishesFound(p, words, madeNow())
  const ref = p && refsOf(p)
  const got = find([...(p ? buildIndex(p) : []), ...pagesFound(role, p ?? undefined)], words, { limit: 20 })
  // the number of something is only looked for on the job
  const off = role === 'customer' || (got.length && /^[a-z]{0,4}[\s-]*\d{1,6}$/i.test(words)) ? [] : thingsFound(p, words, madeNow())
  const line = (f: Found) => {
    const t = REF_OF[f.type]
    return `${t && ref ? `${ref(t, f.id)} ` : f.type === 'page' ? `page ${f.id}: ` : ''}${f.title}${f.sub ? `, ${f.sub}` : ''}${f.where ? `, ${f.where}` : ''}`
  }
  return { text: [...(got.length ? got.map(line) : [`Nothing${p ? ' on this build' : ''} answers to "${words}", and no page is called that. For how something is done, use how.`]), ...(off.length ? [`In the library, to put in with build under assets: ${off.join('; ')}`] : []), ...(ready.length ? [`Ready-made, to put in with build under parts: ${ready.join('; ')}`] : []), ...(finishes.length ? [`Finishes, each with what it is meant for: ${finishes.join('; ')}`] : [])].join('\n') }
}

const how: Run = async (x) => {
  const words = text(x.words)
  return words ? { text: await howTo(words, useAccount.getState().me?.role) } : no('Say what they want to do.')
}

const work_out: Run = (x) => ({ text: workSum(x), did: 'Worked it out' })

// ───────────────────────── Seeing ─────────────────────────

const see: Run = async (x, p) => {
  if (!p) return noneOpen()
  if (p.only) return no('Nothing is drawn on this build: there is nothing to look at.')
  const got = await look(p, x)
  // what came up may be of the job that they have opened since
  if (left(p)) return notHere(p.id)
  const at = text(x.view)
  return got.pic ? { text: got.text, pics: [got.pic], did: at === '3d' ? 'Looked at it in 3D' : at === 'room' ? `Looked round ${text(x.room) ?? 'a room'}` : 'Looked at the plan' } : no(got.text)
}

const display: Run = (x, p) => {
  if (!p) return noneOpen()
  const { text: words, there } = show(p, x)
  return there ? { text: words, did: 'Showed you' } : no(words)
}

// ───────────────────────── Building and changing ─────────────────────────

/** What was built, for whoever asked for it. The AI is told where each wall went: they have it in front of them. */
function builtWords(plan: Plan, was: Project, now: Project): string {
  const more = (n: (p: Project) => number) => Math.max(0, n(now) - n(was))
  // the space under a roof is no room, unless one was asked for up there
  const asked = new Set(plan.buildings.flatMap((b) => b.floors.flatMap((f) => f.rooms.map((r) => r.name.toLowerCase()))))
  const glass = more((p) => realBuildings(p).reduce((sum, b) => sum + b.levels.reduce((s, l) => s + l.rooms.filter((r) => r.make && !r.open).length, 0), 0))
  const rooms = more((p) => realBuildings(p).reduce((sum, b) => sum + b.levels.reduce((s, l) => s + l.rooms.filter((r) => !(r.make && !r.open) && (!l.attic || asked.has(r.name.toLowerCase()))).length, 0), 0))
  const roofs = more((p) => realBuildings(p).filter((b) => b.roof).length)
  const items = more((p) => p.points.length)
  const circuits = more((p) => p.circuits.length)
  const had = new Set(was.assets.map((a) => a.id))
  const fresh = now.assets.filter((a) => !had.has(a.id) && !a.pointId && !a.boardId)
  // a pillar or a section of wall is neither furniture nor equipment
  const held = fresh.filter((a) => fabricOf(a)).length
  const plain = fresh.filter((a) => !onRegister(a)).length - held
  const floors = plan.buildings.reduce((n, b) => n + b.floors.length, 0)
  const parts = [
    rooms && `${plural(rooms, 'room')}${floors > 1 ? ` on ${floors} floors` : ''}`,
    glass && (glass > 1 ? `${glass} conservatories` : 'a conservatory'),
    roofs && (roofs > 1 ? plural(roofs, 'roof') : 'a roof'),
    items && plural(items, 'item'),
    held && `${held} ${held === 1 ? 'pillar or other part' : 'pillars and other parts'} of the building`,
    plain && `${plain} ${plain === 1 ? 'piece' : 'pieces'} of furniture`,
    fresh.length > plain + held && `${fresh.length - plain - held} for the register`,
    circuits && plural(circuits, 'circuit'),
    plan.outside.length && 'what is outside',
  ].filter((q): q is string => !!q)
  return parts.length ? `Built ${inWords(parts)}` : 'Built it'
}

/** What comes out of the library goes in when the walls are up, and is part of the same step however long it takes to find a place for all of it. */
async function furnishIt(made: Built, mine: unknown, step: string) {
  const job = st().project!
  let laid = await layOut(job, made.wants!, mine, () => new Promise((done) => setTimeout(done)))
  // somebody has changed the job meanwhile: worked out again on what there is now, with no pause for that to happen in. Another job gets none of it
  if (st().project !== job && !left(job)) laid = await layOut(st().project!, made.wants!, mine)
  if (left(job)) return
  made.look.push(...laid.look)
  if (!laid.n) return
  if (st().coalesceKey === step) useStore.setState({ coalesceAt: Date.now() })
  st().mutate((d) => void made.made.push(...laid.put(d)), step)
  if (!st().ui.layers.furniture) st().setLayers({ furniture: true })
}

/** After building or changing something, only so many lines of what is wrong with it: the worst are first, and they are to be put right one after another. */
const MOST_WRONG = 14
const wrongOn = (p: Project): Fault[] => lotsOn(p).on.filter(isWrong)

const build: Run = async (x, p) => {
  if (!p) return noneOpen()
  if (readOnly(st())) return locked()
  const { usual } = st().settings
  const mine = madeNow()
  // nobody waits for the library who has asked for nothing out of it
  if (outOfLibrary(x) || /"(assets|furnish|parts)"/.test(JSON.stringify(x))) await loadShelf()
  if (left(p)) return notHere(p.id)
  const { plan, wrong } = readPlan(x, onShelf(p, mine))
  if (!plan.buildings.length && !plan.outside.length && !plan.circuits.length) return no(wrong.join('\n'))
  let made: Built | undefined
  const was = st().project ?? p
  const step = `ai:${uid()}`
  st().mutate((d) => {
    // a job that had nothing drawn on it has from now on
    if (d.only) delete d.only
    made = buildPlan(d, plan, usual, mine)
  }, step)
  if (!made) return no('It could not be built.')
  const up = st().project!
  // the building is up by then, whatever comes of this
  if (made.wants) await furnishIt(made, mine, step).catch((e) => void (console.error(e), made!.look.push('The furniture did not go in. The rest of it is there.')))
  if (left(p)) return { text: 'The building went up on the build that it was asked for, as one step that they can undo there. They have opened another build since, so the furniture did not go in and nothing has been looked at. Do nothing to the one that is open now. Stop here, and tell them to open the build again and say "carry on".', did: builtWords(plan, was, up), changed: true }
  const at = made.at
  const after = st().project!
  const had = new Set(was.buildings.flatMap((b) => b.levels.map((l) => l.id)))
  const lofts = realBuildings(after).flatMap((b) => b.levels).filter((l) => l.attic && !had.has(l.id) && !plan.buildings.some((b) => b.floors.some((f) => /attic|loft|roof/i.test(f.name))))
  if (lofts.length) made.made.push(`${inWords(lofts.map((l) => l.name))}: the empty space under the roof, which any pitched roof with the height for it has. It is not one of the rooms`)
  const found = wrongOn(after)
  const ofDesign = (list: readonly Fault[]) => list.filter((f) => f.group === 'design' && isWrong(f))
  if (after.circuits.length && !ofDesign(found).length) {
    const dealt = ofDesign(dealtWith(lotsOn(after)))
    const on = [...new Set(dealt.flatMap((f) => (f.circuitId ? [refsOf(after)('circuit', f.circuitId)] : [])))]
    made.made.push(`The design checks are met on ${after.circuits.length === 1 ? 'the circuit' : `all ${after.circuits.length} circuits`}${dealt.length ? `, but for what somebody has written up, put away or said is fine${on.length ? `: that is on ${inWords(on.length > MOST_WRONG ? [...on.slice(0, MOST_WRONG), `${on.length - MOST_WRONG} more`] : on)}` : ''}` : ''}`)
  }
  // what was there before it was theirs, and is not brought up now
  made.look.push(...wrongLines(after, newSince(wrongOn(was), found), { most: MOST_WRONG }))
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
    // no picture of another job is taken for one of this
    if (left(p)) break
    const got = await look(now, { ...f, building: f.building ?? now.buildings.find((q) => q.id === at?.buildingId)?.name }).catch(() => undefined)
    if (got?.pic && !left(p)) pics.push(got.pic)
  }
  if (pics.length) Object.assign(out, { pics, text: `${out.text}\nThe plan of ${pics.length === 1 ? 'that floor' : 'each floor, in the order you gave them,'} as it is now comes with this. Compare it with what they sent.` })
  return out
}

const change: Run = async (x, was0) => {
  if (!was0) return noneOpen()
  if (readOnly(st())) return locked()
  let got: Changed | undefined
  // what a chair is, and how much room it takes up, is known when the furniture has come
  if (outOfLibrary(x) || was0.assets.some((a) => a.lib) || /"type"|"latest"/.test(JSON.stringify(x))) await loadShelf()
  if (left(was0)) return notHere(was0.id)
  const p = st().project!
  const was = wrongOn(p)
  st().mutate((d) => {
    const lib = toLatest(d, x.changes ?? x, madeNow())
    // with nothing asked of the job itself it is not said that there was nothing
    got = lib.rest.length || !(lib.done.length + lib.wrong.length) ? applyChanges(d, lib.rest, madeNow()) : { done: [], wrong: [] }
    got.done.unshift(...lib.done)
    got.wrong.unshift(...lib.wrong)
  })
  const { done, wrong } = got!
  // what looks wrong now that did not before it, what still does of the very things that were changed, and how much is right now
  const after = st().project!
  const now = done.length ? wrongOn(after) : was
  const fresh = newSince(was, now)
  const asked = ([] as (Bag | undefined)[]).concat((x.changes ?? x) as Bag).map((q) => q?.id)
  const named = new Set(asked.map((id) => refTo(p, id)?.id))
  const still = done.length ? now.filter((f) => !fresh.includes(f) && (f.title === 'Supply' ? asked.includes('supply') : [f.target?.id, f.circuitId].some((id) => id && named.has(id)))) : []
  const right = was.filter((f) => !now.some((q) => q.key === f.key)).length
  const says = (title: string, list: Fault[]) => (list.length ? [title, ...wrongLines(after, list, { most: MOST_WRONG }).map((q) => `- ${q}`)] : [])
  return {
    text: [...(done.length ? ['Done, as one step that they can undo:', ...done.map((q) => `- ${q}`)] : []), ...(wrong.length ? ['Not done:', ...wrong.map((q) => `- ${q}`)] : []), ...says('Looks wrong now, and did not before:', fresh), ...says('Still looks wrong:', still), ...(right ? [right === 1 ? 'One thing that looked wrong is right now.' : `${right} things that looked wrong are right now.`] : [])].join('\n'),
    did: done.length ? `${done.slice(0, 2).join('. ')}${done.length > 2 ? `, and ${done.length - 2} more` : ''}` : 'Nothing was changed',
    wrong: !done.length,
    changed: done.length > 0,
  }
}

const isDay = (x: string) => /^\d{4}-\d{2}-\d{2}$/.test(x)
const CODES: readonly string[] = ['C1', 'C2', 'C3', 'FI'] satisfies ObsCode[]

const note: Run = (x, p) => {
  if (!p) return noneOpen()
  if (readOnly(st())) return locked()
  const words = text(x.text)
  if (!words) return no('Say what the note is to say.')
  const ref = refTo(p, x.id)
  if (text(x.id) && !ref) return no(`There is nothing on the build with the reference ${text(x.id)}, so nothing was put down. find gives the references. With no id the note is on the build as a whole.`)
  const code = text(x.code)?.toUpperCase()
  if (code && !CODES.includes(code)) return no(`${code} is not a code: it is one of ${CODES.join(', ')}. Nothing was put down. With no code it is a note.`)
  const on = ref?.t === 'certificate' && !code ? { t: 'cert' as const, id: ref.id } : onOf(ref)
  const about = on && subjectOf(p, on)
  // a mark on the drawing, for all but what has a place of its own that it goes by
  const item = on?.t === 'point' || on?.t === 'board' || on?.t === 'asset' ? { t: on.t, id: on.id! } : undefined
  const at = on && on.t !== 'cert' ? spotOf(p, on) : undefined
  let bad = ''
  let where = ''
  st().mutate((d) => {
    if (code) {
      // the plan says where an item is: of anything else it is said in words, as the report has it
      where = text(x.where) ?? (about && !item ? inOneLine(about) : '')
      addObservation(d, { code: code as ObsCode, text: words, where, ...at, ...(on?.t === 'circuit' ? { circuitId: on.id } : {}), ...(item ? { on: item } : {}) })
      return
    }
    const kind = text(x.kind)
    const due = text(x.due)
    const by = writer(st().settings)
    if (due && !isDay(due)) bad = `, but not when it is due: ${due} is not a date. Dates are yyyy-mm-dd`
    addNote(d, { text: words, kind: kind === 'todo' || kind === 'waiting' || kind === 'snag' ? kind : 'note', on: on ?? { t: 'job' }, ...(at && !item ? { at } : {}), ...(due && isDay(due) ? { due } : {}), ...(text(x.who) ? { who: text(x.who) } : {}), ...(by ? { by } : {}) })
  })
  if (ref && !on) bad += `, on the build as a whole: that is not a thing that ${code ? 'an observation' : 'a note'} can be on`
  const nowhere = code && !where && !item ? ` It does not say where yet: change { changes: [{ id: "${refsOf(st().project!)('observation', st().project!.observations.at(-1)?.id)}", set: { where } }] } puts that in.` : ''
  return { text: `Put down${about ? ` on ${inOneLine(about)}` : ''}${bad}.${nowhere}`, did: code ? `Put down ${code === 'FI' ? 'an FI' : `a ${code}`}` : 'Made a note', changed: true }
}

const undo: Run = (_x, p) => {
  if (!p) return noneOpen()
  if (!st().past.length) return no('There is nothing to undo.')
  st().undo()
  return { text: 'The last step has been undone.', did: 'Undid the last step', changed: true }
}

// ───────────────────────── Papers ─────────────────────────

const cert: Run = (x, p) => {
  if (!p) return noneOpen()
  const said = certificate(p, x, readOnly(st()) ? locked().text : undefined)
  return { ...said, text: cut(said.text) }
}

const price: Run = (x, p) => (p ? quote(p, x, readOnly(st()) ? locked().text : undefined) : noneOpen())

// ───────────────────────── Jobs and pages ─────────────────────────

const builds: Run = async (x, p) => {
  const what = text(x.do) ?? 'list'
  const { index } = st()
  if (what === 'list') {
    const words = terms(text(x.words) ?? '')
    const got = index.filter((m) => words.every((w) => `${m.name} ${m.ref} ${m.siteAddress} ${m.postcode ?? ''} ${m.clientName}`.toLowerCase().includes(w)))
    return { text: got.length ? got.slice(0, 40).map((m) => `${m.id}: ${m.name}${m.clientName && !m.name.includes(m.clientName) ? `, for ${m.clientName}` : ''}${m.siteAddress && !m.name.includes(m.siteAddress) ? `, ${m.siteAddress}` : ''}${m.only === 'certs' ? ' (certificates only)' : m.only === 'paper' ? ' (a quote only)' : `, ${plural(m.counts.circuits, 'circuit')}`}${m.id === p?.id ? ' — OPEN NOW' : ''}`).join('\n') + (got.length > 40 ? `\nand ${got.length - 40} more` : '') : 'There are none.' }
  }
  if (what === 'open') {
    const m = index.find((q) => q.id === text(x.id))
    if (!m) return no('There is no build by that id: builds { do: "list" } gives them.')
    await st().openProject(m.id)
    return st().project?.id === m.id ? { text: `Open now.\n${cut(describeJob(st().project!, st().settings, readOnly(st())))}`, did: `Opened ${m.name}` } : no('It could not be opened.')
  }
  if (what === 'new') {
    // theirs are the ones that they are sent
    if (useAccount.getState().me?.role === 'customer') return no('A build is started by their electrician. ask_for_job asks for work to be done.')
    const c = (x.client && typeof x.client === 'object' ? x.client : {}) as Bag
    const kind = text(x.kind)
    const v = noJob(kind === 'site' ? 'site' : kind === 'certificates' ? 'none' : 'house')
    for (const k of ['name', 'address', 'postcode', 'phone', 'email'] as const) if (text(c[k])) v.client = { ...v.client, [k]: text(c[k])! }
    const made = await startJob({ ...v, name: text(x.name) ?? '', address: text(x.address) ?? text(c.address) ?? '', postcode: text(x.postcode) ?? text(c.postcode) ?? '', there: !text(x.address) || text(x.address) === text(c.address) })
    return made ? { text: `Started "${made.name}", and it is open now with nothing drawn on it.`, did: `Started ${made.name}` } : no('The build could not be started.')
  }
  return no('do is list, open or new.')
}

/** The work that wants doing on the build that is open, shown scene by scene. What does it is fetched when it is first wanted. */
const jobs: Run = async (x, p) => (p ? (await import('./jobs')).jobs(x, p) : noneOpen())

const open_page: Run = async (x, p) => {
  if (!text(x.page)) return no('Say which page.')
  const { me } = useAccount.getState()
  const role = me?.role
  // one of the lessons, as the tool that writes them says that it is asked for
  const lesson = /^learning\/(.+)$/i.exec(text(x.page)!)?.[1]
  if (lesson && learns(me)) {
    const [{ lessonCalled }, { desk }] = await Promise.all([import('./lessons'), import('./lessonDesk')])
    const one = await lessonCalled(desk, lesson)
    if (!one) return no(`There is no lesson called ${lesson.slice(0, 80)} that they can see. lesson { do: "list" } has them.`)
    if (useAccount.getState().me?.id !== me?.id) return no('NOT done: whoever asked for it has gone.')
    st().jump({ screen: 'learning', lesson: one.id, slide: 0 })
    return { text: `“${one.lesson.title}” is on their screen now, at its first slide.`, did: `Opened “${one.lesson.title}”` }
  }
  const page = text(x.page)!.slice(0, 80)
  const near = find(pagesFound(role, p ?? undefined), page, { limit: 4 })
  // the words that it was asked for by are in its name, and in that of no other: "volt drop"
  const has = near.filter((q) => ` ${q.title.toLowerCase()} `.includes(` ${page.toLowerCase()} `))
  const f = pageCalled(page, role, p ?? undefined) ?? (has.length === 1 ? has[0] : undefined)
  if (!f?.run) return no(`There is no page called "${page}" that they can open${p ? '' : ' with no build open'}, so none was opened.${near.length ? ` The nearest: ${near.map((q) => `${q.id}: ${q.title}, ${q.sub}`).join('; ')}. Open one of those only if it is what they meant.` : ''}`)
  f.run()
  return { text: `${f.title} is on their screen now.`, did: `Opened ${f.title}` }
}

/** What was last written on the sheet from here. */
let wrote = ''
const feedback: Run = (x) => {
  const words = text(x.words)
  if (!words) return no('Say what it is to say.')
  const kind = (Object.keys(KINDS) as FeedbackKind[]).find((k) => k === text(x.kind)) ?? 'problem'
  const { draft } = useTelling.getState()
  // said again in other words it goes in the place of what it was. What they have begun themselves, and not sent, is above it
  const own = draft ? (wrote && draft.words.endsWith(wrote) ? draft.words.slice(0, -wrote.length) : draft.words).trim() : ''
  useTelling.setState({ up: true, trouble: troubleLately(), draft: draft && (own || draft.pics.length) ? { ...draft, words: [own, words].filter(Boolean).join('\n\n') } : { kind, words, place: pageNow(), pics: [] } })
  wrote = words
  return { text: `It is written on the feedback sheet for them to look over${own ? ', under what they had begun to write there themselves and not sent: tell them that it is there, as it goes with this' : ''}. It is not sent until they press Send.`, did: 'Wrote it on the feedback sheet' }
}

// ───────────────────────── What only a customer has ─────────────────────────

const suggest: Run = (x, p) => {
  if (!p) return no('They have no build open: builds { do: "list" } gives theirs.')
  if (!p.shared || st().own) return no('This is a build of their own, not a copy they were sent, so things are put on it with build or change.')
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
  const kind = (['work', 'fault', 'test'] as const).find((k) => k === text(x.kind))
  const title = text(x.what)
  if (!title) return no('Say what they would like done.')
  // where one is up it is that one that is filled in again: what it is about besides, and one that has been sent and is being put right, stay as they are. What they have typed on it does too (fillAgain)
  const before = useAccount.getState().asking
  const { title: _title, place: _place, details: _details, ...up }: Asking = before ?? { kind: 'work' }
  askFor({ ...up, ...(kind ? { kind } : {}), title, ...(text(x.where) ? { place: text(x.where) } : {}), ...(text(x.details) ? { details: text(x.details) } : {}), ...(st().project?.shared ? { copy: st().project!.id } : {}) })
  return { text: `The form for asking their electrician is on their screen, filled in with that. They can put days on it that suit them, and it is not sent until they press Send.${up.was ? ' It was up already, to change what they have asked for before, and that is what it changes: for something else they close it first.' : before ? ' It was up already: what was put on it for them before has given way to this, and where you say no place or no details now there are none of yours on it.' : ''}${before ? ' What they have typed on it themselves is still there.' : ''}`, did: 'Filled in the form for you to send' }
}

// ───────────────────────── Lessons in the trade ─────────────────────────

/** One written, looked at, and sent to whoever says yes to it. It has hold of the lessons of whoever is asking and of nothing else: the job that is open is not told of it. */
const lessons: Run = async (x) => {
  const [{ lesson }, { desk }] = await Promise.all([import('./lessons'), import('./lessonDesk')])
  return lesson(x, desk, (...of) => import('./lessonPics').then((m) => m.draw(...of)))
}

// ───────────────────────── The library ─────────────────────────

/** What the app has not got, made and kept in their library. It has hold of that and of nothing else: the job that is open is only looked at, for whether it has the thing as it was before. */
const making: Run = async (x, p) => {
  await loadShelf()
  const [{ make }, { keeper }, { shotOf }] = await Promise.all([import('./making'), import('./keeper'), import('./shots')])
  const told = await make(x, keeper, shotOf)
  const t = madeBy(told.made)
  if (!t || !p) return told
  const more = isOlder(p, t)
    ? `The build that is open has it as it was before. If it is to be changed there as well: change { changes: [{ id: "${libRef(t)}", set: { latest: true } }] }.`
    : isPutUp(p, t)
      ? 'The one that is put up on the build that is open stays as it is: change alters that, by the reference of the room, the door or the window that it is there.'
      : ''
  return more ? { ...told, text: `${told.text}\n${more}` } : told
}

// ───────────────────────── All of them ─────────────────────────

/** What two of them went by before. A chat that was begun then goes on calling them that. */
export const WAS: Record<string, string> = { read_job: 'read_build', job: 'builds' }

export const TOOLS: Record<string, Run> = { read_build, find: seek, how, work_out, look: see, show: display, build, change, make: making, note, undo, certificate: cert, quote: price, builds, jobs, open_page, feedback, suggest, ask_for_job, lesson: lessons }

/** What only somebody with jobs of their own has. A customer's copy cannot be changed in any case: this is so that it is said plainly. */
const OWNERS = new Set(['build', 'change', 'make', 'note', 'undo', 'certificate', 'quote', 'lesson'])

/** What the chat says while one is under way. */
export const DOING: Record<string, string> = {
  read_build: 'Reading the build',
  find: 'Looking for it',
  how: 'Looking up how it is done',
  work_out: 'Working it out',
  look: 'Having a look',
  show: 'Taking you there',
  build: 'Building',
  change: 'Making the changes',
  make: 'Making it',
  note: 'Making a note',
  undo: 'Undoing',
  certificate: 'On the certificate',
  quote: 'On the quote',
  builds: 'Finding the build',
  jobs: 'On the job',
  open_page: 'Opening the page',
  feedback: 'Writing it down',
  suggest: 'Putting it on your build',
  ask_for_job: 'Filling in the form',
  lesson: 'On the lesson',
}

/** One thing asked for, done. Whatever goes wrong with it is said in words, so that the AI can put it right or say so. */
export async function runTool(name: string, input: unknown): Promise<Told> {
  const run = TOOLS[WAS[name] ?? name]
  // the AI knows of something that this copy of the app does not: it is an older one, still open
  if (!run) return no('This copy of the app is older than that. Ask them to close the app and open it again, which brings it up to date, and then to ask once more.')
  const me = useAccount.getState().me
  if (me?.role === 'customer' && OWNERS.has(name)) return no('A customer cannot do that: use suggest, or ask_for_job.')
  const was = st().project
  try {
    return await run(input && typeof input === 'object' && !Array.isArray(input) ? (input as Bag) : {}, was)
  } catch (e) {
    console.error(e)
    // it may have gone wrong after the building was up, and that is found out by looking
    const some = !!was && st().project?.id === was.id && st().project !== was
    return {
      ...no(`That did not work: ${lines(e instanceof Error ? e.message : String(e))[0].slice(0, 300)}. ${some ? 'But the build was changed before that, as a step that they can undo: read what is there now before you do any of it again.' : 'Nothing was changed by it.'}`),
      ...(some ? { changed: true } : {}),
    }
  }
}
