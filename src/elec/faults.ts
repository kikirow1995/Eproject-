// Everything on the job that wants looking at, in one list and each thing said once: the design checks, the readings, what the
// fault finder makes of them, the way the lights are wired, what looks out of place in the drawing, the observations, the
// equipment, and what its certificates say. Each says where it is, and how it stands goes with it: open, looked at and right as
// it is, written up, or put away. None of the rules goes by any of that. It is laid over their answer at the end, so a tick, or
// one put away, has nothing of the job gone through again.
//
// All the rules hang on this file, so it is fetched when it is wanted, and is no part of what the app starts with.

import { zeAt } from '../certs/gives'
import { lineOn } from '../certs/line'
import { reading } from '../certs/schema'
import { type Put, roomNameAt } from '../geom/geom'
import { kept } from '../geom/still'
import { familyOf } from '../model/auto'
import { isAway } from '../model/away'
import { ASSET_CATEGORY, kindName } from '../model/catalog'
import { figures, standing } from '../model/checked'
import { isLighting, lightingIssues, wireKey, wireKind, type LightingIssue } from '../model/lighting'
import { obsSubject, placeWords } from '../model/notes'
import { circuitRef, today as todayHere } from '../model/ops'
import { fmtDate } from '../model/progress'
import type { Target } from '../model/store'
import type { Basis, Cable, Checked, Circuit, ID, NodeRef, Point, Project } from '../model/types'
import { IR_MIN_MOHM, readingText } from './bs7671'
import { calcAll, isBehindPanel, issueKey, issueKind, judgeZs, locateFault, oncePer, pointsOf, type CircuitResult } from './calc'
import { LOOK, looksOf, type LookKind } from './looks'
import { circuitTitle } from './looks/kit'
import { oddBoard, oddReadings, readingMark } from './odd'
import { expectations, findingKey, findings, legRows, onlyMeasured, takeCalcZs } from './readings'
import { nodeKey, nodeName } from './routes'

export type FaultGroup = 'test' | 'design' | 'wiring' | 'build' | 'place' | 'observation' | 'asset' | 'cert' | 'unfinished'

export const FAULT_GROUP: Record<FaultGroup, string> = {
  test: 'Found by testing',
  design: 'Design checks',
  wiring: 'Wiring',
  build: 'The building',
  place: 'Where things are',
  observation: 'Observations',
  asset: 'Equipment',
  cert: 'On a certificate',
  unfinished: 'Not finished',
}

export interface Fault {
  /** What it is known by, for as long as it is there: whatever its figures come to. */
  key: string
  /** The same for every one of its kind on the job. */
  kind: string
  /** What a card of many of its kind is called, where the rule says so itself. */
  many?: string
  /** To put right, to check, good to know. */
  level: 'fail' | 'warn' | 'info'
  group: FaultGroup
  /** What it is about. */
  title: string
  text: string
  where: string
  circuitId?: ID
  color?: string
  /** Cables to light up when it is shown. */
  cableIds?: ID[]
  target?: Target
  reg?: string
  code?: string
  /** It follows from the lengths drawn, or from comparing with them. */
  measured?: boolean
  /** What it goes by, where that is not simply the figures in its words. */
  mark?: Basis
  /** One press that puts it right, and can be undone. `alone`: what it puts in is a finding, so it is never done along with others. */
  fix?: { label: string; alone?: boolean; do: (d: Project) => void }
  /** Nobody can say that it is right as it is: two things that cannot both be so, or what is only still to be done. */
  must?: boolean
  /** The certificate that it is about, the box on it, and the row of its check that leads there, where that is not known by the key of this. What is said of it is kept there, but for one that is the job's as well: that is said on the job, and holds in both places. */
  cert?: { id: ID; at?: string; row?: string; job?: boolean }
  /** What other rules say of the very same thing. It is not said twice, and an answer to this one is the answer to those. */
  also?: Fault[]
  /** Somebody has looked at it. In the open list it has changed since then, and in the list of what was checked it is as it was. */
  was?: Checked
  /** It is as it was when somebody looked at it, and it is still open for want of a reason: on a report, where a failure is only what was found, none is asked for. */
  bare?: boolean
  /** The observation, or the note, that it has been written up as. */
  written?: { t: 'obs' | 'note'; id: ID }
}

// ───────────────────────── What each kind is called ─────────────────────────

/** What there is to know of a kind, for those that are not in LOOK. `name`: what a card of many of them is called. `obs`: what it is written up as, where that does not simply follow from how serious it is. False: it is about the drawing or about what was typed in, so it is made a plain note and never lands on a report. */
const KIND: Record<string, { name: string; obs?: 'C2' | 'C3' | 'FI' | false }> = {
  'd:capacity': { name: 'Cables that carry less than their device' },
  'd:design-current': { name: 'Circuits with more on them than their device' },
  'd:method': { name: 'Cables with no rating for how they are run' },
  'd:ring-20': { name: 'Rings in cable that carries too little' },
  'd:ring-32': { name: 'Rings behind too big a device' },
  'd:size': { name: 'Cables too thin for power' },
  'd:leg-capacity': { name: 'Thinner cable on part of a circuit' },
  'd:leg-size': { name: 'Thinner cable on part of a circuit' },
  'd:ground': { name: 'Cables that carry less in the ground' },
  'd:feeds-itself': { name: 'Boards supplied from themselves', obs: false },
  'd:no-length': { name: 'Circuits with no length', obs: false },
  'd:unreached': { name: 'Circuits with something not cabled', obs: false },
  'd:ring-open': { name: 'Rings that are not closed' },
  'd:spur': { name: 'More than one thing on a spur' },
  'd:looped': { name: 'Radials wired as rings', obs: false },
  'd:phases': { name: 'Single-phase feeds to three-phase boards', obs: false },
  'd:sub-main': { name: 'Boards with no length to them', obs: false },
  'd:volt-drop': { name: 'Voltage drop over the limit' },
  'd:tt-rcd': { name: 'TT circuits with no RCD' },
  'd:tt-ra': { name: 'TT circuits with no electrode reading', obs: 'FI' },
  'd:tt-high': { name: 'High earth electrodes', obs: 'FI' },
  'd:zs-none': { name: 'Devices with no maximum Zs', obs: 'FI' },
  'd:zs-rcd': { name: 'Zs that relies on the RCD' },
  'd:zs': { name: 'Zs over the limit, by the lengths' },
  'd:earth-size': { name: 'Small earths' },
  'd:breaking': { name: 'Devices marked for less than the fault current' },
  'd:rcd-sockets': { name: 'Sockets with no 30 mA RCD' },
  'd:rcd-lights': { name: 'Lights with no 30 mA RCD' },
  'd:rcd-bath': { name: 'Bathroom circuits with no 30 mA RCD' },
  'd:ev-pme': { name: 'Car chargers on a PME supply' },
  'd:ev-rcd': { name: 'Car chargers behind a type AC RCD' },
  'd:ev-none': { name: 'Car chargers with no RCD' },
  'd:ev-dc': { name: 'Car chargers behind a type A or F RCD' },
  'd:both-ways': { name: 'Devices that power comes back through' },
  'd:type-ac': { name: 'Type AC RCDs' },

  'f:open': { name: 'Breaks found along a circuit' },
  'f:high': { name: 'Poor joints found along a circuit' },
  'f:low': { name: 'Readings lower than the cable', obs: false },
  'l:open': { name: 'Cables that read open circuit' },
  'l:high': { name: 'Cables that read too high' },
  'l:low-ir': { name: 'Cables with low insulation' },
  pz: { name: 'Zs over the limit at a point' },
  pp: { name: 'Polarity at a point' },
  't:ring-line': { name: 'Rings with a broken line', obs: 'C2' },
  't:ring-neutral': { name: 'Rings with a broken neutral', obs: 'C2' },
  't:ring-earth': { name: 'Rings with a broken earth', obs: 'C2' },
  't:ring-differ': { name: 'Rings whose r1 and rn differ' },
  't:ring-ratio': { name: 'Rings whose r2 does not match r1' },
  't:ring-length': { name: 'Rings that read other than drawn', obs: false },
  't:r1r2-open': { name: 'R1+R2 reads open circuit' },
  't:r1r2-high': { name: 'R1+R2 higher than the cable' },
  't:r2-open': { name: 'R2 reads open circuit' },
  't:zs': { name: 'Zs over the limit' },
  't:zs-rcd': { name: 'Zs that relies on the RCD' },
  't:zs-open': { name: 'Zs reads open circuit' },
  't:zs-old': { name: 'Zs worked out from an old Zdb', obs: false },
  't:irLL': { name: 'Low insulation between live conductors' },
  't:irLE': { name: 'Low insulation to earth' },
  't:rcd-ms': { name: 'RCDs that are too slow' },
  't:polarity': { name: 'Polarity recorded as incorrect' },
  't:rcd-btn': { name: 'Test buttons of RCDs' },
  't:afdd-btn': { name: 'Test buttons of AFDDs' },
  // these are about a figure that was typed, or a letter: it is looked at again, and not reported
  't:rcd-type': { name: 'RCDs with no type given', obs: false },
  't:rcd-b': { name: 'Type B RCDs', obs: false },
  't:rcd-idn': { name: 'Unusual sizes of RCD', obs: false },
  't:rcd-rating': { name: 'RCBOs with two ratings', obs: false },
  't:cpc-big': { name: 'Earths bigger than the live conductors', obs: false },
  't:ring-long': { name: 'Rings that read very long', obs: false },
  't:ring-short': { name: 'Rings that read very short', obs: false },
  't:ring-quarter': { name: 'R1+R2 that does not match the ring', obs: false },
  't:zs-under': { name: 'Zs lower than at the board', obs: false },
  't:zs-over': { name: 'Zs higher than Zdb and R1+R2', obs: false },
  't:zs-less': { name: 'Zs lower than Zdb and R1+R2', obs: false },
  't:zero': { name: 'Readings of 0', obs: false },
  't:r2-over': { name: 'R2 higher than R1+R2', obs: false },
  't:r1r2-long': { name: 'R1+R2 that reads very long', obs: false },
  't:r1r2-low': { name: 'R1+R2 lower than the cable', obs: false },
  't:ir-apart': { name: 'Insulation readings far apart', obs: false },
  't:ir-volts': { name: 'Unusual test voltages', obs: false },
  't:rcd-none': { name: 'RCD times with no RCD', obs: false },
  't:rcd-quick': { name: 'RCD times too quick to be so', obs: false },
  't:rcd-s': { name: 'Time-delayed RCDs that are quick', obs: 'C3' },
  't:rcd-slow': { name: 'RCDs that are slow', obs: 'C3' },
  'b:zdb-apart': { name: 'Zdb that does not match the circuits', obs: false },
  'b:copied': { name: 'The same readings on many circuits', obs: false },

  'w:idle-switch': { name: 'Switches that work nothing', obs: false },
  'w:lone-two-way': { name: 'Two-way switches on their own', obs: false },
  'w:unswitched': { name: 'Lights with no switch', obs: false },
  'w:no-cable': { name: 'Lights and switches with no cable between them', obs: false },
  'w:other-cores': { name: 'Cables with other cores than the switching needs', obs: false },
  'w:spare-cable': { name: 'Cables the switching does not use', obs: false },
  'w:unreached': { name: 'Lights that no cable reaches', obs: false },
  'w:few-cores': { name: 'Cables with few cores', obs: false },
  pu: { name: 'On a circuit, with no cable to them', obs: false },
  nw: { name: 'Not wired to a circuit yet', obs: false },

  ac: { name: 'Equipment in poor order' },
  ad: { name: 'Equipment that is overdue', obs: false },
  ap: { name: 'Failed appliance tests', obs: 'C2' },
}

/** What a card of many of a kind is called. What is found of a circuit or a board on a certificate has the name that it has on a job. */
export const kindSaid = ({ kind, many }: Pick<Fault, 'kind' | 'many'>): string =>
  many ?? LOOK[kind as LookKind]?.name ?? (KIND[kind] ?? KIND[kind.replace(/^c:/, 't:')] ?? KIND[kind.replace(/^c:/, 'b:')])?.name ?? 'Others like this'

/** What it is written up as: an observation with this code, or, where it is not about the wiring, a plain note. */
export function writtenAs(f: Pick<Fault, 'kind' | 'level' | 'group'>): 'C2' | 'C3' | 'FI' | false {
  if (f.group === 'cert') return false
  return LOOK[f.kind as LookKind]?.obs ?? KIND[f.kind]?.obs ?? (f.level === 'fail' ? 'C2' : 'C3')
}

// ───────────────────────── One circuit ─────────────────────────

/** Findings that come of comparing a reading with the length drawn. */
const BY_LENGTH = new Set(['ring-length', 'r1r2-high'])
/** The box of a schedule that each finding about the readings is about. Those that are only out of place say theirs themselves. */
const BOX: Record<string, string> = {
  'ring-line': 'r1', 'ring-length': 'r1', 'ring-neutral': 'rn', 'ring-differ': 'rn', 'ring-earth': 'r2', 'ring-ratio': 'r2', 'r1r2-open': 'r1r2', 'r1r2-high': 'r1r2', 'r2-open': 'r2only',
  zs: 'zs', 'zs-rcd': 'zs', 'zs-open': 'zs', 'zs-old': 'zs', irLL: 'irLL', irLE: 'irLE', 'rcd-ms': 'rcdMs', polarity: 'pol', 'rcd-btn': 'rcdBtn', 'afdd-btn': 'afdd',
}
/** What only a certificate has said of it. On a job the first two cannot be, and the design checks have the rest, or work them out. */
const NOT_ON_A_JOB = new Set(['dev-type', 'max-zs', 'tt-time', 'ka', 'cable', 'ring-dev', 'rcd-ac'])
/** Which design checks say the same of a circuit in other words, and know more of it. It goes with the one that says it, so that an answer to either is an answer to both, on the job and on its certificates. */
const BY_DESIGN: Record<string, readonly string[]> = { ka: ['breaking'], cable: ['capacity', 'ring-20', 'size'], 'ring-dev': ['ring-32'], 'rcd-ac': ['ev-rcd', 'type-ac'] }
/** Design checks that are never listed, as something else here says the same of each thing it is about, and where that is. */
const SAID_ELSEWHERE = new Set(['no-length', 'unreached', 'tt-high'])

/**
 * A fault as a rule has it. `at`: the item it is at, in place of the words for where that is, as a room may be given another name
 * without anything on the circuit changing. `of`: what it is about, where another rule may speak of the very same thing.
 */
type Said = Omit<Fault, 'where'> & { where?: string; at?: Put & { buildingId: ID; levelId: ID }; of?: string }

const ohms = (n: number | undefined) => (n === undefined ? '—' : readingText('ohm', n, 2))

/** What the checks and the readings say of one circuit. Kept with its result, so that a figure typed on one circuit does not go through all the others again. */
const circuitFaults = oncePer((p: Project, r: CircuitResult): Said[] => {
  const out: Said[] = []
  const c = r.circuit
  const title = circuitTitle(p, c)
  const pts = pointsOf(p, c.id)
  const item = (n: NodeRef) => (n.t === 'b' ? p.boards.find((x) => x.id === n.id) : pts.find((x) => x.id === n.id))
  const base = { title, circuitId: c.id, color: c.color, where: r.board?.name ?? '', target: { t: 'circuit', id: c.id } as Target }
  const box = (col: string) => `${c.id}:${col}`
  const now = (fix: (own: Circuit, d: Project) => void) => (d: Project) => {
    const own = d.circuits.find((x) => x.id === c.id)
    if (own) fix(own, d)
  }

  // what the fault finder makes of the readings along the run
  const f = locateFault(p, r)
  if (f.kind !== 'ok' && f.kind !== 'nodata') {
    const pt = pts.find((x) => x.id === f.pointIds[0])
    const low = f.kind === 'low'
    const target: Target = pt ? { t: 'point', id: pt.id } : !low && f.cableIds[0] ? { t: 'cable', id: f.cableIds[0] } : base.target
    out.push({ ...base, key: `f:${c.id}`, kind: `f:${f.kind}`, of: box('r1r2'), measured: f.kind !== 'open' && !f.apart, level: low ? 'warn' : 'fail', group: 'test', text: f.text, ...(low ? {} : { cableIds: f.cableIds }), at: pt, target, mark: { of: [...f.cableIds, ...f.pointIds], n: figures(f.text) } })
  }

  // the readings, and what is only out of place among them
  const line = lineOn(p, r)
  const odd = oddReadings(line)
  const found = findings(p, r).filter((x) => x.level !== 'pass' && x.text !== f.text)
  const had = new Set(found.map((x) => x.code))
  for (const x of found) {
    // the lengths drawn and the reading at the board are figures of their own: they are in its words
    const mark = BY_LENGTH.has(x.code) || x.code === 'zs-old' ? undefined : (odd.find((o) => o.code === x.code)?.mark ?? readingMark(x.code, line))
    out.push({ ...base, key: findingKey(c.id, x), kind: `t:${x.code}`, of: box(BOX[x.code] ?? x.code), measured: r.lengthSource === 'model' && BY_LENGTH.has(x.code), level: x.level as Fault['level'], group: 'test', text: x.text, mark, ...(x.code === 'zs-old' ? { fix: { label: 'Work it out again', do: now((own, d) => void takeCalcZs(d, own)) } } : {}) })
  }
  for (const x of odd) {
    if (had.has(x.code) || NOT_ON_A_JOB.has(x.code)) continue
    out.push({ ...base, key: findingKey(c.id, x), kind: `t:${x.code}`, of: box(x.col), measured: x.measured, level: x.level, group: 'test', text: x.text, reg: x.reg, mark: x.mark, ...(x.code === 'cpc-big' ? { fix: { label: 'Swap them', do: now((own) => void ([own.csa, own.cpc] = [own.cpc, own.csa])) } } : {}) })
  }

  for (const row of legRows(p, r)) {
    if (row.status === 'none' || row.status === 'ok') continue
    const name = `${nodeName(p, row.from)} to ${nodeName(p, row.to)}`
    out.push({
      ...base,
      key: `l:${row.cable.id}`, kind: `l:${row.status}`,
      // the fault finder's line is about this very cable
      of: f.cableIds.length === 1 && f.cableIds[0] === row.cable.id && row.status !== 'low-ir' ? box('r1r2') : undefined,
      measured: row.status === 'high',
      level: 'fail',
      group: 'test',
      title: `${title} — ${name}`,
      text: row.status === 'open' ? 'This leg reads open circuit end to end.' : row.status === 'low-ir' ? `Insulation resistance on this leg is ${row.cable.test?.ir} MΩ — below the ${IR_MIN_MOHM} MΩ minimum.` : `This leg reads ${ohms(row.excess)} Ω above what its ${row.length.toFixed(1)} m should — suspect a joint or damage along it.`,
      cableIds: [row.cable.id],
      at: item(row.to),
      target: { t: 'cable', id: row.cable.id },
    })
  }

  // the design, which has only the lengths to go by where somebody has not measured
  const fed = p.boards.filter((b) => b.fedBy === c.id)
  const about = (code: string, level: string): string | undefined =>
    code === 'zs' || code === 'zs-rcd' ? box('zs') : code === 'design-current' && fed.length === 1 ? `demand:${fed[0].id}` : code === 'type-ac' && level === 'info' ? `ac:${c.boardId}` : undefined
  const checks = [...r.issues, ...r.away].filter((x) => !SAID_ELSEWHERE.has(x.code))
  for (const x of checks) {
    const also = odd.filter((o) => checks.find((q) => BY_DESIGN[o.code]?.includes(q.code)) === x).map((o): Fault => ({ ...base, key: findingKey(c.id, o), kind: `t:${o.code}`, level: o.level, group: 'test', text: o.text, reg: o.reg, mark: o.mark }))
    out.push({ ...base, key: issueKey(c.id, x), kind: issueKind(x), of: about(x.code, x.level), measured: x.measured, level: x.level, group: 'design', text: x.text, reg: x.reg, mark: x.mark, ...(also.length ? { also } : {}) })
  }

  const exp = expectations(p, r)
  // the circuit's own figure is the worst of these: said of the circuit, it is said of the point that it was read at
  const [worst, turned] = [c.test.zs === undefined ? undefined : pts.find((x) => onlyMeasured(x.test).zs === c.test.zs), c.test.polarity === false ? pts.find((x) => x.test.polarity === false) : undefined]
  for (const pt of pts) {
    const say = (x: Pick<Said, 'key' | 'kind' | 'level' | 'group' | 'text' | 'mark' | 'of'>) => out.push({ ...base, title: `${pt.label || kindName(pt.kind)} — ${title}`, where: '', at: pt, target: { t: 'point', id: pt.id }, ...x })
    const at = onlyMeasured(pt.test).zs
    const zs = judgeZs(r, at)
    if (zs) say({ key: `pz:${pt.id}`, kind: 'pz', level: zs.level, group: 'test', text: zs.text, mark: readingMark(zs.code, { ...line, zs: at }), of: pt === worst ? box('zs') : undefined })
    if (pt.test.polarity === false) say({ key: `pp:${pt.id}`, kind: 'pp', level: 'fail', group: 'test', text: 'Polarity is recorded as incorrect here.', mark: {}, of: pt === turned ? box('pol') : undefined })
    if (!exp.get(nodeKey({ t: 'p', id: pt.id }))?.connected && !isBehindPanel(r, pt.id)) say({ key: `pu:${pt.id}`, kind: 'pu', level: 'warn', group: 'unfinished', text: 'On this circuit, but no cable reaches it from the board.', mark: {}, of: `reach:${pt.id}` })
  }
  return out
})

// ───────────────────────── The lights ─────────────────────────

interface Joined {
  of: Map<ID, Cable[]>
  at: Map<ID, Cable[]>
}
const joined = new WeakMap<Cable[], Joined>()
/** The cables of each circuit, and those that come to each item or board, in the order they are in. */
const cablesOf = (all: Cable[]): Joined =>
  kept(joined, all, () => {
    const out: Joined = { of: new Map(), at: new Map() }
    const put = (m: Map<ID, Cable[]>, id: ID, k: Cable) => (m.has(id) ? m.get(id)!.push(k) : m.set(id, [k]))
    for (const k of all) {
      put(out.of, k.circuitId, k)
      for (const id of new Set([k.a.id, k.b.id])) put(out.at, id, k)
    }
    return out
  })

const ids = new WeakMap<Point[], Map<ID, Point>>()
const pointsBy = (all: Point[]) => kept(ids, all, () => new Map(all.map((x) => [x.id, x])))

/** What was last said of the wiring of each lighting circuit of a job, with everything that it goes by. That is let go of with the job: it has hold of whole buildings. */
let wiring = { job: '', said: new Map<ID, { drawn: unknown[]; from: unknown[]; said: LightingIssue[] }>() }
const alike = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, i) => x === b[i])
/** What is wrong with the wiring of a circuit, worked out again only when something it goes by has changed. */
function wiringIssues(p: Project, c: Circuit): LightingIssue[] {
  if (!isLighting(c)) return []
  if (!Object.isFrozen(p)) return lightingIssues(p, c.id)
  // the one thing about a circuit that its wiring never goes by is what it reads
  const own = Object.entries(c).flatMap((x) => (x[0] === 'test' ? [] : x))
  const drawn = [...own, p.points, p.cables, p.switching, p.boards, p.buildings, p.ground]
  if (wiring.job !== p.id) wiring = { job: p.id, said: new Map() }
  const was = wiring.said.get(c.id)
  // nothing at all has been drawn since: a reading was typed, or something else on the job
  if (was && alike(was.drawn, drawn)) return was.said
  const { of, at } = cablesOf(p.cables)
  const by = pointsBy(p.points)
  const pts = pointsOf(p, c.id)
  const mine = of.get(c.id) ?? []
  // what stands at the ends of its cables, and the cables that come to what is on it, whichever circuit they are of
  const ends = new Set(mine.flatMap((k) => [k.a, k.b]).flatMap((n) => (n.t === 'p' ? [n.id] : [])))
  const far = [...ends].flatMap((id) => (by.get(id) && by.get(id)!.circuitId !== c.id ? [by.get(id)!] : []))
  const near = [...pts, ...far]
  const stands = new Set([...near, ...p.boards.filter((b) => b.id === c.boardId)].map((x) => x.buildingId))
  const round = p.buildings.filter((b) => stands.has(b.id))
  // out of doors how far apart two lights are goes by how high the ground is under each of them
  const from = [...own, p.switching, p.boards, pts.length, ...near, mine.length, ...mine, ...near.flatMap((x) => at.get(x.id) ?? []), ...round, round.some((b) => b.grounds) && p.ground]
  if (was && alike(was.from, from)) {
    was.drawn = drawn
    return was.said
  }
  const said = lightingIssues(p, c.id)
  wiring.said.set(c.id, { drawn, from, said })
  return said
}

// ───────────────────────── The whole job ─────────────────────────

/** Everything that any of the rules says, whatever has been answered to it. Of a job that is kept for its certificates there is only what those say. */
function everything(p: Project, certs: readonly Fault[]): Said[] {
  if (p.only) return [...certs]
  const out: Said[] = []
  const res = calcAll(p)

  // what only shows with the circuits of a board side by side, and what it says once for all of them
  const sides: Said[] = []
  const once = new Set<string>()
  for (const b of p.boards) {
    const on = p.circuits.filter((c) => c.boardId === b.id && res.has(c.id)).sort((a, c) => a.way - c.way)
    if (on.length < 3) continue
    const { odd, better } = oddBoard(on.map((c) => ({ no: circuitRef(p, c), id: c.id, x: lineOn(p, res.get(c.id)!) })), reading(zeAt(p, b)))
    for (const [i, codes] of better) for (const code of codes) once.add(findingKey(on[i].id, { code }))
    // two circuits on one way are found in the drawing
    for (const o of odd) if (o.code !== 'twice') sides.push({ key: `b:${b.id}:${o.code}`, kind: `b:${o.code}`, level: o.level, group: 'test', title: b.name, text: o.text, at: b, target: { t: 'board', id: b.id }, mark: o.mark })
  }

  for (const c of p.circuits) {
    const r = res.get(c.id)
    if (!r) continue
    for (const f of circuitFaults(p, r)) if (!once.has(f.key)) out.push(f)
    for (const x of wiringIssues(p, c)) {
      // a light with no switch, or a two-way switch by itself, is how some are meant to be
      if (x.level === 'info') continue
      const pt = x.pointId ? p.points.find((q) => q.id === x.pointId) : undefined
      out.push({
        title: circuitTitle(p, c), circuitId: c.id, color: c.color, key: wireKey(c.id, x), kind: wireKind(x), level: x.level, group: 'wiring', text: x.text, where: r.board?.name ?? '', at: pt,
        target: pt ? { t: 'point', id: pt.id } : x.cableId ? { t: 'cable', id: x.cableId } : { t: 'circuit', id: c.id },
        cableIds: x.cableId ? [x.cableId] : undefined,
        of: pt && (x.code === 'unreached' || x.code === 'no-cable') ? `reach:${pt.id}` : undefined,
      })
    }
  }
  out.push(...sides)

  for (const x of looksOf(p)) out.push({ ...x, group: LOOK[x.kind].group, of: x.target.t === 'board' && OF_BOARD[x.kind] ? `${OF_BOARD[x.kind]}:${x.target.id}` : undefined })

  for (const pt of p.points) {
    // aerial, data and bell points are extra-low voltage, and earthing is not wired from a way: they never go on a circuit
    if (pt.circuitId || !familyOf(pt.kind)) continue
    out.push({ key: `nw:${pt.id}`, kind: 'nw', level: 'info', group: 'unfinished', title: pt.label || kindName(pt.kind), text: 'Not wired to a circuit yet.', at: pt, target: { t: 'point', id: pt.id }, mark: {} })
  }

  for (const o of p.observations) {
    if (o.resolved || o.code === 'NOTE') continue
    const c = o.circuitId ? p.circuits.find((x) => x.id === o.circuitId) : undefined
    const s = obsSubject(p, o)
    out.push({
      key: `o:${o.id}`, kind: 'o',
      // with no code yet nobody has said how much it matters
      level: !o.code ? 'info' : o.code === 'C3' ? 'warn' : 'fail',
      group: 'observation',
      title: o.where || s?.name || (c ? c.name : 'Observation'),
      text: o.text || 'No description yet.',
      where: s?.where ?? '',
      code: o.code,
      circuitId: o.circuitId,
      color: c?.color,
      target: o.x !== undefined && o.buildingId ? { t: 'obs', id: o.id } : undefined,
    })
  }

  const today = todayHere()
  for (const a of p.assets) {
    // furniture is never dated or tested
    if (a.plain) continue
    const target: Target = a.pointId ? { t: 'point', id: a.pointId } : a.boardId ? { t: 'board', id: a.boardId } : { t: 'asset', id: a.id }
    const base = { title: [a.tag, a.name].filter(Boolean).join(' '), at: a as Said['at'], target, color: ASSET_CATEGORY[a.category]?.color, group: 'asset' as const }
    if (a.condition === 'defective') out.push({ ...base, key: `ac:${a.id}`, kind: 'ac', level: 'fail', text: 'Recorded as defective.', mark: { of: [a.condition] } })
    else if (a.condition === 'poor') out.push({ ...base, key: `ac:${a.id}`, kind: 'ac', level: 'warn', text: 'Recorded as in poor condition.', mark: { of: [a.condition] } })
    if (a.nextDue && a.nextDue < today) out.push({ ...base, key: `ad:${a.id}`, kind: 'ad', level: 'warn', text: `Service or inspection was due on ${fmtDate(a.nextDue)}.`, mark: { of: [a.nextDue] } })
    const last = a.pat[0] // the newest is kept first
    if (last && last.result === 'fail') out.push({ ...base, key: `ap:${a.id}`, kind: 'ap', level: 'fail', text: 'Failed its last appliance test.', mark: { of: [last.date] } })
  }

  // what the job has said already is not said again by its certificate
  const said = new Set(out.flatMap((x) => [x.key, ...(x.also ?? []).map((y) => y.key)]))
  for (const f of certs) if (!said.has(f.key)) out.push(f.kind === 'c:twice' && f.target?.t === 'board' ? { ...f, of: `twice:${f.target.id}` } : f)
  return out
}
/** What another rule may say of the very same board. */
const OF_BOARD: Partial<Record<LookKind, string>> = { 'b:demand': 'demand', 'b:twice': 'twice', rt: 'ac' }

const RANK: Record<Fault['level'], number> = { fail: 0, warn: 1, info: 2 }

/**
 * Where two rules speak of the same thing at the same place the more serious of them is said, or the first where neither is, and
 * it answers for the others. One that only names the circuit takes the place from another that knows where on it that is.
 */
function eachOnce(all: readonly Said[]): Said[] {
  const by = new Map<string, Said[]>()
  for (const x of all) if (x.of) by.set(x.of, [...(by.get(x.of) ?? []), x])
  const gone = new Set<Said>()
  const stands = new Map<Said, Said>()
  for (const same of by.values()) {
    if (same.length < 2) continue
    const first = same.reduce((a, b) => (RANK[b.level] < RANK[a.level] ? b : a))
    // several of one kind are about several things: only another kind says it over again
    const rest = same.filter((x) => x.kind !== first.kind)
    if (!rest.length) continue
    const placed = first.target?.t === 'circuit' ? rest.find((x) => x.target?.t === 'point' || x.target?.t === 'cable') : undefined
    for (const x of rest) gone.add(x)
    stands.set(first, { ...first, ...(placed ? { title: placed.title, where: placed.where, at: placed.at, target: placed.target, cableIds: first.cableIds ?? placed.cableIds } : {}), also: [...(first.also ?? []), ...rest.flatMap(lines)] })
  }
  return stands.size ? all.flatMap((x) => (gone.has(x) ? [] : [stands.get(x) ?? x])) : [...all]
}
const plain = ({ at: _at, of: _of, ...x }: Said): Fault => ({ ...x, where: x.where ?? '' })
/** It, and what else says the same as it does, each by itself. */
const lines = (x: Said): Fault[] => {
  const { also = [], ...own } = plain(x)
  return [own, ...also]
}

/** What has been said back to it, and whether it is as it was then. */
function answerTo(p: Project, f: Fault): Pick<Fault, 'was' | 'bare'> & { fine?: boolean } {
  const on = f.cert && !f.cert.job ? p.certificates.find((c) => c.id === f.cert!.id) : p
  if (!on || f.must) return {}
  const how = standing(on, f)
  const was = on.checked?.[f.key]
  // one that is to be put right is only right as it is where somebody says why
  if (how !== 'open') return how === 'changed' ? { was } : f.level === 'fail' && !was!.why ? { was, bare: true } : { was, fine: true }
  // a certificate says it of the same circuit in other words, and it was answered there
  const there = f.group === 'design' ? f.also?.find((x) => x.circuitId === f.circuitId && x.kind.startsWith('t:') && NOT_ON_A_JOB.has(x.kind.slice(2)) && standing(p, x) === 'checked') : undefined
  const said = there && p.checked![there.key]
  return said ? { was: said, ...(f.level === 'fail' && !said.why ? { bare: true } : { fine: true }) } : {}
}

/** How everything stands: open, looked at and right as it is, written up as an observation or a note, and put away. */
export interface Lots {
  on: Fault[]
  checked: Fault[]
  written: Fault[]
  away: Fault[]
}

const NONE: readonly Fault[] = []
/** With what its certificates have to say, and without: whoever asks for the one does not have the other worked out again. */
const sorted = new WeakMap<Project, { alone?: Lots; both?: { certs: readonly Fault[]; lots: Lots } }>()

/**
 * Everything on the job that wants looking at, worst first, in the lots that it stands in. Worked out once for each state of the
 * job. `certs`: what its certificates have to say, from whoever has gone through them. There is nothing here for a customer: what
 * they have is what the certificate says.
 */
export function sortFaults(p: Project, certs: readonly Fault[] = NONE): Lots {
  const had = sorted.get(p)
  const hit = !certs.length ? had?.alone : had?.both?.certs === certs ? had.both.lots : undefined
  if (hit) return hit
  const lots = p.shared ? { on: [], checked: [], written: [], away: [] } : standings(p, everything(p, certs))
  if (Object.isFrozen(p)) sorted.set(p, certs.length ? { ...had, both: { certs, lots } } : { ...had, alone: lots })
  return lots
}

function standings(p: Project, all: readonly Said[]): Lots {
  const lots: Lots = { on: [], checked: [], written: [], away: [] }
  const whereOf = (it: Said['at']) => {
    if (!it) return ''
    const b = p.buildings.find((x) => x.id === it.buildingId)
    const l = b?.levels.find((x) => x.id === it.levelId)
    return placeWords(p, b, l, roomNameAt(l, it))
  }
  const full = (x: Said): Fault => {
    const f = plain(x)
    return x.at ? { ...f, where: whereOf(x.at) || f.where } : f
  }
  // what has been put away is out of the way before anything is said once: it never hides another that is still wanted
  const left: Said[] = []
  for (const x of all) {
    if (isAway(p, x.key, x.kind, x.measured)) lots.away.push(full(x))
    else left.push(x)
  }
  const wrote = new Map<string, Fault['written']>()
  for (const n of p.notebook ?? []) if (n.from && !n.done) wrote.set(n.from, { t: 'note', id: n.id })
  for (const o of p.observations) if (o.from && !o.resolved) wrote.set(o.from, { t: 'obs', id: o.id })
  for (const x of eachOnce(left)) {
    const f = full(x)
    // it may be under the name of another that says the same: worked out from the lengths and written up, and then measured as well
    const written = [f, ...(f.also ?? []).filter((y) => y.level === f.level)].flatMap((y) => wrote.get(y.key) ?? [])[0]
    if (written) {
      lots.written.push({ ...f, written })
      continue
    }
    const { fine, ...said } = answerTo(p, f)
    lots[fine ? 'checked' : 'on'].push(said.was ? { ...f, ...said } : f)
  }
  for (const lot of Object.values(lots) as Fault[][]) lot.sort((a, b) => RANK[a.level] - RANK[b.level])
  return lots
}

/** The open ones: every fault, failed check and loose end that nobody has answered yet, worst first. */
export const siteFaults = (p: Project, certs?: readonly Fault[]): Fault[] => sortFaults(p, certs).on
/** The ones that somebody has looked at and says are right as they are. */
export const checkedFaults = (p: Project, certs?: readonly Fault[]): Fault[] => sortFaults(p, certs).checked
/** The ones that are written up, as an observation or a note: that is what is still to deal with, and not these. */
export const writtenFaults = (p: Project, certs?: readonly Fault[]): Fault[] => sortFaults(p, certs).written
/** The ones that are still so, but have been put away. */
export const awayFaults = (p: Project, certs?: readonly Fault[]): Fault[] => sortFaults(p, certs).away

/** How many of them are to be put right or to be checked. Those written down by hand are counted with the notes. */
export const stillOpen = (list: readonly Fault[]): number => list.reduce((n, f) => n + (f.level !== 'info' && f.group !== 'observation' ? 1 : 0), 0)

// ───────────────────────── Cards of a kind ─────────────────────────

/** A card of the list: one fault, or all of those that are the same thing in many places. */
export interface Card {
  key: string
  all: Fault[]
}

/** So many of a kind are still read one by one. */
const FEW = 3

/** One that has something of its own to say stays by itself, as one does that has changed since it was looked at. */
const ofAKind = (f: Fault) => (f.group === 'observation' || f.was ? f.key : `${f.level} ${f.kind}`)
/** Those that the same person ticked on the same day, and for the same reason. */
export const sameAnswer = (f: Fault): string => [f.kind, f.was?.by, f.was?.at.slice(0, 10), f.was?.why].join(' ')

/**
 * More than a few of a kind are one card, which stands where the first of them would: eight plots alike are one thing to look at.
 * So are design checks, and what is said on a certificate, in the very same words of several. `like`: what those that go together have the same.
 */
export function cardsOf(list: readonly Fault[], like: (f: Fault) => string = ofAKind): Card[] {
  const by = new Map<string, Fault[]>()
  for (const f of list) by.set(like(f), [...(by.get(like(f)) ?? []), f])
  const done = new Set<string>()
  return list.flatMap((f): Card[] => {
    const all = by.get(like(f))!
    const same = /^[cd]:/.test(f.kind) && all.every((x) => x.text === f.text)
    if (all.length <= FEW && !(same && all.length > 1)) return [{ key: f.key, all: [f] }]
    if (done.has(like(f))) return []
    done.add(like(f))
    return [{ key: like(f), all }]
  })
}
