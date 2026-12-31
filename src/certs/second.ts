// The forms as they were before the certificates of the other software were matched box for box: the second layout there has
// been. A certificate that went out on one of these stays on it, box for box and word for word, and one that was being written
// when they changed can be finished on it. Nothing new is started on them, and nothing in here is to be changed.

import { STANDARD } from '../elec/bs7671'
import { assessEicr } from './assess'
import { REMEDIAL_DONE } from './names'
import type { CheckItem, FieldDef, FormDef, SectionDef } from './schema'

const h = (no: string, text: string, ref?: string): CheckItem => ({ no, text, head: true, ref })
const i = (no: string, text: string, ref?: string, more?: Partial<CheckItem>): CheckItem => ({ no, text, ref, ...more })
/** One kept under a name of its own, with the number it is known by. */
const as = (no: string, says: string, text: string, ref?: string, more?: Partial<CheckItem>): CheckItem => ({ no, as: says, text, ref, ...more })

/** Schedule of inspections for new work (Electrical Installation Certificate): one outcome for each part of the installation. */
const EIC_ITEMS: CheckItem[] = [
  i('1.0', 'Condition of consumer’s intake equipment (visual inspection only)', undefined, { covers: 'Service cable, service head, earthing arrangement, meter tails, metering equipment, and the isolator where there is one.' }),
  i('2.0', 'Parallel or switched alternative sources of supply', '551.6; 551.7', { covers: 'Adequate arrangements where a generating set works as a switched alternative to the public supply, or in parallel with it.' }),
  i('3.0', 'Protective measure: automatic disconnection of supply', 'Section 411', {
    covers: 'Earthing arrangement or electrode, earthing conductor and main bonding with their connections and access to them, safety labels, and RCDs for fault protection.',
  }),
  i('4.0', 'Basic protection', '416.1; 416.2', { covers: 'Live parts covered with insulation throughout, and barriers or enclosures with the right IP rating.' }),
  i('5.0', 'Protective measures other than ADS', 'Sections 412 to 414', { covers: 'SELV, PELV, double or reinforced insulation, and electrical separation such as a shaver supply unit.' }),
  i('6.0', 'Additional protection', '415.1; 415.2', { covers: 'RCDs not exceeding 30 mA, and supplementary bonding.' }),
  i('7.0', 'Distribution equipment', undefined, {
    covers:
      'Access and working space, security of fixing, enclosures for IP and fire rating, cable entries protected and free of heating effects, components suitable for the assembly, connections tight and in the right terminals, protective devices of the right type and rating, surge protection and AFDDs where required.',
  }),
  i('8.0', 'Circuits (distribution and final)', undefined, {
    covers:
      'Conductors sized for their current, installation methods and external influences, support and protection against damage, concealed cables, fire barriers, separation of services, cpcs, identification of conductors, accessories, and 30 mA RCD protection for sockets, outdoor equipment, cables in walls and lighting in homes.',
  }),
  i('9.0', 'Isolation and switching', 'Chapter 46; Section 537', { covers: 'Main linked switch, isolators, switching off for mechanical maintenance, emergency switching, functional switching and firefighter’s switches.' }),
  i('10.0', 'Current-using equipment (permanently connected)', undefined, { covers: 'Not damaged, securely fixed, suitable for where it is, no build-up of heat, overload or undervoltage protection where needed, and room to work on it.' }),
  i('11.0', 'Identification and notices', 'Section 514', {
    covers: 'Circuit charts, labels on switchgear and protective devices, RCD and AFDD test notices, periodic inspection notice, isolation, mixed colours and alternative supply warnings.',
  }),
  i('12.0', 'Location(s) containing a bath or shower', 'Section 701', { covers: '30 mA RCD protection for low voltage circuits, equipment suitable for the zones, and supplementary bonding where required.' }),
  i('13.0', 'Other special installations or locations', 'Part 7', { covers: 'Any others that are there, with the results of the particular inspections recorded.' }),
  i('14.0', 'Prosumer’s low voltage electrical installation(s)', 'Chapter 82', { covers: 'Local generation or storage that works with the public supply.' }),
  i('15.0', 'Stationary secondary batteries', 'Chapter 57', { covers: 'Location, ventilation, isolation, protection and labelling.' }),
  i('16.0', 'Power over data cabling, and functional earthing for ICT equipment', '716; 545', { covers: 'Cabling, bundling and bonding suitable for the current carried.' }),
]

/**
 * Schedule of inspections for a periodic report (EICR). Some items go by another name than their number: it is the one that
 * observations, templates and reports already written know them by.
 */
const EICR_ITEMS: CheckItem[] = [
  h('1.0', 'Intake equipment (visual inspection only)'),
  { no: '~1', as: '', head: true, note: true, text: 'An outcome against an item in this section, other than access to live parts, should not be used to determine the overall outcome.' },
  { no: '1.1~', as: '1.1', head: true, text: 'Distributor/supplier intake equipment' },
  as('1.1', '1.1.1', 'Service cable', undefined, { cross: true }),
  as('1.2', '1.1.2', 'Service head', undefined, { cross: true }),
  as('1.3', '1.1.3', 'Earthing arrangement', undefined, { cross: true }),
  as('1.4', '1.1.4', 'Meter tails', undefined, { cross: true }),
  as('1.5', '1.1.5', 'Metering equipment', undefined, { cross: true }),
  as('1.6', '1.1.6', 'Isolator (where present)', undefined, { cross: true }),
  { no: '~2', as: '', head: true, note: true, text: 'Where inadequacies in the intake equipment are found that may result in a dangerous or potentially dangerous situation, the person ordering the work and/or the dutyholder must be informed. It is strongly recommended that the person ordering the work informs the appropriate authority. For this section only, where inadequacies are found, a ✗ is put against the item and a comment is made in the observations.' },
  as('told', '', 'Has the person ordering the work / dutyholder been notified?'),
  as('1.2~', '1.2', 'Consumer’s isolator (where present)'),
  as('1.3~', '1.3', 'Consumer’s meter tails'),
  as('2.1', '2.0', 'Presence of adequate arrangements for other sources such as microgenerators', '551.6; 551.7'),
  h('3.0', 'Earthing / bonding arrangements', '411.3; Chapter 54'),
  i('3.1', "Presence and condition of distributor's earthing arrangement", '542.1.2.1; 542.1.2.2'),
  i('3.2', 'Presence and condition of earth electrode connection where applicable', '542.1.2.3'),
  i('3.3', 'Provision of earthing/bonding labels at all appropriate locations', '514.13.1'),
  i('3.4', 'Confirmation of earthing conductor size', '542.3; 543.1.1'),
  i('3.5', 'Accessibility and condition of earthing conductor at MET', '543.3.2'),
  i('3.6', 'Confirmation of main protective bonding conductor sizes', '544.1'),
  i('3.7', 'Condition and accessibility of main protective bonding conductor connections', '543.3.2; 544.1.2'),
  i('3.8', 'Accessibility and condition of other protective bonding connections', '543.3.1; 543.3.2'),
  h('4.0', 'Consumer unit(s) / distribution board(s)'),
  i('4.1', 'Adequacy of working space/accessibility to consumer unit/distribution board', '132.12; 513.1'),
  i('4.2', 'Security of fixing', '134.1.1'),
  i('4.3', 'Condition of enclosure(s) in terms of IP rating etc.', '416.2'),
  i('4.4', 'Condition of enclosure(s) in terms of fire rating etc.', '421.1.201; 526.5'),
  i('4.5', 'Enclosure not damaged/deteriorated so as to impair safety', '651.2'),
  i('4.6', 'Presence of main linked switch', '462.1.201'),
  i('4.7', 'Operation of main switch (functional check)', '643.10'),
  i('4.8', 'Manual operation of circuit-breakers and RCDs to prove disconnection', '643.10'),
  i('4.9', 'Correct identification of circuit details and protective devices', '514.8.1; 514.9.1'),
  i('4.10', 'Presence of RCD six-monthly test notice, where required', '514.12.2'),
  i('4.11', 'Presence of alternative supply warning notice at or near consumer unit/distribution board', '514.15'),
  i('4.12', 'Presence of other required labelling (please specify)', 'Section 514'),
  i('4.13', 'Compatibility of protective devices, bases and other components; correct type and rating (no signs of unacceptable thermal damage, arcing or overheating)', '411.3.2; 411.4; 411.5; 411.6; 432; 433'),
  i('4.14', 'Single-pole switching or protective devices in line conductor only', '132.14.1; 530.3.3'),
  i('4.15', 'Protection against mechanical damage where cables enter consumer unit/distribution board', '132.14.1; 522.8.1; 522.8.5; 522.8.11'),
  i('4.16', 'Protection against electromagnetic effects where cables enter consumer unit/distribution board/enclosures', '521.5.1'),
  i('4.17', 'RCD(s) provided for fault protection — includes RCBOs', '411.4.204; 411.5.2; 531.2'),
  i('4.18', 'RCD(s) provided for additional protection/requirements — includes RCBOs', '411.3.3; 415.1'),
  i('4.19', 'Confirmation of indication that SPD is functional', '651.4'),
  i('4.20', 'Confirmation that all conductor connections, including connections to busbars, are correctly located in terminals and are tight and secure', '526.1'),
  i('4.21', 'Adequate arrangements where a generating set operates as a switched alternative to the public supply', '551.6'),
  i('4.22', 'Adequate arrangements where a generating set operates in parallel with the public supply', '551.7'),
  i('4.23', 'Presence and operation of AFDD(s), where fitted or required', '421.1.7'),
  h('5.0', 'Final circuits'),
  i('5.1', 'Identification of conductors', '514.3.1'),
  i('5.2', 'Cables correctly supported throughout their run', '521.10.202; 522.8.5'),
  i('5.3', 'Condition of insulation of live parts', '416.1'),
  i('5.4', 'Non-sheathed cables protected by enclosure in conduit, ducting or trunking', '521.10.1'),
  as('5.4~', '5.4.1', 'To include the integrity of conduit and trunking systems (metallic and plastic)', '521.10.1'),
  i('5.5', 'Adequacy of cables for current-carrying capacity with regard for the type and nature of installation', 'Section 523'),
  i('5.6', 'Coordination between conductors and overload protective devices', '433.1; 533.2.1'),
  i('5.7', 'Adequacy of protective devices: type and rated current for fault protection', '411.3'),
  i('5.8', 'Presence and adequacy of circuit protective conductors', '411.3.1; Section 543'),
  i('5.9', 'Wiring system(s) appropriate for the type and nature of the installation and external influences', 'Section 522'),
  i('5.10', 'Concealed cables installed in prescribed zones (see extent and limitations)', '522.6.202'),
  i('5.11', 'Cables concealed under floors, above ceilings or in walls/partitions adequately protected against damage (see extent and limitations)', '522.6.204'),
  { no: '5.12~', as: '5.12', head: true, text: 'Provision of additional requirements for protection by RCD not exceeding 30 mA' },
  as('5.12', '5.12.1', 'All socket-outlets of rating 32 A or less, unless an exception is permitted', '411.3.3'),
  as('5.13', '5.12.2', 'Supply of mobile equipment not exceeding 32 A rating for use outdoors', '411.3.3'),
  as('5.14', '5.12.3', 'Cables concealed in walls at a depth of less than 50 mm', '522.6.202; 522.6.203'),
  as('5.15', '5.12.4', 'Cables concealed in walls/partitions containing metal parts regardless of depth', '522.6.203'),
  as('5.16', '5.12.5', 'Final circuits supplying luminaires within domestic (household) premises', '411.3.4'),
  as('5.17', '5.13', 'Provision of fire barriers, sealing arrangements and protection against thermal effects', 'Section 527'),
  as('5.18', '5.14', 'Band II cables segregated/separated from Band I cables', '528.1'),
  as('5.19', '5.15', 'Cables segregated/separated from communications cabling', '528.2'),
  as('5.20', '5.16', 'Cables segregated/separated from non-electrical services', '528.3'),
  { no: '5.17~', as: '5.17', head: true, text: 'Termination of cables at enclosures (extent of sampling as stated in the extent of the report)', ref: 'Section 526' },
  as('5.21', '5.17.1', 'Connections soundly made and under no undue strain', '526.6'),
  as('5.22', '5.17.2', 'No basic insulation of a conductor visible outside enclosure', '526.8'),
  as('5.23', '5.17.3', 'Connections of live conductors adequately enclosed', '526.5'),
  as('5.24', '5.17.4', 'Adequately connected at point of entry to enclosure (glands, bushes etc.)', '522.8.5'),
  as('5.25', '5.18', 'Condition of accessories including socket-outlets, switches and joint boxes', '651.2'),
  as('5.26', '5.19', 'Suitability of accessories for external influences', '512.2'),
  as('5.27', '5.20', 'Adequacy of working space/accessibility to equipment', '132.12; 513.1'),
  as('5.28', '5.21', 'Single-pole switching or protective devices in line conductors only', '132.14.1; 530.3.3'),
  h('6.0', 'Location(s) containing a bath or shower'),
  i('6.1', 'Additional protection for all low voltage circuits by RCD not exceeding 30 mA', '701.411.3.3'),
  i('6.2', 'Where used as a protective measure, requirements for SELV or PELV met', '701.414.4.5'),
  i('6.3', 'Shaver supply units comply with BS EN 61558-2-5 (formerly BS 3535)', '701.512.3'),
  i('6.4', 'Presence of supplementary bonding conductors, unless not required by BS 7671', '701.415.2'),
  i('6.5', 'Low voltage (e.g. 230 volt) socket-outlets sited at least 2.5 m from zone 1', '701.512.3'),
  i('6.6', 'Suitability of equipment for external influences for installed location in terms of IP rating', '701.512.2'),
  i('6.7', 'Suitability of accessories and controlgear etc. for a particular zone', '701.512.3'),
  i('6.8', 'Suitability of current-using equipment for particular position within the location', '701.55'),
  h('7.0', 'Other Part 7 special installations or locations'),
  i('7.1', 'All other special installations or locations present listed, and the results of the particular inspections recorded', undefined, { typed: 'What it is, where there is one' }),
  i('7.2', 'A second special installation or location, where there is one', undefined, { typed: 'What it is, where there is one' }),
  h('8.0', "Prosumer's low voltage electrical installation(s)"),
  i('8.1', 'Where the installation includes local generation or storage: additional Chapter 82 items inspected and recorded', 'Chapter 82', { typed: 'What it is, where there is one' }),
  i('8.2', 'A second prosumer’s installation, where there is one', 'Chapter 82', { typed: 'What it is, where there is one' }),
  h('9.0', 'Stationary batteries and extra-low voltage power'),
  i('9.1', 'Where stationary secondary batteries are installed: location, ventilation, isolation, protection and labelling suitable', 'Chapter 57'),
  i('9.2', 'Where power is supplied over data cabling (PoE): cabling and bundling suitable for the current carried', 'Section 716'),
]

const EICR_OUTCOMES = ['✓', 'C1', 'C2', 'C3', 'FI', 'N/V', 'LIM', 'N/A']
const EIC_OUTCOMES = ['✓', '✗', 'LIM', 'N/A']
const PASS_FAIL = ['✓', '✗', 'N/A']


const REMEDIAL_PART = 'Some of it is still to be done'

type W = FieldDef['w']
const t = (id: string, label: string, w?: W, x: Partial<FieldDef> = {}): FieldDef => ({ id, label, type: 'text', w, ...x })
const a = (id: string, label: string, x: Partial<FieldDef> = {}): FieldDef => ({ id, label, type: 'area', w: 12, ...x })
const d = (id: string, label: string, w: W = 3): FieldDef => ({ id, label, type: 'date', w })
const sel = (id: string, label: string, options: string[], w: W = 4): FieldDef => ({ id, label, type: 'select', options, w })
const yn = (id: string, label: string, w: W = 4, options = ['Yes', 'No', 'N/A']): FieldDef => ({ id, label, type: 'choice', options, w })
const ck = (id: string, label: string, w: W = 4, na?: boolean): FieldDef => ({ id, label, type: 'check', w, ...(na ? { na } : {}) })
const items = (prefix: string, list: (string | [string, string])[]): CheckItem[] => list.map((x, i) => (typeof x === 'string' ? { no: `${prefix}${i + 1}`, text: x } : { no: `${prefix}${i + 1}`, text: x[0], ref: x[1] }))

const EARTHING = ['TN-S', 'TN-C-S (PME)', 'TN-C-S (PNB)', 'TT', 'TN-C', 'IT']
const LIVE = ['1-phase, 2-wire', '2-phase, 3-wire', '3-phase, 3-wire', '3-phase, 4-wire', 'Other']

const CLIENT: SectionDef = {
  kind: 'fields',
  id: 'client',
  title: 'Details of the client',
  fields: [t('clientName', 'Client', 6), t('clientPhone', 'Telephone', 3), t('clientEmail', 'Email', 3), a('clientAddress', 'Client address')],
}

const SUPPLY: SectionDef = {
  kind: 'fields',
  id: 'supply',
  title: 'Supply characteristics and earthing arrangements',
  fields: [
    sel('earthing', 'Earthing arrangement', EARTHING),
    sel('liveConductors', 'Number and type of live conductors', LIVE),
    sel('acdc', 'Nature of supply', ['AC', 'DC'], 4),
    t('liveOther', 'Other live conductors: what they are', 12, { quiet: true, when: 'liveConductors=Other' }),
    t('u', 'Nominal voltage U (line to line)', 3, { unit: 'V' }),
    t('u0', 'Nominal voltage U0 (line to earth)', 3, { unit: 'V' }),
    t('freq', 'Nominal frequency', 3, { unit: 'Hz' }),
    t('ipf', 'Prospective fault current Ipf', 3, { unit: 'kA' }),
    t('ze', 'External earth fault loop impedance Ze', 3, { unit: 'Ω' }),
    sel('zeHow', 'Ze and Ipf obtained by', ['Measurement', 'Enquiry', 'Calculation'], 3),
    t('supplyBs', 'Supply protective device BS (EN)', 3),
    t('supplyType', 'Type', 3),
    t('supplyRating', 'Rated current', 3, { unit: 'A' }),
    yn('polaritySupply', 'Confirmation of supply polarity', 4, ['Yes', 'No']),
    yn('otherSources', 'Other sources of supply (as detailed on attached schedule)', 8, ['Yes', 'No']),
  ],
}

const BOTH_EARTHS = "Distributor's facility and installation earth electrode"
const PARTICULARS: SectionDef = {
  kind: 'fields',
  id: 'particulars',
  title: 'Particulars of the installation',
  fields: [
    sel('meansEarthing', 'Means of earthing', ["Distributor's facility", 'Installation earth electrode', BOTH_EARTHS], 4),
    t('electrodeType', 'Earth electrode type (rod, tape etc.)', 4),
    t('electrodeLocation', 'Electrode location', 4),
    t('electrodeRa', 'Electrode resistance to earth', 3, { unit: 'Ω' }),
    t('electrodeMethod', 'Electrode: method of measurement', 3),
    t('maxDemand', 'Maximum demand (load)', 3, { unit: 'A' }),
    t('maxDemandBasis', 'Demand given as', 3, { placeholder: 'A per phase or kVA' }),
    sel('earthMaterial', 'Earthing conductor material', ['Copper', 'Aluminium', 'Steel'], 3),
    t('earthCsa', 'Earthing conductor csa', 3, { unit: 'mm²' }),
    yn('earthVerified', 'Earthing conductor connection/continuity verified', 4, ['Yes', 'No']),
    sel('bondMaterial', 'Main protective bonding material', ['Copper', 'Aluminium', 'Steel'], 3),
    t('bondCsa', 'Main protective bonding csa', 3, { unit: 'mm²' }),
    yn('bondVerified', 'Bonding connection/continuity verified', 4, ['Yes', 'No']),
    ck('bondWater', 'Bonded: water installation pipes', 3, true),
    ck('bondGas', 'Bonded: gas installation pipes', 3, true),
    ck('bondOil', 'Bonded: oil installation pipes', 3, true),
    ck('bondSteel', 'Bonded: structural steel', 3, true),
    ck('bondLightning', 'Bonded: lightning protection', 3, true),
    t('bondOther', 'Bonded: other (specify)', 8),
    t('mainLocation', 'Main switch / switch-fuse / circuit-breaker / RCD — location', 6),
    t('mainBs', 'BS (EN)', 3),
    sel('mainPoles', 'No. of poles', ['1', '2', '3', '4'], 3),
    t('mainRating', 'Current rating', 3, { unit: 'A' }),
    t('mainFuse', 'Fuse / device rating or setting', 3, { unit: 'A' }),
    t('mainVoltage', 'Voltage rating', 3, { unit: 'V' }),
    sel('mainRcdType', 'If RCD main switch: RCD type', ['AC', 'A', 'F', 'B', 'N/A'], 3),
    t('mainIdn', 'If RCD main switch: IΔn', 3, { unit: 'mA' }),
    t('mainDelay', 'Rated time delay', 3, { unit: 'ms' }),
    t('mainTime', 'Measured operating time', 3, { unit: 'ms' }),
  ],
}

const INSTRUMENTS: SectionDef = {
  kind: 'fields',
  id: 'instruments',
  title: 'Test instruments used',
  note: 'State serial and/or asset numbers.',
  fields: [t('instMft', 'Multifunction tester', 4), t('instContinuity', 'Continuity', 4), t('instInsulation', 'Insulation resistance', 4), t('instLoop', 'Earth fault loop impedance', 4), t('instRcd', 'RCD', 4), t('instElectrode', 'Earth electrode resistance', 4)],
}

const SCHED_TESTS = t('schedTests', 'Schedules of test results attached (number)', 3, { auto: true })

const BOARDS: SectionDef = {
  kind: 'boards',
  id: 'boards',
  title: 'Schedule of circuit details and test results',
  screenNote: 'One schedule for each consumer unit or distribution board. Bring the circuits and your recorded readings straight in from the job, or add the usual circuits, then adjust anything by hand.',
}

const sign = (id: string, label: string, declaration: string) => ({ id, label, declaration })

/** What the person who has the installation is told to do with it, on both of the forms that go with one. */
const LOOK_AFTER = [
  'Where the installation includes a residual current device (RCD), it should be tested six-monthly by pressing the button marked ‘T’ or ‘Test’. The device should switch off the supply and should then be switched on to restore the supply. If the device does not switch off the supply when the button is pressed, seek expert advice. For safety reasons it is important that this instruction is followed.',
  'Where the installation includes an arc fault detection device (AFDD) with a manual test facility, it should be tested six-monthly by pressing the test button. Where an AFDD has both a test button and an automatic test function, the manufacturer’s instructions shall be followed with respect to the test button.',
  'Where the installation includes a surge protective device (SPD), the status indicator should be checked to confirm that it is in operational condition in accordance with the manufacturer’s information. If the indication shows that the device is not operational, seek expert advice. For safety reasons it is important that this instruction is followed.',
  'Where the installation includes alternative or additional sources of supply, warning notices should be found at the origin or meter position or, if remote from the origin, at the consumer unit or distribution board, and at all points of isolation of all sources of supply.',
]
// ───────── Electrical Installation Certificate ─────────

const EIC: FormDef = {
  id: 'eic',
  title: 'Electrical Installation Certificate',
  short: 'EIC',
  prefix: 'EIC',
  standard: STANDARD,
  category: 'BS 7671 model forms',
  description: 'New installations, additions and alterations that include a new circuit. Design, construction, inspection and testing declarations with schedules of inspections and test results.',
  sections: [
    CLIENT,
    {
      kind: 'fields',
      id: 'installation',
      title: 'Details of the installation',
      fields: [
        a('siteAddress', 'Installation address'),
        sel('workType', 'The installation is', ['New installation', 'Addition to an existing installation', 'Alteration to an existing installation', 'Addition and alteration to an existing installation'], 6),
        sel('premises', 'Description of premises', ['Domestic', 'Commercial', 'Industrial', 'Other'], 6),
        a('extent', 'Description and extent of the installation covered by this certificate'),
        a('existingComments', 'Comments on the existing installation (for additions and alterations — Regulation 644.1.2)'),
      ],
    },
    {
      kind: 'fields',
      id: 'design',
      title: 'Design, departures and next inspection',
      fields: [
        a('departures', 'Details of departures from BS 7671, as amended (Regulations 120.3, 133.1.3 and 133.5), or “None”'),
        a('permittedExceptions', 'Details of permitted exceptions (Regulation 411.3.3), or “None”'),
        yn('riskAssessment', 'Risk assessment attached, where additional protection by RCD has been omitted (411.3.3)', 12),
        t('nextInspection', 'I/we recommend that this installation is further inspected and tested after an interval of not more than', 8, { placeholder: 'e.g. 10 years' }),
        t('schedInspections', 'Schedules of inspections attached (number)', 3),
        SCHED_TESTS,
      ],
    },
    SUPPLY,
    PARTICULARS,
    { kind: 'checklist', id: 'insp', title: 'Schedule of inspections', note: 'Every item has an outcome. ✓ the inspection was carried out and the result was satisfactory · ✗ it was carried out and the result was not satisfactory · N/A it does not apply to this installation · LIM exceptionally, a limitation agreed with the person ordering the work kept the inspection or test from being carried out.', outcomes: EIC_OUTCOMES, items: EIC_ITEMS },
    BOARDS,
    INSTRUMENTS,
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declarations',
      note: 'The extent of liability of the signatory or signatories is limited to the work described above as the subject of this certificate.',
      one: sign(
        'one',
        'For the design, the construction, and the inspection and testing',
        `I/we, being the person(s) responsible for the design, construction, inspection and testing of the electrical installation (as indicated by my/our signature below), particulars of which are described above, having exercised reasonable skill and care when carrying out the design, construction, inspection and testing, hereby certify that the work for which I/we have been responsible is to the best of my/our knowledge and belief in accordance with ${STANDARD}, except for the departures, if any, detailed above.`,
      ),
      roles: [
        sign('design', 'For the design', `I/we, being the person(s) responsible for the design of the electrical installation, particulars of which are described above, having exercised reasonable skill and care when carrying out the design, hereby certify that the design work for which I/we have been responsible is to the best of my/our knowledge and belief in accordance with ${STANDARD}, except for the departures, if any, detailed above.`),
        sign('construction', 'For the construction', `I, being the person responsible for the construction of the electrical installation, particulars of which are described above, having exercised reasonable skill and care when carrying out the construction, hereby certify that the construction work for which I have been responsible is to the best of my knowledge and belief in accordance with ${STANDARD}, except for the departures, if any, detailed above.`),
        sign('inspection', 'For the inspection and testing', `I, being the person responsible for the inspection and testing of the electrical installation, particulars of which are described above, having exercised reasonable skill and care when carrying out the inspection and testing, hereby certify that the work for which I have been responsible is to the best of my knowledge and belief in accordance with ${STANDARD}, except for the departures, if any, detailed above.`),
      ],
    },
    {
      kind: 'text',
      id: 'guidance',
      title: 'Guidance for recipients',
      body: [
        'This certificate has been issued to confirm that the electrical installation work to which it relates has been designed, constructed, inspected and tested in accordance with BS 7671 (the IET Wiring Regulations).',
        'You should have received an original certificate and the contractor should have retained a duplicate. If you were the person ordering the work, but not the owner of the installation, you should pass this certificate, or a full copy of it including the schedules, immediately to the owner.',
        'The certificate should be retained in a safe place and be shown to any person inspecting or undertaking further work on the electrical installation in the future. If you later vacate the property, this certificate will demonstrate to the new owner that the electrical installation complied with the requirements of BS 7671 at the time the certificate was issued. The Construction (Design and Management) Regulations require that, for a project covered by those Regulations, a copy of this certificate, together with its schedules, is included in the project health and safety documentation.',
        'For safety reasons the electrical installation will need to be inspected at appropriate intervals by a skilled person or persons, competent in such work. The maximum time interval recommended before the next inspection is stated above.',
        'This certificate is intended to be issued only for a new electrical installation or for new work associated with an addition or alteration to an existing installation. It should not have been issued for the inspection of an existing electrical installation — an Electrical Installation Condition Report should be issued for such an inspection.',
        'This certificate is only valid if accompanied by the schedule(s) of inspections and the schedule(s) of test results.',
        ...LOOK_AFTER,
      ],
    },
  ],
}

// ───────── Electrical Installation Condition Report ─────────

const EICR: FormDef = {
  id: 'eicr',
  title: 'Electrical Installation Condition Report',
  short: 'EICR',
  prefix: 'EICR',
  standard: STANDARD,
  category: 'BS 7671 model forms',
  description: 'Periodic inspection and testing of an existing installation, with classified observations, inspection schedule and schedules of test results.',
  assess: assessEicr,
  sections: [
    { kind: 'fields', id: 'client', title: 'A. Details of the person ordering the report', fields: [t('clientName', 'Name', 6), t('clientPhone', 'Telephone', 3), t('clientEmail', 'Email', 3), a('clientAddress', 'Address')] },
    {
      kind: 'fields',
      id: 'reason',
      title: 'B. Reason for producing this report',
      fields: [a('reason', 'Reason for producing this report', { placeholder: 'e.g. Landlord periodic inspection, change of occupancy, mortgage or insurance request' }), d('inspDateFrom', 'Date on which inspection and testing was carried out', 6), { ...d('inspDateTo', 'To, where it took more than a day', 6), quiet: true }],
    },
    {
      kind: 'fields',
      id: 'installation',
      title: 'C. Details of the installation which is the subject of this report',
      fields: [
        t('occupier', 'Occupier', 6),
        sel('premises', 'Description of premises', ['Domestic', 'Commercial', 'Industrial', 'Other'], 6),
        a('siteAddress', 'Installation address'),
        t('wiringAge', 'Estimated age of wiring system', 4, { unit: 'years' }),
        yn('alterations', 'Evidence of additions/alterations', 4, ['Yes', 'No', 'Not apparent']),
        t('alterationsAge', 'If yes, estimated age', 4, { unit: 'years' }),
        yn('recordsAvailable', 'Installation records available (Regulation 651.1)', 6),
        { ...d('lastInspection', 'Date of last inspection', 6), na: true },
      ],
    },
    {
      kind: 'fields',
      id: 'extent',
      title: 'D. Extent and limitations of inspection and testing',
      note: `The inspection and testing detailed in this report and the accompanying schedules have been carried out in accordance with ${STANDARD}. Cables concealed within trunking and conduits, under floors, in roof spaces and generally within the fabric of the building or underground have not been inspected unless specifically agreed between the client and the inspector before the inspection. An inspection should be made within an accessible roof space housing other electrical equipment.`,
      fields: [
        a('extent', 'Extent of the electrical installation covered by this report'),
        a('agreedLimitations', 'Agreed limitations including the reasons (Regulation 653.2)'),
        t('agreedWith', 'Agreed with', 6),
        a('operationalLimitations', 'Operational limitations including the reasons'),
      ],
    },
    {
      kind: 'fields',
      id: 'summary',
      title: 'E. Summary of the condition of the installation',
      note: 'An unsatisfactory assessment indicates that dangerous (code C1) and/or potentially dangerous (code C2) conditions have been identified.',
      fields: [a('generalCondition', 'General condition of the installation (in terms of electrical safety)'), sel('overall', 'Overall assessment of the installation in terms of its suitability for continued use', ['SATISFACTORY', 'UNSATISFACTORY'], 12)],
    },
    {
      kind: 'fields',
      id: 'recommendations',
      title: 'F. Recommendations',
      note: 'Where the overall assessment of the suitability of the installation for continued use is unsatisfactory, any observations classified C1 (danger present) or C2 (potentially dangerous) should be acted upon as a matter of urgency. Investigation without delay is recommended for observations identified as FI (further investigation required). Observations classified C3 (improvement recommended) should be given due consideration. The proposed date for the next inspection takes into consideration the frequency and quality of maintenance that the installation can reasonably be expected to receive during its intended life, and the period should be agreed between the relevant parties.',
      fields: [d('nextInspectionDate', 'Subject to the necessary remedial action being taken, the installation is to be further inspected and tested by', 6), t('nextReason', 'Reason for the recommended interval', 3, { quiet: true })],
    },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'G. Declaration',
      roles: [
        sign('inspector', 'Inspected and tested by', 'I/we, being the person(s) responsible for the inspection and testing of the electrical installation, particulars of which are described above, having exercised reasonable skill and care when carrying out the inspection and testing, hereby declare that the information in this report, including the observations and the attached schedules, provides an accurate assessment of the condition of the electrical installation taking into account the stated extent and limitations.'),
        sign('authoriser', 'Report authorised for issue by', 'Authorised for issue on behalf of the contractor.'),
      ],
    },
    {
      kind: 'fields',
      id: 'schedules',
      title: 'H. Schedules',
      note: 'The attached schedules are part of this document, and this report is valid only when they are attached to it.',
      fields: [t('schedInspections', 'Inspection schedules attached (number)', 6, { auto: true }), { ...SCHED_TESTS, w: 6 }],
    },
    { ...SUPPLY, title: `I. ${SUPPLY.title}` },
    { ...PARTICULARS, title: 'J. Particulars of the installation referred to in this report' },
    { kind: 'observations', id: 'obs', title: 'K. Observations', note: 'C1 and C2 are recorded in the first part and make the report unsatisfactory. C3 and FI are recorded in the advisory part.' },
    {
      kind: 'checklist',
      id: 'insp',
      title: 'Inspection schedule',
      note: '✓ acceptable condition · C1 danger present · C2 potentially dangerous · C3 improvement recommended · FI further investigation · N/V not verified · LIM limitation · N/A not applicable',
      outcomes: EICR_OUTCOMES,
      items: EICR_ITEMS,
    },
    BOARDS,
    INSTRUMENTS,
    {
      kind: 'text',
      id: 'guidance',
      title: 'Guidance for recipients',
      body: [
        'This report is an important and valuable document which should be retained for future reference. Its purpose is to confirm, so far as reasonably practicable, whether or not the electrical installation is in a satisfactory condition for continued service.',
        'The report should identify any damage, deterioration, defects or conditions which may give rise to danger. It is only valid if accompanied by the inspection schedule(s) and the schedule(s) of circuit details and test results.',
        'The person ordering the report should have received the original and the inspector should have retained a duplicate. If you were the person ordering the report but not the owner of the installation, pass this report, or a full copy including the schedules, to the owner.',
        'The original should be kept in a safe place and be made available to any person inspecting or undertaking work on the electrical installation in the future. If the property is vacated, this report will give the new owner or occupier details of the condition of the electrical installation at the time it was issued.',
        'The part on extent and limitations should identify fully the extent of the installation covered by this report and any limitations on the inspection and testing. The inspector should have agreed these with the person ordering the report, and with other interested parties such as a licensing authority, insurance company or mortgage provider, before the inspection was carried out. Some operational limitations, such as being unable to get to parts of the installation or an item of equipment, may have been met during the inspection, and should be noted there.',
        'C1 — Danger present. The safety of those using the installation is at risk. The inspector will have made the danger safe or told you immediately, and it is recommended that a skilled person or persons competent in electrical installation work undertakes the necessary remedial work immediately.',
        'C2 — Potentially dangerous. The safety of those using the installation may be at risk, and it is recommended that a skilled person or persons competent in electrical installation work undertakes the necessary remedial work as a matter of urgency.',
        'C3 — Improvement recommended. The installation is not unsafe as found, but an improvement would raise its safety.',
        'FI — Further investigation. The inspection has revealed an apparent deficiency which could not, because of the extent or limitations of the inspection, be fully identified, and which may result in a code C1 or C2. It should be investigated without delay, and a further examination of the installation will be needed to find out what it is and how far it goes.',
        'For safety reasons the electrical installation should be re-inspected at appropriate intervals by a skilled person or persons, competent in such work. The recommended date by which the next inspection is due is stated in this report under Recommendations.',
        'The recommended date for the next inspection assumes that any remedial work has been carried out and that the installation is used and maintained as at present. Photographs or thermal images supporting the observations may be appended to this report.',
        ...LOOK_AFTER,
      ],
    },
  ],
}

// ───────── Minor Electrical Installation Works Certificate ─────────

const MEIWC: FormDef = {
  id: 'meiwc',
  title: 'Minor Electrical Installation Works Certificate',
  short: 'Minor Works',
  prefix: 'MW',
  standard: STANDARD,
  category: 'BS 7671 model forms',
  description: 'Additions and alterations that do not include a new circuit — an extra socket, a moved light, a like-for-like replacement.',
  sections: [
    {
      kind: 'fields',
      id: 'client',
      title: 'A. Details of the client and installation',
      fields: [t('clientName', 'Client', 6), t('clientPhone', 'Telephone', 6), a('siteAddress', 'Installation address')],
    },
    {
      kind: 'fields',
      id: 'works',
      title: 'B. Description of the minor works',
      fields: [
        a('extent', 'Description of the minor works'),
        d('dateCompleted', 'Date minor works completed', 4),
        yn('riskAssessment', 'Risk assessment attached (411.3.3)', 4),
        a('departures', 'Details of departures, if any, from BS 7671 (Regulations 120.3, 133.1.3 and 133.5)'),
        a('existingComments', 'Comments on the existing installation, including adequacy of earthing and bonding arrangements (Regulation 132.16)'),
      ],
    },
    {
      kind: 'fields',
      id: 'earthing',
      title: 'C. Supply and earthing',
      fields: [
        sel('earthing', 'System earthing arrangement', EARTHING, 4),
        yn('earthingAdequate', 'Earthing and bonding arrangements adequate for the work', 4, ['Yes', 'No']),
        t('ze', 'Ze (or Zdb at the board)', 4, { unit: 'Ω' }),
        yn('earthPresent', 'Earthing conductor present', 4, ['Yes', 'No']),
        t('earthCsa', 'Earthing conductor csa', 4, { unit: 'mm²' }),
        t('bondCsa', 'Main protective bonding csa', 4, { unit: 'mm²' }),
        ck('bondWater', 'Bonded: water installation pipes', 3, true),
        ck('bondGas', 'Bonded: gas installation pipes', 3, true),
        ck('bondOil', 'Bonded: oil installation pipes', 3, true),
        ck('bondSteel', 'Bonded: structural steel', 3, true),
        t('bondOther', 'Bonded: other (specify)', 12),
      ],
    },
    {
      kind: 'fields',
      id: 'circuit',
      title: 'D. Circuit details and test results',
      screenNote: '“Bring in from the job” fills this in from a circuit you choose, with the readings you have recorded.',
      fields: [
        t('dbRef', 'Distribution board reference and location', 6),
        t('circuitRef', 'Circuit number and description', 6),
        t('devBs', 'Protective device BS (EN)', 3),
        t('devType', 'Type', 3),
        t('devRating', 'Rating', 3, { unit: 'A' }),
        t('devKa', 'Breaking capacity', 3, { unit: 'kA' }),
        t('rcdBs', 'RCD BS (EN)', 3),
        sel('rcdType', 'RCD type', ['', 'AC', 'A', 'F', 'B', 'N/A'], 3),
        t('rcdIdn', 'IΔn', 3, { unit: 'mA' }),
        t('rcdDelay', 'Time delay', 3, { unit: 'ms' }),
        yn('afddFitted', 'AFDD fitted', 3),
        yn('spdFitted', 'SPD protecting the circuit', 3),
        t('refMethod', 'Installation reference method', 3),
        t('wiringType', 'Type of wiring', 3),
        t('liveCsa', 'Live conductors', 3, { unit: 'mm²' }),
        t('cpcCsa', 'cpc', 3, { unit: 'mm²' }),
        t('maxZs', 'Maximum permitted Zs', 3, { unit: 'Ω' }),
        t('r1r2', 'Continuity R1+R2', 3, { unit: 'Ω' }),
        t('r2', 'or R2', 3, { unit: 'Ω' }),
        t('ringR1', 'Ring r1', 2, { unit: 'Ω' }),
        t('ringRn', 'Ring rn', 2, { unit: 'Ω' }),
        t('ringR2', 'Ring r2', 2, { unit: 'Ω' }),
        t('irV', 'Insulation test voltage', 3, { unit: 'V' }),
        t('irLL', 'Insulation resistance live–live', 3, { unit: 'MΩ' }),
        t('irLE', 'Insulation resistance live–earth', 3, { unit: 'MΩ' }),
        yn('polarity', 'Polarity satisfactory', 3, ['Yes', 'No']),
        t('zs', 'Maximum measured Zs', 3, { unit: 'Ω' }),
        t('rcdMs', 'RCD disconnection time at IΔn', 3, { unit: 'ms' }),
        yn('rcdBtn', 'RCD test button satisfactory', 3),
        yn('afddBtn', 'AFDD test button satisfactory', 3),
        yn('spdOk', 'SPD functionality confirmed', 3),
        a('circuitRemarks', 'Remarks on the circuit and its readings', { quiet: true }),
        t('instMft', 'Test instrument serial number(s)', 6),
      ],
    },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'E. Declaration',
      roles: [
        sign('declarant', 'Inspected, tested and certified by', `I certify that the work covered by this certificate does not impair the safety of the existing installation, has been designed, constructed, inspected and tested in accordance with ${STANDARD} and that the said work, to the best of my knowledge and belief, at the time of my inspection, complied with BS 7671 except as detailed in Section B.`),
        sign('authoriser', 'Authorised for issue by (where different)', 'Reviewed and authorised for issue on behalf of the contractor.'),
      ],
    },
  ],
}

// ───────── Fire detection and alarm ─────────

const FIRE_SYSTEM: SectionDef = {
  kind: 'fields',
  id: 'system',
  title: 'System details',
  fields: [
    a('siteAddress', 'Address of the protected premises'),
    t('clientName', 'Client / responsible person', 6),
    sel('fireCategory', 'System category', ['L1', 'L2', 'L3', 'L4', 'L5', 'M', 'P1', 'P2', 'L1/P1', 'L2/P2'], 3),
    t('panel', 'Control and indicating equipment (make / model)', 6),
    t('panelLocation', 'Panel location', 6),
    t('zones', 'Number of zones / loops', 3),
    t('devices', 'Number of detectors / call points / sounders', 6, { placeholder: 'e.g. 24 / 6 / 12' }),
    a('extent', 'Extent of system covered by this certificate'),
    a('variations', 'Variations from the recommendations of BS 5839-1 (agreed with the client), or “None”'),
  ],
}

const FIRE_INSTALL: FormDef = {
  id: 'fire-install',
  title: 'Fire Detection and Fire Alarm System — Installation Certificate',
  short: 'Fire alarm installation',
  prefix: 'FAI',
  standard: 'BS 5839-1:2025',
  category: 'Fire detection and alarm',
  description: 'Certificate of installation for a fire detection and alarm system in non-domestic premises.',
  sections: [
    FIRE_SYSTEM,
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
    { kind: 'table', id: 'cables', title: 'Cable test results', columns: [{ id: 'circuit', label: 'Circuit / loop', w: 8 }, { id: 'cable', label: 'Cable type', w: 6 }, { id: 'ir', label: 'Insulation resistance (MΩ)', w: 5 }, { id: 'cont', label: 'Continuity (Ω)', w: 4 }, { id: 'notes', label: 'Notes', w: 8 }], addLabel: 'Add circuit' },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [sign('installer', 'Installer', 'I/we, being the competent person(s) responsible for the installation of the fire detection and fire alarm system described above, certify that the installation work for which I/we have been responsible complies, to the best of my/our knowledge and belief, with the specification and with the recommendations of BS 5839-1 for installation, except for the variations stated.')],
    },
  ],
}

const FIRE_COMMISSION: FormDef = {
  id: 'fire-commission',
  title: 'Fire Detection and Fire Alarm System — Commissioning Certificate',
  short: 'Fire alarm commissioning',
  prefix: 'FAC',
  standard: 'BS 5839-1:2025',
  category: 'Fire detection and alarm',
  description: 'Commissioning record confirming every device, the panel, power supplies and cause-and-effect have been tested.',
  sections: [
    FIRE_SYSTEM,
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
        'No obvious potential for unwanted alarms; measures to limit false alarms considered',
        'Log book, operating instructions and as-fitted drawings provided to the user',
        'Responsible person instructed in the operation of the system',
      ]),
    },
    { kind: 'fields', id: 'readings', title: 'Readings', fields: [t('spl', 'Lowest sound pressure level recorded', 4, { unit: 'dB(A)' }), t('battery', 'Standby battery capacity fitted', 4, { unit: 'Ah' }), t('standby', 'Standby duration provided', 4, { unit: 'h' }), a('outstanding', 'Outstanding work or defects')] },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [sign('commissioner', 'Commissioning engineer', 'I/we, being the competent person(s) responsible for commissioning the fire detection and fire alarm system described above, certify that the commissioning work complies, to the best of my/our knowledge and belief, with the recommendations of BS 5839-1 for commissioning, except for the variations stated.')],
    },
  ],
}

const FIRE_SERVICE: FormDef = {
  id: 'fire-service',
  title: 'Fire Detection and Fire Alarm System — Inspection and Servicing Certificate',
  short: 'Fire alarm service',
  prefix: 'FAS',
  standard: 'BS 5839-1:2025',
  category: 'Fire detection and alarm',
  description: 'Periodic inspection and servicing visit record with work carried out and defects found.',
  sections: [
    FIRE_SYSTEM,
    { kind: 'fields', id: 'visit', title: 'Visit', fields: [d('visitDate', 'Date of visit', 4), sel('visitType', 'Type of visit', ['Six-monthly', 'Quarterly', 'Annual', 'Special / call-out'], 4), d('nextVisit', 'Next service due', 4)] },
    {
      kind: 'checklist',
      id: 'checks',
      title: 'Inspection and servicing',
      outcomes: PASS_FAIL,
      items: items('', [
        'Log book examined; faults recorded have received attention',
        'Visual inspection: no structural or occupancy changes affecting the system',
        'False alarm record reviewed and any action agreed',
        'Standby batteries and charger tested; batteries within service life',
        'Control and indicating equipment functions checked',
        'Fire alarm devices (sounders, visual alarms) operate',
        'Alarm transmission to the alarm receiving centre tested (where provided)',
        'Fault indicators and circuits tested',
        'Printers and ancillary functions tested',
        'Manual call points operated (proportion this visit; all within 12 months)',
        'Automatic detectors functionally tested (proportion this visit; all within 12 months)',
        'Cable fixings secure and undamaged; visual inspection of readily accessible cabling',
        'Cause and effect interfaces tested (door release, plant shutdown etc.)',
        'Zone plan present and correct',
      ]),
    },
    { kind: 'fields', id: 'findings', title: 'Findings', fields: [a('workDone', 'Work carried out'), a('defects', 'Defects found and recommendations'), yn('systemOperational', 'System left fully operational', 6, ['Yes', 'No'])] },
    { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [sign('engineer', 'Service engineer', 'I/we certify that the system described above has been inspected and serviced in accordance with the recommendations of BS 5839-1 for inspection and servicing, except for the variations stated.'), sign('customer', 'Received by (responsible person)', 'I acknowledge receipt of this certificate and the findings recorded.')] },
  ],
}

const FIRE_DOMESTIC: FormDef = {
  id: 'fire-domestic',
  title: 'Domestic Fire Detection and Alarm System — Installation and Commissioning Certificate',
  short: 'Domestic smoke alarms',
  prefix: 'FAD',
  standard: 'BS 5839-6',
  category: 'Fire detection and alarm',
  description: 'Smoke, heat and carbon monoxide alarms in dwellings: grade, category, locations and tests.',
  sections: [
    { kind: 'fields', id: 'system', title: 'Dwelling and system', fields: [a('siteAddress', 'Address of dwelling'), t('clientName', 'Client', 6), sel('fireGrade', 'Grade', ['A', 'C', 'D1', 'D2', 'F1', 'F2'], 3), sel('fireCategoryDom', 'Category', ['LD1', 'LD2', 'LD3', 'PD1', 'PD2'], 3), a('extent', 'Extent of the system and any variations from BS 5839-6')] },
    { kind: 'table', id: 'alarms', title: 'Alarms installed', columns: [{ id: 'location', label: 'Location', w: 8 }, { id: 'type', label: 'Type', w: 5, type: 'select', options: ['Optical smoke', 'Heat', 'Multi-sensor', 'Carbon monoxide', 'Ionisation smoke'] }, { id: 'make', label: 'Make / model', w: 7 }, { id: 'expiry', label: 'Replace by', w: 4 }, { id: 'tested', label: 'Tested', w: 2, type: 'tick' }, { id: 'linked', label: 'Interlinked', w: 2, type: 'tick' }], addLabel: 'Add alarm' },
    {
      kind: 'checklist',
      id: 'checks',
      title: 'Checks',
      outcomes: PASS_FAIL,
      items: items('', ['Alarms sited in accordance with BS 5839-6 and the manufacturer’s instructions', 'Mains supply from a regularly used lighting circuit or a dedicated circuit, as recommended', 'All alarms interlinked (hard-wired or radio) and each operates all others', 'Standby supply present and functioning', 'Every alarm tested with its test button and with a suitable test medium', 'Audibility adequate in bedrooms with doors closed', 'User instructed and manufacturer’s instructions handed over']),
    },
    { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [sign('installer', 'Installed and commissioned by', 'I/we certify that the fire detection and fire alarm system described above has been installed and commissioned in accordance with the recommendations of BS 5839-6, except for the variations stated.')] },
  ],
}

// ───────── Emergency lighting ─────────

const EL_SYSTEM: SectionDef = {
  kind: 'fields',
  id: 'system',
  title: 'System details',
  fields: [a('siteAddress', 'Address of premises'), t('clientName', 'Occupier / responsible person', 6), sel('elType', 'System type', ['Self-contained', 'Central battery', 'Central power supply', 'Mixed'], 3), sel('elMode', 'Mode', ['Non-maintained', 'Maintained', 'Combined', 'Mixed'], 3), t('elDuration', 'Rated duration', 3, { unit: 'h' }), t('elCount', 'Number of luminaires and signs', 3), a('extent', 'Extent of the system covered'), a('deviations', 'Deviations from BS 5266-1, or “None”')],
}

const EL_LUMINAIRES: SectionDef = {
  kind: 'table',
  id: 'luminaires',
  title: 'Luminaire schedule',
  columns: [{ id: 'ref', label: 'Ref.', w: 3 }, { id: 'location', label: 'Location', w: 9 }, { id: 'type', label: 'Type', w: 6 }, { id: 'func', label: 'Functional test', w: 3, type: 'tick' }, { id: 'duration', label: 'Full duration', w: 3, type: 'tick' }, { id: 'notes', label: 'Defects / notes', w: 9 }],
  addLabel: 'Add luminaire',
}

const EL_COMPLETION: FormDef = {
  id: 'el-completion',
  title: 'Emergency Lighting — Completion Certificate',
  short: 'Emergency lighting completion',
  prefix: 'ELC',
  standard: 'BS 5266-1',
  category: 'Emergency lighting',
  description: 'Design, installation and verification declarations for a new or altered emergency lighting system.',
  sections: [
    EL_SYSTEM,
    {
      kind: 'checklist',
      id: 'checks',
      title: 'Verification',
      outcomes: PASS_FAIL,
      items: items('', ['Escape routes, exits, changes of direction and level, and points of emphasis illuminated as designed', 'Exit and directional signs correct, legible and illuminated', 'Luminaires comply with BS EN 60598-2-22 and are suitable for their location', 'Wiring and cable types as recommended; system wiring complies with BS 7671', 'Test facility provided for each final circuit or luminaire', 'Functional test satisfactory for every luminaire and sign', 'Full rated duration test satisfactory', 'Charging indicators operating after restoration of supply', 'Photometric performance verified or supported by authenticated spacing data', 'Log book, as-installed drawings and instructions handed to the occupier']),
    },
    EL_LUMINAIRES,
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declarations',
      roles: [sign('design', 'Design', 'I/we certify that the design of the emergency lighting system described above complies with BS 5266-1 and BS EN 1838, except for the deviations stated.'), sign('install', 'Installation', 'I/we certify that the installation of the emergency lighting system described above complies with BS 5266-1 and BS 7671, except for the deviations stated.'), sign('verify', 'Verification', 'I/we certify that the emergency lighting system described above has been inspected and tested and complies with BS 5266-1 and BS EN 50172, except for the deviations stated.')],
    },
  ],
}

const EL_PERIODIC: FormDef = {
  id: 'el-periodic',
  title: 'Emergency Lighting — Periodic Inspection and Test Certificate',
  short: 'Emergency lighting test',
  prefix: 'ELP',
  standard: 'BS 5266-1 / BS EN 50172',
  category: 'Emergency lighting',
  description: 'Monthly functional or annual full-duration test record with a luminaire-by-luminaire schedule.',
  sections: [
    EL_SYSTEM,
    { kind: 'fields', id: 'visit', title: 'Test', fields: [d('visitDate', 'Date of test', 4), sel('testType', 'Type of test', ['Monthly functional', 'Annual full duration', 'Other'], 4), d('nextVisit', 'Next test due', 4)] },
    { kind: 'checklist', id: 'checks', title: 'Inspection', outcomes: PASS_FAIL, items: items('', ['Log book available and up to date', 'All luminaires and signs present, clean and undamaged', 'Each luminaire and sign illuminates on simulated supply failure', 'Luminaires operate for their full rated duration (annual test)', 'Charging indicators operating after restoration of supply', 'Central battery systems: battery condition and charger checked', 'Changes to layout or use since the last test do not leave areas unprotected']) },
    EL_LUMINAIRES,
    { kind: 'fields', id: 'findings', title: 'Findings', fields: [a('defects', 'Defects found and remedial action recommended'), yn('systemOperational', 'System satisfactory at completion of test', 6, ['Yes', 'No'])] },
    { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [sign('engineer', 'Tested by', 'I/we certify that the emergency lighting system described above has been inspected and tested in accordance with BS 5266-1 and BS EN 50172 and the results are as recorded.'), sign('customer', 'Received by', 'I acknowledge receipt of this certificate and the findings recorded.')] },
  ],
}

// ───────── EV, solar ─────────

/** Who the network operator is, and what they know the supply by: it is asked for with every notice to them. */
const OPERATOR: FieldDef[] = [t('dno', 'Distribution network operator', 6, { quiet: true }), t('mpan', 'Supply number (MPAN)', 6, { quiet: true })]

const EV: FormDef = {
  id: 'ev',
  title: 'Electric Vehicle Charging Equipment — Installation Checklist and Record',
  short: 'EV charge point',
  prefix: 'EV',
  standard: 'BS 7671 Section 722 · IET Code of Practice',
  category: 'EV, solar and storage',
  description: 'Charge point details, earthing and open-PEN arrangements, RCD and load management checks. Issue with the EIC for the circuit.',
  sections: [
    { kind: 'fields', id: 'client', title: 'Client and location', fields: [t('clientName', 'Client', 6), t('clientPhone', 'Telephone', 6), a('siteAddress', 'Installation address'), t('evLocation', 'Location of charge point', 12)] },
    {
      kind: 'fields',
      id: 'charger',
      title: 'Charging equipment',
      fields: [
        t('evMake', 'Make', 4), t('evModel', 'Model', 4), t('evSerial', 'Serial number', 4),
        sel('evRating', 'Rating', ['3.6 kW (16 A)', '7.4 kW (32 A)', '11 kW (3-phase 16 A)', '22 kW (3-phase 32 A)', 'Other'], 4),
        sel('evMode', 'Charging mode', ['Mode 3 — tethered', 'Mode 3 — socket-outlet', 'Mode 2', 'Mode 4 (DC)'], 4),
        sel('earthing', 'Supply earthing arrangement', EARTHING, 4),
        sel('evPen', 'Protection against an open-circuit PEN conductor', ['Not applicable (TN-S or TT)', 'Device built into the charge point (722.411.4.1 (iv))', 'Separate open-PEN detection device', 'Separate earth electrode (TT island)', 'Three-phase balanced arrangement'], 12),
        sel('evRcd', 'RCD protection', ['Type A 30 mA with 6 mA DC detection (RDC-DD) in the charge point', 'Type B 30 mA', 'Type F 30 mA with RDC-DD', 'Other'], 8),
        t('electrodeRa', 'Earth electrode resistance (where installed)', 4, { unit: 'Ω' }),
        t('circuitRef', 'Supplying circuit', 6), t('devRating', 'Protective device', 3), t('liveCsa', 'Cable', 3),
        yn('evLoad', 'Load curtailment / load management fitted', 6), t('maxDemand', 'Assessed maximum demand including the charge point', 6, { unit: 'A' }),
        yn('evDno', 'Distribution network operator notified / approval obtained', 6), yn('evSmart', 'Smart charging functionality set up and explained', 6),
        ...OPERATOR,
      ],
    },
    {
      kind: 'checklist',
      id: 'checks',
      title: 'Inspection and commissioning',
      outcomes: PASS_FAIL,
      items: items('', [['Dedicated final circuit for each charging point', '722.311'], ['Charge point location suitable; protected against impact; IP rating adequate', '722.512.2'], ['Simultaneous contact with other earthing systems assessed for outdoor charging', '722.411.4.1'], ['Adequacy of the existing supply and earthing confirmed', '132.16'], ['RCD type correct for the charge point; DC fault protection provided', '722.531.3'], ['Isolation and switching provided', '722.537'], 'Functional test with a vehicle or test adaptor satisfactory', 'RCD and (where fitted) open-PEN device tested', 'Labels fitted; user instructed; manufacturer’s documents handed over', 'Electrical Installation Certificate issued for the circuit']),
    },
    { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [sign('installer', 'Installer', 'I certify that the electric vehicle charging equipment described above has been installed and commissioned in accordance with BS 7671 Section 722, the IET Code of Practice for Electric Vehicle Charging Equipment Installation and the manufacturer’s instructions.')] },
  ],
}

const PV: FormDef = {
  id: 'pv',
  title: 'Solar PV System — Verification Certificate and Array Test Report',
  short: 'Solar PV',
  prefix: 'PV',
  standard: 'BS EN 62446-1 · BS 7671 Section 712',
  category: 'EV, solar and storage',
  description: 'System data, d.c. inspection and string-by-string test results for a grid-connected PV system.',
  sections: [
    { kind: 'fields', id: 'client', title: 'Client and site', fields: [t('clientName', 'Client', 6), t('clientPhone', 'Telephone', 6), a('siteAddress', 'Installation address')] },
    { kind: 'fields', id: 'system', title: 'System data', fields: [t('pvRated', 'Rated power (d.c.)', 4, { unit: 'kWp' }), t('pvModules', 'Modules (make / model / number)', 8), t('pvInverter', 'Inverter(s) (make / model / number)', 8), t('pvAc', 'Inverter rated a.c. output', 4, { unit: 'kW' }), t('pvStorage', 'Battery storage (make / model / capacity)', 8), d('pvCommissioned', 'Commissioning date', 4), yn('evDno', 'DNO notified (G98) or approval obtained (G99)', 6), ...OPERATOR, a('extent', 'Description of the installation')] },
    { kind: 'checklist', id: 'checks', title: 'Inspection', outcomes: PASS_FAIL, items: items('', ['D.c. system designed, specified and installed to BS 7671 Section 712', 'D.c. components rated for continuous operation at the maximum system voltage and current', 'Protection by Class II or equivalent insulation on the d.c. side', 'PV string cables, array cables and d.c. main cables selected and erected to minimise earth fault and short-circuit risk', 'Wiring systems withstand expected external influences (wind, ice, temperature, UV)', 'D.c. switch-disconnector fitted on the d.c. side of the inverter', 'Means of isolating the inverter on the a.c. side provided', 'Array frame bonding and lightning/surge protection as designed', 'RCD type appropriate where the inverter can pass d.c. fault current', 'Inverter protection settings to G98/G99; anti-islanding verified', 'All circuits, protective devices, switches and terminals labelled; dual supply warning labels fitted', 'Single-line diagram, shutdown procedure and installer details displayed on site']) },
    { kind: 'table', id: 'strings', title: 'PV array test report', columns: [{ id: 'string', label: 'String', w: 3 }, { id: 'modules', label: 'Modules', w: 3 }, { id: 'voc', label: 'Voc (V)', w: 3 }, { id: 'isc', label: 'Isc (A)', w: 3 }, { id: 'irr', label: 'Irradiance (W/m²)', w: 4 }, { id: 'pol', label: 'Polarity', w: 2, type: 'tick' }, { id: 'irV', label: 'IR test (V)', w: 3 }, { id: 'irPos', label: 'IR +ve–E (MΩ)', w: 4 }, { id: 'irNeg', label: 'IR −ve–E (MΩ)', w: 4 }, { id: 'notes', label: 'Notes', w: 6 }], addLabel: 'Add string' },
    { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [sign('installer', 'Verified by', 'I/we certify that the PV system described above has been inspected and tested in accordance with BS EN 62446-1 and BS 7671, and that the results recorded are correct.')] },
  ],
}

// ───────── Safety and site records ─────────

const DANGER: FormDef = {
  id: 'danger',
  title: 'Electrical Danger Notification',
  short: 'Danger notice',
  prefix: 'EDN',
  standard: 'Electricity at Work Regulations 1989 · BS 7671',
  category: 'Safety and site records',
  description: 'Written notice to the person responsible when a dangerous condition is found, recording what was done to make it safe.',
  sections: [
    { kind: 'fields', id: 'client', title: 'Notified to', fields: [t('clientName', 'Person responsible for the installation', 6), t('clientPhone', 'Telephone', 6), a('siteAddress', 'Address of the installation')] },
    { kind: 'fields', id: 'danger', title: 'The dangerous condition', fields: [a('dangerWhat', 'Details of the dangerous condition found'), t('dangerWhere', 'Location', 6), t('circuitRef', 'Circuit or equipment affected', 6), sel('dangerCode', 'Classification', ['C1 — Danger present, risk of injury', 'C2 — Potentially dangerous'], 6), d('dangerDate', 'Date found', 3), t('dangerTime', 'Time', 3), a('dangerAction', 'Immediate action taken to remove the danger', { placeholder: 'e.g. Circuit isolated and locked off at the consumer unit; warning label fitted' }), yn('dangerLive', 'Has the affected part been left isolated?', 6, ['Yes', 'No']), a('dangerNext', 'Further action recommended')] },
    { kind: 'signatures', id: 'sign', title: 'Signatures', roles: [sign('engineer', 'Issued by', 'I have brought the dangerous condition described above to the attention of the person named, and taken the action recorded.'), sign('customer', 'Received by', 'I confirm that I have been told about the danger described above and understand the action recommended. If I have declined to allow the danger to be removed, I accept responsibility for that decision.')] },
  ],
}

const ISOLATION: FormDef = {
  id: 'isolation',
  title: 'Safe Isolation Record',
  short: 'Safe isolation',
  prefix: 'ISO',
  standard: 'Electricity at Work Regulations 1989 · HSE GS38',
  category: 'Safety and site records',
  description: 'Step-by-step record that a circuit or item of equipment was isolated, locked off and proved dead before work began.',
  sections: [
    { kind: 'fields', id: 'what', title: 'Isolation', fields: [a('siteAddress', 'Site'), t('circuitRef', 'Circuit / equipment isolated', 6), t('dbRef', 'Point of isolation (board and device)', 6), a('extent', 'Work to be carried out'), d('isoDate', 'Date', 3), t('isoTime', 'Time isolated', 3), t('isoLock', 'Lock / tag number', 3), t('isoKey', 'Key held by', 3)] },
    { kind: 'checklist', id: 'steps', title: 'Procedure', outcomes: PASS_FAIL, items: items('', ['Permission obtained and those affected told', 'Circuit or equipment correctly identified', 'Isolated at the point of isolation', 'Isolating device secured in the OFF position with a unique lock', 'Caution notice fitted at the point of isolation', 'Approved voltage indicator (GS38) checked on a proving unit or known live source', 'Proved dead: line to neutral, line to earth, neutral to earth (and between all lines on three-phase)', 'Voltage indicator re-checked on the proving unit', 'Adjacent live parts screened or isolated']) },
    { kind: 'fields', id: 'restore', title: 'Restoration', fields: [t('isoRestoredTime', 'Time re-energised', 4), yn('isoTested', 'Work complete, tested and safe to energise', 4, ['Yes', 'No']), a('isoNotes', 'Notes')] },
    { kind: 'signatures', id: 'sign', title: 'Signatures', roles: [sign('engineer', 'Isolated and proved dead by', 'I confirm the circuit or equipment described was isolated, secured and proved dead by me as recorded.'), sign('restored', 'Re-energised by', 'I confirm that work is complete, all persons are clear and the supply has been restored.')] },
  ],
}

const RISK: FormDef = {
  id: 'risk',
  title: 'Point-of-Work Risk Assessment',
  short: 'Risk assessment',
  prefix: 'RA',
  standard: 'Management of Health and Safety at Work Regulations 1999',
  category: 'Safety and site records',
  description: 'Quick dynamic risk assessment before starting electrical work on site.',
  sections: [
    { kind: 'fields', id: 'job', title: 'Job', fields: [a('siteAddress', 'Site'), a('extent', 'Work to be carried out'), d('raDate', 'Date', 4), t('raBy', 'Assessed by', 8)] },
    { kind: 'checklist', id: 'hazards', title: 'Hazards considered and controlled', outcomes: ['✓', '✗', 'N/A'], items: items('', ['Safe isolation possible and planned; no live working', 'Asbestos: survey or register checked before disturbing the fabric', 'Work at height: suitable access equipment, inspected', 'Hidden services: cables and pipes located before drilling or cutting', 'Dust, noise and manual handling controlled', 'Occupants, children, pets and the public kept clear of the work area', 'Lone working arrangements and emergency contact in place', 'First aid kit and fire extinguisher available', 'Tools and test equipment inspected, in calibration and suitable', 'Loft, floor void or confined space hazards assessed', 'Weather and outdoor conditions suitable']) },
    { kind: 'fields', id: 'controls', title: 'Additional controls', fields: [a('raControls', 'Other hazards and the control measures in place'), sel('raResidual', 'Residual risk', ['Low — proceed', 'Medium — proceed with care', 'High — do not proceed'], 6)] },
    { kind: 'signatures', id: 'sign', title: 'Sign-off', roles: [sign('engineer', 'Assessed by', 'I have assessed the risks of this work and the controls recorded are in place.')] },
  ],
}

const HANDOVER: FormDef = {
  id: 'handover',
  title: 'Job Completion and Handover Record',
  short: 'Job sheet',
  prefix: 'JOB',
  standard: 'Site record',
  category: 'Safety and site records',
  description: 'Work done, materials used, time on site and customer sign-off.',
  sections: [
    { kind: 'fields', id: 'client', title: 'Customer', fields: [t('clientName', 'Customer', 6), t('clientPhone', 'Telephone', 6), a('siteAddress', 'Site address')] },
    { kind: 'fields', id: 'work', title: 'Work', fields: [d('jobDate', 'Date', 3), t('jobArrive', 'Arrived', 3), t('jobLeave', 'Left', 3), t('jobRef', 'Job reference', 3), a('extent', 'Work carried out'), a('jobFurther', 'Further work recommended')] },
    { kind: 'table', id: 'materials', title: 'Materials', columns: [{ id: 'item', label: 'Item', w: 14 }, { id: 'qty', label: 'Qty', w: 3 }, { id: 'notes', label: 'Notes', w: 8 }], addLabel: 'Add item' },
    { kind: 'checklist', id: 'handover', title: 'Handover', outcomes: ['✓', 'N/A'], items: items('', ['Work area left clean and tidy', 'Operation of new equipment demonstrated', 'Certificates and manufacturer’s instructions provided', 'Circuit chart at the consumer unit updated', 'Customer advised of any limitations or further work']) },
    { kind: 'signatures', id: 'sign', title: 'Sign-off', roles: [sign('engineer', 'Engineer', 'Work completed as described.'), sign('customer', 'Customer', 'I confirm the work described has been completed to my satisfaction.')] },
  ],
}

// ───────── Appliances ─────────

const PAT: FormDef = {
  id: 'pat',
  title: 'In-Service Inspection and Testing of Electrical Equipment — Register',
  short: 'PAT register',
  prefix: 'PAT',
  standard: 'IET Code of Practice for In-Service Inspection and Testing of Electrical Equipment',
  category: 'Appliances',
  description: 'Equipment register with visual inspection, earth continuity and insulation results. Pulls appliances from the asset register.',
  sections: [
    { kind: 'fields', id: 'client', title: 'Client and site', fields: [t('clientName', 'Client', 6), t('clientPhone', 'Telephone', 6), a('siteAddress', 'Site address'), d('visitDate', 'Date of testing', 4), t('instMft', 'Test instrument serial number', 4), d('nextVisit', 'Suggested re-test date', 4)] },
    { kind: 'table', id: 'items', title: 'Equipment register', columns: [{ id: 'tag', label: 'ID', w: 4 }, { id: 'desc', label: 'Description', w: 9 }, { id: 'location', label: 'Location', w: 7 }, { id: 'cls', label: 'Class', w: 3, type: 'select', options: ['I', 'II', 'III'] }, { id: 'date', label: 'Tested', w: 4, type: 'date' }, { id: 'visual', label: 'Visual', w: 3, type: 'tick' }, { id: 'earth', label: 'Earth (Ω)', w: 3 }, { id: 'ir', label: 'IR (MΩ)', w: 3 }, { id: 'fuse', label: 'Fuse (A)', w: 3 }, { id: 'result', label: 'Result', w: 3, type: 'select', options: ['Pass', 'Fail'] }, { id: 'notes', label: 'Notes', w: 7 }], addLabel: 'Add item' },
    { kind: 'fields', id: 'summary', title: 'Summary', fields: [t('patTested', 'Items tested', 3, { auto: true }), t('patPassed', 'Passed', 3, { auto: true }), t('patFailed', 'Failed', 3, { auto: true }), a('defects', 'Failed items and action taken')] },
    { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [sign('engineer', 'Inspected and tested by', 'I certify that the equipment listed has been inspected and tested in accordance with the IET Code of Practice and the results are as recorded.')] },
  ],
}

// ───────── Putting right what a report found ─────────

const REMEDIAL: FormDef = {
  id: 'remedial',
  title: 'Confirmation of Remedial Work',
  short: 'Remedial work',
  prefix: 'RW',
  standard: STANDARD,
  category: 'BS 7671 follow-up',
  description: 'Goes with an unsatisfactory EICR: each C1, C2 and FI with what was done about it, when, and the certificate for the work.',
  sections: [
    { kind: 'fields', id: 'client', title: 'Client and installation', fields: [t('clientName', 'Client', 6), t('clientPhone', 'Telephone', 6), a('siteAddress', 'Installation address')] },
    { kind: 'fields', id: 'report', title: 'The report this follows', fields: [t('reportNo', 'Report number', 4), d('reportDate', 'Date of the report', 4), t('reportBy', 'Inspected by', 4)] },
    {
      kind: 'table',
      id: 'works',
      title: 'Work done',
      screenNote: 'Tick each one when it is done, or has been looked into and settled. In England a landlord usually has 28 days from the inspection to have this done, and then has to give this confirmation to the tenants and the council.',
      columns: [
        { id: 'code', label: 'Code', w: 3, type: 'select', options: ['C1', 'C2', 'FI', 'C3'] },
        { id: 'item', label: 'Item', w: 3 },
        { id: 'fault', label: 'What was found', w: 12 },
        { id: 'done', label: 'Done', w: 3, type: 'tick' },
        { id: 'how', label: 'What was done', w: 12 },
        { id: 'date', label: 'Date', w: 5, type: 'date' },
        { id: 'cert', label: 'Certificate no.', w: 6 },
      ],
      addLabel: 'Add a line',
    },
    { kind: 'fields', id: 'result', title: 'Result', fields: [sel('remedialResult', 'Where this leaves the report', [REMEDIAL_DONE, REMEDIAL_PART], 12), a('outstanding', 'Still to be done, and anything else to say')] },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [
        sign('engineer', 'Work carried out and confirmed by', `I confirm that the work recorded above as done has been carried out, inspected and tested, and that the installation as altered complies with ${STANDARD} so far as that work goes. Where the work needs a certificate of its own, its number is given.`),
        sign('customer', 'Received by', 'I have received this confirmation. It is to be kept with the report it follows.'),
      ],
    },
  ],
}

/** Those that have been changed since. The others are today what they were then. */
export const SECOND: Record<string, FormDef | undefined> = Object.fromEntries([EIC, EICR, MEIWC, REMEDIAL, FIRE_INSTALL, FIRE_COMMISSION, FIRE_SERVICE, FIRE_DOMESTIC, EL_COMPLETION, EL_PERIODIC, EV, PV, DANGER, ISOLATION, RISK, HANDOVER, PAT].map((f) => [f.id, { ...f, laid: 2 as const }]))
