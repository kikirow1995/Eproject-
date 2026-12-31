// One of the certificates made in EasyCert, read into one of ours, box by box. sheet.ts takes a page apart and knows no form,
// and the tables beside theirsAll.ts say which box of ours each box of theirs is. This puts the two together: what is ticked,
// what is written, who signed, the circuits and what was found, each the way ours has it. Whatever is found and has no box here
// is kept as well, in words, and said to whoever is bringing it in. Nothing goes by where a box is on a page, or by which page
// it is on, as a long list pushes all that comes after it further on.

import { STANDARD } from '../elec/bs7671'
import { deviceBy, letterOf, putRight, slips, wayWords, type Slip } from './device'
import { dayOf, EASYCERT, StaysPdf, type Copied } from './easycert'
import { BOTH_EARTHS } from './formKit'
import { pickOf } from './forms'
import { isSheet } from './names'
import { allItems, ASKS, askKey, BOARD_FIELDS, chkKey, CIRCUIT_COLS, codedOn, holds, isCode, isSpare, itemLabel, listKey, manyOf, mayBeUnsigned, remKey, rowsOf, saidRows, sayKey, sigKey, str, tblKey, type BoardSched, type CheckItem, type FieldDef, type FormDef, type ObsRow, type Row, type SectionDef, type SignRole } from './schema'
import { linesOf, sheetOf, textOf, tidy, wide, type Answer, type Page, type Panel, type Sheet, type Table, type TableCell, type Word } from './sheet'
import { columnFor, declaresTheSame, gridFor, isLittle, itemFor, lineFor, nearness, plain, saysTheSame, type Grid, type Kind, type Line } from './theirs'
import { kindOf, titled } from './theirsAll'

// ───────────────────────── what is in a box ─────────────────────────

/** Anything there is to write in: a box by itself, or one of a table. */
type Boxed = Pick<Answer, 'words' | 'w'>
const [NONE, TICK, CROSS] = ['N/A', '✓', '✗']
const [YES, NO] = [/^(✓|yes|y|pass(ed)?|ok|true)$/i, /^(✗|x|no|n|fail(ed)?|false)$/i]
/** It is empty, or says that it does not apply. */
const nothing = (s: string) => s === '' || isNone(s)
const isNone = (s: string) => /^n\/?a\.?$/i.test(s)
const isTicked = (b: Boxed) => b.words.some((w) => w.tick) || YES.test(textOf(b.words))
const lineText = (l: readonly Word[]) => tidy(l.map((w) => (w.tick ? TICK : w.s)).join(' '))

/** Lines as they were typed: one that had no room left for the first word of the next ran on, and any other was ended there. A postcode is never in two. */
function flow(words: readonly Word[], width: number): string {
  const lines = linesOf(words)
  /** How wide one of its letters is, as it was drawn, for each of what it would be. */
  const drawn = (w: Word) => w.w / (wide(w.s) || 1)
  return lines.reduce((s, l, i) => {
    const now = lineText(l)
    if (!i) return now
    const [was, first] = [lines[i - 1], l[0]]
    const end = was.at(-1)!
    // a line has a space after it, which takes up no room, and stays 2.8 points off both sides of its box
    const long = end.x + end.w - (/\s$/.test(end.s) ? drawn(end) * wide(' ') : 0) - was[0].x
    const room = width - 5.7 - long - drawn(first) * wide(` ${first.s.trim().split(/\s/)[0]}`)
    const ended = room > (/^[a-z(&]/.test(now) ? 3 : 0) && !(/\b[A-Z]{1,2}\d[A-Z\d]?$/i.test(s) && /^\d[A-Z]{2}\b/i.test(now))
    return `${s}${ended ? '\n' : ' '}${now}`
  }, '')
}
/** The same for a box of ours that has only one line. A comma stands between two things, and never in the middle of a sentence. */
const inOne = (s: string) =>
  s.replace(/\s*\n\s*/g, (gap, at: number) =>
    /(?:[.,;:&/]|\b(?:the|of|and|to|in|for|with|an?|at|by|or|from|on|is|was|were|not|no))$/i.test(s.slice(0, at)) || /^[a-z(&/]/.test(s.slice(at + gap.length)) ? ' ' : ', ',
  )

const UNIT = /^(v|a|amps?|hz|ka|ma|ms|mm|mm2|mm²|m?[ω\u2126]|years?|kwp?|kw ?dc|dc)\.?$/i
const SAME: Record<string, string> = { amp: 'a', amps: 'a', volt: 'v', volts: 'v', mm: 'mm2', sqmm: 'mm2', sec: 's', secs: 's', min: 'minutes', mins: 'minutes', minute: 'minutes', hr: 'h', hrs: 'h', hour: 'h', hours: 'h', yr: 'years', yrs: 'years', year: 'years', kwdc: 'kwp' }
/** What something is measured in, by one name however that is written. Big and small letters are told apart only where they are two units: MΩ, and mΩ. */
function unitOf(s: string): string {
  const u = s.replace(/[\s.]+/g, '').replace(/(?:ohms?|[ω\u2126])$/i, 'Ω').replace('²', '2')
  return u.endsWith('Ω') ? u.replace(/^meg/i, 'M') : (SAME[u.toLowerCase()] ?? u.toLowerCase())
}
/** A figure by itself, where what is written after it is what ours has printed there: 32 of "32A". Any other is another figure, and stays with it: 1200 A is not 1200 kA. */
function bareFigure(s: string, unit: string): string {
  const [, n, after] = /^([<>≥≤]?\s*(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:\s*\/\s*\d+(?:[.,]\d+)?)?)\s*([^\d\s/].*)$/.exec(s) ?? []
  if (n && (unitOf(after) === unitOf(unit) || (unit === 'MΩ' && /^(?:M|megs?)$/.test(after)))) return n
  return s.replace(/([mMkKG]) (?=[ωΩ\u2126]$)/, '$1')
}
/** What is written in a box that has what it is measured in printed in it, after the figure: "240 V", "> 200 M Ω", "2.5 mm" with the 2 of mm² after that. `unit`: what ours has printed there. Where that is nothing, it is all there is besides a unit. */
function figure(words: readonly Word[], unit = ''): string {
  const line = linesOf(words.filter((w) => w.s.trim() !== '2' || !words.some((m) => /^mm/.test(m.s.trim()) && m.x < w.x))).flat().map((w) => (w.tick ? TICK : w.s.trim()))
  if (unit) {
    const n = [1, 2].find((k) => unitOf(line.slice(-k).join('')) === unitOf(unit))
    // the m of mΩ is written with its figure, and what is after that is not what was printed there
    if (n && !(/^[ΩAV]$/.test(unit) && /\d\s*[mkMG]$/i.test(line.slice(0, -n).join(' ')))) line.splice(-n)
    return bareFigure(tidy(line.join(' ')), unit)
  }
  for (let was = ''; line.length && (UNIT.test(line.at(-1)!) || (line.at(-1) === 'M' && /^[ω\u2126]$/i.test(was))); ) was = line.pop()!
  return tidy(line.join(' ')).replace(/^([<>≥≤]?\s*\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?)\s*([^\s\d/]\S*(?: dc)?)$/i, (all, n: string, u: string) => (UNIT.test(u) ? n : all))
}

const bare = (s: string) => s.toLowerCase().replace(/[\s.,()/-]+/g, '')
/** One of the answers that ours has to choose from, where it is one of them in other words. Anything else stays as it was written. */
function fitted(v: string, options: readonly string[] | undefined): string {
  if (!options?.length || !v) return v
  const same = options.find((o) => o === v) ?? options.find((o) => bare(o) !== '' && bare(o) === bare(v))
  if (same !== undefined) return same
  if (isNone(v) || /^not applicable$/i.test(v)) return NONE
  const of = (re: RegExp) => options.find((o) => re.test(o))
  if (YES.test(v)) return of(/^(yes|✓|pass|satisfactory|operational|done)$/i) ?? v
  if (NO.test(v)) return of(/^(no|✗|fail|unsatisfactory|not operational)$/i) ?? v
  if (/^(nv|not verified)$/i.test(v)) return of(/^n\/v$/i) ?? v
  return (/^limitation$/i.test(v) && of(/^lim$/i)) || v
}
/** What an item on a list came to. The first of the outcomes is what a tick stands for where no other says so. */
const outcomeOf = (b: Boxed, outcomes: readonly string[]): string => {
  const v = isTicked(b) ? TICK : textOf(b.words)
  const is = fitted(v, outcomes)
  return is === TICK && !outcomes.includes(TICK) ? (outcomes[0] ?? TICK) : is
}

type Boxes = Pick<FieldDef, 'type'> & Partial<Pick<FieldDef, 'options' | 'unit' | 'label'>>
/** What a box says, as a box of ours takes it. */
function valueOf(b: Boxed, way: Line['way'], f: Boxes | undefined): unknown {
  const s = textOf(b.words)
  if (way === 'tick' || f?.type === 'check') return isTicked(b) ? true : NO.test(s) ? false : isNone(s) ? NONE : s
  if (way === 'yes') return fitted(isTicked(b) ? 'Yes' : s, f?.options ?? ['Yes', 'No', NONE])
  if (way === 'date' || f?.type === 'date') return dayOf(s)
  const v = way === 'unit' || f?.unit ? figure(b.words, f?.unit) : flow(b.words, b.w)
  const is = fitted(f && f.type !== 'area' ? inOne(v) : v, f?.options)
  if (!f?.options || f.options.includes(is)) return is
  // what the box is called is often written in it as well: "Grade D1"
  const called = new Set(plain(f.label ?? '').split(' '))
  const rest = fitted(is.split(' ').filter((w) => !called.has(plain(w))).join(' '), f.options)
  return f.options.includes(rest) && rest ? rest : is
}

// ───────────────────────── what is being put together ─────────────────────────

type List = Extract<SectionDef, { kind: 'checklist' }>
type Tabled = Extract<SectionDef, { kind: 'table' }>
const PARTS = ['name', 'position', 'signature', 'date'] as const
type Signed = Record<(typeof PARTS)[number], string>
/** A question that has a box for each answer, and what is written where none of them will do. */
interface Question {
  of: { is: string; a: Boxed }[]
  more: Boxed[]
}
interface Board {
  f: Row
  circuits: Row[]
  by?: Signed
}
interface Reading {
  kind: Kind
  form: FormDef
  data: Record<string, unknown>
  number: string
  company: Copied['company']
  /** Another firm that signed for a part, by whose part it was. */
  firms: Map<string, Row>
  questions: Map<string, Question>
  volts?: string
  boards: Board[]
  /** The rows that say how many observations there are of each code, for when all of those have been read. */
  counts: Table[]
  /** What was tested with, board by board. */
  kit: Map<string, string[]>
  /** Who went through the list of inspections. */
  looked?: Signed
  obs: ObsRow[]
  /** The lines of each list in the order they came, and the item of ours that each number of theirs is. */
  came: Map<string, (string | CheckItem)[]>
  numbers: Map<string, string>
  /** The lists that are ticks across a panel there, and the lines of those that have a clause here and none there. */
  across: Map<string, Set<string>>
  /** How many lines of a list have the number there that they have here. */
  byNumber: Map<string, number>
  /** The parts of ours that theirs has too, whatever was put in them. */
  seen: Set<string>
  /** What it says where ours would say something else: see `Copied`. */
  says: Record<string, string>
  /** Where it asks whether anything was found: which of the two is ticked. */
  found?: { none?: true; some?: true }
  photos: Copied['photos']
  also: string[]
  see: string[]
  /** How many boxes have something in them, how many of those have no more than the number of their line, how many have a place here, and how many were put with what has none. */
  full: number
  lined: number
  known: number
  odd: number
  /** Whether it is of the same edition as the forms here, so that the numbers on its list are ours. */
  same: boolean
}

const partOf = <K extends SectionDef['kind']>(form: FormDef, kind: K, id?: string) => form.sections.find((s): s is Extract<SectionDef, { kind: K }> => s.kind === kind && (id === undefined || s.id === id))
const listsOf = (r: Reading, to: string): List[] => to.split('+').flatMap((id) => partOf(r.form, 'checklist', id) ?? [])
const fieldOf = (r: Reading, id: string): FieldDef | undefined => r.form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).find((f) => f.id === id)
/** A heading that is all in capitals, as other words are. What is only letters, as "TT" is, stays. */
const sentence = (s: string) => (s[0] ?? '').toUpperCase() + (/^[^a-z]+$/.test(s) && /[A-Z]{4}/.test(s) ? s.slice(1).toLowerCase() : s.slice(1))

/** Something that has no box here: it is kept, in words. */
function keep(r: Reading, label: string, s: string): void {
  r.also.push(`${sentence(tidy(label)) || 'Also'}: ${s === TICK ? 'ticked' : s === CROSS ? 'crossed' : s}`)
  r.odd++
}
/** One box of ours filled in. The same box twice, with something else in it, is said as well, and so is what a sheet that goes on from it has a box for and the form of the certificate has not. */
function put(r: Reading, id: string, v: unknown, label: string): void {
  const was = r.data[id]
  if (!fieldOf(r, id)) return void (nothing(str(v)) || keep(r, label, v === true ? TICK : str(v)))
  if (was === undefined || was === '') r.data[id] = v
  else if (!nothing(str(v)) && v !== was) {
    if (isNone(str(was))) r.data[id] = v
    else keep(r, label, v === true ? TICK : str(v))
  }
}

const labelOf = (r: Reading, id: string): string => (id.startsWith('board:') ? BOARD_FIELDS.find((f) => f.id === id.slice(6)) : fieldOf(r, id))?.label ?? ''

/** Everything about one panel that has to be known together. */
interface Within {
  signed: Map<string, Partial<Signed> & Row>
  board: Row
  picks: Map<string, Question>
  again: Row
  tester: Partial<Signed>
  counts: [asks: string, says: string][]
}

/** The first part of a box that has a name and an address in it is the name, unless it is the start of an address already. */
function whoAndWhere(s: string): [who: string, where: string] {
  const [first, ...rest] = s.split(/\n|,\s*/)
  return /^\d|^(flat|unit|apartment|apt)\b/i.test(first) ? ['', s] : [first.trim(), s.slice(first.length).replace(/^[\n,\s]+/, '') || (rest.length ? rest.join(', ') : '')]
}

async function place(r: Reading, q: Panel, a: Answer, l: Line, at: Within): Promise<void> {
  const label = a.label || q.title
  const { id } = l
  const [what, part, ...rest] = id.split(':')
  const s = textOf(a.words)
  // a word in a box that is only there to be ticked
  const odd = !isTicked(a) && !nothing(s) && !NO.test(s)
  if (id === 'number') {
    if (!r.number) r.number = s
    else if (s && s !== r.number) keep(r, label, s)
  } else if (what === 'firm') {
    const k = part as keyof Copied['company']
    if (!r.company[k]) r.company[k] = k === 'address' ? flow(a.words, a.w) : s
    else if (s && s !== r.company[k] && flow(a.words, a.w) !== r.company[k]) keep(r, label, s)
  } else if (what === 'sig' || id.startsWith('boards:by:')) {
    const [who, k] = what === 'sig' ? [part, rest[0]] : ['', rest[0]]
    const by = what === 'sig' ? (at.signed.get(who) ?? at.signed.set(who, {}).get(who)!) : at.tester
    if (k !== 'signature') by[k as 'name'] = k === 'date' ? dayOf(s) : k === 'firmAddress' ? flow(a.words, a.w) : s
    else {
      const pic = a.pics[0]
      const got = pic && (await pic.get().catch(() => undefined))
      by.signature = got?.data ?? ''
      if (pic && !got) r.see.push(`The signature under “${sentence(q.title)}” could not be read. It is still on the original.`)
      if (s && !nothing(s)) keep(r, 'Signature', s)
    }
  } else if (id === 'board:again') at.again[/location/i.test(a.label) ? 'location' : /supplied/i.test(a.label) ? 'suppliedFrom' : 'name'] = s
  else if (id === 'obs:none' || id === 'obs:some') {
    r.found = { ...r.found, ...(isTicked(a) ? { [id.slice(4)]: true } : {}) }
    if (odd) keep(r, label, s)
  }
  else if (id === 'obs:counted') at.counts.push([label, s])
  else if (/^(chk|ask|rem|say)$/.test(what)) item(r, what, part, rest.join(':'), a, a.label, l.way)
  else if (what === 'tbl') {
    const [, sec, n] = /^(.*?)#(\d+)$/.exec(part) ?? ['', part, '0']
    cell(r, sec, Number(n), rest[0], a, label)
  } else if (l.is !== undefined || r.kind.lines.some((x) => x.id === id && x.is !== undefined)) {
    const all = what === 'board' ? at.picks : r.questions
    const one = all.get(id) ?? all.set(id, { of: [], more: [] }).get(id)!
    if (l.is === undefined) one.more.push(a)
    else {
      one.of.push({ is: l.is, a })
      if (odd) keep(r, [labelOf(r, id), l.is].filter(Boolean).join(', '), s)
    }
  } else if (what === 'board') at.board[part] = str(valueOf(a, l.way, BOARD_FIELDS.find((f) => f.id === part)))
  else if (id === 'u/u0') r.volts = figure(a.words, 'V')
  else if (id === 'clientName+clientAddress') {
    const [who, where] = whoAndWhere(flow(a.words, a.w))
    put(r, 'clientName', who, label)
    put(r, 'clientAddress', where, label)
  } else if (id.includes('+')) {
    // one box for two things: that there is none of either is said of both
    const [first, ...others] = id.split('+')
    const v = flow(a.words, a.w)
    put(r, first, v, label)
    if (nothing(v) || /^none\.?$/i.test(v)) for (const x of others) put(r, x, v, label)
  } else if (/^inst[A-Z]/.test(id)) {
    const had = r.kit.get(id) ?? r.kit.set(id, []).get(id)!
    if (!had.includes(s)) had.push(s)
  } else if (/^postcode/i.test(label) && str(r.data[id]) !== '') {
    // it has a box of its own there, and is the end of the address here, unless that has it already
    if (!nothing(s) && !bare(str(r.data[id])).endsWith(bare(s))) r.data[id] = `${str(r.data[id])}${fieldOf(r, id)?.type === 'area' ? '\n' : ', '}${s}`
  } else put(r, id, valueOf(a, l.way, fieldOf(r, id)), label)
}

// ───────────────────────── lists ─────────────────────────

/** What is written for one item: what it came to, in the box beside it, or about it. */
function item(r: Reading, what: string, sec: string, no: string, b: Boxed, said: string, way?: Line['way']): void {
  const list = partOf(r.form, 'checklist', sec)
  const x = list?.items.find((y) => y.no === no)
  if (!list || !x) return keep(r, x?.text ?? 'Also', textOf(b.words))
  if (!r.came.has(sec)) r.across.set(sec, new Set())
  note(r, sec, asThere(r, list, x, printedOn([said])))
  if (what === 'chk') r.data[chkKey(sec, no)] = outcomeOf(b, list.outcomes)
  else if (what === 'ask') r.data[askKey(sec, no)] = way === 'unit' || x.unit ? figure(b.words, x.unit) : b.words.some((w) => w.tick) ? 'Yes' : inOne(flow(b.words, b.w))
  else r.data[(what === 'rem' ? remKey : sayKey)(sec, no)] = inOne(flow(b.words, b.w))
}
const note = (r: Reading, sec: string, line: string | CheckItem) => {
  const all = r.came.get(sec) ?? r.came.set(sec, []).get(sec)!
  r.seen.add(sec)
  if (!usedIn(r, sec).has(typeof line === 'string' ? line : line.no)) all.push(line)
}
/** The standards that are named in some words, each in its edition: "IEC 60755", "BS 7671:2018+A3", "G98". */
const namedIn = (s: string): string[] => [...s.matchAll(/\b(?:(?:BS|IEC|EN|HD|ISO)[ -]?)+\d+(?:-\d+)*(?:\s?:\s?\d{4}(?:\s?\+\s?A\d+(?:\s?:\s?\d{4})?)*)?|\bG\d\d(?:\/\d)?\b/gi)].map((m) => m[0].toUpperCase().replace(/\s/g, ''))
/** And the clauses, but no figure that something is multiplied by. */
const clausesIn = (s: string): string[] => [...s.matchAll(/([x×]\s*)?\b\d+(?:\.\d+)+\b|\bclauses? \d+(?:\.\d+)*/gi)].filter((m) => !m[1]).map((m) => m[0].replace(/^clauses? /i, ''))
/** An item of ours as the copy has it: in our words where they say what was printed there, and in its own where they say more or less than that, or go by another standard or another clause. Nobody is to have certified here what was not on what they signed. */
function asThere(r: Reading, list: List, x: CheckItem, p: { text: string; ref?: string }): string | CheckItem {
  const own = r.form.standard.toUpperCase().replace(/\s/g, '')
  const other = (s: string) => namedIn(s).filter((n) => !own.includes(n.replace(/:.*$/, '')))
  const [there, here] = [`${p.text} ${p.ref ?? ''}`, `${x.text} ${x.ref ?? ''}`]
  const [names, clauses] = [[other(there), other(here)], [clausesIn(there), [...clausesIn(here), ...(x.ref?.match(/\d+(?:\.\d+)*/g) ?? [])]]]
  if (x.ref && !clauses[0].length && !/\bsections? \d/i.test(there)) r.across.get(list.id)?.add(x.no)
  const goesBy = names[0].every((n) => names[1].includes(n)) && names[1].every((n) => names[0].includes(n)) && clauses[0].every((n) => clauses[1].includes(n))
  // the number of it can stand at the start of the words themselves
  const text = p.text.replace(/\s*\.$/, '').replace(/^([A-Z]{1,3}\d+[a-z]?|[a-z]\)|\d+(?:\.\d+)*[.)]?(?= [A-Z]))\s+/, (m) => {
    if (!x.no.toLowerCase().endsWith(bare(m))) return m
    numberedAs(r, list.id)
    return ''
  })
  // one that starts in the middle of what it says has not been read from its start
  if (!text || (goesBy && (/^[a-z]/.test(text) || saysTheSame(text, x.text, x.asks) || saysTheSame(`${text} ${p.ref ?? ''}`, here, x.asks)))) return x.no
  const { ref: _, ...rest } = x
  return { ...rest, text, ...(p.ref ? { ref: list.clause ? p.ref.replace(/^clauses? /i, '') : p.ref } : {}) }
}
const numberedAs = (r: Reading, sec: string) => void r.byNumber.set(sec, (r.byNumber.get(sec) ?? 0) + 1)
const usedIn = (r: Reading, sec: string): Set<string> => new Set((r.came.get(sec) ?? []).map((x) => (typeof x === 'string' ? x : x.no)))

/** The number and the words that are printed on a line, and the clause at the end of those. */
function printedOn(said: readonly string[]): { no: string; text: string; ref?: string } {
  const no = said.length > 1 || /^\d+(\.\d+)*$/.test(said[0] ?? '') ? said[0] : ''
  const text = said.slice(no ? 1 : 0).join(' ')
  const ref = /\s*\(((?:Clauses? |Sections? |Chap(?:ter)? |Regulations? )?\d[^()]*)\)\s*$/i.exec(text)
  return ref ? { no, text: text.slice(0, ref.index), ref: ref[1] } : { no, text }
}
/** Whether an item of the schedule of inspections is the one that is printed: numbers move from one edition to the next, so the words have to say so too. */
const isThat = (r: Reading, x: CheckItem, own: readonly CheckItem[], p: { no: string; text: string }): boolean => itemLabel(x.no, own) === p.no && (r.same || !!x.typed || nearness(x.text.replace(/\([^)]*\)/g, ''), p.text.replace(/\([^)]*\)/g, '')) >= 0.6)

/** A list as it is ruled, a line for each item, each heading and each note. Those that ours has too are kept as ours, and any other in full. */
function listed(r: Reading, g: Grid, t: Table, about: string): void {
  const lists = listsOf(r, g.to.slice(4))
  if (!lists.length) return loose(r, t, about)
  const coded = lists.length === 1 && (lists[0].id.startsWith('insp') || lists[0].outcomes.includes('C1'))
  const alone = new Set(t.cells.map((c) => c.col)).size === 1
  const is = (c: TableCell) => columnFor(g, c.heads) ?? (alone || /outcome|conforms|result/.test(plain(c.heads.at(-1) ?? '')) ? 'chk' : /description|recommendation/.test(plain(c.heads.at(-1) ?? '')) ? 'say' : undefined)
  for (const row of t.rows) {
    const p = printedOn(row.said)
    if (!row.cells.length) {
      // the heading of what is a list by itself here
      if (lists.slice(1).some((x) => nearness(x.title, p.text) >= 0.9)) continue
      // a heading, whose number can stand at the start of its words with the clause before it, or something to be read
      const no = /^[A-Z]{1,3}\d+[a-z]?(?=\s)/.exec(p.text)?.[0]
      for (const list of lists.slice(0, 1)) {
        const known = list.items.find((x) => x.head && !usedIn(r, list.id).has(x.no) && (x.note ? !p.no : [p.no, no].includes(itemLabel(x.no, list.items))) && nearness(x.text, p.text) >= 0.6)
        note(r, list.id, known?.no ?? { no: `h${(r.came.get(list.id)?.length ?? 0) + 1}`, as: p.no, text: p.text, head: true, ...(p.ref ? { ref: p.ref } : {}), ...(p.no ? {} : { note: true }) })
      }
      continue
    }
    const told = g.lines?.find(([re]) => re.test(plain(row.said.join(' | '))))?.[1]
    const at = coded
      ? lists.flatMap((s) => s.items.filter((x) => !x.head && !usedIn(r, s.id).has(x.no) && (told ? x.no === told : isThat(r, x, s.items, p))).map((x) => ({ s, x })))[0]
      : lists.map((s) => ({ s, x: itemFor(s.items, row.said, g, usedIn(r, s.id)) })).filter((y): y is { s: List; x: CheckItem } => !!y.x).map((y) => ({ ...y, near: lists.length > 1 ? nearness([...row.said].sort((a, b) => b.length - a.length)[0] ?? '', [y.x.text, y.x.ref].filter(Boolean).join(' ')) : 1 })).sort((a, b) => b.near - a.near)[0]
    const s = at?.s ?? lists[0]
    // one that is described by hand has nothing printed beside its number
    const typed = row.cells.find((c) => is(c) === 'say')
    const no = at?.x.no ?? `o${(r.came.get(s.id)?.length ?? 0) + 1}`
    if (p.no && (!at || p.no === itemLabel(no, s.items))) numberedAs(r, s.id)
    // of the same edition, the numbers and the clauses of a schedule of inspections are the ones here
    note(r, s.id, at ? (coded ? (r.same ? no : asThere(r, s, at.x, p)) : asThere(r, s, at.x, { text: [...row.said].sort((a, b) => b.length - a.length)[0], ref: p.no || p.ref })) : { no, as: p.no, text: p.text || (typed ? textOf(typed.words) : ''), ...(p.ref ? { ref: p.ref } : {}) })
    for (const c of row.cells) {
      const [as, v] = [is(c), textOf(c.words)]
      if (v) r.full++
      if (v && as) r.known++
      if (as === 'chk') r.data[chkKey(s.id, no)] = outcomeOf(c, s.outcomes)
      else if (as === 'ask') r.data[askKey(s.id, no)] = figure(c.words, at?.x.unit)
      else if (as === 'rem' || (as === 'say' && at)) r.data[(as === 'rem' ? remKey : sayKey)(s.id, no)] = inOne(flow(c.words, c.w))
      else if (!as && !nothing(v)) keep(r, `${p.no} ${c.heads.at(-1) ?? ''}`, v)
    }
    // one of theirs has the same number twice: what was found is about the one that was given a code
    if (coded && (!r.numbers.has(p.no) || isCode(r.data[chkKey(s.id, no)]))) r.numbers.set(p.no, no)
  }
}

// ───────────────────────── tables ─────────────────────────

/** One box of a table of ours, by which line it is on. */
function cell(r: Reading, sec: string, n: number, col: string, b: Boxed, label: string): void {
  const t = partOf(r.form, 'table', sec)
  const c = t?.columns.find((x) => x.id === col)
  if (!t || !c) return void (nothing(textOf(b.words)) || keep(r, label, textOf(b.words)))
  r.seen.add(sec)
  const list = [...((r.data[tblKey(sec)] as Row[] | undefined) ?? (t.fixed ? (t.starts ?? []) : []))]
  while (list.length <= n) list.push({})
  list[n] = { ...list[n], [col]: inCell(b, c) }
  r.data[tblKey(sec)] = list
}
/** What was written stays as it was: only where ours has answers to choose from is a word one of them. */
const inCell = (b: Boxed, c: Tabled['columns'][number]): string => (c.type === 'tick' ? outcomeOf(b, [TICK, CROSS, NONE]) : c.type === 'date' ? dayOf(textOf(b.words)) : fitted(c.options && isTicked(b) ? 'Yes' : inOne(flow(b.words, b.w)), c.options))

function tabled(r: Reading, g: Grid, t: Table, about: string): void {
  const sec = g.to.slice(4)
  const own = partOf(r.form, 'table', sec)
  if (!own) return loose(r, t, about)
  r.seen.add(sec)
  const was = (r.data[tblKey(sec)] as Row[] | undefined) ?? []
  const list: Row[] = []
  const cols = new Map(t.cells.map((c) => [c.col, own.columns.find((x) => x.id === columnFor(g, c.heads))] as const))
  /** Where several columns are one of ours, a tick in one of them is the answer, and its heading says which. */
  const asks = new Set([...cols].filter(([at, c]) => c && [...cols].some(([o, d]) => o !== at && d === c)).map(([at]) => at))
  const answer = (head: string, options: readonly string[] = []) => options.map((o) => [o, nearness(o, head)] as const).filter(([, near]) => near >= 0.5).sort((a, b) => b[1] - a[1])[0]?.[0] ?? sentence(head)
  // where theirs has nothing printed at the start of its lines, what those are is written by hand, and none of ours is named that is not on it
  const same = own.fixed && t.rows.some((x) => x.cells.length && x.said.length)
  for (const line of t.rows.filter((x) => x.cells.length)) {
    const row: Row = {}
    let any = false
    const ticks = new Map<string, Question['of']>()
    for (const c of line.cells) {
      const col = cols.get(c.col)
      const s = g.paper?.test(plain(textOf(c.words))) ? '' : textOf(c.words)
      if (s) r.full++
      // the number of a line is printed there, on a sheet that nobody has written on as well
      if (s && col && col.id === own.numbered) r.lined++
      if (!col) {
        if (!nothing(s)) keep(r, c.heads.join(', '), s)
        continue
      }
      if (s) r.known++
      if (!nothing(s)) any = true
      if (asks.has(c.col)) {
        ticks.set(col.id, [...(ticks.get(col.id) ?? []), { is: answer(c.heads.at(-1) ?? '', col.options), a: c }])
        if (!nothing(s) && !isTicked(c)) keep(r, [...line.said, ...c.heads.slice(-1)].join(', '), s)
      } else if (s) row[col.id] = g.says?.[col.id]?.find(([re]) => re.test(s))?.[1] ?? inCell(c, col)
    }
    for (const [id, of] of ticks) if (answerOf({ of, more: [] }, undefined, id)) row[id] = answerOf({ of, more: [] }, undefined, id)
    if (same) {
      // the lines are the same ones on both, so they go by what is printed at the start of each, or else by their place
      const i = (own.starts ?? []).findIndex((x, k) => !list[k] && line.said.some((s) => Object.values(x).some((v) => bare(v) !== '' && bare(v) === bare(s))))
      const k = i >= 0 ? i : line.said.length ? -1 : list.length
      if (k >= 0) list[k] = { ...own.starts?.[k], ...row }
      else if (any) for (const c of line.cells) if (!nothing(textOf(c.words))) keep(r, [...line.said, ...c.heads].join(', '), textOf(c.words))
    } else if (any || (own.starts && !own.fixed)) list.push(any ? row : {})
  }
  // what is under the last line with something on it is only paper
  while (!same && list.length && Object.values(list[list.length - 1]).every((v) => nothing(v))) list.pop()
  if (same) r.data[tblKey(sec)] = (own.starts ?? []).map((x, i) => list[i] ?? was[i] ?? { ...x })
  // the lines are numbered as they come, so a number is only kept where it is another one
  else r.data[tblKey(sec)] = [...was, ...list.map((x, i) => (own.numbered && x[own.numbered] === String(was.length + i + 1) ? Object.fromEntries(Object.entries(x).filter(([k]) => k !== own.numbered)) : x))]
}

/** A table that has no place here: everything written in it, a line at a time. */
function loose(r: Reading, t: Table, about: string): void {
  for (const line of t.rows) {
    const said = line.cells.map((c) => [c.heads.at(-1) ?? '', textOf(c.words)] as const).filter(([, s]) => !nothing(s))
    r.full += said.length
    if (said.length) keep(r, line.said.join(' ') || about, said.map(([h, s]) => (h ? `${h} ${s}` : s)).join('; '))
  }
}

// ───────────────────────── circuits ─────────────────────────

/** Which column of the schedule each of theirs is, by the whole path of its headings: the same words are there more than once, over a breaker and over an RCD. */
const COLUMNS: [RegExp, string][] = [
  [/circuit number$/, 'no'],
  [/circuit description$/, 'desc'],
  [/type of wiring$/, 'wiring'],
  [/reference method$/, 'method'],
  [/points served?$/, 'points'],
  [/> live \(/, 'live'],
  [/> cpc \(/, 'cpc'],
  [/max\w* disconnect/, 'maxT'],
  [/overcurrent[^>]*> bs/, 'bs'],
  [/overcurrent[^>]*> type$/, 'type'],
  [/overcurrent[^>]*> rating/, 'rating'],
  [/overcurrent[^>]*> breaking/, 'ka'],
  [/overcurrent[^>]*> maximum permitted/, 'maxZs'],
  [/(^|> )rcd > bs/, 'rcdBs'],
  [/(^|> )rcd > type$/, 'rcdType'],
  [/(^|> )rcd > rated (residual )?operating/, 'rcdIdn'],
  [/(^|> )rcd > rating/, 'rcdRating'],
  [/ring[^>]*> r ?1\b/, 'r1'],
  [/ring[^>]*> r ?n\b/, 'rn'],
  [/ring[^>]*> r ?2\b/, 'r2'],
  [/> r ?1 ?\+ ?r ?2$/, 'r1r2'],
  [/> r ?2$/, 'r2only'],
  [/test voltage/, 'irV'],
  [/live ?- ?live/, 'irLL'],
  [/live ?- ?earth/, 'irLE'],
  [/polarity/, 'pol'],
  [/maximum measured/, 'zs'],
  [/rcd > disconnection time/, 'rcdMs'],
  [/rcd > test button/, 'rcdBtn'],
  [/afdd > /, 'afdd'],
  [/remarks|comments/, 'remarks'],
]
const MARKED = new Set(['pol', 'rcdBtn', 'afdd'])
/** What the figures of a column are in, which is in its heading. */
const IN = new Map(CIRCUIT_COLS.flatMap((c) => ((u) => (u && u !== 'EN' ? [[c.id, u] as const] : []))(/\(([^()]+)\)$|(Ω)$/.exec(c.label)?.slice(1).find(Boolean))))
function circuitsIn(r: Reading, g: Grid, t: Table): Row[] {
  const ids = new Map(t.cells.map((c) => [c.col, columnFor(g, c.heads) ?? COLUMNS.find(([re]) => re.test(plain(c.heads.join(' > '))))?.[1]] as const))
  // without these it is some other table
  if (!['no', 'desc', 'bs', 'rating'].every((id) => [...ids.values()].includes(id))) throw new StaysPdf('laid')
  return t.rows.flatMap((line) => {
    const row: Row = {}
    for (const c of line.cells) {
      const [id, s] = [ids.get(c.col), textOf(c.words)]
      if (!s) continue
      r.full++
      if (id && row[id] === undefined) {
        r.known++
        row[id] = MARKED.has(id) ? outcomeOf(c, [TICK, CROSS, NONE]) : IN.has(id) ? bareFigure(s, IN.get(id)!) : s
      } else if (!nothing(s)) keep(r, [`Circuit ${row.no ?? ''}`.trim(), ...c.heads.slice(-1)].join(', '), s)
    }
    return Object.keys(row).length ? [row] : []
  })
}

/** The page of a board starts one. The same board again over more of its circuits does not, whether all of it is said there again or only its name. */
function startBoard(r: Reading, f: Row): void {
  const last = r.boards.at(-1)
  if (last?.f.name && last.circuits.length && f.name === last.f.name && Object.entries(f).every(([k, v]) => !v || !last.f[k] || v === last.f[k])) {
    for (const [k, v] of Object.entries(f)) if (v) last.f[k] = v
  } else r.boards.push({ f, circuits: [] })
}
function addCircuits(r: Reading, rows: readonly Row[], again: Row): void {
  // and so are circuits that go on from the ones before, on a page that has nothing at all over them
  const [was, bare] = r.boards.slice(-2)
  const no = (c: Row) => Number.parseInt(c.no ?? '', 10) || 0
  if (was?.circuits.length && bare && !bare.circuits.length && !bare.by && Object.values(bare.f).every((v) => !v) && rows.length && no(rows[0]) > Math.max(...was.circuits.map(no))) r.boards.pop()
  const last = r.boards.at(-1)
  const other = !!last && !!again.name && !!last.f.name && again.name !== last.f.name
  // one that begins again at 1 is another board, whatever it is called
  const begins = !!last && !!rows[0]?.no && last.circuits.some((c) => c.no === rows[0].no)
  if (!last || other) r.boards.push({ f: { ...again }, circuits: [...rows] })
  else if (begins) r.boards.push({ f: { ...last.f, ...again }, circuits: [...rows] })
  else last.circuits.push(...rows)
}

// ───────────────────────── what was found ─────────────────────────

function observed(r: Reading, g: Grid, t: Table, board: string): ObsRow[] {
  const is = (c: TableCell) => columnFor(g, c.heads) ?? (/^item/.test(plain(c.heads.at(-1) ?? '')) ? 'n' : /^observation/.test(plain(c.heads.at(-1) ?? '')) ? 'text' : /code/.test(plain(c.heads.at(-1) ?? '')) ? 'code' : undefined)
  const out: { n: string; code: string; words: Word[]; w: number }[] = []
  for (const line of t.rows) {
    const of = (id: string) => line.cells.find((c) => is(c) === id)
    const [n, code, text] = [textOf(of('n')?.words ?? []), textOf(of('code')?.words ?? []), of('text')]
    const some = [n, code, textOf(text?.words ?? [])].filter(Boolean).length
    r.full += some
    r.known += some
    if (!text || !some || [n, code, textOf(text.words)].every(nothing)) continue
    // the rest of the one before it, where a long one was given more than one line
    const last = out.at(-1)
    if (!n && !code && last) last.words.push(...text.words)
    else out.push({ n, code, words: [...text.words], w: text.w })
  }
  return out.map((o) => ({ code: o.code.toUpperCase(), text: flow(o.words, o.w), where: '', item: '', n: o.n, ...(board ? { board } : {}) }))
}

/** The numbers in a list of them, however it is written: "1, 3 & 5", "2 to 4". */
const numbersIn = (s: string): string[] =>
  [...s.matchAll(/(\d+(?:\.\d+)*)(?:\s*(?:-|–|to)\s*(\d+)(?!\.?\d))?/gi)].flatMap(([, a, b]) => {
    const n = Number(b) - Number(a)
    return n > 0 && n < 100 ? Array.from({ length: n + 1 }, (_, i) => String(Number(a) + i)) : b ? [a, b] : [a]
  })
/** Which observations have each code is counted here, so it is only said where the two are not the same. A box that was left empty says nothing. */
function compare(r: Reading, rows: readonly ObsRow[], counts: Within['counts'], board: string): void {
  for (const [label, says] of counts) {
    const [code, asks] = ASKS.find(([, a]) => plain(label).startsWith(plain(a))) ?? []
    if (!code || !says) continue
    const [mine, all] = [rows.filter((o) => o.code === code).map((o) => o.n ?? ''), numbersIn(says)]
    const alike = new Set(all).size === new Set(mine).size && mine.every((n) => all.includes(n))
    // and what is written with them besides
    const more = !nothing(says) && says.replace(/\b(?:items?|nos?|and|to|none|nil)\b|[\d\s.,;&+/–-]/gi, '')
    if (alike && !more) continue
    r.also.push(`${board ? `${board}: ` : ''}${asks}: ${says}`)
    if (!alike) r.see.push(`${asks}: it says ${says}, and the observations with ${code} are ${mine.join(', ') || 'none'}.`)
  }
}
/** How many there are of each code, in a row of four boxes with nothing over them but the codes themselves. */
function counted(r: Reading, t: Table, rows: readonly ObsRow[]): void {
  t.cells.forEach((c, i) => {
    const [code, s] = [ASKS[i]?.[0], textOf(c.words)]
    if (!s) return
    r.full++
    r.known++
    const [says, is] = [Number(/\d+/.exec(s)?.[0] ?? 0), rows.filter((o) => o.code === code).length]
    if (!code || says === is) return
    r.also.push(`Observations with ${code}: ${s}`)
    r.see.push(`It counts ${says} with ${code}, and there ${is === 1 ? 'is' : 'are'} ${is}.`)
  })
}

// ───────────────────────── a page ─────────────────────────

/** The tables that go by the same headings on every one of them, where the kind of form has nothing else to say about them. */
const EVERY: Grid[] = [
  { sec: /./, head: /circuit number$/, to: 'circuits' },
  { sec: /./, head: /^o - other/, to: 'board:other' },
  { sec: /^observations/, head: /^observations$/, to: 'observations' },
  { sec: /^(inspection schedule|schedule of inspections)/, head: /outcome$/, to: 'chk:insp' },
]
const OBSERVED = /observations and (recommendations|advis)/i
/** What each code stands for, beside the code itself in a box: printed on some of them, and nothing that anybody wrote. */
const MEANS = /^(danger present|potentially dangerous|improvement recommended|further investigation required)/

/** `told`: the boxes that have been read already, as what is written under a photo is. */
async function readPanel(r: Reading, s: Sheet, q: Panel, kind: Kind, told: ReadonlySet<Answer>): Promise<void> {
  const by = lineFor(kind.lines, q)
  const list = gridFor(kind.grids, q)
  const at: Within = { signed: new Map(), board: {}, picks: new Map(), again: {}, tester: {}, counts: [] }
  for (const a of q.answers) {
    const [l, text] = [by.get(a), textOf(a.words)]
    if (told.has(a) || (MEANS.test(plain(a.label)) && isCode(text))) continue
    // what it is measured in is printed in some of them
    const some = (!nothing(text) && figure(a.words) !== '') || a.pics.length > 0
    if (some) r.full++
    if (l) {
      if (some) r.known++
      if (l.id) await place(r, q, a, l, at)
      continue
    }
    const lists = isLittle(a) && list?.to.startsWith('chk:') ? listsOf(r, list.to.slice(4)) : []
    if (lists.length) {
      const got = lists.map((x) => [x, itemFor(x.items, [a.label], list!, usedIn(r, x.id))] as const).find(([, x]) => x)
      const [sec, x] = got ?? [lists[0], undefined]
      const no = x?.no ?? `o${(r.came.get(sec.id)?.length ?? 0) + 1}`
      if (some) r.known++
      if (!r.came.has(sec.id)) r.across.set(sec.id, new Set())
      note(r, sec.id, x ? asThere(r, sec, x, printedOn([a.label])) : { no, text: a.label })
      r.data[chkKey(sec.id, no)] = outcomeOf(a, sec.outcomes)
      continue
    }
    for (const pic of a.pics) await photo(r, pic, a.label || q.title)
    if (!nothing(text)) keep(r, a.label || q.title, text)
  }
  for (const [who, x] of at.signed) {
    const places = [...by].filter(([, l]) => PARTS.some((k) => l.id === `sig:${who}:${k}`)).map(([a]) => a.y)
    sign(r, who, x, q.title, declaredIn(q, Math.min(...places)))
  }

  for (const [id, one] of at.picks) at.board[id.slice(6)] = answered(r, one, BOARD_FIELDS.find((f) => f.id === id.slice(6)), id)
  if (Object.keys(at.board).length) startBoard(r, at.board)
  const tester = Object.entries(at.tester).filter(([, v]) => v)
  if (tester.length && r.boards.length) {
    const last = r.boards.at(-1)!
    last.by = { name: '', position: '', signature: '', date: '', ...last.by, ...Object.fromEntries(tester) }
  }

  // the boards have a page of these each, with the board over it
  const board = OBSERVED.test(s.title) && !/^continuation/i.test(s.title) ? s.title.replace(/\s*observations and .*$/i, '') : ''
  const found: ObsRow[] = []
  for (const t of q.tables) {
    // what is only printed, as what the outcomes stand for is
    if (!t.cells.length) continue
    const g = gridFor(kind.grids, q, t) ?? gridFor(EVERY, q, t)
    if (g?.to === 'circuits') addCircuits(r, circuitsIn(r, g, t), at.again)
    else if (g?.to.startsWith('board:')) {
      const v = textOf(t.cells[0].words)
      r.full += v ? 1 : 0
      r.known += v ? 1 : 0
      const last = r.boards.at(-1)
      if (last && !nothing(v)) last.f[g.to.slice(6)] = v
      else if (!nothing(v)) keep(r, t.cells[0].heads.join(' '), v)
    } else if (g?.to === 'observations') {
      found.push(...observed(r, g, t, board))
      r.seen.add('obs')
    } else if (g?.to.startsWith('chk:')) listed(r, g === EVERY[3] ? { ...g, to: `chk:${codedOn({ variant: r.form.variant })}` } : g, t, q.title)
    else if (g?.to.startsWith('tbl:')) tabled(r, g, t, q.title)
    else if (g?.to === 'codes' || (!g && /^observations/.test(plain(q.title)) && t.cells.length === ASKS.length && t.cells.every((c) => !c.heads.length))) r.counts.push(t)
    else if (g?.to !== '') loose(r, t, q.title)
  }
  r.obs.push(...found)
  compare(r, found, at.counts, board)
}

async function photo(r: Reading, pic: Sheet['pics'][number], caption: string): Promise<void> {
  const got = await pic.get().catch(() => undefined)
  if (got) r.photos.push({ data: got.data, caption })
  else r.see.push('A photo could not be read. It is still on the original.')
}

/** The answer to a question that has a box for each: N/A where every one of them says so, and nothing where none says anything. */
function answerOf(q: Question, f: FieldDef | undefined, id: string): string {
  const on = [...q.of.filter((x) => isTicked(x.a)).map((x) => x.is), ...q.more.map((a) => (isTicked(a) ? 'Other' : inOne(flow(a.words, a.w)))).filter((s) => !nothing(s))]
  const all = [...q.of.map((x) => x.a), ...q.more]
  if (!on.length) return all.length && all.every((a) => isNone(textOf(a.words))) ? NONE : ''
  if (on.length === 1) return on[0]
  if (id === 'board:spdType') return on.join('+').replace(/(\d)\+T(?=\d(?:\+|$))/g, '$1+')
  if (id === 'meansEarthing') return BOTH_EARTHS
  if (id === 'workType' && on.length === 2 && !on.includes('New installation')) return 'Addition and alteration to an existing installation'
  return f?.many ? on.join('; ') : on.map((s, i) => (i && /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s)).join(' and ')
}

/** The questions that two answers can be right for, though it has the one box here. */
const BOTH = new Set(['board:spdType', 'meansEarthing', 'workType', 'liveConductors'])
/** The same, for a question of its own. Where nothing is ticked, a cross beside one of the answers is as likely to mean that one as not, so it is kept as it is. Beside others that are ticked it is a no. Two answers to what can only have one are both there, and that is said. */
function answered(r: Reading, q: Question, f: FieldDef | undefined, id: string): string {
  const on = q.of.filter((x) => isTicked(x.a))
  if (!on.length) for (const x of q.of) if (/^[x✗]$/i.test(textOf(x.a.words))) keep(r, [labelOf(r, id), x.is].filter(Boolean).join(', '), textOf(x.a.words))
  // a tick where another answer would be written says that there is one, and it is not one of these
  const other = (a: Boxed) => isTicked(a) && !!f?.options?.length && !f.options.some((o) => /^other\b/i.test(o))
  if (q.more.some(other)) keep(r, `${labelOf(r, id)}, other`, TICK)
  const is = answerOf({ ...q, more: q.more.filter((a) => !other(a)) }, f, id)
  if (on.length > 1 && !f?.many && !BOTH.has(id)) r.see.push(`More than one answer is ticked under “${labelOf(r, id)}”: ${is}.`)
  return is
}

/** What is signed for in a panel: the sentences that stand over the place for it, without the headings and the labels among them. */
function declaredIn(q: Panel, y: number): string {
  const all: string[] = []
  let last = 0
  for (const l of q.printed.filter((l) => l.y < y && !q.tables.some((t) => l.y > t.y && l.y < t.y + t.h))) {
    // a colon at the end of a line ends what is being said, and so does a gap that is wider than from one line to the next
    if (all.length && l.y - last < 11.4 && !/:$/.test(all[all.length - 1])) all.push(`${all.pop()!} ${l.said}`)
    else all.push(l.said)
    last = l.y
  }
  return all
    .flatMap((s) => s.replace(/\. (?=[A-Z])/g, '.\n').split('\n'))
    .filter((s) => (/:$/.test(s) ? /\b(certify|declare|confirm|accept|acknowledge|ha(s|ve) been)\b/i.test(s) : s.split(' ').length > 5))
    .join(' ')
}
/** The forms that are a declaration, whatever their edition. If none is found on one of those, it is there and was not read, and ours stands in for it. */
const DECLARES = /^(eicr?|meiwc.*|visual|fire-(?!devices).*)$/
/** What stood over a signature is what stands over it on the copy: in our words where those say the same, and else in its own. Nobody signed anything else. */
function declare(r: Reading, role: SignRole, said: string): void {
  if (role.declaration ? declaresTheSame(said, role.declaration) || (!said && DECLARES.test(r.form.id)) : !said) return
  const text = said.replace(/\s*:$/, '.')
  // it can stand by itself here, once for all who signed for it
  const own = said && r.form.sections.find((s) => s.kind === 'text' && s.body.some((b) => nearness(b, said) >= 0.6))
  if (own) r.says[own.id] = text
  r.says[`sig:${role.id}`] = own ? '' : text
}

/** Whoever signed. One name can stand for several parts, and nobody is ever written over. */
function sign(r: Reading, who: string, x: Partial<Signed> & Row, title: string, said: string): void {
  const by: Signed = { name: '', position: '', signature: '', date: '', ...Object.fromEntries(PARTS.flatMap((k) => (x[k] === undefined ? [] : [[k, x[k]]]))) }
  const firm = Object.fromEntries(Object.entries(x).filter(([k]) => !(PARTS as readonly string[]).includes(k))) as Row
  for (const role of who.split('+')) {
    const ours = r.form.sections.flatMap((s) => (s.kind === 'signatures' ? s.roles : [])).find((y) => y.id === role)
    if (!ours) {
      for (const [k, v] of Object.entries(x)) if (k !== 'signature' && v && !nothing(v)) keep(r, `${title}, ${k}`, v)
      continue
    }
    r.seen.add(`sig:${role}`)
    if (Object.keys(firm).length) r.firms.set(role, { ...r.firms.get(role), ...firm })
    if (!PARTS.some((k) => x[k] !== undefined)) continue
    const had = PARTS.some((k) => str(r.data[sigKey(role, k)]) !== '')
    // the schedule of inspections is signed by itself, and says who by only where it is somebody else, or another day
    if (/inspection schedule|schedule of inspections/i.test(title)) {
      if (had) r.looked = by
      if (had) continue
    }
    if (!had) declare(r, ours, said)
    if (!had) for (const k of PARTS) r.data[sigKey(role, k)] = by[k]
    else if (by.name && PARTS.some((k) => by[k] !== r.data[sigKey(role, k)])) keep(r, title, [by.name, by.position, by.date].filter(Boolean).join(', '))
  }
}

// ───────────────────────── the whole of it ─────────────────────────

/** Whose name the certificate goes out under: the last who has to sign it and did, or whoever signed it last. */
function mainRole(r: Reading): string | undefined {
  const roles = r.form.sections.flatMap((s) => (s.kind === 'signatures' ? s.roles : []))
  const day = (id: string) => str(r.data[sigKey(id, 'date')])
  const must = roles.filter((x) => !mayBeUnsigned(x) && /^\d{4}-/.test(day(x.id)))
  return (must.at(-1) ?? roles.filter((x) => /^\d{4}-/.test(day(x.id))).sort((a, b) => day(a.id).localeCompare(day(b.id))).at(-1) ?? roles.find((x) => str(r.data[sigKey(x.id, 'name')])))?.id
}

/** What a figure can be of. After the number of an item there is what is wrong with it. */
const OF = String.raw`(?:[mk]?[avw]|[kc]?m|kwh?p?|k?va|mm[2²]?|m[2²]|hz|m?s|secs?|mins?|hrs?|amps?|volts?|watts?|met(?:re|er)s?|inch(?:es)?|feet|ft|m?ohms?|seconds?|minutes?|hours?|days?|weeks?|months?|years?|times|x|per|twin|t ?& ?e|cables?|flex|csa|sq)(?![\w²])`
const GAP = String.raw`(?:\s*[-–:]\s*|\.?\s+)`
/** The number of the item that an observation is about, at the start of it. One of two parts can be a figure as well, and the first of several is not the only one. */
const ABOUT = new RegExp(String.raw`^(\d+(?:\.\d+){2,}|\d+\.\d+(?!${GAP}${OF}))${GAP}(?!(?:and|or|to)\b)(?=["'“‘(]?[a-z])`, 'i')
/** What only comes out once everything on it has been read. */
function finish(r: Reading): void {
  const { data } = r
  for (const [id, q] of r.questions) put(r, id, answered(r, q, fieldOf(r, id), id), fieldOf(r, id)?.label ?? id)
  const odd = str(data.liveOther)
  if (!nothing(odd) && r.questions.has('liveConductors')) {
    data.liveOther = [...r.questions.get('liveConductors')!.of.filter((x) => isTicked(x.a)).map((x) => x.is), odd === TICK ? '' : odd].filter(Boolean).join(', ')
    data.liveConductors = 'Other'
  } else if (r.questions.has('liveConductors')) delete data.liveOther
  if (r.volts !== undefined) {
    // the bigger of two is from line to line, whichever of them is first
    const [a, b] = r.volts.split(/\s*\/\s*(?!A)/).sort((x, y) => parseFloat(y) - parseFloat(x) || 0)
    // one figure is both of them where there is one phase, and the one it can be where there are three, or where it is too much for the other
    if (b) [data.u, data.u0] = [a, b]
    else if (parseFloat(a) > 300 || (/^3/.test(str(data.liveConductors)) && /\d/.test(a))) data[parseFloat(a) > 300 ? 'u' : 'u0'] = a
    else data.u = data.u0 = a
  }
  const span = /^(\S+)\s*(?:-|–|to|and|&)\s*(\S+)$/.exec(str(data.inspDateFrom))
  if (span && dayOf(span[1]) !== span[1] && dayOf(span[2]) !== span[2]) [data.inspDateFrom, data.inspDateTo] = [dayOf(span[1]), dayOf(span[2])]
  if (typeof data.overall === 'string') data.overall = data.overall.toUpperCase()

  // ── the lists ──
  for (const [id, came] of r.came) {
    const own = partOf(r.form, 'checklist', id)!.items
    const other = new Map(came.flatMap((x) => (typeof x === 'string' ? [] : [[x.no, x] as const])))
    // the one here is the same, or the same but for how a line of it reads: there is no need to keep another
    const got = usedIn(r, id)
    const alike = own.every((x) => x.head || got.has(x.no)) && [...other.keys()].every((no) => own.some((x) => x.no === no))
    const ticks = r.across.get(id)
    // a number or a clause of ours would be read as one of theirs, where theirs has none there
    const bald = (r.byNumber.get(id) ?? 0) * 2 < came.length && own.some((x) => itemLabel(x.no, own))
    if (alike && !other.size && !ticks?.size && !bald) continue
    const clean = (x: CheckItem): string | CheckItem => (ticks?.has(x.no) || (bald && x.as === undefined) ? { ...x, ...(ticks?.has(x.no) ? { ref: undefined } : {}), ...(bald ? { as: '' } : {}) } : x.no)
    let list = came
    if (alike || ticks) {
      // ticks come across a panel and then down it. The list has its own order, with the headings that still have something under them, and what only theirs has at the end
      const under = (i: number) => own.slice(i + 1, [...own.keys()].find((k) => k > i && own[k].head)).some((x) => got.has(x.no))
      const mine = own.filter((x, i) => (x.head ? under(i) : got.has(x.no)))
      list = [...mine.map((x) => other.get(x.no) ?? x.no), ...[...other.values()].filter((x) => !own.some((y) => y.no === x.no))]
    }
    data[listKey(id)] = list.map((x) => (typeof x === 'string' ? clean(own.find((y) => y.no === x)!) : bald && x.as === undefined ? { ...x, as: '' } : x))
  }
  // ── the circuits, board by board, with what they were tested with and by whom ──
  for (const [id, list] of r.kit) data[id] = list.filter((s, _, all) => s || all.length === 1).join(', ')
  const main = mainRole(r)
  const same = (by: Signed) => !!main && PARTS.every((k) => by[k] === str(data[sigKey(main, k)]))
  if (r.boards.length && !partOf(r.form, 'boards')) {
    // a certificate that has no place for any: they are kept in words, a circuit at a time
    for (const b of r.boards) for (const c of b.circuits) keep(r, [b.f.name, `circuit ${c.no ?? ''}`].filter(Boolean).join(', '), Object.entries(c).filter(([k, v]) => k !== 'no' && !nothing(v)).map(([k, v]) => `${CIRCUIT_COLS.find((x) => x.id === k)?.label ?? k} ${v}`).join('; '))
  } else if (r.boards.length) {
    r.seen.add('boards')
    data.boards = r.boards.map((b, i): BoardSched => ({ id: `b${i + 1}`, f: { ...b.f, ...(b.by && !same(b.by) && PARTS.some((k) => b.by![k]) ? { byName: b.by.name, byPosition: b.by.position, byDate: b.by.date, bySignature: b.by.signature } : {}) }, circuits: b.circuits }))
  }
  if (r.looked && !same(r.looked)) for (const k of PARTS) data[sigKey(codedOn({ variant: r.form.variant }), k)] = r.looked[k]

  // ── what was found ──
  if (partOf(r.form, 'observations')) {
    data.obs = r.obs.map((o): ObsRow => {
      const about = ABOUT.exec(o.text)
      const no = about && r.numbers.get(about[1])
      return no ? { ...o, text: o.text.slice(about[0].length), item: no } : o
    })
  } else for (const o of r.obs) keep(r, `Observation ${o.n ?? ''}`, [o.text, o.code].filter(Boolean).join(' '))
  for (const t of r.counts) counted(r, t, r.obs)
  if (r.found?.none && r.obs.length) r.see.push('It is ticked that there is nothing to put right, and there are observations under it.')
  else if (r.found && !r.found.none && !r.obs.length) {
    // ours says that there is nothing where none are listed, and whoever signed theirs did not
    const [see, says] = r.found.some
      ? ['It is ticked that there are observations, and none are listed on it.', 'The original says that there are some, and none are listed on it.']
      : ['It does not say whether anything has to be put right, and there are no observations on it.', 'The original does not say whether there is anything to put right.']
    r.see.push(see)
    const own = partOf(r.form, 'observations')
    if (own) r.says[`${own.id}:none`] = says
  }
  // ── what is asked here, and is plain from the rest of it there ──
  const gone = new Map<string, string[]>()
  for (const s of r.form.sections) {
    const [, id, is] = /^(\w+)=([^|]+)$/.exec(s.when ?? '') ?? []
    // the lists that go with a visit are there by what it was for, so it was for those that something was put on
    if (s.kind === 'checklist' && id && fieldOf(r, id)?.many && data[id] === undefined && [...usedIn(r, s.id)].some((no) => !nothing(str(data[chkKey(s.id, no)])))) gone.set(id, [...(gone.get(id) ?? []), is])
  }
  for (const [id, all] of gone) data[id] = (fieldOf(r, id)?.options ?? []).filter((o) => all.includes(o)).join('; ')
  for (const s of r.form.sections.flatMap((x) => (x.kind === 'signatures' ? x.roles : []))) {
    const [, id, is] = /^(\w+)=([^|]+)$/.exec(s.when ?? '') ?? []
    if (id && data[id] === undefined && str(data[sigKey(s.id, 'name')])) data[id] = is
  }
  // whether there is one is asked here, and there it is plain from what is said of it
  for (const [id, ...of] of [['afddFitted', 'afddBs', 'afddRating'], ['spdFitted', 'spdBs', 'spdType'], ['ring', 'ringR1', 'ringRn', 'ringR2']]) {
    const said = of.map((k) => str(data[k])).filter(Boolean)
    if (said.length && !str(data[id]) && fieldOf(r, id)) data[id] = said.every(isNone) ? 'No' : 'Yes'
  }
  // what is written beside Other is that answer, whether or not it has a box of its own to tick
  for (const f of r.form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : []))) {
    const id = /^(\w+)=Other$/.exec(f.when ?? '')?.[1]
    if (!id || nothing(str(data[f.id])) || manyOf(data[id]).includes('Other')) continue
    if (fieldOf(r, id)?.many) data[id] = [...manyOf(data[id]).filter((x) => !nothing(x)), 'Other'].join('; ')
    else if (nothing(str(data[id]))) data[id] = 'Other'
  }
  // a list that is there for some of them only is not printed on one that says it is none of those: what was filled in is kept in words
  for (const s of r.form.sections)
    if (s.kind === 'checklist' && !holds(s.when, data))
      for (const x of allItems(s, data)) if (!x.head && !nothing(str(data[chkKey(s.id, x.no)]))) keep(r, `${itemLabel(x.no, s.items)} ${x.text}`, str(data[chkKey(s.id, x.no)]))
  // a line that is numbered by something else than its place in the table
  for (const s of r.form.sections) {
    if (s.kind !== 'table' || !s.numbered) continue
    const [no, shown] = [s.numbered, saidRows(s, data)]
    rowsOf(s, data).forEach((x, i) => x[no] && !shown.some((y) => y[no] === x[no]) && keep(r, `${s.title}, line ${i + 1}`, `number ${x[no]}`))
  }

  // ── the firm, and any other that signed for a part ──
  const firms = [...r.firms].filter(([, f]) => Object.values(f).some((v) => !nothing(v ?? '')))
  const whole = (f: Row) => ({ name: f.company ?? '', address: f.firmAddress ?? '', postcode: f.firmPostcode ?? '', registration: f.firmReg ?? '', phone: f.firmPhone ?? '' })
  if (Object.values(r.company).every((v) => !v) && firms.length) r.company = whole((firms.find(([role]) => role === main) ?? firms.at(-1)!)[1])
  for (const [role, f] of firms) {
    const it = whole(f)
    if ((Object.keys(it) as (keyof typeof it)[]).every((k) => it[k] === r.company[k])) continue
    if (f.company) data[sigKey(role, 'company')] = f.company
    const address = [f.firmAddress, f.firmPostcode].filter(Boolean).join('\n')
    if (address) data[sigKey(role, 'firmAddress')] = address
    if (f.firmReg) data[sigKey(role, 'firmReg')] = f.firmReg
    if (f.firmPhone) data[sigKey(role, 'firmPhone')] = f.firmPhone
  }
  // the second of two designers is there only where there was one
  for (const x of r.form.sections.flatMap((s) => (s.kind === 'signatures' ? s.roles : []))) if (x.optional && PARTS.every((k) => !str(data[sigKey(x.id, k)]))) for (const k of PARTS) delete data[sigKey(x.id, k)]

  if (data.siteAddress === '' && data.clientAddress) {
    data.siteAddress = data.clientAddress
    r.see.push('The installation address was left empty on it, so the client’s is used.')
  }
}

/** Things that have an "and" in them already, one after another. */
const andThen = (x: readonly string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')}, and ${x[x.length - 1]}`)
/** "circuits 1 to 4": some of the lines of a board. Where all of them are on the one phase, "3 L1", that is not said of each. */
function waysOn(b: BoardSched, on: readonly number[]): string {
  const nos = b.circuits.map((c, i) => c.no || String(i + 1))
  const one = new Set(nos.map((n) => /\s*L[123]$/i.exec(n)?.[0].trim().toUpperCase() ?? '')).size === 1
  return `circuit${on.length > 1 ? 's' : ''} ${wayWords(on.map((i) => (one ? nos[i].replace(/\s*L[123]$/i, '') : nos[i])))}`
}
/** The letters that cannot be right are put right, and that is said, with what stood there. */
function letters(r: Reading): Pick<Copied, 'right'> & { fixed: NonNullable<Copied['from']['fixed']> } {
  const wrong = slips(r.data)
  const right: string[] = []
  const boards = (r.data.boards as BoardSched[] | undefined) ?? []
  const by = new Map<number | undefined, Slip[]>()
  for (const x of wrong) by.set(x.board, [...(by.get(x.board) ?? []), x])
  for (const [i, all] of by) {
    const b = i === undefined ? undefined : boards[i]
    /** Which of them: "circuits 1 to 4", or what feeds the board. */
    const whose = (those: readonly Slip[]) => {
      const ways = those.flatMap((x) => x.row ?? [])
      return [b && ways.length ? waysOn(b, ways) : '', b && ways.length < those.length ? 'what feeds the board' : ''].filter(Boolean).join(' and ')
    }
    /** Each letter, and which of them have it. */
    const each = (of: (x: Slip) => string) =>
      [...new Set(all.map(of))].map((letter) => {
        const who = whose(all.filter((x) => of(x) === letter))
        return who ? `${letter} for ${who}` : letter
      })
    // and how it is known, or that it is not
    const known = new Set(all.map((x) => x.by))
    const how = known.size > 1 ? 'It is' : known.has('zs') ? `By the maximum Zs beside ${all.length > 1 ? 'each' : 'it'}, it is` : known.has('swapped') ? 'The two letters were in each other’s place: it is' : 'Nothing on it says which, so it is'
    const usual = known.size > 1 ? all.filter((x) => x.by === 'usual') : []
    const end = `${usual.length ? ` Nothing on it says which for ${whose(usual)}, and B is the usual one.` : ''} Change it if that is not what is fitted.`
    const [was, now] = [each((x) => x.was), each((x) => x.to.type)]
    // the letter of its RCD, whether that was put there now or was there already
    const beside = (x: Slip) => letterOf(x.row !== undefined ? b?.circuits[x.row]?.rcdType : b ? '' : str(r.data.rcdType))
    const rcd = new Set(all.map((x) => x.to.rcdType ?? (/^(AC?|F|B)$/.test(beside(x)) ? beside(x) : '')))
    const [letter, about, on] = [all[0].was, was[0].slice(all[0].was.length), b && boards.length > 1 ? ` on ${b.f.name || `board ${i! + 1}`}` : '']
    const its = `${how.startsWith('Nothing') ? ', the usual one' : ''}${rcd.size > 1 ? ', with the type of its RCD in the box for that' : [...rcd][0] && `, with ${[...rcd][0]} as the type of its RCD`}`
    right.push(
      was.length + now.length === 2
        ? `The certificate has ${letter} as the type of the breaker${about}${on}. ${letter} is a type of RCD: a breaker or an RCBO is B, C or D. ${how} down here as type ${all[0].to.type}${its}.${end}`
        : `The certificate has a type of RCD as the type of the breaker${on}: ${andThen(was)}. A breaker or an RCBO is B, C or D. ${how} down here as ${andThen(now.map((x) => `type ${x}`))}${its}.${end}`,
    )
  }
  if (wrong.length) Object.assign(r.data, putRight(r.data, wrong))
  // a letter that cannot be, with nothing on it that says what it should be, is left as it is, and that is said
  const tell = (is: (x: Row) => boolean, says: string) => {
    const on = ((r.data.boards as BoardSched[] | undefined) ?? []).flatMap((b, i) => {
      const ways = b.circuits.flatMap((x, k) => (!isSpare(x) && is(x) ? [k] : []))
      return ways.length ? [`on ${waysOn(b, ways)}${boards.length > 1 ? ` of ${b.f.name || `board ${i + 1}`}` : ''}`] : []
    })
    if (is({ bs: str(r.data.devBs), type: str(r.data.devType), rcdType: str(r.data.rcdType) })) on.push('')
    for (const where of on) r.see.push(says.replace(' @', where && ` ${where}`))
  }
  // an RCD that has a line of its own, for all that it feeds, has a letter like that by rights, and so has the category of an MCCB and the system of a fuse
  const could = (bs = '') => /61008|62423|4293|7288|\bRCC[BD]\b|\bRCD\b/i.test(bs) || !['BS3871', undefined].includes(deviceBy(bs))
  tell((x) => /^(A|AC|F)$/.test(letterOf(x.type)) && !could(x.bs), 'The type of the breaker @ is one that only an RCD can have, and nothing on it says what it should be. It is as the certificate has it.')
  tell((x) => /^[CD]$/.test(letterOf(x.rcdType)), 'The type of the RCD @ is one that only a breaker can have: an RCD is type AC, A, F or B. It is as the certificate has it.')
  return { right, fixed: wrong.flatMap((x) => x.boxes) }
}

/** The standards it was issued to, as ours has them under its title, each in the edition that is printed on theirs and in none where it does not say. Those of the Wiring Regulations are the ones that ours has in most of what it says. */
function editionOf(form: FormDef, front: string, all: string): string {
  if (form.standard.includes('BS 7671:')) {
    const own = /BS 7671:\d{4}(?:\+A\d+:\d{4})*(?:,| \(IET Wiring Regulations\))?(?: as)? amended to \d{4}/.exec(front)?.[0] ?? /BS 7671:\d{4}(?:\+A\d+:\d{4})*/.exec(front)?.[0]
    return !own ? 'BS 7671' : own.slice(-4) === STANDARD.slice(-4) ? STANDARD : own
  }
  // it was up to a recommendation that has had others after it
  if (form.id === 'sseg') return form.standard.replace(/^(\w+ Recommendation)s .*$/, (was, name: string) => (UNDER.test(front) ? `${name} ${UNDER.exec(front)![0]}` : was))
  const said = all.replace(/\bBS ?-(?=\d)/g, 'BS ').replace(/\bBS ?EN ?(?=\d)/g, 'BS EN ')
  return form.standard.replace(/(BS(?: EN)? \d+(?:-\d+)*):\d{4}(?:\+A\d+:\d{4})*/g, (_, name: string) => new RegExp(`${name}:\\d{4}(?:\\+A\\d+:\\d{4})*`).exec(said)?.[0] ?? name)
}
const UNDER = /\bG(?:98|99)(?:\/NI)?\b|\bG(?:83|59)\/\d/

/** Its title, where ours calls the same thing something else: a certificate there and a record here. It is in capitals on theirs. */
function titleOf(form: FormDef, said: string): string | undefined {
  const kinds = (s: string) => [...new Set(s.toLowerCase().match(/certificate|report|record|notification|confirmation|list/g) ?? [])].sort().join()
  if (!kinds(said) || kinds(said) === kinds(form.title)) return undefined
  const ours = new Map(form.title.split(/\s+/).map((w) => [w.toLowerCase(), w]))
  return said.toLowerCase().split(/\s+/).map((w, i) => ours.get(w) ?? (i && /^(and|or|of|for|the|in|on|to|an?)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ')
}

/** What is an answer here, and is printed there: the whole of the form is for the one answer. */
const PRINTED: Record<string, (front: string) => Record<string, string>> = {
  'pv-inspect': (s): Record<string, string> => (/\binspected to the requirements of IEC 60364-6\b/.test(s) ? { acInspected: 'Yes' } : {}),
  'pv-handover': (s): Record<string, string> => ({ ...(/\bMIS 3002\b/.test(s) ? { mcsIs: 'Yes' } : {}), ...(/\bperformance using the MCS Method\b/i.test(s) ? { pvYieldBy: 'The MCS method' } : {}) }),
  sseg: (s) => ({ gUnder: UNDER.exec(s)?.[0] ?? '', ...(/\bI enclose a copy of the circuit diagram\b/.test(s) ? { diagramSent: 'Yes' } : {}) }),
}
/** What is said under a heading of ours of how the work was done, where theirs says nothing of the kind. A copy does not say it. */
const UNSAID: Record<string, string[]> = { visual: ['visit'] }
/** The parts of ours that theirs has not got. On the copy there is nothing said of what was never asked. */
const without = (r: Reading): string[] =>
  r.form.sections.flatMap((s) => (s.kind === 'signatures' ? s.roles.map((x) => `sig:${x.id}`) : s.kind === 'fields' || s.kind === 'text' ? [] : [s.id])).filter((id) => !r.seen.has(id))

/** What a PDF has where nobody can tell which letter or sign it is, as one that has been through another program can have for every tick. */
const UNKNOWN = /[\ufffd\ue000-\uf8ff]/
export async function readTheirs(pages: readonly Page[]): Promise<Copied> {
  const sheets = pages.map(sheetOf)
  const { kind, title: called = '' } = (sheets[0] && titled(sheets[0])) ?? {}
  const form = kind && pickOf(kind.form)
  if (!kind || !form) throw new StaysPdf('kind')
  const [front, all] = [pages.slice(0, 1), pages].map((ps) => ps.flatMap((p) => p.words.map((w) => w.s)).join(' ').replace(/\s+/g, ' ').replace(/(\d) :(?=\d{4})/g, '$1:'))
  const standard = editionOf(form, front, all)
  const printed = PRINTED[form.id]?.(front) ?? {}
  const r: Reading = {
    kind, form, data: { ...(form.variant ? { variant: form.variant } : {}), ...printed }, number: '', company: { name: '', address: '', postcode: '', phone: '', registration: '' }, firms: new Map(), questions: new Map(), boards: [], counts: [], kit: new Map(), obs: [], came: new Map(), numbers: new Map(), across: new Map(), byNumber: new Map(), seen: new Set(), says: Object.fromEntries((UNSAID[form.id] ?? []).map((id) => [id, ''])), photos: [], also: [], see: [], full: 0, lined: 0, known: 0, odd: 0,
    same: standard === STANDARD,
  }
  for (const [n, s] of sheets.entries()) {
    // one of the sheets that go on from a certificate has a title of its own, wherever it is
    const more = n && s.title ? kindOf(s) : undefined
    // and so has the front of another certificate, with a number of its own. What is on two of them is never put on one
    const no = more && !isSheet(more.form) ? s.panels.flatMap((q) => q.answers).find((a) => /^certificate number/.test(plain(a.label))) : undefined
    if (no && !(more!.form === kind.form && r.number && textOf(no.words) === r.number)) throw new StaysPdf('several')
    // photos, each with what is written under it: on pages with no headings, so not a firm's sign
    const under = new Set<Answer>()
    if (!s.panels.some((q) => q.title))
      for (const pic of s.pics.filter((x) => x.w > 60 && x.h > 60)) {
        const near = s.panels.flatMap((q) => q.answers).filter((a) => !under.has(a) && a.y > pic.y + pic.h - 30 && a.y < pic.y + pic.h + 40 && a.x < pic.x + pic.w && a.x + a.w > pic.x).sort((a, b) => a.y - b.y)[0]
        if (near) under.add(near)
        await photo(r, pic, near ? textOf(near.words) : '')
      }
    for (const q of s.panels) await readPanel(r, s, q, more && isSheet(more.form) ? { ...more, lines: [...more.lines, ...kind.lines] } : kind, under)
  }
  if (!sheets.some((s) => s.panels.some((q) => q.title)) || r.known < r.full / 2) throw new StaysPdf('laid')
  finish(r)
  const written = sheets.flatMap((s) => s.panels).flatMap((q) => [...q.answers, ...q.tables.flatMap((t) => t.cells)]).map((b) => textOf(b.words))
  if (written.some((s) => UNKNOWN.test(s) && !/[a-z\d]/i.test(s))) throw new StaysPdf('laid')
  if (written.some((s) => UNKNOWN.test(s))) r.see.push('There is a letter or a sign on it that could not be read. Look for it in what is written.')
  const { right, fixed } = letters(r)
  // what is printed on every one of them is an answer where somebody wrote on it, and none on an empty one
  const empty = r.full <= r.lined
  if (empty) for (const [k, v] of Object.entries(printed)) if (r.data[k] === v) delete r.data[k]
  if (r.also.length) r.data.also = r.also.join('\n')
  if (r.odd) r.see.push(`${r.odd === 1 ? 'One thing on it has' : `${r.odd} things on it have`} no place on the form here. What ${r.odd === 1 ? 'it says is' : 'they say is'} at the end, under “Also on the original”.`)

  const model = pages.map((p) => p.words.find((w) => /^\s*this form is based/i.test(w.s))?.s.trim()).find(Boolean)?.replace(/\s*Copyright .*$/i, '')
  const main = mainRole(r)
  const issued = main ? str(r.data[sigKey(main, 'date')]) : ''
  const upTo = /up to \d+ ?a supply/i.exec(sheets[0].title)?.[0].toLowerCase().replace(/(\d+) ?a/, '$1 A')
  const title = upTo ? `${form.title} – ${upTo}` : titleOf(form, called)
  const list = form.assess && sheets.flatMap((s) => s.panels).find((q) => /inspection schedule|schedule of inspections/i.test(q.title))?.title
  return {
    formId: form.id,
    number: r.number,
    ...(/^\d{4}-/.test(issued) ? { issued } : {}),
    data: r.data,
    company: r.company,
    from: {
      app: EASYCERT,
      standard,
      ...(model ? { model } : {}),
      ...(title ? { title } : {}),
      ...(list ? { schedule: sentence(list).replace(/(\d+) ?a\b/i, '$1 A') } : {}),
      without: without(r),
      ...(Object.keys(r.says).length ? { says: r.says } : {}),
      ...(fixed.length ? { fixed } : {}),
    },
    photos: r.photos,
    by: { name: main ? str(r.data[sigKey(main, 'name')]) : '', position: main ? str(r.data[sigKey(main, 'position')]) : '' },
    right,
    // one that nobody has written on has nothing to be looked at but that
    see: empty ? ['Nothing has been filled in on it.'] : r.see,
  }
}
