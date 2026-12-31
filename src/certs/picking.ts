// Choosing which certificate to fill in. There are too many of them to read down a list, so they are offered by the kind of
// work, by what somebody has just done, by what was used lately, and by anything that is typed. It needs the forms, so only
// the pages that start a certificate load it.

import type { Certificate, CertLine, CertTemplate, ProjectMeta } from '../model/types'
import { FORM, pickId, pickName, pickOf, pickOn, PICKS } from './forms'
import { certKind, type CertKind } from './kinds'
import { samePlace } from './life'
import { isSheet } from './names'
import { boards, rows, type FormDef } from './schema'

// ───────── By the kind of work ─────────

export type WorkId = 'wiring' | 'fire' | 'emergency' | 'energy' | 'pat' | 'safety' | 'sheets'
export interface Work {
  id: WorkId
  /** Short enough for two to stand side by side on a phone, each on one line, with a few words under it of what else is in there. */
  name: string
  say: string
  /** The picture it goes by, where that is the one of a drawer in the library. */
  mark?: CertKind
  /** The categories of the forms that are in it. */
  of: readonly string[]
  /** What has to be known of all of them. */
  note?: string
}

export const WORK: readonly Work[] = [
  { id: 'wiring', name: 'Wiring', say: 'EIC, EICR and more', of: ['BS 7671 model forms', 'BS 7671 follow-up'] },
  { id: 'fire', name: 'Fire alarms', say: 'And extinguishers', mark: 'fire', of: ['Fire detection and alarm'] },
  { id: 'emergency', name: 'Emergency lights', say: 'New, monthly, yearly', mark: 'emergency', of: ['Emergency lighting'] },
  { id: 'energy', name: 'Solar and EV', say: 'Batteries and G98', mark: 'solar', of: ['EV, solar and storage'] },
  { id: 'pat', name: 'PAT testing', say: 'Appliances, leads', mark: 'pat', of: ['Appliances'] },
  { id: 'safety', name: 'Safety and site', say: 'Dangers, job sheets', mark: 'safety', of: ['Safety and site records'] },
  {
    id: 'sheets',
    name: 'Extra sheets',
    say: 'For paper forms',
    mark: 'other',
    of: ['Continuation sheets'],
    note: 'These go with a certificate on paper, or from another app. One made here runs on to as many pages as it needs.',
  },
]
const WORK_OF = new Map(WORK.flatMap((w) => w.of.map((c) => [c, w] as const)))
export const workOf = (f: Pick<FormDef, 'category'>): Work | undefined => WORK_OF.get(f.category)

/** What a page of the choice is of: a kind of work, or only what goes in one drawer of the library. */
export type PageId = WorkId | `drawer-${CertKind}`
const drawerOf = (id: string) => (id.startsWith('drawer-') ? certKind(id.slice(7) as CertKind) : undefined)
export const pageName = (id: PageId): string => drawerOf(id)?.name ?? WORK.find((w) => w.id === id)?.name ?? ''
/** What is on a page, with those there are most of first. The cuts of one form stand together, and in the same order among themselves. */
export const picksIn = (id: PageId): FormDef[] => {
  const forms = drawerOf(id)?.forms
  return PICKS.filter((f) => (forms ? forms.includes(f.id) : workOf(f)?.id === id)).sort((a, b) => often(a) - often(b) || own(a) - own(b))
}

// ───────── By what has been done ─────────

/** What somebody has just done, in their own words, and what it wants. */
export interface Need {
  say: string
  /** Which form, and in which cut. */
  pick: string
  /** The few words that settle it, or what goes with it. */
  also?: string
  /** What else it is looked for by, with a comma between them. */
  words?: string
}

/** The ones there are most of come first in each kind: that is also the order of two that are found equally well. */
export const NEEDS: readonly Need[] = [
  { say: 'Put in a new circuit or a new board', pick: 'eic:one', also: 'Where one person did all of it', words: 'new circuit, new radial, ring main, consumer unit, CU, fuse board, fusebox, distribution board, dis board, board change, board upgrade, rewire, first fix, second fix, installation, new installation, installation certificate, new DB, new shower, electric shower, new cooker, new kitchen, new bathroom, loft conversion, extension, house extension, garage, garden room, shed, outbuilding, outhouse, hot tub, heat pump, submain, part P, building control' },
  { say: 'Added to a circuit that was there, or changed it', pick: 'meiwc', also: 'An extra socket, a spur, a moved light', words: 'minor work, new light, LED lights, new socket, new switch, swapped, replaced, like for like, accessory, downlights, outside light, garden light, security light, fused spur, extractor fan, heating, heater, water heater, towel rail, boiler, immersion, thermostat, replaced shower, replaced cooker, hob, oven, altered kitchen, altered bathroom, main bonding, earthing, earth rod, TT, meter tails, breaker, MCB, RCBO, RCD, AFDD, SPD, surge protection' },
  { say: 'Several small jobs at one address', pick: 'meiwc-many', also: 'Each on a circuit that was there' },
  { say: 'Tested the wiring of a home', pick: 'eicr', also: 'Or of anywhere like it, up to 100 A', words: 'house, flat, bungalow, condition, condition report, inspection, periodic, PIR, periodic inspection, periodic test, test, electrical test, fixed wire test, home buyer, house sale, mortgage, insurance, survey, safety check, safety certificate' },
  { say: 'Tested the wiring of a rented home', pick: 'eicr:rented', words: 'landlord, landlord safety certificate, tenant, letting agent, five year test, 5 year test, rented flat, student house' },
  { say: 'Tested a bigger place', pick: 'eicr:full', also: 'A supply over 100 A, a factory, a large office', words: 'shop, office, school, warehouse, pub, hotel, restaurant, church, village hall, care home, surgery, farm, commercial, industrial' },
  { say: 'New wiring that different people designed, put in and tested', pick: 'eic', words: 'three signatures, 3 signatures' },
  { say: 'Looked over a home without testing it', pick: 'visual' },
  { say: 'Put right what a report found', pick: 'remedial', also: 'The work itself has a Minor Works or an EIC as well', words: 'remedials, C1, C2, C3, FI, fix, repairs, unsatisfactory' },

  { say: 'Six-monthly visit to a fire alarm', pick: 'fire-service', words: '5839-1, 6 monthly, 6 month, twice a year, quarterly, 3 monthly, annual service, panel test, maintenance' },
  { say: 'Fitted smoke alarms in a home', pick: 'fire-domestic', words: 'heat alarm, carbon monoxide, CO alarm, detector, hard wired alarm, mains alarm' },
  { say: 'Tested the smoke alarms in a home', pick: 'fire-domestic-service', words: 'heat alarm test, detector test' },
  { say: 'Put in a fire alarm', pick: 'fire-install', also: 'Its design and its commissioning have certificates of their own', words: 'new fire alarm, fitted, wired' },
  { say: 'Commissioned a new fire alarm', pick: 'fire-commission', also: 'Every device tested, and all of it left working', words: 'programmed, soak test' },
  { say: 'Added to a fire alarm, or changed it', pick: 'fire-modify', words: 'extra detector, extra call point, extra sounder' },
  { say: 'Serviced the fire extinguishers', pick: 'extinguishers' },

  { say: 'Monthly press of the emergency lights', pick: 'el-monthly', words: 'function test, flick test, key switch' },
  { say: 'Yearly test of the emergency lights', pick: 'el-periodic', also: 'On their batteries for as long as they are made to last', words: 'annual, annual test, yearly test, three hour test, 3 hour test, 3hr test, full duration, discharge test' },
  { say: 'Put in emergency lights', pick: 'el-completion', words: 'new emergency lighting, fitted, exit signs' },
  { say: 'Put in 25 emergency lights or fewer', pick: 'el-small', also: 'Each with a battery in it', words: 'self contained' },
  { say: 'Checked emergency lights that never had a certificate', pick: 'el-existing' },

  { say: 'Fitted a car charger', pick: 'ev', also: 'A new circuit for it has an EIC as well', words: 'car charger, charge point, EVSE, EVCP, wallbox, electric vehicle' },
  { say: 'Put in solar panels', pick: 'pv', also: 'New wiring back at the board has an EIC as well', words: 'new solar panels, fitted, installed, inverter, photovoltaic, roof, strings, solar and battery' },
  { say: 'Switched on solar panels or a battery', pick: 'sseg', also: 'The network operator is told within 28 days', words: 'DNO, notify, battery storage' },

  { say: 'Tested plugs and appliances', pick: 'pat', words: 'portable appliance testing, PAT test, test and tag, extension lead, kettle, toaster, fridge, microwave, washing machine, laptop, computer, power tools, drill, phone charger, office equipment' },

  { say: 'Found something dangerous', pick: 'danger', words: 'unsafe, C1, notice, warning notice, disconnected, electric shock, burning smell, bare wires' },
  { say: 'Locked a circuit off to work on it', pick: 'isolation', words: 'lock off, lockout, prove dead, permit, switched off' },
  { say: 'About to start on site', pick: 'risk', words: 'RAMS, method statement, hazards' },
  { say: 'Finished a job, and want it signed for', pick: 'handover', words: 'handover, sign off, work order, completion, hours, materials, call-out, fault, fault finding, tripping, no power, timesheet' },

  { say: 'Ran out of room for a board on a paper certificate', pick: 'sheet-board', also: 'Or on one from another app', words: 'continuation sheet, additional board' },
]
/** What the others are for. What somebody has done does not send them to one of these: it goes with another one, or is asked for by its name. */
const BESIDES: Readonly<Record<string, string>> = {
  'fire-design': 'Designed a fire alarm. What it is for, its category and the areas it covers',
  'fire-accept': 'Handed a new fire alarm over, and the client signs for it',
  'fire-verify': 'Checked a finished fire alarm that others designed and put in',
  'fire-devices': 'A list of every detector, call point and sounder, with its zone and where it is',
  'el-devices': 'A list of every fitting and sign, with the switch it is tested from',
  'pv-array': 'Tested the strings of a solar array, one by one',
  'pv-inspect': 'Looked over solar panels, new or there already, and how they are fixed and labelled',
  'pv-check': 'A tick list for the roof, the inverter and the consumer unit',
  'pv-handover': 'Handed solar panels over, with what they should make in a year',
  'sheet-deviations': 'More room for what is not as the standard has it, on an emergency lighting certificate',
  'sheet-comments': 'More room for what there is to say',
  'sheet-observations': 'More room for what was found, with a code for each',
}
const NEED = new Map(NEEDS.map((n, i) => [n.pick, { ...n, at: i }]))
const own = (f: FormDef): number => NEED.get(pickId(f))?.at ?? NEEDS.length
/** Where the first of the cuts of a form stands among them. One that nobody would come to that way is after all of those. */
const often = (f: FormDef): number => {
  const at = NEEDS.findIndex((n) => n.pick === f.id || n.pick.startsWith(`${f.id}:`))
  return at < 0 ? NEEDS.length : at
}

/** What it is for, in a line: what somebody has done who needs it or, where there are no such words, as the form has it. */
export function whatFor(f: FormDef): string {
  const n = NEED.get(pickId(f))
  // the last full stop is left off, as it is on all the other lines there
  return n ? [n.say, n.also].filter(Boolean).join('. ') : (BESIDES[f.id] ?? f.description.replace(/\.$/, ''))
}

// ───────── What was used lately ─────────

/** For whoever has not filled in many yet: what most of the work is. */
export const USUAL: readonly FormDef[] = ['eicr', 'eicr:rented', 'eic:one', 'meiwc'].flatMap((id) => pickOf(id) ?? [])

const pickOfLine = (c: Pick<CertLine, 'formId' | 'variant'>): FormDef | undefined => pickOf(pickOn({ formId: c.formId, data: { variant: c.variant } }))

/** What was filled in lately on any job, the last first. One that came in from outside was not filled in here, and an extra sheet belongs to another certificate. */
export function usedLately(index: readonly Pick<ProjectMeta, 'sharedBy' | 'certs'>[], most: number): FormDef[] {
  const lines = index.flatMap((m) => (m.sharedBy ? [] : (m.certs ?? []).filter((c) => !c.file && !c.from && !isSheet(c.formId))))
  const out = new Set<FormDef>()
  for (const c of lines.sort((a, b) => b.updated.localeCompare(a.updated))) {
    const f = pickOfLine(c)
    if (f) out.add(f)
    if (out.size >= most) break
  }
  return [...out]
}

/** One asked for only as a kind of certificate is in the cut of it that was used last or, where none has been, in the one that most of them are. */
export const asLast = (formId: string, index: Parameters<typeof usedLately>[0]): string => {
  const f = [...usedLately(index, Infinity), ...USUAL].find((x) => x.id === formId)
  return f ? pickId(f) : formId
}

// ───────── From the one before ─────────

const many = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`

/** What an earlier certificate on the job gives a new one on this form, in a few words. */
export function givenBy(src: Certificate, form: FormDef): string {
  const d = samePlace(src, form)
  const circuits = boards(d).reduce((n, b) => n + b.circuits.length, 0)
  // the first of its lists that has anything on it. The ones after that are about the same things, and the limits they are held to are not a list of things at all
  const listed = form.sections.reduce((n, x) => n || (x.kind === 'table' && !x.fixed ? rows(d, x.id).length : 0), 0)
  const what = [boards(d).length && many(boards(d).length, 'board'), circuits && many(circuits, 'circuit'), listed && `the ${many(listed, 'item')} listed`].filter(Boolean)
  return `Its details${what.length ? `, with ${what.join(' and ')}` : ''}. No readings or results.`
}

// ───────── By what is typed ─────────

/** Small letters, and nothing between the words but one space: "BS 5839-1:2025" is "bs 5839 1 2025". */
const plain = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
/** One of a thing and many of them are the same word here. */
const one = (w: string): string => (w.length < 4 || /\d/.test(w) ? w : w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1'))
const wordsOf = (s: string): string[] => plain(s).split(' ').filter(Boolean).map(one)
/** Letters that stand by themselves in a row are one word: "p.a.t." and "E I C R". */
const typedWords = (s: string): string[] => wordsOf(plain(s).replace(/\b[a-z](?: [a-z])+\b/g, (x) => x.replace(/ /g, '')))
const phrase = (s: string): string => wordsOf(s).join(' ')

/** Words that say nothing about which one it is, unless it has one of them in its name. */
const SMALL = new Set('a an and any at by cert certificate do for form from have i in is it its me my need of on one or some that the there this to was we with'.split(' ').map(one))

/** How many letters are wrong, left out, put in or changed about in what is typed, against as much of the word as has been typed so far. */
function slips(typed: string, word: string): number {
  let before: number[] = []
  let row = Array.from({ length: word.length + 1 }, (_, j) => j)
  for (let i = 1; i <= typed.length; i++) {
    const next = [i]
    for (let j = 1; j <= word.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (typed[i - 1] === word[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1)
    }
    before = row
    row = next
  }
  return Math.min(...row)
}
const swapped = (a: string, b: string): boolean => a !== b && [...a].sort().join() === [...b].sort().join()
/** Whether it may be that word with a slip in it. A figure is never taken for another one, and a short word is near to too many others for more than two letters that changed places or, in one of four, a letter left out. */
function mayBe(typed: string, word: string): boolean {
  if (/\d/.test(typed) || typed.length < 3 || (typed[0] !== word[0] && typed[0] !== word[1])) return false
  if (typed.length === 3) return swapped(typed, word)
  if (typed.length === 4) return swapped(typed, word.slice(0, 4)) || [1, 2, 3].some((i) => typed.slice(0, i) + word[i] + typed.slice(i) === word.slice(0, 5))
  return slips(typed, word) <= (typed.length < 8 ? 1 : 2) || swapped(typed, word)
}

/** What a word is worth of which only the beginning has been typed. */
const BEGUN = 0.8
/** How near what is typed is to a word: the word itself, the beginning of it, or the same one with another ending. */
function near(typed: string, word: string): number {
  if (typed === word) return 1
  if (word.startsWith(typed)) return BEGUN
  let n = 0
  while (n < typed.length && typed[n] === word[n]) n++
  const over = Math.max(typed.length, word.length) - n
  return n >= 4 && over <= (n >= 6 ? 5 : 3) ? 0.7 : 0
}

interface Entry {
  name: string
  title: string
  standard: string
  /** What else it is called, by the form or in the trade. */
  aka: string[]
  /** Every word there is about it, with how much that says about which one it is. */
  words: Map<string, number>
  /** The rest of a text from each word on with nothing between, for what is typed without the space: "BS5839". */
  runs: Map<string, number>
  /** Two words that stand together as one, for a slip in what is typed without the space: "fuesboard". */
  pairs: Set<string>
  /** Where it stands among two that are found equally well. */
  at: number
}
/** Each word is kept once, at the most that it is worth anywhere, as all of them are gone through for each letter typed. */
function saidOf(...texts: [weight: number, s: string][]): Pick<Entry, 'words' | 'runs' | 'pairs'> {
  const [words, runs, pairs] = [new Map<string, number>(), new Map<string, number>(), new Set<string>()]
  const most = (to: Map<string, number>, s: string, weight: number) => void to.set(s, Math.max(weight, to.get(s) ?? 0))
  for (const [weight, s] of texts) {
    const all = plain(s).split(' ').filter(Boolean)
    all.forEach((w, i) => {
      most(words, one(w), weight)
      most(runs, all.slice(i).join(''), weight)
      if (i) pairs.add(all[i - 1] + w)
    })
  }
  return { words, runs, pairs }
}
/** What nobody writes on a certificate, and many a person calls the standard. */
const wires = (standard: string) => (standard.includes('BS 7671') ? `${standard} 18th edition wiring regulations regs` : standard)

/** By name first, then by what else it is called or numbered, its title and its standard, by what was done, and last by what is said of it. */
function entryOf(f: FormDef, at: number): Entry {
  const n = NEED.get(pickId(f))
  const aka = [f.prefix, ...(f.aka ?? []), ...(n?.words?.split(', ') ?? [])]
  return {
    name: phrase(pickName(f)),
    title: phrase(f.title),
    standard: phrase(f.standard),
    aka: aka.map(phrase),
    ...saidOf([10, pickName(f)], ...aka.map((x) => [8, x] as [number, string]), [6, f.title], [6, wires(f.standard)], [5, whatFor(f)], [4, `${workOf(f)?.name ?? ''} ${f.category}`], [3, f.description]),
    at: n?.at ?? NEEDS.length + at,
  }
}
let entries: Map<FormDef, Entry> | undefined
/** Made once, the first time that anything is looked for. */
const allEntries = () => (entries ??= new Map(PICKS.map((f, i) => [f, entryOf(f, i)])))

/** Whether it has a word that is what is typed or begins with it. */
const begins = (typed: string, e: Entry): boolean => {
  for (const w of e.words.keys()) if (w.startsWith(typed)) return true
  for (const r of e.runs.keys()) if (r.startsWith(typed)) return true
  return false
}
/** What a word that is typed is worth there, by how near it is to one of its words and by how much that one says. */
function worth(typed: string, e: Entry): number {
  let most = 0
  for (const [w, weight] of e.words) if (weight > most) most = Math.max(most, weight * near(typed, w))
  for (const [r, weight] of e.runs) if (weight * BEGUN > most && r.startsWith(typed)) most = weight * BEGUN
  return most
}

/**
 * What was meant, where no word is what was typed or begins with it: the word with the fewest slips in it and, of those, the one
 * nearest to it in length. The same word with another ending is nearer than one with two letters wrong, and is left as it was typed.
 */
function meant(typed: string, all: readonly Entry[]): string {
  if (all.some((e) => begins(typed, e))) return typed
  // two words run together make a long one, and a short one is near to too many of those
  const words = new Set(all.flatMap((e) => (typed.length < 7 ? [...e.words.keys()] : [...e.words.keys(), ...e.pairs])))
  let [word, least] = [typed, Infinity]
  const is = (w: string, slip: number) => {
    if (slip < least) [word, least] = [w, slip]
  }
  for (const w of words) {
    if (mayBe(typed, w)) is(w, slips(typed, w) + Math.abs(w.length - typed.length) / 100)
    if (near(typed, w)) is(typed, 1.5)
  }
  return word
}

/** What the whole of what was typed is worth where it is what something is called, how that begins, some of the words in it, or how those begin. */
const called = (typed: readonly string[], names: readonly string[], [all, start, word, part]: readonly number[]): number =>
  Math.max(0, ...typed.flatMap((x) => names.flatMap((name) => [name === x ? all : 0, name.startsWith(x) ? start : 0, ` ${name} `.includes(` ${x} `) ? word : 0, ` ${name}`.includes(` ${x}`) ? part : 0])))

export interface Hit {
  f: FormDef
  /** One of the person's own templates for it. */
  t?: CertTemplate
}

/**
 * What goes by the words that are typed, the best first. A slip of a finger is let through, but only for a word that is not
 * anywhere as it was typed. Where nothing has all of the words, it is what has the most of them.
 */
export function findPicks(typed: string, templates: readonly CertTemplate[] = [], lately: readonly FormDef[] = []): Hit[] {
  if (!plain(typed)) return []
  const pool: { hit: Hit; e: Entry }[] = [
    ...[...allEntries()].map(([f, e]) => ({ hit: { f }, e })),
    ...templates.flatMap((t) => {
      const f = pickOf(pickOn(t)) ?? FORM[t.formId]
      return f ? [{ hit: { f, t }, e: { name: phrase(t.name), title: '', standard: '', aka: [], ...saidOf([10, t.name], [5, `${pickName(f)} ${f.title}`]), at: -1 } }] : []
    }),
  ]
  const all = pool.map(({ e }) => e)
  const every = typedWords(typed).map((w) => (SMALL.has(w) ? w : meant(w, all)))
  const telling = every.filter((w) => !SMALL.has(w))
  const words = telling.length ? telling : every
  const small = every.filter((w) => !words.includes(w))
  // the words as they are and, for where two of them are one with a space in it, those two as one: "hand over", "re-wire"
  const readings = [{ words, asked: [every.join(' '), words.join(' ')], one: '' }, ...words.slice(1).map((w, i) => {
    const as = [...words.slice(0, i), words[i] + w, ...words.slice(i + 2)]
    return { words: as, asked: [as.join(' ')], one: words[i] + w }
  })]
  const out = pool.flatMap(({ hit, e }) => {
    const is = new Map([...new Set(words)].map((w) => [w, worth(w, e)]))
    const read = readings.flatMap((r) => {
      if (r.one && !begins(r.one, e)) return []
      const each = r.words.map((w) => is.get(w) ?? worth(w, e)).filter((x) => x > 0)
      const as = Math.max(called(r.asked, [e.name], [22, 14, 10, 4]), called(r.asked, e.aka, [12, 5, 3, 1]), called(r.asked, [e.title], [12, 6, 3, 1]), called(r.asked, [e.standard], [6, 0, 6, 0]))
      return each.length ? [{ missing: r.words.length - each.length, score: each.reduce((n, x) => n + x, as) }] : []
    })
    if (!read.length) return []
    const { missing, score: found } = read.reduce((a, b) => (b.missing < a.missing || (b.missing === a.missing && b.score > a.score) ? b : a))
    // a small word may be all that tells two of them apart: "EIC one", "EICR any"
    let score = found + 20 * small.filter((w) => e.name.split(' ').includes(w)).length
    // what somebody uses is what they are most likely looking for or, until they have used any, what most people use; an extra sheet is for the odd time
    if (!hit.t) score += lately.includes(hit.f) ? 9 : !lately.length && USUAL.includes(hit.f) ? 4 : isSheet(hit.f.id) ? -8 : 0
    return [{ hit, missing, score, at: e.at }]
  })
  const least = Math.min(...out.map((x) => x.missing))
  return out
    .filter((x) => x.missing === least)
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .map((x) => x.hit)
}
