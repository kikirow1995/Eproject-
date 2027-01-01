// An issued certificate prints exactly as it did on the day that it went out, however much of the app has changed since. These are
// made-up ones of each kind on each layout that there has been, and what is drawn on the pages of each is boiled down to eight
// letters. Where one of them is not what it was, something that older certificates are printed with has been changed: put that back,
// and give what goes out from now on a layout of its own (`LAID` in names.ts). The letters here are never changed to suit.

import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate } from '../model/types'
import { BEFORE } from './before'
import { formOf, PICKS, pickId } from './forms'
import { buildPdf } from './pdf'
import { askKey, BOARD_FIELDS, chkKey, CIRCUIT_COLS, sigKey, tblKey, type FormDef } from './schema'
import { SECOND } from './second'

const THEN: Record<1 | 2 | 3 | 4, string> = {
  1: 'eic 5bc0140f, eicr 9559713b',
  2: 'eic 3eb796e1, eicr 9767ffab, meiwc 047da03c, remedial 289fd4c0, fire-install f8d67d61, fire-commission 6dad1620, fire-service 51b04a22, fire-domestic 37e439a9, el-completion aa9b411f, el-periodic 976cffc6, ev 66fdc796, pv de87e735, danger ad4081b6, isolation b6d4ed2d, risk 405edcd6, handover 61f92e68, pat 2c82ee7f',
  3: 'eic cd4192b8, eic:one 95eccdf5, eicr 6528fb63, eicr:rented 5756bfeb, eicr:full dd9d536e, meiwc b50f1889, meiwc-many 40ee595e, visual 89a40077, remedial d574d237, fire-design 3b8d5cba, fire-install a7005902, fire-commission 953fca62, fire-accept 0378712e, fire-verify 73b43a61, fire-service cabe5c59, fire-modify 670aa1f4, fire-devices d8bb8d47, fire-domestic 7ca4e859, fire-domestic-service fc6fbe86, extinguishers b86633e8, el-completion 3a645dfd, el-small 4b8ceac1, el-existing 4a47e4c7, el-periodic dde754e3, el-monthly 48c5f3d5, el-devices 1a5d9b7d, ev 519c0fe8, pv 76216e17, pv-array 1786aa45, pv-inspect 36b8b575, pv-check e500899b, pv-handover 4448da7b, sseg 0c193fac, danger 52b050fa, isolation b6dd3a2a, risk 178dd2f4, handover 607246ef, pat 8bc8fd0f, sheet-board 1ac2de51, sheet-deviations 7fe587e9, sheet-comments 6271eb69, sheet-observations a2627bc1',
  4: 'eic d3b1f49f, eic:one ee1c98c8, eicr 9d9271bb, eicr:rented e29cf8ce, eicr:full ef5f62ff, meiwc 7d53727b, meiwc-many b3eecb75, visual 41dde87b, remedial 1eed7a5d, fire-design 0662e646, fire-install 2fc59026, fire-commission f63dd934, fire-accept 7ce48a5f, fire-verify 2b46aff7, fire-service 0c01bb00, fire-modify bea629f3, fire-devices 834e9008, fire-domestic 1295e6b3, fire-domestic-service fe6d61ea, extinguishers 28122728, el-completion f55d5cd5, el-small 5f1ec13d, el-existing 433a970a, el-periodic 84409f0d, el-monthly a99e20d1, el-devices 84cbb205, ev aa7a172d, pv 28bbf80d, pv-array 32f1d9f0, pv-inspect fc92d9af, pv-check a4f9b228, pv-handover 5300a31d, sseg cf9d2c11, danger 00104a40, isolation 1b22205d, risk 8c806760, handover 2a390985, pat c8c618a7, sheet-board 5a643d96, sheet-deviations 1526cc82, sheet-comments 3246145d, sheet-observations 6c89c786',
}

const SAID = 'The consumer unit was changed for a new one, and every circuit was tested before it was put back on.'
/** Something in every box of it, and nothing that the app works out. */
function filled(form: FormDef): Record<string, unknown> {
  const d: Record<string, unknown> = form.variant ? { variant: form.variant } : {}
  let n = 0
  for (const s of form.sections) {
    if (s.kind === 'fields')
      for (const f of s.fields) {
        n++
        d[f.id] = f.type === 'date' ? '2026-03-14' : f.type === 'check' ? n % 4 > 0 : f.options ? f.options[n % f.options.length] : f.type === 'area' ? SAID : f.unit ? String((n % 7) / 10 + 0.12) : `Answer ${n}`
      }
    if (s.kind === 'checklist')
      for (const [i, x] of s.items.filter((x) => !x.head).entries()) Object.assign(d, { [chkKey(s.id, x.no)]: s.outcomes[i % 7 ? 0 : i % s.outcomes.length] }, x.asks ? { [askKey(s.id, x.no)]: '1.5' } : {})
    if (s.kind === 'table') d[tblKey(s.id)] = [1, 2, 3].map((r) => Object.fromEntries(s.columns.map((c) => [c.id, c.type === 'tick' ? '✓' : c.type === 'date' ? '2026-03-14' : c.options ? c.options[r % c.options.length] : `Line ${r}`])))
    if (s.kind === 'observations') d.obs = ['C2', 'C3', 'FI'].map((code, i) => ({ code, text: `${SAID} That was number ${i + 1}.`, where: 'Hall', item: '4.10' }))
    if (s.kind === 'boards')
      d.boards = [{ id: 'b', f: Object.fromEntries(BOARD_FIELDS.map((f) => [f.id, f.options ? f.options[0] : f.unit ? '0.35' : 'Under the stairs'])), circuits: [1, 2, 3, 4].map((r) => Object.fromEntries(CIRCUIT_COLS.map((c) => [c.id, c.type === 'tick' ? '✓' : c.id === 'no' ? String(r) : c.id === 'desc' ? `Sockets, room ${r}` : '0.4']))) }]
    if (s.kind === 'signatures') for (const r of s.roles) Object.assign(d, { [sigKey(r.id, 'name')]: 'Sam Example', [sigKey(r.id, 'position')]: 'Electrician', [sigKey(r.id, 'date')]: '2026-03-14' })
  }
  return d
}

const company = { ...defaultSettings().company, name: 'Example Electrical', address: '1 Sample Road', postcode: 'SA1 1AA', phone: '01632 960001', registration: '12345' }
const KINDS: Record<1 | 2 | 3 | 4, FormDef[]> = { 1: Object.values(BEFORE), 2: Object.values(SECOND).flatMap((f) => f ?? []), 3: PICKS, 4: PICKS }

it.each([1, 2, 3, 4] as const)('layout %i', async (laid) => {
  const now: string[] = []
  for (const f of KINDS[laid]) {
    const on = { formId: f.id, data: f.variant ? { variant: f.variant } : {}, status: 'issued', ...(laid > 1 ? { laid } : {}) } as unknown as Certificate
    const c = { ...on, id: 'c', number: `${f.prefix}-0042`, created: '2026-03-14T09:00:00.000Z', updated: '2026-03-14T09:00:00.000Z', issued: '2026-03-14', data: filled(formOf(on)!), snapshot: { company, at: '2026-03-14' } } as unknown as Certificate
    const doc = await buildPdf(c, formOf(c)!, { ...newProject('A job'), siteAddress: '14 Example Street', certificates: [] }, defaultSettings())
    const drawn = (doc.internal.pages as unknown as (string[] | undefined)[]).map((x) => (x ?? []).join('\n')).join('\n')
    now.push(`${pickId(f)} ${createHash('sha256').update(drawn).digest('hex').slice(0, 8)}`)
  }
  expect(now.join(', ')).toBe(THEN[laid])
}, 60_000)
