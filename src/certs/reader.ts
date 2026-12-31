// Reading a certificate made somewhere else. Every firm's software lays its forms out in its own way, so
// nothing here depends on any one of them: it goes by the words printed beside or above a box, and by what
// is in the box looking like what it should be. It is a first guess, always shown to be checked, and what
// it is not sure of it leaves blank.

import type { Bit } from '../platform/pdf'
import { addressLines } from '../model/address'
import { OTHER } from './names'

export interface Found {
  formId?: string
  /** What it is, where it is none of the forms here. */
  kind?: string
  number?: string
  issued?: string
  due?: string
  client?: string
  address?: string
  by?: string
  result?: 'ok' | 'bad'
}

// ───────────────────────── what kind it is ─────────────────────────

/** A fire alarm's certificates are titled either way round: "Fire alarm system design certificate", and "Certificate of design of a fire alarm system". */
const fire = (what: string) => new RegExp(`fire\\s+(?:detection|alarm).*(?:${what})|(?:${what}).*fire\\s+(?:detection|alarm)`, 'i')
const lights = (what: string) => new RegExp(`emergency\\s+(?:escape\\s+)?lighting.*(?:${what})`, 'i')
const solar = (what: string) => new RegExp(`(?:photovoltaic|solar|\\bPV\\b).*(?:${what})`, 'i')
/** Titles, the particular before the general. */
const TITLES: [RegExp, string, string?][] = [
  [/continuation.*(deviation|departure)/i, 'sheet-deviations'],
  [/continuation.*observation/i, 'sheet-observations'],
  [/continuation.*comment/i, 'sheet-comments'],
  [/continuation.*(circuit|board|test\s+result)/i, 'sheet-board'],
  [/multiple\s+(minor\s+)?works/i, 'meiwc-many'],
  [/minor\s+(electrical\s+)?(installation\s+)?works?\b|\bMEIWC\b/i, 'meiwc'],
  [/visual\s+(condition|inspection)\s+report/i, 'visual'],
  [/electrical\s+installation\s+condition\s+report|\bEICR\b|periodic\s+inspection\s+report/i, 'eicr'],
  [/electrical\s+installation\s+certificate|\bEIC\b/i, 'eic'],
  [/remedial\s+works?\s+(certificate|confirmation|report)|confirmation\s+of\s+remedial/i, 'remedial'],
  [/fire\s+risk\s+assessment/i, OTHER, 'Fire risk assessment'],
  [/legionella/i, OTHER, 'Legionella risk assessment'],
  [/fire\s+extinguish/i, 'extinguishers'],
  [/domestic\s+(fire|smoke).*(servic|inspection)|(smoke|heat)\s+alarms?.*(servic|inspection)/i, 'fire-domestic-service'],
  [/domestic\s+(fire|smoke)|(smoke|heat)\s+alarms?.*(certificate|report)/i, 'fire-domestic'],
  // the grades are those of the alarms in a home
  [fire('\\bgrades?\\s+[A-F]\\d?\\b'), 'fire-domestic'],
  [fire('device\\s+list|(?:list|schedule)\\s+of\\s+devices'), 'fire-devices'],
  [fire('accept'), 'fire-accept'],
  [fire('verif'), 'fire-verify'],
  [fire('extension|modif'), 'fire-modify'],
  [fire('commission'), 'fire-commission'],
  [/fire\s+(detection|alarm).*(servic|inspection|maintenance|periodic|test)/i, 'fire-service'],
  [fire('install'), 'fire-install'],
  [fire('design'), 'fire-design'],
  [/fire\s+(detection|alarm).*(certificate|completion)/i, 'fire-install'],
  [lights('device\\s+list'), 'el-devices'],
  [lights('small\\s+new'), 'el-small'],
  [lights('existing'), 'el-existing'],
  [lights('monthly'), 'el-monthly'],
  [lights('completion|commission|install'), 'el-completion'],
  [/emergency\s+(escape\s+)?lighting/i, 'el-periodic'],
  [/(electric(al)?\s+vehicle|\bEV\b).*(charg|certificate|install)/i, 'ev'],
  [/\bG(83|59|98|99)\b.*(commission|confirm|notif|install)|\bSSEG\b|small[\s-]*scale\s+embedded/i, 'sseg'],
  [solar('hand\\s*-?over'), 'pv-handover'],
  [solar('check\\s*-?list'), 'pv-check'],
  [solar('verification'), 'pv'],
  [solar('array\\s+test'), 'pv-array'],
  [solar('inspection\\s+report'), 'pv-inspect'],
  [/photovoltaic|solar\s+(pv|panel)|\bPV\b\s+(system|array|install)/i, 'pv'],
  [/portable\s+appliance|\bPAT\b\s+(test|cert|report|register)|in-?service\s+inspection\s+and\s+test/i, 'pat'],
  [/danger(ous)?\s+(condition\s+)?(notice|notification)/i, 'danger'],
  [/safe\s+isolation|isolation\s+(certificate|record)/i, 'isolation'],
  [/point.of.work\s+risk|risk\s+assessment\s*$/i, 'risk'],
  [/job\s+completion|job\s+sheet|handover\s+record/i, 'handover'],
  [/gas\s+safety|\bCP\s?12\b/i, OTHER, 'Gas safety record'],
  [/energy\s+performance\s+certificate|\bEPC\b/i, OTHER, 'Energy performance certificate'],
  [/building\s+regulations?\s+(compliance\s+)?(certificate|compliance)/i, OTHER, 'Building Regulations compliance certificate'],
  [/lightning\s+protection/i, OTHER, 'Lightning protection certificate'],
  [/asbestos/i, OTHER, 'Asbestos report'],
]
/** What a file is called says it more loosely than a title does. */
const NAMES: [RegExp, string, string?][] = [
  ...TITLES,
  [/minor\s*works?|\bMW\b/i, 'meiwc'],
  [/condition\s+report/i, 'eicr'],
  [/fire\s*alarm/i, 'fire-service'],
  [/\bPAT\b/i, 'pat'],
  [/\bPV\b|solar/i, 'pv'],
  [/\bEV\b|car\s*charger/i, 'ev'],
]

const kindOf = (s: string, list: typeof TITLES) => list.find(([re]) => re.test(s))

// ───────────────────────── dates ─────────────────────────

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const DATES = [
  { re: /(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g, at: (m: RegExpMatchArray) => [m[1], m[2], m[3]] },
  { re: /(?<![\d/.])(\d{1,2})\s?[/.-]\s?(\d{1,2})\s?[/.-]\s?(\d{4}|\d{2})(?![\d/])/g, at: (m: RegExpMatchArray) => [m[3], m[2], m[1]] },
  { re: new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?[\\s-]*(?:of\\s+)?${MONTH}\\.?,?[\\s-]*(\\d{4}|\\d{2})(?!\\d)`, 'gi'), at: (m: RegExpMatchArray) => [m[3], m[2], m[1]] },
  { re: new RegExp(`\\b${MONTH}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})(?!\\d)`, 'gi'), at: (m: RegExpMatchArray) => [m[3], m[1], m[2]] },
]
const two = (n: number) => String(n).padStart(2, '0')

/** Every date written in some words, as yyyy-mm-dd. The day comes first, as it does here. */
export function datesIn(s: string): string[] {
  const out: { at: number; d: string }[] = []
  for (const { re, at } of DATES)
    for (const m of s.matchAll(re)) {
      const [yy, mm, dd] = at(m)
      const y = Number(yy) + (yy.length === 2 ? 2000 : 0)
      const mo = /^\d/.test(mm) ? Number(mm) : MONTHS.indexOf(mm.slice(0, 3).toLowerCase()) + 1
      const d = Number(dd)
      if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > new Date(y, mo, 0).getDate()) continue
      out.push({ at: m.index ?? 0, d: `${y}-${two(mo)}-${two(d)}` })
    }
  return out.sort((a, b) => a.at - b.at).map((x) => x.d)
}

const COUNT: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 }
/** "not more than 5 years", in months. */
function intervalIn(s: string): number | undefined {
  const m = /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s*(?:\(\s*\d{1,2}\s*\)\s*)?-?\s*(year|yr|month|mth)s?\b/i.exec(s)
  if (!m) return undefined
  const n = COUNT[m[1].toLowerCase()] ?? Number(m[1])
  const months = /^y/i.test(m[2]) ? n * 12 : n
  return months > 0 && months <= 180 ? months : undefined
}
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const to = new Date(Date.UTC(y, m - 1 + months, 1))
  const last = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() + 1, 0)).getUTCDate()
  return `${to.getUTCFullYear()}-${two(to.getUTCMonth() + 1)}-${two(Math.min(d, last))}`
}

// ───────────────────────── words as they lie on the page ─────────────────────────

interface Cell extends Bit {
  page: number
  row: number
}

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Bits of text put together into what is read as one piece: along a line, up to the next wide gap. */
export function cellsOf(pages: readonly (readonly Bit[])[]): Cell[][] {
  const rows: Cell[][] = []
  pages.forEach((bits, page) => {
    const left = bits.filter((b) => b.s.trim()).sort((a, b) => a.y - b.y || a.x - b.x)
    const lines: Bit[][] = []
    for (const b of left) {
      const line = lines[lines.length - 1]
      if (line && Math.abs(line[0].y - b.y) <= Math.max(1.5, Math.min(line[0].h, b.h) * 0.45)) line.push(b)
      else lines.push([b])
    }
    for (const line of lines) {
      line.sort((a, b) => a.x - b.x)
      const row: Cell[] = []
      for (const b of line) {
        const last = row[row.length - 1]
        const gap = last ? b.x - (last.x + last.w) : Infinity
        // a label ends where its colon is, whatever comes straight after it is what was filled in
        if (last && gap < Math.max(last.h, b.h) * 0.75 && Math.abs(last.h - b.h) < Math.max(last.h, b.h) * 0.35) {
          last.s += gap > b.h * 0.12 && !/\s$/.test(last.s) ? ` ${b.s}` : b.s
          last.w = b.x + b.w - last.x
        } else row.push({ ...b, page, row: rows.length })
      }
      for (const c of row) c.s = tidy(c.s)
      rows.push(row.filter((c) => c.s))
    }
  })
  return rows
}

// ───────────────────────── labels, and what is beside them ─────────────────────────

/** Words that name a box rather than fill one. */
const LABEL =
  /^((details|name|address|date|telephone|tel|phone|mobile|e-?mail|post\s?code|position|signature|signed|occupier|client|customer|company|contractor|trading|installation|property|site|premises|reason|description|extent|records?|estimated|certificate|report|job|order|reference|ref|number|no|engineer|inspector|tested|inspected|authori[sz]ed|designer|constructor|qualified|registration|enrolment|membership|branch|limitations?|agreed|purpose|period|recommended?|next|overall|outcome|result|assessment|declaration|section|part|page|type|supply|earthing|print|name\(s\)|landlord|tenant|agent|uprn|website|web|fax|contact|scheme|evidence|if\s|is\s)\b)/i
const isLabel = (s: string) => /[:?]\s*$/.test(s) || (LABEL.test(s) && !/\d/.test(s) && s.split(' ').length <= 9) || /^\(.*\)$/.test(s)

type Pick<T> = (s: string, c?: Cell) => T | undefined

/** What stands beside, beneath, or after the words that ask for it. */
function answer<T>(rows: Cell[][], ask: RegExp, take: Pick<T>, where?: (c: Cell) => boolean, not?: RegExp): { v: T; at: Cell } | undefined {
  for (const row of rows)
    for (let i = 0; i < row.length; i++) {
      const c = row[i]
      const m = ask.exec(c.s)
      if (!m || m.index > 0 || not?.test(c.s) || (where && !where(c))) continue
      const rest = c.s.slice(m[0].length).replace(/^\s*(\([^)]*\))?\s*[:.\-–—]*\s*/, '')
      // "Landlord gas safety record" is not the name of the landlord: a word on its own needs a colon after it
      const joined = !/^\w+$/.test(m[0].trim()) || /^\s*(\([^)]*\))?\s*[:\-–—]/.test(c.s.slice(m[0].length))
      if (rest && !joined && !/\d/.test(rest)) continue
      const after = rest && take(rest, c)
      if (after) return { v: after, at: c }
      // words that only begin the same way: "Client declaration" does not ask who the client is
      if (rest && !/^[):.\s]*$/.test(rest) && !/[:?]\s*$/.test(c.s) && rest.split(' ').length > 5) continue
      const right = row[i + 1]
      // small words over bigger ones: what fills the box is beneath, and what is beside it is the next box
      const over = !!right && right.h < c.h * 1.1 && rows.slice(c.row + 1, c.row + 3).some((n) => n.some((x) => x.page === c.page && Math.abs(x.x - c.x) < c.h && x.h > c.h * 1.15 && x.y - c.y < c.h * 3))
      const beside = right && !over && !isLabel(right.s) && right.x - (c.x + c.w) < 260 ? take(right.s, right) : undefined
      if (beside) return { v: beside, at: right }
      // beneath: the first thing in the same column, on one of the next lines
      const end = row[i + 1]?.x ?? Infinity
      for (const next of rows.slice(c.row + 1, c.row + 4)) {
        const under = next.find((x) => x.page === c.page && x.x > c.x - c.h * 1.5 && x.x < Math.min(end - 2, c.x + Math.max(c.w, 40)))
        if (!under) continue
        if (under.y - c.y > Math.max(30, c.h * 4)) break
        const v = isLabel(under.s) ? undefined : take(under.s, under)
        if (v) return { v, at: under }
        break
      }
    }
  return undefined
}

const POSTCODE = /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i
const wordy = (s: string) => (/[a-z]{2}/i.test(s) && !/^(n\/?a|none|yes|no|as above|see|same as|tbc|details|the\s+installation|satisfactory)\b/i.test(s) ? s : undefined)

const person: Pick<string> = (s) => {
  const v = wordy(s.replace(/\s*(address|tel|telephone|phone|email|post\s?code)\s*:.*$/i, ''))
  return v && v.length <= 90 && !isLabel(v) && !datesIn(v).length && !/@|https?:|\bno\.\s/i.test(v) ? v.replace(/[,;:\s]+$/, '') : undefined
}

const NUMBER = /[A-Z0-9][A-Z0-9/_\-.]*\d[A-Z0-9/_\-.]*|\d/i
const number: Pick<string> = (s) => {
  const m = NUMBER.exec(s.replace(/^(no|number|ref)\.?\s*:?\s*/i, ''))
  if (!m || m.index > 12) return undefined
  const v = m[0].replace(/[.\-/_]+$/, '')
  if (datesIn(v).length || /^0\d{9,10}$/.test(v) || v.length > 32 || /^(bs|iet)$/i.test(v) || /bs\s*7671|page\s+\d/i.test(s)) return undefined
  const words = s.slice(0, m.index).trim()
  // "EICR 1042": the letters are part of it
  const lead = /^[A-Z]{2,6}$/.test(words) ? `${words} ` : ''
  const rev = /\brev(?:ision)?\.?\s*([A-Z])\b/i.exec(s.slice(m.index))
  return `${lead}${v}${rev ? ` Rev ${rev[1].toUpperCase()}` : ''}`
}

/** The address that starts at a cell: that line, and the ones under it until something else begins. */
function addressFrom(rows: Cell[][], first: string, at: Cell): string {
  const lines = [first]
  let last = at
  /** The postcode, in a box of its own on the same line. */
  const beside = (c: Cell) => rows[c.row].filter((x) => x.x > c.x && /^post\s?code/i.test(x.s)).map((x) => POSTCODE.exec(x.s)?.[0] ?? POSTCODE.exec(rows[c.row].find((y) => y.x > x.x)?.s ?? '')?.[0]).find(Boolean)
  // when it follows its label on the same line, what comes beneath it may start at the label or at the address
  const edge = at.s === first ? at.x : undefined
  for (const next of rows.slice(at.row + 1, at.row + 7)) {
    if (POSTCODE.test(lines[lines.length - 1])) break
    const code = beside(last)
    if (code) {
      lines.push(code)
      break
    }
    const c = next.find((x) => x.page === at.page && x.x >= at.x - at.h && x.x < at.x + Math.max(at.w, 60))
    if (!c) continue
    if (c.y - last.y > Math.max(last.h, c.h) * 2.4) break
    const its = /^post\s?code\s*:?\s*(.*)$/i.exec(c.s)
    if (its) {
      const v = POSTCODE.exec(its[1])?.[0] ?? next.map((x) => POSTCODE.exec(x.s)?.[0]).find(Boolean)
      if (v) lines.push(v)
      break
    }
    if (isLabel(c.s) || (edge !== undefined && Math.abs(c.x - edge) > at.h * 1.2) || Math.abs(c.h - at.h) > at.h * 0.3) break
    lines.push(c.s)
    last = c
  }
  return lines.join('\n').replace(/,\s*(?=\n|$)/g, '').trim()
}

const HEAD_CLIENT = /\b(client|customer|person ordering|ordered by|landlord)\b/i
const HEAD_SITE = /\b(installation|premises|site|property)\b/i

/** Which part of the form a plain "Name" or "Address" box is in: the last heading above it, on its side of the page. */
function part(rows: Cell[][], c: Cell): 'client' | 'site' | 'firm' | undefined {
  // straight above it first: on a page in columns, what is to the left belongs to another part
  for (const near of [true, false])
    for (let r = c.row; r >= Math.max(0, c.row - 14); r--) {
      const heads = rows[r].filter((x) => x.page === c.page && (r < c.row || x.x < c.x) && (near ? Math.abs(x.x - c.x) <= x.h * 2 : x.x <= c.x) && x.s.length < 90 && x !== c)
      for (const h of heads.reverse()) {
        if (/\b(contractor|company|trading)\b/i.test(h.s)) return 'firm'
        if (HEAD_CLIENT.test(h.s)) return 'client'
        if (HEAD_SITE.test(h.s) && /details|address|particulars|^\W*(the\s+)?(installation|site|property|premises)\b/i.test(h.s)) return 'site'
      }
    }
  return undefined
}

// ───────────────────────── the whole of it ─────────────────────────

const ASK = {
  number: /^(electrical\s+|installation\s+|condition\s+|inspection\s+|test\s+|our\s+|unique\s+|this\s+){0,3}(certificate|cert|report|record|form|document|unique|our|eicr|eic)\.?\s*(reference|ref|serial|unique)?\.?\s*(no|number|num|ref|reference|id|#)\b\.?/i,
  numberToo: /^(reference|ref|number|no|serial)\b\.?(\s*(no|number)\b\.?)?/i,
  issued: /^(date\s+(of\s+)?(issued?|(the\s+)?(certificate|report))|(certificate|report)\s+(issued?\s+)?date|issued?\s+date|date\s+issued|issued(\s+on)?)\b/i,
  tested: /^(date\W*s?\W*\s*(of|on\s+which|when)?\s*(the\s+)?(inspection|test|visit|service|completion|commission|work)|(inspection|test|visit|service|completion|commissioning)\s+date|date\s+(inspected|tested|completed|commissioned|serviced))/i,
  date: /^(signed\s+)?dated?\b/i,
  client: /^((client|occupier|owner)\s*\/\s*(responsible\s+person|occupier|owner|landlord)|(the\s+)?responsible\s+person|person\s+responsible(\s+for\s+the\s+(installation|premises|building))?|name\s+(and\s+address\s+)?of\s+(the\s+)?(client|customer)|(details\s+of\s+(the\s+)?)?(client|customer|landlord)(['’]?s)?(\s+(details|name(\s+(and|&)\s+address)?))?|(details\s+of\s+(the\s+)?)?person\s+ordering(\s+the)?(\s+(report|work|certificate))?|(work\s+|report\s+)?ordered\s+by)\b/i,
  site: /^((address|location|details)\s+of\s+(the\s+)?(protected\s+)?(installation|premises|property|site|dwelling|building|danger)|site$|site\s*:|(installation|site|property|premises|job|inspection|work)\s+(address|location)|location\s+(and|&)\s+address)\b/i,
  name: /^name\b/i,
  address: /^(full\s+)?address\b/i,
  by: /^(trading\s+(title|name|as)|company(\s+name)?|(approved\s+|electrical\s+)?contractor(['’]?s)?(\s+(name|company))?|name\s+of\s+(the\s+)?(company|contractor|firm|organisation)|organisation(\s+name)?|business(\s+name)?|for\s*(and|\/|&)\s*on\s+behalf\s+of(\s+\(?company\)?)?)\b/i,
  overall: /^(overall\s+(assessment|condition|result|outcome)|(outcome|result|assessment)\s+of\s+(the\s+)?(inspection|assessment|test)|general\s+condition|assessment|overall|outcome|result)\b/i,
}
const CLIENT_NOT = /declaration|signature|agreed|copy|received|number|\bno\b|ref|reason|position|represent/i

const verdict: Pick<'ok' | 'bad'> = (s) => {
  const bad = /\b(un-?satisfactory|not\s+satisfactory|fail(ed)?)\b/i.test(s)
  const ok = /(?<!un|un-|not\s)\b(satisfactory|pass(ed)?)\b/i.test(s)
  return s.length > 60 || bad === ok ? undefined : bad ? 'bad' : 'ok'
}

/** The ones that say whether what they are of was satisfactory. */
const JUDGED = ['eicr', 'visual', 'el-periodic', 'el-monthly', 'fire-service', 'fire-domestic-service', 'extinguishers']

/** What can be told of a certificate from the words on its pages and what its file is called. `today` stops a date still to come being taken for the day it was issued. */
export function readCertificate(pages: readonly (readonly Bit[])[], fileName: string, today: string): Found {
  const out: Found = {}
  const rows = cellsOf(pages)
  const front = rows.filter((r) => r[0]?.page < 2)
  const say = (r: Cell[]) => r.map((c) => c.s).join(' ')

  // the title is the biggest thing on the first page that names a certificate; one over two or three lines is read as one
  const sizes = front.flatMap((r) => r.map((c) => c.h)).sort((a, b) => a - b)
  const usual = sizes[Math.floor(sizes.length / 2)] ?? 0
  /** How big its words are. The number of a part of the form, in a corner, is often bigger than the heading beside it, and is no title. */
  const size = (r: Cell[]) => Math.max(0, ...r.filter((c) => /[a-z]{2}/i.test(c.s)).map((c) => c.h))
  const goesOn = (a: Cell[], b?: Cell[]) => !!b?.[0] && b[0].page === a[0].page && Math.abs(size(b) - size(a)) < size(a) * 0.15 && b[0].y - a[0].y < size(a) * 2
  let best = 0
  front.forEach((r, i) => {
    // the same small print as the rest, well down the page, is not a title
    if (i > 7 && size(r) < usual * 1.12) return
    const lines = [r]
    while (lines.length < 3 && goesOn(lines[lines.length - 1], front[i + lines.length])) lines.push(front[i + lines.length])
    // the whole of it first, which says more than one line of it does
    const texts = [3, 2].filter((n) => lines.length >= n).map((n) => ({ said: lines.slice(0, n).map(say), high: size(r) }))
    for (const { said, high } of [...texts, ...r.map((c) => ({ said: [c.s], high: c.h }))]) {
      const text = said.join(' ')
      if (text.length > 160) continue
      const hit = kindOf(text, TITLES)
      if (!hit) continue
      // on a later page, or in the middle of a sentence, it is likely to be about another certificate
      const h = high * (r[0].page ? 0.7 : 1) * (said.some((s) => s.length > 90) ? 0.6 : 1)
      // a heading further down may be a hair bigger than the title is
      if (h <= best * 1.05) continue
      best = h
      out.formId = hit[1]
      out.kind = hit[2]
    }
  })
  const base = fileName.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_+]+/g, ' ')
  if (!out.formId) {
    const hit = kindOf(base, NAMES)
    if (hit) [, out.formId, out.kind] = hit
  }

  out.number = answer(front, ASK.number, number, undefined, /previous|original|calibrat/i)?.v ?? answer(front.filter((r) => r[0].page === 0), ASK.numberToo, number, (c) => !/\b(job|order|reg\w*)\s*(no|number|ref)/i.test(c.s))?.v

  const past: Pick<string> = (s) => datesIn(s).find((d) => d <= today)
  const all = rows.flatMap((r) => r.flatMap((c) => datesIn(c.s)))
  const gone = [...new Set(all)].filter((d) => d <= today).sort()
  const signed: string[] = []
  for (const r of rows) for (const c of r) if (ASK.date.test(c.s)) signed.push(...[answer([...rows.slice(0, c.row).map(() => []), ...rows.slice(c.row)], ASK.date, past, (x) => x === c)?.v].filter((x): x is string => !!x))
  out.issued = answer(rows, ASK.issued, past)?.v ?? signed.sort().at(-1) ?? answer(rows, ASK.tested, past)?.v ?? gone.at(-1) ?? datesIn(base).find((d) => d <= today)

  // when it is next wanted: a date after it was issued, or so long after
  const from = out.issued
  rows.some((r, i) => {
    const line = say(r)
    if (!/\bnext\s+(inspection|test|visit|service|due|periodic)|further\s+inspect|re-?(test|inspect)\w*|interval\s+of\s+not\s+more|(inspection|test|service)\s+(is\s+)?due\b|not\s+later\s+than/i.test(line) || /previous|last\s+inspection/i.test(line)) return false
    const near = [line, ...rows.slice(i + 1, i + 3).filter((x) => x[0]?.page === r[0].page && x[0].y - r[0].y < 40).map(say)]
    const day = near.flatMap(datesIn).find((d) => (from ? d > from : d > today))
    if (day) out.due = day
    else {
      const months = near.map(intervalIn).find((x) => x !== undefined)
      if (months && from) out.due = addMonths(from, months)
    }
    return !!out.due
  })

  // who and where
  out.client = answer(front, ASK.client, person, undefined, CLIENT_NOT)?.v ?? answer(front, ASK.name, person, (c) => part(rows, c) === 'client')?.v
  const line: Pick<string> = (s) => (wordy(s) && s.length < 160 ? s : undefined)
  const site = answer(front, ASK.site, line) ?? answer(front, ASK.address, line, (c) => part(rows, c) === 'site')
  if (site) out.address = addressFrom(rows, site.v, site.at)
  else {
    // only the client's own is on it: that is the likeliest place
    const own = answer(front, ASK.address, line, (c) => part(rows, c) === 'client') ?? answer(front, ASK.address, line, (c) => part(rows, c) !== 'firm')
    if (own) out.address = addressFrom(rows, own.v, own.at)
    else {
      const called = base
        .replace(new RegExp(DATES.map((d) => d.re.source).join('|'), 'gi'), ' ')
        .replace(/\b(electrical|installation|condition|report|certificate|cert|eicr|eic|minor\s*works?|signed|final|copy|scan(ned)?|issued)\b/gi, ' ')
      const m = /\b(flat\s+\w+[\s,]+)?\d+[a-z]?\s+[a-z][a-z' ]{3,}.*$/i.exec(tidy(called.replace(/[-–(),]+/g, ' ')))
      if (m) out.address = m[0].trim()
    }
  }
  if (out.address) {
    // one long line is easier to read broken up, with the postcode on a line of its own
    out.address = addressLines(out.address).join('\n')
  }

  out.by = answer(front, ASK.by, person, undefined, /number|\bno\b|address|registration|logo|details\s+of/i)?.v ?? answer(front, ASK.name, person, (c) => part(rows, c) === 'firm')?.v

  out.result = answer(front, ASK.overall, verdict)?.v
  if (!out.result) {
    // on its own in a box: but where both words are printed for one to be crossed out, there is no telling which
    const said = new Set(front.flatMap((r) => r.filter((c) => /^(un)?satisfactory\W*$/i.test(c.s)).map((c) => verdict(c.s))))
    if (said.size === 1 && [...JUDGED, undefined].includes(out.formId)) [out.result] = said
  }
  for (const k of Object.keys(out) as (keyof Found)[]) if (!out[k]) delete out[k]
  return out
}
