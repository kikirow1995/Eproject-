// What belongs together among the boxes of a part: the size of the earthing conductor with what it is made of, and not beside that of
// the bonding. Each group has a name, and under it a box goes by what is left of its label once the name has said the rest. The paper
// has each group in lines of its own with its name at the left, and the screen has the name over them. The boxes themselves are in the
// forms, and a box that is in none of these stands by itself where the form has it.

import type { FieldDef, FormDef, SectionDef } from './schema'

/** A box of a group: what it is kept under, what it goes by there ('' where the name of the group says it all, '=' where it is as in the form), and how wide it is, in twelfths of the line. */
type Box = [id: string, says: string, w?: FieldDef['w'] | 5]
/** With no name to it they stand by themselves, and only how wide they are is said. */
type Named = [name: string, ...boxes: Box[]]

const DEVICE: Named = ['Supply protective device', ['supplyBs', 'BS (EN)', 3], ['supplyType', 'Type', 3], ['supplyRating', 'Rated current', 3], ['supplyKa', 'Breaking capacity', 3]]
const ELECTRODE: Named = ['Installation earth electrode', ['electrodeType', 'Type (rod, tape etc.)', 6], ['electrodeLocation', 'Location', 6], ['electrodeRa', 'Resistance to earth', 6], ['electrodeMethod', 'Method of measurement', 6]]
const CONDUCTORS: Named[] = [
  ['Earthing conductor', ['earthMaterial', 'Material', 4], ['earthCsa', 'csa', 4], ['earthVerified', 'Connection/continuity verified', 4]],
  ['Main protective bonding conductors', ['bondMaterial', 'Material', 4], ['bondCsa', 'csa', 4], ['bondVerified', 'Connection/continuity verified', 4]],
]
const BONDED: Box[] = [['bondWater', 'Water installation pipes', 4], ['bondGas', 'Gas installation pipes', 4], ['bondOil', 'Oil installation pipes', 4], ['bondSteel', 'Structural steel', 4], ['bondLightning', 'Lightning protection', 4], ['bondOther', 'Other (specify)', 4]]
const ALARM: Named[] = [
  ['System', ['fireCategory', 'Category', 12], ['zones', 'Number of zones / loops', 6], ['devices', 'Number of detectors / call points / sounders', 6]],
  ['Control and indicating equipment', ['panel', 'Make / model', 6], ['panelLocation', 'Location', 6]],
]
const LIGHTING: Named = ['System', ['elType', 'Type', 4], ['elDuration', 'Rated duration', 4], ['elCount', 'Luminaires and signs', 4], ['elMode', 'Mode of operation', 12], ['elModeOther', 'Other mode of operation: what it is', 12]]
const ARRAY: Named[] = [
  ['PV array', ['pvWhere', 'Location', 8], ['pvRated', 'Rated power (d.c.)', 4], ['pvModules', 'Modules (make / model / number)', 12]],
  ['Inverter', ['pvInverter', 'Make / model / number', 8], ['pvAc', 'Rated a.c. output', 4]],
  ['Battery storage', ['pvStorage', 'Make / model / capacity', 12]],
]
const EXCEPTIONS: Named = ['Permitted exceptions (Regulation 411.3.3)', ['permittedExceptions', 'Details, if any', 12], ['riskAssessment', 'Risk assessment attached, where additional protection by RCD has been omitted', 12]]
const EXISTING: Named = ['The existing installation', ['existingComments', 'Comments, including any defects observed in it (Regulation 644.1.2)', 12]]
const SCHEDULES: Named = ['Schedules attached (number)', ['schedInspections', 'Schedules of inspections', 6], ['schedTests', 'Schedules of test results', 6]]
const AGED: Named = ['Age and alterations', ['wiringAge', 'Estimated age of wiring system', 4], ['alterations', 'Evidence of additions/alterations', 4], ['alterationsAge', 'If yes, estimated age', 4]]

/** By the part they are in, or by the form and the part where more than one form has a part that goes by that, and by the cut of the form where it has more than one. */
const GROUPS: Record<string, Named[]> = {
  supply: [
    ['Earthing arrangement', ['earthing', '', 12]],
    ['Supply and live conductors', ['acdc', 'Nature of supply', 4], ['liveConductors', 'Number and type of live conductors', 8], ['dcWires', 'Number of live conductors (DC)', 8], ['liveOther', 'Other live conductors: what they are', 12], ['supplies', 'Number of supplies', 4], ['polaritySupply', 'Supply polarity confirmed', 8]],
    ['Supply parameters', ['u', 'Nominal voltage U', 4], ['u0', 'Nominal voltage U0 (line to earth)', 4], ['freq', 'Nominal frequency', 4], ['ipf', 'Prospective fault current Ipf', 4], ['ze', 'External earth fault loop impedance Ze', 4], ['zeHow', 'Ze and Ipf obtained by', 4]],
    DEVICE,
    ['Other sources of supply', ['otherSources', 'As detailed on attached schedule', 12]],
  ],
  particulars: [
    ['Means of earthing', ['meansEarthing', '', 12]],
    ELECTRODE,
    ['Maximum demand (load)', ['maxDemand', '', 6], ['maxDemandBasis', 'Given as', 6]],
    ...CONDUCTORS,
    ['Bonding of extraneous-conductive-parts', ...BONDED],
    ['Main switch / switch-fuse / circuit-breaker / RCD', ['mainLocation', 'Location', 6], ['mainBs', 'BS (EN)', 6], ['mainPoles', 'Number of poles', 4], ['mainRating', 'Current rating', 4], ['mainVoltage', 'Voltage rating', 4]],
    ['Fuse or overcurrent device', ['mainFuse', 'Rating or setting', 4], ['mainType', 'Type of device', 4], ['mainKa', 'Breaking capacity', 4]],
    ['If an RCD main switch', ['mainRcdType', 'RCD type', 4], ['mainIdn', 'Rated residual operating current IΔn', 4], ['mainDelay', 'Rated time delay', 4], ['mainTime', 'Measured operating time', 6], ['mainRcdKa', 'Breaking capacity', 6]],
  ],
  'eic/design': [
    ['Departures from BS 7671, as amended', ['departures', 'Design (Regulations 120.3, 133.1.2, 133.1.3 and 133.5)', 12], ['departuresConstruction', 'Construction (the same regulations)', 12], ['departuresInspection', 'Inspection and testing (the same regulations)', 12]],
    EXCEPTIONS,
    ['Design', ['designShared', 'Responsibility for it divided between two designers', 12]],
    ['Next inspection', ['nextInspection', 'Recommended by the designer(s), after an interval of not more than', 12]],
    SCHEDULES,
  ],
  'eic:one/design': [
    ['Departures from BS 7671, as amended', ['departures', 'Details (Regulations 120.3, 133.1.2, 133.1.3 and 133.5)', 12]],
    EXCEPTIONS,
    ['Next inspection', ['nextInspection', 'Recommended after an interval of not more than', 12]],
    SCHEDULES,
  ],
  'sseg/client': [['', ['clientName', '', 12], ['clientPhone', '', 4], ['clientMobile', '', 4], ['clientEmail', '', 4], ['clientAddress', '', 12]]],
  'eic/installation': [['The existing installation', ['existingComments', 'Comments (for additions and alterations — Regulation 644.1.2)', 12]]],
  'meiwc/works': [['Departures from BS 7671', ['departures', 'Details, if any, for the circuit altered or extended (Regulations 120.3, 133.1.2, 133.1.3 and 133.5)', 12]], EXCEPTIONS, EXISTING],
  'meiwc-many/work': [['Departures from BS 7671', ['departures', 'Details, if any, for the circuits altered or extended (Regulations 120.3, 133.1.2, 133.1.3 and 133.5)', 12]], EXCEPTIONS, EXISTING],
  'eicr/reason': [['Date of inspection and testing', ['inspDateFrom', '', 6], ['inspDateTo', 'To, where it took more than a day', 6]]],
  'eicr/installation': [AGED, ['Earlier records', ['recordsAvailable', 'Installation records available (Regulation 651.1)', 6], ['lastInspection', 'Date of last inspection', 6]]],
  'eicr/schedules': [['Schedules attached (number)', ['schedInspections', 'Inspection schedules', 6], ['schedTests', 'Schedules of test results', 6]]],

  earthing: [
    ['System earthing', ['earthing', 'Arrangement', 6], ['ze', 'Zdb, earth fault loop impedance at the board supplying the circuit(s)', 6]],
    ['Earthing conductor', ['earthPresent', 'Present and adequate', 6], ['earthCsa', 'csa', 6]],
    ['Main protective bonding', ['bondCsa', 'csa', 4], ...BONDED],
  ],
  circuit: [
    ['Distribution board', ['dbRef', 'Reference', 4], ['dbWhere', 'Location and type', 8]],
    ['Circuit', ['circuitNo', 'Number', 4], ['circuitRef', 'Description', 8]],
    ['Wiring', ['refMethod', 'Installation reference method', 6], ['wiringType', 'Type of wiring', 6], ['liveCsa', 'Live conductors', 4], ['cpcCsa', 'cpc', 4], ['ring', 'Ring final circuit', 4]],
    ['Overcurrent protective device', ['devBs', 'BS (EN)', 4], ['devType', 'Type', 4], ['devRating', 'Rating', 4], ['devKa', 'Breaking capacity', 6], ['maxZs', 'Maximum permitted Zs', 6]],
    ['RCD', ['rcdType', 'Type (N/A where there is no RCD)', 4], ['rcdBs', 'BS (EN)', 4], ['rcdRating', 'Rating', 4], ['rcdIdn', 'Rated residual operating current IΔn', 6], ['rcdDelay', 'Rated time delay', 6]],
    ['AFDD', ['afddFitted', 'Fitted', 4], ['afddBs', 'BS (EN)', 4], ['afddRating', 'Rating', 4]],
    ['SPD', ['spdFitted', 'Protecting the circuit', 4], ['spdBs', 'BS (EN)', 4], ['spdType', 'Type', 4]],
  ],
  'meiwc/readings': [
    ['Test instrument', ['instMft', 'Serial number(s)', 12]],
    ['Continuity of the protective conductor', ['r1r2', 'R1+R2', 6], ['r2', 'R2, where R1+R2 was not measured', 6]],
    ['Continuity of the ring final circuit', ['ringR1', 'r1 (line)', 4], ['ringRn', 'rn (neutral)', 4], ['ringR2', 'r2 (cpc)', 4]],
    ['Insulation resistance', ['irV', 'Test voltage', 4], ['irLL', 'Live – live', 4], ['irLE', 'Live – earth', 4]],
    ['Polarity and earth fault loop impedance', ['polarity', 'Polarity satisfactory', 6], ['zs', 'Maximum measured Zs', 6]],
    ['RCD', ['rcdMs', 'Disconnection time at IΔn', 6], ['rcdBtn', 'Test button satisfactory', 6]],
    ['AFDD', ['afddBtn', 'Test button satisfactory (not all AFDDs have one)', 12]],
    ['SPD', ['spdOk', 'Functionality confirmed (not all SPDs have a visible indicator)', 12]],
  ],

  'visual/supply': [
    ['Earthing', ['earthing', 'System arrangement', 6], ['meansEarthing', 'Means of earthing', 6]],
    ELECTRODE,
    DEVICE,
    ['Condition', ['earthCondition', 'Earthing conductor', 6], ['metCondition', 'Main earthing terminal (MET)', 6]],
    ['Bonding of extraneous-conductive-parts', ['bondWater', 'Water installation pipes', 6], ['bondGas', 'Gas installation pipes', 6], ['bondOil', 'Oil installation pipes', 6], ['bondOther', 'Other (specify)', 6]],
  ],
  'visual/particulars': [
    ['Consumer unit', ['dbWhere', 'Location and type', 8], ['cuCondition', 'Overall condition', 4]],
    ['Main switch', ['mainSwitch', 'Type', 6], ['mainSwitchOther', 'What it is', 6]],
    ['Overcurrent protective devices', ['cuDevices', 'Kinds', 8], ['cuBreakers', 'Circuit-breakers: type', 4], ['cuDevicesOther', 'Other: what they are', 12]],
    ['RCD', ['cuRcd', 'RCD protection', 4], ['cuRcdBs', 'BS (EN)', 4], ['cuRcdIdn', 'Rated residual operating current IΔn', 4]],
  ],
  'visual/summary': [AGED],
  report: [['The report', ['reportNo', 'Number', 4], ['reportInspected', 'Date of the inspection', 4], ['reportDate', 'Date of the report', 4], ['reportBy', 'Inspected by', 12]]],

  'fire-design/system': ALARM,
  'fire-install/system': ALARM,
  'fire-commission/system': ALARM,
  'fire-accept/system': ALARM,
  'fire-verify/system': ALARM,
  'fire-service/system': ALARM,
  'fire-modify/system': ALARM,
  'fire-devices/system': ALARM,
  'fire-commission/readings': [['Readings', ['spl', 'Lowest sound pressure level recorded', 12], ['battery', 'Standby battery capacity fitted', 6], ['standby', 'Standby duration provided', 6]]],
  'fire-service/visit': [['The visit', ['visitDate', 'Date of the inspection and servicing', 6], ['visitType', 'Type of visit', 6], ['visitCovers', 'This visit covers', 12]]],
  'fire-service/summary': [
    ['How the system was left', ['systemOperational', 'System left fully operational', 4], ['defectsReported', 'Outstanding defects reported to the responsible person', 8], ['logEntered', 'Work carried out and faults identified entered in the system log book', 12]],
    ['False alarms', ['falseAlarms', 'Number in the past 12 months', 6], ['falseAlarmRate', 'Per 100 automatic fire detectors per annum', 6]],
  ],
  'fire-domestic-service/installation': [['The visit', ['visitDate', 'Date', 6], ['visitType', 'Type of visit', 6], ['visitTypeOther', 'Other type of visit: what it was', 12]]],

  'el-completion/system': [LIGHTING],
  'el-small/system': [LIGHTING],
  'el-existing/system': [LIGHTING],
  'el-monthly/system': [LIGHTING],
  'el-devices/system': [LIGHTING],
  'el-periodic/system': [
    [LIGHTING[0], ...(LIGHTING.slice(1) as Box[]), ['autoTest', 'Automatic test system fitted', 6], ['commissioned', 'Date the system was commissioned', 6]],
    ['Manufacturer', ['systemMaker', 'Name', 8], ['systemMakerPhone', 'Telephone', 4]],
    ['Installer', ['systemInstaller', 'Name', 8], ['systemInstallerPhone', 'Telephone', 4]],
  ],

  charger: [
    ['Equipment', ['evMake', 'Make', 6], ['evModel', 'Model', 6], ['evSerial', 'Serial number', 6], ['evCount', 'Number of charging points', 6]],
    ['Rating and mode', ['evRating', 'Rating', 6], ['evMode', 'Charging mode', 6], ['evRatingOther', 'Other rating: what it is', 12]],
    ['Smart charging', ['evSmart', 'Functionality set up and explained', 6], ['evSmartRegs', 'Statement of compliance (Smart Charge Points Regulations 2021)', 6]],
  ],
  'ev/supply': [
    ['Supply', ['earthing', 'Earthing arrangement', 4], ['evPhases', 'Phases', 4], ['evLooped', 'Looped with another property', 4]],
    ['Supply protective device', ['supplyBs', 'BS (EN)', 4], ['supplyType', 'Type', 4], ['supplyRating', 'Rated current', 4]],
    ['Demand and load', ['maxDemand', 'Assessed maximum demand including the charge point', 6], ['evLoad', 'Load curtailment / load management fitted', 6], ['evLoadHow', 'Load management: what it measures, and what it is set to', 12]],
    ['Network operator', ['evDno', 'Notified / approval obtained', 4], ['evDnoDate', 'Date notified / approved', 4], ['evDnoRef', 'Their reference', 4], ['dno', 'Distribution network operator', 6], ['mpan', 'Supply number (MPAN)', 6]],
  ],
  protection: [
    ['Circuit', ['circuitRef', 'Supplying circuit', 6], ['devRating', 'Protective device', 6], ['liveCsa', 'Cable', 6], ['evCert', 'Certificate number for the circuit', 6]],
    ['RCD protection', ['evRcd', '', 12], ['evRcdOther', 'Other: what it is', 12]],
    ['Open-circuit PEN conductor', ['evPen', 'Protection against it', 12], ['electrodeRa', 'Earth electrode resistance (where installed)', 12]],
  ],

  'pv/installation': [['Inspection and tests', ['pvVerify', 'The certificate is for', 6], ['visitDate', 'Date', 6], ['pvWhere', 'Location of the array', 6], ['circuitsTested', 'Circuits tested', 6]]],
  'pv/system': [...ARRAY, ['Commissioning and the network', ['pvCommissioned', 'Date of commissioning', 4], ['evDno', 'DNO notified (G98) or approval obtained (G99)', 8], ['dno', 'Distribution network operator', 6], ['mpan', 'Supply number (MPAN)', 6]]],
  'pv-array/installation': ARRAY,
  'pv-array/visit': [['Instruments', ['instMft', 'Multifunction or PV tester', 6], ['instIrr', 'Irradiance meter', 6]]],
  'pv-inspect/installation': ARRAY,
  'pv-check/installation': ARRAY,
  'pv-handover/installation': [['System', ['pvType', 'Type of system', 12], ['pvRated', 'Rated power (d.c.)', 4], ['pvAc', 'Inverter rated a.c. output', 4], ['pvCommissioned', 'Date of commissioning', 4]]],
  yield: [['Energy in a year', ['pvYield', 'Supplied by the system', 6], ['pvYieldBy', 'Worked out by', 6], ['pvKk', 'Kk', 4], ['pvShade', 'Shading factor (SF)', 4], ['pvSelf', 'Expected to be used on site', 4]]],
  meter: [['PV meter', ['meterKind', 'Kind', 4], ['meterSerial', 'Serial number', 4], ['meterReading', 'Reading on the test date', 4]]],

  'danger/installation': [['Where and when', ['dangerWhere', 'Specific location', 12], ['dangerDate', 'Date found', 6], ['dangerTime', 'Time found', 6]]],
  what: [
    ['Circuit or equipment', ['circuitRef', 'What is isolated', 6], ['equipmentWhere', 'Where it is', 6]],
    ['Point of isolation', ['dbRef', 'Board and device', 6], ['isoWhere', 'Where it is', 6]],
  ],
  isolated: [
    ['Isolation', ['isoDate', 'Date', 4], ['isoTime', 'Time', 4], ['isoHandedTo', 'Handed over for the work to', 4], ['isoHow', 'How it was isolated', 12], ['isoHowOther', 'Other way of isolating it', 12]],
    ['Lock and key', ['isoLock', 'Lock or tag number', 6], ['isoKey', 'Key held by', 6]],
    ['Locks and notices', ['isoLocksAt', 'Safety locks have been fitted at', 6], ['isoNoticesAt', 'Caution notices posted at', 6]],
  ],
  'handover/work': [['The visit', ['jobDate', 'Date', 4], ['jobArrive', 'Arrived', 4], ['jobLeave', 'Left', 4], ['jobDone', 'The work is', 6], ['jobRef', '=', 6]]],
  'pat/instruments': [
    ['Test instrument', ['instMake', 'Make and model', 12], ['instMft', 'Serial number', 6], ['instCal', 'Last calibrated or checked', 6]],
    ['How it was set', ['instEarth', 'Earth continuity tested at', 12], ['instIr', 'Insulation tested at, unless the list says otherwise', 12]],
  ],
  'pat/summary': [['Items', ['patTested', 'Tested', 3], ['patPassed', 'Passed', 3], ['patFailed', 'Failed', 3], ['patLeft', 'Not tested', 3]]],

  // what there is to say of each board, over its circuits
  boards: [
    ['Distribution board', ['name', 'Designation', 4], ['location', 'Location', 4], ['suppliedFrom', 'Supplied from', 4], ['phases', 'No. of phases', 4]],
    ['At the board', ['zdb', 'Zdb', 3], ['ipf', 'Ipf', 3], ['polarity', 'Supply polarity confirmed', 3], ['phaseSeq', 'Phase sequence confirmed', 3]],
    ['Supply device', ['ocpdBs', 'BS (EN)', 4], ['ocpdType', 'Type', 4], ['ocpdRating', 'Rating', 4]],
    ['RCD', ['rcdBs', 'BS (EN)', 3], ['rcdType', 'Type', 3], ['rcdRating', 'Rating', 3], ['rcdIdn', 'IΔn', 3]],
    ['SPD', ['spdType', 'Type(s)', 6], ['spdStatus', 'Status indicator checked', 6]],
  ],
}

export interface Grouped {
  /** Not set for boxes that stand by themselves. */
  name?: string
  boxes: { f: FieldDef; says: string; w: number }[]
}

/** The boxes of a part in their groups, in the order the form has them in: a group stands where the first of it did. */
export function groupsOf(form: Pick<FormDef, 'id' | 'variant'>, sec: Pick<Extract<SectionDef, { kind: 'fields' }>, 'id'>, fields: readonly FieldDef[]): Grouped[] {
  const named = GROUPS[`${form.id}:${form.variant}/${sec.id}`] ?? GROUPS[`${form.id}/${sec.id}`] ?? GROUPS[sec.id] ?? []
  const has = new Map(fields.map((f) => [f.id, f]))
  const out: Grouped[] = []
  const done = new Set<string>()
  for (const f of fields) {
    if (done.has(f.id)) continue
    const [name, ...boxes] = named.find(([, ...those]) => those.some(([id]) => id === f.id)) ?? ['']
    const those = boxes.flatMap(([id, says, w]) => (has.has(id) ? [{ f: has.get(id)!, says: name && says !== '=' ? says : has.get(id)!.label, w: w ?? has.get(id)!.w ?? 6 }] : []))
    if (!those.length) those.push({ f, says: f.label, w: f.w ?? 6 })
    for (const b of those) done.add(b.f.id)
    const last = out.at(-1)
    if (!name && last && !last.name) last.boxes.push(...those)
    else out.push({ ...(name ? { name } : {}), boxes: those })
  }
  return out
}
/** Every box that is named in a group, for the test that looks for ones that no form has. */
export const allGroups = (): [at: string, name: string, ids: string[]][] => Object.entries(GROUPS).flatMap(([at, list]) => list.map(([name, ...boxes]): [string, string, string[]] => [at, name, boxes.map(([id]) => id)]))
