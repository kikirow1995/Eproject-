// The answers that nearly every certificate of its kind gives, put in where nothing has been said: what the quick way
// through does once, before it asks for the rest. Which ones were put in is kept with the certificate, so that all of them
// can be taken out again in one press. Never anything that was read or found, a result, a date, a name or a tick.

import type { Certificate } from '../model/types'
import { WHOSE } from './both'
import { FOUND, MW_RESULTS } from './life'
import { allItems, askedFor, blank, chkKey, partsOn, rows, str, tblKey, type FieldDef, type FormDef, type Row } from './schema'
import { isResult } from './tables'

type Data = Record<string, unknown>

/** The boxes that say what it all came to. */
export const VERDICT = new Set(['overall', 'generalCondition', 'systemOperational', 'remedialResult', 'patPassed'])

const mayBePutIn = (f: FieldDef) => !!f.usual && !f.auto && f.type !== 'date' && f.type !== 'check' && !VERDICT.has(f.id) && !WHOSE.has(f.id) && !FOUND.has(f.id) && !MW_RESULTS.has(f.id)
/** An item that says it nearly always comes to nothing here. That it was looked at and was right is for whoever looked to say. */
const NOTHING = /^(n\/a|not applicable|none)$/i

/** One box of a line in a table, as it is kept in `usual`. */
const cell = (sec: string, i: number, col: string) => `${tblKey(sec)}:${i}:${col}`

/**
 * What a certificate would have put in for it: the boxes as they would be, and which. A part that comes on to it later has its
 * own put in then. Nothing that was put in once is ever put in again, so what has been taken out or changed stays so.
 */
export function fillUsual(form: Pick<FormDef, 'sections'>, cert: Pick<Certificate, 'data' | 'usual'>): { data: Data; put: string[] } {
  const [out, put]: [Data, string[]] = [{}, []]
  if (cert.usual?.off) return { data: out, put }
  const had = new Set(cert.usual?.put)
  const now: Data = { ...cert.data }
  const give = (k: string, v: unknown, key = k) => {
    now[k] = out[k] = v
    put.push(key)
    had.add(key)
  }
  // one answer can bring another box with it, or take it away
  for (let before = -1; before < put.length; ) {
    before = put.length
    for (const s of partsOn(form, now)) {
      if (s.kind === 'fields') {
        const next = askedFor(s.fields, now).find((f) => mayBePutIn(f) && blank(now[f.id]) && !had.has(f.id))
        if (next) give(next.id, next.usual)
      } else if (s.kind === 'checklist' && !s.pick) {
        for (const it of allItems(s, now)) {
          const k = chkKey(s.id, it.no)
          if (!it.head && it.usual && NOTHING.test(it.usual) && blank(now[k]) && !had.has(k)) give(k, it.usual)
        }
      } else if (s.kind === 'table' && s.columns.some((c) => c.usual && !isResult(c)))
        for (const [i, r] of rows(now, s.id).entries()) {
          const cols = s.columns.filter((c) => c.usual && !isResult(c) && blank(r[c.id]) && !had.has(cell(s.id, i, c.id)))
          if (!cols.length) continue
          now[tblKey(s.id)] = out[tblKey(s.id)] = rows(now, s.id).map((x, k) => (k === i ? { ...x, ...Object.fromEntries(cols.map((c) => [c.id, c.usual!])) } : x))
          for (const c of cols) {
            put.push(cell(s.id, i, c.id))
            had.add(cell(s.id, i, c.id))
          }
        }
    }
  }
  return { data: out, put }
}

/** Put them in, and keep which they were. */
export function putUsual(form: Pick<FormDef, 'sections'>, cert: Certificate): void {
  const { data, put } = fillUsual(form, cert)
  if (!put.length && cert.usual) return
  Object.assign(cert.data, data)
  cert.usual = { put: [...(cert.usual?.put ?? []), ...put] }
}

/** Of the ones that were put in, those that still say what they were given. */
export function stillUsual(form: Pick<FormDef, 'sections'>, cert: Pick<Certificate, 'data' | 'usual'>): { key: string; label: string; says: string; field?: FieldDef; section: string }[] {
  const put = new Set(cert.usual?.put)
  if (!put.size) return []
  return form.sections.flatMap((s) => {
    if (s.kind === 'fields') return s.fields.filter((f) => put.has(f.id) && str(cert.data[f.id]) === f.usual).map((f) => ({ key: f.id, label: f.label, says: f.usual!, field: f, section: s.id }))
    // it is still as it was put in, whether or not it would be put in now: the job may have got the thing since
    if (s.kind === 'checklist') return s.items.filter((it) => put.has(chkKey(s.id, it.no)) && NOTHING.test(str(cert.data[chkKey(s.id, it.no)]))).map((it) => ({ key: chkKey(s.id, it.no), label: it.text, says: str(cert.data[chkKey(s.id, it.no)]), section: s.id }))
    if (s.kind === 'table') return rows(cert.data, s.id).flatMap((r, i) => s.columns.filter((c) => put.has(cell(s.id, i, c.id)) && r[c.id] === c.usual).map((c) => ({ key: cell(s.id, i, c.id), label: c.label, says: c.usual!, section: s.id })))
    return []
  })
}

/** Take out every one of them that has not been changed since, and leave it at that. */
export function takeOutUsual(form: Pick<FormDef, 'sections'>, cert: Certificate): void {
  for (const x of stillUsual(form, cert)) {
    const at = /^(tbl:.+):(\d+):([^:]+)$/.exec(x.key)
    if (!at) cert.data[x.key] = ''
    else cert.data[at[1]] = (cert.data[at[1]] as Row[]).map((r, i) => (i === Number(at[2]) ? { ...r, [at[3]]: '' } : r))
  }
  cert.usual = { put: cert.usual?.put ?? [], off: true }
}
