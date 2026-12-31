// Certificates and quotes, as far as the AI may go with them: it can start one, read one, and fill in one that is still a
// draft. It cannot sign, issue or send anything: those are pressed by whoever answers for them.

import { startCertificate } from '../certs/actions'
import { takesCircuits } from '../certs/covers'
import { checkOf, goneOver } from '../certs/faults'
import { formOf, pickId, PICKS, pickOf } from '../certs/forms'
import { allItems, askedFor, askKey, blank, boards, chkKey, observations, partsOn, remKey, rolesOn, rowsOf, sigKey, str, tblKey, type FormDef } from '../certs/schema'
import { certShort } from '../certs/names'
import { startPaper } from '../features/papers'
import { settingsOn } from '../model/company'
import { inWords, uid } from '../model/ops'
import { invoiceStep, paperId, papersOf, quoteStep } from '../model/papers'
import { isOut, money, priceUp, tradeOf } from '../model/quote'
import { useStore } from '../model/store'
import type { Certificate, ID, Project, Quote } from '../model/types'
import { num, text } from './plan'
import { refTo, refsOf } from './refs'
import { whoLooked } from './wrong'

type Bag = Record<string, unknown>
const st = () => useStore.getState()
const bag = (x: unknown): Bag => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Bag) : {})

// ───────────────────────── Certificates ─────────────────────────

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
    } else if (s.kind === 'table') out.push(`${s.title.toUpperCase()} (${s.id}), rows of ${s.columns.map((q) => q.id).join(', ')}: ${rowsOf(s, c.data).map((r) => s.columns.map((q) => str(r[q.id])).join(' | ')).join('\n  ') || 'none'}`)
    else if (s.kind === 'boards') out.push(`CIRCUITS: ${boards(c.data).map((b) => `${b.f.name || 'Board'}: ${b.circuits.length} circuits`).join('; ') || 'none'}`)
    else if (s.kind === 'observations') out.push(`OBSERVATIONS: ${observations(c.data).map((o) => `${o.code} ${o.text}${o.where ? `, ${o.where}` : ''}`).join('\n  ') || 'none'}`)
    else if (s.kind === 'signatures') out.push(`SIGNATURES: ${rolesOn(s, c.data).map((r) => `${r.label}: ${str(c.data[sigKey(r.id, 'signature')]) ? 'signed' : 'not signed'}`).join('; ')}`)
  }
  // one that has been issued here is as it is. One that came from another app may have been read wrong, and can still be put right
  if (goneOver(c) && !p.shared) {
    const { open: list, fine } = checkOf(form, c, p, undefined, settingsOn(p, st().settings).company)
    if (fine.length) out.push(`LOOKED AT BY THEM, AND RIGHT AS IT IS: ${fine.slice(0, 40).map((r) => `${r.text}${r.was ? whoLooked(r, false) : ''}`).join('; ')}`)
    out.push(list.length ? `STILL TO PUT RIGHT: ${list.slice(0, 40).map((r) => `${r.level === 'error' ? 'needed' : 'to look at'}: ${r.text}${r.field ? ` [${r.field}]` : ''}`).join('; ')}` : c.from ? 'Nothing on it looks out of place.' : 'The check before issuing finds nothing missing.')
  }
  return out.join('\n')
}

const day = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)

/** Put what was said in its boxes. Gives back what could not be. */
function fill(form: FormDef, data: Bag, given: Bag): string[] {
  const wrong: string[] = []
  const boxes = new Map(form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).map((f) => [f.id, f]))
  for (const [k, v] of Object.entries(given)) {
    const f = boxes.get(k)
    const list = form.sections.find((s) => s.kind === 'checklist' && s.id === k)
    const table = form.sections.find((s) => s.kind === 'table' && s.id === k)
    if (f?.auto) wrong.push(`${k} is counted by the app`)
    else if (f) {
      if (f.type === 'check') data[k] = v === true || v === 'true' || v === 'yes'
      else if (f.type === 'date' && !blank(v) && !day(str(v)) && !(f.na && /^n\/?a$/i.test(str(v)))) wrong.push(`${k} is a date: yyyy-mm-dd`)
      else if (f.options && f.many && !blank(v)) {
        const said = (Array.isArray(v) ? v.map(str) : str(v).split(';')).map((q) => q.trim().toLowerCase()).filter(Boolean)
        const hits = f.options.filter((o) => said.includes(o.toLowerCase()))
        if (hits.length === said.length) data[k] = hits.join('; ')
        else wrong.push(`${k} is any of ${f.options.join(' / ')}, with ; between them`)
      } else if (f.options && f.type !== 'text' && !blank(v)) {
        const hit = f.options.find((o) => o.toLowerCase() === str(v).trim().toLowerCase())
        if (hit) data[k] = hit
        else wrong.push(`${k} is one of ${f.options.join(' / ')}`)
      } else data[k] = str(v)
    } else if (list?.kind === 'checklist') {
      const known = new Set(allItems(list, data).filter((i) => !i.head).map((i) => i.no))
      for (const [at, o] of Object.entries(bag(v))) {
        // "4 value" is the box beside item 4, and "4 remark" what there is to say about it
        const [, no, more] = /^(.*?)(?: (value|remark))?$/.exec(at)!
        if (more && known.has(no)) {
          data[(more === 'value' ? askKey : remKey)(list.id, no)] = str(o)
          continue
        }
        const hit = list.outcomes.find((q) => q.toLowerCase() === str(o).trim().toLowerCase()) ?? (/^(tick|ok|yes|pass)$/i.test(str(o)) ? list.outcomes.find((q) => q.startsWith('✓')) : undefined)
        if (!known.has(no)) wrong.push(`${k} has no item ${no}`)
        else if (!hit) wrong.push(`${k} ${no} is one of ${list.outcomes.join(' / ')}`)
        else data[chkKey(list.id, no)] = hit
      }
    } else if (table?.kind === 'table' && Array.isArray(v)) data[tblKey(table.id)] = v.map((r) => ({ id: uid(), ...Object.fromEntries(table.columns.map((q) => [q.id, str(bag(r)[q.id])])) }))
    else if (/^sig/i.test(k) || /signature|issued|status|number/i.test(k)) wrong.push(`${k} is for the person to do themselves`)
    else wrong.push(`there is no box called ${k}`)
  }
  return wrong
}

export function certificate(p: Project, x: Bag, locked: boolean): string {
  const what = text(x.do) ?? 'read'
  if (what === 'start') {
    if (locked) return 'This job can only be looked at, so a certificate cannot be started on it.'
    const form = pickOf(text(x.form) ?? '')
    if (!form) return `Say which form: ${PICKS.map((f) => `${pickId(f)} (${f.pick ?? f.title})`).join('; ')}.`
    const only = (Array.isArray(x.circuits) ? x.circuits : []).flatMap((c) => refTo(p, c, ['circuit'])?.id ?? [])
    const had = new Set(p.certificates.map((c) => c.id))
    st().jump({ screen: 'project', tab: 'certs' })
    startCertificate(pickId(form), only.length && takesCircuits(form.id) ? { scope: only } : {})
    const now = st().project!
    const made = now.certificates.find((c) => !had.has(c.id))
    if (!made) return 'It could not be started.'
    const wrong = x.set ? put(made.id, form, bag(x.set)) : []
    const c = st().project!.certificates.find((q) => q.id === made.id)!
    return `Started, and open on their screen. Filled in with what the job knows; not signed and not issued.${wrong.length ? `\nNot put in: ${wrong.join('; ')}.` : ''}\n${told(st().project!, c)}`
  }
  const id = refTo(p, x.id, ['certificate'])?.id ?? (p.certificates.length === 1 ? p.certificates[0].id : st().ui.certId)
  const c = p.certificates.find((q) => q.id === id)
  if (!c) return p.certificates.length ? `Say which: ${p.certificates.map((q) => `${refsOf(p)('certificate', q.id)} ${certShort(q)} ${q.number}`).join('; ')}.` : 'There are no certificates on this job.'
  if (what === 'read') return told(p, c)
  if (what !== 'set') return 'do is start, read or set.'
  if (locked) return 'This job can only be looked at.'
  const form = formOf(c)
  if (c.status === 'issued') return 'That one has been issued, so it stays as it is. They can amend it from its own page.'
  if (!form || c.file) return 'That one was brought in as a PDF, so it has no boxes to fill in.'
  const wrong = put(c.id, form, bag(x.set))
  const now = st().project!
  return `${wrong.length ? `Not put in: ${wrong.join('; ')}.\n` : 'All put in.\n'}${told(now, now.certificates.find((q) => q.id === c.id)!)}`
}

function put(id: ID, form: FormDef, set: Bag): string[] {
  let wrong: string[] = []
  st().mutate((d) => {
    const c = d.certificates.find((q) => q.id === id)
    if (!c) return
    wrong = fill(form, c.data, set)
    c.updated = new Date().toISOString()
  })
  return wrong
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

const linesFrom = (x: unknown) =>
  (Array.isArray(x) ? x : []).flatMap((l) => {
    const q = bag(l)
    const words = text(q.text)
    return words ? [{ id: uid(), text: words, qty: num(q.qty) ?? 1, ...(text(q.unit) ? { unit: text(q.unit)! } : {}), price: num(q.price) ?? 0 }] : []
  })

export async function quote(p: Project, x: Bag, locked: boolean): Promise<string> {
  const what = text(x.do) ?? 'read'
  const set = bag(x.set)
  if (what === 'start') {
    if (locked) return 'This job can only be looked at, so a quote cannot be started on it.'
    const kind = text(x.kind) === 'invoice' ? 'invoice' : 'quote'
    const made = await startPaper(kind, { job: p.id, title: text(x.title) ?? text(set.title) ?? '' })
    if (!made) return 'It could not be started.'
    return change(made.paper, { ...set, ...(x.lines ? { lines: x.lines } : {}) }, `Started, and open on their screen. It has not been sent.`)
  }
  const all = papersOf(p)
  const q = all.find((o) => paperId(o) === refTo(p, x.id, ['quote'])?.id) ?? (all.length === 1 ? all[0] : undefined)
  if (!q) return all.length ? `Say which: ${all.map((o) => `${refsOf(p)('quote', paperId(o))} ${o.direct ? o.invoice?.number : o.number} ${o.title ?? ''}`).join('; ')}.` : 'There are no quotes or invoices on this job.'
  if (what === 'read') return toldPaper(p, q)
  if (what !== 'set') return 'do is start, read or set.'
  if (locked) return 'This job can only be looked at.'
  if (isOut(q)) return 'That one has been sent, so it stays at what it was sent at. They can copy it, or mark it as not sent, from its own page.'
  return change(paperId(q), set, 'Changed. It has not been sent.')
}

function change(id: ID, set: Bag, said: string): string {
  const wrong: string[] = []
  st().mutate((d) => {
    const q = papersOf(d).find((o) => paperId(o) === id)
    if (!q) return
    for (const [k, v] of Object.entries(set)) {
      if (k === 'title' || k === 'intro' || k === 'excludes' || k === 'includes') q[k] = str(v)
      else if (k === 'lines') q.lines = linesFrom(v)
      else if (k === 'add_lines') q.lines.push(...linesFrom(v))
      else if (k === 'hours' && num(v) !== undefined) q.hours = num(v)
      else if (k === 'rate' && num(v) !== undefined) q.rate = num(v)!
      else if (k === 'markup' && num(v) !== undefined) q.markup = num(v)!
      else if (k === 'discount' && num(v) !== undefined) q.discount = num(v)
      else if (k === 'valid_days' && num(v)) q.validDays = num(v)!
      else if (k === 'only_lines' && typeof v === 'boolean') q.plain = v || undefined
      else wrong.push(k)
    }
  })
  const p = st().project!
  const q = papersOf(p).find((o) => paperId(o) === id)
  return `${said}${wrong.length ? ` Not understood: ${inWords(wrong)}.` : ''}${q ? `\n${toldPaper(p, q)}` : ''}`
}
