// Fire alarms in homes, to BS 5839-6, and portable fire extinguishers.

import { a, CLIENT, d, it, items, nextOne, RELATED, sel, sign, t, WORK_IS } from './formKit'
import { PASS_FAIL } from './schedules'
import type { ColumnDef, FormDef, SectionDef } from './schema'

const HOMES = 'BS 5839-6:2019+A1:2020'
const EXTINGUISHING = 'BS 5306-3:2017'

/** What sort of system it is. The letters mean nothing to whoever lives there, so each is said in a few words of our own. */
const GRADE: SectionDef = {
  kind: 'fields',
  id: 'system',
  title: 'System grade and system category',
  key: 'Grade A: a panel with detectors and sounders. C: detectors and sounders on one supply with a standby, controlled from one place. D1: mains alarms with a sealed standby battery. D2: the same, with a battery that can be changed. F1: battery alarms, sealed for life. F2: the same, with a battery that can be changed. To protect life, LD1: escape routes, and every room where a fire might start other than bathrooms and toilets. LD2: escape routes, kitchen, main living room and other rooms of high risk. LD3: escape routes only. To protect the building, PD1: every room where a fire might start. PD2: chosen rooms.',
  fields: [sel('fireGrade', 'System grade', ['A', 'C', 'D1', 'D2', 'F1', 'F2'], 6, { need: 'should' }), sel('fireCategoryDom', 'System category', ['LD1', 'LD2', 'LD3', 'PD1', 'PD2'], 6, { need: 'should' })],
}

// the day it is to be replaced by is looked for on every one of them, on a service as much as when it goes up: what is past it is said by the check
const ALARMS: ColumnDef[] = [{ id: 'location', label: 'Location', w: 8, ask: true, need: 'should' }, { id: 'type', label: 'Type', w: 5, type: 'select', options: ['Optical smoke', 'Heat', 'Multi-sensor', 'Carbon monoxide', 'Ionisation smoke'], ask: true, need: 'should' }, { id: 'make', label: 'Make / model', w: 6.4, ask: true }, { id: 'expiry', label: 'Replace by', w: 3.6, ask: true }, { id: 'tested', label: 'Tested', w: 2.4, type: 'tick', need: 'should' }, { id: 'linked', label: 'Interlinked', w: 3.2, type: 'tick' }]

/** What somebody who lives with the alarms has to know, whichever of the two they have been given. */
const LIVING_WITH = [
  'Test every alarm with its button once a month, and after any time away: linked alarms all sound together. Keep each one clean, clear and free of paint. If steam or cooking sets one off, let in fresh air and use the silence control. If one stays silent, or chirps, or is past its replace-by date, have it seen to.',
  'If the fire alarm sounds, get everybody out, close the doors behind you, stay out and call 999. Never take an alarm down, cover it or take its battery out.',
  'If a carbon monoxide alarm sounds, never take it for a false alarm: the gas cannot be seen or smelt. Open the doors and windows, turn off whatever burns fuel, get everybody into the fresh air, and call the gas emergency service, which is 0800 111 999 in Great Britain.',
]

export const FIRE_DOMESTIC: FormDef = {
  id: 'fire-domestic',
  title: 'Domestic Fire Detection and Alarm System — Design, Installation and Commissioning Certificate',
  short: 'Domestic smoke alarms',
  prefix: 'FAD',
  standard: HOMES,
  category: 'Fire detection and alarm',
  description: 'New or altered smoke, heat and carbon monoxide alarms in a home: the grade and category, every alarm, the tests, and what the occupier was given.',
  aka: ['smoke alarm certificate', 'design, installation and commissioning', 'Annex E', 'Grade C, D and F systems', 'LD1', 'LD2', 'LD3', 'smoke detectors'],
  sections: [
    CLIENT,
    {
      kind: 'fields',
      id: 'installation',
      title: 'Details of the fire detection and alarm system',
      fields: [a('siteAddress', 'Installation address', { need: 'must' }), a('extent', 'Extent of the fire detection and alarm system covered by this certificate', { w: 8, ask: true, need: 'must' }), { ...WORK_IS, w: 4 }],
    },
    GRADE,
    { kind: 'table', id: 'alarms', title: 'Alarms installed', columns: ALARMS, addLabel: 'Add alarm' },
    {
      kind: 'checklist',
      id: 'checks',
      title: 'Checks',
      outcomes: PASS_FAIL,
      items: items('', ['Alarms sited in accordance with BS 5839-6 and the manufacturer’s instructions', 'Mains supply from a regularly used lighting circuit or a dedicated circuit, as recommended', 'All alarms interlinked (hard-wired or radio) and each operates all others', 'Standby supply present and functioning', 'Every alarm tested with its test button and with a suitable test medium', 'Audibility adequate in bedrooms with doors closed', 'User instructed and manufacturer’s instructions handed over']),
    },
    // the test buttons and the sound in the bedrooms are asked about above, so the numbers go on from there
    {
      kind: 'checklist',
      id: 'commissioning',
      title: 'Commissioning',
      outcomes: PASS_FAIL,
      cols: 2,
      items: [
        it('8', 'All alarm warning devices operate'),
        it('9', 'Silencing system checked'),
        it('10', 'Simulated smoke or aerosol test'),
        it('11', 'Heat test', { covers: 'N/A where there is no heat alarm' }),
        it('12', 'Dedicated circuit(s) provided', { usual: 'N/A', covers: 'N/A where they are on a lighting circuit, or are battery alarms' }),
        it('13', 'Protective device labelled'),
        it('14', 'Audible and visual indication of mains failure'),
      ],
    },
    { kind: 'fields', id: 'readings', title: 'Sound level at the bedrooms', fields: [t('spl', 'Lowest sound level measured at a bedroom door (clause 13.2)', 6, { unit: 'dB(A)', quiet: true, hint: 'Only where it was measured: in the doorway of each bedroom with its door open and the alarms sounding. 85 dB(A) is looked for there, where the bedroom has no alarm of its own.' }), t('instSound', 'Sound level test instrument: model and serial number', 6, { quiet: true })] },
    {
      kind: 'checklist',
      id: 'instructions',
      title: 'Written user instructions',
      outcomes: ['✓', 'N/A'],
      ticked: 'Given',
      cols: 2,
      items: [
        it('1', 'How the system works', { as: '' }),
        it('2', 'What to do when the fire alarm sounds', { as: '' }),
        it('3', 'Avoiding false alarms, and what to do if there is one', { as: '' }),
        it('4', 'Never taking a carbon monoxide alarm for a false one', { as: '' }),
        it('5', 'Testing it regularly', { as: '' }),
        it('6', 'Servicing it, and how often to change any batteries', { as: '' }),
        it('7', 'Keeping the space clear around alarms and call points', { as: '' }),
        it('8', 'What to be careful of with any lithium batteries', { as: '' }),
        it('9', 'Checking it on coming back after a time away', { as: '' }),
        it('10', 'Keeping paint off the alarms', { as: '' }),
        it('11', 'A drawing of the system as it was fitted', { as: '', usual: 'N/A' }),
      ],
    },
    // what is short is beside something else, so that the certificate for an ordinary home is two pages
    {
      kind: 'fields',
      id: 'related',
      title: 'Variations, related documents and next test',
      fields: [
        a('variations', 'Variations from the recommendations of BS 5839-6, if any', { w: 8, usual: 'None', need: 'should' }),
        { ...RELATED, w: 4 },
        t('workCert', 'Number of the Electrical Installation or Minor Works Certificate for the electrical work', 6),
        ...nextOne('To be inspected and tested again within', '12 months').map((f) => ({ ...f, w: 3 as const })),
      ],
    },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [
        sign('installer', 'Designed, installed and commissioned by', `I/we, being the person(s) responsible for the design, installation and commissioning of the fire alarm system described above, certify that the work for which I/we have been responsible complies, to the best of my/our knowledge and belief, with the recommendations of ${HOMES}, except for the variations, if any, stated above. The extent of liability of the signatory is limited to the work described above as the subject of this certificate.`),
        sign('customer', 'Received by (occupier, or owner of a house in multiple occupation)', 'I have received this certificate and the written information listed above.'),
      ],
    },
    {
      kind: 'text',
      id: 'guidance',
      title: 'Living with the alarms',
      body: [
        'Keep this certificate, and pass it on with the home. Building control, the housing authority or an insurer may ask to see it, and may rely on it.',
        ...LIVING_WITH,
      ],
    },
  ],
}

export const FIRE_DOMESTIC_SERVICE: FormDef = {
  id: 'fire-domestic-service',
  title: 'Domestic Fire Detection and Alarm System — Inspection and Servicing Report',
  short: 'Domestic smoke alarm service',
  prefix: 'FDS',
  standard: HOMES,
  category: 'Fire detection and alarm',
  description: 'A visit to the smoke, heat and carbon monoxide alarms in a home: what was tested, and what is needed.',
  aka: ['smoke alarm test', 'domestic fire alarm service', 'landlord smoke alarm check', 'annual smoke alarm test', 'Clause 26'],
  sections: [
    CLIENT,
    {
      kind: 'fields',
      id: 'installation',
      title: 'Details of the fire detection and alarm system',
      fields: [
        a('siteAddress', 'Installation address', { need: 'must' }),
        d('visitDate', 'Date of the visit', 3, { need: 'should' }),
        sel('visitType', 'Type of visit', ['Annual', 'Six-monthly', 'Change of tenant', 'Call-out', 'Other'], 3),
        a('extent', 'Extent of the fire detection and alarm system covered by this report', { w: 6, ask: true, need: 'must' }),
        t('visitTypeOther', 'Other type of visit: what it was', 12, { quiet: true, when: 'visitType=Other' }),
      ],
    },
    GRADE,
    { kind: 'table', id: 'alarms', title: 'Alarms', columns: [...ALARMS, { id: 'notes', label: 'What was found or done', w: 8 }], addLabel: 'Add alarm' },
    {
      kind: 'checklist',
      id: 'service',
      title: 'Inspection and servicing',
      outcomes: PASS_FAIL,
      cols: 2,
      items: [
        it('1', 'Every alarm in place, clean, undamaged, not painted', { covers: 'With clear space around it' }),
        it('2', 'Every alarm within its replace-by date'),
        it('3', 'Every alarm sounds with its own test button'),
        it('4', 'Smoke alarms respond to smoke, heat alarms to heat', { covers: 'Simulated smoke or aerosol, and a heat tester' }),
        it('5', 'Alarms that are linked all sound together'),
        it('6', 'Heard clearly in every bedroom with the doors shut'),
        it('7', 'Silencing control works, and the system resets'),
        it('8', 'Mains supply on and labelled, and its loss is shown', { covers: 'N/A for battery alarms' }),
        it('9', 'Every alarm still works with the mains off', { covers: 'On its standby supply. N/A for battery alarms' }),
        it('10', 'Batteries that were due have been changed', { covers: 'N/A where they are sealed in' }),
        it('11', 'Carbon monoxide alarms where needed, and working'),
        it('12', 'No change to the rooms that calls for more alarms', { covers: 'Or for another category' }),
        it('13', 'Any false alarms since the last visit looked into', { covers: 'N/A where there were none' }),
        it('14', 'Occupier knows how to test them, and what to do', { covers: 'When they sound' }),
      ],
    },
    {
      kind: 'fields',
      id: 'findings',
      title: 'Result and recommendations',
      note: 'Satisfactory: the alarms work and can be relied on as they were left. Unsatisfactory: something has to be put right before they can be.',
      fields: [sel('overall', 'Result of the inspection and servicing', ['SATISFACTORY', 'UNSATISFACTORY'], 4, { need: 'should' }), a('workDone', 'Work carried out', { w: 8 }), a('defects', 'The following work or action is considered necessary', { ask: true, need: 'should' })],
    },
    {
      kind: 'fields',
      id: 'related',
      title: 'Variations, related documents and next visit',
      fields: [
        a('variations', 'Variations from the recommendations of BS 5839-6, Clause 26, if any', { w: 8, usual: 'None', need: 'should' }),
        { ...RELATED, label: 'Related reference documents and certificate numbers', w: 4 },
        ...nextOne('The system should next be inspected and serviced within', '12 months').map((f) => (f.id === 'nextInterval' ? { ...f, hint: 'A Grade A system is serviced every 6 months.' } : f)),
      ],
    },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [
        sign('engineer', 'Inspected and serviced by', `I/we, being the competent person(s) responsible for the servicing of the fire alarm system described above, certify that the work for which I/we have been responsible complies, to the best of my/our knowledge and belief, with the recommendations of ${HOMES}, Clause 26, except for the variations, if any, stated above. The extent of liability of the signatory is limited to the work described above.`),
        sign('customer', 'Received by (occupier, landlord or agent)', 'I have received this report and what it recommends.'),
      ],
    },
    {
      kind: 'text',
      id: 'guidance',
      title: 'Living with the alarms',
      body: ['Keep this report with the certificate for the alarms. The housing authority or an insurer may ask to see it. Have what it says is necessary done soon.', ...LIVING_WITH],
    },
  ],
}

export const EXTINGUISHERS: FormDef = {
  id: 'extinguishers',
  title: 'Portable Fire Extinguishers — Service Report',
  short: 'Fire extinguishers',
  prefix: 'FEX',
  standard: EXTINGUISHING,
  category: 'Fire detection and alarm',
  description: 'Every extinguisher on the premises with what was done to it and when it is next due.',
  aka: ['extinguisher service', 'fire extinguisher test', 'fire blankets'],
  sections: [
    CLIENT,
    {
      kind: 'fields',
      id: 'installation',
      title: 'Details of the installation and the service',
      fields: [a('siteAddress', 'Installation address', { need: 'must' }), d('visitDate', 'Date of the service', 4, { need: 'should' }), a('extent', 'Extent of the service', { w: 8, need: 'must', usual: 'All portable fire extinguishers and fire blankets on the premises' })],
    },
    {
      kind: 'table',
      id: 'extinguishers',
      title: 'Portable fire extinguishers',
      key: 'Fire class: A wood, paper and cloth · B burning liquids · C burning gases · D metals · F cooking oil and fat. Basic service: looked over, and weighed or its gauge read, every year. Extended service: let off, opened, looked at inside and filled again, every 5 years for most. Overhaul: taken apart and its body tested, every 10 years for CO2.',
      columns: [
        { id: 'item', label: 'Item no.', w: 3 },
        { id: 'location', label: 'Location', w: 10.5, ask: true, need: 'should' },
        { id: 'make', label: 'Make', w: 5 },
        { id: 'type', label: 'Type', w: 6, type: 'select', options: ['Water', 'Water mist', 'Foam', 'Dry powder', 'CO2', 'Wet chemical', 'Clean agent', 'Fire blanket', 'Other'], ask: true, need: 'should' },
        { id: 'fireClass', label: 'Fire class', w: 3, type: 'select', options: ['', 'A', 'AB', 'ABC', 'ABCF', 'ABF', 'AF', 'B', 'BC', 'D', 'F'] },
        { id: 'capacity', label: 'Capacity', w: 5, ask: true },
        { id: 'serial', label: 'Serial or ID number', w: 6, quiet: true },
        { id: 'made', label: 'Year made', w: 3, quiet: true },
        { id: 'codes', label: 'Work done', w: 7.5, type: 'select', options: ['Commissioned', 'Basic service', 'Extended service', 'Overhaul', 'Refilled', 'Replaced', 'Condemned'], ask: true, need: 'should' },
        { id: 'result', label: 'Result', w: 4, type: 'select', options: ['Pass', 'Fail', 'Not serviced'], need: 'should' },
        { id: 'next', label: 'Due date', w: 5, type: 'date', auto: true },
        { id: 'notes', label: 'Parts fitted, and what was found', w: 8, quiet: true },
      ],
      numbered: 'item',
      addLabel: 'Add extinguisher',
    },
    {
      kind: 'checklist',
      id: 'provision',
      title: 'The premises as a whole',
      outcomes: PASS_FAIL,
      cols: 2,
      items: [
        it('1', 'Enough extinguishers, and the right types', { covers: 'For the size of the place and what could burn there' }),
        it('2', 'Each in its right place, easy to see and reach', { covers: 'On an escape route, or by the risk it is for' }),
        it('3', 'Each on a bracket or a stand', { covers: 'At a height it can be lifted from' }),
        it('4', 'A sign beside each', { covers: 'What it is, and how to use it' }),
        it('5', 'A label on each, with the date of this service', { covers: 'And what was done' }),
        it('6', 'No change to the premises that calls for more', { covers: 'Or for other types' }),
      ],
    },
    {
      kind: 'fields',
      id: 'findings',
      title: 'Result and comments',
      note: 'Satisfactory: what passed is ready for use, and the premises have what they need. Unsatisfactory: something has to be replaced, added or put right.',
      fields: [sel('overall', 'Result of the service', ['SATISFACTORY', 'UNSATISFACTORY'], 4, { need: 'should' }), a('defects', 'What has to be replaced, added or put right', { w: 8, ask: true, need: 'should' }), a('comments', 'Additional comments', { usual: 'None' })],
    },
    { kind: 'fields', id: 'next', title: 'Next service', fields: nextOne('The extinguishers should next be serviced within', '12 months') },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [
        sign('engineer', 'Tested and inspected by', `I/we certify that the portable fire extinguishers listed were inspected, tested and serviced as recorded, following the recommendations of ${EXTINGUISHING}.`),
        sign('customer', 'Received by (responsible person)', 'I have received this report and what it recommends.'),
      ],
    },
    {
      kind: 'text',
      id: 'guidance',
      title: 'Looking after the extinguishers',
      body: [
        'Look at every extinguisher at least once a month: it is in its place, nothing is in front of it, its pin and seal are there, it is not damaged, and where it has a gauge the needle is in the green. Write down that you have looked. Call for a service straight away if anything is wrong, or if one has been used at all.',
        'Water and foam are for wood, paper and cloth, and foam for burning liquids too. CO2 is for electrical equipment and burning liquids. Powder is for most fires, but is best kept for outdoors, as it fills a room and is hard to see and breathe through. Wet chemical is for burning cooking oil. A fire blanket is for a small pan fire, or clothes that are alight. Never use water on burning oil or on live electrical equipment.',
        'Only fight a small fire, with a way out behind you, after the alarm has been raised. Whoever may have to use an extinguisher should be shown how.',
      ],
    },
  ],
}
