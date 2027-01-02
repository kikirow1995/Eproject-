// What the made-up AI (pretend.ts) knows how to do, by the words that it is asked in: put something in, build a small house, say what
// is wrong with a circuit and what is still to be done, make a note, make a job, make a chair, find something, look, work out a cable, write a lesson, and say how
// something is done in the app. What is to be done to a job goes to the app as the real one asks for it, and what it says afterwards is read off
// the job as it is by then. Of anything else it says that it does not know, and what it does.

import type { Result } from '../../supabase/functions/_shared/chatSay'
import { learns, useAccount } from '../account/state'
import { dist } from '../geom/geom'
import { loosePoints } from '../model/auto'
import { kindName } from '../model/catalog'
import { fromFace, type Frame } from '../model/faces'
import { allNotes } from '../model/notes'
import { inWords, plural } from '../model/ops'
import { realBuildings } from '../model/site'
import { readOnly, useStore } from '../model/store'
import type { Building, Circuit, Level, Project, Room, Vec2 } from '../model/types'
import { CHAIR, CHAIR_RIGHT } from '../tour/aChair'
import { LESSON, LESSON_RIGHT } from '../tour/aLesson'
import { type RefKind, refsOf } from './refs'
import { nameKey, openingsIn, wallsOf } from './where'
import { isWrong, lotsOn } from './wrong'

/** Something that it says, or some things that it wants done, all at once. */
export type Step = { say: string } | { calls: [name: string, input: Record<string, unknown>][] }
/** What it does about something, a step at a time. It is told what came of each thing that it asked for before it goes on. */
export type Steps = Generator<Step, void, readonly Result[]>
export interface Asked {
  words: string
  /** How many pictures went with it. */
  pics: number
  role: string
}

const job = () => useStore.getState().project
export const say = (...parts: (string | false | undefined)[]): Step => ({ say: parts.filter(Boolean).join('\n\n') })
export const list = (xs: readonly string[]) => xs.map((x) => `- ${x}`).join('\n')
/** The first so many of them, and how many more there are. */
export const some = (xs: readonly string[], most: number) => list(xs.length > most ? [...xs.slice(0, most), `and ${xs.length - most} more`] : xs)
export const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// ───────────────────────── what is meant ─────────────────────────

interface Where {
  b: Building
  l: Level
  r: Room
}
/** Every room there is, those on the floor that is on the screen first. */
function rooms(p: Project): Where[] {
  const { levelId } = useStore.getState().ui
  const all = realBuildings(p).flatMap((b) => b.levels.flatMap((l) => l.rooms.map((r) => ({ b, l, r }))))
  return [...all.filter((x) => x.l.id === levelId), ...all.filter((x) => x.l.id !== levelId)]
}
/** Where there is a bath or a shower. */
const WET = new Set<Room['type']>(['bathroom', 'ensuite'])
/** The room that they named, the one that is picked out, or else one that somebody would want something in. A name that no room has: just that. */
function roomSaid(p: Project, words: string): Where | string | undefined {
  const all = rooms(p)
  const said = ` ${nameKey(words)} `
  const named = all.filter((x) => said.includes(` ${nameKey(x.r.name)} `)).sort((a, z) => z.r.name.length - a.r.name.length)[0]
  if (named) return named
  const places = [...words.matchAll(/\b(in|into|on|to|for)\s+(?:the\s+|my\s+|our\s+)?([a-z][a-z'-]*(?:\s[a-z'\d-]+)?)/gi)].map((m) => ({ inside: /^in/i.test(m[1]), at: m[2] }))
  // one that has that, or a word of it, as a part of its name
  for (const { at } of places)
    for (const x of [at, ...at.split(' ').reverse()].map(nameKey)) {
      const like = x.length > 2 && all.find((q) => nameKey(q.r.name).includes(x))
      if (like) return like
    }
  // what comes after "for" may be what it is to be used for
  const none = places.find((x) => x.inside && !/^(it|here|there|this|that|this room|this job|job)$/i.test(x.at))
  if (none) return none.at
  const { selection } = useStore.getState().ui
  const picked = selection?.t === 'room' && all.find((x) => x.r.id === selection.id)
  return picked || (all.find((x) => /bed|living|lounge|kitchen|office/i.test(x.r.name) && !x.r.open) ?? all.find((x) => !WET.has(x.r.type)))
}
/** The circuit that they named, or the one that is picked out. */
function circuitSaid(p: Project, words: string): Circuit | undefined {
  const said = nameKey(words)
  const named = p.circuits.filter((c) => said.includes(nameKey(c.name))).sort((a, z) => z.name.length - a.name.length)[0]
  if (named) return named
  const { selection } = useStore.getState().ui
  const on = selection?.t === 'point' && /\b(this|it|that)\b/i.test(words) ? p.points.find((x) => x.id === selection.id)?.circuitId : undefined
  if (on) return p.circuits.find((c) => c.id === on)
  // "the shower circuit", where there is only the one with that in its name
  const word = /\b([a-z]+)\s+circuit\b/i.exec(words)?.[1]?.toLowerCase()
  const like = word && !/^(the|this|that|a|each|every|any|which|what|one)$/.test(word) ? p.circuits.filter((c) => nameKey(c.name).includes(word)) : []
  return like.length === 1 ? like[0] : undefined
}
/** What is picked out on the drawing, as the AI speaks of it. */
function pickedOut(p: Project): string | undefined {
  const { selection } = useStore.getState().ui
  const as: Partial<Record<NonNullable<typeof selection>['t'], RefKind>> = { point: 'item', board: 'board', asset: 'asset', room: 'room' }
  const kind = selection ? as[selection.t] : undefined
  return kind && refsOf(p)(kind, selection!.id)
}

const NONE = 'There is no build open. Open the one that you mean, then ask me again.'
/** What stands in the way of anything being done to the job that is open, if anything does. */
const shut = (): string | undefined => (!job() ? NONE : readOnly(useStore.getState()) ? 'This build can be looked at but not changed, so I have left it alone.' : undefined)
/** What the app said where it would not do something, without what is only meant for an AI. */
const wouldNot = (r: Result | undefined) => `That did not go in. ${(r?.text ?? '').split('\n').find((x) => x.startsWith('- '))?.slice(2) ?? 'Try it in other words.'}`

// ───────────────────────── putting something in ─────────────────────────

/** How far apart the two are on either side of a double bed. */
const BED = 2.1
/** A clear place on one of a room's walls, as far as there is from what is there already and out of the way of the doors. `pair`: two of them, with room for a bed between. */
function clearPlaces(p: Project, l: Level, r: Room, pair: boolean): Vec2[] {
  const there = p.points.filter((x) => x.levelId === l.id && x.kind.startsWith('socket'))
  const free = (f: Frame, s: number) => s >= 0.3 && s <= f.L - 0.3 && !openingsIn(l, f).some((x) => x.o.kind !== 'window' && Math.abs(x.s - s) < x.o.width / 2 + 0.2)
  let best: { at: Vec2[]; far: number } | undefined
  for (const f of wallsOf(r))
    for (let s = 0.3; s <= f.L - 0.3; s += 0.1) {
      const along = pair ? [s, s + BED] : [s]
      if (!along.every((x) => free(f, x))) continue
      const at = along.map((x) => fromFace(f, x))
      const far = Math.min(9, ...at.flatMap((q) => there.map((x) => dist(x, q))))
      if (!best || far > best.far + 0.01) best = { at, far }
    }
  return best?.at ?? []
}

/** What can be asked for, by the words for it. */
const THINGS: [RegExp, string][] = [
  [/\busb\b/i, 'socket-usb'],
  [/\bsingle sockets?\b/i, 'socket1'],
  [/\bsockets?\b|\bplugs?\b/i, 'socket2'],
  [/\b(smoke|fire) (alarm|detector)s?\b/i, 'smoke'],
  [/\bheat (alarm|detector)s?\b/i, 'heat'],
  [/\b(down ?lights?|spotlights?|spots?)\b/i, 'downlight'],
  [/\blights?\b/i, 'light'],
  [/\b(fused )?spurs?\b|\bfcu\b/i, 'fcu'],
]
const NUMBER: Record<string, number> = { a: 1, an: 1, one: 1, another: 1, two: 2, three: 3, four: 4, six: 6 }
/** How many of them were asked for. */
function howMany(words: string): number {
  if (/\b(a couple|a pair) of\b/i.test(words)) return 2
  const [, n] = /\b(an?|one|another|two|three|four|six|\d)\s+(?:more |new |double |single |usb |smoke |fire |heat |ceiling |fused )*(?:sockets?|plugs?|alarms?|detectors?|lights?|down ?lights?|spotlights?|spots?|spurs?|fcus?)\b/i.exec(words) ?? []
  return n ? (NUMBER[n.toLowerCase()] ?? (Math.min(8, Number(n)) || 1)) : 1
}

function* putIn(words: string, kind: string): Steps {
  const no = shut()
  if (no) return void (yield say(no))
  const p = job()!
  const where = roomSaid(p, words)
  if (!where) return void (yield say('Nothing is drawn on this build yet, so there is no room to put it in. Ask me to build a house on it.'))
  if (typeof where === 'string') return void (yield say(`There is no room called ${where} on this build. Say which of these it is for:`, some(rooms(p).map((x) => x.r.name), 8)))
  const { b, l, r } = where
  const name = kindName(kind).toLowerCase()
  if (kind.startsWith('socket') && WET.has(r.type)) return void (yield say(`I have not put one in **${r.name}**. A socket in a room with a bath or a shower has to be at least 2.5 m from the edge of it, and there is seldom room for that.`))
  const pair = kind.startsWith('socket') && /(each|either|both) sides?/i.test(words)
  const n = pair ? 2 : howMany(words)
  const at = kind.startsWith('socket') && n <= 2 ? clearPlaces(p, l, r, n === 2) : []
  const had = new Set(p.points.map((x) => x.id))
  const items = at.length === n ? at.map((q) => ({ kind, room: r.name, at: [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100] })) : [{ kind, room: r.name, count: n }]
  yield { calls: [['read_build', { part: 'floor', building: b.name, floor: l.name }]] }
  const [got] = yield { calls: [['build', { wiring: 'wired', buildings: [{ name: b.name, floors: [{ name: l.name, items }] }] }]] }
  const now = job()
  const added = now?.points.filter((x) => !had.has(x.id) && x.kind === kind) ?? []
  if (!now || got?.wrong || !added.length) return void (yield say(wouldNot(got)))
  const on = [...new Set(added.flatMap((x) => now.circuits.find((c) => c.id === x.circuitId)?.name ?? []))]
  const wrong = (q: Project) => q.circuits.filter((c) => on.includes(c.name)).flatMap(wrongWith(q))
  const bad = wrong(now)
  yield say(
    `${added.length === 1 ? `There is another ${name}` : `There are ${added.length} more ${name}s`} in **${r.name}** now${on.length ? `, wired to **${inWords(on)}**` : ''}.${pair && at.length === 2 ? ` They are ${BED} m apart on the clearest wall, so that a double bed goes between them.` : ''}`,
    // it is not put down to what has just gone in where it was so before
    on.length > 0 && (bad.length ? `The design checks have something to say about that circuit${wrong(p).length ? ', as they had before' : ' now'}:\n${list(bad)}` : 'The design checks are still met.'),
    '**Undo** takes it back, or drag it to where you want it.',
  )
}

/** The same small bungalow every time, whatever it was sent. */
const BUNGALOW = {
  wiring: 'wired',
  scale: true,
  buildings: [
    {
      walls: 'brick',
      roof: { kind: 'gable', pitch: 35 },
      floors: [
        {
          name: 'Ground floor',
          height: 2.4,
          rooms: [
            { name: 'Living room', box: [0, 0, 4.4, 3.9] },
            { name: 'Hall', box: [4.5, 0, 1.5, 7] },
            { name: 'Bedroom', box: [6.1, 0, 3.6, 3.9] },
            { name: 'Kitchen', box: [0, 4, 4.4, 3] },
            { name: 'Bathroom', box: [6.1, 4, 3.6, 3] },
          ],
          doors: [
            { between: ['Hall', 'outside'], wall: 'bottom', width: 0.9 },
            { between: ['Hall', 'Living room'], at: [4.45, 2.9] },
            { between: ['Hall', 'Kitchen'], at: [4.45, 5] },
            { between: ['Hall', 'Bedroom'], at: [6.05, 2.9] },
            { between: ['Hall', 'Bathroom'], at: [6.05, 5] },
          ],
          windows: [
            { room: 'Living room', wall: 'top', width: 1.8, height: 1.2 },
            { room: 'Bedroom', wall: 'top', width: 1.5, height: 1.2 },
            { room: 'Kitchen', wall: 'bottom', width: 1.2, height: 1, sill: 1.1 },
            { room: 'Bathroom', wall: 'bottom', width: 0.6, height: 0.9, sill: 1.2 },
          ],
          boards: [{ room: 'Hall', wall: 'top', h: 1.8, ways: 10 }],
          usual: 'all',
        },
      ],
    },
  ],
}
const drawn = (p: Project) => realBuildings(p).some((b) => b.levels.some((l) => l.rooms.length))

function* buildIt(words: string, pics: number): Steps {
  // it goes on a job of its own where there is none open
  if (!job()) {
    const [begun] = yield { calls: [['builds', { do: 'new', name: 'A small bungalow' }]] }
    if (begun?.wrong) return void (yield say('A new build could not be started for it.'))
  }
  const no = shut()
  if (no) return void (yield say(no))
  if (drawn(job()!)) return void (yield say('There is a building here already, so I have left it alone. Start a new build with **Build a property**, and I will put one up there.'))
  const wiring = /do not wire|not wired/i.test(words) ? 'items' : /just the building/i.test(words) ? 'none' : 'wired'
  const [got] = yield { calls: [['build', { ...BUNGALOW, wiring, buildings: BUNGALOW.buildings.map(({ roof, ...b }) => ({ ...b, ...(/leave the roof off/i.test(words) ? {} : { roof }), floors: b.floors.map(({ usual, ...f }) => ({ ...f, ...(wiring === 'none' ? {} : { usual }) })) })) }]] }
  const p = job()
  if (!p || got?.wrong) return void (yield say(wouldNot(got)))
  yield { calls: [['look', { view: '3d', whole: true }]] }
  const bad = p.circuits.flatMap((c) => wrongWith(p)(c).map((x) => `**${c.name}**: ${x}`))
  yield say(
    `There it is: a bungalow with ${plural(p.buildings[0].levels[0]?.rooms.length ?? 0, 'room')}${p.points.length ? `, ${plural(p.points.length, 'item')}` : ''}${p.circuits.length ? ` and ${plural(p.circuits.length, 'circuit')}` : ''}.`,
    bad.length > 0 && `The design checks have something to say about it:\n${some(bad, 4)}`,
    `I am made up, so ${pics ? 'I cannot see what is in your pictures' : 'I only know the one house'}, and this is what I put up whatever I am sent. The real one draws what it is shown and told.`,
    '**Undo** takes it all away again.',
  )
}

/** Somebody with a copy of their home cannot put anything in it: they mark where they would like it, and send that. */
function* wouldLike(words: string, kind: string): Steps {
  const p = job()
  if (!p) return void (yield say('Open your build first, then ask me again.'))
  const where = roomSaid(p, words)
  if (!where || typeof where === 'string') return void (yield say('Say which room it is for:', some(rooms(p).map((x) => x.r.name), 8)))
  const [q] = clearPlaces(p, where.l, where.r, false)
  const [got] = yield { calls: [['suggest', { items: [{ kind, room: where.r.name, floor: where.l.name, building: where.b.name, ...(q ? { at: [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100] } : {}) }] }]] }
  yield got?.wrong ? say('I could not mark that on your build.') : say(`It is marked in **${where.r.name}**. Have a look, then press **Send** if it is what you want. Nothing has been sent yet.`)
}

// ───────────────────────── a job, scene by scene ─────────────────────────

/** The one sort of job that it knows how to make: one more of something in a room. Each scene of it goes by what is on the build: the board, what is nearest in that room, and where the new one is to go. */
function* makeJob(words: string, trade: boolean): Steps {
  const p = job()
  if (!p) return void (yield say(NONE))
  if (trade && shut()) return void (yield say(shut()))
  const where = roomSaid(p, words)
  if (!where || typeof where === 'string') return void (yield say('Say which room it is in, as in “Make a job for putting a socket in the kitchen”. There are:', some(rooms(p).map((x) => x.r.name), 8)))
  const { b, l, r } = where
  const kind = THINGS.find(([x]) => x.test(words))?.[1] ?? 'socket2'
  const thing = kindName(kind).toLowerCase()
  const on = { building: b.name, floor: l.name }
  const [q] = clearPlaces(p, l, r, false)
  const spot = { kind, room: r.name, ...(q ? { at: [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100] } : {}) }
  yield { calls: [['read_build', { part: 'floor', ...on }], ['read_build', { part: 'electrics' }]] }
  const ref = refsOf(p)
  const near = p.points.filter((x) => x.levelId === l.id && x.circuitId && x.kind.slice(0, 5) === kind.slice(0, 5)).sort((x, y) => dist(x, q ?? r.poly[0]) - dist(y, q ?? r.poly[0]))[0]
  const c = near && p.circuits.find((x) => x.id === near.circuitId)
  const board = p.boards.find((x) => x.id === c?.boardId)
  const scenes = trade
    ? [
        ...(board && c ? [{ words: `Turn off “${c.name}” here. Lock it off, and prove it dead before anything is opened.`, view: 'walk', light: [{ id: ref('board', board.id) }] }] : []),
        ...(near ? [{ ...on, words: `The supply comes from this one. The new ${thing} goes at A.`, light: [{ id: ref('item', near.id) }, spot] }] : []),
        { ...on, words: `This is where A goes, as it looks from in the room. Check what is behind the wall before it is cut.`, view: 'walk', light: [spot] },
        { ...on, words: `Test ${c ? `“${c.name}”` : 'the circuit'} with A on it, write the readings down, and put the power back on.`, light: [spot] },
      ]
    : [
        { ...on, words: `I would like a ${thing} here, at A.`, light: [spot] },
        { ...on, words: 'This is the wall that I mean.', view: 'walk', light: [spot] },
      ]
  const name = `A new ${thing} in ${/\d$/.test(r.name) ? r.name : `the ${r.name.toLowerCase()}`}`
  const [got] = yield { calls: [['jobs', { do: 'new', name, scenes }]] }
  if (!got || got.wrong) return void (yield say(wouldNot(got)))
  yield say(
    `I have made “${name}”, in ${plural(scenes.length, 'scene')}. It is on your screen, at the first: **Next** and **Back** go through it, and **Change it** puts a scene right.`,
    trade ? 'It is kept under **Jobs** on this build. **Share**, on its page, sends it to another engineer.' : 'Nobody has been sent it yet. Press **Send** when it says what you want.',
    `I am made up, so one more of something in a room is the only job that I know. The real one makes what it is told of.`,
  )
}

// ───────────────────────── something the app has not got ─────────────────────────

/** The same chair every time, whatever was asked for: written down, looked at and put right, as the real one goes about it. */
function* makeOne(): Steps {
  const only = 'I am made up, so that is the one thing that I know how to make. The real one makes what it is told of or shown: furniture, something with a plug on it, tiles, a conservatory.'
  const [had] = yield { calls: [['make', { do: 'list', kind: CHAIR.kind, words: CHAIR.name }]] }
  if (had?.text.includes(`${CHAIR.name} (`)) return void (yield say(`There is a **${CHAIR.name.toLowerCase()}** in your library already, under **Items**.`, only))
  const [got] = yield { calls: [['make', CHAIR]] }
  if (!got || got.wrong) return void (yield say(wouldNot(got)))
  yield say('Its back is too low, and it wants a cushion or two. I will put that right.')
  yield { calls: [['make', CHAIR_RIGHT]] }
  yield say('It is in your library now, under **Items**, for any of your builds. **Put it in** stands it in a room, and **Take it out** throws it away.', only)
}

// ───────────────────────── what is wrong, and what is left ─────────────────────────

/** A customer hears neither that something is wrong with it nor that nothing is: what the app makes of a job is for whoever is doing it. */
const FOR_THEM = 'That is for your electrician to say: their number is on your first page. If something is hot, buzzing or scorched, keep away from it and ring them.'

/** What the design checks find on each circuit, the worst of it first, and not what somebody has looked at and says is fine. */
function wrongWith(p: Project): (c: Circuit) => string[] {
  const all = lotsOn(p).on.filter((x) => isWrong(x) && x.group === 'design')
  return (c) => all.filter((x) => x.circuitId === c.id).map((x) => `${x.text}${x.reg ? ` (${x.reg})` : ''}`)
}
/** Nothing has been read on it yet. */
const untested = (c: Circuit) => !Object.entries(c.test).some(([k, x]) => x !== undefined && x !== '' && k !== 'expected' && k !== 'marks')

function* checkOne(p: Project, c: Circuit): Steps {
  yield { calls: [['read_build', { part: 'circuit', id: refsOf(p)('circuit', c.id) }]] }
  const now = job()
  const it = now?.circuits.find((x) => x.id === c.id)
  if (!now || !it) return void (yield say(NONE))
  const bad = wrongWith(now)(it)
  yield say(
    bad.length ? `This is what the design checks find on **${it.name}**:\n${list(bad)}` : `There is nothing wrong with **${it.name}** that the design checks can see.`,
    untested(it) ? 'Nothing has been read on it yet, so the test will show the rest.' : 'It has readings from its test as well: they are on the **Test** page.',
  )
}
function* checkAllOf(p: Project): Steps {
  if (!p.circuits.length) return void (yield say('There are no circuits on this build yet.'))
  yield { calls: [['read_build', { part: 'electrics' }]] }
  const now = job()
  if (!now) return void (yield say(NONE))
  const wrong = wrongWith(now)
  const bad = now.circuits.flatMap((c) => wrong(c).map((x) => `**${c.name}**: ${x}`))
  const left = now.circuits.filter(untested).length
  yield say(
    bad.length ? `I went through ${plural(now.circuits.length, 'circuit')}. This is what the design checks find:\n${some(bad, 8)}` : `I went through ${plural(now.circuits.length, 'circuit')}, and the design checks are met on every one.`,
    left > 0 && `${left === now.circuits.length ? 'None of them has' : `${left} of them ${left === 1 ? 'has' : 'have'} not`} been tested yet.`,
  )
}
function* whatIsLeft(): Steps {
  yield { calls: [['read_build', { part: 'notes' }], ['read_build', { part: 'progress' }]] }
  const now = job()
  if (!now) return void (yield say(NONE))
  const notes = allNotes(now).filter((x) => x.open && !x.done)
  const [loose, left] = [loosePoints(now).length, now.circuits.filter(untested).length]
  const drafts = now.certificates.filter((c) => c.status !== 'issued').length
  const ours = !now.shared
  const to = [
    ours && loose && `Wire ${plural(loose, 'item')} that ${loose === 1 ? 'is' : 'are'} on no circuit`,
    ours && left && `Test ${left === now.circuits.length ? `all ${plural(left, 'circuit')}` : plural(left, 'more circuit')}`,
    ours && drafts && `Finish and issue ${plural(drafts, 'certificate')}`,
    ours && !now.certificates.length && now.circuits.length && 'Start a certificate',
    ...notes.slice(0, 5).map((x) => x.text),
    notes.length > 5 && `${plural(notes.length - 5, 'more note')}, on the **Notes** page`,
  ].filter((x): x is string => !!x)
  yield say(to.length ? `This is what I can see that is left:\n${list(to)}` : ours ? 'There is nothing left to do that I can see.' : FOR_THEM)
}
/** What each fuse is for, for somebody who has a copy of their home. */
function* fuses(p: Project): Steps {
  yield { calls: [['read_build', { part: 'overview' }]] }
  yield say(p.circuits.length ? `This is what each of them turns off:\n${some(p.circuits.map((c) => `**${c.name}**`), 20)}` : 'There are no circuits on this build.')
}

// ───────────────────────── notes, finding, looking, sums ─────────────────────────

function* makeNote(words: string): Steps {
  const no = shut()
  if (no) return void (yield say(no))
  const todo = /remind|to ?do|snag/i.test(words)
  const said = words
    .replace(/^.*?\b(?:remind me|make a note|add a note|put a note|leave a note|note down|note|snag|to ?do|write (?:this|that|it)? ?down)\b[\s:,-]*/is, '')
    .replace(/^(?:here|on (?:this|the|it)(?: job)?|that says|saying|that|to say|to|of)\b[\s:,-]*/i, '')
    .trim()
  if (!said) return void (yield say('Tell me what it is to say, as in “Make a note that the loft is boarded”.'))
  const p = job()!
  const on = /\b(this|here|it)\b/i.test(words.slice(0, words.length - said.length)) ? pickedOut(p) : undefined
  const [got] = yield { calls: [['note', { text: upper(said), kind: todo ? 'todo' : 'note', ...(on ? { id: on } : {}) }]] }
  yield got?.wrong ? say(wouldNot(got)) : say(`I have put it down as a ${todo ? 'thing to do' : 'note'}: “${upper(said)}”`, 'It is on the **Notes** page of the build, where it can be changed or taken off.')
}

function* findIt(words: string): Steps {
  const what = words
    .replace(/^.*?\b(where is|where are|where's|show me|take me to|go to|find|open)\b\s*/is, '')
    .replace(/^(the|my|our|a|an)\s+/i, '')
    .replace(/[?.!]+$/, '')
    .trim()
  if (!what) return void (yield say('Say what I am to look for.'))
  // of several boards, the one that all of it comes from
  const p = job()
  const main = /\bfuse ?(board|box)\b|\bconsumer unit\b|\bmain board\b/i.test(what) ? p?.boards.find((b) => b.fedBy === 'origin') : undefined
  const [got] = yield { calls: [['find', { words: main?.name ?? what }]] }
  const found = (got?.text ?? '').split('\n')
  const first = (main && found.find((x) => x.startsWith(`${refsOf(p!)('board', main.id)} `))) ?? found[0]
  const page = /^page ([\w-]+): (.*)$/.exec(first)
  const thing = /^([a-z]:[\w-]+) (.*)$/.exec(first)
  if (!page && !thing) return void (yield say(`I could not find “${what}”${job() ? ' on this build' : ''}.`))
  const [there] = yield { calls: [page ? ['open_page', { page: page[1] }] : ['show', { id: thing![1] }]] }
  yield there?.wrong ? say(`I found ${page ? page[2] : thing![2]}, but could not take you there.`) : say(`It is on your screen now: ${(page ?? thing)![2].split(', ')[0]}.`)
}

function* lookAt(words: string): Steps {
  if (!job()) return void (yield say(NONE))
  const [got] = yield { calls: [['look', /\b3d\b|outside|whole/i.test(words) ? { view: '3d', whole: true } : { view: 'plan' }]] }
  const p = job()
  const l = p?.buildings.flatMap((b) => b.levels).find((x) => x.id === useStore.getState().ui.levelId)
  yield got?.wrong || !p ? say('I could not look at it just now.') : say(`I have had a look.${l ? ` It is the ${l.name.toLowerCase()}, with ${plural(l.rooms.length, 'room')} and ${plural(p.points.filter((x) => x.levelId === l.id).length, 'item')}.` : ''}`, 'The picture came through to me as it would to the real one, but I am made up and cannot see what is in it.')
}

/** What each of them takes where nobody has said, in kilowatts. */
const LOADS: [RegExp, string, number][] = [
  [/shower/i, 'shower', 9.5],
  [/cooker|oven|\bhob\b|\brange\b/i, 'cooker', 10],
  [/immersion|water heater/i, 'immersion', 3],
  [/charger|charge point|\bev\b|\bcar\b/i, 'ev', 7.4],
  [/heater|heating/i, 'heating', 3],
]
function* cableFor(words: string): Steps {
  const [, kind, usual]: (typeof LOADS)[number] = LOADS.find(([is]) => is.test(words)) ?? [/./, 'other', 3]
  const kw = Number(/([\d.]+)\s*kw\b/i.exec(words)?.[1]) || usual
  const length = Number(/([\d.]+)\s*(?:m|metres?|meters?)\b/i.exec(words)?.[1]) || 15
  const guessed = [!/([\d.]+)\s*kw\b/i.test(words) && `${kw} kW`, !/([\d.]+)\s*(?:m|metres?|meters?)\b/i.test(words) && `${length} m from the board`].filter((x): x is string => !!x)
  const [got] = yield { calls: [['work_out', { sum: 'circuit', kind, kw, length }]] }
  yield say(got?.wrong ? 'I could not work that out.' : `The app makes it this:\n${list((got?.text ?? '').split('\n').filter(Boolean))}`, guessed.length > 0 && `You did not say, so I took it to be ${inWords(guessed)}.`)
}

function* howTo(words: string): Steps {
  const [got] = yield { calls: [['how', { words: words.replace(/[?.!]+$/, '') }]] }
  // the likeliest of what it found, without what is only meant for an AI
  const [head, ...steps] = (got?.text ?? '').split('\n\n')[0].split('\n')
  yield steps.length ? say(`This is in the demos, under ${head.replace(/ \(in the demo.*$/, '')}:\n${some(steps.map((x) => x.replace(/^- ([^:?]*[:?])/, '**$1**')), 5)}`, 'Press **Stop** along the top to go back to your own account, and watch it under **Demos**.') : say('None of the demos says how to do that.')
}

/** Which lessons there are, or the one that it knows how to write: with a thing in it that is not so to begin with, which it is told of and puts right. */
function* aLesson(words: string, role: string): Steps {
  const { title, slides, build } = LESSON
  const [had] = yield { calls: [['lesson', { do: 'list' }]] }
  if (!had || had.wrong) return void (yield say('I could not get at the lessons just now.'))
  const there = [...new Set([...had.text.matchAll(/“([^”]+)”/g)].map((m) => m[1]))]
  const sends = /\bsend\b/i.test(words)
  if (!sends && /\b(which|what|where|any|list|show|find|many)\b/i.test(words) && !/\b(write|make)\b/i.test(words)) return void (yield say(there.length ? `${there.length === 1 ? 'There is one lesson' : `There are ${there.length} lessons`}:\n${some(there, 6)}` : 'There are no lessons yet.', 'They are under **Learning**.'))
  if (there.includes(title) && !sends) return void (yield say(`I am made up, so there is only one lesson that I know how to write, and it is there already: “${title}”. It is under **Learning**.`))
  if (!there.includes(title)) {
    yield { calls: [['lesson', { do: 'rules' }], ['lesson', { do: 'rules', build, floor: 'Ground floor' }]] }
    let [got] = yield { calls: [['lesson', LESSON]] }
    if (got?.wrong) [got] = yield { calls: [['lesson', LESSON_RIGHT]] }
    if (!got || got.wrong) return void (yield say(wouldNot(got)))
    if (!sends && role !== 'creator') return void (yield say(`I have written “${title}”, in ${slides.length} slides. Only you have it: go through it under **Learning**.`, 'Write “send the lesson” and it goes to whoever runs the app, who says whether it can be used.'))
  }
  const [sent] = yield { calls: [['lesson', { do: 'send', id: title }]] }
  if (!sent || sent.wrong) return void (yield say(sent?.text))
  yield role === 'creator' ? say(`I have written “${title}”, in ${slides.length} slides. It waits for you under **Learning**, and nobody learns from it until you say yes.`, 'I am made up, so it is the only one that I know. The real one writes what you ask it for, and says what it is not certain of.') : say(`“${title}” has gone to whoever runs the app, and to nobody else. What comes of it is under **Learning**, with yours.`)
}

const CODES = 'They say how much something found on a test matters:\n- **C1**: there is danger now, and it is made safe at once\n- **C2**: it could become dangerous, and has to be put right\n- **C3**: it is safe, and would be better changed\n- **FI**: it has to be looked into further'
const RCD = 'An RCD turns the power off very quickly if some of it is going where it should not, such as through somebody. It is one of the switches on your fuse board, or a part of each of them, and has a button on it marked **T** or **Test**.\n\nPress that button every six months. It should go off at once: push the switch back up to put it on again. If it does not go off, ask your electrician to look at it.'
const knows = (trade: boolean) =>
  `I am made up, as everybody here is, so there is not much that I know. Try one of these:\n${list(trade ? ['Put a double socket in the kitchen', 'What is wrong with the shower circuit?', 'Make a job for putting a double socket in the kitchen', 'Make a note that the loft is boarded', 'Make a gaming chair', 'Where is the fuse board?', 'What cable does a 9.5 kW shower need, 18 m from the board?', 'What is still to be done on this build?', ...(learns(useAccount.getState().me) ? ['Write a lesson on the chart at a board'] : [])] : ['What is each fuse for?', 'I would like another double socket in the kitchen', 'Make a job for putting one more light in the hall', 'Where is the fuse board?', 'What do C1, C2 and C3 mean on a report?'])}`

/** What it does about something that has been said. */
export function* answerTo({ words, pics, role }: Asked): Steps {
  const trade = role !== 'customer'
  const is = (...of: RegExp[]) => of.some((x) => x.test(words))
  const p = job()
  if (trade && is(/\b(build|add) this property\b/i, /\b(build|draw)\b.*\b(house|home|bungalow|flat|property|building)\b/i)) return yield* buildIt(words, pics)
  if (pics) yield say(`${pics === 1 ? 'Your picture has' : `Your ${pics} pictures have`} come through. I am made up, so I cannot see what is in ${pics === 1 ? 'it' : 'them'}: the real one can.`)
  if (!words) return
  if (is(/\bC1\b|\bC2\b|\bC3\b/)) return void (yield say(CODES))
  if (is(/what is an? rcd\b/i)) return void (yield say(RCD))
  if (trade && is(/\bundo\b|take (it|that|them) (back|out|away)/i)) {
    const [got] = shut() ? [] : yield { calls: [['undo', {}]] }
    return void (yield say(got && !got.wrong ? 'The last thing that was done to the build has been taken back.' : (shut() ?? 'There is nothing to take back.')))
  }
  if (is(/^\s*how (do|can|would|should) (i|we)\b/i, /^\s*how to\b/i, /what do i (need|have) to/i)) return yield* howTo(words)
  // nobody else is told that there are any
  if (is(/\blessons?\b/i) && learns(useAccount.getState().me)) return yield* aLesson(words, role)
  if (trade && is(/\b(what|which) (size )?(of )?cable\b/i, /\bcable\b.*\b(kw|need)\b/i)) return yield* cableFor(words)
  if (is(/\b(make|create|start|write|put together|show)\b[^.?!]*\bjobs?\b/i, /^\s*(a )?(new )?job\b/i)) return yield* makeJob(words, trade)
  if (trade && is(/\b(make|add|put|leave|write|take) (an?|another|this|that|it)\b.*\b(note|snag|down)\b/i, /^\s*(note|snag|to ?do)\b/i, /remind me/i)) return yield* makeNote(words)
  if (is(/\b(each|every|which) (fuse|breaker|switch)\b/i) && p) return yield* fuses(p)
  if (is(/still to be done|left to (do|be done)|what is left|to finish|\bnotes\b(?! page)/i)) return p ? yield* whatIsLeft() : void (yield say(NONE))
  const thing = THINGS.find(([x]) => x.test(words))?.[1]
  // a question about a circuit may well have the name of one of them in it
  if (thing && is(/\b(put|add|fit|install|want|need|would like|another|extra|more)\b/i) && !is(/\bcircuits?\b|\bwrong\b/i, /^\s*(what|which|why|is|are|does|do|check)\b/i)) return yield* trade ? putIn(words, thing) : wouldLike(words, thing)
  if (trade && is(/\b(make|create|design|model) (?:me |us )?(an?|another|some|these|this|two|new)\b/i) && !is(/\b(circuits?|certificates?|quotes?|jobs?|list|sense|difference|right|safe)\b/i)) return yield* makeOne()
  if (is(/\bwhere('s| is| are)\b|\bshow me\b|\btake me to\b|\bfind\b|\bopen\b|\bgo to\b/i)) return yield* findIt(words)
  if (is(/\blook\b|what can you see/i)) return yield* lookAt(words)
  if (is(/wrong|check|put(ting)? right|bs ?7671|\bregs\b|\bmet\b|fault|circuit/i)) {
    if (!trade) return void (yield say(FOR_THEM))
    if (!p) return void (yield say(NONE))
    const c = circuitSaid(p, words)
    return yield* c ? checkOne(p, c) : checkAllOf(p)
  }
  // a question about a picture has been answered by then
  if (!pics) yield say(knows(trade))
}
