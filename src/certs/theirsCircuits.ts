// The forms of theirs for BS 7671 that have circuits on them, and the extra sheets that go with those: see theirs.ts.

import { firm, firmOf, pick, r, signed, type Grid, type Kind, type Line } from './theirs'

const [TOP, CLIENT, PLACE, SUPPLY, PARTS] = [/^$/, /^details of the (client|person ordering)/, /^details (and extent )?of the installation( which is the subject| address|$)/, /^supply characteristics/, /^particulars of/]
const [ROD, SWITCH, FUSE, RCD, EARTH, BOND] = [/installation earth electrode/, /^main switch/, /^if overcurrent/, /^if rcd/, /^earthing conductor/, /^main protective bonding/]

/** The top of nearly every form of theirs: its number, and who it is for. */
export const HEAD_LINES: Line[] = [r(TOP, /^certificate number/, 'number'), r(CLIENT, /^client/, 'clientName'), r(CLIENT, /^address$|^$/, 'clientAddress')]
/** The supply, and the particulars of the installation. */
const FROM: Line[] = [
  ...pick(SUPPLY, 'earthing', [/^tn-s$/, 'TN-S'], [/^tn-c-s ?\(pme\)$/, 'TN-C-S (PME)'], [/^tn-c-s ?\(pnb\)$/, 'TN-C-S (PNB)'], [/^tn-c-s$/, 'TN-C-S'], [/^tt$/, 'TT'], [/^tn-c$/, 'TN-C'], [/^it$/, 'IT']),
  ...pick(SUPPLY, 'liveConductors', [/^1-phase/, '1-phase, 2-wire'], [/^2-phase/, '2-phase, 3-wire'], [/^3-phase \(3/, '3-phase, 3-wire'], [/^3-phase \(4/, '3-phase, 4-wire']), r(SUPPLY, /^other$/, 'liveOther'),
  ...pick(SUPPLY, 'acdc', [/^ac$/, 'AC'], [/^dc$/, 'DC']), ...pick(SUPPLY, 'dcWires', [/^2-wire$/, '2-wire'], [/^3-wire$/, '3-wire']), r(SUPPLY, /^number of supplies/, 'supplies'),
  r(SUPPLY, /^nominal voltage/, 'u/u0', 'unit'), r(SUPPLY, /^nominal frequency/, 'freq', 'unit'), r(SUPPLY, /^prospective fault/, 'ipf', 'unit'), r(SUPPLY, /^external earth fault/, 'ze', 'unit'), r(SUPPLY, /polarity/, 'polaritySupply', 'yes'),
  r(SUPPLY, /^bs ?\(en\)/, 'supplyBs'), r(SUPPLY, /^type$/, 'supplyType'), r(SUPPLY, /^rated current/, 'supplyRating', 'unit'), r(SUPPLY, /^(breaking|short.circuit) capacity/, 'supplyKa', 'unit'),
  ...pick(PARTS, 'meansEarthing', [/^distributor.s facility/, "Distributor's facility"], [/^installation earth electrode/, 'Installation earth electrode']), r(PARTS, /^type$/, 'electrodeType'), r(PARTS, /^location$/, 'electrodeLocation', 'text', { under: ROD }),
  r(PARTS, /^(electrode )?resistance/, 'electrodeRa', 'unit'), r(PARTS, /^method of measurement/, 'electrodeMethod'), r(PARTS, /^maximum demand/, 'maxDemand', 'unit'),
  r(PARTS, /^location$/, 'mainLocation', 'text', { under: SWITCH }), r(PARTS, /^bs ?\(en\)/, 'mainBs'), r(PARTS, /^number of poles/, 'mainPoles'), r(PARTS, /^current rating/, 'mainRating', 'unit'), r(PARTS, /^voltage rating/, 'mainVoltage', 'unit'),
  r(PARTS, /^device type/, 'mainType'), r(PARTS, /^(fuse ?\/ ?)?device rating/, 'mainFuse', 'unit'), r(PARTS, /^breaking capacity/, 'mainKa', 'unit', { under: FUSE }), r(PARTS, /^breaking capacity/, 'mainRcdKa', 'unit', { under: RCD }),
  r(PARTS, /^rcd type/, 'mainRcdType'), r(PARTS, /^rated residual/, 'mainIdn', 'unit'), r(PARTS, /^rated time delay/, 'mainDelay', 'unit'), r(PARTS, /^measured operating/, 'mainTime', 'unit'),
  r(PARTS, /^conductor material/, 'earthMaterial', 'text', { under: EARTH }), r(PARTS, /^csa/, 'earthCsa', 'unit', { under: EARTH }), r(PARTS, /^connection/, 'earthVerified', 'yes', { under: EARTH }),
  r(PARTS, /^conductor material/, 'bondMaterial', 'text', { under: BOND }), r(PARTS, /^csa/, 'bondCsa', 'unit', { under: BOND }), r(PARTS, /^connection/, 'bondVerified', 'yes', { under: BOND }),
  r(PARTS, /^to water/, 'bondWater', 'tick'), r(PARTS, /^to gas/, 'bondGas', 'tick'), r(PARTS, /^to oil/, 'bondOil', 'tick'), r(PARTS, /^to structural/, 'bondSteel', 'tick'), r(PARTS, /^to lightning/, 'bondLightning', 'tick'), r(PARTS, /^to other/, 'bondOther'),
]
const [BOARD, KIT, TESTER] = [/^distribution board details/, /^details of test instruments/, /^tested by/]
/** The page of circuits: the board, the testers and whoever tested. */
export const BOARD_LINES: Line[] = [
  r(BOARD, /^db/, 'board:name'), r(BOARD, /^location/, 'board:location'), r(BOARD, /^supplied from/, 'board:suppliedFrom'), r(BOARD, /^no\.? of phases/, 'board:phases'), r(BOARD, /ocpd: bs/, 'board:ocpdBs'), r(BOARD, /^type$/, 'board:ocpdType', 'text', { nth: 0 }), r(BOARD, /^rating\/setting/, 'board:ocpdRating', 'unit'),
  ...pick(BOARD, 'board:spdType', [/^t1$/, 'T1'], [/^t2$/, 'T2'], [/^t3$/, 'T3'], [/^n\/a$/, 'N/A']), r(BOARD, /^status indicator/, 'board:spdStatus', 'yes'),
  r(BOARD, /^rcd: bs/, 'board:rcdBs'), r(BOARD, /^type$/, 'board:rcdType', 'text', { nth: 1 }), r(BOARD, /^rating$/, 'board:rcdRating', 'unit'), r(BOARD, /^rated residual/, 'board:rcdIdn', 'unit'),
  r(BOARD, /polarity/, 'board:polarity', 'yes'), r(BOARD, /phase sequence/, 'board:phaseSeq', 'yes'), r(BOARD, /^zs at/, 'board:zdb', 'unit'), r(BOARD, /^[il]pf at/, 'board:ipf', 'unit'),
  // the old ones say which board it is again over its circuits
  r(/^schedule of circuit details/, /^(db reference|location|supplied from)/, 'board:again'),
  r(KIT, /^multi/, 'instMft'), r(KIT, /^insulation/, 'instInsulation'), r(KIT, /^continuity/, 'instContinuity'), r(KIT, /^earth electrode/, 'instElectrode'), r(KIT, /^earth fault/, 'instLoop'), r(KIT, /^rcd/, 'instRcd'),
  ...(['name', 'position', 'signature', 'date'] as const).map((p) => r(TESTER, new RegExp(`^${p}$`), `boards:by:${p}`)),
]
const WAYS = /^schedule of circuit details/
/** The circuits, and what the letter O is among the types of wiring under them. */
export const BOARD_GRIDS: Grid[] = [{ sec: WAYS, head: /circuit number/, to: 'circuits' }, { sec: WAYS, head: /^o - other/, to: 'board:other' }]

const [DESIGN, BUILT, TESTED, WHERE] = [/^design/, /^construction/, /^inspection and testing/, /^details of the installation which|^details of the installation$/]
const EIC: Line[] = [
  ...HEAD_LINES, r(PLACE, /^installation address/, 'siteAddress'), r(PLACE, /^extent of/, 'extent'), ...pick(PLACE, 'workType', [/^new installation/, 'New installation'], [/^(adding|addition) to/, 'Addition to an existing installation'], [/^alteration to/, 'Alteration to an existing installation']),
  r(/^comments on existing/, /^comments/, 'existingComments'), r(/^next inspection/, /recommend that/, 'nextInspection'),
  r(DESIGN, /^details of departures/, 'departures'), r(BUILT, /^details of departures/, 'departuresConstruction'), r(TESTED, /^details of departures/, 'departuresInspection'), r(DESIGN, /^details of permitted/, 'permittedExceptions'), r(DESIGN, /^risk assessment/, 'riskAssessment', 'yes'),
  // one signature for all three
  ...signed(/^design, construction/, 'inspection'), ...signed(DESIGN, 'design2', { nth: 1 }), ...signed(DESIGN, 'design', { nth: 0 }), ...signed(BUILT, 'construction'), ...signed(TESTED, 'inspection'),
  ...FROM, ...(['design', 'design2', 'construction', 'inspection'] as const).flatMap((who, nth) => firmOf(who, /contractor/, { nth, among: 4 })), ...firm(), ...BOARD_LINES,
]
const EICR: Line[] = [
  ...HEAD_LINES, r(/^reason/, /^reason/, 'reason'), r(/^reason/, /^date on which/, 'inspDateFrom', 'date'), r(WHERE, /^installation address/, 'siteAddress'), r(WHERE, /^occupier/, 'occupier'),
  ...pick(WHERE, 'premises', [/domestic$/, 'Domestic'], [/^commercial/, 'Commercial'], [/^industrial/, 'Industrial']), r(WHERE, /^other$/, 'premisesOther'),
  r(WHERE, /^estimated age/, 'wiringAge', 'unit'), r(WHERE, /^evidence of/, 'alterations', 'yes'), r(WHERE, /^if yes/, 'alterationsAge', 'unit'), r(WHERE, /^installation records/, 'recordsAvailable', 'yes'), r(WHERE, /^date of last/, 'lastInspection', 'date'),
  r(/^extent and lim/, /^(details of those parts|extent)/, 'extent'), r(/^extent and lim/, /^agreed lim/, 'agreedLimitations'), r(/^extent and lim/, /^agreed with/, 'agreedWith'), r(/^extent and lim/, /^operational/, 'operationalLimitations'),
  r(/^summary/, /^overall/, 'overall'), r(/^recommendation/, /recommend that/, 'nextInspectionDate', 'date'), r(/^recommendation/, /^for the following/, 'nextReason'), r(/^general condition/, /^general/, 'generalCondition'),
  r(/^observations/, /^(no remedial|there are no items)/, 'obs:none', 'tick'), r(/^observations/, /^the following/, 'obs:some', 'tick'), r(/^observations/, /for items$/, 'obs:counted'), ...signed(/^declaration/, 'inspector'), ...signed(/^inspection schedule/, 'inspector'), ...FROM, ...firm(), ...BOARD_LINES,
]
const SEEN = /^observations/
/** What was found, and the little table that counts the codes. */
const FOUND: Grid[] = [{ sec: SEEN, head: /^observations/, to: 'observations' }, { sec: SEEN, to: 'codes' }]
/** The schedule of a report. What an item of one's own is goes in a column beside what it came to. */
const schedule = (sec: string, lines?: Grid['lines']): Grid => ({ sec: /^inspection schedule/, to: `chk:${sec}`, cols: [[/outcome/, 'chk'], [/description/, 'say']], lines })
const [EIC_GRIDS, EICR_GRIDS]: Grid[][] = [[{ sec: /^schedule of inspections/, to: 'chk:insp' }, ...BOARD_GRIDS], [schedule('insp'), ...FOUND, ...BOARD_GRIDS]]

export const THEIRS_CIRCUITS: Kind[] = [
  { title: /^electrical installation condition report for the private rented/, form: 'eicr:rented', lines: EICR, grids: EICR_GRIDS },
  { title: /^electrical installation condition report (- |for )?(up to|domestic)|^domestic electrical installation condition report/, form: 'eicr', lines: EICR, grids: EICR_GRIDS },
  { title: /^electrical installation condition report$/, form: 'eicr:full', lines: EICR, grids: [schedule('inspFull', [[/felv/, 'F3.2'], [/regardless of depth \(table/, '6.14.4']]), ...FOUND, ...BOARD_GRIDS] },
  { title: /^(domestic )?electrical installation certificate$/, panel: /^design, construction, inspection/, form: 'eic:one', lines: EIC, grids: EIC_GRIDS },
  { title: /^(domestic )?electrical installation certificate$/, form: 'eic', lines: EIC, grids: EIC_GRIDS },
  // the extra sheets: the one for a board has no title of its own
  { title: /^$/, panel: BOARD, form: 'sheet-board', lines: BOARD_LINES, grids: BOARD_GRIDS },
  { title: /^continuation for deviations$/, form: 'sheet-deviations', lines: [], grids: [{ sec: /^details of deviations/, to: 'tbl:deviations', cols: [[/^declaration/, 'decl'], [/^clause/, 'clause'], [/^details/, 'detail']] }] },
  { title: /^continuation for general comments$/, form: 'sheet-comments', lines: [r(/^general comments/, /^general comments/, 'comments')] },
  { title: /^continuation for observations/, form: 'sheet-observations', lines: [r(SEEN, /for items$/, 'obs:counted')], grids: FOUND },
]
