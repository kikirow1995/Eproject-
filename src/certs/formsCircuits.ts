// The two big ones of BS 7671: the certificate for new circuits and installations, and the condition report, with the other
// cuts of each. They follow the model forms in Appendix 6 as amended by A4:2026.

import { STANDARD } from '../elec/bs7671'
import { assessEicr } from './assess'
import { a, BOARDS, CLIENT, d, INSTRUMENTS, LOOK_AFTER, PARTICULARS, SCHED_TESTS, sel, sign, SUPPLY, t, yn } from './formKit'
import { codesOn } from './front'
import { EICR_ITEMS, EICR_OUTCOMES, EIC_ITEMS, EIC_OUTCOMES } from './schedules'
import { EICR_FULL_ITEMS } from './schedulesFull'
import { allItems, chkKey, CODED, CODED_FULL, codedOn, notHere, observations, str, type Assessment, type CheckItem, type FieldDef, type FormDef, type SectionDef } from './schema'

const PREMISES: FieldDef[] = [sel('premises', 'Description of premises', ['Domestic', 'Commercial', 'Industrial', 'Other'], 6), t('premisesOther', 'Other premises: what they are', 12, { quiet: true, when: 'premises=Other' })]
/** How long it usually is until the next inspection, going by what sort of place it is. */
const HOW_LONG = '10 years is usual for a home its owner lives in, 5 for one that is let, an office or a shop, and 3 for industrial premises.'
/** The same for a home that is let, where five years is the law's own limit in England. */
const LET_LONG = '5 years is the most for a home that is let, and less where its age or its condition asks for it.'
/** When it is to be looked at again, on every report. */
const again = (hint: string): SectionDef => ({
  kind: 'fields',
  id: 'recommendations',
  title: 'F. Recommendation for next inspection',
  note: 'Subject to the necessary remedial action being taken, I/we recommend that the installation is further inspected and tested before the date given here. The date takes into consideration the frequency and quality of maintenance that the installation can reasonably be expected to receive during its intended life, and the period should be agreed between the relevant parties.',
  fields: [d('nextInspectionDate', 'Next inspection and testing recommended before', 4, { hint }), a('nextReason', 'For the following reasons', { w: 8, ask: true, placeholder: 'e.g. The age and condition of the wiring, and that the home is let' })],
})

/** A list of schedules.ts with what is said of some of its lines now. The list itself is what certificates that have gone out are printed from, so it stays as it is, and so do the numbers. */
const reworded = (list: readonly CheckItem[], of: Record<string, Partial<CheckItem>>): CheckItem[] => list.map((x) => ({ ...x, ...of[x.no] }))
/** The lines about what most installations have none of. */
const none = (...nos: string[]): Record<string, Partial<CheckItem>> => Object.fromEntries(nos.map((no) => [no, { usual: 'N/A' }]))
/** A form with some of its parts put in place of the ones it has. */
const parts = (f: FormDef, of: Record<string, SectionDef>): SectionDef[] => f.sections.map((s) => of[s.id] ?? s)

// ───────── The installation certificate ─────────

const REGS = 'Regulations 120.3, 133.1.2, 133.1.3 and 133.5'
/** What is not as BS 7671 has it, and when it is to be looked at again. `one`: the same person has done all of it, so each is said once. */
const designed = (one = false): SectionDef => ({
  kind: 'fields',
  id: 'design',
  title: 'Design, departures and next inspection',
  fields: [
    ...(one
      ? [a('departures', `Details of departures from BS 7671, as amended (${REGS})`, { usual: 'None' })]
      : [
          a('departures', `Design: details of departures from BS 7671, as amended (${REGS})`, { usual: 'None' }),
          a('departuresConstruction', 'Construction: details of departures (the same regulations)', { w: 6, usual: 'None' }),
          a('departuresInspection', 'Inspection and testing: details of departures (the same regulations)', { w: 6, usual: 'None' }),
        ]),
    a('permittedExceptions', 'Details of permitted exceptions (Regulation 411.3.3)', { w: 8, usual: 'None', hint: 'A socket-outlet that a risk assessment says needs no RCD. There is no such exception in a home.' }),
    yn('riskAssessment', 'Risk assessment attached, where additional protection by RCD has been omitted (411.3.3)', 4, undefined, { usual: 'N/A' }),
    ...(one ? [] : [yn('designShared', 'Responsibility for the design divided between two designers', 12, ['Yes'], { quiet: true })]),
    t('nextInspection', `Next inspection recommended ${one ? '' : 'by the designer(s), '}after an interval of not more than`, 6, { ask: true, usual: '10 years', placeholder: 'e.g. 10 years', hint: HOW_LONG }),
    t('schedInspections', 'Schedules of inspections attached (number)', 3, { auto: true }),
    SCHED_TESTS,
  ],
})

const DESIGNER = `I/we, being the person(s) responsible for the design of the electrical installation (as indicated by my/our signature below), particulars of which are described above, having exercised reasonable skill and care when carrying out the design, hereby certify that the design work for which I/we have been responsible is to the best of my/our knowledge and belief in accordance with ${STANDARD}, except for the departures, if any, detailed above.`
const ALL_OF_IT = [
  'For the design, the construction, and the inspection and testing',
  `I/we, being the person(s) responsible for the design, construction, inspection and testing of the electrical installation (as indicated by my/our signature below), particulars of which are described above, having exercised reasonable skill and care when carrying out the design, construction, inspection and testing, hereby certify that the work for which I/we have been responsible is to the best of my/our knowledge and belief in accordance with ${STANDARD}, except for the departures, if any, detailed above.`,
] as const
const LIABILITY = 'The extent of liability of the signatory or signatories is limited to the work described above as the subject of this certificate. The attached schedules are part of this document, and this certificate is valid only when they are attached to it.'

export const EIC: FormDef = {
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
        sel('workType', 'The installation is', ['New installation', 'Addition to an existing installation', 'Alteration to an existing installation', 'Addition and alteration to an existing installation'], 6, { ask: true }),
        ...PREMISES,
        a('extent', 'Description and extent of the installation covered by this certificate', { ask: true }),
        a('existingComments', 'Comments on the existing installation (for additions and alterations — Regulation 644.1.2)', { when: 'workType!=New installation', hint: 'Any defects seen in what was there before.' }),
      ],
    },
    designed(),
    SUPPLY,
    { ...PARTICULARS, title: 'Particulars of the installation referred to in this certificate' },
    {
      kind: 'checklist',
      id: 'insp',
      title: 'Schedule of inspections',
      note: 'Every item has an outcome. ✓ the inspection was carried out and the result was satisfactory · ✗ it was carried out and the result was not satisfactory · N/A it does not apply to this installation · LIM exceptionally, a limitation agreed with the person ordering the work kept the inspection or test from being carried out.',
      outcomes: EIC_OUTCOMES,
      items: reworded(EIC_ITEMS, { ...none('2.0', '13.0', '14.0', '15.0', '16.0'), '3.0': { text: 'Protective measure: automatic disconnection of supply (ADS)' }, '16.0': { ref: 'Sections 545 and 716', usual: 'N/A' } }),
    },
    BOARDS,
    INSTRUMENTS,
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declarations',
      note: LIABILITY,
      one: sign('one', ...ALL_OF_IT),
      roles: [
        sign('design', 'For the design', DESIGNER, { firm: true }),
        sign('design2', 'For the design (second designer)', DESIGNER, { firm: true, optional: true, when: 'designShared=Yes' }),
        sign('construction', 'For the construction', `I/we, being the person(s) responsible for the construction of the electrical installation (as indicated by my/our signature below), particulars of which are described above, having exercised reasonable skill and care when carrying out the construction, hereby certify that the construction work for which I/we have been responsible is to the best of my/our knowledge and belief in accordance with ${STANDARD}, except for the departures, if any, detailed above.`, { firm: true }),
        sign('inspection', 'For the inspection and testing', `I/we, being the person(s) responsible for the inspection and testing of the electrical installation (as indicated by my/our signature below), particulars of which are described above, having exercised reasonable skill and care when carrying out the inspection and testing, hereby certify that the inspection and testing work for which I/we have been responsible is to the best of my/our knowledge and belief in accordance with ${STANDARD}, except for the departures, if any, detailed above.`, { firm: true }),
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
        'This certificate is only for a new electrical installation, or for new work associated with an addition or alteration to an existing one. It should not have been issued for the inspection of an existing installation: that has an Electrical Installation Condition Report.',
        'This certificate is only valid if the schedule of inspections has been completed to confirm that everything that applies has been inspected, and if it is accompanied by the schedule(s) of circuit details and test results.',
        ...LOOK_AFTER,
      ],
    },
  ],
}

// ───────── The condition report ─────────

/** The schedule of a report. The marks are said once over it, and what each asks for is said under the observations. */
const inspected = (id: string, title: string, items: CheckItem[]): SectionDef => ({
  kind: 'checklist',
  id,
  title,
  note: '✓ acceptable condition · C1 danger present · C2 potentially dangerous · C3 improvement recommended · FI further investigation · N/V not verified · LIM limitation · N/A not applicable',
  outcomes: EICR_OUTCOMES,
  items,
})

const GUIDANCE = [
  'This report is an important and valuable document which should be retained for future reference. Its purpose is to confirm, so far as reasonably practicable, whether or not the electrical installation is in a satisfactory condition for continued service at the date of the inspection and testing.',
  'The report should identify any damage, deterioration, defects or conditions which may give rise to danger. It is only valid if accompanied by the inspection schedule(s) and the schedule(s) of circuit details and test results.',
  'The person ordering the report should have received the original and the inspector should have retained a duplicate. If you were the person ordering the report but not the owner of the installation, pass this report, or a full copy including the schedules, to the owner.',
  'The original should be kept in a safe place and be made available to any person inspecting or undertaking work on the electrical installation in the future. If the property is vacated, this report will give the new owner or occupier details of the condition of the installation when it was issued.',
  'The part on extent and limitations should identify fully the extent of the installation covered by this report and any limitations on the inspection and testing. The inspector should have agreed these with the person ordering the report, and with other interested parties such as a licensing authority, insurance company or mortgage provider, before the inspection was carried out. Some operational limitations, such as being unable to get to parts of the installation or an item of equipment, may have been met during the inspection, and should be noted there.',
  'C1 — Danger present. The safety of those using the installation is at risk. The inspector should have told you of it at once, and it is recommended that a skilled person or persons competent in electrical installation work undertakes the necessary remedial work immediately.',
  'C2 — Potentially dangerous. The safety of those using the installation may be at risk, and it is recommended that a skilled person or persons competent in electrical installation work undertakes the necessary remedial work as a matter of urgency.',
  'C3 — Improvement recommended. What was found is not dangerous as it is, but work to improve it would make the installation safer. This is advice only, and does not affect the overall assessment.',
  'FI — Further investigation is advised. Something was found that the inspector could not give a code to without looking into it further than this inspection allowed for. It does not affect the overall assessment, but it is recommended that it is looked into, to settle what it is and which code it has.',
  'For safety reasons the electrical installation should be re-inspected at appropriate intervals by a skilled person or persons, competent in such work. The date by which the next inspection is recommended is stated in this report. It assumes that any remedial work has been carried out and that the installation is used and maintained as at present.',
  ...LOOK_AFTER,
]

/** What a landlord in England has to do with one, in short. What is only advised has not been one of the duties since the Regulations were brought into line with A4. */
const LANDLORDS = [
  'For landlords in England. The Electrical Safety Standards in the Private Rented Sector and Social Rented Sector (England) Regulations 2020, as amended, require the electrical installation of a home that is let to be inspected and tested by a qualified person at least every five years, or sooner where the report says so.',
  'A copy of this report has to be given to each tenant living there within 28 days of the inspection and testing, to a new tenant before they move in, to somebody thinking of becoming one within 28 days of their asking for it in writing, and to the local housing authority within 7 days of its asking for it in writing. Keep a copy yourself, and give one to whoever carries out the next inspection.',
  'Where this report calls for remedial work (code C1 or C2), a qualified person has to carry it out within 28 days of the inspection and testing, or within a shorter time where the report gives one. Where the inspection was before 30 November 2026 the same applies to further investigation (code FI). Written confirmation that the work has been done has then to be given, with a copy of this report, to each tenant and to the local housing authority within 28 days of its being finished.',
  'These are the duties in England. Wales, Scotland and Northern Ireland have rules of their own, which are not given here.',
]

/**
 * What is on a report comes to. C3 and FI are advice, as it says over the box for it, and make nothing unsatisfactory. The items
 * that are N/A for nearly everybody are put in by themselves, so those alone are no sign that anybody has looked at anything yet.
 */
function assessReport(data: Record<string, unknown>): Assessment {
  const { C1, C2, C3, FI } = codesOn(data)
  if (C1 + C2) return assessEicr(data)
  const id = codedOn(data)
  const came = allItems({ id, items: id === CODED_FULL ? EICR_FULL_ITEMS : EICR_ITEMS }, data).flatMap((x) => (x.head ? [] : [str(data[chkKey(id, x.no)])]))
  if (!observations(data).length && !came.some((v) => v && !notHere(v))) return assessEicr({})
  const left = came.filter((v) => !v).length
  const advice = [C3 && `${C3} × C3`, FI && `${FI} × FI`].filter(Boolean).join(', ')
  const text = [advice ? `${advice}. ${C3 && FI ? 'Those are advice, and do' : 'That is advice, and does'} not make it unsatisfactory.` : 'Nothing is coded C1 or C2.', ...(left ? [`${left} ${left === 1 ? 'item has' : 'items have'} no outcome yet.`] : [])].join(' ')
  return { level: 'ok', label: 'SATISFACTORY', text }
}

export const EICR: FormDef = {
  id: 'eicr',
  title: 'Electrical Installation Condition Report',
  short: 'EICR',
  prefix: 'EICR',
  standard: STANDARD,
  category: 'BS 7671 model forms',
  description: 'Periodic inspection and testing of an existing installation, with classified observations, inspection schedule and schedules of test results.',
  assess: assessReport,
  sections: [
    { kind: 'fields', id: 'client', title: 'A. Details of the person ordering the report', fields: [t('clientName', 'Name', 6), t('clientPhone', 'Telephone', 3), t('clientEmail', 'Email', 3), a('clientAddress', 'Address', { need: 'should' })] },
    {
      kind: 'fields',
      id: 'reason',
      title: 'B. Reason for producing this report',
      fields: [
        a('reason', 'Reason for producing this report', { ask: true, placeholder: 'e.g. Landlord periodic inspection, change of occupancy, mortgage or insurance request' }),
        d('inspDateFrom', 'Date on which inspection and testing was carried out', 6),
        d('inspDateTo', 'To, where it took more than a day', 6, { quiet: true }),
      ],
    },
    {
      kind: 'fields',
      id: 'installation',
      title: 'C. Details of the installation which is the subject of this report',
      fields: [
        t('occupier', 'Occupier', 6, { need: 'should' }),
        ...PREMISES,
        a('siteAddress', 'Installation address'),
        t('wiringAge', 'Estimated age of wiring system', 4, { unit: 'years', ask: true }),
        yn('alterations', 'Evidence of additions/alterations', 4, ['Yes', 'No', 'Not apparent'], { fact: true }),
        t('alterationsAge', 'If yes, estimated age', 4, { unit: 'years', when: 'alterations=Yes' }),
        yn('recordsAvailable', 'Installation records available (Regulation 651.1)', 6, undefined, { fact: true }),
        d('lastInspection', 'Date of last inspection', 6, { na: true, need: 'should' }),
      ],
    },
    {
      kind: 'fields',
      id: 'extent',
      title: 'D. Extent and limitations of inspection and testing',
      note: `The inspection and testing detailed in this report and the accompanying schedules have been carried out in accordance with ${STANDARD}. Unless specifically agreed between the client and the inspector before the inspection, cables concealed within trunking and conduits, under floors, in roof spaces and generally within the fabric of the building or underground have not been inspected, and no checks have been made for safety alerts, corrective actions or product recalls for the electrical equipment that forms part of the installation. An inspection should be made within an accessible roof space housing other electrical equipment.`,
      fields: [
        a('extent', 'Extent of the electrical installation covered by this report', { ask: true }),
        a('agreedLimitations', 'Agreed limitations including the reasons (Regulation 653.2)', { ask: true, usual: 'None' }),
        t('agreedWith', 'Agreed with', 12, { when: 'agreedLimitations!=None|N/A' }),
        a('operationalLimitations', 'Operational limitations including the reasons', { ask: true, usual: 'None' }),
      ],
    },
    {
      kind: 'fields',
      id: 'summary',
      title: 'E. Summary of the condition of the installation',
      note: 'An unsatisfactory assessment indicates that dangerous (code C1) and/or potentially dangerous (code C2) conditions have been identified, and any observation with either of those codes should be acted upon as a matter of urgency. An observation classified as improvement recommended (code C3) or further investigation (code FI) is advisory and does not affect the overall assessment, but should be given due consideration.',
      fields: [a('generalCondition', 'General condition of the installation (in terms of electrical safety)', { ask: true }), sel('overall', 'Overall assessment of the installation in terms of its suitability for continued use', ['SATISFACTORY', 'UNSATISFACTORY'], 12, { ask: true })],
    },
    again(HOW_LONG),
    {
      kind: 'signatures',
      id: 'sign',
      title: 'G. Declaration',
      roles: [
        sign('inspector', 'Inspected and tested by', 'I/we, being the person(s) responsible for the inspection and testing of the electrical installation (as indicated by my/our signature below), particulars of which are described above, having exercised reasonable skill and care when carrying out the inspection and testing, hereby declare that the information in this report, including the observations and the attached schedules, provides an accurate assessment of the condition of the electrical installation taking into account the stated extent and limitations.'),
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
    {
      kind: 'observations',
      id: 'obs',
      title: 'K. Observations',
      note: 'Going by the attached inspection schedule and schedules of circuit details and test results, and subject to the limitations given under Extent and limitations of inspection and testing. C1 and C2 are recorded in the first part and make the report unsatisfactory. C3 and FI are recorded in the advisory part. Photographs and thermal images can be attached in support of them.',
      none: 'No remedial action is required.',
    },
    inspected(
      CODED,
      'Inspection schedule for domestic and similar premises with up to 100 A supply',
      reworded(EICR_ITEMS, {
        ...none('2.1', '3.2', '4.11', '4.21', '4.22', '6.2', '7.1', '7.2', '8.1', '8.2', '9.1', '9.2'),
        '1.6': { text: 'Means of isolation (where present)' },
        told: { text: 'Person ordering the inspection and testing and/or dutyholder notified of any dangerous or potentially dangerous situation', usual: 'N/A' },
        '1.2~': { text: 'Consumer’s means of isolation (where present)' },
        '3.1': { text: 'Presence and condition of distributor’s earthing arrangement' },
        '4.12': { covers: 'Say which in a remark: isolation, voltage, or wiring in the old and the new colours, for example.' },
        '4.13': { ref: '411.3.2; 411.4; 411.5; 411.6; Sections 432 and 433' },
        '4.23': { text: 'Confirmation of indication that AFDD(s) are operational', ref: '421.1.7; 532.6; 651.2(e)', usual: 'N/A' },
        '5.25': { ref: '651.2(v)' },
        '8.0': { text: 'Prosumer’s low voltage electrical installation(s)' },
      }),
    ),
    BOARDS,
    INSTRUMENTS,
    { kind: 'text', id: 'guidance', title: 'Guidance for recipients', body: GUIDANCE },
  ],
}

/** The same forms in another cut: which is kept under `variant` on the certificate. What is not given here is as on the form itself. */
export const CIRCUIT_VARIANTS: Record<string, Record<string, FormDef>> = {
  eic: {
    one: {
      ...EIC,
      variant: 'one',
      pick: 'EIC, one signature',
      description: 'The same certificate where one person was responsible for the design, the construction, and the inspection and testing.',
      aka: ['EIC single signature', 'domestic EIC'],
      // whoever did all of it signs as the one who tested, as that is who is named with the boards
      sections: parts(EIC, { design: designed(true), sign: { kind: 'signatures', id: 'sign', title: 'Declaration', note: LIABILITY, roles: [sign('inspection', ...ALL_OF_IT)] } }),
    },
  },
  eicr: {
    rented: {
      ...EICR,
      variant: 'rented',
      pick: 'EICR, private rented',
      title: 'Electrical Installation Condition Report for the Private Rented Sector',
      description: 'The condition report for a home that is let, under the title that landlords, agents and councils ask for.',
      aka: ['landlord', 'EICR PRS', 'rental', 'HMO'],
      sections: parts(EICR, { recommendations: again(LET_LONG), guidance: { kind: 'text', id: 'guidance', title: 'Guidance for recipients', body: [...LANDLORDS, ...GUIDANCE] } }),
    },
    full: {
      ...EICR,
      variant: 'full',
      pick: 'EICR, any installation',
      description: 'The condition report with the full inspection schedule, for installations of any size: commercial, industrial, and more than 100 A.',
      aka: ['EICR over 100 A', 'commercial', 'industrial', 'three-phase'],
      sections: parts(EICR, { [CODED]: inspected(CODED_FULL, 'Inspection schedule', EICR_FULL_ITEMS) }),
    },
  },
}
