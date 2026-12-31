// Emergency lighting: the model certificates of BS 5266-1:2025, Annexes H, I, K and M, the monthly test and the list of fittings.

import { a, any, CLIENT, d, deviations, head, it, place, sel, sign, t, WORK_IS, yn } from './formKit'
import { PASS_FAIL } from './schedules'
import type { CheckItem, FieldDef, FormDef, SectionDef } from './schema'

const STANDARDS = 'BS 5266-1:2025 · BS EN 1838:2024 · BS EN 50172:2024'
/** The same three as a declaration names them. */
const ALL_THREE = 'BS 5266-1:2025, BS EN 1838:2024 and BS EN 50172:2024'
const HOW_OFTEN = 'BS EN 50172 asks for a short test every month, and for a test of the full rated duration every year.'
const PLACE = 'Details of the emergency lighting installation'
const COVERED = 'Extent of the installation covered by this certificate'

/**
 * What sort of emergency lighting it is, asked alike on all of them, so that what one of them says is there to begin with on the
 * next. `more`: whatever else one of them asks about it. `own`: what one of them has to say of its own about a box they all have.
 */
const system = (more: FieldDef[] = [], own: (id: string) => Partial<FieldDef> = () => ({})): SectionDef => ({
  kind: 'fields',
  id: 'system',
  title: 'Details of the system',
  fields: [
    sel('elType', 'System type', ['Self-contained', 'Central battery', 'Central power supply', 'Mixed'], 2),
    t('elDuration', 'Rated duration', 2, { unit: 'h', placeholder: 'e.g. 3' }),
    t('elCount', 'Luminaires and signs', 2, { placeholder: 'How many' }),
    any('elMode', 'Mode of operation', ['Non-maintained', 'Maintained', 'Non-maintained luminaires, maintained signs', 'Combined', 'Mixed', 'Other'], 6),
    t('elModeOther', 'Other mode of operation: what it is', 12, { quiet: true, when: 'elMode=Other' }),
    ...more,
  ].map((f): FieldDef => ({ ...f, ...own(f.id) })),
})
/** Deviations were written in one box before there was a list for them. What was written there is not lost: it is shown, and printed, for as long as there is something in it. */
const OLD_DEVIATIONS = a('deviations', 'Other deviations from BS 5266-1', { quiet: true, when: 'deviations', hint: 'Deviations have a list of their own further down now. What is written here is printed as well.' })

/** What a completion certificate has to have with it to be worth anything, so it is asked about before one goes out. `more`: another form that the photometric data can take. */
const documents = (...more: string[]): SectionDef => ({
  kind: 'fields',
  id: 'related',
  title: 'Related reference documents',
  note: 'Valid only with the signed declarations, the photometric design data (for the worst case, with the de-rating factors used) and the test log book.',
  fields: [
    any('photometric', 'Form of the photometric design data', ['Authenticated spacing data', 'Calculations (BS 5266-1 Annex G, SLL LG12)', 'Computer print-out of results', ...more], 12, { need: 'should', hint: 'Authenticated spacing data is, for example, the manufacturer’s tables registered to ICEL 1001.' }),
    a('related', 'Essential related reference documents', { placeholder: 'e.g. the log book, drawings, spacing data and calculations, with their numbers and dates' }),
  ],
})
/**
 * How long it is until it is looked at again. The day follows from that and from the day of the test, and is worked out where nobody
 * gives one: to ask for both is to ask twice, and either of them changed by itself is at odds with the other.
 */
const within = (label: string, x: Partial<FieldDef>): FieldDef[] => [t('nextInterval', label, 8, { need: 'should', ...x }), d('nextVisit', 'Which is by', 4, { quiet: true })]
const AGAIN = 'recommend that this installation is further inspected and tested after an interval of not more than'
/** When it is to be looked at again. `who`: whoever says so. `before`: what else is recommended. */
const next = (who: string, before: FieldDef[] = []): SectionDef => ({
  kind: 'fields',
  id: 'next',
  title: before.length ? 'Recommendations and next inspection' : 'Next inspection',
  note: HOW_OFTEN,
  fields: [...before, ...within(`${who} ${AGAIN}`, { ask: true, usual: '1 year', placeholder: 'e.g. 1 year' })],
})
const DESIGNER = 'I/we, the designer,'
/** What was found, and what is to be done about it, is for whoever looked to say. That there was nothing is said as well, and never for them. */
const found = (label: string): FieldDef => a('defects', label, { ask: true, need: 'should' })
const RECOMMENDED = found('Action recommended or variation to be reported')
const DEVIATIONS = deviations('Details of deviations from the standard')

/** What is offered for what one of them is, on every list there is of them. */
const LIGHTS = ['Emergency luminaire', 'Exit sign', 'Bulkhead', 'Twin spot', 'Downlight', 'Batten', 'Converted luminaire']
const EL_LUMINAIRES: SectionDef = {
  kind: 'table',
  id: 'luminaires',
  title: 'Luminaire schedule',
  columns: [{ id: 'ref', label: 'Ref.', w: 3 }, { id: 'location', label: 'Location', w: 9 }, { id: 'type', label: 'Luminaire or sign', w: 6, options: LIGHTS }, { id: 'func', label: 'Functional test', w: 3, type: 'tick' }, { id: 'duration', label: 'Full duration', w: 3, type: 'tick', need: 'should' }, { id: 'notes', label: 'Defects / notes', w: 9 }],
  addLabel: 'Add luminaire',
}
/** What the work was is asked about before a certificate for it goes out: whether what was there before is looked at as well goes by it. */
const WORK: FieldDef = { ...WORK_IS, need: 'should' }

/** Most systems have none of what these are about, whatever else is so of them. */
const RARE: Partial<CheckItem> = { usual: 'N/A' }
const CLAUSES = 'Clauses are those of BS 5266-1:2025 · ✓ conforms · ✗ does not conform: see the deviations · N/A not applicable'
/** One of the three declarations that a completion certificate is made of, with the clause each line of it comes from. */
const declared = (id: string, title: string, list: CheckItem[]): SectionDef => ({ kind: 'checklist', id, title, key: CLAUSES, outcomes: PASS_FAIL, clause: 'Clause', items: list })
/** The positions that a luminaire is wanted at, all from one clause. */
const POSITIONS = [
  'At each exit door intended to be used in an emergency',
  'Near stairs, so that each tread receives direct light',
  'Near any other change in level',
  'Externally illuminated escape route signs, escape route direction signs and other safety signs that need to be illuminated under emergency lighting conditions',
  'At each change of direction',
  'At intersections of corridors',
  'Near to each final exit, and outside the building to a place of safety',
  'Near each first aid post',
  'Near each piece of fire-fighting equipment and call point',
  'Near escape equipment provided for disabled people',
  'Near refuges and call points, including two-way communication systems and disabled toilet alarm call positions',
  'Near manual release controls provided to release electronically locked doors',
]
const letter = (i: number) => 'abcdefghijkl'[i]

const DESIGN: CheckItem[] = [
  it('D1', 'Accurate plans available, showing escape routes, fire alarm control panel, call points and fire extinguishers', { ref: '4.2' }),
  it('D2', 'Escape route signs in accordance with BS EN ISO 7010 and BS 5499-4, and other safety signs in accordance with BS EN ISO 7010 and BS 5499-10, clearly identifiable and adequately illuminated', { ref: '5.2.9' }),
  it('D3', 'Luminaires conform to BS EN 60598-2-22', { ref: '6.7' }),
  head('D4', 'Luminaires located at the following positions (“near” means within 2 m horizontally)'),
  ...POSITIONS.map((text, i) => it(`D4${letter(i)}`, text, { ref: '5.2.8.1' })),
  it('D5', 'Each room (open area) and escape route has visible light from at least two emergency luminaires', { ref: '6.3' }),
  head('D6', 'Additional emergency lighting provided where needed to illuminate', { ref: '5.2.8' }),
  it('D6a', 'Evacuation lift cars', { ref: '5.2.8.3', ...RARE }),
  it('D6b', 'Moving stairways and walkways', { ref: '5.2.8.4', ...RARE }),
  it('D6c', 'Toilet facilities larger than 8 m² floor area or without borrowed light, and those for use by disabled people', { ref: '5.2.8.5' }),
  it('D6d', 'Motor generator, control, plant and switch rooms', { ref: '5.2.8.6' }),
  it('D6e', 'Covered car parks', { ref: '5.2.8.7', ...RARE }),
  it('D7', 'Design duration adequate for the application', { ref: '6.7.3' }),
  it('D8', 'Operation and maintenance instructions and a suitable log book produced for retention and use by the building occupier', { ref: '10.6; 10.7; Clause 11' }),
  it('D9', 'At least the minimum illuminance provided for escape routes, open areas and high risk task areas', { ref: '5.2.5; 5.2.6; 5.2.7' }),
  it('D10', 'At least the minimum illuminance provided for emergency safety lighting', { ref: '5.3.2' }),
]
const INSTALL: CheckItem[] = [
  it('IN1', 'The system installed conforms to the agreed design', { ref: 'Clause 6' }),
  it('IN2', 'All non-maintained luminaires fed or controlled by the final circuit supply of their local normal mains lighting', { ref: '6.1' }),
  it('IN3', 'Luminaires mounted at least 2 m above the floor', { ref: '6.4' }),
  it('IN4', 'Luminaires mounted at a suitable height to avoid being located in smoke reservoirs or other likely areas of smoke accumulation', { ref: '6.4' }),
  head('IN5', 'Safety signs provided as follows', { ref: '5.2.9' }),
  it('IN5a', 'Escape route signs in accordance with BS EN ISO 7010 and BS 5499-4, adequately illuminated and identifiable', { ref: '5.2.9.1' }),
  it('IN5b', 'Other safety signs in accordance with BS EN ISO 7010 and BS 5499-10, adequately illuminated and identifiable', { ref: '5.2.9.2' }),
  it('IN6', 'The wiring of central power systems has adequate fire protection and is appropriately sized', { ref: '8.2', ...RARE }),
  it('IN7', 'Output voltage range of the central power system is compatible with the supply voltage range of the luminaires, taking into account supply cable voltage drop', { ref: '8.3.5', ...RARE }),
  it('IN8', 'All plugs and sockets protected against unauthorised use', { ref: '8.2.12', ...RARE }),
  it('IN9', 'The system has suitable and appropriate testing facilities for the specific site', { ref: '8.3.3' }),
  it('IN10', 'The equipment manufacturers’ installation and verification procedures satisfactorily completed', { ref: 'Clause 11' }),
  it('IN11', 'The system conforms to BS 7671', { ref: 'Clause 8' }),
]
const VERIFY: CheckItem[] = [
  it('V1', 'Plans available and correct', { ref: '4.2' }),
  it('V2', 'System has a suitable test facility for the application', { ref: '8.3.3' }),
  it('V3', 'All escape route safety signs and fire-fighting equipment location signs, and other safety signs identified from the risk assessment, visible with the normal lighting extinguished', { ref: '5.2.9' }),
  it('V4', 'Luminaires correctly positioned and oriented as shown on the plans', { ref: 'Clause 5' }),
  it('V5', 'Luminaires conform to BS EN 60598-2-22', { ref: '6.7.1' }),
  it('V6', 'Luminaires have an appropriate category of protection against ingress of moisture or foreign bodies for their location, as specified in the system design', { ref: '6.7.1' }),
  it('V7', 'Luminaires tested and found to operate for their full rated duration', { ref: 'Clause 12' }),
  it('V8', 'Under test conditions, adequate illumination provided for safe movement on the escape route and the open areas, for paths under emergency safety lighting, and for operations within high risk task areas. This can be checked by eye: the light from the luminaires is not obscured, and the minimum design spacings have been met', { ref: 'Clause 12' }),
  it('V9', 'After test, the charging indicators operate correctly', { ref: 'Clause 12' }),
  it('V10', 'Fire protection of central wiring systems satisfactory', { ref: '8.2', ...RARE }),
  it('V11', 'Emergency circuits correctly segregated from other supplies', { ref: '8.2.6' }),
  it('V12', 'Operation and maintenance instructions, together with a suitable log book showing a satisfactory verification test, provided for retention and use by the building occupier', { ref: '10.6; 10.7; Clause 11' }),
]
/** Asked only where there was emergency lighting before this work. */
const EXISTING: CheckItem[] = [
  it('V13', 'Building occupier and their staff trained on suitable maintenance, testing and operating procedures, or a suitable maintenance contract agreed', { ref: '10.7; Clause 12' }),
  it('V14', 'Test records in the log book complete and satisfactory', { ref: 'Clause 11' }),
  it('V15', 'Luminaires clean and undamaged, with lamps in good condition', { ref: 'Clause 12' }),
  it('V16', 'Original design still valid (if the original design is not available, this is to be recorded as a deviation)', { ref: 'Clause 6' }),
]

export const EL_COMPLETION: FormDef = {
  id: 'el-completion',
  title: 'Emergency Lighting — Completion Certificate',
  short: 'Emergency lighting completion',
  prefix: 'ELC',
  standard: STANDARDS,
  category: 'Emergency lighting',
  description: 'Design, installation and verification declarations for a new or altered emergency lighting system.',
  aka: ['Annex H', 'emergency lighting completion certificate', 'new emergency lighting installation', 'commissioning'],
  sections: [
    CLIENT,
    place(PLACE, COVERED, WORK),
    system([OLD_DEVIATIONS]),
    declared('design', 'Design — declaration of conformity', DESIGN),
    declared('install', 'Installation — declaration of conformity', INSTALL),
    declared('verify', 'Verification — declaration of conformity', VERIFY),
    // it goes on from the list before it, so what the marks stand for is not said again
    { kind: 'checklist', id: 'existing', title: 'Verification of an existing installation — additional recommendations', when: 'workIs=An addition|An alteration', outcomes: PASS_FAIL, clause: 'Clause', items: EXISTING },
    EL_LUMINAIRES,
    DEVIATIONS,
    next(DESIGNER),
    documents(),
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declarations',
      roles: [
        sign('conformity', 'Declaration of conformity', `I/we accept the declarations of design, installation and verification on this certificate, and declare that the emergency lighting described above, or the part of it that is covered here, conforms to the best of my/our knowledge and belief to the recommendations of ${ALL_THREE}, except for the deviations listed.`, { firm: true }),
        sign('design', 'Design', 'I/we certify that the design of the emergency lighting system described above conforms to BS 5266-1:2025 and BS EN 1838:2024 as recorded in the part on design, except for the deviations listed.', { firm: true }),
        sign('install', 'Installation', 'I/we certify that the installation of the emergency lighting system described above conforms to BS 5266-1:2025 and BS 7671 as recorded in the part on installation, except for the deviations listed.', { firm: true }),
        sign('verify', 'Verification', 'I/we certify that the emergency lighting system described above has been inspected and tested, and conforms to BS 5266-1:2025 and BS EN 50172:2024 as recorded in the part on verification, except for the deviations listed.', { firm: true }),
      ],
      // whoever did the whole of it says all four at once, and signs once
      one: sign('one', 'Declaration of conformity, for the design, the installation and the verification', `I/we, being the person(s) responsible for the design, the installation and the verification of the emergency lighting described above, or of the part of it that is covered here, certify that it has been inspected and tested, and declare that it conforms, as recorded in the parts on each and to the best of my/our knowledge and belief, to the recommendations of ${ALL_THREE} and to BS 7671, except for the deviations listed.`),
    },
  ],
}

/** The questions of the one list that stands in for all three declarations on a small new installation, and on one that was there already. The second is asked a few more, and one of them is there for the designer and not for the installer. */
function questions(old: boolean): CheckItem[] {
  let n = 0
  const q = (ref: string, who: string, text: string, x: Partial<CheckItem> = {}) => it(String(++n), text, { ref, who, ...x })
  const part = (text: string) => head(`after ${n}`, text, { as: '' })
  const [ALL, DV] = ['D, I, V', 'D, V']
  return [
    q('4.2', DV, 'Are plans of the system available and correct?'),
    q('6.7', DV, 'Has the system been designed for the correct mode of operation category?', { covers: 'Maintained, non-maintained, or non-maintained with maintained signs' }),
    q('6.7', DV, 'Has the system been designed for the correct emergency duration period?'),
    q('Clause 11', DV, 'Is a completion certificate available with photometric design data?'),
    q('Clause 11', ALL, 'Is a test log book available, and are the entries up to date?'),
    part('Check of design'),
    q('4.1; 5.2.8', ALL, 'Are the correct areas of the premises covered to meet the risk assessment?'),
    q('5.2.8', ALL, 'Are all hazards identified by the risk assessment covered?'),
    q('5.2.8', ALL, 'Are there luminaires sited at the “points of emphasis”?', { covers: 'Exit doors, stairs, changes of level and direction, corridor junctions, final exits, first aid posts, fire-fighting equipment and call points' }),
    q('5.2.2', ALL, 'Is the spacing between luminaires compliant with authenticated spacing or design data?'),
    ...(old ? [q('10.3', ALL, 'If authenticated spacing data is not available, are estimates attached and acceptable?', RARE)] : []),
    q('5.2.9', ALL, 'Are the emergency exit signs and escape route direction signs correct, and the locations of other safety signs to be illuminated under emergency conditions identified?'),
    q('6.1', ALL, 'Do all non-maintained luminaires operate on local final circuit failure?'),
    q('6.3', DV, 'Is there illumination from at least two luminaires in each section of the escape route?'),
    q('6.4', old ? DV : 'I, V', 'Are luminaires at least 2 m above the floor, and avoiding smoke reservoirs?'),
    q('5.2.8.5; 5.2.8.6', DV, 'Are additional luminaires located to cover toilets, lifts, plant rooms, etc.?'),
    part('Check of the quality of the system components and installation'),
    q('6.7', ALL, 'Do the luminaires conform to BS EN 60598-2-22?'),
    q('6.7', ALL, 'Do any converted luminaires conform to BS EN 60598-2-22?', RARE),
    q('6.7', ALL, 'Do luminaires have a suitable degree of protection for their location?'),
    q('Clause 8', 'I, V', 'Does the installation conform to the good practice defined in BS 7671?'),
    ...(old ? [q('8.2.1', ALL, 'For centrally powered systems, is the wiring fire-resistant?', RARE)] : []),
    q('8.2.12', ALL, 'Are any plugs or sockets protected against unauthorised use?', RARE),
    ...(old ? [q('7.2', ALL, 'If a central power supply unit is used, does it conform to BS EN 50171?', RARE)] : []),
    part('Test facilities'),
    q('8.3.3', ALL, 'Are the test facilities suitable to test function and duration?'),
    q('8.3.3', ALL, 'Are the test facilities safe to operate, without isolating a required service?'),
    q('8.3.3', ALL, 'Are the test facilities clearly marked with their function?'),
    q('8.3.3', ALL, 'If an automatic test system is installed, does it conform to BS EN 62034?', RARE),
    q('10.7', DV, 'Is the responsible person trained, and able to operate the test facilities and record the test results correctly?'),
    part('Final acceptance, conducted at completion'),
    q('Clause 12', ALL, 'Does the system operate correctly when tested?'),
    q('10.7', ALL, 'Has adequate documentation been provided to the user?'),
    q('10.7', ALL, 'Is the user aware of the action to take in the event of a test failure?'),
  ]
}
const compliance = (old: boolean): SectionDef => ({
  kind: 'checklist',
  id: 'compliance',
  title: 'Emergency lighting compliance checklist',
  key: 'For: D designer · I installer · V verifier. Clauses are those of BS 5266-1:2025 · ✓ yes · ✗ no: see the action recommended and the deviations · N/A not applicable',
  outcomes: PASS_FAIL,
  clause: 'Clause',
  who: 'For',
  items: questions(old),
})
/** Who answers for a certificate that has the one list: for all of it, and for what the list says. `both`: what the one declaration is called where the same person does. */
const answered = (of: string, both: string): SectionDef => ({
  kind: 'signatures',
  id: 'sign',
  title: 'Declarations',
  roles: [
    sign('conformity', 'Declaration of conformity', `I/we accept the accompanying declarations, and declare that the emergency lighting described above, or the part of it covered here, conforms to the best of my/our knowledge and belief to the recommendations of ${ALL_THREE}, except for the deviations listed.`),
    sign('verify', of, 'I/we, being the competent person(s) who went through the compliance checklist, certify that its answers are right for the installation described above.'),
  ],
  one: sign('one', both, `I/we, being the competent person(s) who went through the compliance checklist, certify that its answers are right for the installation described above, and declare that the emergency lighting described above, or the part of it covered here, conforms to the best of my/our knowledge and belief to the recommendations of ${ALL_THREE}, except for the deviations listed.`),
})

export const EL_SMALL: FormDef = {
  id: 'el-small',
  title: 'Emergency Lighting — Completion Certificate for Small New Installations',
  short: 'Emergency lighting, small new',
  prefix: 'ELS',
  standard: STANDARDS,
  category: 'Emergency lighting',
  description: 'The short completion certificate, for up to 25 self-contained luminaires.',
  aka: ['Annex I', 'small installation', 'emergency lighting completion certificate for small new installations', 'compliance checklist'],
  sections: [
    CLIENT,
    { ...place(PLACE, COVERED, WORK), note: 'For small new installations of up to 25 self-contained luminaires.', screenNote: 'More than 25, or a central battery: use the full completion certificate instead.' },
    system([], (id) => (id === 'elType' ? { usual: 'Self-contained' } : id === 'elCount' ? { hint: 'Up to 25 on this certificate' } : {})),
    compliance(false),
    DEVIATIONS,
    next(DESIGNER, [RECOMMENDED]),
    documents(),
    answered('Design, installation and verification', 'Declaration of conformity, for the design, the installation and the verification'),
  ],
}

export const EL_EXISTING: FormDef = {
  id: 'el-existing',
  title: 'Emergency Lighting — Compliance Certificate for an Existing Site',
  short: 'Emergency lighting, existing site',
  prefix: 'ELX',
  standard: STANDARDS,
  category: 'Emergency lighting',
  description: 'For emergency lighting that is there already and has no certificate, or none that can be found.',
  aka: ['Annex K', 'existing installation', 'emergency lighting existing site compliance certificate', 'verification of existing installations', 'compliance checklist'],
  sections: [
    CLIENT,
    place(PLACE, COVERED),
    system(),
    compliance(true),
    DEVIATIONS,
    next('I/we', [RECOMMENDED]),
    documents('Measurements of illuminance (BS 5266-1 Annex D)'),
    answered('Verification of the existing installation', 'Declaration of conformity, and verification of the existing installation'),
  ],
}

/** How a test came out, for the front of the certificate. */
const result = (label: string, w: 6 | 12): FieldDef => sel('overall', label, ['SATISFACTORY', 'UNSATISFACTORY'], w, { need: 'should' })
/** What is done about one that has failed until it works again, for whoever has the building. */
const FAILED = [
  'If a luminaire or sign fails, have it put right without delay by whoever supplied the system or by another competent person, and write in the log book what failed, what was done about it and when it was working again.',
  'Until then, work out who is at more risk because of it, and how much more, with advice from the fire and rescue service where it is needed, and act on that. It may be enough to warn everybody in the building to take extra care, to make extra safety patrols or to hand out torches. Where the risk is high, keep people out of that part of the building, or out of all of it.',
]
/** Not asked for on the two short ones, but there where an earlier certificate of the same place has said it. */
const KNOWN = system([], () => ({ quiet: true }))
/** Where it is, and all of it, which is what these two are for nearly every time. Whether anything was in the way of a test is for whoever did it to say. */
const wholeOf = (extent: string): SectionDef => ({ kind: 'fields', id: 'installation', title: PLACE, fields: [a('siteAddress', 'Installation address', { need: 'must' }), a('extent', extent, { need: 'must', usual: 'All of the emergency lighting on the premises' })] })
const COMMENTS = a('comments', 'Additional comments', { usual: 'None' })

export const EL_MONTHLY: FormDef = {
  id: 'el-monthly',
  title: 'Emergency Lighting — Monthly Service Report',
  short: 'Emergency lighting monthly',
  prefix: 'ELM',
  standard: STANDARDS,
  category: 'Emergency lighting',
  description: 'The short monthly test: every fitting on in turn, with the lamp, the charge light and how long it ran.',
  aka: ['monthly test', 'flick test', 'functional test', 'emergency lighting monthly service report'],
  sections: [
    CLIENT,
    wholeOf('Extent of the installation and limitations of the inspection and testing'),
    KNOWN,
    { kind: 'fields', id: 'visit', title: 'The test', fields: [d('visitDate', 'Date of the test', 4, { need: 'should' }), t('onBattery', 'Time each was left on battery, unless its line says otherwise', 8, { unit: 'minutes', ask: true })] },
    {
      kind: 'table',
      id: 'fittings',
      title: 'Luminaires and signs tested',
      key: 'Lamp normal state: on the mains, lit if it is a maintained fitting and out if not · LED visible: the charging light is on · Lamp emergency state: lit on battery',
      columns: [
        { id: 'ref', label: 'No.', w: 3.2 },
        { id: 'location', label: 'Location', w: 8.7 },
        { id: 'type', label: 'Luminaire or sign', w: 5.8, options: LIGHTS },
        // each says what it is about by itself, as a line is gone through on a small screen without the headings over it
        { id: 'normal', label: 'Lamp normal state', w: 3, type: 'tick' },
        { id: 'charge', label: 'LED visible', w: 3, type: 'tick' },
        { id: 'lamp', label: 'Lamp emergency state', w: 3.4, type: 'tick', need: 'should' },
        { id: 'minutes', label: 'Minutes', w: 2.8 },
        { id: 'notes', label: 'Comments', w: 7.6 },
      ],
      groups: [['', 3], ['On the mains', 2], ['On battery', 2], ['', 1]],
      addLabel: 'Add fitting',
    },
    {
      kind: 'fields',
      id: 'findings',
      title: 'Result and comments',
      note: 'Satisfactory: every fitting listed did what it should. Unsatisfactory: at least one of them has to be put right.',
      fields: [result('Result of the test', 12), a('defects', 'What has to be put right', { ask: true, need: 'should', when: 'overall=UNSATISFACTORY' }), COMMENTS],
    },
    { kind: 'fields', id: 'next', title: 'Next test', note: HOW_OFTEN, fields: within('This installation should next be tested within', { usual: '1 month', placeholder: 'e.g. 1 month' }) },
    { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [sign('engineer', 'Tested and inspected by', 'I/we certify that the emergency lighting listed above was tested and inspected on the date given, and that the results are as recorded.')] },
    // one that found nothing wrong is kept to what was found
    { kind: 'text', id: 'guidance', title: 'What to do until it is put right', when: 'overall=UNSATISFACTORY', body: FAILED },
  ],
}

export const EL_PERIODIC: FormDef = {
  id: 'el-periodic',
  title: 'Emergency Lighting — Periodic Inspection and Test Certificate',
  short: 'Emergency lighting test',
  prefix: 'ELP',
  standard: STANDARDS,
  category: 'Emergency lighting',
  description: 'Monthly functional or annual full-duration test record with a luminaire-by-luminaire schedule, and what was done about each fault.',
  aka: ['Annex M', 'annual test', '3 hour test', 'full duration test', 'emergency lighting periodic inspection and testing certificate', 'fault action record', 'log book'],
  sections: [
    CLIENT,
    place(PLACE, COVERED),
    system([
      yn('autoTest', 'Automatic test system fitted', 6, ['Yes', 'No'], { fact: true }),
      // in words, as nobody may know the day, and so that the next one starts with it
      t('commissioned', 'Date the system was commissioned', 6, { placeholder: 'e.g. 12/03/2019, or not known' }),
      t('systemMaker', 'System manufacturer', 8),
      t('systemMakerPhone', 'Manufacturer’s telephone', 4),
      t('systemInstaller', 'System installer', 8),
      t('systemInstallerPhone', 'Installer’s telephone', 4),
      a('modifiedSince', 'Additions or modifications to the system since the original installation', { usual: 'None known' }),
      a('deviations', 'Known deviations from BS 5266-1', { usual: 'None' }),
    ]),
    {
      kind: 'fields',
      id: 'visit',
      title: 'The test',
      fields: [
        d('visitDate', 'Date of the test', 6, { need: 'should' }),
        // whether the test of the whole year is still to come goes by it
        sel('testType', 'Type of test', ['Monthly functional', 'Annual full duration', 'Other'], 6, { ask: true, need: 'should' }),
        t('testTypeOther', 'Other type of test: what it was', 12, { quiet: true, when: 'testType=Other' }),
      ],
    },
    {
      kind: 'checklist',
      id: 'checks',
      title: 'Inspection',
      outcomes: PASS_FAIL,
      items: [
        it('1', 'Log book available and up to date'),
        it('2', 'All luminaires and signs present, clean and undamaged'),
        it('3', 'Each luminaire and sign illuminates on simulated supply failure'),
        it('4', 'Luminaires operate for their full rated duration (annual test)', { covers: 'N/A where it was the short monthly test' }),
        it('5', 'Charging indicators operating after restoration of supply'),
        it('6', 'Central battery systems: battery condition and charger checked', RARE),
        it('7', 'Changes to layout or use since the last test do not leave areas unprotected'),
      ],
    },
    {
      kind: 'table',
      id: 'luminaires',
      title: 'Luminaire schedule and test record',
      columns: [
        { id: 'ref', label: 'Item no.', w: 3 },
        { id: 'location', label: 'Location', w: 7.5, ask: true },
        { id: 'type', label: 'Luminaire or sign', w: 6.5, options: LIGHTS, ask: true },
        { id: 'func', label: 'Functional test', w: 3.5, type: 'tick', need: 'should' },
        // the short test of every month is not for their full duration, so nothing is said of it
        { id: 'duration', label: 'Full duration', w: 3.5, type: 'tick', when: 'testType!=Monthly functional' },
        { id: 'notes', label: 'Result and any defects', w: 8 },
        // the whole of a visit is one test on one day, so these are for a line that is not
        { id: 'date', label: 'Test date', w: 4, type: 'date', quiet: true },
        { id: 'test', label: 'Test type', w: 4, options: ['Functional', 'Full duration'], quiet: true },
        { id: 'which', label: 'Which test', w: 4, options: ['Monthly', 'Annual', 'After repair'], quiet: true },
      ],
      groups: [['', 6], ['Where not as given above', 3]],
      addLabel: 'Add luminaire',
    },
    {
      kind: 'table',
      id: 'faults',
      title: 'Fault action record',
      columns: [
        { id: 'ref', label: 'Item no.', w: 3 },
        { id: 'failed', label: 'Date of failure', w: 4, type: 'date' },
        { id: 'location', label: 'Location', w: 7 },
        { id: 'safeguard', label: 'Action taken to safeguard the premises', w: 9, options: ['Occupants warned', 'Extra safety patrols', 'Torches issued', 'Use of the area limited'] },
        { id: 'rectify', label: 'Action taken to rectify the system', w: 9, options: ['Battery replaced', 'Lamp replaced', 'Luminaire replaced', 'Still to be done'] },
        { id: 'repaired', label: 'Date repaired', w: 4, type: 'date' },
      ],
      addLabel: 'Add fault',
      none: 'No failures recorded.',
    },
    {
      kind: 'fields',
      id: 'findings',
      title: 'Findings',
      fields: [
        result('Result of the inspection and test', 6),
        // a full duration test leaves it with its batteries empty, so it is not said to be ready there and then
        yn('systemOperational', 'System left fully operational, once its batteries have recharged', 6, ['Yes', 'No']),
        found('Defects found and remedial action recommended'),
      ],
    },
    {
      kind: 'fields',
      id: 'next',
      title: 'Next inspection',
      note: HOW_OFTEN,
      // a month after the one kind of test and a year after the other, so nothing is put in without asking
      fields: within(`I/we ${AGAIN}`, { ask: true, placeholder: 'e.g. 1 year, or 1 month after a monthly test' }),
    },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [
        sign('engineer', 'Tested by', 'I/we certify that the emergency lighting system described above has been inspected and tested in accordance with BS 5266-1:2025 and BS EN 50172:2024 and the results are as recorded.'),
        sign('customer', 'Received by', 'I acknowledge receipt of this certificate and the findings recorded.'),
      ],
    },
    {
      kind: 'text',
      id: 'guidance',
      title: 'What to do about a failure, and when to test',
      body: [
        ...FAILED,
        'Regular testing finds a failure early, so that two luminaires next to each other are less likely to be out at the same time.',
        'Warning: a test of the full rated duration empties the batteries, and the emergency lighting cannot be relied on until they have charged again, which can take 24 hours. Test when the risk is low, such as when nobody is due in the building, or test every other luminaire and leave the rest for another day.',
      ],
    },
  ],
}

export const EL_DEVICES: FormDef = {
  id: 'el-devices',
  title: 'Emergency Lighting — Device List',
  short: 'Emergency lighting device list',
  prefix: 'ELD',
  standard: STANDARDS,
  category: 'Emergency lighting',
  description: 'Every fitting and sign with its lamp, how it works, and the switch it is tested from.',
  aka: ['luminaire list', 'asset list', 'emergency light list', 'test switches'],
  sections: [
    CLIENT,
    wholeOf('Extent of the installation on this list'),
    KNOWN,
    {
      kind: 'table',
      id: 'fittings',
      title: 'Luminaires and signs',
      // where they are is known from the drawing, and all the rest of it is what this list is for: it is not done until that is there
      columns: [
        { id: 'ref', label: 'No.', w: 3.3 },
        { id: 'location', label: 'Location', w: 8.8, ask: true },
        { id: 'type', label: 'Type of device', w: 6.2, options: LIGHTS, ask: true },
        { id: 'lampType', label: 'Lamp type', w: 4.8, options: ['LED', 'Fluorescent', 'Compact fluorescent', 'Tungsten halogen', 'Filament'], need: 'should' },
        { id: 'mode', label: 'Mode of operation', w: 5, options: ['Non-maintained', 'Maintained', 'Combined'], need: 'should' },
        { id: 'switchNo', label: 'Test switch no.', w: 3.6, ask: true },
        { id: 'switchWhere', label: 'Test switch location', w: 8.3, ask: true },
      ],
      addLabel: 'Add device',
    },
    { kind: 'fields', id: 'findings', title: 'Comments', fields: [COMMENTS] },
    { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [sign('engineer', 'Listed by', 'I/we confirm that the devices listed above are those that were found on the premises.')] },
  ],
}
