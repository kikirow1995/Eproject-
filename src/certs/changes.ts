// What an amendment changed: the certificate as it was issued against the one that takes its
// place, box by box, in words for whoever holds the first one.

import { allItems, askKey, BOARD_FIELDS, boards, boxValue, chkKey, CIRCUIT_COLS, FIRM_PARTS, isExpectedIn, itemLabel, manySaid, observations, remKey, rows, sigKey, str, type BoardSched, type FormDef, type Row } from './schema'

import { shortList } from './schedules'

type Data = Record<string, unknown>

const say = (v: unknown) => str(v).trim()
const day = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : v)
const cut = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

/** One box, before and after. Long wording is said to have changed, not written out twice. */
function line(label: string, a: unknown, b: unknown): string | undefined {
  const from = say(a)
  const to = say(b)
  if (from === to) return undefined
  if (from.length > 50 || to.length > 50 || /\n/.test(from + to)) return `${label}: ${!from ? 'added' : !to ? 'taken out' : 'wording changed'}`
  return `${label}: ${from ? day(from) : 'blank'} → ${to ? day(to) : 'blank'}`
}

/** A figure that was only expected, and has since been measured, has changed though it reads the same. */
const figure = (r: Data, id: string, v: unknown = r[id]) => (isExpectedIn(r, id) && say(v) ? `${say(v)} (expected)` : v)

const circuit = (r: Row) => `circuit ${[r.no, r.desc].filter(Boolean).join(' ')}`.trim()

function inBoards(a: BoardSched[], b: BoardSched[], out: string[]) {
  const add = (x: string | undefined) => x && out.push(x)
  for (const nb of b) {
    const name = nb.f.name || 'Board'
    const ob = a.find((x) => x.id === nb.id)
    if (!ob) {
      add(`${name}: schedule added, with ${nb.circuits.length} circuit${nb.circuits.length === 1 ? '' : 's'}`)
      continue
    }
    for (const f of BOARD_FIELDS) add(line(`${name} — ${f.label}`, ob.f[f.id], nb.f[f.id]))
    const left = [...ob.circuits]
    for (const r of nb.circuits) {
      const i = left.findIndex((x) => (r.cid ? x.cid === r.cid : !x.cid && x.no === r.no))
      if (i < 0) {
        add(`${name}: ${circuit(r)} added`)
        continue
      }
      const [was] = left.splice(i, 1)
      for (const c of CIRCUIT_COLS) add(line(`${name}, ${circuit(r)} — ${c.label}`, figure(was, c.id), figure(r, c.id)))
    }
    for (const r of left) add(`${name}: ${circuit(r)} taken off`)
  }
  for (const ob of a) if (!b.some((x) => x.id === ob.id)) add(`${ob.f.name || 'Board'}: schedule taken off`)
}

export function differences(form: FormDef, was: Data, b: Data): string[] {
  // one from when the schedule was a long list is set beside the other as a short one
  const a = { ...was }
  shortList(form.id, a)
  const out: string[] = []
  const add = (x: string | undefined) => x && out.push(x)
  for (const sec of form.sections) {
    if (sec.kind === 'fields')
      for (const f of sec.fields) {
        const said = (v: unknown) => (f.many ? manySaid(f, v) : v)
        add(line(f.label, figure(a, f.id, said(boxValue(f, a, true))), figure(b, f.id, said(boxValue(f, b, false)))))
      }
    if (sec.kind === 'checklist') {
      const before = new Map(allItems(sec, a).map((i) => [i.no, i]))
      for (const i of allItems(sec, b)) {
        if (i.head) continue
        const name = i.as || (/^\w*\d/.test(i.no) ? `item ${itemLabel(i.no)}` : cut(i.text, 40))
        add(line(`${sec.title}, ${i.as ? `item ${i.as}` : name}`, before.has(i.no) ? a[chkKey(sec.id, i.no)] : '', b[chkKey(sec.id, i.no)]))
        if (i.asks) add(line(`${sec.title}, ${name} — ${i.asks}`, a[askKey(sec.id, i.no)], b[askKey(sec.id, i.no)]))
        add(line(`${sec.title}, ${name} — remark`, a[remKey(sec.id, i.no)], b[remKey(sec.id, i.no)]))
      }
    }
    if (sec.kind === 'boards') inBoards(boards(a), boards(b), out)
    if (sec.kind === 'table') {
      const had = rows(a, sec.id)
      const now = rows(b, sec.id)
      const text = (r: Row | undefined) => JSON.stringify(sec.columns.map((c) => say(r?.[c.id])))
      const changed = now.filter((r, i) => i < had.length && text(r) !== text(had[i])).length
      if (now.length !== had.length) add(`${sec.title}: ${had.length} line${had.length === 1 ? '' : 's'} → ${now.length}`)
      if (changed) add(`${sec.title}: ${changed} line${changed === 1 ? '' : 's'} changed`)
    }
    if (sec.kind === 'observations') {
      const left = [...observations(a)]
      for (const o of observations(b)) {
        const i = left.findIndex((x) => (o.oid && x.oid ? x.oid === o.oid : x.text === o.text || (!!o.item && x.item === o.item)))
        if (i < 0) {
          add(`Observation added: ${o.code} ${cut(o.text)}`)
          continue
        }
        const [was] = left.splice(i, 1)
        add(line(`Observation “${cut(o.text, 40)}” — code`, was.code, o.code))
        add(line(`Observation “${cut(o.text, 40)}” — location`, was.where, o.where))
        if (was.text !== o.text) add(`Observation “${cut(o.text, 40)}”: wording changed`)
      }
      for (const o of left) add(`Observation taken off: ${o.code} ${cut(o.text)}`)
    }
    if (sec.kind === 'signatures')
      for (const r of sec.roles) {
        add(line(`${r.label} — name`, a[sigKey(r.id, 'name')], b[sigKey(r.id, 'name')]))
        if (r.firm) for (const [part, label] of [['company', 'company'], ...FIRM_PARTS.map(([p, l]) => [p, l.toLowerCase()])]) add(line(`${r.label} — ${label}`, a[sigKey(r.id, part)], b[sigKey(r.id, part)]))
      }
  }
  return out
}
