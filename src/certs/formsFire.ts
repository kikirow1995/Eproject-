// Fire detection and alarm in premises other than homes: the model certificates of BS 5839-1:2025, Annex G, and a list of the
// devices to go with them. Each certifies one part of the standard, so what is varied from it is asked again on every one.

import { a, any, CLIENT, d, head, it, items, nextOne, place, RELATED, sel, sign, t, WORK_IS, yn } from './formKit'
import { codesOn } from './front'
import { PASS_FAIL } from './schedules'
import { allItems, chkKey, holds, notHere, observations, partsOn, str, type Assessment, type FieldDef, type FormDef, type SectionDef } from './schema'

const BS = 'BS 5839-1:2025'
const ABOUT = 'Details of the fire detection and alarm system'
const COVERED = 'Extent of the fire detection and alarm system covered by this certificate'

/** What the system is, asked alike on all of them, so that what one of them says is there to begin with on the next. More than one category is a combined system. */
const system = (need?: FieldDef['need'], before: FieldDef[] = [], after: FieldDef[] = []): SectionDef => ({
  kind: 'fields',
  id: 'system',
  title: before.length ? 'Type of premises, system category and equipment' : 'System category and equipment',
  fields: [
    ...before,
    any('fireCategory', 'System category', ['L1', 'L2', 'L3', 'L4', 'L5', 'M', 'P1', 'P2'], 6, { hint: 'A combined system has more than one', ...(need ? { need } : {}) }),
    t('zones', 'Number of zones / loops', 2),
    t('devices', 'Number of detectors / call points / sounders', 4, { placeholder: 'e.g. 24 / 6 / 12' }),
    t('panel', 'Control and indicating equipment (make / model)', 6),
    t('panelLocation', 'Panel location', 6),
    ...after,
  ],
})
const PAPERS: FieldDef = { ...RELATED, label: 'Related reference documents and certificate numbers' }
/**
 * What is varied from the standard, and the papers it goes with, just above the signature that they are both under. The papers
 * are the same ones for all of the certificates of a system. What is varied is for this certificate alone, and does not come over.
 */
const varied = (from: string, w: FieldDef['w'] = 12): SectionDef => ({
  kind: 'fields',
  id: 'related',
  title: 'Variations and related documents',
  fields: [a('variations', `Variations from ${from}`, { w, usual: 'None', need: 'should', hint: 'Say what is varied, where and why, and who agreed to it. Clause 6 lists what may not be varied. All of it goes in the log book as well.' }), { ...PAPERS, w }],
})
/** For the two that say nothing of what is varied. */
const DOCUMENTS: SectionDef = { kind: 'fields', id: 'related', title: 'Related documents', fields: [PAPERS] }
const responsible = (what: string) => `I/we, being the competent person(s) responsible (as indicated by my/our signature below) for the ${what}`
const believe = 'complies, to the best of my/our knowledge and belief, with'
const except = 'except for the variations, if any, stated in this certificate'
const liable = (what: string) => `The extent of liability of the signatory is limited to the ${what} described above.`

/** What whoever has the system does with it from then on, for the ones that are read by them. */
const LOOKING_AFTER = [
  `Looking after it: one named member of the premises management should be in charge of the system, as ${BS}, Section 8 recommends. They keep the log book, and see that faults are put right and that every false alarm is looked into.`,
  `Testing and servicing: it is strongly recommended that the system is maintained as ${BS}, Section 6 recommends: tested by the user every week, from a different manual call point each time, and inspected and serviced by a competent person about every six months.`,
]
const KEEP = 'Keep this certificate with the log book and the drawings of the system, and show it to whoever services, extends or alters it.'
const guidance = (title: string, ...body: string[]): SectionDef => ({ kind: 'text', id: 'guidance', title, body })
/** The sorts of premises such a system is found in, for the design. */
const PREMISES = [
  ...['Offices', 'Shop or showroom', 'Factory or workshop', 'Warehouse or store', 'School, college or nursery', 'Hotel, guest house or hostel', 'Care home', 'Hospital, surgery or clinic', 'Restaurant, public house or café'],
  ...['Hall, theatre or other place of assembly', 'Place of worship', 'Sports or leisure building', 'Flats: the common parts', 'House in multiple occupation', 'Farm building', 'Mixed use', 'Other'],
]

export const FIRE_DESIGN: FormDef = {
  id: 'fire-design',
  title: 'Fire Detection and Fire Alarm System — Design Certificate',
  short: 'Fire alarm design',
  prefix: 'FAG',
  standard: BS,
  category: 'Fire detection and alarm',
  description: 'What the system is for, its category, the areas protected and how false alarms are kept down, signed by the designer.',
  aka: ['design certificate', 'annex G', 'G.1'],
  sections: [
    CLIENT,
    place(ABOUT, COVERED, WORK_IS),
    system('must', [sel('premisesType', 'Type of premises', PREMISES, 8, { need: 'should' }), t('propertyAge', 'Estimated age of the property', 4, { placeholder: 'e.g. 30 years, or built in 1998' }), t('premisesOther', 'What sort of premises', 12, { quiet: true, ask: true, need: 'should', when: 'premisesType=Other' })]),
    {
      kind: 'fields',
      id: 'design',
      title: 'Objectives and areas protected',
      fields: [
        a('objectives', 'Objectives of protection proposed for the design of the system', { need: 'should', ask: true, placeholder: 'e.g. Protection of life: early warning for everyone in the building, as the fire risk assessment asks' }),
        // L2/P2 is how a combined system was put down on the certificates before these, which this one may start from
        a('areasProtected', 'Brief description of the areas protected', { need: 'should', when: 'fireCategory=L2|L3|L4|L5|P2|L2/P2', hint: 'Not asked for on category L1, M or P1' }),
      ],
    },
    {
      kind: 'checklist',
      id: 'limits',
      title: 'Limitation of false alarms',
      note: `Account has been taken of the guidance in ${BS}, Section 3 and, more specifically, of the following measures to limit false alarms.`,
      outcomes: ['✓'],
      pick: true,
      items: [
        it('1', 'The system includes manual call points, and their type and siting take account of the guidance in Section 3'),
        it('2', 'The system incorporates automatic detection, and account has been taken of reasonably foreseeable causes of unwanted alarms, particularly in the selection and siting of detectors'),
        it('3', 'An appropriate analogue addressable system has been specified'),
        it('4', 'An appropriate multi-sensor system has been specified'),
        it('5', 'A time-related system has been specified', { asks: 'Details' }),
        it('6', 'Fire alarm signals from automatic fire detectors result initially in a staff alarm, which delays a general alarm, or the transmission of signals to an alarm receiving centre', { asks: 'For', unit: 'minutes' }),
        it('7', 'Appropriate guidance has been provided for the user to enable limitation of false alarms'),
        it('8', 'Other measures', { asks: 'What they are' }),
      ],
    },
    {
      kind: 'fields',
      id: 'completion',
      title: 'Soak test and verification',
      fields: [
        yn('soakTest', 'Soak test following commissioning', 8, ['Recommended', 'Not necessary: no more than 50 automatic fire detectors'], { need: 'should', fact: true }),
        t('soakWeeks', 'Period of the soak test, in weeks', 4, { when: 'soakTest=Recommended', usual: '1', need: 'should', hint: 'Not less than one week' }),
        yn('verification', `Verification that the system complies with ${BS} should be carried out on completion (Clause 41)`, 12, ['Yes', 'No', 'To be decided by the purchaser or user'], { need: 'should', fact: true }),
      ],
    },
    varied(`the recommendations of ${BS}, Section 2 (see Clause 6)`),
    { kind: 'signatures', id: 'sign', title: 'Certification of design', roles: [sign('designer', 'For the design of the system', `${responsible('design of the fire detection and fire alarm system described above')}, certify that the design for which I/we have been responsible ${believe} the recommendations of ${BS}, Section 2 for the system category or categories given above, ${except}. ${liable('system')}`)] },
    guidance('What should follow', `Installation and commissioning: it is strongly recommended that both are carried out to ${BS}, Section 4 for the installation and Section 5 for the commissioning.`, ...LOOKING_AFTER),
  ],
}

export const FIRE_INSTALL: FormDef = {
  id: 'fire-install',
  title: 'Fire Detection and Fire Alarm System — Installation Certificate',
  short: 'Fire alarm installation',
  prefix: 'FAI',
  standard: BS,
  category: 'Fire detection and alarm',
  description: 'What was installed and to which specification, with the checks and cable tests, signed by the installer.',
  aka: ['installation certificate', 'annex G'],
  sections: [
    CLIENT,
    place(ABOUT, 'Extent of the installation work covered by this certificate', WORK_IS, a('specification', 'Specification against which the system was installed', { need: 'should', ask: true })),
    system('should'),
    {
      kind: 'checklist',
      id: 'checks',
      title: 'Installation checks',
      outcomes: PASS_FAIL,
      items: items('', [
        'Installed in accordance with the design specification and drawings',
        'Cable types fire-resisting as specified (standard or enhanced) and correctly supported with fire-resistant fixings',
        'Cables segregated from other services and mechanically protected where required',
        'Mains supply from a dedicated circuit, labelled, with isolation as recommended',
        'Wiring tested: insulation resistance of all installed cables',
        'Wiring tested: earth continuity and, where applicable, loop resistance',
        'Penetrations through fire-resisting construction fire-stopped',
        'Detector, call point and sounder positions as designed; call points at the recommended height',
        'Wiring installed in accordance with BS 7671; Electrical Installation Certificate issued for the mains supply',
        'As-fitted drawings and cable test results handed to the commissioning engineer',
      ]),
    },
    { kind: 'table', id: 'cables', title: 'Cable test results', columns: [{ id: 'circuit', label: 'Circuit / loop', w: 8 }, { id: 'cable', label: 'Cable type', w: 6 }, { id: 'ir', label: 'Insulation resistance (MΩ)', w: 5 }, { id: 'cont', label: 'Continuity (Ω)', w: 4 }, { id: 'notes', label: 'Notes', w: 8 }], addLabel: 'Add circuit', none: 'Not on this certificate. Who they were given to is said below.' },
    {
      kind: 'fields',
      id: 'wiring',
      title: 'Inspection and testing of the wiring',
      note: `The wiring has been tested in accordance with the recommendations of ${BS}, Clause 36.`,
      fields: [
        t('resultsTo', 'Test results have been recorded and provided to', 12, { need: 'should', placeholder: 'Whoever is commissioning the system' }),
        t('drawingsTo', 'Unless supplied by others, the as-fitted drawings have been supplied to the person responsible for commissioning the system', 12, { placeholder: 'Who that is, or that others have supplied them' }),
      ],
    },
    varied(`the specification and/or ${BS}, Section 4 (see Clause 6)`),
    { kind: 'signatures', id: 'sign', title: 'Certificate of installation', roles: [sign('installer', 'For the installation of the system', `${responsible('installation of the fire detection and fire alarm system described above')}, certify that the installation for which I/we have been responsible ${believe} the specification described above and with the recommendations of ${BS}, Section 4, ${except}. ${liable('system')}`)] },
    guidance('What should follow', `This certificate is for the installation alone. Before the system is relied on it should be commissioned by a competent person, as ${BS}, Section 5 recommends.`, KEEP),
  ],
}

export const FIRE_COMMISSION: FormDef = {
  id: 'fire-commission',
  title: 'Fire Detection and Fire Alarm System — Commissioning Certificate',
  short: 'Fire alarm commissioning',
  prefix: 'FAC',
  standard: BS,
  category: 'Fire detection and alarm',
  description: 'That every device, the panel, the power supplies and the cause and effect have been tested, and what is left to do.',
  aka: ['commissioning certificate', 'annex G'],
  sections: [
    CLIENT,
    place(ABOUT, COVERED, WORK_IS),
    system('should'),
    {
      kind: 'checklist',
      id: 'checks',
      title: 'Commissioning checks',
      outcomes: PASS_FAIL,
      items: items('', [
        'Every manual call point tested and correctly identified at the panel',
        'Every automatic detector tested with the appropriate test medium and correctly identified',
        'Every alarm device operates; sound pressure levels measured and adequate in all areas',
        'Visual alarm devices operate and are adequate where provided',
        'Control and indicating equipment functions, indications and controls checked',
        'Zone plan displayed adjacent to the control and indicating equipment',
        'Cause and effect (programming) verified against the specification',
        'Fault monitoring of circuits verified (open and short circuit, device removal)',
        'Standby battery capacity adequate; charger and battery tested; mains failure simulated',
        'Alarm transmission to the alarm receiving centre tested (where provided)',
        'Interfaces with other systems tested: door release, lifts, plant shutdown, suppression',
        ['No obvious potential for unwanted alarms; measures to limit false alarms considered', 'Section 3'],
        ['Log book, operating instructions and as-fitted drawings provided to the user', 'Clause 38'],
        'Responsible person instructed in the operation of the system',
      ]),
    },
    {
      kind: 'checklist',
      id: 'examined',
      title: 'System examination',
      outcomes: PASS_FAIL,
      items: [
        it('15', 'All equipment operates correctly'),
        it('16', 'Installation work is, as far as can reasonably be ascertained, of an acceptable standard'),
        it('17', `The entire system has been inspected and tested in accordance with the recommendations of ${BS}`, { ref: 'Clause 37' }),
        it('18', 'The system performs as required by the specification, a copy of which I/we have been given', { asks: 'Specification prepared by' }),
      ],
    },
    {
      kind: 'fields',
      id: 'readings',
      title: 'Readings and outstanding work',
      fields: [
        t('spl', 'Lowest sound pressure level recorded', 4, { unit: 'dB(A)' }),
        t('battery', 'Standby battery capacity fitted', 4, { unit: 'Ah' }),
        t('standby', 'Standby duration provided', 4, { unit: 'h' }),
        a('outstanding', 'Outstanding work or defects', { need: 'should', hint: 'Write “None” where there is nothing left to do' }),
        yn('outstandingBy', 'That work should be completed', 12, ['Before the system becomes operational', 'After the system becomes operational'], { need: 'should', when: 'outstanding!=None|N/A' }),
      ],
    },
    {
      kind: 'fields',
      id: 'advice',
      title: 'Soak test and false alarms',
      fields: [
        t('soakWeeks', 'Soak test recommended before the system becomes operational: period in weeks', 12, { need: 'should', hint: 'One week, or longer where the specification says so or you recommend it. N/A where there is to be none.' }),
        a('falseAlarmCauses', 'Potential causes of false alarms to be considered at the next service visit'),
      ],
    },
    varied(`the recommendations of ${BS}, Clause 37 (see Clause 6)`),
    { kind: 'signatures', id: 'sign', title: 'Certificate of commissioning', roles: [sign('commissioner', 'For the commissioning of the system', `${responsible('commissioning of the fire detection and fire alarm system described above')}, certify that the work for which I/we have been responsible ${believe} the recommendations of ${BS}, Clause 37, ${except}. ${liable('work')}`)] },
    guidance('What should follow', ...LOOKING_AFTER, KEEP),
  ],
}

export const FIRE_ACCEPT: FormDef = {
  id: 'fire-accept',
  title: 'Fire Detection and Fire Alarm System — Acceptance Certificate',
  short: 'Fire alarm acceptance',
  prefix: 'FAA',
  standard: BS,
  category: 'Fire detection and alarm',
  description: 'Signed for the purchaser when the finished system, its drawings and its log book are taken over.',
  aka: ['acceptance certificate', 'handover', 'annex G'],
  sections: [
    CLIENT,
    place(ABOUT, COVERED, WORK_IS),
    system(),
    {
      kind: 'checklist',
      id: 'accepted',
      title: 'Acceptance procedures',
      outcomes: PASS_FAIL,
      items: [
        head('taken', 'The system and its use', { as: '' }),
        it('1', 'All installation work appears to be satisfactory'),
        it('2', 'The system is capable of giving a fire alarm signal'),
        it('3', 'The facility for remote transmission of alarms to an alarm receiving centre (where provided) operates correctly', { covers: 'N/A where there is no link to one.' }),
        it('4', 'A suitable zone plan, or other suitable diagram, of the premises is provided on or beside all control and indicating equipment'),
        it('5', 'Sufficient representatives of the user have been properly instructed in the use of the system, including at least all means of triggering fire signals, silencing and resetting the system, and the avoidance of false alarms'),
        it('6', 'All relevant tests defined in the purchasing specification have been witnessed', { covers: 'N/A where it asked for none.' }),
        head('documents', 'Documents provided to the purchaser or user', { as: '' }),
        it('7', 'As-fitted drawings'),
        it('8', 'Operating and maintenance instructions'),
        it('9', 'Certificates of design, installation and commissioning'),
        it('10', 'A log book'),
        it('11', 'Electrical Installation Certificate to BS 7671:2018+A4:2026 for the supply to all mains-related wiring'),
      ],
    },
    { kind: 'fields', id: 'before', title: 'Outstanding work', fields: [a('outstanding', 'Work required before the system can be accepted', { need: 'should', hint: 'Write “None” where there is nothing left to do' })] },
    DOCUMENTS,
    { kind: 'signatures', id: 'sign', title: 'Certificate of acceptance', roles: [sign('customer', 'For the acceptance of the system', `${responsible('acceptance of the fire detection and fire alarm system described above')}, accept the system on my/our own behalf or on behalf of the organisation named below. ${liable('work')}`, { optional: false })] },
    guidance('What should follow', ...LOOKING_AFTER, KEEP),
  ],
}

export const FIRE_VERIFY: FormDef = {
  id: 'fire-verify',
  title: 'Fire Detection and Fire Alarm System — Verification Certificate',
  short: 'Fire alarm verification',
  prefix: 'FAV',
  standard: BS,
  category: 'Fire detection and alarm',
  description: 'A check by somebody else that the finished system does what BS 5839-1 recommends.',
  aka: ['verification certificate', 'annex G'],
  sections: [
    CLIENT,
    place(ABOUT, COVERED, WORK_IS),
    system(),
    { kind: 'fields', id: 'verified', title: 'The verification', fields: [a('verifyScope', 'Scope and extent of the verification work', { need: 'must', ask: true })] },
    {
      kind: 'checklist',
      id: 'opinion',
      title: 'Opinion',
      outcomes: PASS_FAIL,
      items: [
        it('1', `In my/our opinion, as far as can reasonably be ascertained from the scope of work described above, the system complies with, and has been commissioned in accordance with, the recommendations of ${BS}, other than in respect of variations already identified in the certificates of design, installation or commissioning`),
        it('2', 'In my/our opinion, there is no obvious potential for an unacceptable rate of false alarms'),
      ],
    },
    { kind: 'fields', id: 'findings', title: 'What was found', fields: [a('nonCompliances', `Non-compliances with the recommendations of ${BS} that have been identified, other than variations in the design, installation or commissioning certificate`, { need: 'should', hint: 'Write “None” where there were none' })] },
    DOCUMENTS,
    { kind: 'signatures', id: 'sign', title: 'Certificate of verification', roles: [sign('verifier', 'For the verification of the system', `${responsible('verification of the fire detection and fire alarm system described above')}, certify that the verification work for which I/we have been responsible ${believe} the recommendations of ${BS}, Clause 41. ${liable('work')}`)] },
    guidance('What should follow', 'Any non-compliance listed above should be put right, unless everybody it concerns agrees to it as a variation, of a kind that Clause 6 allows, and it is recorded in the log book.', KEEP),
  ],
}

const [QUARTERLY, PERIODIC, YEARLY, TAKEOVER] = ['Quarterly inspection of vented batteries', 'Periodic inspection and test', 'Inspection and test over a 12-month period', 'Change of servicing organisation']
const [IN_PERIODIC, IN_YEARLY] = [`visitCovers=${PERIODIC}`, `visitCovers=${YEARLY}`]
/** A call-out is to put something right, not to go through the system. */
const A_SERVICE = 'visitType!=Special / call-out'
/**
 * When the next one is due is only for a visit that has gone through something, and waits until it is said that this one has:
 * six months from a call-out, or from a look at the batteries alone, would put the next service off without anybody saying so.
 */
const [LOOKED, SERVICED] = [`visitCovers=${QUARTERLY}|${PERIODIC}|${YEARLY}|${TAKEOVER}`, `visitCovers=${PERIODIC}|${YEARLY}|${TAKEOVER}`]
const CIE = 'CIE: control and indicating equipment, which is the fire alarm panel.'

/**
 * What the codes on a service come to. One C1 or C2 and the system is not satisfactory, as is printed over the box for it. A
 * line that is crossed with nothing said about it has still to be given a code, and there is no result to offer until it has.
 * There is none for a system that was not left working with nothing coded to say why, nor for a call-out, which does not go
 * through the system.
 */
function assessService(data: Record<string, unknown>): Assessment {
  const { C1: c1, C2: c2, C3: c3, FI: fi } = codesOn(data)
  const tally = [c1 && `${c1} × C1`, c2 && `${c2} × C2`, fi && `${fi} × FI`, c3 && `${c3} × C3`].filter(Boolean).join(', ')
  if (c1 + c2) return { level: 'bad', label: 'UNSATISFACTORY', text: `${tally}. A C1 or a C2 means that the system is not satisfactory for continued use until it has been put right.` }
  if (!holds(A_SERVICE, data)) return { level: 'none', label: 'No overall assessment on a call-out', text: 'A call-out is to put something right. It does not go through the whole system, so there is no overall assessment to give: say whether the system was left fully operational.' }
  const lines = partsOn(FIRE_SERVICE, data).flatMap((s) => (s.kind === 'checklist' ? allItems(s, data).flatMap((i) => (i.head ? [] : [str(data[chkKey(s.id, i.no)])])) : []))
  const [crossed, said, left] = [lines.filter((v) => v === '✗').length, observations(data).length, lines.filter((v) => !v).length]
  if (crossed > said) return { level: 'none', label: 'Not coded yet', text: `${crossed} ${crossed === 1 ? 'line is' : 'lines are'} marked ✗, with ${said ? `only ${said}` : 'no'} ${said === 1 ? 'observation' : 'observations'} to say what is wrong. Give each a code, and the result follows from those.` }
  if (str(data.systemOperational) === 'No') return { level: 'none', label: 'Not left fully operational', text: 'Nothing is coded C1 or C2, yet the system was not left fully operational. Say in the observations what is wrong with it, with a code.' }
  if (fi) return { level: 'warn', label: 'Check: FI recorded', text: `${tally}. Decide whether what has still to be looked into affects your overall assessment, and say so in the general condition.` }
  // a few lines say N/A to begin with, for what most systems do not have: that is not to have looked at anything
  if (!said && lines.every((v) => !v || notHere(v))) return { level: 'none', label: 'Not inspected yet', text: 'Nothing has been recorded on the lists yet, so there is no result to give.' }
  // what it rests on is said with it, so that nobody calls a whole system satisfactory by half a list or by its batteries
  const still = left ? ` ${left} ${left === 1 ? 'line has' : 'lines have'} no outcome yet.` : ''
  const alone = str(data.visitCovers) === QUARTERLY ? ' Only the batteries are looked at on this visit.' : ''
  return { level: 'ok', label: 'SATISFACTORY', text: `${tally ? `${tally}. Improvement is recommended, but nothing recorded prevents continued use.` : 'Nothing is coded C1 or C2.'}${still}${alone}` }
}

export const FIRE_SERVICE: FormDef = {
  id: 'fire-service',
  title: 'Fire Detection and Fire Alarm System — Inspection and Servicing Certificate',
  short: 'Fire alarm service',
  prefix: 'FAS',
  standard: BS,
  category: 'Fire detection and alarm',
  description: 'A service visit: what was inspected and tested, what was found, whether it was left working and when the next one is due.',
  aka: ['inspection and servicing report', 'fire alarm test', 'six-monthly service', 'maintenance', 'call-out', 'annex G'],
  assess: assessService,
  sections: [
    CLIENT,
    place(ABOUT, COVERED),
    system('should', [], [a('systemDetails', 'Other details of the system', { quiet: true })]),
    {
      kind: 'fields',
      id: 'visit',
      title: 'The visit and its limitations',
      fields: [
        d('visitDate', 'Date of the inspection and servicing', 3),
        sel('visitType', 'Type of visit', ['Six-monthly', 'Quarterly', 'Annual', 'Special / call-out'], 3, { hint: 'Special / call-out is to put something right, with no lists to go through. The first visit after another firm had the servicing is one of the other three.' }),
        any('visitCovers', 'This visit covers', [QUARTERLY, PERIODIC, YEARLY, TAKEOVER], 6, { need: 'must', ask: true, when: A_SERVICE, hint: 'A six-monthly visit is the periodic one, and an annual visit has the 12-month items as well. Add the change of servicing organisation on the first visit after another firm. The lists to go through come up for what is chosen.' }),
        // that there was nothing which could not be got at is found out on the day, so it is offered here and never put in
        a('operationalLimitations', 'Agreed and operational limitations of the inspection and servicing, with the reasons', { usual: 'None', ask: true, need: 'should', placeholder: 'e.g. The lift motor room, which was locked' }),
        t('agreedWith', 'Agreed with', 12, { when: 'operationalLimitations!=None|N/A' }),
      ],
    },
    {
      kind: 'checklist',
      id: 'inspected',
      title: 'Items inspected',
      note: `Structural changes, or changes in how the building is used, may have affected compliance with ${BS}.`,
      when: IN_PERIODIC,
      outcomes: PASS_FAIL,
      items: [
        head('premises', 'Premises', { as: '' }),
        it('1.1', 'Visual inspection: no structural or occupancy changes affecting the system'),
        it('1.2', 'Manual call points suitably sited'),
        it('1.3', 'Manual call points unobstructed'),
        it('1.4', 'Manual call points conspicuous'),
        it('1.5', 'All exits, including any new exits, have manual call points'),
        it('1.6', 'Automatic fire detectors suitable for the use or occupancy of the building'),
        it('1.7', 'Automatic fire detectors suitably sited'),
        it('1.8', 'Fire alarm devices suitably sited'),
        it('1.9', 'No partitions within 500 mm horizontally of any automatic fire detector', { ref: 'Clause 21.2' }),
        it('1.10', 'No storage within 300 mm of ceilings', { ref: 'Clause 21.2' }),
        it('1.11', 'Clear space of 500 mm below each automatic fire detector', { ref: 'Clause 21.2' }),
        it('1.12', 'Ability of each automatic fire detector to receive the stimulus it is designed to detect not impeded by any other means'),
        it('1.13', 'Use or occupancy of the building does not make existing types of automatic fire detector unsuitable for detecting fire, or prone to unwanted alarms'),
        it('1.14', 'Additional fire detection and alarm equipment provided in any extensions or alterations to the building'),
        head('documentation', 'Documentation', { as: '' }),
        it('1.15', 'System log book examined'),
        it('1.16', 'Any faults recorded have been attended to'),
        it('1.17', 'Zone plan present and correct'),
        head('false', 'False alarms', { as: '' }),
        it('1.18', 'Record of false alarms checked', { ref: 'Section 3' }),
        it('1.19', 'Rate of false alarms during the previous 12 months recorded', { ref: 'Section 3' }),
        it('1.20', 'Action taken in respect of false alarms complies with the recommendations', { ref: 'Section 3', asks: 'Action taken' }),
      ],
    },
    {
      kind: 'checklist',
      id: 'tested',
      title: 'Items tested',
      key: CIE,
      when: IN_PERIODIC,
      outcomes: PASS_FAIL,
      cols: 2,
      items: [
        it('2.1', 'Fire alarm functions of the CIE checked by operating at least one detector or manual call point in each circuit, and an entry made in the log book of which were used'),
        it('2.2', 'Fire alarm devices (sounders, visual alarms) operate'),
        it('2.3', 'Controls and visual indicators at the CIE checked for correct operation'),
        it('2.4', 'Ancillary functions of the CIE tested'),
        it('2.5', 'Manufacturer’s checks and tests of the CIE performed'),
        it('2.6', 'Fault indicators and their circuits checked by simulation of fault conditions'),
        it('2.7', 'Automatic transmission of the alarm signal to the receiving centre (where provided)', { covers: 'N/A where there is no link to one.' }),
        it('2.8', 'Automatic transmission of other signals, such as fault signals, to the receiving centre (where provided)', { covers: 'N/A where there is no link to one.' }),
        it('2.9', 'Standby battery disconnected and full load alarm simulated'),
        it('2.10', 'Mains disconnected and batteries momentarily load tested (other than those within the devices of a radio-linked system)'),
        it('2.11', 'Standby batteries and charger tested; batteries within service life'),
        it('2.12', 'Specific gravity of each cell of vented batteries checked', { usual: 'N/A' }),
        it('2.13', 'Radio systems serviced in accordance with the manufacturer’s recommendations', { usual: 'N/A' }),
        it('2.14', 'Printers checked for correct operation', { usual: 'N/A' }),
        it('2.15', 'Printers checked that characters are legible', { usual: 'N/A' }),
        it('2.16', 'Print consumables sufficient to last until the next service visit', { usual: 'N/A' }),
        it('2.17', 'Manufacturers’ checks and tests of other equipment performed'),
        it('2.18', 'Manual call points operated (proportion this visit; all within 12 months)', { asks: 'This visit' }),
        it('2.19', 'Automatic detectors functionally tested (proportion this visit; all within 12 months)', { asks: 'This visit' }),
      ],
    },
    {
      kind: 'checklist',
      id: 'repairs',
      title: 'Arrangements for the repair of faults or damage',
      when: IN_PERIODIC,
      outcomes: PASS_FAIL,
      cols: 2,
      items: [
        it('3.1', 'Emergency call-out arrangement in place where maintenance is carried out by a third party'),
        it('3.2', 'Name and telephone number of any third party responsible for maintenance prominently displayed at the main fire alarm panel (CIE)'),
        it('3.3', 'Records and documentation give information on the maintenance arrangements', { ref: 'Clause 38' }),
        it('3.4', 'User records faults or damage in the log book'),
        it('3.5', 'User arranges for repairs to be carried out as soon as possible'),
      ],
    },
    {
      kind: 'checklist',
      id: 'yearInspected',
      title: 'Over a 12-month period: items inspected',
      when: IN_YEARLY,
      outcomes: PASS_FAIL,
      cols: 2,
      items: [
        head('yearPremises', 'Premises', { as: '' }),
        it('4.1', 'Automatic fire detectors unpainted'),
        it('4.2', 'Automatic fire detectors undamaged'),
        it('4.3', 'Visual fire alarm devices not obstructed', { covers: 'N/A where there are none.' }),
        it('4.4', 'Lenses of visual fire alarm devices clean', { covers: 'N/A where there are none.' }),
        it('4.5', 'Readily accessible cable fixings secure'),
        it('4.6', 'Readily accessible cable fixings undamaged'),
        head('yearDocumentation', 'Documentation', { as: '' }),
        it('4.7', 'Cause and effect programme confirmed as being correct'),
      ],
    },
    {
      kind: 'checklist',
      id: 'yearTested',
      title: 'Over a 12-month period: items tested',
      key: CIE,
      when: IN_YEARLY,
      outcomes: PASS_FAIL,
      cols: 2,
      items: [
        it('5.1', 'Switch mechanism of every manual call point'),
        it('5.2', 'Fire alarm devices checked for correct operation'),
        it('5.3', 'Automatic fire detectors functionally tested, including heat, point smoke, optical beam smoke, carbon monoxide, flame and multi-sensor detectors and aspirating systems'),
        it('5.4', 'Cause and effect interfaces tested (door release, plant shutdown etc.)', { covers: 'N/A where there are none.' }),
        it('5.5', 'Manufacturer’s annual checks and tests of the CIE carried out'),
        it('5.6', 'Radio signal strengths checked for adequacy', { usual: 'N/A' }),
        it('5.7', 'Analogue values, where the system enables them to be determined, each confirmed to be within the range specified by the manufacturer'),
        it('5.8', 'Standby power supply capacity checked'),
        it('5.9', 'All unmonitored, permanently illuminated filament lamp indicators at the CIE replaced', { usual: 'N/A' }),
        it('5.10', 'Checks recommended by manufacturers of other components of the system carried out'),
      ],
    },
    {
      kind: 'checklist',
      id: 'batteries',
      title: 'Quarterly inspection of vented batteries',
      when: `visitCovers=${QUARTERLY}`,
      outcomes: PASS_FAIL,
      items: [it('6.1', 'Batteries checked'), it('6.2', 'Battery connections checked'), it('6.3', 'Electrolyte levels checked and topped up as necessary')],
    },
    {
      kind: 'checklist',
      id: 'takeover',
      title: 'Additional checks upon a change of servicing organisation',
      when: `visitCovers=${TAKEOVER}`,
      outcomes: PASS_FAIL,
      cols: 2,
      items: [
        it('7.1', 'Adequate number of manual call points', { ref: 'Clause 19' }),
        it('7.2', 'Adequate provision of fire detection for the category of system'),
        it('7.3', 'Sound pressure levels comply with the recommendations', { ref: 'Clause 15' }),
        it('7.4', 'Changes in use, layout or construction of the premises have not reduced the effectiveness of the system'),
        it('7.5', 'Cabling has fire resistance complying with the recommendations', { ref: 'Clause 25' }),
        it('7.6', 'Circuits monitored in compliance with the recommendations', { ref: 'Clause 11' }),
        it('7.7', 'Requirements of BS 7671 are met'),
        it('7.8', 'Standby power supplies provided'),
        it('7.9', 'Standby power supplies comply with the recommendations', { ref: 'Clause 24.3' }),
        it('7.10', 'Exposure to false alarms not excessive', { ref: 'Section 3' }),
        it('7.11', 'Experience of false alarms not excessive', { ref: 'Section 3' }),
        it('7.12', 'Existing records checked'),
        it('7.13', 'Log book available, or a suitable one provided by the servicing organisation', { ref: 'Clause 48' }),
      ],
    },
    { kind: 'fields', id: 'findings', title: 'Work carried out', fields: [a('workDone', 'What was done, with any parts that were fitted'), a('defects', 'Defects found and recommendations', { quiet: true, hint: 'Give each defect a code in the observations. This is for whatever else there is to say about them.' })] },
    { kind: 'observations', id: 'obs', title: 'Observations and recommendations for actions to be taken', note: 'Going by what was done on this visit, and subject to the limitations given above:', own: true, asks: true, none: 'There are no items adversely affecting the operational performance of the fire detection and alarm system.' },
    {
      kind: 'fields',
      id: 'summary',
      title: 'Summary of the inspection and servicing',
      note: 'Anything coded C1 or C2 makes the system unsatisfactory for continued use: a C1 should be put right at once, and a C2 as a matter of urgency. An FI should be looked into without delay, and a C3 improved as soon as practicable.',
      fields: [
        a('generalCondition', 'General condition of the fire detection and alarm system', { when: A_SERVICE }),
        sel('overall', 'Overall assessment of the system in terms of its suitability for continued use', ['SATISFACTORY', 'UNSATISFACTORY'], 8, { when: A_SERVICE }),
        yn('systemOperational', 'System left fully operational', 4, ['Yes', 'No'], { need: 'should' }),
        t('falseAlarms', 'Number of false alarms in the past 12 months', 3, { when: A_SERVICE }),
        t('falseAlarmRate', 'False alarms per 100 automatic fire detectors per annum', 3, { when: A_SERVICE, hint: 'The number of false alarms × 100 ÷ the number of automatic fire detectors. “Not applicable” for a category M system' }),
        yn('defectsReported', 'Outstanding defects reported to the responsible person', 3),
        yn('logEntered', 'Work carried out and faults identified entered in the system log book', 3, ['Yes', 'No']),
        ...nextOne('Next inspection and servicing recommended after no more than (going by a risk assessment of the type of system and its environment, and provided that what is coded is dealt with as above)', '6 months', 'Next service due by').map((f) => ({ ...f, when: f.id === 'nextVisit' ? LOOKED : SERVICED })),
      ],
    },
    varied(`the recommendations of ${BS}, Clause 43 or Clause 44`, 6),
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Certification of inspection and servicing',
      roles: [
        sign('engineer', 'For the inspection and servicing of the system', `${responsible('servicing of the fire detection and fire alarm system described above')}, certify that the work for which I/we have been responsible ${believe} the recommendations of ${BS}, Clause 43 for what this visit covers and, for a change of servicing organisation, a special visit or a call-out, Clause 44, ${except}. ${liable('system')}`),
        sign('customer', 'Received by (responsible person)', 'I acknowledge receipt of this certificate and the findings recorded.'),
      ],
    },
  ],
}

export const FIRE_MODIFY: FormDef = {
  id: 'fire-modify',
  title: 'Fire Detection and Fire Alarm System — Extension or Modification Certificate',
  short: 'Fire alarm extension or change',
  prefix: 'FAM',
  standard: BS,
  category: 'Fire detection and alarm',
  description: 'For a system that has been extended or altered: what was done, and that the rest of it still works as it should.',
  aka: ['modification certificate', 'extensions or modifications', 'alteration', 'annex G'],
  sections: [
    CLIENT,
    place(ABOUT, 'Extent of the system covered by this certificate'),
    system(),
    { kind: 'fields', id: 'change', title: 'The extension or modification', fields: [a('modification', 'Details of the extension or modification', { need: 'must', ask: true })] },
    {
      kind: 'checklist',
      id: 'after',
      title: 'Testing and drawings',
      outcomes: PASS_FAIL,
      items: [
        it('1', `Following the extension or modification, the system has been either recommissioned in accordance with ${BS}, Clause 45, or tested in accordance with Clause 46`, { asks: 'Which was done' }),
        it('2', 'Following the extension or modification, as-fitted drawings and other system records have been updated as appropriate'),
      ],
    },
    varied(`the recommendations of ${BS}, Clause 45 or Clause 46`),
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Certificate of modification',
      roles: [
        sign('engineer', 'For the extension or modification of the system', `${responsible('extension or modification of the fire detection and fire alarm system described above')}, certify that the work for which I/we have been responsible has, to the best of my/our knowledge and belief, been carried out in accordance with the recommendations of ${BS}, Clause 45 or Clause 46 respectively, ${except}. I/we confirm that it has introduced no additional variations from the recommendations of ${BS} other than those recorded above. ${liable('system')}`),
      ],
    },
    guidance('What should follow', 'Whoever services the system should be told what has been changed.', KEEP),
  ],
}

/** The sorts of device there are, in the words of the standard, with the ones that are drawn on a plan first. */
export const DEVICE_TYPES = [
  ...['Smoke detector', 'Heat detector', 'Carbon monoxide detector', 'Manual call point', 'Sounder / beacon', 'Fire alarm panel'],
  ...['Multi-sensor detector', 'Optical beam smoke detector', 'Aspirating system', 'Flame detector', 'Duct smoke detector', 'Sounder', 'Visual alarm device', 'Sounder and visual alarm device', 'Repeater panel', 'Power supply unit', 'Interface unit', 'Door release', 'Other'],
]

export const FIRE_DEVICES: FormDef = {
  id: 'fire-devices',
  title: 'Fire Detection and Fire Alarm System — Device List',
  short: 'Fire alarm device list',
  prefix: 'FAL',
  standard: BS,
  category: 'Fire detection and alarm',
  description: 'Every detector, call point and sounder with its zone and where it is.',
  aka: ['asset list', 'device schedule', 'zone list'],
  sections: [
    CLIENT,
    { kind: 'fields', id: 'installation', title: ABOUT, fields: [a('siteAddress', 'Installation address', { need: 'must' }), t('extent', 'Extent of the fire detection and alarm system on this list', 12, { usual: 'The whole of the system' })] },
    system(),
    {
      kind: 'table',
      id: 'devices',
      title: 'Fire alarm device list',
      columns: [{ id: 'no', label: 'No.', w: 3 }, { id: 'zone', label: 'Zone', w: 3 }, { id: 'type', label: 'Type of device', w: 8, type: 'select', options: DEVICE_TYPES, need: 'should' }, { id: 'location', label: 'Location', w: 12, need: 'should' }, { id: 'comments', label: 'Comments', w: 10 }],
      addLabel: 'Add a device',
    },
    { kind: 'fields', id: 'remarks', title: 'Additional comments', fields: [a('comments', 'Comments on the system or this list', { usual: 'None' })] },
    { kind: 'signatures', id: 'sign', title: 'Signature', roles: [sign('engineer', 'For the testing and inspection of the fire alarm system', 'I/we confirm that this is, to the best of my/our knowledge and belief, a true list of the devices in the fire detection and fire alarm system described above.')] },
  ],
}
