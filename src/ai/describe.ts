// A job in words, for the AI to work from: what is built and where, what is on the walls, the circuits with their sums,
// and the papers that go with it. In as few words as will do, as every one of them is paid for, and a part at a time.
// Who the job is for is left out unless it is a certificate or a quote that is being read, which have it on them.

import { deviceShort } from '../elec/bs7671'
import { boardDemand, calcAll } from '../elec/calc'
import type { Fault, Lots } from '../elec/faults'
import { bbox, dist, stairCount, stairLayout, stairRise, v } from '../geom/geom'
import { floorArea } from '../geom/regions'
import { roomForItem, roomNameAt } from '../geom/geom'
import { familyOf, loosePoints } from '../model/auto'
import { fabricOf } from '../model/fabric'
import { CIRCUIT_KIND_LABEL, ROOM_TYPE, kindName } from '../model/catalog'
import { byRoom, equipmentOf, furnitureOf, typeName } from '../model/assets'
import { GROUND_KIND } from '../model/ground'
import { groupsOfSwitch, worked } from '../model/lighting'
import { takeOff } from '../model/materials'
import { allNotes } from '../model/notes'
import { circuitRef, plural } from '../model/ops'
import { explainName, isDone, stepsOf } from '../model/explain'
import { invoiceStep, paperId, papersOf, quoteStep } from '../model/papers'
import { money, priceUp, tradeOf } from '../model/quote'
import { toTest } from '../model/patround'
import { daysSorted, groups, overall } from '../model/progress'
import { litCalled, litOf } from '../model/scenes'
import { ROAD_KIND, realBuildings } from '../model/site'
import { saidOf } from '../model/supply'
import type { About, Asset, Building, Circuit, Explain, ExplainStep, Level, Lit, Project, Room, Settings, Vec2 } from '../model/types'
import { called, certShort } from '../certs/names'
import { boxOf } from './build'
import { lookOf } from './doors'
import { madeIn, outsideIn, roomIn } from './finishes'
import { heightSaid } from './outside'
import { madeOf } from './readymade'
import { refsOf, TARGET, type RefKind } from './refs'
import { isThing, thingsLine } from './things'
import { goesTo, sideOfRoom, wallsOf, whatIsOn } from './where'
import { LEVEL, dealtWith, isWrong, lotsOn, whoLooked, wrongLines } from './wrong'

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
  out.push(`BUILD "${p.name}": ${what}, ${p.premises}${p.away?.loose ? ', drawing NOT to scale' : ''}${readOnly ? ', can be looked at but not changed here' : ''}`)
  if (p.example) out.push('This is one of the app’s own examples: everybody on it, and every reading, sum and date, is made up. Nothing on it is really owed or due.')
  const sup = p.supply
  const sure = (k: Parameters<typeof saidOf>[1]) => (saidOf(sup, k) ? '' : ' (assumed)')
  out.push(`Supply: ${sup.earthing}${sure('earthing')}, ${sup.phases === 3 ? 'three' : 'single'}-phase ${sup.u0} V, Ze ${ohm(sup.ze)} Ω${sure('ze')}, Ipf ${sup.pfc} kA${sure('pfc')}, main fuse ${sup.fuseRating} A${sure('fuse')}`)
  for (const b of realBuildings(p)) {
    out.push(`BUILDING ${ref('building', b.id)} ${b.name} at ${at(b.origin)}${b.rotation ? ` turned ${m(b.rotation)}°` : ''}${outsideIn(p, b)}, ${b.roof ? `${b.roof.kind} roof${b.roof.kind === 'flat' ? '' : ` ${m(b.roof.pitch)}°`}${madeIn(p, b.roof.cover)}` : 'no roof'}`)
    for (const l of [...b.levels].sort((x, y) => x.elevation - y.elevation)) out.push(`  FLOOR ${ref('floor', l.id)} ${l.name}: ${l.rooms.map((r) => r.name).join(', ') || 'empty'} (${plural(p.points.filter((x) => x.levelId === l.id).length, 'item')})`)
  }
  if (p.ground?.length || p.roads?.length) out.push(`OUTSIDE: ${[...(p.ground ?? []).map((g) => g.name || GROUND_KIND[g.kind].label), ...(p.roads ?? []).map((r) => r.name || ROAD_KIND[r.kind].label)].join(', ')}`)
  out.push(...boardLines(p))
  const loose = loosePoints(p)
  // what is still to be done to it is not for a customer to hear of
  if (loose.length && !p.shared) out.push(`NOT WIRED: ${plural(loose.length, 'item')}`)
  if (equipmentOf(p).length) out.push(`REGISTER: ${plural(equipmentOf(p).length, 'asset')}`)
  if (furnitureOf(p).length) out.push(`FURNITURE: ${plural(furnitureOf(p).length, 'piece')}`)
  const notes = allNotes(p).filter((n) => !n.done)
  if (notes.length) out.push(`NOTES AND OBSERVATIONS still open: ${notes.length}`)
  out.push(...jobsToDo(p, 12))
  const wrong = lotsOn(p, s).on.filter(isWrong)
  if (wrong.length) out.push(`LOOKS WRONG: ${[wrong.filter((f) => f.level === 'fail').length, wrong.filter((f) => f.level !== 'fail').length].flatMap((n, i) => (n ? `${n} to ${i ? 'check' : 'put right'}` : [])).join(', ')}`)
  for (const c of p.certificates) out.push(`CERTIFICATE ${ref('certificate', c.id)} ${certShort(c)} ${called(c)}, ${c.status}${c.issued ? ` ${c.issued.slice(0, 10)}` : ''}`)
  for (const q of papersOf(p)) {
    const sum = priceUp(p, q, tradeOf(s).prices)
    out.push(`${q.direct ? 'INVOICE' : 'QUOTE'} ${ref('quote', paperId(q))} ${q.direct ? q.invoice?.number : q.number}${q.title ? ` ${q.title}` : ''}, ${money(sum.total)}, ${q.direct ? invoiceStep(q, sum.total) : quoteStep(q)}${q.invoice && !q.direct ? `, invoice ${q.invoice.number} ${invoiceStep(q, sum.total)}` : ''}`)
  }
  if (p.progress) out.push(`PROGRESS: ${Math.round(overall(p.progress))}% done`)
  if (p.booked) out.push(`BOOKED IN for ${p.booked.day}`)
  return out.join('\n')
}

/** What there is to say of the wiring: the design checks, the readings, the boards, the cables and the supply. */
const ofWiring = (f: Fault) => (f.group === 'design' || f.group === 'test' || f.group === 'wiring') && !f.cert

/** A check that is not met, by what has been done about it: written up, or said to be fine, it is still not met. */
const NOT_MET: [keyof Lots, string][] = [['on', ''], ['written', ' that somebody has written up'], ['checked', ' that somebody has said is fine'], ['away', ' that somebody has put away']]

/**
 * `full`: with what each circuit comes to in the design checks, so that none of them has to be asked about by itself. A customer has what
 * there is, and none of that: a figure beside its limit says by itself whether it is met, and it is put into words for whoever asks.
 */
function boardLines(p: Project, full = false): string[] {
  const ref = refsOf(p)
  const res = calcAll(p)
  const lots = lotsOn(p)
  return p.boards.flatMap((b) => {
    const l = levelIn(p, b.buildingId, b.levelId)
    const mine = p.circuits.filter((c) => c.boardId === b.id).sort((x, y) => x.way - y.way || x.phase.localeCompare(y.phase))
    const from = b.fedBy === 'origin' ? '' : `, fed by ${p.circuits.find((c) => c.id === b.fedBy)?.name ?? '?'}`
    return [
      `BOARD ${ref('board', b.id)} ${b.name} in ${roomNameAt(l, b) ?? 'the grounds'}: ${b.phases === 3 ? 'three-phase, ' : ''}${b.ways} ways, main ${b.mainType} ${b.mainRating} A${b.spd ? ', SPD' : ''}${from}${b.kind === 'meter' || p.shared ? '' : `, about ${Math.round(boardDemand(p, b.id).diversified)} A after diversity`}`,
      ...mine.map((c) => {
        const r = res.get(c.id)
        const its = (list: readonly Fault[]) => list.filter((f) => f.level === 'fail' && f.circuitId === c.id && ofWiring(f)).length
        const not = NOT_MET.flatMap(([lot, how]) => (its(lots[lot]) ? [`${plural(its(lots[lot]), 'check')} not met${how}`] : []))
        return `  ${ref('circuit', c.id)} way ${c.way}${c.phase === 'L1' && b.phases === 1 ? '' : c.phase} ${c.name}: ${deviceShort(c.ocpd)}${c.rcd ? ` RCD ${c.rcdIdn} mA` : ''}, ${c.csa}/${c.cpc} mm², ${whatIsOn(p, c)}, ${r && r.lengthSource !== 'none' ? `${m(r.designLength)} m` : 'no length'}${full && !p.shared && r && r.lengthSource !== 'none' ? `, volt drop ${r.vdPct === undefined ? '?' : r.vdPct.toFixed(1)}% of ${r.vdLimit}%, Zs ${ohm(r.zsDesign)} of ${ohm(r.zsMax)} Ω` : ''}${p.shared ? '' : not.length ? `, ${not.join(', ')}` : full && r ? ', checks met' : ''}`
      }),
    ]
  })
}

const levelIn = (p: Project, b: string, l: string) => p.buildings.find((x) => x.id === b)?.levels.find((x) => x.id === l)

/** One floor, with everything on it and where it is. */
export function describeFloor(p: Project, b: Building, l: Level): string {
  const ref = refsOf(p)
  const out = [`${l.name.toUpperCase()} (${ref('floor', l.id)}) of ${b.name}, ceiling ${m(l.height)} m${l.elevation ? `, its floor ${m(l.elevation)} m over the ground` : ''}. Metres on the plan, x to the right, y DOWN the page.`]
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
    return `${ref('item', x.id)} ${kindName(x.kind)}${x.label && x.label !== kindName(x.kind) ? ` "${x.label}"` : ''} ${at(x)} h ${m(x.h)}${c ? ` on ${circuitRef(p, c)} ${c.name}` : unwired(p, x.kind)}${works}${x.notes ? ` (${x.notes})` : ''}`
  }
  // what holds the place up, or is a part of its walls, by how big it is and what it is finished in
  const parts = (list: typeof assets) => list.map((a) => partSaid(p, a, ref('asset', a.id)))
  const standing = (list: typeof assets) => (list.length ? [`FURNITURE AND APPLIANCES ${thingsLine(list, (id) => ref('asset', id))}`] : [])
  const here = (id: string | undefined) => [
    ...boards.filter((x) => inRoom(x) === id).map((x) => `${ref('board', x.id)} BOARD ${x.name} ${at(x)}`),
    ...points.filter((x) => inRoom(x) === id).map(item),
    ...assets.filter((x) => !isThing(x) && !fabricOf(x) && inRoom(x) === id).map((x) => `${ref('asset', x.id)} ASSET ${x.name} (${typeName(x)}) ${at(x)}`),
    ...parts(assets.filter((x) => fabricOf(x) && inRoom(x) === id)),
    ...standing(assets.filter((x) => isThing(x) && !fabricOf(x) && inRoom(x) === id)),
  ]
  for (const r of l.rooms) {
    out.push(`ROOM ${ref('room', r.id)} ${r.name} (${r.open ? 'open space' : r.source === 'zone' ? 'area, no walls' : ROOM_TYPE[r.type].label}${madeOf(l, r) && `, ${madeOf(l, r)}`}) ${shape(r)} ${m(floorArea(l, r))} m²${roomIn(p, r)}${r.notes ? ` (${r.notes})` : ''}`)
    out.push(...here(r.id).map((x) => `  ${x}`))
  }
  const stray = here(undefined)
  if (stray.length) out.push('OUTSIDE THE ROOMS', ...stray.map((x) => `  ${x}`))
  for (const o of l.openings) {
    const by = l.rooms.filter((r) => !r.open && r.source !== 'zone').flatMap((r) => wallsOf(r).filter((f) => Math.abs((o.x - f.a.x) * f.n.x + (o.y - f.a.y) * f.n.y) < 0.12 && (o.x - f.a.x) * f.d.x + (o.y - f.a.y) * f.d.y > 0 && (o.x - f.a.x) * f.d.x + (o.y - f.a.y) * f.d.y < f.L).map((f) => ({ r, f })))
    const where = by.length > 1 ? `between ${by[0].r.name} and ${by[1].r.name}` : by.length ? `in the ${sideOfRoom(by[0].f)} outside wall of ${by[0].r.name}` : 'in a wall'
    out.push(`${o.kind === 'gap' ? 'OPENING' : o.kind.toUpperCase()} ${ref('opening', o.id)} ${where} at ${at(o)}, ${m(o.width)} × ${m(o.height)}${o.sill ? ` sill ${m(o.sill)}` : ''}${lookOf(o)}`)
  }
  for (const s of l.stairs) {
    const lay = stairLayout(s, stairCount(s, stairRise(b, l, s)))
    out.push(`STAIRS ${ref('stairs', s.id)} ${s.name} from ${at(s)} up to ${at(lay.head)}, ${m(s.width)} m wide, taking up ${boxOf({ poly: lay.outline })}`)
  }
  for (const w of l.roofWindows ?? []) out.push(`${w.kind === 'dormer' ? 'DORMER' : 'ROOF WINDOW'} ${ref('roofwindow', w.id)} at ${at(w)}, ${m(w.width)} × ${m(w.height)}`)
  for (const w of l.walls) if (dist(w.a, w.b) > 0.05) out.push(`WALL ${ref('wall', w.id)} ${at(w.a)} to ${at(w.b)}${w.clad ? `, outside${madeIn(p, w.clad)}` : ''}`)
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
  for (const g of p.ground ?? []) out.push(`${ref('ground', g.id)} ${g.name || GROUND_KIND[g.kind].label} (${g.kind}${g.road ? `, laid as a ${g.road}` : ''})${heightSaid(g)}${madeIn(p, g.look)} ${g.pts.map(at).join(' ')}${g.notes ? ` (${g.notes})` : ''}`)
  for (const r of p.roads ?? []) out.push(`${ref('road', r.id)} ${r.name || ROAD_KIND[r.kind].label} (${r.kind})${r.kind === 'parking' ? '' : ` ${m(r.width)} m wide`}, lying on the ground${madeIn(p, r.look)} ${r.pts.map(at).join(' ')}${r.notes ? ` (${r.notes})` : ''}`)
  const yard = p.buildings.find((b) => b.grounds)
  for (const x of p.points.filter((q) => q.buildingId === yard?.id)) out.push(`${ref('item', x.id)} ${kindName(x.kind)}${x.label ? ` "${x.label}"` : ''} ${at(x)}${x.circuitId ? ` on ${p.circuits.find((c) => c.id === x.circuitId)?.name}` : unwired(p, x.kind)}`)
  const stood = p.assets.filter((q) => q.buildingId === yard?.id && !q.pointId && !q.boardId)
  for (const x of stood.filter((q) => fabricOf(q))) out.push(partSaid(p, x, ref('asset', x.id)))
  for (const x of stood.filter((q) => !isThing(q) && !fabricOf(q))) out.push(`${ref('asset', x.id)} ASSET ${x.name} (${typeName(x)}) ${at(x)}`)
  const loose = stood.filter((q) => isThing(q) && !fabricOf(q))
  if (loose.length) out.push(`FURNITURE AND APPLIANCES ${thingsLine(loose, (id) => ref('asset', id))}`)
  return out.join('\n')
}

/** A pillar, a beam or a section of a wall: how big it is, and what it is finished in. */
const partSaid = (p: Project, a: Asset, ref: string) => `${ref} PART OF THE BUILDING ${a.name} ${at(a)}, ${m(a.w)} × ${m(a.d)} × ${m(a.ht)} high${a.h > 0.005 ? `, from ${m(a.h)} up` : ''}${a.frame ? `, a border ${m(a.frame)} wide` : ''}${madeIn(p, a.faced)}${a.notes ? ` (${a.notes})` : ''}`

/** What is said of an item with no circuit: a television point or an earth rod is drawn and counted, and goes on none. */
const unwired = (p: Project, kind: string) => (!familyOf(kind) ? ' (goes on no circuit)' : p.shared ? '' : ' NOT WIRED')

/** One circuit in full: what it is, what the sums make of it, what has been read on it, and what is on it. */
export function describeCircuit(p: Project, c: Circuit): string {
  const ref = refsOf(p)
  const r = calcAll(p).get(c.id)
  const b = p.boards.find((x) => x.id === c.boardId)
  const lots = lotsOn(p)
  const out = [`CIRCUIT ${ref('circuit', c.id)} ${circuitRef(p, c)} ${c.name} (${CIRCUIT_KIND_LABEL[c.kind]}) on ${b?.name ?? '?'} way ${c.way} ${c.phase}`]
  out.push(`Device: ${deviceShort(c.ocpd)}, ${c.ocpd.ka || '?'} kA${c.rcd ? `, RCD type ${c.rcdType} ${c.rcdIdn} mA` : ''}${c.afdd ? ', AFDD' : ''}. Cable: ${c.csa}/${c.cpc} mm² ${c.cable}, method ${c.method}, ${c.ambient} °C, grouped ${c.grouped}${c.insulationMm ? `, ${c.insulationMm} mm in insulation` : ''}${c.lengthOverride ? `, length typed in ${c.lengthOverride} m` : ''}`)
  if (r && !p.shared) {
    out.push(`Sums: Ib ${m(r.Ib)} A, In ${r.In} A, Iz ${r.Iz === undefined ? '?' : m(r.Iz)} A; length ${m(r.designLength)} m (${r.lengthSource}${r.loose ? ', drawing not to scale' : ''}); volt drop ${r.vdPct === undefined ? '?' : r.vdPct.toFixed(2)}% of ${r.vdLimit}% allowed; expected R1+R2 ${ohm(r.r1r2)} Ω, Zs ${ohm(r.zsExpected)} Ω; Zs at working temperature ${ohm(r.zsDesign)} Ω, maximum ${ohm(r.zsMax)} Ω (${ohm(r.zsMaxMeasured)} Ω when measured cold); result ${r.status}`)
    if (r.ring) out.push(`Ring: ${m(r.ring.loop)} m round, r1 ${ohm(r.ring.r1)} rn ${ohm(r.ring.rn)} r2 ${ohm(r.ring.r2)}, crossed L-N ${ohm(r.ring.crossLN)} L-E ${ohm(r.ring.crossLE)}`)
  }
  const its = (list: readonly Fault[]) => list.filter((f) => f.circuitId === c.id && ofWiring(f))
  const words = (f: Fault) => `${f.text}${f.reg ? ` (${f.reg})` : ''}${whoLooked(f, lots.on.includes(f))}`
  for (const f of its(lots.on)) out.push(`${LEVEL[f.level]}: ${words(f)}`)
  for (const f of its(lots.checked)) out.push(`Checked, and fine as it is: ${words(f)}`)
  for (const f of its(lots.written)) out.push(`Written up as ${ref(f.written!.t === 'obs' ? 'observation' : 'note', f.written!.id)}: ${words(f)}`)
  for (const f of its(lots.away)) out.push(`Put away on Notes, and still so: ${words(f)}`)
  const t = Object.entries(c.test).filter(([k, x]) => x !== undefined && x !== '' && k !== 'expected' && k !== 'marks')
  out.push(t.length ? `Read on test: ${t.map(([k, x]) => `${k} ${String(x)}${c.test.expected?.includes(k as never) ? ' (expected, not measured)' : ''}`).join(', ')}` : 'Nothing read on test yet')
  if (c.notes) out.push(`Notes: ${c.notes}`)
  const on = p.points.filter((x) => x.circuitId === c.id)
  out.push(`On it: ${[...goesTo(p, c).map((x) => `the board ${x.name} (${ref('board', x.id)}), with all that is on that`), ...on.map((x) => `${ref('item', x.id)} ${kindName(x.kind)} in ${roomNameAt(levelIn(p, x.buildingId, x.levelId), x) ?? 'the grounds'}`)].join('; ') || 'nothing'}`)
  return out.join('\n')
}

export const describeElectrics = (p: Project): string => {
  const loose = loosePoints(p)
  const ref = refsOf(p)
  const lots = lotsOn(p)
  const of = (list: readonly Fault[]) => list.filter((f) => isWrong(f) && ofWiring(f))
  const part = (title: string, list: readonly Fault[]) => (list.length ? [title, ...wrongLines(p, list, { open: list === found }).map((x) => `  ${x}`)] : [])
  const found = of(lots.on)
  const says = [
    ...(p.circuits.length && !found.length && !of(dealtWith(lots)).length ? ['Every design check is met, and no reading looks wrong.'] : []),
    ...part('LOOKS WRONG, the worst first:', found),
    ...part('WRITTEN UP, and still so:', of(lots.written)),
    ...part('SAID TO BE RIGHT AS IT IS, by those who looked:', of(lots.checked)),
    ...part('PUT AWAY ON NOTES by somebody, and still so:', of(lots.away)),
  ]
  return [...boardLines(p, true), ...(p.shared ? [] : says), ...(loose.length && !p.shared ? [`NOT WIRED: ${loose.map((x) => `${ref('item', x.id)} ${kindName(x.kind)} in ${roomNameAt(levelIn(p, x.buildingId, x.levelId), x) ?? 'the grounds'}`).join('; ')}`] : [])].join('\n') || 'There are no boards or circuits on this build yet.'
}

const MOST_NOTES = 200
/** What has been written down, and what looks out of place on the job and its certificates: what the Notes page has. */
export function describeNotes(p: Project, s?: Settings): string {
  const ref = refsOf(p)
  // what is still to be dealt with comes first, and there is an end to how many are sent at once
  const all = allNotes(p).sort((a, b) => Number(!!a.done) - Number(!!b.done))
  const { on, checked, away } = lotsOn(p, s)
  const part = (title: string, list: readonly Fault[], open = true) => (list.length ? [title, ...wrongLines(p, list, { open, most: Infinity }).map((x) => `  ${x}`)] : [])
  const out = [
    ...(all.length > MOST_NOTES ? [`${all.length} notes and observations, ${all.filter((n) => !n.done).length} of them still open. These are ${MOST_NOTES}, the open ones first: find { words } looks through the rest.`] : []),
    ...all.slice(0, MOST_NOTES).map((n) => {
      const obs = p.observations.some((o) => o.id === n.id)
      const [title, where] = [n.text, n.where].map((x) => (x ?? '').trim())
      return `${ref(obs ? 'observation' : 'note', n.id)} ${n.code ? `${n.code} ` : ''}${n.done ? '(done) ' : ''}${title}${where ? `, ${where}` : ''}`
    }),
    ...part('LOOKS WRONG, the worst first:', on.filter(isWrong)),
    ...part('GOOD TO KNOW:', on.filter((f) => f.level === 'info' && f.group !== 'observation')),
    ...part('SAID TO BE RIGHT AS IT IS, by those who looked:', checked, false),
    ...part('PUT AWAY by somebody, and still so:', away.filter(isWrong), false),
  ]
  return out.join('\n') || (p.shared ? 'There are no notes or observations on this build.' : 'There are no notes or observations on this build, and nothing on it looks wrong.')
}

// ───────────────────────── the jobs on it ─────────────────────────

const REF = new Map(Object.entries(TARGET).map(([kind, t]) => [t as About['t'], kind as RefKind]))

/** A job in a line: what it is called, how long it is, and who is to do it by when. On a customer's copy, whose it is. */
export function jobLine(p: Project, e: Explain): string {
  const done = e.steps.filter((s) => s.done).length
  return [
    `${refsOf(p)('job', e.id)} "${explainName(e)}", ${stepsOf(e)}`,
    isDone(e) ? `done${e.closed ? ` ${e.closed}` : ''}` : done ? `${done} of them done` : '',
    p.shared ? (!e.own ? 'from their electrician' : e.sent ? 'their own, sent' : 'their own, NOT sent yet') : e.ask ? 'asked for by the customer' : '',
    e.who ? `for ${e.who}` : '',
    e.due ? `wanted by ${e.due}` : '',
    e.urgent ? 'urgent' : '',
    e.folder ? `in the folder "${e.folder}"` : '',
    e.client ? 'the client sees it on their copy' : '',
  ]
    .filter(Boolean)
    .join(', ')
}

/** The jobs that there is still something to do of, a line each, and how many there are besides. */
function jobsToDo(p: Project, most: number): string[] {
  const all = p.explains ?? []
  const open = all.filter((e) => !isDone(e)).sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent))
  const more = [open.length > most ? `${open.length - most} more to do` : '', all.length > open.length ? `${all.length - open.length} done` : ''].filter(Boolean)
  return [...open.slice(0, most).map((e) => `JOB ${jobLine(p, e)}`), ...(more.length ? [`${open.length ? 'AND ' : ''}JOBS: ${more.join(', ')}`] : [])]
}

/** What is lit up in a scene, by what it goes by. */
function litLine(p: Project, ref: ReturnType<typeof refsOf>, x: Lit): string {
  const by = (on: About) => ref(REF.get(on.t) ?? 'item', on.id)
  if (x.t === 'leg') return `the cable ${ref(x.a.t === 'b' ? 'board' : 'item', x.a.id)} to ${ref(x.b.t === 'b' ? 'board' : 'item', x.b.id)}, ${litCalled(p, x)}`
  if (x.t === 'reading') return `the reading ${x.say} at ${by(x.on)}`
  if (x.t === 'thing') return `${litCalled(p, x)}${REF.has(x.on.t) ? ` ${by(x.on)}` : ''}`
  const room = roomNameAt(levelIn(p, x.at.buildingId, x.at.levelId), x.at)
  return `the place ${litCalled(p, x)}, at ${at(x.at)}${x.at.h === undefined ? '' : ` ${m(x.at.h)} m up`}${room ? ` in ${room}` : ''}`
}
const SEEN_IN: Record<ExplainStep['view'], string> = { plan: 'the plan', wall: 'one wall', '3d': '3D', walk: 'on foot', photo: 'a photo' }

/** All of one job, scene by scene, for whoever is to change it or to say what there is to do. */
export function describeOne(p: Project, e: Explain): string {
  const ref = refsOf(p)
  return [
    `JOB ${jobLine(p, e)}${e.by ? `. Made by ${e.by}` : ''}, ${e.created.slice(0, 10)}`,
    ...(e.say?.trim() ? [`Else to know: ${e.say.trim()}`] : []),
    ...e.steps.flatMap((s, i) => {
      const lit = litOf(s)
      const l = s.from?.levelId ? levelIn(p, s.from.buildingId ?? '', s.from.levelId) : undefined
      const photos = s.photos?.length ?? 0
      return [
        `SCENE ${i + 1}: ${SEEN_IN[s.view]}${l ? `, ${l.name}` : ''}${s.alone ? ', with the rest left out of sight' : ''}${photos ? `, ${plural(photos, 'photo')} with it` : ''}${s.done ? `, done ${s.done}` : ''}`,
        ...lit.map((x) => `  ${litLine(p, ref, x)}`),
        ...(lit.length || !s.name ? [] : [`  ${s.name}`]),
        ...(s.words.trim() ? [`  "${s.words.trim()}"`] : ['  with no words yet']),
      ]
    }),
  ].join('\n')
}

/** Every job on the build in a line, those still to be done first. */
export function describeJobs(p: Project): string {
  const all = p.explains ?? []
  if (!all.length) return p.shared ? 'There are no jobs on this build: nothing that they have shown, and nothing that they have been shown.' : 'There are no jobs on this build yet.'
  return [...jobsToDo(p, 200), ...all.filter(isDone).slice(0, 60).map((e) => `  ${jobLine(p, e)}`)].join('\n')
}

/** How far the job has got, stage by stage, and the last few days of its log. */
export function describeProgress(p: Project): string {
  const pr = p.progress
  if (!pr) return 'No progress is being kept on this build yet: that is started on its Progress page.'
  const days = daysSorted(pr)
  return [
    `${Math.round(overall(pr))}% done`,
    ...groups(p).flatMap((g) => [`${g.label}:`, ...g.stages.map((s) => `  ${s.name} ${Math.round(s.done)}%`)]),
    ...(days.length ? ['Last days:', ...days.slice(-6).map((d) => `  ${d.date} ${d.engineer || ''} ${d.hours} h${d.notes ? `: ${d.notes}` : ''}`)] : []),
  ].join('\n')
}

/** The equipment, one by one, and the furniture by room in a line for each: that has its numbers, and nothing to look after. */
export function describeRegister(p: Project): string {
  const ref = refsOf(p)
  const [real, plain] = [equipmentOf(p), furnitureOf(p)]
  if (!p.assets.length) return 'There is nothing on the register of this build.'
  return [
    ...(real.length ? [] : ['There is no equipment on the register of this build.']),
    ...real.map((a) => `${ref('asset', a.id)} ${a.tag} ${a.name} (${typeName(a)}) in ${roomNameAt(levelIn(p, a.buildingId, a.levelId), a) ?? 'the grounds'}, ${a.condition}${[a.make, a.model, a.serial].filter(Boolean).length ? `, ${[a.make, a.model, a.serial].filter(Boolean).join(' ')}` : ''}${toTest(a) ? (a.pat[0] ? `, PAT ${a.pat[0].result} ${a.pat[0].date}` : ', never PAT tested') : ''}${a.nextDue ? `, next due ${a.nextDue}` : ''}`),
    ...(plain.length ? [`FURNITURE, which has numbers and is not looked after or tested: ${plural(plain.length, 'piece')}`, ...byRoom(p, plain).map((x) => `  ${x.room}${x.where ? `, ${x.where}` : ''}: ${thingsLine(x.items, (id) => ref('asset', id))}`)] : []),
  ].join('\n')
}

export function describeMaterials(p: Project): string {
  const rows = takeOff(p)
  return rows.length ? rows.map((r) => `${r.label}: ${Math.round(r.qty * 100) / 100}${r.group === 'cable' ? ' m' : ''}`).join('\n') : 'Nothing electrical is drawn yet, so there is nothing to count.'
}
