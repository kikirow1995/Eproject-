// Every lesson that comes with the app, read on the build that it is shown on: everything in it is there to be found, no slide has more on it than
// can be read, and it says what it is meant to. Then what the reader will not have, how things are found by name, and where its figures come from.

import { beforeAll, describe, expect, it } from 'vitest'
import { calcCircuit, r1r2Read, zeOf } from '../elec/calc'
import { readyIds, wrongWith } from '../learn/ready'
import { EXAMPLES, exampleOf } from './examples'
import { coverOf, FIGURES, filled, findOn, lessonRules, minutesOf, MOST, readLesson, type Slide, SORTS, sumsFor, VIEW_NAMES, withFigures, type Which, type Written } from './lessons'
import { BUTTONS, CUTAWAYS, DIALS, FITTINGS, SHOWS, THINGS } from './shows'
import type { Project } from './types'

const FILES = import.meta.glob<{ default: Written }>('./lessons/*/*.ts', { eager: true })
const ALL = Object.entries(FILES).map(([path, { default: w }]) => ({ path, w, id: path.split('/').pop()!.replace('.ts', ''), sort: path.split('/')[2] }))

let home: Project
let all: Map<string, Project>
beforeAll(async () => {
  const ids = [...new Set(['home', ...ALL.map((x) => x.w.build)])] as Written['build'][]
  all = new Map(await Promise.all(ids.map(async (id) => [id, (await exampleOf(id).make()).p] as const)))
  home = all.get('home')!
}, 240000)

const words = (...of: (string | undefined)[]) => of.join(' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length

describe('the lessons that come with the app', () => {
  it('are each in the folder of a sort, by a name that can be kept', () => {
    expect(ALL.length).toBeGreaterThan(2)
    for (const { sort, id } of ALL) expect([id, SORTS as readonly string[]]).toEqual([expect.stringMatching(/^[a-z0-9-]{1,60}$/), expect.arrayContaining([sort])])
    expect(new Set(ALL.map((x) => x.id)).size).toBe(ALL.length)
    expect([...readyIds].sort()).toEqual(ALL.map((x) => x.id).sort())
    expect(new Set(ALL.map((x) => x.w.title)).size).toBe(ALL.length)
  })

  it.each(ALL.map((x) => [x.id, x] as const))('%s has nothing wrong with it on its build', async (id, { w, sort }) => {
    expect(await wrongWith(id)).toEqual([])
    const p = all.get(w.build)!
    const { lesson } = readLesson({ ...w, id, sort }, p)
    // read once more it is the same, or it would seem to have been changed for ever
    expect(readLesson(JSON.parse(JSON.stringify(lesson)) as unknown, p).lesson).toEqual(lesson)
    const long = lesson!.slides.flatMap((s, i) => {
      const f = filled(p, s)
      const n = words(f.words, f.check, f.warn)
      return n > (s.look && s.show ? 40 : 60) ? [`Slide ${i + 1} has ${n} words on it, and ${s.look && s.show ? '40 is the most with a view and a drawing' : '60 is the most'}`] : []
    })
    expect(long).toEqual([])
  })

  it.each(ALL.map((x) => [x.id, x.w] as const))('%s says what it is for, and ends with what is gone over before leaving', (_, w) => {
    expect(w.about.length).toBeGreaterThan(10)
    const last = w.slides[w.slides.length - 1]
    expect(last.title).toBe('Before you finish')
    const points = last.words.split('\n').filter((x) => x.startsWith('- '))
    expect(points.length).toBeGreaterThanOrEqual(3)
    expect(points.length).toBeLessThanOrEqual(5)
    // on nothing else is there a list of more than can be held in the head
    for (const s of w.slides) expect(s.words.split('\n').filter((x) => x.startsWith('- ')).length).toBeLessThanOrEqual(6)
  })

  it.each(ALL.map((x) => [x.id, x.w] as const))('%s is in plain words, on paper that anybody could read', (_, w) => {
    const said = JSON.stringify(w)
    expect(said).not.toMatch(/!["\s\\]|\bplease\b|\bsimply\b|\p{Extended_Pictographic}/iu)
    expect(said).not.toMatch(/https?:|www\.|@/)
    // it has to be the figure that the app works out, and not one that was typed and may be out by the time that it is read
    for (const s of w.slides) if (s.show && 'circuit' in s.show && s.show.circuit) expect(typeof s.show.circuit).toBe('string')
  })

  // how many there are on a circuit is said in words, and no figure puts it in: if the build changes, these have to
  it('count as many as there are where they find a fault by halves', () => {
    const halved = (id: string) => [...new Set(ALL.find((x) => x.id === id)!.w.slides.flatMap((s) => (s.show?.t === 'halve' ? [s.show.of] : [])))]
    const on = (circuit: string, kind: string) => home.points.filter((q) => q.kind === kind && home.circuits.find((c) => c.id === q.circuitId)?.name === circuit).length
    expect(halved('rcd-that-trips')).toEqual([on('Sockets — ground floor', 'socket2')])
    expect(JSON.stringify(ALL.find((x) => x.id === 'rcd-that-trips')!.w)).toContain(`There are ${on('Sockets — ground floor', 'socket2')} sockets on this ring`)
    expect(halved('low-insulation')).toEqual([on('Garden lights', 'bollard-light')])
  })

  // it is on the label that is drawn (src/learn/Appliances.tsx), and is what is typed to find it
  it('have the number on the label that the kettle has on its build', () => {
    const work = all.get('work')!
    expect(withFigures(work, '{number of: Kettle}')).toBe('HH-APP-055')
    expect(work.assets.filter((a) => a.tag?.endsWith('-055')).map((a) => a.name.split(',')[0]).sort()).toEqual(['Kettle', 'Office chair', 'Office desk'])
  })

  it('do not have the right answer in the same place every time', () => {
    const right = ALL.flatMap((x) => x.w.slides.flatMap((s) => (s.ask ? [s.ask.right] : [])))
    if (right.length > 4) for (const n of new Set(right)) expect([n, right.filter((x) => x === n).length / right.length]).toEqual([n, expect.closeTo(0.35, 0)])
    if (right.length > 2) expect(new Set(right).size).toBeGreaterThan(1)
  })
})

const slide = (x: object = {}) => ({ title: 'One thing', words: 'Do this, and look at that.', look: { view: 'plan' }, ...x })
const lesson = (slides: unknown[] = [], more: Record<string, unknown> = {}): unknown => ({ title: 'A lesson', about: 'What it is for', sort: 'testing', level: 1, build: 'home', slides: [...slides, ...Array.from({ length: Math.max(0, 6 - slides.length) }, () => slide())], ...more })
const wrongIn = (...slides: unknown[]) => readLesson(lesson(slides), home).wrong

describe('reading one', () => {
  it('has one that is as it should be', () => {
    const { lesson: got, wrong } = readLesson(lesson(), home)
    expect(wrong).toEqual([])
    expect(got).toMatchObject({ title: 'A lesson', sort: 'testing', level: 1, build: 'home', v: 1 })
  })

  it('takes nothing on trust, whatever it is given', () => {
    for (const x of [undefined, null, 1, 'x', [], {}, { slides: {} }, lesson([], { build: '__proto__' }), lesson([], { sort: 'constructor' }), lesson([], { level: 4 }), lesson([null, 3]), lesson([], { slides: 'many' })]) {
      const got = readLesson(x, home)
      expect([x, got.lesson, got.wrong.length > 0]).toEqual([x, undefined, true])
    }
  })

  it('keeps only what it knows, and says what it does not', () => {
    expect(wrongIn(slide({ html: '<b>x</b>' }))[0]).toMatch(/^Slide 1: nothing is known of html/)
    expect(wrongIn(slide({ look: { view: 'plan', zoom: 4 } }))[0]).toMatch(/nothing is known of zoom/)
    expect(wrongIn(slide({ look: { view: 'film' } }))[0]).toContain(VIEW_NAMES.join(', '))
    expect(readLesson(lesson([], { by: 'somebody', id: 'x'.repeat(61) }), home).lesson).toMatchObject({ id: '' })
    expect(readLesson(lesson([], { by: 'somebody' }), home).lesson).not.toHaveProperty('by')
  })

  it('has no links in it, and nothing that could be run', () => {
    for (const words of ['Go to https://a.example', 'See www.a.example', '<img src=x>', '[here](x)', 'javascript:alert(1)', 'data:text/html,x']) expect([words, wrongIn(slide({ words }))[0]]).toEqual([words, expect.stringContaining('no links or code')])
  })

  it('says slide by slide what is not on the build, and what there is instead', () => {
    expect(wrongIn(slide(), slide({ look: { view: 'room', room: 'Ballroom' } }))[0]).toMatch(/^Slide 2: there is no room called Ballroom\. There is .*Kitchen/)
    expect(wrongIn(slide({ look: { view: 'plan', floor: 'Cellar' } }))[0]).toMatch(/there is no floor called Cellar\. There is Ground floor/)
    expect(wrongIn(slide({ look: { view: 'diagram', circuit: 'Hot tub' } }))[0]).toMatch(/there is no circuit called Hot tub/)
    expect(wrongIn(slide({ look: { view: 'board', off: ['Hot tub'] } }))[0]).toMatch(/there is no circuit called Hot tub/)
    expect(wrongIn(slide({ look: { view: 'certificate', form: 'periodic-of-the-moon' } }))[0]).toMatch(/There is .*eic/)
    expect(wrongIn(slide({ look: { view: 'certificate', form: 'eic', read: ['{read zs: Cooker}'] } }))[0]).toMatch(/say which row/)
    expect(wrongIn(slide({ look: { view: 'certificate', form: 'eic', find: 'Cooker', read: ['{read r1: Cooker}'] } }))[0]).toMatch(/not been read/)
    expect(wrongIn(slide({ look: { view: 'certificate', form: 'eic', find: 'Cooker', read: ['{read zs: Cooker}'] } }))).toEqual([])
    expect(wrongIn(slide({ words: 'It reads {zs: Hot tub}.' }))[0]).toMatch(/there is no circuit called Hot tub/)
    expect(wrongIn(slide({ words: 'It reads {weight}.' }))[0]).toMatch(/there is no figure called weight/)
    expect(wrongIn(slide({ words: 'It reads {r1: Cooker}.' }))[0]).toMatch(/it is not a ring/)
    expect(wrongIn(slide({ on: [{ t: 'item', name: 'Shower', room: 'Hall' }] }))[0]).toMatch(/there is no Shower in the Hall/)
  })

  it('has something to look at on every slide, and somewhere for a ring to go', () => {
    expect(wrongIn(slide({ look: undefined }))[0]).toMatch(/nothing to look at/)
    expect(wrongIn(slide({ look: undefined, show: { t: 'kit', things: ['lock'] }, on: [{ t: 'room', name: 'Kitchen' }] }))[0]).toMatch(/no look for anything to be ringed on/)
    expect(wrongIn(slide({ look: undefined, show: { t: 'kit', things: ['lock'] } }))).toEqual([])
  })

  it('is no longer than somebody will read', () => {
    expect(wrongIn(slide({ words: 'word '.repeat(200) }))[0]).toMatch(/600 is the most/)
    expect(readLesson(lesson(Array.from({ length: 13 }, () => slide())), home).wrong[0]).toMatch(/from 6 to 12/)
    expect(readLesson({ ...(lesson() as object), slides: [slide()] }, home).wrong[0]).toMatch(/there is 1/)
  })

  it('asks no more than two things, and none before there is something to ask about', () => {
    const ask = { q: 'Which?', answers: ['This', 'That'], right: 2, why: 'Because it is.' }
    expect(wrongIn(slide(), slide(), slide({ ask }), slide({ ask }))).toEqual([])
    expect(wrongIn(slide({ ask }))[0]).toMatch(/on slide 3 at the soonest/)
    expect(wrongIn(slide(), slide(), slide({ ask }), slide({ ask }), slide({ ask }))[0]).toMatch(/2 questions in a lesson at the most/)
    expect(wrongIn(slide(), slide(), slide({ ask: { ...ask, right: 3 } }))[0]).toMatch(/which answer is right/)
    expect(wrongIn(slide(), slide(), slide({ ask: { ...ask, answers: ['Only this'] } }))[0]).toMatch(/from 2 to 4/)
  })

  it('goes over only the shape of one where there is no build to look on', () => {
    expect(readLesson(lesson([slide({ look: { view: 'room', room: 'Ballroom' }, words: 'It reads {zs: Hot tub}.' })])).wrong).toEqual([])
    expect(readLesson(lesson([slide({ words: '{weight}' })])).wrong[0]).toMatch(/no figure called weight/)
  })
})

describe('finding things by name', () => {
  const at = (w: Which) => findOn(home, w)
  it('finds each sort of thing, however its name is written', () => {
    expect(at({ t: 'room', name: 'kitchen' })).toMatchObject({ t: 'room' })
    expect(at({ t: 'board', name: 'Consumer unit' })).toEqual({ t: 'board', id: home.boards.find((b) => b.name === 'Consumer unit')!.id })
    expect(at({ t: 'circuit', name: 'cooker' })).toEqual({ t: 'circuit', id: home.circuits.find((c) => c.name === 'Cooker')!.id })
    expect(at({ t: 'item', name: 'Double socket', room: 'Kitchen', n: 1 })).toMatchObject({ t: 'point' })
    expect(at({ t: 'stairs', n: 1 })).toMatchObject({ t: 'stair' })
    expect(at({ t: 'door', room: 'Kitchen', n: 1 })).toMatchObject({ t: 'opening' })
  })

  it('counts from the left on the plan where there are several, and says so where it was not told which', () => {
    const several = at({ t: 'item', name: 'Double socket', room: 'Kitchen' })
    expect(several).toMatch(/say n, from the left/)
    const n = Number(/there are (\d+)/.exec(several as string)![1])
    const xs = Array.from({ length: n }, (_, i) => home.points.find((q) => q.id === (at({ t: 'item', name: 'Double socket', room: 'Kitchen', n: i + 1 }) as { id: string }).id)!.x)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
    expect(at({ t: 'item', name: 'Double socket', room: 'Kitchen', n: n + 1 })).toMatch(/there are only/)
  })

  it('finds the same again on the same build made afresh, where nothing goes by the same number', async () => {
    const again = (await exampleOf('home').make()).p
    expect(again.points[0].id).not.toBe(home.points[0].id)
    for (const { id, w, sort } of ALL.filter((x) => x.w.build === 'home')) expect([id, readLesson({ ...w, id, sort }, again).wrong]).toEqual([id, []])
  }, 120000)
})

describe('figures in the words', () => {
  const ring = 'Sockets — ground floor'
  const c = (name: string) => home.circuits.find((x) => x.name === name)!
  it('are what the app itself works out for that build', () => {
    const r = calcCircuit(home, c(ring))
    expect(withFigures(home, `{r1: ${ring}} and {rn: ${ring}}, {r2: ${ring}}`)).toBe(`${r.ring!.r1.toFixed(2)} Ω and ${r.ring!.rn.toFixed(2)} Ω, ${r.ring!.r2.toFixed(2)} Ω`)
    expect(withFigures(home, `{r1r2: ${ring}} {zs: Cooker} {max zs: Cooker} {ze}`)).toBe(`${r1r2Read(r)!.toFixed(2)} Ω ${calcCircuit(home, c('Cooker')).zsExpected!.toFixed(2)} Ω ${calcCircuit(home, c('Cooker')).zsMax!.toFixed(2)} Ω ${zeOf(home).z!.toFixed(2)} Ω`)
    expect(withFigures(home, `{read r1: ${ring}}`)).toBe(`${c(ring).test.r1!.toFixed(2)} Ω`)
    expect(sumsFor(home, { t: 'ring', step: 'ends', circuit: ring })).toEqual({ r1: r.ring!.r1, rn: r.ring!.rn, r2: r.ring!.r2 })
  })

  it('are what is to be read at one thing, and not only at the end of its circuit', () => {
    const q = home.points.find((x) => x.label === 'Study socket 1')!
    const far = Number(withFigures(home, `{r1r2: ${ring}}`).split(' ')[0])
    const [r12, zs] = ['r1r2 at', 'zs at'].map((f) => Number(withFigures(home, `{${f}: Study socket 1}`).split(' ')[0]))
    expect(r12).toBeLessThan(far)
    expect(zs).toBeCloseTo(r12 + zeOf(home).z!, 1)
    expect(withFigures(home, '{read zs at: Study socket 1}')).toBe(`${q.test!.zs!.toFixed(2)} Ω`)
    expect(wrongIn(slide({ words: 'It reads {zs at: Hot tub}.' }))[0]).toMatch(/there is no Hot tub/)
    expect(wrongIn(slide({ words: 'It reads {zs at}.' }))[0]).toMatch(/say which item/)
  })

  it('are of an appliance, as its plate and its last test have them', () => {
    const kettle = home.assets.find((a) => a.name === 'Kettle')!
    expect(withFigures(home, '{number of: Kettle}: {watts of: Kettle}, {fuse of: Kettle}')).toBe(`${kettle.tag}: ${kettle.elec!.watts} W, ${kettle.elec!.fuse} A`)
    expect(withFigures(home, '{amps of: Kettle}, {amps of: Toaster}, {amps of: Floor lamp}')).toBe('13 A, 3.9 A, 0.05 A')
    expect(withFigures(home, '{read earth of: Kettle}, {read ir of: Kettle}')).toBe(`${kettle.pat[0].earthOhm!.toFixed(2)} Ω, ${kettle.pat[0].irMOhm} MΩ`)
    expect(wrongIn(slide({ words: 'It takes {watts of: Sofa}.' }))[0]).toMatch(/not known/)
    expect(wrongIn(slide({ words: 'It takes {watts of}.' }))[0]).toMatch(/say which asset/)
  })

  it('can each be had for something on one of the builds', async () => {
    const builds = [...all.values(), ...(await Promise.all(EXAMPLES.filter((e) => !all.has(e.id) && e.id !== 'plots').map(async (e) => (await e.make()).p)))]
    const got = (f: { of: string }, name: string) => builds.some((p) => (f.of === 'build' ? [''] : f.of === 'item' ? p.points.flatMap((q) => (q.circuitId && q.label ? [`: ${q.label}`] : [])).slice(0, 60) : f.of === 'asset' ? p.assets.filter((a) => a.elec).map((a) => `: ${a.name}`) : (f.of === 'board' ? p.boards : p.circuits).map((x) => `: ${x.name}`)).some((of) => withFigures(p, `{${name}${of}}`) !== '—'))
    expect(Object.entries(FIGURES).filter(([name, f]) => !got(f, name)).map(([name]) => name)).toEqual([])
  }, 240000)

  it('are left as they are in what is not words', () => {
    expect(filled(home, { a: ['{ze}'], n: 4, yes: true, none: undefined })).toEqual({ a: [`${zeOf(home).z!.toFixed(2)} Ω`], n: 4, yes: true, none: undefined })
  })
})

describe('what is told of one', () => {
  const l = (slides: Slide[], cover?: number) => ({ slides, cover })
  it('is about how long it takes, in whole minutes', () => {
    for (const { id, w } of ALL) expect([id, minutesOf(w)]).toEqual([id, expect.closeTo(5, -1)])
    expect(minutesOf({ slides: [] })).toBe(1)
  })
  it('has the picture that it was given, or the first that says something', () => {
    const [plain, look, kit, meter] = [{ title: 'a', words: 'b' }, slide() as Slide, { ...slide(), look: undefined, show: { t: 'kit', things: ['lock'] } } as Slide, { ...slide(), show: { t: 'meter', dial: 'volts' } } as Slide]
    expect(coverOf(l([kit, look, meter], 2))).toBe(1)
    expect(coverOf(l([kit, look, meter]))).toBe(2)
    expect(coverOf(l([kit, look]))).toBe(1)
    expect(coverOf(l([plain], 9))).toBe(0)
  })
})

describe('how one is written, for the AI', () => {
  it('has everything that may be asked for in it, and is no longer than it has to be', async () => {
    const rules = await lessonRules()
    // the bar over a slide has room for so much on a phone on its side
    expect(rules).toContain('{ title: up to 28 letters')
    for (const x of [...SORTS, ...VIEW_NAMES, ...Object.keys(SHOWS), ...Object.keys(DIALS), ...Object.keys(FITTINGS), ...Object.keys(THINGS), ...Object.keys(CUTAWAYS), ...BUTTONS, ...Object.keys(FIGURES), ...EXAMPLES.map((e) => e.id)]) expect(rules).toContain(x)
    for (const n of [MOST.slides, MOST.asks]) expect(rules).toContain(String(n))
    expect(rules.length).toBeLessThan(16000)
    const on = await lessonRules(home)
    expect(on).toContain('Consumer unit')
    expect(await lessonRules(home, 'Ground floor')).toMatch(/Kitchen/)
    expect(await lessonRules(home, 'Cellar')).toMatch(/There is/)
  })
})
