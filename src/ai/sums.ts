// Sums for the AI to quote: worked out by the same calculators as the Tools page, from what it was told, so that no figure of
// BS 7671 ever comes out of its memory.

import { CABLE_TYPES, OCPD_TYPES, R20, REF_METHODS, MEASURED_ZS_FACTOR, curveFor, deviceShort, lengthFrom, maxZs, maxZsRcd } from '../elec/bs7671'
import { ringOf } from '../elec/ring'
import { ampsFor, batteryAh, conduitTooLong, coreFor, demandSum, faultAlong, faultFromZe, inConduit, inTrunking, kwFor, rodOhms, type LoadLine, type LoadSort } from '../elec/tools'
import { readKept, withTyped, type Boxes } from '../features/tools/figures'
import { reaches, workOut } from '../features/tools/job'
import { CIRCUIT_KIND_LABEL } from '../model/catalog'
import type { CircuitKind, Ocpd } from '../model/types'
import { num, text } from './plan'

type Bag = Record<string, unknown>
const to = (n: number, dp = 2) => (Math.round(n * 10 ** dp) / 10 ** dp).toString()
const ohm = (n: number | undefined) => (n === undefined || !isFinite(n) ? 'not known' : `${to(n, 3)} Ω`)

/** What it can be asked for, and the boxes each takes. The descriptions the AI is given are in supabase/ai/tools.mjs. */
export const SUMS = ['circuit', 'max_zs', 'demand', 'ring', 'length', 'fault', 'electrode', 'containment', 'battery', 'power'] as const

const device = (x: Bag): Pick<Ocpd, 'type' | 'curve' | 'rating'> | string => {
  const said = (text(x.device) ?? 'MCB').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const t = OCPD_TYPES.find((o) => o.id.toUpperCase().replace(/[^A-Z0-9]/g, '') === said)
  if (!t) return `There is no device called "${text(x.device)}": it is one of ${OCPD_TYPES.map((o) => o.id).join(', ')}.`
  const rating = num(x.rating)
  if (!rating) return 'Say the rating of the device in amps.'
  return { type: t.id, rating, curve: curveFor(t.id, (text(x.curve)?.toUpperCase() ?? 'B') as Ocpd['curve']) }
}

function circuit(x: Bag): string {
  const kinds = Object.keys(CIRCUIT_KIND_LABEL) as CircuitKind[]
  const kind = kinds.find((k) => k === text(x.kind)) ?? 'other'
  const box: Boxes = {}
  const put = <K extends keyof Boxes>(k: K, v: Boxes[K] | undefined) => void (v !== undefined && (box[k] = v))
  for (const k of ['kw', 'amps', 'length', 'spur', 'csa', 'cpc', 'ze', 'ipf', 'before', 'ambient', 'grouped', 'insulation', 'pf'] as const) put(k, num(x[k]))
  put('idn', num(x.rcd_ma))
  if (typeof x.rcd === 'boolean') box.rcd = x.rcd
  if (x.phases !== undefined) box.three = num(x.phases) === 3
  put('cable', CABLE_TYPES.find((c) => c.id === text(x.cable))?.id)
  put('method', REF_METHODS.find((c) => c.id.toLowerCase() === text(x.method)?.toLowerCase())?.id)
  const earthing = text(x.earthing)
  put('earthing', (['TN-S', 'TT', 'TN-C-S (PNB)', 'TN-C-S (PME)'] as const).find((e) => e === earthing || (earthing && e.startsWith(earthing) && !/PNB/.test(e))))
  if (x.device !== undefined || x.rating !== undefined) {
    const d = device({ rating: 1, ...x })
    if (typeof d === 'string') return d
    Object.assign(box, { type: d.type, curve: d.curve, ...(num(x.rating) ? { rating: num(x.rating) } : {}) })
  }
  const s = workOut(withTyped(readKept(null), box, kind), null, kind)
  const { r, c } = s
  const out = [
    `${CIRCUIT_KIND_LABEL[kind]}: ${s.auto ? (s.best ? `smallest that will do is ${c.csa}/${c.cpc} mm²` : `nothing in this cable will do: shown for the largest, ${c.csa}/${c.cpc} mm²`) : `${c.csa}/${c.cpc} mm²`} ${CABLE_TYPES.find((q) => q.id === c.cable)?.label ?? c.cable}, method ${c.method}, on ${deviceShort(c.ocpd)}`,
    `Ib ${to(r.Ib, 1)} A, In ${r.In} A, Iz ${r.Iz === undefined ? 'not known' : `${to(r.Iz, 1)} A`}; length ${to(r.designLength, 1)} m${box.length === undefined ? ' (assumed: no length was given)' : ''}`,
    `Volt drop ${r.vdPct === undefined ? 'not known' : `${to(r.vdPct)}% of ${r.vdLimit}% allowed`}; R1+R2 ${ohm(r.r1r2)} at 20 °C; Zs ${ohm(r.zsDesign)} hot, most allowed ${ohm(r.zsMax)}; most it should measure ${ohm(r.zsMaxMeasured)}`,
    ...r.issues.map((i) => `${i.level === 'fail' ? 'NOT MET' : i.level === 'warn' ? 'Look at' : 'Note'}: ${i.text}${i.reg ? ` (${i.reg})` : ''}`),
  ]
  const far = reaches(s).filter((q) => q.carries).slice(0, 5)
  if (far.length) out.push(`Longest run on this device: ${far.map((q) => `${q.csa} mm² ${to(Math.min(q.drop ?? Infinity, q.zs ?? Infinity), 0)} m`).join(', ')}`)
  const assumed = ['ze', 'earthing', 'method', 'grouped', 'ambient'].filter((k) => x[k] === undefined)
  if (assumed.length) out.push(`Assumed, as they were not given: ${assumed.map((k) => `${k} ${String(({ ze: s.f.ze, earthing: s.f.earthing, method: s.f.method, grouped: s.f.grouped, ambient: s.f.ambient } as Bag)[k])}`).join(', ')}`)
  return out.join('\n')
}

const WHERE: Record<string, LoadSort> = { lighting: 'lighting', sockets: 'sockets', cooking: 'cooking', cooker: 'cooking', shower: 'shower', power: 'power', heating: 'power', motor: 'motor', full: 'full', ev: 'full' }

export function workSum(x: Bag): string {
  switch (text(x.sum)) {
    case 'circuit':
      return circuit(x)
    case 'max_zs': {
      const d = device(x)
      if (typeof d === 'string') return d
      const rcd = num(x.rcd_ma)
      const line = (t: 0.4 | 5) => {
        const z = maxZs({ ...d, ka: 0 }, t)
        return `${t} s: ${z === undefined ? 'no figure in the tables' : `${to(z)} Ω, so no more than ${to(z * MEASURED_ZS_FACTOR)} Ω measured cold`}`
      }
      return [`${deviceShort(d)} at 230 V`, line(0.4), line(5), ...(rcd ? [`Behind a ${rcd} mA RCD on TT: ${to(maxZsRcd(rcd), 0)} Ω`] : [])].join('\n')
    }
    case 'demand': {
      const lines = (Array.isArray(x.loads) ? x.loads : []).map((q): LoadLine => {
        const l = (q ?? {}) as Bag
        return { sort: WHERE[text(l.sort) ?? ''] ?? 'full', amps: num(l.amps) ?? ampsFor(num(l.kw) ?? 0, 230), n: Math.max(1, num(l.count) ?? 1), socket: l.socket === true }
      })
      if (!lines.length) return 'Give loads: [{ sort, kw or amps, count }].'
      const s = demandSum(lines, text(x.premises) === 'shop' ? 'shop' : 'home')
      return [`All on at once ${to(s.all, 1)} A; after diversity ${to(s.after, 1)} A`, ...s.rows.map((r) => `${r.sort}: ${to(r.all, 1)} A, counted as ${to(r.after, 1)} A`)].join('\n')
    }
    case 'ring': {
      const [length, csa, cpc] = [num(x.length), num(x.csa) ?? 2.5, num(x.cpc) ?? 1.5]
      if (!length) return 'Say how far it is all the way round the ring.'
      if (!R20[csa] || !R20[cpc]) return 'That is not a size of cable there are figures for.'
      const r = ringOf(length, csa, cpc)
      return `Ring of ${to(length, 1)} m in ${csa}/${cpc} mm²: end to end r1 ${ohm(r.r1)}, rn ${ohm(r.rn)}, r2 ${ohm(r.r2)}; cross-connected L–N ${ohm(r.ln)}, L–E ${ohm(r.le)} at every socket (that one is its R1+R2)`
    }
    case 'length': {
      const [z, a, b] = [num(x.ohms), num(x.csa), num(x.cpc)]
      if (!z || !a || !R20[a] || (b && !R20[b])) return 'Give ohms and csa (and cpc, where the reading is R1+R2) in sizes there are figures for.'
      return `${to(z, 3)} Ω is ${to(lengthFrom(z, ...(b ? [a, b] : [a])), 1)} m of ${b ? `${a}/${b}` : a} mm² copper at 20 °C`
    }
    case 'fault': {
      const three = num(x.phases) === 3
      const from = num(x.ipf) ?? (num(x.ze) ? faultFromZe(num(x.ze)!, 230, three ? 3 : 1) : undefined)
      if (!from) return 'Give ipf in kA, or ze.'
      const [m, csa] = [num(x.length), num(x.csa)]
      return `${to(from)} kA at the start${m && csa && R20[csa] ? `; ${to(faultAlong(from, m, csa, three ? 3 : 1, 230))} kA after ${to(m, 1)} m of ${csa} mm²` : ''}`
    }
    case 'electrode': {
      const [soil, m, mm, rods] = [num(x.soil) ?? 100, num(x.length) ?? 1.2, num(x.diameter_mm) ?? 15, Math.max(1, Math.round(num(x.count) ?? 1))]
      return `${rods === 1 ? 'A rod' : `${rods} rods in a line`} ${to(m)} m long and ${to(mm, 0)} mm across in ground of ${to(soil, 0)} Ωm should come to about ${to(rodOhms(soil, m, mm, rods), 0)} Ω. It has to be measured: above 200 Ω it may not be stable.`
    }
    case 'containment': {
      const cables = (Array.isArray(x.cables) ? x.cables : []).flatMap((q) => {
        const c = (q ?? {}) as Bag
        const core = coreFor(num(c.csa) ?? 0)
        return core ? [{ core: core.id, n: Math.max(1, num(c.count) ?? 1) }] : []
      })
      if (!cables.length) return 'Give cables: [{ csa, count }], counting every single: from 1 to 25 mm².'
      const [m, bends] = [num(x.length) ?? 3, num(x.bends) ?? 0]
      const [pipe, box] = [inConduit(cables, m, bends).find((q) => q.used <= q.room), inTrunking(cables, false).find((q) => q.used <= q.room)]
      return `Smallest conduit for a run of ${to(m, 1)} m with ${bends} bends: ${pipe ? `${pipe.label} (${Math.round((pipe.used / pipe.room) * 100)}% of what it takes)` : 'none is big enough'}${conduitTooLong(m, bends) ? '; that is further than the tables go without a box on the way' : ''}. Smallest trunking: ${box ? `${box.label} (${Math.round((box.used / box.room) * 100)}% of what it takes)` : 'none is big enough'}`
    }
    case 'battery': {
      const [w, v, h] = [num(x.watts), num(x.volts) ?? 3.6, num(x.hours) ?? 3]
      return w ? `${to(batteryAh(w, v, h, 0.85, 0.25), 1)} Ah at ${v} V for ${h} hours of ${w} W, with 85% efficiency and a quarter to spare for age` : 'Give watts.'
    }
    case 'power': {
      const three = num(x.phases) === 3
      const [kw, amps, pf] = [num(x.kw), num(x.amps), num(x.pf) ?? 1]
      if (kw) return `${to(kw)} kW is ${to(ampsFor(kw, 230, pf, three), 1)} A ${three ? 'a phase on three phases' : 'at 230 V'}${pf === 1 ? '' : `, power factor ${pf}`}`
      if (amps) return `${to(amps, 1)} A is ${to(kwFor(amps, 230, pf, three))} kW ${three ? 'on three phases' : 'at 230 V'}${pf === 1 ? '' : `, power factor ${pf}`}`
      return 'Give kw or amps.'
    }
    default:
      return `Say which sum: ${SUMS.join(', ')}.`
  }
}

