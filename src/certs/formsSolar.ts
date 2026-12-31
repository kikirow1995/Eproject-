// Solar panels and what tells the network operator about them.

import { a, any, CLIENT, clientBoxes, d, it, items, nextOne, OPERATOR, place, sel, sign, t, yn } from './formKit'
import { PASS_FAIL } from './schedules'
import type { CheckItem, ColumnDef, FieldDef, FormDef, SectionDef } from './schema'

const PV_STANDARD = 'BS EN 62446-1 · BS 7671 Section 712'

// ───────── What more than one of them has ─────────

const quiet = (f: FieldDef): FieldDef => ({ ...f, quiet: true })
const wide = (f: FieldDef, w: FieldDef['w']): FieldDef => ({ ...f, w })

// The system is the same one on all of them, so what is put down on the first of them is there on the next.
const RATED = t('pvRated', 'Rated power (d.c.)', 4, { unit: 'kWp' })
const MODULES = t('pvModules', 'Modules (make / model / number)', 8)
const INVERTER = t('pvInverter', 'Inverter(s) (make / model / number)', 8)
const OUTPUT = t('pvAc', 'Inverter rated a.c. output', 4, { unit: 'kW' })
const STORAGE = t('pvStorage', 'Battery storage (make / model / capacity)', 8)
/** What it is made of, on the reports that go with its certificate: printed where it is known. */
const MADE_OF = [wide(RATED, 2), wide(MODULES, 4), wide(INVERTER, 3), wide(STORAGE, 3)].map(quiet)

const WHERE = t('pvWhere', 'Location of the array', 4, { placeholder: 'e.g. Rear roof, facing south' })
const CIRCUITS = t('circuitsTested', 'Circuits tested', 4)
const verification = (paper: 'certificate' | 'report') => yn('pvVerify', `The ${paper} is for`, 4, ['Initial verification', 'Periodic verification'], { ask: true, need: 'should' })

const TESTER = t('instMft', 'Multifunction or PV tester', 6, { hint: 'Its serial or asset number.' })
const SUN_METER = t('instIrr', 'Irradiance meter', 6, { quiet: true })
const result = (of: string, w: FieldDef['w']) => sel('overall', `Result of the ${of}`, ['SATISFACTORY', 'UNSATISFACTORY'], w, { need: 'should' })
const COMMENTS = a('comments', 'Comments', { usual: 'None' })
/** What there is to say of a report. What has to be put right is only asked of one that came out badly, and then it always is. */
const REMARKS = [a('defects', 'What has to be put right', { w: 6, ask: true, need: 'should', when: 'overall=UNSATISFACTORY' }), wide(COMMENTS, 6)]
// the front page works the day out where only the interval is given
const NEXT = nextOne('I/We recommend that this installation is further inspected and tested after an interval of not more than', '5 years').map((f) => (f.id === 'nextVisit' ? quiet(f) : f))

/** What is looked at both for the inspection report and for the check list, said the same way on both. */
const SAME = {
  air: 'Ventilation provided behind the array to prevent overheating and fire risk',
  rust: 'Array frame and material corrosion proof',
  fixed: 'Array frame correctly fixed and stable; roof fixings weatherproof',
  entry: 'Cable entry weatherproof',
  settings: 'Inverter protection settings programmed to G98 or G99',
  labels: 'All circuits, protective devices, switches and terminals suitably labelled',
  diagram: 'Single line wiring diagram displayed on site',
  shown: 'Inverter protection settings and installer details displayed on site',
  shutdown: 'Emergency shutdown procedure displayed on site',
  isolator: 'Main a.c. isolator clearly labelled',
  signs: 'All signs and labels suitably affixed and durable',
}

/** Where the strings have a report of their own, the certificate gives its number and does not say it all again. With an inverter on each module there are none. */
const APART = 'In a report of their own'
const NO_STRINGS = 'None, with micro-inverters'
const HERE = `stringsIn!=${APART}|${NO_STRINGS}`

/** What to test the insulation of a string with, and what is good enough. Only for whoever is doing it. */
const STRING_HELP = 'Insulation resistance goes by Voc at STC × 1.25. Below 120 V: test at 250 V, at least 0.5 MΩ. Up to 500 V: test at 500 V, at least 1 MΩ. Up to 1000 V: test at 1000 V, at least 1 MΩ. A tester that joins the two poles gives one reading: put it under both. In steady sun, strings that are the same should read within about 5 % of one another.'

const CARE = 'having exercised reasonable skill and care when carrying out'
const LIABLE = 'The extent of liability of the signatory or signatories is limited to the work described above.'

// ───────── The certificate ─────────

export const PV: FormDef = {
  id: 'pv',
  title: 'Solar PV System — Verification Certificate',
  short: 'Solar PV',
  prefix: 'PV',
  standard: PV_STANDARD,
  category: 'EV, solar and storage',
  description: 'System data, d.c. inspection and string-by-string test results for a grid-connected PV system.',
  aka: ['solar PV system verification certificate', 'PV verification', 'solar panels', 'photovoltaic', 'commissioning', 'IEC 62446'],
  sections: [
    CLIENT,
    place('Details of the solar PV system', 'Description of the installation', ...[verification('certificate'), d('visitDate', 'Date of the inspection and tests', 3, { need: 'should', when: 'pvVerify=Periodic verification' }), WHERE, CIRCUITS].map((f) => wide(f, 3))),
    { kind: 'fields', id: 'system', title: 'System data', fields: [{ ...RATED, need: 'should' }, MODULES, INVERTER, OUTPUT, STORAGE, d('pvCommissioned', 'Date of commissioning', 4, { need: 'should', na: true, hint: 'N/A where nobody knows it, as with an old system.' }), yn('evDno', 'DNO notified (G98) or approval obtained (G99)', 4), ...OPERATOR.map((f) => wide(f, 4))] },
    { kind: 'checklist', id: 'checks', title: 'Inspection', outcomes: PASS_FAIL, items: items('', ['D.c. system designed, specified and installed to BS 7671 Section 712', 'D.c. components rated for continuous operation at the maximum system voltage and current', 'Protection by Class II or equivalent insulation on the d.c. side', 'PV string cables, array cables and d.c. main cables selected and erected to minimise earth fault and short-circuit risk', 'Wiring systems withstand expected external influences (wind, ice, temperature, UV)', 'D.c. switch-disconnector fitted on the d.c. side of the inverter', 'Means of isolating the inverter on the a.c. side provided', 'Array frame bonding and lightning/surge protection as designed', 'RCD type appropriate where the inverter can pass d.c. fault current', 'Inverter protection settings to G98/G99; anti-islanding verified', 'All circuits, protective devices, switches and terminals labelled; dual supply warning labels fitted', 'Single-line diagram, shutdown procedure and installer details displayed on site']) },
    {
      kind: 'fields',
      id: 'related',
      title: 'Related reference documents',
      fields: [
        t('refInspection', 'Inspection report reference (BS 7671 Part 6, IEC 60364-6)', 6),
        t('refTest', 'Test report reference (BS 7671 Part 6, IEC 60364-6)', 6),
        t('refArrayInspection', 'PV array inspection report reference', 6),
        t('refArrayTest', 'PV array test report reference', 6),
        quiet(yn('stringsIn', 'The strings and their readings', 12, ['On this certificate', APART, NO_STRINGS], { ask: true, hint: 'Where they have a report of their own, or there are none, they are left off this certificate, and so is what they were tested with.' })),
      ],
    },
    { kind: 'fields', id: 'visit', title: 'Test instruments', when: HERE, fields: [TESTER, SUN_METER] },
    { kind: 'table', id: 'strings', title: 'PV array test report', when: HERE, key: 'Voc: open-circuit voltage. Isc: short-circuit current. IR: insulation resistance, of the positive (+ve) and the negative (−ve) to earth.', screenNote: `${STRING_HELP} Where the strings have a report of their own, or there are none, say so under “Related reference documents”, and this is left out.`, columns: [{ id: 'string', label: 'String', w: 3 }, { id: 'modules', label: 'Modules', w: 3 }, { id: 'voc', label: 'Voc (V)', w: 3, need: 'should' }, { id: 'isc', label: 'Isc (A)', w: 3, need: 'should' }, { id: 'irr', label: 'Irradiance (W/m²)', w: 4 }, { id: 'pol', label: 'Polarity', w: 2, type: 'tick', need: 'should' }, { id: 'irV', label: 'IR test (V)', w: 3 }, { id: 'irPos', label: 'IR +ve–E (MΩ)', w: 4, need: 'should' }, { id: 'irNeg', label: 'IR −ve–E (MΩ)', w: 4, need: 'should' }, { id: 'notes', label: 'Notes', w: 6 }], addLabel: 'Add string' },
    { kind: 'fields', id: 'next', title: 'Next inspection and comments', fields: [...NEXT, COMMENTS] },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [
        sign('installer', 'For the design, construction, inspection and testing of the system', `I/We, being the person(s) responsible for the design, construction, inspection and testing of the PV system described above (as indicated by the signature(s) below), ${CARE} the design, construction, inspection and testing, certify that the work for which I/we have been responsible is, to the best of my/our knowledge and belief, in accordance with BS 7671 and BS EN 62446-1, and that the results recorded are correct. ${LIABLE}`, { when: 'pvVerify!=Periodic verification' }),
        // whoever looks at a system years later did not design it or build it, and does not sign for that
        sign('inspector', 'For the inspection and testing of the system', `I/We, being the person(s) responsible for the inspection and testing of the PV system described above (as indicated by the signature(s) below), ${CARE} the inspection and testing, certify that it has been inspected and tested in accordance with BS 7671 and BS EN 62446-1, and that what is recorded here is, to the best of my/our knowledge and belief, correct. ${LIABLE}`, { when: 'pvVerify=Periodic verification' }),
      ],
    },
  ],
}

// ───────── The reports that go with it ─────────

const up = (id: string, label: string, w: number, x: Partial<ColumnDef> = {}): ColumnDef => ({ id, label, w, upright: true, ...x })
const tick = (id: string, label: string): ColumnDef => up(id, label, 2.3, { type: 'tick' })

export const PV_ARRAY: FormDef = {
  id: 'pv-array',
  title: 'Solar PV Array Test Report',
  short: 'Solar PV array test',
  prefix: 'PVA',
  standard: PV_STANDARD,
  category: 'EV, solar and storage',
  description: 'String by string: the panels, what protects them, the wiring, and every reading.',
  aka: ['string test', 'array test', 'PV test report', 'Voc and Isc', 'open circuit voltage', 'IEC 62446'],
  sections: [
    CLIENT,
    place('Details of the solar PV system', 'Description of the work under test', verification('report'), wide(WHERE, 8), ...MADE_OF),
    { kind: 'fields', id: 'visit', title: 'Test and instruments', fields: [d('visitDate', 'Date of the test', 3, { need: 'should' }), wide(TESTER, 3), wide(SUN_METER, 3), t('testConditions', 'Weather and temperature', 3, { quiet: true, placeholder: 'e.g. Clear sky, 18 °C' })] },
    {
      kind: 'table',
      id: 'strings',
      title: 'Array test results',
      wide: true,
      key: 'STC: standard test conditions, as on the data sheet of the module. Voc: open-circuit voltage. Isc: short-circuit current. MPPT: the input of the inverter that the string is on. ✓ right or working · ✗ not · N/A does not apply · LIM could not be tested, for the reason in the notes.',
      screenNote: STRING_HELP,
      groups: [['Array', 3], ['Array parameters (STC)', 2], ['Overcurrent protective device', 4], ['Wiring', 4], ['String test', 4], ['Array insulation resistance', 3], ['Other tests', 2], ['Inverter', 4], ['', 1]],
      columns: [
        { id: 'string', label: 'String', w: 3 },
        { id: 'module', label: 'Module', w: 8 },
        up('modules', 'Quantity of modules', 2.5),
        up('vocStc', 'Voc at STC (V)', 3),
        up('iscStc', 'Isc at STC (A)', 3),
        { id: 'devType', label: 'Device type', w: 5, type: 'select', options: ['gPV fuse', 'D.c. circuit-breaker', 'None'] },
        up('devRating', 'Device rating (A)', 2.6),
        up('devVolts', 'D.c. rating (V)', 3),
        up('devKa', 'Breaking capacity (kA)', 2.6),
        { id: 'cable', label: 'Cable type', w: 5 },
        up('live', 'Live (mm²)', 2.5),
        up('cpc', 'Earth (mm²)', 2.5),
        up('mppt', 'MPPT', 2.5),
        up('voc', 'Voc measured (V)', 3, { need: 'should' }),
        up('isc', 'Isc measured (A)', 3, { need: 'should' }),
        up('irr', 'Irradiance (W/m²)', 3),
        { ...tick('pol', 'Polarity'), need: 'should' },
        up('irV', 'Test voltage (V)', 3),
        up('irPos', 'Positive to earth (MΩ)', 3, { need: 'should' }),
        up('irNeg', 'Negative to earth (MΩ)', 3, { need: 'should' }),
        tick('cont', 'Earth continuity'),
        tick('works', 'Switchgear functioning'),
        { id: 'inv', label: 'Inverter make and model', w: 6 },
        { id: 'serial', label: 'Serial number', w: 6 },
        tick('invOk', 'Functioning correctly'),
        tick('loss', 'Loss of mains test'),
        { id: 'notes', label: 'Notes', w: 7 },
      ],
      addLabel: 'Add string',
    },
    { kind: 'fields', id: 'result', title: 'Result and comments', fields: [result('tests', 12), ...REMARKS] },
    { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [sign('tester', 'For the commissioning and testing of the system', `I/We, being the person(s) responsible for the commissioning and testing of the PV system described above, ${CARE} the commissioning and testing, certify that it has been tested in accordance with BS EN 62446-1, and that the results recorded are, to the best of my/our knowledge and belief, correct.`)] },
  ],
}

const looked = (id: string, title: string, list: CheckItem[], x: Partial<Extract<SectionDef, { kind: 'checklist' }>> = {}): SectionDef => ({ kind: 'checklist', id, title, outcomes: PASS_FAIL, items: list, ...x })

export const PV_INSPECT: FormDef = {
  id: 'pv-inspect',
  title: 'Solar PV System — Inspection Report',
  short: 'Solar PV inspection',
  prefix: 'PVI',
  standard: PV_STANDARD,
  category: 'EV, solar and storage',
  description: 'The inspection of the array, its protection, labels and fixings, for a new system or one that is there already.',
  aka: ['PV inspection report', 'PV array inspection', 'periodic inspection of solar panels', 'IEC 62446'],
  sections: [
    CLIENT,
    place('Details of the solar PV system', 'Description of the installation', verification('report'), WHERE, CIRCUITS, ...MADE_OF),
    {
      kind: 'fields',
      id: 'visit',
      title: 'General',
      fields: [
        d('visitDate', 'Date of the inspection', 3, { need: 'should' }),
        yn('acInspected', 'Entire system inspected to BS 7671 Part 6 (IEC 60364-6), with that report attached', 6, ['Yes', 'No'], { fact: true }),
        t('refInspection', 'Reference of that report', 3, { when: 'acInspected=Yes' }),
      ],
    },
    looked(
      'inArray',
      'PV array design and installation',
      [
        it('1.1', 'D.c. system designed, specified and installed to the requirements of BS 7671 in general and Section 712 in particular', { ref: 'Section 712' }),
        it('1.2', 'D.c. components rated for continuous d.c. operation'),
        it('1.3', 'D.c. components rated for current and voltage maxima: Voc (stc) corrected for the local temperature range and the module type, and current at Isc (stc) × 1.25', { ref: '712.512.1' }),
        it('1.4', 'Protection by use of Class II or equivalent insulation adopted on the d.c. side', { ref: '712.412.101' }),
        it('1.5', 'PV string, array and d.c. main cables selected and erected to minimise the risk of earth faults and short-circuits', { ref: '712.521.101' }),
        it('1.6', 'Wiring systems selected and erected to withstand the expected external influences such as wind, ice formation, temperature and solar radiation', { ref: '712.522' }),
        it('1.7', 'Systems without string overcurrent protective devices: the reverse current rating of the modules (Ir) is greater than the possible reverse current', { ref: '712.431.101', covers: 'N/A where each string has a fuse or a circuit-breaker' }),
        it('1.8', 'Systems without string overcurrent protective devices: string cables sized to accommodate the maximum combined fault current from parallel strings', { ref: '712.433', covers: 'N/A where each string has a fuse or a circuit-breaker, or there is only one' }),
        it('1.9', 'Systems with string overcurrent protective devices: the devices are correctly specified to BS 7671 or to the PV module manufacturer’s instructions', { ref: '712.533.101', usual: 'N/A', covers: 'N/A where there are no string fuses or circuit-breakers, as with one string or two' }),
        it('1.10', 'D.c. switch-disconnector fitted to the d.c. side of the inverter', { ref: '712.537.2.2.101' }),
        it('1.11', 'Where blocking diodes are fitted: reverse voltage rating at least 2 × Voc (stc) of the PV string they are in', { usual: 'N/A', covers: 'N/A where there are none, as in nearly every system' }),
        it('1.12', 'Where one of the d.c. conductors is connected to earth: there is at least simple separation between the a.c. and d.c. sides, and the earth connections are constructed so as to avoid corrosion', { ref: '712.312.2', usual: 'N/A', covers: 'N/A where neither pole is earthed' }),
      ],
      { clause: 'Regulation' },
    ),
    looked(
      'inShock',
      'Protection against overvoltage and electric shock',
      [
        it('2.1', 'Where an RCD is installed, and the inverter is without at least simple separation between its a.c. side and its d.c. side: the RCD is type B, unless the manufacturer of the inverter says that another type will do', { ref: '712.531.3.5.1', covers: 'N/A where there is no RCD on the circuit' }),
        it('2.2', 'Area of all wiring loops kept as small as possible'),
        it('2.3', 'Array frame equipotential bonding installed, where it is required', { ref: '411.3.1.2', covers: 'N/A where the frame needs none' }),
        it('2.4', 'Where installed: equipotential bonding conductors laid parallel to, and bundled with, the d.c. cables', { ref: '712.54', covers: 'N/A where there are none' }),
      ],
      { clause: 'Regulation' },
    ),
    looked(
      'inAc',
      'A.c. circuit: special considerations',
      [
        it('3.1', 'Means of isolating the inverter provided on the a.c. side', { ref: '712.537.2.101' }),
        it('3.2', 'Isolation and switching devices connected with the PV system on the ‘load’ side, the public supply on the ‘source’ side', { ref: '712.537.2' }),
        it('3.3', SAME.settings),
      ],
      { clause: 'Regulation' },
    ),
    looked(
      'inLabels',
      'Labelling and identification',
      [
        it('4.1', SAME.labels, { ref: '514.1' }),
        it('4.2', 'All d.c. junction boxes (PV generator and PV array boxes) carry a warning label: active parts inside are fed from a PV array and may still be live after isolation from the PV inverter and the public supply', { ref: '712.514.102' }),
        it('4.3', SAME.isolator, { ref: '537.2.6' }),
        it('4.4', 'Dual supply warning labels fitted at the point of interconnection', { ref: '514.15.1' }),
        it('4.5', SAME.diagram, { ref: '514.9.1' }),
        it('4.6', SAME.shown),
        it('4.7', SAME.shutdown),
        it('4.8', SAME.signs),
      ],
      { clause: 'Regulation' },
    ),
    looked('inFixing', 'General installation (mechanical)', [it('5.1', SAME.air), it('5.2', SAME.rust), it('5.3', SAME.fixed), it('5.4', SAME.entry)], { cols: 2 }),
    {
      kind: 'fields',
      id: 'meter',
      title: 'PV meter on site',
      fields: [
        sel('meterKind', 'Kind of meter', ['Generation meter', 'Generation meter (Feed-in Tariff)', 'Export meter (Smart Export Guarantee)', 'None'], 4),
        t('meterSerial', 'PV meter serial number', 4, { when: 'meterKind!=None' }),
        t('meterReading', 'PV meter reading on the test date', 4, { unit: 'kWh', when: 'meterKind!=None' }),
      ],
    },
    { kind: 'fields', id: 'result', title: 'Result, next inspection and comments', fields: [result('inspection', 3), ...NEXT.map((f, i) => wide(f, i ? 3 : 6)), ...REMARKS] },
    { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [sign('inspector', 'For the inspection of the system', `I/We, being the person(s) responsible for the inspection of the PV system described above, ${CARE} the inspection, declare that what is recorded in this report is, to the best of my/our knowledge and belief, an accurate account of what was found.`)] },
  ],
}

export const PV_CHECK: FormDef = {
  id: 'pv-check',
  title: 'Solar PV Installation Check List',
  short: 'Solar PV check list',
  prefix: 'PVC',
  standard: PV_STANDARD,
  category: 'EV, solar and storage',
  description: 'A tick list to go round a finished system with, on the roof, at the inverter and at the consumer unit.',
  aka: ['PV checklist', 'solar panel check list', 'installation checks', 'snagging'],
  sections: [
    CLIENT,
    place('Details of the solar PV system', 'Description of the installation', wide(WHERE, 12), ...MADE_OF),
    looked(
      'ckGeneral',
      'General installation (electrical)',
      [
        it('1.1', 'Equipment compliant with standards, correctly selected and not damaged'),
        it('1.2', 'Equipment and protective measures appropriate to external influences'),
        it('1.3', 'Equipment and accessories correctly connected'),
        it('1.4', 'Particular protective measures for special locations'),
        it('1.5', 'Equipment accessible for operation, inspection and maintenance'),
        it('1.6', 'Conductors routed in safe zones or protected against mechanical damage'),
        it('1.7', 'Conductors connected and identified'),
        it('1.8', 'Conductors selected for current-carrying capacity and voltage drop'),
        it('1.9', 'Presence of fire barriers, seals and protection against thermal effects'),
        it('1.10', 'System installed to prevent mutual detrimental influence'),
      ],
      { cols: 2 },
    ),
    looked('ckFixing', 'General installation (mechanical)', [it('2.1', SAME.fixed), it('2.2', SAME.air), it('2.3', SAME.rust), it('2.4', SAME.entry)], { cols: 2 }),
    looked(
      'ckShock',
      'Protection against overvoltage and electric shock',
      [
        it('3.1', 'Protection against overvoltage and electric shock provided as designed'),
        it('3.2', 'Live parts insulated, protected by barrier or enclosure, placed out of reach, or Class II'),
        it('3.3', 'Array frame equipotential bonding present (if required)'),
        it('3.4', 'RCD provided (if required)'),
        it('3.5', 'Frame correctly integrated with an existing lightning protection system (LPS)', { usual: 'N/A', covers: 'N/A where the building has no lightning protection' }),
        it('3.6', 'Surge protective devices present (if required)'),
      ],
      { cols: 2 },
    ),
    looked(
      'ckDc',
      'D.c. system',
      [
        it('4.1', 'All d.c. components rated for operation at the maximum d.c. system voltage: Voc (stc) corrected for the lowest temperature'),
        it('4.2', 'D.c. switch-disconnector fitted', { ref: '712.537.2.2.101' }),
        it('4.3', 'PV strings fused, or blocking diodes fitted (if required)', { usual: 'N/A', covers: 'N/A for one string or two' }),
        it('4.4', 'D.c. cables with double or reinforced insulation (if required)'),
        it('4.5', 'Physical separation of a.c. and d.c. cables'),
      ],
      { cols: 2 },
    ),
    looked('ckAc', 'A.c. system', [it('5.1', SAME.settings), it('5.2', 'A.c. isolator lockable in the off position only')], { cols: 2 }),
    looked(
      'ckLabels',
      'Labelling and isolation',
      [it('6.1', SAME.diagram), it('6.2', SAME.labels), it('6.3', SAME.shutdown), it('6.4', SAME.shown), it('6.5', 'D.c. isolator and junction boxes suitably labelled'), it('6.6', SAME.isolator), it('6.7', SAME.signs)],
      { cols: 2 },
    ),
    { kind: 'fields', id: 'result', title: 'Result and comments', fields: [d('visitDate', 'Date of the check', 4, { need: 'should' }), result('check', 8), ...REMARKS] },
    { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [sign('installer', 'For the inspection of the system', 'I/We confirm that the checks recorded above were carried out on the finished system, and that what is recorded is, to the best of my/our knowledge and belief, correct.')] },
  ],
}

// ───────── What the customer is given ─────────

/** What was fitted has a list of its own further down, here and on the notice to the network operator: a description of it is asked for, and nobody is held up for want of one. */
const listed = (s: SectionDef): SectionDef => (s.kind === 'fields' ? { ...s, fields: s.fields.map((f) => (f.id === 'extent' ? { ...f, need: 'should' } : f)) } : s)
/** Whether anybody worked out what it should make in a year. */
const ESTIMATED = 'pvYield!=N/A'

export const PV_HANDOVER: FormDef = {
  id: 'pv-handover',
  title: 'Solar PV Client Handover Certificate',
  short: 'Solar PV handover',
  prefix: 'PVH',
  standard: PV_STANDARD,
  category: 'EV, solar and storage',
  description: 'What was fitted, what it should make in a year, and the documents handed over, signed by both sides.',
  aka: ['MCS handover', 'MIS 3002', 'handover pack', 'client handover', 'performance estimate', 'solar panels', 'Smart Export Guarantee', 'Feed-in Tariff'],
  sections: [
    CLIENT,
    listed(
      place(
        'Details of the solar PV system',
        'Description of the installation',
        any('pvType', 'Type of system', ['Grid connected', 'Off grid', 'With battery storage', 'On the roof', 'In the roof', 'On a flat roof', 'On the ground'], 12, { usual: 'Grid connected', ask: true }),
        RATED,
        quiet(OUTPUT),
        d('pvCommissioned', 'Date of commissioning', 4, { need: 'should' }),
      ),
    ),
    {
      kind: 'fields',
      id: 'system',
      title: 'Registration',
      fields: [
        yn('mcsIs', 'Installed under the Microgeneration Certification Scheme (MCS)', 6, ['Yes', 'No'], { fact: true, need: 'should' }),
        t('mcsNo', 'MCS certificate number', 6, { when: 'mcsIs=Yes', hint: 'It is made on the MCS database once the system is commissioned. The customer needs it for the Smart Export Guarantee.' }),
        t('exportMpan', 'Export supply number (export MPAN)', 6, { quiet: true, hint: 'For being paid for what goes out to the network, under the Smart Export Guarantee. The network operator gives it.' }),
        t('ofgemNo', 'Ofgem registration number', 6, { quiet: true, hint: 'Only for a system that has one, such as one on the Feed-in Tariff, which closed to new systems in 2019.' }),
      ],
    },
    {
      kind: 'fields',
      id: 'yield',
      title: 'Estimated system performance',
      note: 'By the MCS method the energy of a year is the rated power in kWp × Kk × SF. Kk is what each kWp makes in a year at that place, slope and direction, and SF is the shading factor. It is given for guidance, and is no guarantee: the sunshine changes from year to year, and shade and dirt lower it.',
      fields: [
        t('pvYield', 'Energy supplied by the system in a year', 6, { unit: 'kWh/year', need: 'should' }),
        // how it was worked out is for whoever did it to say, once there is a figure: N/A has nothing to explain, and nor has an empty box
        sel('pvYieldBy', 'Worked out by', ['The MCS method', 'Design software', 'Other'], 6, { when: `${ESTIMATED}|`, need: 'should' }),
        t('pvKk', 'Kk', 4, { unit: 'kWh/kWp', quiet: true, when: ESTIMATED }),
        t('pvShade', 'Shading factor (SF)', 4, { quiet: true, placeholder: '1 where there is no shade', when: ESTIMATED }),
        t('pvSelf', 'Expected to be used on site', 4, { unit: 'kWh/year', quiet: true, when: ESTIMATED, hint: 'As MCS guidance document MGD 003 has it worked out.' }),
      ],
    },
    {
      kind: 'table',
      id: 'products',
      title: 'Products installed, commissioned and tested',
      numbered: 'item',
      columns: [{ id: 'item', label: 'Item', w: 2 }, { id: 'desc', label: 'Description', w: 9 }, { id: 'make', label: 'Make and model', w: 12 }, { id: 'mcs', label: 'MCS code', w: 5, when: 'mcsIs!=No' }, { id: 'qty', label: 'Quantity', w: 3, options: ['1'] }],
      starts: ['Solar PV modules', 'Inverter', 'Array mounting system', 'Battery storage', 'Generation meter'].map((desc) => ({ desc })),
      addLabel: 'Add product',
    },
    {
      kind: 'checklist',
      id: 'papers',
      title: 'Documents handed over',
      outcomes: ['✓'],
      pick: true,
      ticked: 'Given',
      cols: 2,
      items: items('', [
        'Inverter manufacturer’s specification',
        'Array mounting system manufacturer’s specification',
        'Customer order or quotation form (copy)',
        'Warranty for the installation services',
        'SSEG installation commissioning confirmation (G98 or G99)',
        'Schematic diagram',
        'Module test results and module layout diagram',
        'Solar panel manufacturer’s specification',
        'Sales contract (copy)',
        'Sales invoice',
        'PV array test report',
        'Payback calculation',
        'Electrical test certificate',
        'Roof plan diagram',
        'Operation and maintenance of the solar PV system, with the emergency shutdown procedure',
      ]),
    },
    { kind: 'text', id: 'mcsSays', title: 'Statement of compliance', when: 'mcsIs=Yes', body: ['We confirm that the system meets the requirements of the MCS standard MIS 3002 and of the IET Code of Practice for Grid-connected Solar Photovoltaic Systems.'] },
    { kind: 'text', id: 'plainSays', title: 'Statement of compliance', when: 'mcsIs!=Yes', body: ['We confirm that the system meets the requirements of BS 7671 and BS EN 62446-1.'] },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [
        sign('installer', 'For the installation of the system', 'I/We confirm the statement of compliance above for the installation of the system, and that the documents ticked have been handed over.'),
        sign('designer', 'For the design of the system', 'I/We confirm the statement of compliance above for the design of the system.', { firm: true }),
        sign('verifier', 'For the verification and testing of the system', 'I/We confirm the statement of compliance above for the verification and testing of the system.', { firm: true }),
        sign('customer', 'Received by the customer', 'The system has been shown to me, with how to shut it down in an emergency, and I have been given the documents ticked above.'),
      ],
      one: sign('one', 'For the installation, the design, and the verification and testing of the system', 'I/We confirm the statement of compliance above for the installation of the system, for its design, and for its verification and testing, and that the documents ticked have been handed over.'),
    },
    {
      kind: 'text',
      id: 'guidance',
      title: 'Living with the system',
      body: [
        'The panels make electricity whenever there is daylight, and the cables from them stay live with everything switched off. Leave the inverter, the isolators and every box and cable on the roof to an electrician.',
        'To shut the system down, follow the procedure on show beside the inverter, in the order it gives. If the fire and rescue service is ever called, tell them that there are solar panels, and a battery where there is one.',
        'Look at the display of the inverter or the meter every month or so. A fault light, or much less energy than in the same month of another year, is a reason to call whoever installed it.',
        'Rain keeps most panels clean enough. Keep trees from shading them, and have the system shut down before anybody works on the roof near them.',
        'Have the system inspected and tested when its certificate says, and after damage by storm, fire or flood.',
        'In Great Britain, energy suppliers pay for what goes out to the network under the Smart Export Guarantee. The one you choose will ask for the MCS certificate, or its equal, and for a meter that reads what goes out every half hour.',
        'Tell the insurer of the building about the system, keep these documents, and pass them on with the property.',
      ],
    },
  ],
}

// ───────── The network operator ─────────

/** The names as they are today. The numbers are the first two figures of an MPAN: each area has one of its own. */
const OPERATORS = ['UK Power Networks', 'National Grid Electricity Distribution', 'Scottish and Southern Electricity Networks', 'SP Energy Networks', 'SP Electricity North West', 'Northern Powergrid', 'Northern Ireland Electricity Networks']
const IDNO = 'Independent network operator (IDNO)'
const WHOSE = 'The first two of the 13 figures of the MPAN say whose area it is. 10, 12, 19: UK Power Networks. 11, 14, 21, 22: National Grid. 13, 18: SP Energy Networks. 15, 23: Northern Powergrid. 16: SP Electricity North West. 17, 20: Scottish and Southern. 24 and above: an independent one. In Northern Ireland it is always Northern Ireland Electricity Networks.'

const words = (id: string, title: string, when: string, ...body: string[]): SectionDef => ({ kind: 'text', id, title, when: `gUnder=${when}`, body })
const other = (f: FieldDef): FieldDef => ({ ...f, when: 'ownerIs=Somebody else' })

export const SSEG: FormDef = {
  id: 'sseg',
  title: 'Small-scale Embedded Generation — Installation and Commissioning Confirmation',
  short: 'Generation notice (G98, G99)',
  prefix: 'SSEG',
  standard: 'Engineering Recommendations G98 and G99',
  category: 'EV, solar and storage',
  description: 'Tells the network operator about solar panels, a battery or another generator within 28 days of it being switched on.',
  aka: ['G83', 'G83/2', 'G98', 'G99', 'G59', 'DNO notification', 'SSEG', 'Form B', 'installation document', 'micro-generation', 'battery notification'],
  sections: [
    {
      kind: 'fields',
      id: 'operator',
      title: 'Distribution network operator',
      fields: [
        sel('gUnder', 'Notice under Engineering Recommendation', ['G98', 'G99', 'G98/NI', 'G99/NI', 'G83/2', 'G59/3'], 6, { usual: 'G98', need: 'must', hint: 'G98: type tested, up to 16 A a phase in all. G99: anything larger, agreed with the network operator first. The ones with NI are for Northern Ireland. G83/2 and G59/3 are only for what was put in before 27 April 2019.' }),
        sel('dno', 'Distribution network operator (DNO)', [...OPERATORS, IDNO], 6, { need: 'should', hint: WHOSE }),
        t('dnoOther', 'Name of the independent network operator', 6, { when: `dno=${IDNO}` }),
        t('dnoRef', 'Their reference for this connection', 6, { quiet: true }),
      ],
    },
    words('g98', 'Notice under G98', 'G98', 'This tells the network operator that generation has been connected to run in parallel with their network. The Electricity Safety, Quality and Continuity Regulations 2002, with the certificate of exemption that the Health and Safety Executive gave in 2008, ask the installer to do so no later than 28 days after it is commissioned, counting the day of commissioning.', 'G98 is for type-tested generation of up to 16 A a phase at one property: 3.68 kW a phase at 230 V. What was there already counts towards it, and so does battery storage. Anything above that comes under G99, and the network operator has to agree to it before it is put in.'),
    words('g98ni', 'Notice under G98/NI', 'G98/NI', 'This tells Northern Ireland Electricity Networks that generation has been connected to run in parallel with their network. They ask for it within 30 days of commissioning.', 'G98/NI is for type-tested generation of up to 16 A a phase at one property: 3.68 kW a phase at 230 V. What was there already counts towards it, and so does battery storage. Anything above that comes under G99/NI, and Northern Ireland Electricity Networks has to agree to it before it is put in.'),
    words('g99', 'Notice under G99', 'G99|G99/NI', 'This confirms that generation which the network operator agreed to beforehand has been commissioned, and runs in parallel with their network. Under G99 the confirmation goes to them within 28 days of commissioning, with the commissioning forms that they ask for.', 'G99 is for generation above 16 A a phase at one property (3.68 kW a phase at 230 V), and for equipment that is not type tested to G98.'),
    words('g83', 'Notice under G83/2 or G59/3', 'G83/2|G59/3', 'G98 took the place of G83/2, and G99 that of G59/3, on 27 April 2019. This notice is for generation that was installed under the earlier recommendation.', 'G83/2 was for type-tested generation of up to 16 A a phase at one property (3.68 kW a phase at 230 V), with the network operator told no later than 28 days after commissioning, counting the day of commissioning. Anything above that came under G59/3, and was agreed with the network operator beforehand.'),
    { kind: 'fields', id: 'client', title: 'Customer at the installation site', fields: clientBoxes('Customer').flatMap((f) => (f.id === 'clientPhone' ? [f, t('clientMobile', 'Mobile', 3, { quiet: true })] : f.id === 'clientEmail' ? [wide(f, 4)] : f.id === 'clientAddress' ? [wide(f, 8)] : [f])) },
    listed(place('Installation site', 'Description of what was installed', { ...OPERATOR[1], label: 'Customer supply number (MPAN)', w: 4, quiet: false, need: 'should' }, t('genWhere', 'Where the generation is within the installation', 4, { quiet: true }), t('genIso', 'Where its lockable isolator is', 4, { quiet: true }))),
    {
      kind: 'fields',
      id: 'owner',
      title: 'Owner of the generation (SSEG)',
      fields: [
        yn('ownerIs', 'It belongs to', 12, ['The customer', 'Somebody else'], { usual: 'The customer' }),
        other(t('ownerName', 'Owner', 6)),
        other(t('ownerPhone', 'Telephone', 3)),
        other(t('ownerMobile', 'Mobile', 3)),
        other(a('ownerAddress', 'Address of the owner')),
      ],
    },
    {
      kind: 'table',
      id: 'sources',
      title: 'Small-scale embedded generation (SSEG) at the site',
      note: 'Each generator is on a line of its own, and so is each source of energy: what is new, and what was there already and has not been taken out of use. On a single-phase supply only phase 1 is filled in.',
      columns: [
        { id: 'state', label: 'New or existing', w: 4, type: 'select', options: ['New', 'Existing'], need: 'should' },
        { id: 'make', label: 'Make and model', w: 9, ask: true },
        // not every line has these two: it may be on another phase, and what was there already has no reference to give
        { id: 'kw1', label: 'Phase 1 (kW)', w: 3, ask: true },
        { id: 'kw2', label: 'Phase 2 (kW)', w: 3 },
        { id: 'kw3', label: 'Phase 3 (kW)', w: 3 },
        { id: 'typeRef', label: 'Type test reference (new ones only)', w: 7, ask: true },
        { id: 'source', label: 'Primary energy source', w: 6, need: 'should', type: 'select', options: ['Solar PV', 'Battery storage', 'Wind', 'Hydro', 'Micro-CHP', 'Fuel cell', 'Vehicle to grid', 'Other'] },
      ],
      starts: [{}],
      addLabel: 'Add generation',
    },
    {
      kind: 'fields',
      id: 'commissioning',
      title: 'Commissioning',
      fields: [
        d('pvCommissioned', 'Date of commissioning', 4, { need: 'should' }),
        t('accreditation', 'Accreditation or qualification of the installer', 8, { placeholder: 'e.g. MCS certified installer, with the number' }),
        yn('diagramSent', 'A copy of the circuit diagram is enclosed, and one has been left on site at the customer’s incoming meter', 12, ['Yes', 'No'], { need: 'should' }),
      ],
    },
    { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [sign('installer', 'Installer', 'I/We confirm that the new generation listed above has been installed and commissioned to comply with the Engineering Recommendation named in this notice, as required by the Distribution Code.')] },
  ],
}
