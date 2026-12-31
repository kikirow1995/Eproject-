// What does not look right about a board, the supply it all comes from, or the job as a whole: what is on a board against what feeds
// it, one RCD behind another, what somebody has put in for the supply, and a test of an appliance that does not bear out its result.

import { toSite } from '../../geom/geom'
import { circuitRef, sameWay, waysUsed } from '../../model/ops'
import type { Target } from '../../model/store'
import { anySaid, boardSaid, saidOf } from '../../model/supply'
import type { Asset, Board, Circuit, CircuitTest, ID, Point, Project, Supply } from '../../model/types'
import { isBlank } from '../../model/ways'
import { R20 } from '../bs7671'
import { boardDemand, incomingRating, rcdOf, turnedDown, zeOf, type Demand } from '../calc'
import { intakeIssues } from '../intake'
import { isSocket } from '../load'
import { supplyOnJob } from '../odd'
import { circuitName, circuitsBut, held, look, nameOf, near, some, tenth, thingsOf, type Look, type Things } from './kit'
import type { LookKind } from './table'

const one = (n: number, yes: string, no: string) => (n === 1 ? yes : no)

// ───────────────────────── What a board comes to ─────────────────────────

export interface BoardCheck extends Pick<Look, 'key' | 'level' | 'text' | 'reg' | 'mark'> {
  kind: LookKind
  /** More to say where there is room for it: on the page of the circuits, beside the board itself. */
  more?: string
}

/** What the chargers with load management come down to, in a line. */
function managedLine(d: Demand): string | undefined {
  const t = turnedDown(d)
  if (!t) return undefined
  const what = t.count > 1 ? 'Car chargers' : 'Car charger'
  // below 6 A a charger cannot run at all: it waits
  return t.to < 6 ? `${what} paused when everything else is on, to stay within the supply.` : `${what} turned down to ${Math.floor(t.to)} A${t.count > 1 ? ' between them' : ''} when everything else is on.`
}

/** What there is to say of a board by what is on it. The page of the circuits has these beside the board, and so has the list of all that looks out of place: the same words, put away under the same names. */
export function boardChecks(p: Project, b: Board): BoardCheck[] {
  const out: BoardCheck[] = []
  const say = (kind: LookKind, level: Look['level'], text: string, rest: Pick<BoardCheck, 'reg' | 'more' | 'mark'> = {}) => out.push({ key: `${kind}:${b.id}`, kind, level, text, ...rest })
  const on = p.circuits.filter((c) => c.boardId === b.id).sort((a, c) => a.way - c.way)

  const d = boardDemand(p, b.id)
  const limit = incomingRating(p, b.id)
  const managed = managedLine(d)
  if (limit !== undefined && isFinite(limit) && d.diversified > limit + 0.5)
    say('b:demand', 'warn', `Estimated demand ${d.diversified.toFixed(0)} A is above the ${limit} A that feeds this board.`, {
      reg: '311.1',
      more: ['The estimate uses simple On-Site Guide style diversity, which is cautious. Assess the real load.', d.plainEv ? 'The car charger is counted in full: load management would bring this down. If it has it, switch it on in the charger’s circuit.' : '', managed].filter(Boolean).join(' '),
    })
  else if (managed) say('b:managed', 'info', managed)

  const ways = waysUsed(p, b)
  if (ways.used > ways.of)
    say('b:ways', 'warn', `${ways.used} ways are used, and this board has ${ways.of}.`, { more: `${b.phases === 3 ? `That is ${b.ways} ${one(b.ways, 'way', 'ways')} on each of three phases. ` : ''}Fit a bigger board, or put the number of ways right on it.`, mark: { n: [ways.used, ways.of] } })

  if (!b.spd && b.fedBy === 'origin' && on.length > 0) say('b:spd', 'info', 'No surge protection (SPD) on this board. New work needs it unless the customer accepts the risk of damage: note down what was decided.', { reg: '443.4.1' })

  const twice = [...new Set(on.filter((c) => sameWay(p, c).length).map((c) => circuitRef(p, c)))]
  if (twice.length) say('b:twice', 'info', `${twice.length === 1 ? `Way ${twice[0]} has` : `Ways ${twice.slice(0, -1).join(', ')} and ${twice[twice.length - 1]} have`} more than one circuit. Open a circuit to give it a number of its own.`, { mark: { of: twice } })
  return out
}

/** A board, where it is, and what to go to. */
const about = (t: Things, b: Board) => ({ title: nameOf(b), where: t.where(b), target: { t: 'board', id: b.id } as Target })
const feederOf = (t: Things, b: Board) => (b.fedBy === 'origin' ? undefined : t.circuit(b.fedBy))

const loads = held(
  (p) => [p.points, p.boards, p.buildings, p.supply, circuitsBut(p)],
  (p): Look[] => {
    const t = thingsOf(p)
    return p.boards.flatMap((b): Look[] => {
      const out = boardChecks(p, b).map(({ more: _more, ...x }): Look => ({ ...x, ...about(t, b) }))
      // a board on a supply of one phase has that to be told first
      if (b.phases === 3 && !(b.fedBy === 'origin' && p.supply.phases === 1)) {
        const { L1, L2, L3 } = boardDemand(p, b.id).perPhase
        const [least, most] = [Math.min(L1, L2, L3), Math.max(L1, L2, L3)]
        if (most > 40 && most > least * 2 && most - least > 20) out.push(look('pb', b.id, { ...about(t, b), level: 'info', text: `The load is uneven: about ${Math.round(L1)} A on L1, ${Math.round(L2)} A on L2 and ${Math.round(L3)} A on L3. Moving a circuit or two would even it out.`, mark: { n: [Math.round(most - least)] } }))
      }
      return out
    })
  },
)

// ───────────────────────── What is in a board, and what feeds it ─────────────────────────

/** An earth electrode so many metres from a board, over the ground, is taken to be for it. */
const BY_THE_ROD = 12
/** Longer than this from the meter, and most distributors ask for a fuse of your own at it, metres. */
const TAILS = 3

const inside = held(
  (p) => [p.points, p.boards, p.buildings, p.supply, circuitsBut(p)],
  (p): Look[] => {
    const t = thingsOf(p)
    const s = p.supply
    const out: Look[] = []
    const pme = s.earthing === 'TN-C-S (PME)' && saidOf(s, 'earthing')
    const meter = p.boards.find((b) => b.kind === 'meter')
    /** Something with a fuse or a switch of its own stands between the meter and the boards. */
    const between = p.boards.some((b) => b.fedBy === 'origin' && (b.kind === 'switch-fuse' || b.kind === 'isolator'))

    for (const b of p.boards) {
      const on = t.circuitsOn(b.id)
      const from = feederOf(t, b)
      const at = about(t, b)
      const say = (kind: LookKind, level: Look['level'], text: string, more: Partial<Pick<Look, 'reg' | 'mark' | 'measured'>> = {}) => out.push(look(kind, b.id, { ...at, level, text, ...more }))
      const main = `main ${b.mainType === 'rcd' ? 'RCD' : b.mainType === 'fuse' ? 'fuse' : b.mainType === 'switch' ? 'switch' : 'breaker'}`

      // ── one RCD for all of it
      if (b.mainType === 'rcd' && b.mainIdn && b.mainIdn <= 30 && on.length > 2 && on.every((c) => !c.rcd)) {
        const lights = on.some((c) => c.kind === 'lighting')
        // the board of a garage or a shed is often fitted so, and little hangs on it
        say('br', b.fedBy === 'origin' ? 'warn' : 'info', `One RCD covers every circuit on this board: when it trips, everything goes off${lights ? ', the lights with it' : ''}.`, { reg: '314.1' })
      }

      // ── one RCD behind another. Without its own, a circuit has the next one up
      const behind = on.flatMap((c) => {
        const up = c.rcd ? rcdOf({ ...c, rcd: false }, b, p) : undefined
        return up?.idn && !up.delayed ? [{ c, idn: up.idn }] : []
      })
      if (behind.length) {
        const { idn } = behind[0]
        const same = behind.filter((x) => idn <= x.c.rcdIdn)
        const them = same.length ? same : behind
        const who = them.length === 1 ? `${circuitName(p, them[0].c)} has` : `${them.length} circuits here have`
        const mark = { of: them.map((x) => x.c.id), n: [idn] }
        if (same.length) say('bs', 'info', `${who} a ${them[0].c.rcdIdn} mA RCD of ${one(them.length, 'its', 'their')} own behind another of ${idn} mA. Either may trip first, and the one further back takes more off with it.`, { reg: '536.4.1.4', mark })
        else say('bs', 'info', `${who} a ${them[0].c.rcdIdn} mA RCD of ${one(them.length, 'its', 'their')} own behind one of ${idn} mA with no time delay down for it. A bigger fault can trip both: the one further back is usually the delayed sort.`, { reg: '536.4.1.4', mark })
      }

      // ── three phases on a supply of one. A circuit that does the same to a board is told so in its own checks
      if (b.fedBy === 'origin' && b.phases === 3 && s.phases === 1)
        say('ph', 'warn', saidOf(s, 'phases') ? 'This board is three-phase, and the supply is down as single-phase. One of the two is out.' : 'This board is three-phase, and the supply is worked out as single-phase until somebody says. Put in which it is, under Supply.')

      // ── its main switch or breaker against what comes before it
      const before = from ? from.ocpd.rating : b.kind !== 'meter' && saidOf(s, 'fuse') && !(between && b.kind !== 'switch-fuse' && b.kind !== 'isolator') ? s.fuseRating : undefined
      const feeds = from ? `the ${before} A that feeds this board` : `the main fuse of ${before} A`
      if (before && b.mainRating && boardSaid(b)) {
        if (b.mainType === 'switch' || b.mainType === 'rcd') {
          // what is typed in for a switch-fuse is the fuse in it
          if (b.mainRating < before - 0.5 && b.kind !== 'switch-fuse') say('ms', 'warn', `The ${main} is ${b.mainRating} A, and ${feeds} would not protect it from overload. It is usually rated at no less than the fuse or breaker before it.`, { reg: '536.4.202' })
        } else {
          const set = b.mainFuse ?? b.mainRating
          if (before < set - 0.5) say('sm', 'info', `The ${main} is ${set} A, and ${feeds} is smaller, so it always trips first. What the board can carry goes by the smaller one.`)
        }
      }

      // ── and the breaker that feeds it against the biggest on it
      const most = on.reduce<Circuit | undefined>((m, c) => (!m || c.ocpd.rating > m.ocpd.rating ? c : m), undefined)
      if (from && most && most.ocpd.rating >= from.ocpd.rating) say('gr', 'info', `The ${from.ocpd.rating} A that feeds this board is no bigger than the ${most.ocpd.rating} A of ${circuitName(p, most)}. A fault on that may take the whole board off.`, { mark: { n: [from.ocpd.rating, most.ocpd.rating] } })

      // ── the supplier's earth taken to another building
      const start = from && t.board(from.boardId)
      if (pme && from && start && start.buildingId !== b.buildingId && !t.building(b.buildingId)?.grounds && from.cpc > 0 && from.cpc < 10 - 1e-6 && !rodBy(p, t, b))
        say('ob', 'info', `The supply is PME, and the earth to this building is ${from.cpc} mm². To bond metal pipes or steel there it has to be 10 mm² or more, or it needs an earth electrode instead.`, { reg: '544.1.1' })

      // ── long tails
      if (meter && b !== meter && b.fedBy === 'origin' && !between && b.buildingId === meter.buildingId) {
        const m = alongWalls(t, meter, b)
        if (m !== undefined && m > TAILS * 1.02) say('mt', 'info', `The tails from the meter to this board are about ${tenth(m).toFixed(1)} m. Over ${TAILS} m or so most distributors want a switch-fuse at the meter.`, { measured: true, mark: { n: [tenth(m)] } })
      }
    }
    return out
  },
)

function rodBy(p: Project, t: Things, b: Board): boolean {
  const home = t.building(b.buildingId)
  const at = home && toSite(home, b)
  return p.points.some((x) => {
    if (x.kind !== 'earth-rod') return false
    if (x.buildingId === b.buildingId) return true
    const by = t.building(x.buildingId)
    return !!by && !!at && near(toSite(by, x), at, BY_THE_ROD)
  })
}

/** How far it is from the meter to a board the way tails go: along the walls, whichever way the building stands, and up or down. */
function alongWalls(t: Things, meter: Board, b: Board): number | undefined {
  const [from, to] = [t.storey(meter.levelId), t.storey(b.levelId)]
  if (!from || !to) return undefined
  const [dx, dy] = [b.x - meter.x, b.y - meter.y]
  const [c, s] = [Math.cos(meter.angle ?? 0), Math.sin(meter.angle ?? 0)]
  return Math.abs(dx * c + dy * s) + Math.abs(dy * c - dx * s) + Math.abs(to.l.elevation + b.h - from.l.elevation - meter.h)
}

// ───────────────────────── The readings on a board ─────────────────────────

const READ = ['r1', 'rn', 'r2', 'r1r2', 'r2only', 'irLL', 'irLE', 'zs', 'rcdMs'] as const
/** Something was read on it, or written down in place of a reading. What it is expected to read is nobody's reading. */
const wasRead = (t: CircuitTest) => READ.some((k) => (t[k] !== undefined && !t.expected?.includes(k)) || t.marks?.[k])

const readings = held(
  (p) => [p.circuits, p.points, p.boards, p.buildings],
  (p): Look[] => {
    const t = thingsOf(p)
    const feeds = new Set(p.boards.map((b) => b.fedBy))
    return p.boards.flatMap((b): Look[] => {
      const out: Look[] = []
      const on = t.circuitsOn(b.id).filter((c) => !isBlank(p, c))
      const not = on.filter((c) => !wasRead(c.test) && (t.pointsOn(c.id).length || feeds.has(c.id)))
      if (not.length && on.some((c) => wasRead(c.test)))
        out.push(look('nt', b.id, { ...about(t, b), level: 'info', text: `${not.length} of its ${on.length} circuits ${one(not.length, 'has', 'have')} no readings yet: ${some(not.map((c) => circuitName(p, c)), 3)}.`, target: { t: 'circuit', id: not[0].id }, mark: { of: not.map((c) => c.id) } }))
      if (b.mainType === 'rcd') {
        const under = on.filter((c) => !c.rcd)
        if (under.some((c) => c.test.rcdMs !== undefined && !c.test.expected?.includes('rcdMs')) && !under.some((c) => c.test.rcdButton !== undefined))
          out.push(look('bt', b.id, { ...about(t, b), level: 'info', text: 'The main RCD has a time down, but its test button is not ticked. Press it, and tick it.', mark: {} }))
      }
      return out
    })
  },
)

// ───────────────────────── The supply, and the job as a whole ─────────────────────────

/** What somebody has put in for the supply, held to what a supply comes to. Never what a new job starts with. */
function supplySays(p: Project): Pick<Look, 'kind' | 'level' | 'text' | 'reg' | 'mark'>[] {
  const s: Supply = p.supply
  const out: ReturnType<typeof supplySays> = []
  const say = (kind: LookKind, level: Look['level'], text: string, mark?: Look['mark'], reg?: string) => out.push({ kind, level, text, ...(mark ? { mark } : {}), ...(reg ? { reg } : {}) })
  // no certificate asks for the size of the tails
  for (const i of intakeIssues(s)) if (i.code === 'tails') say('s:tails', i.level, i.text, undefined, i.reg)
  // with circuits, each of them says so already
  if (s.earthing === 'TT' && zeOf(p).from === 'none' && !p.circuits.length) say('s:tt', 'warn', 'On a TT supply the earth is your own electrode. Enter RA, or a measured Ze: until then the Zs figures are not to be relied on.')
  // the rest of it a certificate may say as well, by the same rules
  for (const x of supplyOnJob(s)) say(x.key as LookKind, x.level, x.text, x.mark, x.reg)
  return out
}

const job = held(
  (p) => [p.points, p.boards, p.buildings, p.supply, p.assets, p.premises, circuitsBut(p)],
  (p): Look[] => {
    const t = thingsOf(p)
    const s = p.supply
    const out: Look[] = []

    // a supply is nowhere on the plan: it is gone to where it comes in
    const first = p.boards.find((b) => b.kind === 'meter') ?? p.boards.find((b) => b.fedBy === 'origin') ?? p.boards[0]
    const target: Target | undefined = first ? { t: 'board', id: first.id } : p.buildings[0] && { t: 'building', id: p.buildings[0].id }
    if (target) {
      for (const { kind, ...x } of supplySays(p)) out.push(look(kind, [], { title: 'Supply', where: '', target, ...x }))
      if (anySaid(s) && !(s.bondWater || s.bondGas || s.bondOil || s.bondSteel || s.bondOther?.trim() || s.bondChecked))
        out.push(look('eb', 'job', { level: 'info', title: 'Supply', text: 'Nothing is down as bonded. Tick the water, gas, oil or steel that is, or write under “Other bonded services” that there is nothing to bond.', where: '', target, reg: '411.3.1.2' }))
    }

    const powers = p.points.filter((x) => x.kind === 'inverter' || x.kind === 'battery')
    const alone = p.assets.filter((a) => (a.kind === 'inverter' || a.kind === 'generator') && !a.pointId)
    const source: Point | Asset | undefined = powers[0] ?? alone[0]
    if (source) {
      const names = some([...powers, ...alone].map(nameOf))
      out.push(look('du', 'job', { level: 'info', title: 'Labels', text: `Power comes from more than the supply here: ${names}. Dual supply labels go at the meter, at the board, and where each can be turned off.`, where: t.where(source), target: { t: powers[0] ? 'point' : 'asset', id: source.id }, reg: '514.15.1', mark: { of: [...powers, ...alone].map((x) => x.id) } }))
    }

    const plugs = p.premises === 'domestic' ? p.circuits.filter((c) => c.ocpd.rating <= 32 && t.pointsOn(c.id).some((x) => isSocket(x.kind) && x.kind !== 'commando')) : []
    if (plugs.length && !plugs.some((c) => c.afdd))
      out.push(look('af', 'job', { level: 'info', title: 'Arc fault protection', text: 'None of the socket circuits has an AFDD. In most homes it is only advised, but shared houses (HMOs), care homes, student rooms and tall blocks of flats have to have it.', where: '', target: { t: 'circuit', id: plugs[0].id }, reg: '421.1.7' }))
    return out
  },
)

// ───────────────────────── Appliance tests ─────────────────────────

/** A figure as it is written: 0.35, 12, 1.6. */
const n = (x: number) => String(Number(x.toFixed(2)))

/** What insulation has to read, MΩ, by the class of the thing. */
const LEAST = { I: 1, II: 2, III: 0.25 }

/** What there is on the last test of something to set against its having passed, and the figures of it. */
function against(a: Asset): { says: string[]; mark: { n: number[]; of: string[] } } {
  const r = a.pat[0]
  const says: string[] = []
  const mark = { n: [] as number[], of: [] as string[] }
  const say = (text: string, figure?: number) => (says.push(text), figure === undefined ? mark.of.push(text) : mark.n.push(figure))
  const heats = r.cls === 'I' && (a.elec?.watts ?? 0) >= 3000
  const least = heats ? 0.3 : LEAST[r.cls]
  if (r.irMOhm !== undefined && r.irMOhm < least) say(`insulation of ${n(r.irMOhm)} MΩ, where ${n(least)} MΩ is the least`, r.irMOhm)
  // 0.1 Ω and the earth wire of its own lead, where that is known
  const lead = a.elec?.read?.lead ? a.elec.lead : undefined
  const wire = lead?.m && lead.csa && R20[lead.csa] ? (lead.m * R20[lead.csa]) / 1000 : undefined
  if (r.cls === 'I' && r.earthOhm !== undefined && r.earthOhm > (wire === undefined ? 0.5 : (0.1 + wire) * 1.1 + 0.02)) say(`an earth of ${n(r.earthOhm)} Ω, where 0.1 Ω and its lead${wire === undefined ? '' : ` (${n(wire)} Ω)`} is the most`, r.earthOhm)
  // the fifth edition has one figure for all of them
  if (r.leakMa !== undefined && r.cls !== 'III' && r.leakMa > 5) say(`${n(r.leakMa)} mA of leakage, where 5 mA is the most`, r.leakMa)
  const fuse = Number(r.fuse)
  // what is only usual for one of its kind is asked about when it is tested, and is nothing against it
  if (a.elec?.read?.fuse && a.elec.fuse && fuse > a.elec.fuse) say(`a ${n(fuse)} A fuse, where it needs ${a.elec.fuse} A`, fuse)
  if (!r.visual) say('a visual inspection that it failed')
  if (r.plug === false) say('a plug that is not right')
  if (r.lead === false) say('a lead that is not right')
  if (r.polarity === false) say('its polarity crossed')
  if (r.works === false) say('a cross for how it works')
  return { says, mark }
}

/** The record of something wired, or of a board, is seen on the thing itself. */
const toAsset = (a: Asset): Target => (a.pointId ? { t: 'point', id: a.pointId } : a.boardId ? { t: 'board', id: a.boardId } : { t: 'asset', id: a.id })

const appliances = held(
  (p) => [p.assets, p.buildings],
  (p): Look[] => {
    const t = thingsOf(p)
    const out: Look[] = []
    const unread = new Map<ID, Asset[]>()
    for (const a of p.assets) {
      const r = a.pat[0]
      if (!r || r.result !== 'pass' || a.plain) continue
      const { says, mark } = against(a)
      if (says.length) out.push(look('pi', a.id, { level: 'warn', title: [a.tag, nameOf(a)].filter(Boolean).join(' '), text: `This is down as a pass with ${says.slice(0, 2).join(', and ')}.`, where: t.where(a), target: toAsset(a), mark }))
      else if (r.cls === 'I' && r.earthOhm === undefined) unread.set(a.buildingId, [...(unread.get(a.buildingId) ?? []), a])
    }
    // one line for each building, however many there are of them
    for (const [id, list] of unread) {
      const b = t.building(id)
      out.push(look('pi', id, { level: 'info', title: b ? nameOf(b) : 'Appliances', text: `${some(list.map(nameOf), 3)} ${one(list.length, 'is class I and has', 'are class I and have')} passed with no earth reading down. Put it in, or say that ${one(list.length, 'it has', 'they have')} no metal to earth.`, where: list.length === 1 ? t.where(list[0]) : '', target: toAsset(list[0]), mark: { of: list.map((a) => a.id) } }))
    }
    return out
  },
)

export const boardLooks = held(
  (p) => [loads(p), inside(p), readings(p), job(p), appliances(p)],
  (p): Look[] => [...loads(p), ...inside(p), ...readings(p), ...job(p), ...appliances(p)],
)
