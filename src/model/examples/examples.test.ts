// Every build that the app comes with is what it says it is: finished, with nothing wrong in it, and nobody real on it. They are
// made afresh each time one is opened, with days counted back from today, so each is tried on three days: on today, on New Year's
// Day, and on the last day of a February that has one more.

import { existsSync, readFileSync, statSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { checkCertificate } from '../../certs/check'
import { formOf } from '../../certs/forms'
import { addMonths } from '../../certs/due'
import { allItems, askedFor, askKey, blank, boards, chkKey, hasSigned, partsOn, rolesOn, rows, tblKey } from '../../certs/schema'
import { boardDemand, calcAll, incomingRating } from '../../elec/calc'
import { intakeIssues } from '../../elec/intake'
import { siteFaults } from '../../elec/faults'
import { boardLeft, testSteps } from '../../elec/readings'
import { cableLength, routeOf } from '../../elec/routes'
import { fromSite, pointInPoly, roomAt as roomIn, roomForItem, toSite, v } from '../../geom/geom'
import { ALEX, madeFirm, ROBIN } from '../../tour/firm'
import { hasBath, pointKind } from '../catalog'
import { circuitRef, sameWay, waysUsed } from '../ops'
import { papersOf } from '../papers'
import { pictureIds } from '../photos'
import { overall } from '../progress'
import { addDays } from '../quote'
import { groundAt } from '../ground'
import { type ModelSpec, onRegister, shelfNow } from '../library'
import { isGarageDoor } from '../openstyles'
import { onRoad } from '../site'
import { migrate } from '../store'
import type { Asset, Building, Certificate, ID, Level, Project } from '../types'
import { CARTER, carter } from './carter'
import { type Example, EXAMPLES, exampleOf, type Made } from './index'

const DAYS = { today: new Date(), 'New Year’s Day': new Date('2028-01-01T10:00:00Z'), 'the end of a leap February': new Date('2028-02-29T10:00:00Z') }
const iso = (d: Date) => d.toISOString().slice(0, 10)

/** Nobody at Carter Electrical works at a weekend. */
const weekday = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00`).getDay() % 6 !== 0

/** All that is said on a build, without its signatures. */
const said = (p: Project) => JSON.stringify(p).replace(/data:image[^"]+/g, '')

/** The two who work at Carter Electrical: nobody else has tested anything. */
const OURS = [ALEX.name, ROBIN.name]

/** The one thing that is meant to be wrong, in the house that everybody can have. It is looked for by itself, further on. */
const LOOSE = /Workbench socket|Garage sockets/
/** The same, by the build. Where the work is still going on there is a socket too near the sink, and a snag that says it is to be moved. */
const MEANT: Partial<Record<Example['id'], RegExp>> = { house: LOOSE, trade: /^Kitchen worktop 2/ }

/** Whether a circuit has been tested again since a certificate for it went out: the job has the later readings then, and the certificate its own. */
const testedSince = (p: Project, c: Certificate, circuit: ID) => (p.circuits.find((k) => k.id === circuit)?.test.date ?? '') > (c.issued ?? '9')

/** What the lists on some certificates ask after, and none of these places has: a second source of supply, one battery for the whole building, an alarm that rings somewhere else. */
const NOT_THERE = /alternative s|generat|prosumer|secondary batter|central battery|receiving centre|printers/i

/** What a certificate says that is not so, in words. */
function certified(p: Project): string[] {
  const out: string[] = []
  const say = (ok: unknown, what: string) => void (ok || out.push(what))
  const levelOf = (x: { buildingId: ID; levelId: ID }) => p.buildings.find((b) => b.id === x.buildingId)!.levels.find((l) => l.id === x.levelId)!
  for (const c of p.certificates) {
    for (const x of c.covers ?? []) say(!testedSince(p, c, x) || p.certificates.some((o) => o.issued && o.covers?.includes(x) && !testedSince(p, o, x)), `${c.number} is older than its readings`)
    if (c.status !== 'issued') continue
    const d = c.data
    // the main switch is that of the board where the supply to its circuits comes in, and not the first one that there is
    const first = p.boards.find((b) => b.fedBy === 'origin' && p.circuits.some((k) => k.boardId === b.id && c.covers?.includes(k.id)))
    const building = p.buildings.find((b) => b.id === first?.buildingId)
    const where = first && building && [building.grounds ? building.name : roomForItem(levelOf(first), first)!.name, ...(building.name.startsWith('Plot') ? [building.name] : [])]
    if (first && 'mainRating' in d) say(d.mainRating === String(first.mainRating) && where!.every((w) => String(d.mainLocation).includes(w)), `${c.number} has ${d.mainRating} A in ${d.mainLocation}, and it is about ${first.name}`)
    // one cable read by one instrument on one day has one reading, whichever certificate it is on
    for (const r of rows(d, 'cables'))
      for (const [no] of r.notes.matchAll(/\b[A-Z]{2,4}-\d{4}\b/g)) {
        const [k] = boards(p.certificates.find((o) => o.number === no)?.data ?? {}).flatMap((b) => b.circuits)
        say(k && r.cont === k.r1r2 && r.ir === k.irLE, `${c.number} has ${r.cont} Ω and ${r.ir} MΩ for ${r.circuit}, and ${no} has ${k?.r1r2} Ω and ${k?.irLE} MΩ`)
      }
    // a charger is on the circuit that it is said to be on
    const its = c.formId === 'ev' && p.circuits.find((k) => k.id === p.points.find((x) => x.id === d.of || x.id === p.assets.find((a) => a.id === d.of)?.pointId)?.circuitId)
    if (c.formId === 'ev') say(its && d.circuitRef === `${p.boards.length > 1 ? `${p.boards.find((b) => b.id === its.boardId)!.name} · ` : ''}${circuitRef(p, its)}. ${its.name}`, `${c.number} is for ${d.circuitRef}, and its charger is not on that`)
    for (const k of p.circuits) say(!`${d.agreedLimitations} ${d.operationalLimitations}`.includes(k.name), `${c.number} says that something was left out of the test of ${k.name}, which has every reading`)
    // what was found on the days of a report and put right there and then is told of on it, though it has no code any more
    if (c.formId === 'eicr') for (const o of p.observations) say(!o.resolved || o.created.slice(0, 10) < String(d.inspDateFrom) || /while we were there/.test(String(d.generalCondition)), `${c.number} says nothing of what was put right on the day: ${o.text}`)
    // nor can two points have been opened where there is only one
    if (/two points on every circuit/i.test(JSON.stringify(d))) for (const k of p.circuits) say(p.points.filter((x) => x.circuitId === k.id).length !== 1, `${c.number} says that two points were opened on every circuit, and ${k.name} has one`)
    // another certificate that it speaks of is one of those on the job
    for (const [no] of JSON.stringify(d).matchAll(/\b[A-Z]{2,4}-\d{4}\b/g)) say(p.certificates.some((o) => o.number === no), `${c.number} speaks of ${no}, and there is none of that number`)
    // no tick stands beside what there is none of here, and what an item asks for is there with its tick. The rooms for generators are asked after in one breath with those for plant and for boards
    const plant = p.buildings.some((b) => b.levels.some((l) => l.rooms.some((r) => r.type === 'plant')))
    const bath = p.points.some((x) => c.covers?.includes(x.circuitId ?? '') && hasBath(roomForItem(levelOf(x), x)?.type))
    for (const sec of partsOn(formOf(c)!, d))
      if (sec.kind === 'checklist')
        for (const i of allItems(sec, d)) {
          if (i.head || d[chkKey(sec.id, i.no)] !== '✓') continue
          say((!NOT_THERE.test(i.text) || (plant && /plant and switch rooms/.test(i.text))) && (bath || !/bath or shower/.test(i.text)), `${c.number} has a tick for “${i.text}”`)
          say(!i.asks || d[askKey(sec.id, i.no)], `${c.number} says nothing of “${i.asks}”, under “${i.text}”`)
        }
    // that sort of system has an alarm in every room that people sit in
    if (d.fireCategoryDom === 'LD2') for (const b of p.buildings) for (const l of b.levels) for (const r of l.rooms) say(r.type !== 'living' || p.points.some((x) => /^(smoke|heat)$/.test(x.kind) && levelOf(x) === l && roomForItem(l, x) === r), `${c.number} says LD2, and there is no alarm in the ${r.name}`)
  }
  return out
}

/** What is somewhere that nobody would have put it, in words: a socket in a window, a cable under somebody's floor. */
function misplaced(p: Project): string[] {
  const out: string[] = []
  for (const b of p.buildings)
    for (const l of b.levels)
      for (const x of p.points) {
        if (x.levelId !== l.id || pointKind(x.kind).mount !== 'wall') continue
        const o = l.openings.find((o) => {
          const [along, off] = [(x.x - o.x) * Math.cos(o.angle) + (x.y - o.y) * Math.sin(o.angle), (x.y - o.y) * Math.cos(o.angle) - (x.x - o.x) * Math.sin(o.angle)]
          return Math.abs(off) < 0.2 && Math.abs(along) < o.width / 2 && x.h > o.sill && x.h < o.sill + o.height
        })
        if (o) out.push(`${x.label || x.kind} is in a ${o.kind} of ${b.name}, ${l.name}`)
      }
  for (const k of p.cables) {
    const { path, issues, outdoor, outside } = routeOf(p, k)
    const c = p.circuits.find((c) => c.id === k.circuitId)!
    const name = `a cable of ${c.name}`
    for (const i of issues) out.push(`${name}: ${i.text}`)
    // what goes in the ground is rated for that, and is down as it on the certificate
    const ground = ({ duct: 'D1', buried: 'D2' } as Record<string, string>)[outside]
    if (outdoor && ground && c.method !== ground) out.push(`${name} goes in the ground, which is method ${ground}, and it is down as ${c.method}`)
    // a building that it goes to or comes from is the only one that it can be under
    const ends = [k.a, k.b].map((n) => (n.t === 'b' ? p.boards : p.points).find((x) => x.id === n.id)!.buildingId)
    for (const b of p.buildings) {
      if (b.grounds || ends.includes(b.id)) continue
      const low = path.some((q, i) => {
        if (!i || q.y > -0.1 || path[i - 1].y > -0.1) return false
        const steps = Math.ceil(Math.hypot(q.x - path[i - 1].x, q.z - path[i - 1].z) / 0.25)
        return Array.from({ length: steps }, (_, n) => (n + 0.5) / steps).some((t) => b.levels[0].rooms.some((r) => pointInPoly(fromSite(b, v(path[i - 1].x + (q.x - path[i - 1].x) * t, path[i - 1].z + (q.z - path[i - 1].z) * t)), r.poly)))
      })
      if (low) out.push(`${name} goes under ${b.name}`)
    }
  }
  for (const c of p.circuits) if (c.kind === 'ev' && !(c.rcd && c.rcdType === 'B')) out.push(`${c.name} has an RCD that a car could blind`)
  return out
}

/** Whatever is not as it should be on a build, in words. `done`: it is said to be finished, so all of it has to be there. */
function wrong(p: Project, id: Example['id'], today: string): string[] {
  const out: string[] = []
  const say = (ok: unknown, what: string) => void (ok || out.push(what))
  const done = id !== 'trade'

  // wired, tested and right
  const byData = p.points.some((x) => x.kind === 'data-cabinet' && /over their data cables/.test(x.notes))
  for (const x of p.points) say(x.circuitId || (byData && /^(data|wap|cctv)$/.test(x.kind)), `${x.label || x.kind} is on no circuit, and nothing says what feeds it`)
  // what is only good to know is said of a good job too. What is to be put right or checked has to be mended, or ticked with the reason for it
  for (const f of siteFaults(p)) if ((f.level !== 'info' || (done && f.group === 'unfinished')) && !MEANT[id]?.test(f.title)) say(false, `${f.level} · ${f.title} · ${f.where}: ${f.text}`)
  for (const r of calcAll(p).values()) {
    if (!done && !r.circuit.test.date) continue
    for (const s of testSteps(r)) say(s.done || s.extra, `${r.circuit.name}: no ${s.label}`)
    say(r.circuit.test.date && r.circuit.test.date <= today, `${r.circuit.name} was tested on no day, or on one to come`)
  }
  for (const b of p.boards) if (done || p.circuits.some((c) => c.boardId === b.id && c.test.date)) for (const x of boardLeft(p, b)) say(false, `${b.name}: ${x}`)
  for (const b of p.boards) {
    const [need, have, ways] = [boardDemand(p, b.id).diversified, incomingRating(p, b.id)!, waysUsed(p, b)]
    say(need <= have + 0.5, `${b.name} wants ${Math.round(need)} A of ${have} A`)
    say(ways.used <= ways.of, `${b.name} has ${ways.used} ways used of ${ways.of}`)
    say(b.spd || b.fedBy !== 'origin', `${b.name} has no surge protection`)
  }
  for (const c of p.circuits) say(!sameWay(p, c).length, `${c.name} is on a way with another`)
  for (const i of intakeIssues(p.supply)) say(i.level === 'info', `the supply: ${i.text}`)
  say(p.observations.filter((o) => !o.resolved).length === (id === 'house' ? 1 : 0), 'something is still to be put right')
  out.push(...misplaced(p))

  // certified
  if (done) say(p.certificates.length, 'no certificate')
  out.push(...amiss(p, today, (text) => id === 'house' && LOOSE.test(text), !done))
  out.push(...certified(p))

  // on the register
  const tags = new Set<string>()
  for (const a of p.assets) {
    say(a.tag && !tags.has(a.tag), `${a.name}: ${a.tag || 'no code'}, twice or not at all`)
    // what is on the shelf has its name there
    for (const x of a.lib ? [] : [a.name, `${a.make} ${a.model}`]) say(!/\b([a-z]\w{2,})\b.*\b\1\b/i.test(x), `${a.tag}, ${x}: the same word twice`)
    tags.add(a.tag)
    // furniture has a number to be found by, and that is all
    if (!onRegister(a)) continue
    if (!done && !a.installed) continue
    say(a.make && a.model && a.serial, `${a.tag} ${a.name} has no make, model or number`)
    say(a.installed && a.installed <= today && a.lastService && a.lastService <= today && a.nextDue > today, `${a.tag} ${a.name}: in on ${a.installed}, looked at on ${a.lastService}, due on ${a.nextDue}`)
    for (const r of a.pat) say(OURS.includes(r.by) && weekday(r.date), `${a.tag} ${a.name} was tested by ${r.by} on ${r.date}`)
    if (!a.elec) continue
    // one that was here already, and was looked at while they were, has a test to show for it
    if (a.lastService > a.installed && a.lastService >= p.progress!.start!) say(a.pat[0]?.date === a.lastService, `${a.tag} ${a.name} was looked at on ${a.lastService}, and has no test of that day`)
    // an oven and a hob are wired in: there is a circuit that they are on, in their own house, and no plug on them to be looked at
    const its = p.boards.find((b) => b.id === p.circuits.find((c) => c.id === a.circuitId)?.boardId)
    if (/^(oven|hob-induction)$/.test(a.lib ?? '')) say(a.elec.plug === false && its?.buildingId === a.buildingId, `${a.tag} ${a.name} is not wired in where it stands`)
    if (a.elec.plug === false) say(its && a.pat.every((r) => r.plug === undefined && r.fuse === 'N/A'), `${a.tag} ${a.name} is wired in, and has a plug or no circuit`)
  }

  // written up
  const notes = p.notebook ?? []
  say(notes.length >= 3 && notes.some((n) => n.client) && notes.every((n) => n.text.trim() && n.created.slice(0, 10) <= today), 'fewer than three notes, or none for the client')
  for (const n of notes) for (const on of [n.created, n.doneAt]) say(!on || weekday(on), `“${n.text}” is of ${on}, a weekend`)
  for (const n of notes) say(!/\bthe same day\b/.test(n.text) || n.doneAt?.slice(0, 10) === n.created.slice(0, 10), `“${n.text}” was done on ${n.doneAt}, and written on ${n.created}`)
  if (done) say(!notes.some((n) => (n.kind === 'snag' || n.kind === 'waiting' || n.kind === 'todo') && !n.done), 'something noted is still to be done')
  say((p.photos ?? []).length >= 3 && p.photos!.every((x) => x.caption), 'fewer than three photos, or one with nothing said of it')
  say(p.explains?.length && p.explains.every((e) => e.steps.length > 1 && e.steps.every((s) => s.words && s.marks.length)), 'nothing explained in steps')
  if (done) say(p.explains?.some((e) => e.client), 'nothing explained to the client')

  // priced
  const papers = papersOf(p)
  say(papers.some((q) => q.accepted), 'no quote that was accepted')
  say(papers.some((q) => q.invoice?.sent), 'no invoice')
  for (const q of papers) {
    say(!q.held || q.held.by, `${q.number || q.invoice?.number} is nobody's`)
    say((q.sent?.total ?? 1) > 0 && (q.invoice?.sent ? (q.invoice.total ?? 0) > 0 : true), `${q.number || q.invoice?.number} comes to nothing`)
    for (const at of [q.sent?.at, q.accepted, q.invoice?.sent]) say(!at || (at <= today && weekday(at)), `${q.number || q.invoice?.number} is dated ${at}`)
  }

  // how it went
  const pr = p.progress
  say(pr && pr.days.length >= 5 && pr.days.every((d, i) => d.notes && d.date <= today && (!i || d.date > pr.days[i - 1].date)), 'no log, or one out of order')
  say(pr && (!done || (pr.stages.every((s) => s.done === 100) && overall(pr) === 100 && pr.days.at(-1)?.overall === 100)), `${pr ? overall(pr) : 0} per cent done`)
  for (const d of pr?.days ?? []) say(weekday(d.date), `worked on ${d.date}, a weekend`)
  for (const [at] of said(p).matchAll(/\d{4}-\d\d-\d\dT[\d:.]+Z/g)) say(Date.parse(at) <= Date.now(), `something is of ${at}, which is still to come`)

  out.push(...real(p, today))
  say(said(p).length < 600_000, `${Math.round(said(p).length / 1000)} kB`)
  say(p.example === id, 'not marked for what it is')
  return [...new Set(out)]
}

/** What there is to be said of the certificates on a job: before they were issued, and since. */
function amiss(p: Project, today: string, meant: (text: string) => boolean = () => false, begun = false): string[] {
  const out: string[] = []
  const say = (ok: unknown, what: string) => void (ok || out.push(what))
  for (const c of p.certificates) {
    if (begun && c.status === 'draft') continue
    if (c.status !== 'issued' || !c.issued || c.issued > today) out.push(`${c.number} is not issued`)
    const form = formOf(c)!
    const before = checkCertificate(form, { ...c, status: 'draft', issued: undefined, snapshot: undefined }, p, c.issued, CARTER)
    // where all of it has been tested again since, what the job has is not what this one was filled from, and it keeps the readings of its own day
    const later = !!c.covers?.length && c.covers.every((x) => testedSince(p, c, x))
    // nor is one thing on a list, where a new one in its place was tested after that day
    const again = rows(c.data, 'items').filter((r) => (p.assets.find((a) => a.id === r.rid)?.pat?.[0]?.date ?? '') > c.issued!).length
    const since = again ? new RegExp(`: ${again === 1 ? 'one has' : `${again} have`} been tested since it was filled in\\.$`) : undefined
    for (const [when, list] of [['before it was issued', before], ['since', checkCertificate(form, c, p, today, CARTER)]] as const) for (const { text } of list) if (!meant(text) && !since?.test(text) && !(later && /^Something in the build has changed/.test(text))) out.push(`${c.number} ${when}: ${text}`)
    say(!c.issued || weekday(c.issued), `${c.number} was issued on ${c.issued}, a weekend`)
    // whoever has to turn it off can find it: it is in a room that has a name or, out of doors, beside something
    for (const at of [...boards(c.data).map(({ f }) => f.location), ...('mainLocation' in c.data ? [String(c.data.mainLocation)] : [])]) say(!/^((ground|first|second) floor|site grounds)$/i.test(at), `${c.number} says no more of where a board is than “${at}”`)
    // a report is signed by whoever tested, and by whoever lets it out
    if (c.formId === 'eicr') for (const sec of partsOn(form, c.data)) if (sec.kind === 'signatures') for (const r of rolesOn(sec, c.data)) say(hasSigned(r, c.data), `${c.number}: nobody has signed for “${r.label}”`)
    // nobody can tick how a cable runs that they never saw: nothing was opened up, and the form itself says that what is hidden was not looked at
    const lines = partsOn(form, c.data).flatMap((sec) => (sec.kind === 'checklist' ? allItems(sec, c.data).filter((i) => !i.head).map((i) => ({ at: `${sec.id}:${i.no}`, text: i.text })) : []))
    for (const { at, text } of lines) say(!/see extent and limitations/.test(text) || c.data[`chk:${at}`] !== '✓', `${c.number} has a tick for “${text}”, which nobody saw`)
    // how many connections were looked at is asked for on the list, and is said under the extent
    if (partsOn(form, c.data).some((sec) => sec.kind === 'checklist' && allItems(sec, c.data).some((i) => /sampling as stated in the extent/.test(i.text)))) say(/was opened to look at/.test(String(c.data.extent)), `${c.number} does not say how much of it was opened to look at the connections`)
    // what is put down by hand is on a line that is there: the number that one is printed with is not always the one that it is kept by
    for (const [k, v] of Object.entries(c.data)) if (/^(chk|ask|rem):/.test(k)) say(lines.some((x) => x.at === k.slice(4)), `${c.number} has “${String(v)}” down for ${k.slice(4)}, and there is no such line on it`)
    // no box is left open, but for how to reach somebody who is on a copy that anybody can have, and what was done about something that has nothing wrong with it
    for (const sec of partsOn(form, c.data)) {
      if (sec.kind === 'fields') for (const f of askedFor(sec.fields, c.data)) if ((f.type === 'check' ? c.data[f.id] === undefined : blank(c.data[f.id])) && !/^client(Phone|Email)$/.test(f.id)) out.push(`${c.number}: nothing under “${f.label}”`)
      if (sec.kind === 'table') for (const r of rows(c.data, sec.id)) for (const col of sec.columns) if (!r[col.id] && !/notes/.test(col.id) && !(col.id === 'action' && r.result === 'Pass')) out.push(`${c.number}: nothing under “${col.label}” of ${sec.title}`)
    }
  }
  return out
}

/** An address, a number to ring or a day on a job that could be somebody's: there is none. */
function real(p: Project, today: string): string[] {
  const words = said(p)
  const all = (like: RegExp, fine: (x: string) => boolean) => [...words.matchAll(like)].flatMap(([x]) => (fine(x) ? [] : [x]))
  return [
    ...all(/[\w.+-]+@[\w-]+(\.[\w-]+)*/g, (x) => /(\.example|@example\.com)$/.test(x)),
    ...all(/(?<![\d.\w-])0\d{2,4}[ -]?\d{3}[ -]?\d{3,4}(?![\d\w-])/g, (x) => /^01632 960 ?\d{3}$/.test(x)),
    ...all(/(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/g, (x) => x > addDays(today, -366 * 12) && x < addDays(today, 366 * 11)),
  ]
}

/** How big a JPEG is, out of its own head. */
function sizeOf(file: string): [number, number] {
  const b = readFileSync(file)
  let i = 2
  while (i < b.length) {
    const [mark, long] = [b[i + 1], b.readUInt16BE(i + 2)]
    if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]
    i += 2 + long
  }
  return [0, 0]
}

for (const [when, on] of Object.entries(DAYS)) {
  describe(`the builds, on ${when}`, () => {
    const made = new Map<Example['id'], Made>()
    beforeAll(async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: on })
      for (const x of EXAMPLES) made.set(x.id, await x.make())
    }, 60_000)
    afterAll(() => void vi.useRealTimers())

    it.each(EXAMPLES.map((x) => x.id))('%s is as it is said to be, and still is once it has been opened', (id) => {
      const { p } = made.get(id)!
      expect(wrong(p, id, iso(on))).toEqual([])
      expect(wrong(migrate(structuredClone(p)), id, iso(on))).toEqual([])
    })

    it('has the other places of the people at the offices with them, each with a good report that is not up yet', () => {
      const more = made.get('work')!.more!
      expect(more).toHaveLength(11)
      for (const p of more) {
        expect([p.name, ...amiss(p, iso(on)), ...real(p, iso(on))]).toEqual([p.name])
        expect(p).toMatchObject({ only: 'certs', example: 'work', client: made.get('work')!.p.client })
        const [report] = p.certificates
        expect(report.data).toMatchObject({ overall: 'SATISFACTORY', siteAddress: expect.stringContaining(p.siteAddress.split('\n')[0]) })
        expect(String(report.data.nextInspectionDate) > iso(on)).toBe(true)
      }
    })

    it('keeps one thing wrong in the house that everybody can have, and only one', () => {
      const { p } = made.get('house')!
      const bench = p.points.find((x) => x.label === 'Workbench socket')!
      expect(p.observations.filter((o) => !o.resolved)).toMatchObject([{ code: 'C2', on: { t: 'point', id: bench.id } }])
      // it is said once: what the readings say of it by themselves is the same place, and is what the observation was written about
      expect(siteFaults(p).filter((f) => f.level !== 'info').map((f) => f.group)).toEqual(['observation'])
      const between = siteFaults({ ...p, observations: [] }).find((f) => f.kind === 'f:high')?.cableIds ?? []
      expect(p.cables.filter((k) => between.includes(k.id)).some((k) => k.a.id === bench.id || k.b.id === bench.id)).toBe(true)
      // the report has it against the connections, and nothing else on it is marked
      const report = p.certificates.find((c) => c.formId === 'eicr')!
      const marked = partsOn(formOf(report)!, report.data).flatMap((sec) => (sec.kind === 'checklist' ? allItems(sec, report.data).filter((i) => /^(C\d|FI)$/.test(String(report.data[chkKey(sec.id, i.no)]))) : []))
      expect(marked.map((i) => i.text)).toEqual([expect.stringMatching(/^Connections soundly made/)])
      expect(report.data.overall).toBe('UNSATISFACTORY')
    })

    it('has no number twice among them, of a certificate, a quote or an invoice', () => {
      const all = [...made.values()].flatMap(({ p, more = [] }) => [p, ...more])
      const numbers = all.flatMap((p) => [...p.certificates.map((c) => c.number), ...papersOf(p).flatMap((q) => [...(q.direct ? [] : [q.number]), ...(q.invoice ? [q.invoice.number] : [])])])
      expect(numbers.filter((n, i) => numbers.indexOf(n) !== i)).toEqual([])
    })

    it('gives the numbers out in the order of the days', () => {
      for (const { p, more = [] } of made.values()) {
        const certs = [p, ...more].flatMap((x) => x.certificates).filter((c) => c.issued)
        const byNumber = [...certs].sort((a, b) => a.number.slice(-4).localeCompare(b.number.slice(-4)))
        expect(byNumber.map((c) => c.issued)).toEqual(certs.map((c) => c.issued).sort())
      }
    })
  })
}

describe('the pictures on the builds', () => {
  it('are all there, small, and the size that is said', async () => {
    for (const x of EXAMPLES) {
      const { p, pics } = await x.make()
      const sizes = new Map([...(p.photos ?? []), ...(p.explains ?? []).flatMap((e) => e.steps.map((s) => ({ id: s.pic, w: s.w, h: s.h })))].map((q) => [q.id, [q.w, q.h]]))
      for (const id of pictureIds(p)) {
        const file = `public/demos/${pics[id]}`
        expect(existsSync(file), file).toBe(true)
        expect(statSync(file).size, file).toBeLessThan(150_000)
        if (sizes.has(id)) expect(sizeOf(file), file).toEqual(sizes.get(id))
      }
    }
  })

  it('show a board only where it is: the address is on its lid', async () => {
    const at = new Map<string, Set<string>>()
    for (const x of EXAMPLES) {
      const { p, pics } = await x.make()
      for (const file of Object.values(pics)) if (file.startsWith('board-')) at.set(file, (at.get(file) ?? new Set()).add(p.siteAddress))
    }
    expect([...at].filter(([, places]) => places.size > 1)).toEqual([])
    expect(at.size).toBeGreaterThan(4)
  })
})

describe('the company whose work they are', () => {
  it('is the one in the demos', () => {
    const { settings } = madeFirm()
    const ours = carter({ cert: settings.certSeq, quote: settings.trade!.quoteSeq, invoice: settings.trade!.invoiceSeq })
    expect(ours.settings.company).toEqual(settings.company)
    expect(ours.settings.engineers).toEqual(settings.engineers)
    expect(ours.settings.instruments).toEqual(settings.instruments)
    expect(ours.trade).toEqual({ ...settings.trade, prices: {} })
  })
})

describe('the ground round them', () => {
  it.each(EXAMPLES.map((x) => x.id))('of %s is laid outside every door, so that nobody comes out on to bare earth', async (id) => {
    const { p } = await exampleOf(id).make()
    const bare: string[] = []
    for (const b of p.buildings.filter((x) => !x.grounds))
      for (const o of b.levels[0].openings) {
        const out = [0.6, -0.6].map((d) => v(o.x - Math.sin(o.angle) * d, o.y + Math.cos(o.angle) * d)).filter((q) => !roomIn(b.levels[0], q))
        if (o.kind === 'window' || out.length !== 1) continue
        const at = toSite(b, out[0])
        if (!/paving|patio|gravel|decking|steps/.test(groundAt(p, at)?.g.kind ?? '') && !p.roads?.some((r) => onRoad(r, at))) bare.push(`${b.name}: the door at ${o.x}, ${o.y}`)
      }
    expect(bare).toEqual([])
  })
})

describe('the furniture', () => {
  type Box = [x0: number, y0: number, x1: number, y1: number]
  /** The floor that it takes up: its width runs the way that it is turned. */
  const boxOf = (a: Asset, less = 0): Box => {
    const [x, y] = Math.abs(Math.cos(a.angle)) > 0.5 ? [a.w / 2, a.d / 2] : [a.d / 2, a.w / 2]
    return [a.x - x + less, a.y - y + less, a.x + x - less, a.y + y - less]
  }
  const meets = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
  const roomAt = (l: Level, x: number, y: number) => l.rooms.find((r) => pointInPoly(v(x, y), r.poly))
  /** What it is put on or against. A rug is under other things. */
  const on = (a: Asset) => (a.ht < 0.05 ? 'under' : (shelfNow().get(a.lib!)!.spec as ModelSpec).stands)

  /** What does not fit on a storey, in words. `bare`: nobody lives there yet, so only what comes with a house is there. */
  function misfits(p: Project, b: Building, l: Level, bare: boolean): string[] {
    const out: string[] = []
    const things = p.assets.filter((a) => a.levelId === l.id && a.lib)
    const standing = things.filter((a) => on(a) === 'floor')
    const at = (a: Asset) => `${b.name}, ${l.name}: ${a.lib} at ${a.x.toFixed(2)}, ${a.y.toFixed(2)}`
    for (const a of things) {
      const [x0, y0, x1, y1] = boxOf(a, 0.02)
      const room = roomAt(l, a.x, a.y)
      if (!b.grounds && (!room || [v(x0, y0), v(x1, y0), v(x0, y1), v(x1, y1)].some((q) => !pointInPoly(q, room.poly)))) out.push(`${at(a)} is not inside ${room?.name ?? 'any room'}`)
      if (on(a) === 'top' && !standing.some((s) => Math.abs(s.h + s.ht - a.h) < 0.001 && meets(boxOf(s), [a.x - 0.01, a.y - 0.01, a.x + 0.01, a.y + 0.01]))) out.push(`${at(a)} stands on nothing`)
      // two in one place, but for an oven in the unit that is made for one, and what stands in a cubicle
      for (const u of things.slice(things.indexOf(a) + 1)) if (on(a) !== 'under' && on(u) !== 'under' && !(u.lib === 'oven' && a.lib === 'kitchen-base-oven') && !(u.lib === 'wc' && a.lib === 'cubicles-three') && a.h < u.h + u.ht - 0.02 && u.h < a.h + a.ht - 0.02 && meets(boxOf(a, 0.02), boxOf(u, 0.02))) out.push(`${at(a)} and ${u.lib} at ${u.x.toFixed(2)}, ${u.y.toFixed(2)}`)
    }
    for (const o of l.openings) {
      if (o.kind === 'window') continue
      // far enough in to open the door, or to walk through
      const [a, c] = Math.abs(Math.cos(o.angle)) > 0.5 ? [o.width / 2 - 0.05, 0.4] : [0.4, o.width / 2 - 0.05]
      for (const t of standing) if (meets(boxOf(t), [o.x - a, o.y - c, o.x + a, o.y + c])) out.push(`${at(t)} is in the way of the door at ${o.x}, ${o.y}`)
    }
    // whatever has to be reached can be reached
    const reach = [...p.points.filter((q) => q.levelId === l.id && /switch|dimmer|isolator|call-point|fire-panel/.test(q.kind)), ...p.boards.filter((q) => q.levelId === l.id)]
    for (const q of reach) {
      const [x, y] = [q.x + Math.cos(q.angle) * 0.15, q.y + Math.sin(q.angle) * 0.15]
      for (const t of standing) if (t.ht > q.h - 0.15 && meets(boxOf(t), [x - 0.1, y - 0.1, x + 0.1, y + 0.1])) out.push(`${at(t)} is in front of ${'name' in q ? q.name : q.label}`)
    }
    if (!b.grounds) for (const r of l.rooms) if (r.type !== 'stairs' && r.name !== 'Riser' && !(bare && !/Kitchen|Utility|Cloakroom|Bathroom/.test(r.name)) && !things.some((t) => roomAt(l, t.x, t.y) === r)) out.push(`${b.name}, ${l.name}: there is nothing in ${r.name}`)
    return out
  }

  it('that plugs in has been tested, and one that did not pass has been changed for a new one', async () => {
    const { p } = await exampleOf('work').make()
    const plugs = p.assets.filter((a) => a.elec)
    expect(plugs.length).toBeGreaterThan(80)
    expect(plugs.filter((a) => a.pat[0]?.result !== 'pass' || a.pat[0].cls !== a.elec!.cls || a.lastService !== a.pat[0].date || a.nextDue < addMonths(a.pat[0].date, 12) || a.condition !== 'good').map((a) => a.name)).toEqual([])
    expect(plugs.filter((a) => a.pat.some((r) => r.result === 'fail')).map((a) => [a.name, a.pat.length])).toEqual([['Toaster', 2]])
  })

  it.each(['work', 'plots'] as const)('of the fire alarm of %s is on a loop, out from the panel and back to it', async (id) => {
    const { p } = await exampleOf(id).make()
    const panel = p.points.find((x) => x.kind === 'fire-panel')!
    const c = p.circuits.find((x) => x.id === panel.circuitId)!
    const loop = p.cables.filter((k) => k.circuitId === c.id && k.a.t === 'p')
    const at = (x: ID) => loop.filter((k) => k.a.id === x || k.b.id === x).length
    // two cables at everything on it, the panel as well: the one from the mains is not one of them
    expect(p.points.filter((x) => x.circuitId === c.id).map((x) => at(x.id))).toEqual(p.points.filter((x) => x.circuitId === c.id).map(() => 2))
    // what is read of it from end to end is for the whole way round
    const long = loop.reduce((m, k) => m + cableLength(p, k, c), 0)
    const read = p.certificates.filter((x) => x.formId === 'fire-install').flatMap((x) => (x.data[tblKey('cables')] as { circuit: string; cont: string }[]).filter((r) => r.circuit === 'Loop 1').map((r) => r.cont))
    expect(read).toEqual(id === 'work' ? [((long * 12.1) / 1000).toFixed(2)] : [])
  })

  it.each(['home', 'trade', 'house'] as const)('has a door in the garage of %s that goes up', async (id) => {
    const { p } = await exampleOf(id).make()
    const doors = p.buildings.find((b) => b.name === 'Garage')!.levels[0].openings
    expect(doors.filter(isGarageDoor)).toHaveLength(1)
    expect(doors.some((o) => o.kind === 'gap')).toBe(false)
  })

  it.each(EXAMPLES.map((x) => x.id))('of %s fits, and there is some in every room', async (id) => {
    const { p } = await exampleOf(id).make()
    // the first of the new houses is the show home. Nobody has moved in to the others
    expect(p.buildings.flatMap((b) => b.levels.flatMap((l) => (l.attic ? [] : misfits(p, b, l, id === 'site' && b.name !== 'Plot 1'))))).toEqual([])
    expect(p.assets.filter((a) => a.lib).every((a) => /^[A-Z0-9]+-[A-Z]{2,4}-\d{3}$/.test(a.tag))).toBe(true)
  })
})
