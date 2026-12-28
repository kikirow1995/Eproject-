// A job in words, for the AI to work from: what is built and where, what is on the walls, the circuits with their sums,
// and the papers that go with it. In as few words as will do, as every one of them is paid for, and a part at a time.
// Who the job is for is left out unless it is a certificate or a quote that is being read, which have it on them.

import { deviceShort } from '../elec/bs7671'
import { boardDemand, calcAll } from '../elec/calc'
import { bbox, dist, stairCount, stairLayout, stairRise, v } from '../geom/geom'
import { floorArea } from '../geom/regions'
import { roomForItem, roomNameAt } from '../geom/geom'
import { familyOf, loosePoints } from '../model/auto'
import { CIRCUIT_KIND_LABEL, ROOM_TYPE, kindName } from '../model/catalog'
import { typeName } from '../model/assets'
import { GROUND_KIND } from '../model/ground'
import { groupsOfSwitch, worked } from '../model/lighting'
import { takeOff } from '../model/materials'
import { allNotes } from '../model/notes'
import { circuitRef, plural } from '../model/ops'
import { invoiceStep, paperId, papersOf, quoteStep } from '../model/papers'
import { money, priceUp, tradeOf } from '../model/quote'
import { daysSorted, groups, overall } from '../model/progress'
import { ROAD_KIND, realBuildings } from '../model/site'
import { saidOf } from '../model/supply'
import type { Building, Circuit, Level, Project, Room, Settings, Vec2 } from '../model/types'
import { called, certShort } from '../certs/names'
import { boxOf } from './build'
import { refsOf } from './refs'
import { sideOfRoom, wallsOf } from './where'

const m = (n: number) => (Math.round(n * 100) / 100).toString()
const at = (q: Vec2) => `[${m(q.x)}, ${m(q.y)}]`
const ohm = (n: number | undefined) => (n === undefined || !isFinite(n) ? '?' : n.toFixed(2))
const isRect = (r: Pick<Room, 'poly'>) => {
  const bb = bbox(r.poly)
  return r.poly.length === 4 && r.poly.every((q) => (Math.abs(q.x - bb.minX) < 0.02 || Math.abs(q.x - bb.maxX) < 0.02) && (Math.abs(q.y - bb.minY) < 0.02 || Math.abs(q.y - bb.maxY) < 0.02))
}
const shape = (r: Pick<Room, 'poly'>) => (isRect(r) ? boxOf(r) : `corners ${r.poly.map(at).join(' ')}`)

/** The job as a whole, in outline: enough to know what there is to ask about. */
export function describeJob(p: Project, s: Settings, readOnly = false): string {
  const ref = refsOf(p)
  const out: string[] = []
  const what = p.only === 'certs' ? 'certificates only, nothing drawn' : p.only === 'paper' ? 'a quote only, nothing drawn' : p.kind === 'site' ? 'a site' : 'a build'
  out.push(`JOB "${p.name}": ${what}, ${p.premises}${p.away?.loose ? ', drawing NOT to scale' : ''}${readOnly ? ', can be looked at but not changed here' : ''}`)
  const sup = p.supply
  const sure = (k: Parameters<typeof saidOf>[1]) => (saidOf(sup, k) ? '' : ' (assumed)')
  out.push(`Supply: ${sup.earthing}${sure('earthing')}, ${sup.phases === 3 ? 'three' : 'single'}-phase ${sup.u0} V, Ze ${ohm(sup.ze)} Ω${sure('ze')}, Ipf ${sup.pfc} kA${sure('pfc')}, main fuse ${sup.fuseRating} A${sure('fuse')}`)
  for (const b of realBuildings(p)) {
    out.push(`BUILDING ${ref('building', b.id)} ${b.name} at ${at(b.origin)}${b.rotation ? ` turned ${m(b.rotation)}°` : ''}${b.finish ? `, ${b.finish} walls` : ''}, ${b.roof ? `${b.roof.kind} roof${b.roof.kind === 'flat' ? '' : ` ${m(b.roof.pitch)}°`}` : 'no roof'}`)
    for (const l of [...b.levels].sort((x, y) => x.elevation - y.elevation)) out.push(`  FLOOR ${ref('floor', l.id)} ${l.name}: ${l.rooms.map((r) => r.name).join(', ') || 'empty'} (${plural(p.points.filter((x) => x.levelId === l.id).length, 'item')})`)
  }
  if (p.ground?.length || p.roads?.length) out.push(`OUTSIDE: ${[...(p.ground ?? []).map((g) => g.name || GROUND_KIND[g.kind].label), ...(p.roads ?? []).map((r) => r.name || ROAD_KIND[r.kind].label)].join(', ')}`)
  out.push(...boardLines(p))
  const loose = loosePoints(p)
  if (loose.length) out.push(`NOT WIRED: ${plural(loose.length, 'item')}`)
  if (p.assets.length) out.push(`REGISTER: ${plural(p.assets.length, 'asset')}`)
  const notes = allNotes(p).filter((n) => !n.done)
  if (notes.length) out.push(`NOTES AND OBSERVATIONS still open: ${notes.length}`)
  for (const c of p.certificates) out.push(`CERTIFICATE ${ref('certificate', c.id)} ${certShort(c)} ${called(c)}, ${c.status}${c.issued ? ` ${c.issued.slice(0, 10)}` : ''}`)
  for (const q of papersOf(p)) {
    const sum = priceUp(p, q, tradeOf(s).prices)
    out.push(`${q.direct ? 'INVOICE' : 'QUOTE'} ${ref('quote', paperId(q))} ${q.direct ? q.invoice?.number : q.number}${q.title ? ` ${q.title}` : ''}, ${money(sum.total)}, ${q.direct ? invoiceStep(q, sum.total) : quoteStep(q)}${q.invoice && !q.direct ? `, invoice ${q.invoice.number} ${invoiceStep(q, sum.total)}` : ''}`)
  }
  if (p.progress) out.push(`PROGRESS: ${Math.round(overall(p.progress))}% done`)
  if (p.booked) out.push(`BOOKED IN for ${p.booked.day}`)
  return out.join('\n')
}

/** What the design checks find on the circuits: what is not met, and what they ask to be looked at. */
export function checks(p: Project, of = p.circuits): string[] {
  const ref = refsOf(p)
  const res = calcAll(p)
  return of.flatMap((c) => (res.get(c.id)?.issues ?? []).filter((i) => i.level !== 'info').map((i) => `${ref('circuit', c.id)} ${c.name}: ${i.level === 'fail' ? 'NOT MET: ' : ''}${i.text}`))
}

/** `full`: with what each circuit comes to in the design checks, so that none of them has to be asked about by itself. */
function boardLines(p: Project, full = false): string[] {
  const ref = refsOf(p)
  const res = calcAll(p)
  return p.boards.flatMap((b) => {
    const l = levelIn(p, b.buildingId, b.levelId)
    const mine = p.circuits.filter((c) => c.boardId === b.id).sort((x, y) => x.way - y.way || x.phase.localeCompare(y.phase))
    const from = b.fedBy === 'origin' ? '' : `, fed by ${p.circuits.find((c) => c.id === b.fedBy)?.name ?? '?'}`
    return [
      `BOARD ${ref('board', b.id)} ${b.name} in ${roomNameAt(l, b) ?? 'the grounds'}: ${b.phases === 3 ? 'three-phase, ' : ''}${b.ways} ways, main ${b.mainType} ${b.mainRating} A${b.spd ? ', SPD' : ''}${from}, ${b.kind === 'meter' ? '' : `about ${Math.round(boardDemand(p, b.id).diversified)} A after diversity`}`,
      ...mine.map((c) => {
        const r = res.get(c.id)
        const n = p.points.filter((x) => x.circuitId === c.id).length
        const bad = r?.issues.filter((i) => i.level === 'fail') ?? []
        return `  ${ref('circuit', c.id)} way ${c.way}${c.phase === 'L1' && b.phases === 1 ? '' : c.phase} ${c.name}: ${deviceShort(c.ocpd)}${c.rcd ? ` RCD ${c.rcdIdn} mA` : ''}, ${c.csa}/${c.cpc} mm², ${plural(n, 'item')}, ${r && r.lengthSource !== 'none' ? `${m(r.designLength)} m` : 'no length'}${full && r && r.lengthSource !== 'none' ? `, volt drop ${r.vdPct === undefined ? '?' : r.vdPct.toFixed(1)}% of ${r.vdLimit}%, Zs ${ohm(r.zsDesign)} of ${ohm(r.zsMax)} Ω` : ''}${bad.length ? `, ${plural(bad.length, 'check')} not met` : full && r ? ', checks met' : ''}`
      }),
    ]
  })
}

const levelIn = (p: Project, b: string, l: string) => p.buildings.find((x) => x.id === b)?.levels.find((x) => x.id === l)

/** One floor, with everything on it and where it is. */
export function describeFloor(p: Project, b: Building, l: Level): string {
  const ref = refsOf(p)
  const out = [`${l.name.toUpperCase()} (${ref('floor', l.id)}) of ${b.name}, ceiling ${m(l.height)} m. Metres on the plan, x to the right, y DOWN the page.`]
  const inRoom = (q: { x: number; y: number; angle?: number }) => roomForItem(l, q)?.id
  const circuit = new Map(p.circuits.map((c) => [c.id, c]))
  const points = p.points.filter((x) => x.levelId === l.id)
  const boards = p.boards.filter((x) => x.levelId === l.id)
  const assets = p.assets.filter((x) => x.levelId === l.id && !x.pointId && !x.boardId)
  const item = (x: (typeof points)[number]) => {
    const c = x.circuitId ? circuit.get(x.circuitId) : undefined
    const groups = groupsOfSwitch(p, x.id)
    // each switch on a plate by itself, and the others that work the same
    const works = groups.length ? `, works ${groups.map((g) => `${worked(g).map((id) => ref('item', id)).join(' ')}${g.switches.length > 1 ? ` two-way with ${g.switches.filter((q) => q !== x.id).map((id) => ref('item', id)).join(' ')}` : ''}`).join(' and separately ')}` : ''
    return `${ref('item', x.id)} ${kindName(x.kind)}${x.label && x.label !== kindName(x.kind) ? ` "${x.label}"` : ''} ${at(x)} h ${m(x.h)}${c ? ` on ${circuitRef(p, c)} ${c.name}` : unwired(x.kind)}${works}${x.notes ? ` (${x.notes})` : ''}`
  }
  const here = (id: string | undefined) => [
    ...boards.filter((x) => inRoom(x) === id).map((x) => `${ref('board', x.id)} BOARD ${x.name} ${at(x)}`),
    ...points.filter((x) => inRoom(x) === id).map(item),
    ...assets.filter((x) => inRoom(x) === id).map((x) => `${ref('asset', x.id)} ASSET ${x.name} (${typeName(x)}) ${at(x)}`),
  ]
  for (const r of l.rooms) {
    out.push(`ROOM ${ref('room', r.id)} ${r.name} (${r.open ? 'open space' : r.source === 'zone' ? 'area, no walls' : ROOM_TYPE[r.type].label}) ${shape(r)} ${m(floorArea(l, r))} m²${r.notes ? ` (${r.notes})` : ''}`)
    out.push(...here(r.id).map((x) => `  ${x}`))
  }
  const stray = here(undefined)
  if (stray.length) out.push('OUTSIDE THE ROOMS', ...stray.map((x) => `  ${x}`))
  for (const o of l.openings) {
    const by = l.rooms.filter((r) => !r.open && r.source !== 'zone').flatMap((r) => wallsOf(r).filter((f) => Math.abs((o.x - f.a.x) * f.n.x + (o.y - f.a.y) * f.n.y) < 0.12 && (o.x - f.a.x) * f.d.x + (o.y - f.a.y) * f.d.y > 0 && (o.x - f.a.x) * f.d.x + (o.y - f.a.y) * f.d.y < f.L).map((f) => ({ r, f })))
    const where = by.length > 1 ? `between ${by[0].r.name} and ${by[1].r.name}` : by.length ? `in the ${sideOfRoom(by[0].f)} outside wall of ${by[0].r.name}` : 'in a wall'
    out.push(`${o.kind === 'gap' ? 'OPENING' : o.kind.toUpperCase()} ${ref('opening', o.id)} ${where} at ${at(o)}, ${m(o.width)} × ${m(o.height)}${o.sill ? ` sill ${m(o.sill)}` : ''}`)
  }
  for (const s of l.stairs) {
    const lay = stairLayout(s, stairCount(s, stairRise(b, l, s)))
    out.push(`STAIRS ${ref('stairs', s.id)} ${s.name} from ${at(s)} up to ${at(lay.head)}, ${m(s.width)} m wide, taking up ${boxOf({ poly: lay.outline })}`)
  }
  for (const w of l.walls) if (dist(w.a, w.b) > 0.05) out.push(`WALL ${ref('wall', w.id)} ${at(w.a)} to ${at(w.b)}`)
  return out.join('\n')
}

/** The garden and what is in it. */
export function describeOutside(p: Project): string {
  const ref = refsOf(p)
  const out = ['OUTSIDE: metres on the site, x to the right, y DOWN the page.']
  for (const b of realBuildings(p)) {
    const bb = bbox(b.levels[0]?.rooms.flatMap((r) => r.poly) ?? [v(0, 0)])
    out.push(`${b.name} stands at ${at(b.origin)}${b.rotation ? ` turned ${m(b.rotation)}°` : ''}, taking up ${boxOf({ poly: [v(b.origin.x + bb.minX, b.origin.y + bb.minY), v(b.origin.x + bb.maxX, b.origin.y + bb.maxY)] })}`)
  }
  for (const g of p.ground ?? []) out.push(`${ref('ground', g.id)} ${g.name || GROUND_KIND[g.kind].label} (${g.kind})${g.level ? ` ${m(g.level)} m up` : ''} ${g.pts.map(at).join(' ')}`)
  for (const r of p.roads ?? []) out.push(`${ref('road', r.id)} ${r.name || ROAD_KIND[r.kind].label} (${r.kind}) ${m(r.width)} m wide ${r.pts.map(at).join(' ')}`)
  const yard = p.buildings.find((b) => b.grounds)
  for (const x of p.points.filter((q) => q.buildingId === yard?.id)) out.push(`${ref('item', x.id)} ${kindName(x.kind)}${x.label ? ` "${x.label}"` : ''} ${at(x)}${x.circuitId ? ` on ${p.circuits.find((c) => c.id === x.circuitId)?.name}` : unwired(x.kind)}`)
  return out.join('\n')
}

/** What is said of an item with no circuit: a television point or an earth rod is drawn and counted, and goes on none. */
const unwired = (kind: string) => (familyOf(kind) ? ' NOT WIRED' : ' (goes on no circuit)')

/** One circuit in full: what it is, what the sums make of it, what has been read on it, and what is on it. */
export function describeCircuit(p: Project, c: Circuit): string {
  const ref = refsOf(p)
  const r = calcAll(p).get(c.id)
  const b = p.boards.find((x) => x.id === c.boardId)
  const out = [`CIRCUIT ${ref('circuit', c.id)} ${circuitRef(p, c)} ${c.name} (${CIRCUIT_KIND_LABEL[c.kind]}) on ${b?.name ?? '?'} way ${c.way} ${c.phase}`]
  out.push(`Device: ${deviceShort(c.ocpd)}, ${c.ocpd.ka || '?'} kA${c.rcd ? `, RCD type ${c.rcdType} ${c.rcdIdn} mA` : ''}${c.afdd ? ', AFDD' : ''}. Cable: ${c.csa}/${c.cpc} mm² ${c.cable}, method ${c.method}, ${c.ambient} °C, grouped ${c.grouped}${c.insulationMm ? `, ${c.insulationMm} mm in insulation` : ''}${c.lengthOverride ? `, length typed in ${c.lengthOverride} m` : ''}`)
  if (r) {
    out.push(`Sums: Ib ${m(r.Ib)} A, In ${r.In} A, Iz ${r.Iz === undefined ? '?' : m(r.Iz)} A; length ${m(r.designLength)} m (${r.lengthSource}${r.loose ? ', drawing not to scale' : ''}); volt drop ${r.vdPct === undefined ? '?' : r.vdPct.toFixed(2)}% of ${r.vdLimit}% allowed; expected R1+R2 ${ohm(r.r1r2)} Ω, Zs ${ohm(r.zsExpected)} Ω; Zs at working temperature ${ohm(r.zsDesign)} Ω, maximum ${ohm(r.zsMax)} Ω (${ohm(r.zsMaxMeasured)} Ω when measured cold); result ${r.status}`)
    if (r.ring) out.push(`Ring: ${m(r.ring.loop)} m round, r1 ${ohm(r.ring.r1)} rn ${ohm(r.ring.rn)} r2 ${ohm(r.ring.r2)}, crossed L-N ${ohm(r.ring.crossLN)} L-E ${ohm(r.ring.crossLE)}`)
    for (const i of r.issues) out.push(`${i.level === 'fail' ? 'NOT MET' : i.level === 'warn' ? 'Look at' : 'Note'}: ${i.text}${i.reg ? ` (${i.reg})` : ''}`)
  }
  const t = Object.entries(c.test).filter(([k, x]) => x !== undefined && x !== '' && k !== 'expected' && k !== 'marks')
  out.push(t.length ? `Read on test: ${t.map(([k, x]) => `${k} ${String(x)}${c.test.expected?.includes(k as never) ? ' (expected, not measured)' : ''}`).join(', ')}` : 'Nothing read on test yet')
  if (c.notes) out.push(`Notes: ${c.notes}`)
  const on = p.points.filter((x) => x.circuitId === c.id)
  out.push(`On it: ${on.map((x) => `${ref('item', x.id)} ${kindName(x.kind)} in ${roomNameAt(levelIn(p, x.buildingId, x.levelId), x) ?? 'the grounds'}`).join('; ') || 'nothing'}`)
  return out.join('\n')
}

export const describeElectrics = (p: Project): string => {
  const loose = loosePoints(p)
  const ref = refsOf(p)
  const found = checks(p)
  return [...boardLines(p, true), ...(found.length ? ['DESIGN CHECKS, all that they find:', ...found.map((x) => `  ${x}`)] : p.circuits.length ? ['DESIGN CHECKS: all met, on every circuit.'] : []), ...(loose.length ? [`NOT WIRED: ${loose.map((x) => `${ref('item', x.id)} ${kindName(x.kind)} in ${roomNameAt(levelIn(p, x.buildingId, x.levelId), x) ?? 'the grounds'}`).join('; ')}`] : [])].join('\n') || 'There are no boards or circuits on this job yet.'
}

export function describeNotes(p: Project): string {
  const ref = refsOf(p)
  const all = allNotes(p)
  if (!all.length) return 'There are no notes or observations on this job.'
  return all
    .slice(0, 200)
    .map((n) => {
      const obs = p.observations.some((o) => o.id === n.id)
      const [title, where] = [n.text, n.where].map((x) => (x ?? '').trim())
      return `${ref(obs ? 'observation' : 'note', n.id)} ${n.code ? `${n.code} ` : ''}${n.done ? '(done) ' : ''}${title}${where ? `, ${where}` : ''}`
    })
    .join('\n')
}

/** How far the job has got, stage by stage, and the last few days of its log. */
export function describeProgress(p: Project): string {
  const pr = p.progress
  if (!pr) return 'No progress is being kept on this job yet: that is started on its Progress page.'
  const days = daysSorted(pr)
  return [
    `${Math.round(overall(pr))}% done`,
    ...groups(p).flatMap((g) => [`${g.label}:`, ...g.stages.map((s) => `  ${s.name} ${Math.round(s.done)}%`)]),
    ...(days.length ? ['Last days:', ...days.slice(-6).map((d) => `  ${d.date} ${d.engineer || ''} ${d.hours} h${d.notes ? `: ${d.notes}` : ''}`)] : []),
  ].join('\n')
}

export function describeRegister(p: Project): string {
  const ref = refsOf(p)
  if (!p.assets.length) return 'There is nothing on the register of this job.'
  return p.assets.map((a) => `${ref('asset', a.id)} ${a.tag} ${a.name} (${typeName(a)}) in ${roomNameAt(levelIn(p, a.buildingId, a.levelId), a) ?? 'the grounds'}, ${a.condition}${[a.make, a.model, a.serial].filter(Boolean).length ? `, ${[a.make, a.model, a.serial].filter(Boolean).join(' ')}` : ''}${a.nextDue ? `, next due ${a.nextDue}` : ''}`).join('\n')
}

export function describeMaterials(p: Project): string {
  const rows = takeOff(p)
  return rows.length ? rows.map((r) => `${r.label}: ${Math.round(r.qty * 100) / 100}${r.group === 'cable' ? ' m' : ''}`).join('\n') : 'Nothing electrical is drawn yet, so there is nothing to count.'
}
