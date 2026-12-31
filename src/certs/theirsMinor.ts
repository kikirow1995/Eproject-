// Theirs for smaller work, and what goes with a job: Minor Works, the visual report, danger and isolation. See theirs.ts.

import { firm, pick, r, signed, type Grid, type Kind, type Line } from './theirs'
import { BOARD_GRIDS, BOARD_LINES, HEAD_LINES } from './theirsCircuits'

const TOP = /^$/
const [WORKS, SOUND, WAY1, RESULTS] = [/^description of the minor/, /^presence and adequacy/, /^circuit details/, /^test results/]
/** What both of them have: who it is for, the earthing and bonding, and whoever signs. */
const MW: Line[] = [
  r(TOP, /^certificate number/, 'number'), r(WORKS, /^client address/, 'clientName+clientAddress'), r(WORKS, /^installation address/, 'siteAddress'), r(WORKS, /^details of departures/, 'departures+permittedExceptions'), r(WORKS, /^date/, 'dateCompleted', 'date'), r(WORKS, /^risk/, 'riskAssessment', 'yes'), r(WORKS, /^comments/, 'existingComments'),
  ...pick(SOUND, 'earthing', [/^tn-s$/, 'TN-S'], [/^tn-c-s ?\(pme\)$/, 'TN-C-S (PME)'], [/^tn-c-s ?\(pnb\)$/, 'TN-C-S (PNB)'], [/^tt$/, 'TT'], [/^tn-c$/, 'TN-C'], [/^it$/, 'IT']), r(SOUND, /^earth fault loop/, 'ze', 'unit'), r(SOUND, /^earthing conductor/, 'earthPresent', 'yes'),
  r(SOUND, /water$/, 'bondWater', 'tick'), r(SOUND, /^gas/, 'bondGas', 'tick'), r(SOUND, /^oil/, 'bondOil', 'tick'), r(SOUND, /^structural/, 'bondSteel', 'tick'), r(SOUND, /^other/, 'bondOther'),
  ...signed(/^declaration/, 'declarant'), ...firm(),
]
/** The one for a single circuit has that circuit and its readings on the page itself. */
const ONE_WAY: Line[] = [
  r(WORKS, /^description/, 'extent'), r(WAY1, /^db reference/, 'dbRef'), r(WAY1, /^db location/, 'dbWhere'), r(WAY1, /^circuit number/, 'circuitNo'), r(WAY1, /^circuit description/, 'circuitRef'), r(WAY1, /^installation reference/, 'refMethod'), r(WAY1, /^live/, 'liveCsa', 'unit'), r(WAY1, /^cpc/, 'cpcCsa', 'unit'),
  r(WAY1, /^bs ?\(en\)/, 'devBs'), r(WAY1, /^type$/, 'devType', 'text', { nth: 0 }), r(WAY1, /^rating$/, 'devRating', 'unit', { nth: 0 }), r(WAY1, /^breaking/, 'devKa', 'unit'), r(WAY1, /^rcd: bs/, 'rcdBs'), r(WAY1, /^type$/, 'rcdType', 'text', { nth: 1 }), r(WAY1, /^rating$/, 'rcdRating', 'unit', { nth: 1 }),
  r(WAY1, /^rated residual/, 'rcdIdn', 'unit'), r(WAY1, /^rated time/, 'rcdDelay', 'unit'), r(WAY1, /^afdd/, 'afddBs'), r(WAY1, /^rating$/, 'afddRating', 'unit', { nth: 2 }), r(WAY1, /^spd/, 'spdBs'), r(WAY1, /^type$/, 'spdType', 'text', { nth: 2 }),
  r(RESULTS, /^r 1 \+/, 'r1r2', 'unit'), r(RESULTS, /^or r 2/, 'r2', 'unit'), r(RESULTS, /^r 1 -/, 'ringR1', 'unit'), r(RESULTS, /^r n/, 'ringRn', 'unit'), r(RESULTS, /^r 2 -/, 'ringR2', 'unit'), r(RESULTS, /^test voltage/, 'irV', 'unit'), r(RESULTS, /^live - live/, 'irLL', 'unit'), r(RESULTS, /^live - earth/, 'irLE', 'unit'),
  r(RESULTS, /^polarity/, 'polarity', 'yes'), r(RESULTS, /^maximum measured/, 'zs', 'unit'), r(RESULTS, /^rcd disconnection/, 'rcdMs', 'unit'), r(RESULTS, /^satisfactory test/, 'rcdBtn', 'yes'), r(RESULTS, /^afdd/, 'afddBtn', 'yes'), r(RESULTS, /^spd/, 'spdOk', 'yes'),
]

const [SUM, SEEN, NEXT, SAID, ORIGIN, UNIT, BATH, WIRED, TRIED] = [/^summary of/, /^observations/, /^next inspection/, /^declaration/, /^origin of/, /^consumer unit/, /^location containing/, /^wiring system/, /^operational tests/]
const LOOK_ROUND: Line[] = [
  ...HEAD_LINES, r(/^details of the installation/, /^installation address/, 'siteAddress'), r(SUM, /^general condition/, 'generalCondition'), r(SUM, /^approximate age/, 'wiringAge', 'unit'), r(SUM, /^evidence/, 'alterations', 'yes'),
  r(SEEN, /^there are no/, 'obs:none', 'tick'), r(SEEN, /^the following/, 'obs:some', 'tick'), r(SEEN, /for items$/, 'obs:counted'), r(NEXT, /^i recommend/, 'nextInspectionDate'), ...pick(NEXT, 'nextKind', [/^full periodic/, 'Full periodic, with tests'], [/^visual/, 'Visual']),
  ...pick(SAID, 'overall', [/^visually not/, 'SATISFACTORY'], [/^unsatisfactory/, 'UNSATISFACTORY']), ...signed(SAID, 'inspector'), ...firm(),
  ...pick(ORIGIN, 'earthing', [/^tn-s$/, 'TN-S'], [/^tn-c-s$/, 'TN-C-S'], [/^tt$/, 'TT']), r(ORIGIN, /^bs ?\(en\)/, 'supplyBs'), r(ORIGIN, /^type$/, 'supplyType', 'text', { under: /^primary/ }), r(ORIGIN, /^rated/, 'supplyRating', 'unit'), r(ORIGIN, /^short-circuit/, 'supplyKa', 'unit'),
  ...pick(ORIGIN, 'meansEarthing', [/^distributor/, "Distributor's facility"], [/^earthing electrode/, 'Installation earth electrode']), r(ORIGIN, /^type$/, 'electrodeType', 'text', { under: /^means/ }), r(ORIGIN, /^location/, 'electrodeLocation'), r(ORIGIN, /^earthing conductor/, 'earthCondition'), r(ORIGIN, /^met/, 'metCondition'),
  r(ORIGIN, /^water/, 'bondWater', 'tick'), r(ORIGIN, /^gas/, 'bondGas', 'tick'), r(ORIGIN, /^oil/, 'bondOil', 'tick'), r(ORIGIN, /^other/, 'bondOther', 'tick', { is: 'Other' }),
  // one tick of theirs stands for two standards, so it is taken over in the words it has there
  r(UNIT, /^main switch/, 'mainSwitch'), r(UNIT, /^circuit-breakers/, 'cuBreakers'), ...pick(UNIT, 'cuDevices', [/^bs 3036/, 'Rewirable fuses (BS 3036)'], [/^bs 1361/, 'Cartridge fuses (BS 1361)']), r(UNIT, /^bs 88/, 'cuDevicesOther', 'tick', { is: 'BS 88 / BS EN 60898' }),
  r(UNIT, /^rcd \(bs/, 'cuRcdBs'), r(UNIT, /^rcd \(/, 'cuRcdIdn', 'unit'), r(UNIT, /^overall/, 'cuCondition'),
  r(UNIT, /^schedule/, 'chk:cuNotices:1', 'tick'), r(UNIT, /^label for rcd/, 'chk:cuNotices:2', 'tick'), r(UNIT, /^label for next/, 'chk:cuNotices:3', 'tick'), r(UNIT, /^label for mixed/, 'chk:cuNotices:4', 'tick'),
  r(BATH, /^supplementary/, 'chk:bathroom:1', 'tick'), r(BATH, /^all final/, 'chk:bathroom:2', 'tick'), r(WIRED, /^type/, 'wiringSystem'), r(WIRED, /^condition/, 'wiringCondition'),
  r(TRIED, /^rcd/, 'chk:tried:1', 'tick'), r(TRIED, /^functional/, 'chk:tried:2', 'tick'), r(TRIED, /^main switch/, 'chk:tried:3', 'tick'), r(TRIED, /^smoke/, 'chk:tried:4', 'tick'),
]
/**
 * The final circuits have the same twelve lines in the same order as ours. What each came to is a tick under one of five headings
 * there and one answer here: the heading over the tick is that answer, but for a letter or two.
 */
const CAME = [/^satisfactory/, /^urgent attention/, /^improvement/, /^further investigation/, /^does not comply/]
const CIRCUITS: Grid = { sec: /^final circuits/, to: 'tbl:finals', cols: [[/^$/, 'what'], ...CAME.map((head): [RegExp, string] => [head, 'result']), [/^observations/, 'notes']] }

const [WRONG, DID, TODO] = [/^details of the dangerous/, /^immediate action/, /^further urgent/]
/** Where it is and where in the place it is are one box there: the address has room for both. */
const DANGERS: Line[] = [...HEAD_LINES, r(/^address and specific/, /^address and/, 'siteAddress'), r(WRONG, /^dangerous condition/, 'dangerWhat'), r(DID, TOP, 'dangerAction'), r(TODO, TOP, 'dangerNext'), ...signed(/contractor/, 'engineer'), ...signed(/^receipt/, 'customer'), ...firm()]

const EQUIPMENT = /^details of the equipment/
const LOCKED_OFF: Line[] = [
  ...HEAD_LINES, r(/^details of the installation/, /^installation address/, 'siteAddress'), r(EQUIPMENT, /^time/, 'isoTime'), r(EQUIPMENT, /^location/, 'equipmentWhere'), r(EQUIPMENT, /^equipment/, 'circuitRef'), r(EQUIPMENT, /^safety locks have/, 'isoLocksAt'), r(EQUIPMENT, /^caution notices/, 'isoNoticesAt'),
  ...pick(EQUIPMENT, 'isoHow', [/^fuses/, 'Fuses removed'], [/^isolator/, 'Isolator in the OFF position'], [/^mcb/, 'Circuit-breaker (MCB) in the OFF position'], [/^safety locks fitted/, 'Safety locks fitted'], [/^tags/, 'Tags fitted']),
  r(/^comments on/, TOP, 'isoComments'), ...signed(/^declaration of handover/, 'engineer'), ...firm(),
]

export const THEIRS_MINOR: Kind[] = [
  {
    title: /^minor electrical installation multiple works$/,
    form: 'meiwc-many',
    // five descriptions, each on a line of its own
    lines: [...[1, 2, 3, 4, 5].map((n) => r(WORKS, new RegExp(`^${n}\\)$`), `tbl:works#${n - 1}:what`)), ...MW, ...BOARD_LINES],
    grids: BOARD_GRIDS,
  },
  { title: /^minor electrical installation works$/, form: 'meiwc', lines: [...MW, ...ONE_WAY] },
  { title: /^domestic visual condition report$/, form: 'visual', lines: LOOK_ROUND, grids: [{ sec: SEEN, to: 'observations' }, CIRCUITS] },
  { title: /^electrical danger notification$/, form: 'danger', lines: DANGERS, grids: [{ sec: WRONG, to: 'chk:risks' }] },
  { title: /^electrical isolation certificate$/, form: 'isolation', lines: LOCKED_OFF },
]
