// Small changes to what is on a job already: something moved, turned into something else, given a name or a figure, wired to
// another circuit, or taken out. Each names what it changes by its reference (see refs.ts).

import { CABLE_TYPE, REF_METHOD, SIZES, setDevice } from '../elec/bs7671'
import { putReading } from '../elec/readings'
import { bbox, shapeTurns, stairCount, stairRise, v } from '../geom/geom'
import { defaultRoof, overhangAsBuilt, pitchAsBuilt } from '../geom/roof'
import { setLoose } from '../model/away'
import { assignCircuit, familyOf, wireAuto, wireLoose } from '../model/auto'
import { findRoofWindow, placeInSlope } from '../model/attic'
import { kindName, pointKind } from '../model/catalog'
import { fabricOf } from '../model/fabric'
import { removeGround } from '../model/ground'
import { onRegister } from '../model/library'
import { canSwitch, isSwitch, relay } from '../model/lighting'
import { editNote, removeNote, setDone, shiftItem } from '../model/notes'
import { fitOpening } from '../model/openings'
import { STYLE } from '../model/openstyles'
import { closeRing, feedBoard, findOpening, findRoom, findStair, findWall, inWords, isRingClosed, joinRingGap, moveCircuit, removeBoard, removeBuilding, removeCable, removeCircuit, removeLevel, removePoint, removeRoom, removeWall, roomContents, seatStair, setBoardPhases, setCable } from '../model/ops'
import { swapKind } from '../model/place'
import { restyle, retype } from '../model/setin'
import { setPremises } from '../model/site'
import { setStoreyHeight, turnBuilding } from '../model/storeys'
import { say } from '../model/supply'
import type { Asset, Board, Building, CableTypeId, Circuit, CircuitTest, Earthing, Level, OcpdType, Placed, Point, Project, ReadingKey, RefMethod, Supply, SupplyBox } from '../model/types'
import { asNow, Boxes, obj, type Told, yes } from './boxes'
import { boxOf, buildingNamed, floorNamed, reshape } from './build'
import { archIt, archSaid, colourSaid, lookOf, openSaid, styleIn } from './doors'
import { boardBefore, circuitNamed, circuitSaid, feederNamed, isSupply, placeOf, subMain } from './electrics'
import { kindOf, num, outlineOf, placeSaid, roomTypeOf, sideOf, spotOf, text, wallsSaid } from './plan'
import { letDown, stoodOn } from '../model/stand'
import { finishTo, PARTS, roofTo, wallsTo } from './finishes'
import { glassAsked } from './glass'
import { changeOutside } from './outside'
import { changePanel, markSaid } from './panel'
import { glassTo, partTo } from './readymade'
import { changePart, partPlace } from './structure'
import { refsOf, refTo, type RefKind } from './refs'
import { gangsSaid, setWorks } from './switches'
import { alter, assetPlace, goAlong, goingAlong } from './things'
import { nameKey } from './where'

export interface Changed {
  done: string[]
  wrong: string[]
}

const OCPD: OcpdType[] = ['MCB', 'RCBO', 'MCCB', 'BS88-2', 'BS88-3', 'BS3036', 'BS1362', 'BS3871', 'BS1361']
const SUPPLY_BOX: Record<string, SupplyBox> = { earthing: 'earthing', phases: 'phases', ze: 'ze', pfc: 'pfc', fuse: 'fuse', tails: 'tailsCsa', earth: 'earthCsa', bond: 'bondCsa' }

/** `mine`: what whoever is asking has made for themselves in the library, to be put in by its name as well. */
export function applyChanges(p: Project, list: unknown, mine?: unknown): Changed {
  const out: Changed = { done: [], wrong: [] }
  const all = Array.isArray(list) ? list : obj(list) ? [list] : []
  if (!all.length) out.wrong.push('There was nothing in changes.')
  for (const one of all) {
    const x = obj(one)
    if (!x) continue
    const id = text(x.id)
    // what the details of the build went by before
    if (id === 'build' || id === 'job' || id === 'supply') {
      if (yes(x.delete)) out.wrong.push(id !== 'supply' ? 'build: it is not deleted from here, they do that themselves: open_page { page: "tidy" } opens the menu that it is on' : 'supply: it cannot be taken out')
      else changeJob(p, id === 'supply' ? id : 'build', obj(x.set) ?? {}, out)
      continue
    }
    if (id === 'unwired') {
      const r = wireLoose(p)
      out.done.push(r.wired ? `Wired ${r.wired} that had no circuit` : 'Nothing was waiting to be wired')
      continue
    }
    const ref = refTo(p, id)
    if (!ref) {
      out.wrong.push(`There is nothing on the build called "${id ?? ''}": look the reference up with read_build or find.`)
      continue
    }
    if (yes(x.delete)) {
      const said = remove(p, ref.t, ref.id, (why) => void out.wrong.push(why))
      if (said) out.done.push(said)
      continue
    }
    changeOne(p, ref.t, ref.id, x, out, mine)
  }
  return out
}

/** In words what was taken out. Nothing where it was not: `no` has why. */
function remove(p: Project, t: RefKind, id: string, no: (why: string) => void): string | void {
  switch (t) {
    case 'item': {
      const pt = p.points.find((x) => x.id === id)!
      removePoint(p, id)
      return `Took out ${kindName(pt.kind)}`
    }
    case 'board': {
      const b = p.boards.find((x) => x.id === id)!
      removeBoard(p, id, true)
      return `Took out ${b.name}, and its circuits`
    }
    case 'circuit': {
      const c = p.circuits.find((x) => x.id === id)!
      removeCircuit(p, id, false)
      return `Took out the circuit ${c.name}. What was on it is still there, not wired`
    }
    case 'room': {
      const { l, r } = findRoom(p, id)!
      const inIt = Object.values(roomContents(p, l.id, l, id, true)).some((x) => x.length)
      removeRoom(p, id)
      return `Took out ${r.name}${inIt ? '. What was in it is still there' : ''}`
    }
    case 'opening': {
      const f = findOpening(p, id)!
      f.l.openings = f.l.openings.filter((o) => o.id !== id)
      return `Took out a ${f.o.kind === 'gap' ? 'doorway' : f.o.kind}`
    }
    case 'stairs': {
      const f = findStair(p, id)!
      f.l.stairs = f.l.stairs.filter((s) => s.id !== id)
      return `Took out ${f.s.name}`
    }
    case 'roofwindow': {
      const f = findRoofWindow(p, id)!
      f.l.roofWindows = f.l.roofWindows?.filter((w) => w.id !== id)
      return `Took out a ${f.w.kind === 'dormer' ? 'dormer' : 'roof window'}`
    }
    case 'cable': {
      const k = p.cables.find((q) => q.id === id)!
      const c = p.circuits.find((q) => q.id === k.circuitId)
      removeCable(p, id)
      return `Took out a cable of ${c?.name ?? 'a circuit'}`
    }
    case 'wall':
      removeWall(p, id)
      return 'Took out a wall'
    case 'asset': {
      const a = p.assets.find((x) => x.id === id)!
      letDown(p, a, stoodOn(p, id))
      p.assets = p.assets.filter((x) => x.id !== id)
      return onRegister(a) ? `Took ${a.name} off the register` : `Took out ${a.name}${a.tag ? ` ${a.tag}` : ''}`
    }
    case 'ground':
      removeGround(p, id)
      return 'Took out a part of the garden'
    case 'road':
      p.roads = p.roads?.filter((r) => r.id !== id)
      return 'Took out a road or path'
    case 'note':
      removeNote(p, id)
      return 'Took out a note'
    case 'observation':
      p.observations = p.observations.filter((o) => o.id !== id)
      return 'Took out an observation'
    case 'floor': {
      const b = p.buildings.find((q) => q.levels.some((l) => l.id === id))!
      const l = b.levels.find((q) => q.id === id)!
      const n = b.levels.length
      removeLevel(p, b.id, id, true)
      return b.levels.length < n ? `Took out the ${l.name} and everything on it` : no(`The ${l.name} stays: it is the only floor there is`)
    }
    case 'building': {
      const b = p.buildings.find((q) => q.id === id)!
      const n = p.buildings.length
      removeBuilding(p, id, true)
      return p.buildings.length < n ? `Took out ${b.name} and everything in it` : no(`${b.name} stays: it is the only building there is`)
    }
    case 'job':
      return no('A job on the build is not taken out from here: jobs { do: "delete", id } does that')
    default:
      return no('Certificates, quotes and invoices are not taken out from here: they are deleted on their own pages')
  }
}

/** Where on a job a move is to. What is not said is where it is now. */
function spotIn(p: Project, now: Placed, m: Told) {
  const said = text(m.building)
  const b = said ? (buildingNamed(p, said) ?? p.buildings.find((x) => x.id === refTo(p, said, ['building'])?.id)) : p.buildings.find((x) => x.id === now.buildingId)
  if (!b) return `there is no building called "${said}"`
  const floor = text(m.floor)
  const l = floor ? (floorNamed(b, floor) ?? b.levels.find((x) => x.id === refTo(p, floor, ['floor'])?.id)) : (b.levels.find((x) => x.id === now.levelId) ?? b.levels[0])
  if (!l) return `there is no floor called "${floor}" in ${b.name}`
  const room = text(m.room)
  const byRef = room && refTo(p, room, ['room'])
  return { b, l, spot: placeSaid({ ...m, ...(byRef ? { room: l.rooms.find((r) => r.id === byRef.id)?.name } : {}) }) }
}

function changeOne(p: Project, t: RefKind, id: string, x: Told, out: Changed, mine?: unknown) {
  const set = new Boxes(obj(x.set) ?? {})
  const move = obj(x.move)
  const said: string[] = []
  const no = (why: string) => out.wrong.push(`${String(x.id)}: ${why}`)
  const before = out.wrong.length
  let name = ''
  /** The rest of what is on its panel: whatever this has no more of a say in than to put it in its box. */
  const panel = () => {
    const now = () => asNow([p.buildings, p.points, p.boards, p.circuits, p.cables, p.assets])
    const [was, n] = [set.unknown.length ? now() : '', said.length]
    if (!was) return
    changePanel(p, { t, id }, set, { said, no, mine })
    if (said.length === n && now() !== was) said.push('changed')
  }
  const told = (got: { said?: string; no?: string }) => {
    if (got.said) said.push(got.said)
    if (got.no) no(got.no)
  }
  const outsideTo = (b: Building, l: Level | undefined, k: string) => {
    if (!set.has(k)) return
    const to = wallsSaid(set.take(k))
    const got = to ? wallsTo(p, b, l, to, mine) : { said: [], no: [`${k} is a finish by its name, or one for each side of the plan: { top: "white render" }`] }
    said.push(...got.said)
    for (const why of got.no) no(why)
  }

  if (t === 'item' || t === 'board' || t === 'asset') {
    const it = (t === 'item' ? p.points : t === 'board' ? p.boards : p.assets).find((q) => q.id === id)! as Point & Board & Asset
    name = t === 'item' ? it.label || kindName(it.kind) : it.name
    if (move) {
      // the record of something wired is where that is, and goes back there by itself
      const of = t !== 'asset' ? undefined : it.pointId ? 'item' : it.boardId ? 'board' : undefined
      const to = of ? `it is the record of ${of === 'item' ? 'an item' : 'a board'} on the plan and is where that is: move the ${of}` : spotIn(p, it, move)
      if (typeof to === 'string') no(to)
      else {
        const towards = t === 'asset' ? sideOf(move.towards) : undefined
        const stays = !to.spot.room && !to.spot.at && !to.spot.wall && !to.spot.on && !move.holds && !towards && to.spot.h !== undefined
        const spot = { ...to.spot, ...(to.spot.room || to.spot.at ? {} : { room: to.l.rooms.find((r) => r.poly.length && inside(r.poly, it))?.name }) }
        // what goes along with it is not in the way of where it goes
        const [was, on] = [{ ...it }, t === 'asset' ? goingAlong(p, it) : []]
        const at = stays ? { ...it, h: to.spot.h! } : t === 'asset' && fabricOf(it) ? partPlace(p, it, to.b, to.l, { ...to.spot, ...(yes(move.inside) && { inside: true as const }), ...(move.holds ? { holds: text(move.holds) ?? 'above' } : {}) }) : t === 'asset' ? assetPlace(p, it, to.b, to.l, to.spot, towards, on) : placeOf(p, to.b, to.l, spot, t === 'item' ? it.kind : 'keypad', to.spot.h ?? it.h)
        if (typeof at === 'string') no(at === 'usual' ? 'say where in the room: a wall and how far along it, or at: [x, y]' : at)
        else {
          it.buildingId = at.buildingId
          it.levelId = at.levelId
          shiftItem(p, t === 'item' ? 'point' : t, it, { x: at.x, y: at.y })
          it.h = at.h
          it.angle = at.angle
          if (!stays) {
            // on the side of a pillar, or on it no more
            if (at.fixed) it.fixed = at.fixed
            else delete it.fixed
            if (at.proud !== undefined) it.proud = at.proud
            else delete it.proud
          }
          if (t === 'asset' && !it.lib && !stays) it.front = true
          if (t === 'asset') goAlong(p, was, it, on)
          said.push('moved')
          if (t === 'item' && it.circuitId) relay(p)
        }
      }
    }
    if (t === 'item') changeItem(p, it, set, said, no)
    if (t === 'board') changeBoard(p, it, set, said, no)
    if (t === 'asset') changeAsset(p, it, set, said, no, mine)
    if (t === 'item' && x.wire !== undefined) wire(p, it, x.wire, said, no)
    // once it is on its circuit: what it works goes by that
    if (t === 'item' && set.has('works')) works(p, it, set.take('works'), x.wire !== undefined, said, no)
  } else if (t === 'circuit') {
    const c = p.circuits.find((q) => q.id === id)!
    name = c.name
    // what kind it is comes before what is said of it besides
    panel()
    changeCircuit(p, c, set, said, no)
  } else if (t === 'room') {
    const { b, l, r } = findRoom(p, id)!
    name = r.name
    set.text('name', (n) => {
      r.name = n
      r.named = true
      said.push(`called ${n}`)
    })
    set.text('type', (n) => {
      r.type = roomTypeOf(n, r.name)
      said.push(`a ${r.type}`)
    })
    set.text('notes', (n) => {
      r.notes = n
      said.push('noted')
    })
    const poly = outlineOf(obj(x.set) ?? {}) ?? (move ? outlineOf(move) : undefined)
    if (poly) {
      for (const k of ['box', 'corners']) set.take(k)
      if (reshape(p, b, l, r, poly)) said.push(`now ${boxOf(r)}`)
      else no('it takes its shape from the walls round it: move those')
    } else if (move && spotOf(move.at)) {
      const bb = bbox(r.poly)
      const to = spotOf(move.at)!
      if (reshape(p, b, l, r, r.poly.map((q) => v(q.x + to.x - bb.minX, q.y + to.y - bb.minY)))) said.push(`moved to ${boxOf(r)}`)
      else no('it takes its place from the walls round it: move those')
    }
    if (set.has('conservatory')) {
      const to = glassAsked(set.take('conservatory'))
      const got = to === undefined ? { said: [], no: 'conservatory is what it is to be, such as { style: "edwardian", low_wall: 0.6, roof: "glass", doors: "french" }, or "none"' } : glassTo(p, b, l, r, to)
      said.push(...got.said)
      if (got.no) no(got.no)
    }
    for (const part of PARTS) if (set.has(part)) told(finishTo(p, { t: 'room', id, part }, set.take(part), mine))
  } else if (t === 'opening') {
    const { l, o } = findOpening(p, id)!
    name = o.kind === 'gap' ? 'The opening' : `The ${o.kind}`
    const was = asNow(o)
    // what it is first, and of what sort: that brings its usual size with it, and any size that was asked for goes on top of that
    const make = (s: NonNullable<ReturnType<typeof styleIn>>) => {
      if (s !== 'plain') retype(l, o, STYLE[s].of)
      restyle(l, o, s === 'plain' ? undefined : s)
    }
    // "a garage door" is a kind of door to anybody but the app
    const sort = styleIn(obj(x.set)?.kind, 'door')
    if (sort) {
      set.take('kind')
      make(sort)
    } else set.one('kind', ['door', 'window', 'gap'] as const, (k) => retype(l, o, k))
    set.text('style', (words) => {
      const [first, then] = o.kind === 'window' ? (['window', 'door'] as const) : (['door', 'window'] as const)
      const s = styleIn(words, first) ?? styleIn(words, then)
      if (s) make(s)
      else no(`there is no style of door or window called "${words}"`)
    })
    set.text('part', (words) => {
      const got = partTo(p, l, o, words, mine)
      if (got.no) no(got.no)
    })
    const tall = set.has('height')
    set.num('width', (n) => (o.width = n), 0.2, 20)
    set.num('sill', (n) => (o.sill = Math.max(0, Math.min(n, l.height - (tall ? 0.2 : o.height)))), 0, 20)
    set.num('height', (n) => (o.height = Math.min(n, l.height - o.sill)), 0.2, 20)
    if (set.has('open') && openSaid((x.set as Told).open) !== undefined && o.kind === 'door') o.open = openSaid(set.take('open'))
    const paint = set.has('colour') && (x.set as Told).colour
    if (colourSaid(paint)) o.colour = colourSaid(set.take('colour'))
    else if (/^(none|usual|plain)$/i.test(String(paint))) {
      set.take('colour')
      delete o.colour
    }
    set.num('panels', (n) => (o.panels = Math.round(n)), 1, 8)
    set.num('bars', (n) => (n ? (o.bars = Math.round(n)) : delete o.bars), 0, 6)
    if (set.has('arch') || set.has('rise')) {
      const arch = archSaid((x.set as Told).arch ?? o.arch?.as, (x.set as Told).rise)
      if (arch) {
        for (const k of ['arch', 'rise']) set.take(k)
        archIt(l, o, arch)
        if (arch.as !== 'square' && !o.arch) no('what it is in is all glass, and that cannot be arched')
      } else no('arch is round, low, pointed or none, and rise is how high the arch of it is')
    }
    set.num('out', (n) => (o.out = n), 0.1, 1.5)
    set.bool('frosted', (on) => (on ? (o.frosted = true) : delete o.frosted))
    set.bool('hung_other_side', (on) => (on ? (o.hinge = 'other') : delete o.hinge))
    set.bool('opens_other_way', (on) => (on ? (o.swing = 'other') : delete o.swing))
    const to = move && spotOf(move.at)
    if (to) Object.assign(o, { x: to.x, y: to.y })
    else if (move) no('say where with move: { at: [x, y] }')
    if (asNow(o) !== was) Object.assign(o, fitOpening(l, o))
    if (asNow(o) !== was) said.push(`${o.width.toFixed(2)} m wide at [${o.x.toFixed(2)}, ${o.y.toFixed(2)}]${lookOf(o)}`)
  } else if (t === 'stairs') {
    const { b, l, s } = findStair(p, id)!
    name = s.name
    const was = asNow(s)
    const n = () => stairCount(s, stairRise(b, l, s))
    set.num('steps', (k) => (s.steps = Math.round(k)), 2, 60)
    set.num('width', (k) => (s.width = k), 0.4, 10)
    set.num('going', (k) => (s.going = k), 0.1, 1)
    set.one('shape', ['straight', 'l-left', 'l-right', 'u-left', 'u-right'] as const, (k) => (s.turns = shapeTurns(k, n())))
    const way = move && sideOf(move.towards)
    if (way) s.angle = { top: -Math.PI / 2, bottom: Math.PI / 2, left: Math.PI, right: 0 }[way]
    const to = move && spotOf(move.at)
    if (to) Object.assign(s, { x: to.x, y: to.y })
    // it is left where it is for all that could not be made out
    if (asNow(s) !== was) seatStair(l, s, n())
    if (asNow(s) !== was) said.push(`starting at [${s.x.toFixed(2)}, ${s.y.toFixed(2)}]`)
  } else if (t === 'floor') {
    const b = p.buildings.find((q) => q.levels.some((l) => l.id === id))!
    const l = b.levels.find((q) => q.id === id)!
    name = l.name
    set.text('name', (k) => {
      l.name = k
      said.push(`called ${k}`)
    })
    set.num('height', (k) => {
      setStoreyHeight(p, b, l, k)
      said.push(`${k} m to the ceiling`)
    }, 1, 30)
    outsideTo(b, l, 'outside_walls')
  } else if (t === 'building') {
    const b = p.buildings.find((q) => q.id === id)!
    name = b.name
    const now = () => asNow([b.name, b.rotation, b.origin, b.roof])
    const was = now()
    set.text('name', (k) => (b.name = k))
    set.num('turn', (k) => turnBuilding(b, k), -360, 360)
    outsideTo(b, undefined, 'walls')
    const r = set.has('roof') ? (obj(set.take('roof')) ?? { kind: set.take('roof') }) : undefined
    if (r) {
      const k = text(r.kind)?.toLowerCase()
      if (k === 'none') delete b.roof
      else {
        const kind = (['gable', 'hip', 'mono', 'flat'] as const).find((q) => q === k || (k === 'hipped' && q === 'hip') || (k === 'lean-to' && q === 'mono'))
        const now = b.roof
        if (kind && kind !== now?.kind) b.roof = { ...defaultRoof(kind), ...(now?.turn ? { turn: now.turn } : {}) }
        b.roof ??= defaultRoof('gable')
        if (num(r.pitch)) b.roof.pitch = pitchAsBuilt(num(r.pitch)!)
        if (num(r.overhang) !== undefined) b.roof.overhang = overhangAsBuilt(num(r.overhang)!)
        if (yes(r.turned) !== undefined) b.roof.turn = yes(r.turned) ? 1 : 0
        if (text(r.cover)) told(roofTo(p, b, text(r.cover)!, mine))
      }
    }
    const to = move && spotOf(move.at)
    if (to) b.origin = v(to.x, to.y)
    if (now() !== was) said.push('changed')
  } else if (t === 'ground' || t === 'road') {
    const of = () => (p.ground?.find((q) => q.id === id) ?? p.roads?.find((q) => q.id === id))?.name || 'It'
    name = of()
    changeOutside(p, { t, id }, set, obj(x.set) ?? {}, move, said, no, mine)
  } else if (t === 'note') {
    name = 'The note'
    const now = () => asNow({ ...p.notebook?.find((q) => q.id === id), updated: '', doneAt: '' })
    const was = now()
    editNote(p, id, (n) => {
      set.text('text', (k) => (n.text = k))
      set.one('kind', ['note', 'todo', 'waiting', 'snag'] as const, (k) => (n.kind = k))
      set.text('who', (k) => (n.who = k))
      set.date('due', (d) => (n.due = d))
    })
    set.bool('done', (on) => setDone(p, id, on))
    if (now() !== was) said.push('changed')
  } else if (t === 'observation') {
    const o = p.observations.find((q) => q.id === id)!
    name = 'The observation'
    const was = asNow(o)
    set.text('text', (k) => (o.text = k))
    set.text('where', (k) => (o.where = k))
    set.one('code', ['C1', 'C2', 'C3', 'FI', 'NOTE'] as const, (k) => (o.code = k))
    set.bool('done', (on) => (o.resolved = on))
    if (asNow(o) !== was) said.push('changed')
  } else if (t === 'wall') {
    name = 'The wall'
    if (set.has('outside')) told(finishTo(p, { t: 'wall', id }, set.take('outside'), mine))
    const to = move && spotOf(move.at)
    const w = findWall(p, id)!.w
    // the middle of it is put there, and the rest of it goes along
    if (to) changePanel(p, { t, id }, new Boxes({ line: [w.a, w.b].map((q) => [q.x + to.x - (w.a.x + w.b.x) / 2, q.y + to.y - (w.a.y + w.b.y) / 2]) }), { said, no })
    if (to) said.push('moved')
  } else if (t === 'roofwindow') {
    const f = findRoofWindow(p, id)!
    name = f.w.kind === 'dormer' ? 'The dormer' : 'The roof window'
    const to = move && spotOf(move.at)
    panel()
    if (to) Object.assign(f.w, to)
    // along the slope to the nearest place that it goes in
    const at = placeInSlope(f.b, f.l, { ...f.w })
    if (at) Object.assign(f.w, at)
    if (to) said.push(`at [${f.w.x}, ${f.w.y}]`)
  } else if (t === 'cable') {
    const k = p.cables.find((q) => q.id === id)!
    name = `The cable on ${p.circuits.find((c) => c.id === k.circuitId)?.name ?? 'its circuit'}`
  } else return no('use the certificate or quote tool for that')

  panel()
  if (set.unknown.length) no(`these were not understood and were left: ${inWords(set.unknown)}. read_build { part: "panel", id: "${String(x.id)}" } lists all that there is to set, and what each can be`)
  if (said.length) out.done.push(`${name}: ${said.join(', ')}`)
  else if (out.wrong.length === before) no(move || x.wire !== undefined || Object.keys(obj(x.set) ?? {}).length ? 'it is like that already, so nothing was changed' : 'nothing was said of what to change: give set, move, wire or delete')
}
const inside = (poly: { x: number; y: number }[], q: { x: number; y: number }) => {
  const bb = bbox(poly)
  return q.x > bb.minX - 0.05 && q.x < bb.maxX + 0.05 && q.y > bb.minY - 0.05 && q.y < bb.maxY + 0.05
}

function changeItem(p: Project, it: Point, set: Boxes, said: string[], no: (why: string) => void) {
  if (set.has('kind')) {
    const k = kindOf(set.take('kind'))
    if (!k) no('there is no such kind of item')
    else if (k !== it.kind) {
      swapKind(p, it, k)
      if (it.circuitId) relay(p)
      said.push(`now ${kindName(k)}`)
    }
  }
  set.text('label', (k) => {
    it.label = k
    said.push(`labelled "${k}"`)
  })
  set.num('kw', (k) => {
    it.kw = k
    delete it.amps
    said.push(`${k} kW`)
  }, 0, 1000)
  set.num('amps', (k) => {
    it.amps = k
    delete it.kw
    said.push(`${k} A`)
  }, 0, 5000)
  set.text('notes', (k) => {
    it.notes = k
    said.push('noted')
  })
}

/** The lights that a switch works: one list, or one for each switch on the plate. */
function works(p: Project, it: Point, told: unknown, keep: boolean, said: string[], no: (why: string) => void) {
  if (!isSwitch(it.kind)) return no('only a switch works something')
  const not: string[] = []
  const one = (q: unknown) => {
    const x = p.points.find((o) => o.id === refTo(p, q, ['item'])?.id)
    if (!x) not.push(`there is nothing called "${String(q)}"`)
    else if (!canSwitch(x.kind)) not.push(`a switch does not work a ${pointKind(x.kind).label.toLowerCase()}`)
    else return [x.id]
    return []
  }
  const list = ([] as unknown[]).concat((told ?? []) as never).filter((q) => q !== '' && !/^(none|nothing)$/i.test(String(q)))
  const lots = list.map((q) => (Array.isArray(q) ? q.flatMap(one) : one(q)[0])).filter((q): q is string | string[] => (Array.isArray(q) ? q.length > 0 : !!q))
  if (not.length) no(inWords(not))
  if (list.length && !lots.length) return
  const got = setWorks(p, it, gangsSaid(p, it, lots), keep)
  if (got.wrong) no(got.wrong)
  said.push(...got.said)
}

function wire(p: Project, it: Point, to: unknown, said: string[], no: (why: string) => void) {
  const want = String(to).trim()
  if (/^(off|none|no)$/i.test(want)) {
    assignCircuit(p, it.id, undefined)
    said.push('taken off its circuit')
    return
  }
  if (/^(usual|auto|yes|true)$/i.test(want)) {
    if (it.circuitId) return void said.push('wired already')
    if (!familyOf(it.kind)) return no(`nothing says which circuit a ${pointKind(it.kind).label.toLowerCase()} goes on: name one`)
    if (!p.boards.length) return no('there is no board to wire it from: put one in first')
    wireAuto(p, it)
    said.push(`wired to ${p.circuits.find((c) => c.id === p.points.find((q) => q.id === it.id)?.circuitId)?.name ?? 'nothing'}`)
    return
  }
  const c = p.circuits.find((q) => q.id === refTo(p, want, ['circuit'])?.id) ?? circuitNamed(p, want, it)
  if (!c) return no(`there is no circuit called "${want}"`)
  assignCircuit(p, it.id, c.id)
  said.push(`on ${circuitSaid(p, c)}`)
}

function changeBoard(p: Project, b: Board, set: Boxes, said: string[], no: (why: string) => void) {
  if (!set.unknown.length) return
  const [was, n] = [asNow(b), said.length]
  set.text('name', (k) => (b.name = k))
  set.num('ways', (k) => (b.ways = Math.round(k)), 1, 200)
  set.text('make', (k) => (b.make = k))
  set.num('main', (k) => {
    b.mainRating = k
    b.said = true
  }, 1, 6300)
  set.one('main_type', ['switch', 'rcd', 'mcb', 'mccb', 'fuse'] as const, (k) => {
    b.mainType = k
    b.said = true
  })
  set.num('main_rcd_ma', (k) => (b.mainIdn = k), 1, 3000)
  set.num('phases', (k) => void setBoardPhases(p, b.id, k === 3 ? 3 : 1), 1, 3)
  set.bool('spd', (k) => (b.spd = k))
  set.num('zdb', (k) => (b.zdb = k), 0, 2000)
  set.num('ipf', (k) => (b.ipf = k), 0, 200)
  set.text('notes', (k) => (b.notes = k))
  if (set.has('fed_by')) {
    const old = p.circuits.find((q) => q.id === b.fedBy)
    const why = feedFrom(p, b, String(set.take('fed_by')).trim())
    if (why) no(why)
    // the wiring stays as it was drawn: a circuit that goes nowhere now is theirs to take out
    if (old && b.fedBy !== old.id && !p.points.some((q) => q.circuitId === old.id) && !p.boards.some((q) => q.fedBy === old.id)) said.push(`changed. ${old.name} (${refsOf(p)('circuit', old.id)}) on ${p.boards.find((q) => q.id === old.boardId)?.name}, which fed it before, is still there${p.cables.some((q) => q.circuitId === old.id) ? ' with its cable' : ''}, and feeds nothing now`)
  }
  if (said.length === n && asNow(b) !== was) said.push('changed')
}

/** A board on the circuit that goes to it, by the name of that, or of the board at the other end: then it has a circuit made for it there. In place of that, why it is left as it was. */
function feedFrom(p: Project, b: Board, by: string): string | undefined {
  const named = p.boards.find((q) => q.id === refTo(p, by, ['board'])?.id || (by && nameKey(q.name) === nameKey(by)))
  if (!named && isSupply(by)) return void feedBoard(p, b.id, 'origin')
  const ref = named ? undefined : refTo(p, by, ['circuit'])?.id
  const from = named ?? (ref ? undefined : boardBefore(p, b, by))
  const c = from ? undefined : (p.circuits.find((q) => q.id === ref) ?? feederNamed(p, b, by))
  if (c) return feedBoard(p, b.id, c.id) ? undefined : `it cannot be fed by ${c.name}, which is on it or on a board that it feeds`
  if (!from) return `there is no circuit or board called "${by}", so it is fed as it was`
  if (p.circuits.find((q) => q.id === b.fedBy)?.boardId === from.id) return undefined
  return subMain(p, b, from, p.cables.length > 0) ? undefined : `it cannot be fed from ${from.name}: that is the same board, or one that is fed from it`
}

function changeAsset(p: Project, a: Asset, set: Boxes, said: string[], no: (why: string) => void, mine?: unknown) {
  // it was only to be moved, and it is not said to be changed if there was nowhere for it to go
  if (!set.unknown.length) return
  const [was, n] = [asNow(a), said.length]
  const got = alter(p, a, Object.fromEntries(['type', 'number', 'tag', 'size', 'colours'].flatMap((k) => (set.has(k) ? [[k, set.take(k)]] : []))), mine)
  said.push(...got.said)
  got.wrong.forEach(no)
  changePart(p, a, set, said, no, mine)
  set.text('name', (q) => {
    a.name = q
    said.push(`called ${q}`)
  })
  set.text('notes', (q) => {
    a.notes = q
    said.push('noted')
  })
  for (const k of ['make', 'model', 'serial'] as const) set.text(k, (q) => (a[k] = q))
  for (const [k, box] of [['installed', 'installed'], ['last_service', 'lastService'], ['next_due', 'nextDue']] as const) set.date(k, (d) => (a[box] = d))
  set.one('condition', ['good', 'fair', 'poor', 'defective'] as const, (k) => (a.condition = k))
  if (said.length === n && asNow(a) !== was) said.push('changed')
}

/** The readings of a circuit, by the names they go by on the screen. */
const READ: Record<string, keyof CircuitTest> = { r1: 'r1', rn: 'rn', r2: 'r2', r1r2: 'r1r2', r2_only: 'r2only', ir_ll: 'irLL', ir_le: 'irLE', ir_volts: 'irVolts', zs: 'zs', rcd_ms: 'rcdMs' }

function changeCircuit(p: Project, c: Circuit, set: Boxes, said: string[], no: (why: string) => void) {
  const was = asNow(c)
  set.text('name', (k) => {
    c.name = k
    said.push(`called ${k}`)
  })
  set.num('way', (k) => {
    const taken = p.circuits.find((q) => q.id !== c.id && q.boardId === c.boardId && q.way === Math.round(k) && (q.phase === c.phase || q.phase === '3P' || c.phase === '3P'))
    // the one that has that way takes the way this one is leaving
    if (taken) taken.way = c.way
    c.way = Math.round(k)
    said.push(`way ${c.way}${taken ? ` (${taken.name} is now on way ${taken.way})` : ''}`)
  }, 1, 200)
  const dev: Parameters<typeof setDevice>[1] = {}
  set.one('device', OCPD, (k) => (dev.type = k))
  set.one('curve', ['B', 'C', 'D', '1', '2', '3', '4'] as const, (k) => (dev.curve = k))
  set.num('rating', (k) => (dev.rating = k), 0.5, 6300)
  if (Object.keys(dev).length) {
    setDevice(c.ocpd, { ...(dev.type ? { type: dev.type } : {}) })
    setDevice(c.ocpd, { ...(dev.rating ? { rating: dev.rating } : {}), ...(dev.curve ? { curve: dev.curve } : {}) })
    if (dev.type === 'RCBO') c.rcd = true
    said.push(`${c.ocpd.type} ${c.ocpd.curve}${c.ocpd.rating}`)
  }
  set.num('ka', (k) => (c.ocpd.ka = k), 0, 200)
  set.bool('rcd', (k) => (c.rcd = k))
  set.num('rcd_ma', (k) => {
    c.rcdIdn = k
    c.rcd = true
  }, 1, 3000)
  set.one('rcd_type', ['AC', 'A', 'F', 'B'] as const, (k) => (c.rcdType = k))
  set.bool('afdd', (k) => (c.afdd = k))
  const cable: Parameters<typeof setCable>[1] = {}
  set.one('cable', Object.keys(CABLE_TYPE) as CableTypeId[], (k) => (cable.cable = k))
  set.num('csa', (k) => (SIZES.includes(k) ? (cable.csa = k) : no(`${k} mm² is not a size of cable`)), 0.5, 1000)
  set.num('cpc', (k) => (cable.cpc = k), 0, 1000)
  if (Object.keys(cable).length) {
    setCable(c, cable)
    said.push(`${c.csa}/${c.cpc} mm²`)
  }
  set.one('method', Object.keys(REF_METHOD) as RefMethod[], (k) => {
    c.method = k
    said.push(`method ${k}`)
  })
  set.num('grouped', (k) => (c.grouped = Math.round(k)), 1, 50)
  set.num('ambient', (k) => (c.ambient = k), -20, 90)
  set.num('insulation_mm', (k) => (c.insulationMm = k), 0, 5000)
  set.num('ib', (k) => (c.ib = k), 0, 6300)
  set.num('length', (k) => {
    if (k) c.lengthOverride = k
    else delete c.lengthOverride
    said.push(k ? `${k} m long` : 'as long as it is drawn')
  }, 0, 5000)
  set.text('notes', (k) => (c.notes = k))
  if (set.has('board')) {
    const by = set.take('board')
    const b = p.boards.find((q) => q.id === refTo(p, by, ['board'])?.id || q.name.toLowerCase() === String(by).toLowerCase())
    const why = b ? moveCircuit(p, c.id, b.id) : `there is no board called "${String(by)}"`
    if (why) no(why)
    else said.push(`on ${b!.name}`)
  }
  set.bool('close', (k) => {
    if (!k) return
    if (c.kind !== 'ring') return no(`${c.name} is not a ring`)
    if (isRingClosed(p, c.id)) return void said.push('a whole ring already')
    if (joinRingGap(p, c.id) ?? closeRing(p, c.id)) said.push('taken back to the board: a whole ring now')
    else no('there is nothing on it to take back to the board yet')
  })
  const read = set.has('readings') ? obj(set.take('readings')) : undefined
  if (read) {
    const r = new Boxes(read)
    for (const [k, box] of Object.entries(READ)) {
      const mark = box !== 'irVolts' && markSaid(read[k])
      if (mark) {
        r.take(k)
        putReading(c.test, box as ReadingKey, mark)
      } else r.num(k, (n) => {
        Object.assign(c.test, { [box]: n })
        if (c.test.expected) c.test.expected = c.test.expected.filter((q) => q !== box)
        if (box === 'zs') delete c.test.zsCalc
        if (box === 'r1r2') delete c.test.rrCalc
        if (c.test.marks) delete c.test.marks[box as ReadingKey]
      }, 0, 100000)
    }
    r.bool('polarity', (k) => (c.test.polarity = k))
    r.bool('rcd_button', (k) => (c.test.rcdButton = k))
    r.bool('afdd_button', (k) => (c.test.afddButton = k))
    r.date('date', (k) => (c.test.date = k))
    r.text('remarks', (k) => (c.test.remarks = k))
    if (r.unknown.length) no(`these readings were not understood: ${inWords(r.unknown)}`)
    if (r.unknown.length < Object.keys(read).length) said.push('readings written down')
  }
  if (!said.length && asNow(c) !== was) said.push('changed')
}

function changeJob(p: Project, what: 'build' | 'supply', given: Told, out: Changed) {
  const set = new Boxes(given)
  const before = out.wrong.length
  let n = 0
  if (what === 'build') {
    set.text('name', (k) => k && (p.name = k))
    set.text('ref', (k) => (p.ref = k))
    set.one('premises', ['domestic', 'commercial', 'industrial', 'other'] as const, (k) => setPremises(p, k))
    set.text('site_address', (k) => (p.siteAddress = k))
    set.text('site_postcode', (k) => (p.sitePostcode = k))
    set.text('notes', (k) => (p.notes = k))
    set.bool('to_scale', (k) => setLoose(p, !k))
    const c = obj(given.client)
    if (c) {
      set.take('client')
      const who = new Boxes(c)
      for (const k of ['name', 'address', 'postcode', 'phone', 'email'] as const) who.text(k, (q) => (p.client[k] = q))
      if (who.unknown.length) out.wrong.push(`build: these were not understood of client and were left: ${inWords(who.unknown)}`)
      n += who.n
    }
    n += set.n
  } else {
    const s: Supply = p.supply
    const now: SupplyBox[] = []
    const mark = (k: keyof typeof SUPPLY_BOX) => now.push(SUPPLY_BOX[k])
    set.one('earthing', ['TN-S', 'TN-C-S (PME)', 'TN-C-S (PNB)', 'TT', 'TN-C', 'IT'] as Earthing[], (k) => {
      s.earthing = k
      mark('earthing')
    })
    set.num('phases', (k) => {
      s.phases = k === 3 ? 3 : 1
      mark('phases')
    }, 1, 3)
    set.num('ze', (k) => {
      s.ze = k
      mark('ze')
    }, 0, 2000)
    set.num('ipf', (k) => {
      s.pfc = k
      mark('pfc')
    }, 0, 200)
    set.num('main_fuse', (k) => {
      s.fuseRating = k
      mark('fuse')
    }, 1, 6300)
    set.num('tails', (k) => {
      s.tailsCsa = k
      mark('tails')
    }, 1, 1000)
    set.num('earthing_conductor', (k) => {
      s.earthCsa = k
      mark('earth')
    }, 1, 1000)
    set.num('bonding_conductor', (k) => {
      s.bondCsa = k
      mark('bond')
    }, 1, 1000)
    if (now.length) say(s, ...now)
    n = now.length
  }
  const was = asNow([p.supply, p.occupier, p.slackPct])
  changePanel(p, what, set, { said: [], no: (why) => void out.wrong.push(`${what}: ${why}`) })
  if (asNow([p.supply, p.occupier, p.slackPct]) !== was) n++
  if (set.unknown.length) out.wrong.push(`${what}: these were not understood and were left: ${inWords(set.unknown)}. read_build { part: "panel", id: "${what}" } lists what there is to set`)
  if (n) out.done.push(what === 'build' ? 'The details of the build were changed' : 'The supply was changed')
  else if (out.wrong.length === before) out.wrong.push(`${what}: nothing was said of what to change: give set`)
}
