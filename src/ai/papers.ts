// Certificates and quotes, as far as the AI may go with them: it can start one, read one, and fill in one that is still a
// draft. It cannot sign, issue or send anything: those are pressed by whoever answers for them.

import { original } from 'immer'
import { startCertificate } from '../certs/actions'
import { followCert } from '../certs/both'
import { takesCircuits } from '../certs/covers'
import { checkOf, goneOver } from '../certs/faults'
import { formOf, pickId, PICKS, pickOf } from '../certs/forms'
import { keepInStep } from '../certs/quickOffers'
import { allItems, askedFor, askKey, blank, boards, boxesFollow, chkKey, markExpected, observations, partsOn, remKey, rolesOn, rowsOf, sigKey, str, tblKey, type ColumnDef, type FormDef, type Row } from '../certs/schema'
import { boxesOf, newLine, type Table } from '../certs/tables'
import { certShort } from '../certs/names'
import { startPaper } from '../features/papers'
import { settingsOn } from '../model/company'
import { inWords, plural, uid } from '../model/ops'
import { invoiceStep, paperId, papersOf, quoteStep } from '../model/papers'
import { isOut, money, priceUp, tradeOf } from '../model/quote'
import { useStore } from '../model/store'
import type { Certificate, ID, Project, Quote } from '../model/types'
import { circuitNamed } from './electrics'
import { num, text } from './plan'
import { refTo, refsOf } from './refs'
import type { Told } from './tools'
import { nameKey } from './where'
import { whoLooked } from './wrong'

type Bag = Record<string, unknown>
const st = () => useStore.getState()
const isBag = (x: unknown): x is Bag => !!x && typeof x === 'object' && !Array.isArray(x)
const bag = (x: unknown): Bag => (isBag(x) ? x : {})
/** What was said, for a box of words. What comes in parts, as an address can, is put together. */
const inBox = (v: unknown): string => (Array.isArray(v) ? v.map(inBox) : isBag(v) ? Object.values(v).map(inBox) : [str(v).trim()]).filter(Boolean).join(', ')
const no = (words: string): Told => ({ text: words, wrong: true })

// ───────────────────────── Certificates ─────────────────────────

/** What can be put in a column, for those that take only some things. */
const takes = (q: ColumnDef): string => (q.type === 'tick' ? '✓ / ✗ / N/A' : q.type === 'date' ? 'yyyy-mm-dd' : q.type === 'select' ? (q.options ?? []).filter(Boolean).join(' / ') : '')
const columnSaid = (q: ColumnDef): string => `${q.id} (${q.label}${takes(q) && `: ${takes(q)}`})`

/** What is on one, box by box, and what the app's own check makes of it. */
function told(p: Project, c: Certificate): string {
  const form = formOf(c)
  const ref = refsOf(p)('certificate', c.id)
  const out = [`${certShort(c)} ${c.number || ''} (${ref}), ${c.status}${c.issued ? ` ${c.issued.slice(0, 10)}` : ''}`]
  if (!form || c.file) return [...out, 'It was brought in as a PDF, so only what is listed about it is known here.'].join('\n')
  for (const s of partsOn(form, c.data)) {
    if (s.kind === 'fields') {
      const boxes = askedFor(s.fields, c.data).filter((f) => !f.auto)
      const [has, not] = [boxes.filter((f) => !blank(c.data[f.id])), boxes.filter((f) => blank(c.data[f.id]) && !f.quiet)]
      if (has.length) out.push(`${s.title.toUpperCase()}: ${has.map((f) => `${f.id} (${f.label}) = ${str(c.data[f.id]).slice(0, 300)}`).join('; ')}`)
      if (not.length) out.push(`${s.title.toUpperCase()}, empty: ${not.map((f) => `${f.id} (${f.label}${f.options ? `: ${f.options.join(' / ')}${f.many ? ', as many as apply with ; between them' : ''}` : ''})`).join('; ')}`)
      const quiet = boxes.filter((f) => blank(c.data[f.id]) && f.quiet)
      if (quiet.length) out.push(`  empty, and may stay so: ${quiet.map((f) => `${f.id} (${f.label})`).join('; ')}`)
    } else if (s.kind === 'checklist') {
      const items = allItems(s, c.data).filter((i) => !i.head)
      const done = items.filter((i) => !blank(c.data[chkKey(s.id, i.no)]))
      out.push(`${s.title.toUpperCase()} (${s.id}): ${done.length} of ${items.length} filled in; each is one of ${s.outcomes.join(' / ')}${done.length && done.length < 200 ? `. Not a tick: ${done.filter((i) => !/^✓|^OK$/i.test(str(c.data[chkKey(s.id, i.no)]))).map((i) => `${i.no} ${str(c.data[chkKey(s.id, i.no)])}`).join(', ') || 'none'}` : ''}`)
      const left = items.filter((i) => blank(c.data[chkKey(s.id, i.no)]))
      if (left.length && left.length <= 60) out.push(`  ${s.pick ? 'not ticked' : 'still to fill in'}: ${left.map((i) => `${i.no} ${i.text.slice(0, 90)}`).join('; ')}`)
      const asked = items.filter((i) => i.asks)
      if (asked.length) out.push(`  beside them, set as {"${s.id}": {"${asked[0].no} value": …}}: ${asked.map((i) => `${i.no} ${i.asks}${i.unit ? ` (${i.unit})` : ''} = ${str(c.data[askKey(s.id, i.no)]) || 'empty'}`).join('; ')}`)
      const noted = items.filter((i) => !blank(c.data[remKey(s.id, i.no)]))
      if (noted.length) out.push(`  remarks: ${noted.map((i) => `${i.no} ${str(c.data[remKey(s.id, i.no)])}`).join('; ')}`)
    } else if (s.kind === 'table') {
      const lines = rowsOf(s, c.data).flatMap((r, i) => (boxesOf(s).every((q) => blank(r[q.id])) ? [] : [`\n  ${i + 1}) ${s.columns.map((q) => str(r[q.id])).join(' | ')}`]))
      out.push(`${s.title.toUpperCase()} (${s.id}), a list of ${s.columns.map(columnSaid).join(' | ')}: ${lines.join('') || 'nothing on it'}`)
    } else if (s.kind === 'boards') out.push(`CIRCUITS: ${boards(c.data).map((b) => `${b.f.name || 'Board'}: ${b.circuits.length} circuits`).join('; ') || 'none'}`)
    else if (s.kind === 'observations') out.push(`OBSERVATIONS: ${observations(c.data).map((o) => `${o.code} ${o.text}${o.where ? `, ${o.where}` : ''}`).join('\n  ') || 'none'}`)
    else if (s.kind === 'signatures') out.push(`SIGNATURES: ${rolesOn(s, c.data).map((r) => `${r.label}: ${str(c.data[sigKey(r.id, 'signature')]) ? 'signed' : 'not signed'}`).join('; ')}`)
  }
  // one that has been issued here is as it is. One that came from another app may have been read wrong, and can still be put right
  if (goneOver(c) && !p.shared) {
    const { open: list, fine } = checkOf(form, c, p, undefined, settingsOn(p, st().settings).company)
    if (fine.length) out.push(`LOOKED AT BY THEM, AND RIGHT AS IT IS: ${fine.slice(0, 40).map((r) => `${r.text}${r.was ? whoLooked(r, false) : ''}`).join('; ')}`)
    out.push(list.length ? `STILL TO PUT RIGHT: ${list.slice(0, 40).map((r) => `${r.level === 'error' ? 'needed' : 'to check'}: ${r.text}${r.field ? ` [${r.field}]` : ''}`).join('; ')}` : c.from ? 'Nothing on it looks wrong.' : 'The check before issuing finds nothing missing.')
  }
  return out.join('\n')
}

const day = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)

/** What goes in one box of a line, in the words that are counted and printed. Undefined: it is not one of the things that can. */
function inCell(q: ColumnDef, v: unknown): string | undefined {
  const is = inBox(v)
  const low = is.toLowerCase().replace(/^(pass|fail)ed$/, '$1')
  if (!is || !q.type || q.type === 'text') return is
  if (q.type === 'date') return day(is) ? is : undefined
  if (q.type === 'select') return q.options?.find((o) => o.toLowerCase() === low)
  return /^(✓|✔|yes|ok|pass|tick(ed)?|true)$/.test(low) ? '✓' : /^(✗|✘|x|no|fail|cross(ed)?|false)$/.test(low) ? '✗' : /^n\/?a$/.test(low) ? 'N/A' : low === 'lim' ? 'LIM' : undefined
}

/** The first column of a list, where that says which line it is. Two alarms can be in the one room, and a light can fail a second time, so those go by their place in the list. */
const KNOWN = new Set(['tag', 'no', 'ref', 'item', 'string', 'circuit', 'what', 'reading'])
const knownBy = (t: Table): string | undefined => t.numbered ?? (t.id !== 'faults' && KNOWN.has(t.columns[0].id) ? t.columns[0].id : undefined)
const whole = (v: string): number | undefined => (/^\d{1,4}$/.test(v) ? Number(v) : undefined)
const alike = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** What came of what was said: what is not on it and why, how much of it is, and the lines that were not there before. */
interface Came {
  wrong: string[]
  n: number
  added: string[]
}

/**
 * What was said of the lines of a list. Each goes to the line with that number, or else in that place, and leaves what it does not
 * speak of: a line that came off the register keeps what ties it to its item. The number after the last is a new one. Where it is not
 * plain which is meant nothing is put in, and that is said: what was found on one appliance is never put down to another. `seen`:
 * whoever says it has been told what is on it, and so knows in what place each is.
 */
function setLines(t: Table, data: Bag, given: unknown, seen: boolean, got: Came): void {
  const key = knownBy(t)
  const list = rowsOf(t, data).map((r) => ({ ...r }))
  const [used, out, fresh] = [new Set<Row>(), new Set<Row>(), new Set<Row>()]
  const isEmpty = (r: Row) => boxesOf(t).every((q) => blank(r[q.id]))
  const full = list.filter((r) => !isEmpty(r))
  const placeOf = (r: Row): string => String(list.indexOf(r) + 1)
  /** What a line is known by. The lines of some count themselves, but for one that was copied with a number of its own. */
  const nameOf = (r: Row): string => (key && str(r[key]).trim()) || (key === t.numbered ? placeOf(r) : '')
  const byPlace = key === t.numbered && list.every((r) => !key || blank(r[key]))
  const inTurn = full.every((r) => nameOf(r) === placeOf(r))
  // by their numbers, as the items of a checklist are said
  const lines: { k?: string; g: unknown }[] = Array.isArray(given) ? given.map((g) => ({ g })) : isBag(given) && Object.keys(given).length && Object.values(given).every(isBag) ? Object.entries(given).map(([k, g]) => ({ k: k.trim(), g })) : [{ g: given }]
  const numberIn = (g: Bag): string => (key ? inBox(g[key]) : '')
  const say = (why: string) => void (got.wrong.includes(why) || got.wrong.push(why))
  /** The line that is meant. Nothing, where it is a new one; and why, where that cannot be known. */
  const which = (by: string, k: string | undefined, g: Bag): Row | string | undefined => {
    const [n, next, placed] = [whole(by), list.length + 1, !blank(g.line)]
    const at = n ? list[n - 1] : undefined
    const same = placed ? [] : byPlace ? list.filter((r) => r === at) : list.filter((r) => alike(nameOf(r), by))
    if (!seen && full.length && (!same.length || n !== undefined)) return `${t.id}, for it has come with ${plural(full.length, 'line')}, which ${full.length === 1 ? 'is' : 'are'} below: say what is different with set, by the number of each`
    if (!by) return full.length ? `a line of ${t.id} with no number, for it has ${full.length} already: { "${t.id}": { "${nameOf(full[0]) || placeOf(full[0])}": { … } } } is the first of them${t.fixed ? '' : `, and "${next}" is a new one`}` : undefined
    if (same.length > 1 && same.length > lines.filter((x) => isBag(x.g) && alike(x.k ?? numberIn(x.g), by)).length) return `${by} is on lines ${inWords(same.map(placeOf))} of ${t.id}: put "line": ${placeOf(same[0])} in it for the first of them`
    const there = same.find((r) => k !== undefined || !used.has(r)) ?? (placed || t.fixed ? at : undefined)
    if (there || t.fixed) return there
    if (byPlace || placed) return n === next ? undefined : `${t.id} has no line ${by}: it has ${full.length}, and "${next}" is a new one`
    if (k === undefined || n === next) return undefined
    // what it was put under is no number of theirs, so it is the place, unless its number is in it
    const own = numberIn(g)
    const other = own && list.find((r) => alike(nameOf(r), own))
    if (other) return other
    if (!at || isEmpty(at) || alike(own, by)) return undefined
    return full.some((r) => whole(nameOf(r)) !== undefined) ? `${t.id} has none that is ${by}, and line ${by} is ${nameOf(at) || 'without one'}: put "line": ${by} in it for that one, or "${key}": "${by}" for a new one` : at
  }
  for (const { k, g } of lines) {
    if (!isBag(g)) {
      say(`a line of ${t.id} is { ${t.columns.slice(0, 3).map((q) => `"${q.id}": …`).join(', ')} }`)
      continue
    }
    const by = inBox(g.line) || (k ?? numberIn(g))
    const there = which(by, k, g)
    if (typeof there === 'string') {
      say(there)
      continue
    }
    const name = !by ? 'a new line' : byPlace || !blank(g.line) ? `line ${by}` : by
    if (/^(yes|true|1)$/i.test(inBox(g.delete))) {
      if (!there || t.fixed) say(`${t.id}: ${there ? 'its lines are always the same ones, and none can be taken out' : `${name} is not there to be taken out`}`)
      else if (out.add(there)) got.n++
      continue
    }
    if (!there && t.fixed) {
      say(`${t.id} has no ${name}, and no line can be added to it`)
      continue
    }
    const put: [string, string][] = []
    for (const [c, v] of Object.entries(g)) {
      if (c === 'line' || c === 'delete') continue
      const q = t.columns.find((o) => o.id === c)
      const is = q && inCell(q, v)
      if (!q) say(`${t.id} has no column ${c}`)
      else if (is === undefined) say(`${c} of ${name} in ${t.id} is ${q.type === 'date' ? 'a date: yyyy-mm-dd' : `one of ${takes(q)}`}`)
      else put.push([c, is])
    }
    if (!put.length) continue
    // a new one has the number that it was put under, but where that is only its place and the others have tags: none is made up out of it
    if (!there && !byPlace && key && k && !numberIn(g) && (inTurn || (whole(k) ?? Infinity) > list.length + 1)) put.push([key, k])
    // one of the empty lines that it began with is there to be written in
    const r = there ?? list.find((q) => !used.has(q) && isEmpty(q)) ?? newLine(t)
    if (!list.includes(r)) list.push(r)
    if (isEmpty(r)) fresh.add(r)
    used.add(r)
    for (const [c, is] of put) {
      // the lines count themselves
      r[c] = c === t.numbered && is === placeOf(r) ? '' : is
      markExpected(r, c, false)
    }
    got.n++
  }
  if (!used.size && !out.size) return
  const left = list.filter((r) => !out.has(r))
  data[tblKey(t.id)] = left
  const added = left.flatMap((r, i) => (fresh.has(r) ? [(key && str(r[key]).trim()) || `line ${i + 1}`] : []))
  if (added.length && full.length) got.added.push(`${t.id} ${inWords(added)}`)
}

/** Put what was said in its boxes. */
function fill(form: FormDef, data: Bag, given: Bag, seen: boolean, got: Came): void {
  const { wrong } = got
  const put = (k: string, v: unknown) => {
    data[k] = v
    got.n++
  }
  const boxes = new Map(form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).map((f) => [f.id, f]))
  for (const [k, v] of Object.entries(given)) {
    const f = boxes.get(k)
    const list = form.sections.find((s) => s.kind === 'checklist' && s.id === k)
    const table = form.sections.find((s): s is Table => s.kind === 'table' && s.id === k)
    // some have a box and a list of the one name: the lines go in the list
    if (table && (!f || (Array.isArray(v) ? v.some(isBag) : isBag(v)))) setLines(table, data, v, seen, got)
    else if (f?.auto) wrong.push(`${k} is counted by the app`)
    else if (f) {
      if (f.type === 'check') put(k, /^(yes|true|✓|tick(ed)?)$/i.test(str(v)))
      else if (f.type === 'date' && !blank(v) && !day(str(v)) && !(f.na && /^n\/?a$/i.test(str(v)))) wrong.push(`${k} is a date: yyyy-mm-dd`)
      else if (f.options && f.many && !blank(v)) {
        const said = (Array.isArray(v) ? v.map(str) : str(v).split(';')).map((q) => q.trim().toLowerCase()).filter(Boolean)
        const hits = f.options.filter((o) => said.includes(o.toLowerCase()))
        if (hits.length === said.length) put(k, hits.join('; '))
        else wrong.push(`${k} is any of ${f.options.join(' / ')}, with ; between them`)
      } else if (f.options && f.type !== 'text' && !blank(v)) {
        const hit = f.options.find((o) => o.toLowerCase() === str(v).trim().toLowerCase())
        if (hit) put(k, hit)
        else wrong.push(`${k} is one of ${f.options.join(' / ')}`)
      } else put(k, inBox(v))
    } else if (list?.kind === 'checklist') {
      const known = new Set(allItems(list, data).filter((i) => !i.head).map((i) => i.no))
      if (!isBag(v)) wrong.push(`${k} is a checklist, each item by its number: { "${[...known][0]}": "${list.outcomes[0]}" }`)
      for (const [at, o] of Object.entries(bag(v))) {
        // "4 value" is the box beside item 4, and "4 remark" what there is to say about it
        const [, no, more] = /^(.*?)(?: (value|remark))?$/.exec(at)!
        if (more && known.has(no)) {
          put((more === 'value' ? askKey : remKey)(list.id, no), inBox(o))
          continue
        }
        // nothing is what it says again
        if (known.has(no) && !inBox(o)) {
          put(chkKey(list.id, no), '')
          continue
        }
        const hit = list.outcomes.find((q) => q.toLowerCase() === str(o).trim().toLowerCase()) ?? (/^(tick|ok|yes|pass)$/i.test(str(o)) ? list.outcomes.find((q) => q.startsWith('✓')) : undefined)
        if (!known.has(no)) wrong.push(`${k} has no item ${no}`)
        else if (!hit) wrong.push(`${k} ${no} is one of ${list.outcomes.join(' / ')}`)
        else put(chkKey(list.id, no), hit)
      }
    } else if (/^sig/i.test(k) || /signature|issued|status|number/i.test(k)) wrong.push(`${k} is for the person to do themselves`)
    else wrong.push(`there is no box called ${k}`)
  }
}

/** `locked`: why nothing on this job can be changed, where it cannot. */
export function certificate(p: Project, x: Bag, locked?: string): Told {
  const what = text(x.do) ?? 'read'
  if (what === 'start') {
    if (locked) return no(locked)
    const form = pickOf(text(x.form)?.toLowerCase() ?? '')
    if (!form) return { text: `Say which form: ${PICKS.map((f) => `${pickId(f)} (${f.pick ?? f.title})`).join('; ')}.` }
    // by its reference or by its name. One that is not there is not left out quietly: with none of them it would be for the whole job
    const asked = (Array.isArray(x.circuits) ? x.circuits : text(x.circuits) ? [x.circuits] : []).map((c) => ({ said: inBox(c), id: refTo(p, c, ['circuit'])?.id ?? circuitNamed(p, inBox(c))?.id }))
    // two boards can each have their lighting, and it is never for the first of them where nobody said which
    const two = asked.map(({ said }) => (refTo(p, said, ['circuit']) ? [] : p.circuits.filter((c) => nameKey(c.name) === nameKey(said)))).find((same) => same.length > 1)
    if (two) return no(`Nothing was started: there are ${two.length} circuits called ${two[0].name}: ${two.map((c) => `${refsOf(p)('circuit', c.id)} on way ${c.way} of ${p.boards.find((b) => b.id === c.boardId)?.name}`).join('; ')}. Say which by its reference.`)
    const lost = asked.filter((c) => !c.id).map((c) => `"${c.said}"`)
    if (lost.length) return no(`Nothing was started: there is no circuit ${inWords(lost)} on this build. read_build { part: "electrics" } has them, with their references.`)
    const only = asked.flatMap((c) => c.id ?? [])
    const had = new Set(p.certificates.map((c) => c.id))
    st().jump({ screen: 'project', tab: 'certs' })
    startCertificate(pickId(form), only.length && takesCircuits(form.id) ? { scope: only } : {})
    // all of the form, to look over what was filled in, and not one thing at a time from the beginning
    st().setUi({ certQuick: false })
    const now = st().project!
    const made = now.certificates.find((c) => !had.has(c.id))
    if (!made) return no('It could not be started.')
    const wrong = x.set ? put(made.id, form, bag(x.set), false).wrong : []
    if (only.length && !takesCircuits(form.id)) wrong.push('the circuits: that form is for the whole of something, and not for some of the circuits')
    const c = st().project!.certificates.find((q) => q.id === made.id)!
    return { text: `Started, and open on their screen. Filled in with what the build knows; not signed and not issued.${wrong.length ? `\nNot put in: ${wrong.join('; ')}.` : ''}\n${told(st().project!, c)}`, did: 'Started a certificate', changed: true }
  }
  // the only one there is, or the one that they have open, is meant where none is said, and not where one is that is not there
  const said = text(x.id)?.toLowerCase()
  const id = said ? (refTo(p, said, ['certificate'])?.id ?? p.certificates.find((q) => str(q.number).toLowerCase() === said)?.id) : p.certificates.length === 1 ? p.certificates[0].id : st().ui.certId
  const c = p.certificates.find((q) => q.id === id)
  if (!c) return no(p.certificates.length ? `${said ? 'There is no certificate by that reference. ' : ''}Say which: ${p.certificates.map((q) => `${refsOf(p)('certificate', q.id)} ${certShort(q)} ${q.number}`).join('; ')}.` : 'There are no certificates on this build.')
  if (what === 'read') return { text: told(p, c) }
  if (what !== 'set') return no('do is start, read or set.')
  if (locked) return no(locked)
  const form = formOf(c)
  if (c.status === 'issued') return no('That one has been issued, so it stays as it is. They can amend it from its own page.')
  if (!form || c.file) return no('That one was brought in as a PDF, so it has no boxes to fill in.')
  const { wrong, n, added } = put(c.id, form, bag(x.set), true)
  const now = st().project!
  const words = `${wrong.length ? `Not put in: ${wrong.join('; ')}.` : n ? 'All put in.' : 'Nothing was said to put in: set has the boxes by their names.'}${added.length ? ` New lines: ${added.join('; ')}.` : ''}\n${told(now, now.certificates.find((q) => q.id === c.id)!)}`
  return n ? { text: words, did: 'Filled in the certificate', changed: now !== p } : no(words)
}

function put(id: ID, form: FormDef, set: Bag, seen: boolean): Came {
  const got: Came = { wrong: [], n: 0, added: [] }
  st().mutate((d) => {
    const c = d.certificates.find((q) => q.id === id)
    if (!c) return
    const before = (original(c) ?? c).data
    fill(form, c.data, set, seen, got)
    if (!got.n) return
    // what follows from a box, and what the job has nothing for yet, go on with it as they do where it is typed in
    keepInStep(form, before, c.data)
    boxesFollow(form, before, c)
    followCert(d, before, c)
    c.updated = new Date().toISOString()
  })
  return got
}

// ───────────────────────── Quotes and invoices ─────────────────────────

function toldPaper(p: Project, q: Quote): string {
  const t = tradeOf(st().settings)
  const s = priceUp(p, q, t.prices)
  const ref = refsOf(p)('quote', paperId(q))
  return [
    `${q.direct ? 'INVOICE' : 'QUOTE'} ${ref} ${q.direct ? q.invoice?.number : q.number}${q.title ? ` ${q.title}` : ''}, ${q.direct ? invoiceStep(q, s.total) : quoteStep(q)}`,
    q.plain ? 'Priced only from its own lines.' : `Counted from the drawing: materials ${money(s.materials)}, ${s.hours} hours at ${money(q.rate)}${s.unpriced ? `; ${s.unpriced} kinds of material have no price in their price list yet` : ''}`,
    ...(q.lines.length ? [`Lines: ${q.lines.map((l) => `${l.text}: ${l.qty}${l.unit ? ` ${l.unit}` : ''} at ${money(l.price)}`).join('; ')}`] : []),
    `Net ${money(s.net)}${s.discount ? ` after ${money(s.discount)} off` : ''}, VAT ${money(s.vat)}, total ${money(s.total)}`,
    ...(q.intro ? [`What the work is: ${q.intro}`] : []),
    ...(q.excludes ? [`Not included: ${q.excludes}`] : []),
  ].join('\n')
}

/** A figure however it is written: 1250, "1,250.00", "£1,250", "20%". Undefined where it is none, or is not one that could be meant. */
function figure(v: unknown, least: number, most: number): number | undefined {
  const n = typeof v === 'string' ? (v.trim() ? num(v.replace(/[£,\s]|pounds?|%\s*$/gi, '')) : undefined) : num(v)
  return n !== undefined && n >= least && n <= most ? n : undefined
}
type Lines = Quote['lines']
/** The lines that were said, or undefined where one of them cannot be read: a price that is not understood is no price of nothing. One that is there already by those words is that one. */
function linesFrom(x: unknown, had: Lines, wrong: string[]): Lines | undefined {
  const [bad, used] = [wrong.length, new Set<string>()]
  const list = (Array.isArray(x) ? x : [x]).flatMap((l) => {
    const q = bag(l)
    const words = text(q.text)
    if (!words) {
      wrong.push('a line without its text: each is { text, qty, unit, price }')
      return []
    }
    const was = had.find((o) => o.text === words && !used.has(o.id))
    if (was) used.add(was.id)
    const [qty, price] = [q.qty === undefined ? (was?.qty ?? 1) : figure(q.qty, 0, 100_000), q.price === undefined ? (was?.price ?? 0) : figure(q.price, -1_000_000, 1_000_000)]
    if (qty === undefined) wrong.push(`how many of "${words}": ${inBox(q.qty)}`)
    if (price === undefined) wrong.push(`the price of "${words}": ${inBox(q.price)}`)
    return qty === undefined || price === undefined ? [] : [{ ...(was ?? { id: uid() }), text: words, qty, ...(text(q.unit) ? { unit: text(q.unit)! } : {}), price }]
  })
  return wrong.length > bad ? undefined : list
}

export async function quote(p: Project, x: Bag, locked?: string): Promise<Told> {
  const what = text(x.do) ?? 'read'
  const set = bag(x.set)
  if (what === 'start') {
    if (locked) return no(locked)
    const kind = text(x.kind) === 'invoice' ? 'invoice' : 'quote'
    const made = await startPaper(kind, { job: p.id, title: text(x.title) ?? text(set.title) ?? '' })
    if (!made) return no('It could not be started.')
    const wrong = change(made.paper, { ...set, ...(x.lines ? { lines: x.lines } : {}) })
    return { text: `Started, and open on their screen. It has not been sent.${notPut(wrong)}${asItIs(made.paper)}`, did: `Started ${kind === 'invoice' ? 'an invoice' : 'a quote'}`, changed: true }
  }
  const all = papersOf(p)
  const says = text(x.id)?.toLowerCase()
  const numberOf = (o: Quote) => (o.direct ? o.invoice?.number : o.number) ?? ''
  const q = says ? (all.find((o) => paperId(o) === refTo(p, says, ['quote'])?.id) ?? all.find((o) => numberOf(o).toLowerCase() === says)) : all.length === 1 ? all[0] : undefined
  if (!q) return no(all.length ? `${says ? 'There is none by that reference. ' : ''}Say which: ${all.map((o) => `${refsOf(p)('quote', paperId(o))} ${numberOf(o)} ${o.title ?? ''}`).join('; ')}.` : 'There are no quotes or invoices on this build.')
  if (what === 'read') return { text: toldPaper(p, q) }
  if (what !== 'set') return no('do is start, read or set.')
  if (locked) return no(locked)
  if (isOut(q)) return no('That one has been sent, so it stays at what it was sent at. They can copy it, or mark it as not sent, from its own page.')
  const wrong = change(paperId(q), set)
  const did = st().project !== p
  return { text: `${did ? 'Changed. It has not been sent.' : 'Nothing was changed by that.'}${notPut(wrong)}${asItIs(paperId(q))}`, wrong: !did && wrong.length > 0, ...(did ? { did: `Changed the ${q.direct ? 'invoice' : 'quote'}`, changed: true } : {}) }
}
const notPut = (wrong: string[]): string => (wrong.length ? ` Not put in, as it was not understood: ${wrong.join('; ')}.` : '')
function asItIs(id: ID): string {
  const p = st().project!
  const q = papersOf(p).find((o) => paperId(o) === id)
  return q ? `\n${toldPaper(p, q)}` : ''
}

/** Put what was said on it. Gives back what could not be. */
function change(id: ID, set: Bag): string[] {
  const wrong: string[] = []
  const step = `ai:${uid()}`
  const at = (d: Project) => papersOf(d).find((o) => paperId(o) === id)
  st().mutate((d) => {
    const q = at(d)
    if (!q) return
    for (const [k, v] of Object.entries(set)) {
      const put = (least: number, most: number, to: (n: number) => void) => {
        const n = figure(v, least, most)
        if (n === undefined) wrong.push(`${k}: ${inBox(v)}`)
        else to(n)
      }
      if (k === 'title' || k === 'intro' || k === 'excludes' || k === 'includes') q[k] = inBox(v)
      else if (k === 'lines') q.lines = linesFrom(v, q.lines, wrong) ?? q.lines
      else if (k === 'add_lines') q.lines.push(...(linesFrom(v, [], wrong) ?? []))
      else if (k === 'hours') put(0, 100_000, (n) => (q.hours = n))
      else if (k === 'rate') put(0, 10_000, (n) => (q.rate = n))
      else if (k === 'markup') put(0, 1000, (n) => (q.markup = n))
      else if (k === 'valid_days') put(1, 3650, (n) => (q.validDays = Math.round(n)))
      else if (k === 'only_lines' && typeof v === 'boolean') q.plain = v || undefined
      else if (k !== 'discount') wrong.push(k)
    }
  }, step)
  if ('discount' in set) {
    // it is kept in pounds. So much in the hundred is of what the rest of it comes to, now that all of that is on it, and is what a bare figure was meant as by whoever was told so
    const v = set.discount
    const n = figure(v, 0, 1_000_000)
    const inHundred = typeof v === 'number' || /%\s*$/.test(inBox(v))
    const now = st().project!
    const s = at(now) && priceUp(now, at(now)!, tradeOf(st().settings).prices)
    if (n === undefined || !s || (inHundred ? n > 100 : n > 0 && !/£|pounds?/i.test(inBox(v)))) wrong.push('discount: say it with its sign, as “£50” or “10%”')
    else {
      const off = Math.round((inHundred ? ((s.net + s.discount) * n) / 100 : n) * 100) / 100
      st().mutate((d) => void (off ? (at(d)!.discount = off) : delete at(d)!.discount), step)
    }
  }
  return wrong
}
