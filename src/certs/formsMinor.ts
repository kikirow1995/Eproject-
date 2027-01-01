// Smaller work and what goes with a job: Minor Works, a visual report, remedial work, danger and isolation, the site records
// and charge points.

import { STANDARD } from '../elec/bs7671'
import { a, any, BOARDS, BOTH_EARTHS, ck, CLIENT, clientBoxes, d, EARTHING, INSTRUMENTS, it, items, LOOK_AFTER, OPERATOR, sel, sign, t, yn } from './formKit'
import { codesOn } from './front'
import { REMEDIAL_DONE } from './names'
import { PASS_FAIL } from './schedules'
import { BOARD_FIELDS, chkKey, observations, rows, str, type Assessment, type CheckItem, type FieldDef, type FormDef, type SectionDef } from './schema'

/** What a surge device can be, as on the page of a board. */
const SPD_TYPES = BOARD_FIELDS.find((f) => f.id === 'spdType')!.options!

/** What there is to say of an RCD is asked for until it is known that there is none: one whose type cannot be read has all the rest of it. */
const IF_RCD = 'rcdType!=N/A'
const NOT_NEW = 'Only for minor electrical work that does not include a new circuit.'

/** The supplier's fuse, where only what is written on it is wanted. */
const SUPPLY_FUSE = [t('supplyBs', 'Supply protective device BS (EN)', 4), t('supplyType', 'Supply protective device: type', 4), t('supplyRating', 'Supply protective device: rated current', 4, { unit: 'A' })]

/** What minor work leans on: the earthing and the bonding that were there before it, and whether they are good enough for it. `on`: what was worked on. */
const leansOn = (title: string, on: string): SectionDef => ({
  kind: 'fields',
  id: 'earthing',
  title,
  fields: [
    sel('earthing', 'System earthing arrangement', EARTHING, 4),
    t('ze', `Earth fault loop impedance at the board supplying the ${on}, Zdb`, 8, { unit: 'Ω', ...(on === 'circuits' ? { hint: 'Where they are on more than one board, each has its own on its schedule' } : {}) }),
    yn('earthPresent', 'Earthing conductor present and adequate', 4, ['Yes', 'No'], { need: 'should' }),
    t('earthCsa', 'Earthing conductor csa', 4, { unit: 'mm²' }),
    t('bondCsa', 'Main protective bonding csa', 4, { unit: 'mm²' }),
    ck('bondWater', 'Bonded: water installation pipes', 3, true),
    ck('bondGas', 'Bonded: gas installation pipes', 3, true),
    ck('bondOil', 'Bonded: oil installation pipes', 3, true),
    ck('bondSteel', 'Bonded: structural steel', 3, true),
    t('bondOther', 'Bonded: other (specify)', 6),
    yn('earthingAdequate', 'Earthing and bonding arrangements adequate for the work', 6, ['Yes', 'No'], { need: 'should' }),
  ],
})

/** What has to be said of minor work, whether it is one piece or several. `of`: what was worked on. */
const saidOf = (of: string): FieldDef[] => [
  a('departures', `Details of departures from BS 7671, if any, for the ${of} (Regulations 120.3, 133.1.2, 133.1.3 and 133.5)`, { usual: 'None', w: 6 }),
  a('permittedExceptions', 'Details of permitted exceptions, if any (Regulation 411.3.3)', { usual: 'None', w: 6 }),
  yn('riskAssessment', 'Risk assessment attached, where additional protection by RCD has been omitted (411.3.3)', 8, undefined, { usual: 'N/A' }),
  d('dateCompleted', 'Date minor works completed', 4, { need: 'should' }),
  a('existingComments', 'Comments on the existing installation, including any defects observed in it (Regulation 644.1.2)', { ask: true, need: 'should', placeholder: 'e.g. The other circuits on this board have no RCD: a condition report is advised' }),
]

/** The declaration of both. `except`: the part that says where the work departs from the standard. */
const minorSigned = (except: string): SectionDef => ({
  kind: 'signatures',
  id: 'sign',
  title: 'Declaration',
  roles: [
    sign('declarant', 'Inspected, tested and certified by', `I certify that the work covered by this certificate does not impair the safety of the existing installation, has been designed, constructed, inspected and tested in accordance with ${STANDARD} and that the said work, to the best of my knowledge and belief, at the time of my inspection, complied with BS 7671 except as detailed under “${except}”.`),
    sign('authoriser', 'Authorised for issue by (where different)', 'Reviewed and authorised for issue on behalf of the contractor.'),
  ],
})

/** What whoever gets either of them has to know. `covers`: what one of them is for, and when it should have been more than one. */
const minorGuidance = (covers: string): SectionDef => ({
  kind: 'text',
  id: 'guidance',
  title: 'Guidance for recipients',
  body: [
    'This certificate confirms that the minor work on it was designed, carried out, inspected and tested to BS 7671 (the IET Wiring Regulations).',
    `${covers} It is not for a new circuit, consumer unit or distribution board: for any of those you should have been given an Electrical Installation Certificate.`,
    'It is signed by the person whom the firm that did the work has authorised to answer for its design, its construction, and its inspection and testing.',
    'You should have the original of it, and whoever issued it should have kept a copy. Keep it somewhere safe, and show it to anybody who inspects the installation or works on it in future. If you move out, leave it for the new owner: it shows that the work complied with BS 7671 at the time the certificate was issued. If you ordered the work but do not own the installation, pass this certificate, or a full copy of it, to the owner.',
    'It is about this work only, and is not a report on the rest of the installation. For safety, the whole of an installation has to be inspected at appropriate intervals by a skilled person or persons competent in such work. The last certificate or report for the whole of it should say when that is next due.',
    ...LOOK_AFTER,
  ],
})

export const MEIWC: FormDef = {
  id: 'meiwc',
  title: 'Minor Electrical Installation Works Certificate',
  short: 'Minor Works',
  prefix: 'MW',
  standard: STANDARD,
  category: 'BS 7671 model forms',
  description: 'Additions and alterations that do not include a new circuit — an extra socket, a moved light, a like-for-like replacement.',
  aka: ['MEIWC', 'minor electrical works', 'minor electrical installation works', 'extra socket', 'extra light', 'spur', 'alteration to a circuit'],
  sections: [
    {
      kind: 'fields',
      id: 'client',
      title: 'Details of the client and installation',
      fields: [...clientBoxes(), a('siteAddress', 'Installation address', { need: 'must' })],
    },
    {
      kind: 'fields',
      id: 'works',
      title: 'Description of the minor works',
      note: NOT_NEW,
      fields: [a('extent', 'Description of the minor works', { ask: true, need: 'must', placeholder: 'e.g. One double socket added in the front bedroom, as a spur from the ring' }), ...saidOf('circuit altered or extended')],
    },
    leansOn('Presence and adequacy of installation earthing and bonding arrangements', 'circuit'),
    {
      kind: 'fields',
      id: 'circuit',
      title: 'Circuit details',
      screenNote: '“Bring in from the build” fills this in from a circuit you choose, with the readings you have recorded.',
      fields: [
        t('dbRef', 'Distribution board reference', 4),
        t('dbWhere', 'Distribution board location and type', 8, { placeholder: 'e.g. Hall cupboard, consumer unit' }),
        t('circuitNo', 'Circuit number', 4, { need: 'should' }),
        t('circuitRef', 'Circuit description', 8),
        t('refMethod', 'Installation reference method', 3),
        t('wiringType', 'Type of wiring', 3),
        t('liveCsa', 'Live conductors', 3, { unit: 'mm²' }),
        t('cpcCsa', 'cpc', 3, { unit: 'mm²' }),
        t('devBs', 'Protective device BS (EN)', 3),
        t('devType', 'Protective device: type', 3),
        t('devRating', 'Protective device: rating', 3, { unit: 'A' }),
        t('devKa', 'Protective device: breaking capacity', 3, { unit: 'kA' }),
        t('maxZs', 'Maximum permitted Zs', 4, { unit: 'Ω' }),
        yn('ring', 'Ring final circuit', 4, ['Yes', 'No'], { ask: true, need: 'should', fact: true }),
        sel('rcdType', 'RCD type (N/A where there is no RCD)', ['', 'AC', 'A', 'F', 'B', 'N/A'], 4, { ask: true, need: 'should' }),
        t('rcdBs', 'RCD BS (EN)', 3, { when: IF_RCD }),
        t('rcdRating', 'RCD: rating', 3, { unit: 'A', when: IF_RCD }),
        t('rcdIdn', 'RCD: rated residual operating current IΔn', 3, { unit: 'mA', when: IF_RCD }),
        t('rcdDelay', 'RCD: rated time delay', 3, { unit: 'ms', when: IF_RCD }),
        yn('afddFitted', 'AFDD fitted', 3, undefined, { usual: 'No' }),
        t('afddBs', 'AFDD BS (EN)', 4, { usual: 'BS EN 62606', when: 'afddFitted=Yes' }),
        t('afddRating', 'AFDD: rating', 2, { unit: 'A', when: 'afddFitted=Yes' }),
        yn('spdFitted', 'SPD protecting the circuit', 3, undefined, { fact: true }),
        t('spdBs', 'SPD BS (EN)', 4, { usual: 'BS EN 61643-11', when: 'spdFitted=Yes' }),
        sel('spdType', 'SPD: type', SPD_TYPES, 2, { when: 'spdFitted=Yes' }),
      ],
    },
    {
      kind: 'fields',
      id: 'readings',
      title: 'Test results for the altered or extended circuit',
      fields: [
        // on a row with others, so that one printed to be filled in by hand comes to two pages
        t('instMft', 'Test instrument serial number(s)', 4),
        t('r1r2', 'Continuity of the protective conductor: R1+R2', 4, { unit: 'Ω' }),
        t('r2', 'R2, where R1+R2 was not measured', 4, { unit: 'Ω' }),
        t('ringR1', 'Continuity of the ring: r1 (line)', 4, { unit: 'Ω', when: 'ring=Yes' }),
        t('ringRn', 'rn (neutral)', 4, { unit: 'Ω', when: 'ring=Yes' }),
        t('ringR2', 'r2 (cpc)', 4, { unit: 'Ω', when: 'ring=Yes' }),
        t('irV', 'Insulation test voltage', 4, { unit: 'V', placeholder: '500' }),
        t('irLL', 'Insulation resistance live–live', 4, { unit: 'MΩ' }),
        t('irLE', 'Insulation resistance live–earth', 4, { unit: 'MΩ' }),
        yn('polarity', 'Polarity satisfactory', 3, ['Yes', 'No']),
        t('zs', 'Maximum measured Zs', 3, { unit: 'Ω' }),
        t('rcdMs', 'RCD disconnection time at IΔn', 3, { unit: 'ms', when: IF_RCD }),
        yn('rcdBtn', 'RCD test button satisfactory', 3, undefined, { when: IF_RCD }),
        yn('afddBtn', 'AFDD test button satisfactory (not all AFDDs have one)', 6, undefined, { when: 'afddFitted=Yes' }),
        yn('spdOk', 'SPD functionality confirmed (not all SPDs have a visible indicator)', 6, undefined, { when: 'spdFitted=Yes' }),
        a('circuitRemarks', 'Remarks on the circuit and its readings', { quiet: true }),
      ],
    },
    minorSigned('Description of the minor works'),
    minorGuidance('It is for work on one circuit. Where more were worked on, each should have a certificate of its own, or one should cover them all with a schedule of the circuits.'),
  ],
}

export const MEIWC_MANY: FormDef = {
  id: 'meiwc-many',
  title: 'Minor Electrical Installation Works Certificate — Multiple Works',
  short: 'Minor Works, several',
  prefix: 'MW',
  standard: STANDARD,
  category: 'BS 7671 model forms',
  description: 'Several pieces of minor work at the one address on one certificate, with the circuits they are on listed on a schedule.',
  aka: ['multiple works', 'minor works multiple', 'MEIWC', 'minor electrical works', 'several circuits', 'extra sockets and lights'],
  sections: [
    { kind: 'fields', id: 'client', title: 'Details of the client and installation', fields: [...clientBoxes(), a('siteAddress', 'Installation address', { need: 'must' })] },
    {
      kind: 'table',
      id: 'works',
      title: 'Description of the minor works',
      note: NOT_NEW,
      columns: [{ id: 'n', label: 'No.', w: 2 }, { id: 'what', label: 'What was done', w: 16, ask: true, need: 'should' }, { id: 'where', label: 'Where', w: 7 }, { id: 'circuit', label: 'Circuit', w: 7 }],
      numbered: 'n',
      starts: [{}, {}, {}, {}, {}],
      addLabel: 'Add another piece of work',
    },
    { kind: 'fields', id: 'work', title: 'Departures, completion and the existing installation', fields: saidOf('circuits altered or extended') },
    leansOn('Presence and adequacy of installation earthing and bonding arrangements', 'circuits'),
    BOARDS,
    INSTRUMENTS,
    minorSigned('Departures, completion and the existing installation'),
    minorGuidance('It is for several pieces of minor work at one address, and is only valid with the schedule that has the details and test results of every circuit worked on.'),
  ],
}

/** How something looked, where the rest of what there is to say of it is an observation. */
const LOOKED = ['Satisfactory', 'Unsatisfactory', 'Not seen']
const [BREAKERS, RCBOS] = ['Circuit-breakers (BS EN 60898)', 'RCBOs (BS EN 61009)']
const [URGENT, IMPROVE, LOOK_INTO, NOT_AS_IT] = ['Urgent attention required', 'Improvement required', 'Further investigation needed', 'Does not comply with the standard']
/** There is an electrode to describe until it is known that the network gives the earth. */
const IF_ROD = "meansEarthing!=Distributor's facility"
/** A short list that nothing else points at: its lines go without a number. */
const bare = (...list: [text: string, ref?: string, covers?: string][]): CheckItem[] => list.map(([text, ref, covers], i) => it(String(i + 1), text, { as: '', ...(ref ? { ref } : {}), ...(covers ? { covers } : {}) }))

/**
 * What a look round comes to. One C1 or C2 and it is not satisfactory, as is printed over the box for it. Something put down as
 * wanting attention, with no observation to say what it is, has still to be given a code, and there is no result to offer until it has.
 */
function assessVisual(data: Record<string, unknown>): Assessment {
  const { C1: c1, C2: c2, C3: c3, FI: fi } = codesOn(data)
  const tally = [c1 && `${c1} × C1`, c2 && `${c2} × C2`, fi && `${fi} × FI`, c3 && `${c3} × C3`].filter(Boolean).join(', ')
  if (c1 + c2) return { level: 'bad', label: 'UNSATISFACTORY', text: `${tally}. A C1 or a C2 means that the installation is not satisfactory until it has been put right.` }
  const came = VISUAL.sections.flatMap((s) =>
    s.kind === 'checklist' ? s.items.map((i) => str(data[chkKey(s.id, i.no)])) : s.kind === 'fields' ? s.fields.flatMap((f) => (f.options === LOOKED ? [str(data[f.id])] : [])) : s.kind === 'table' ? rows(data, s.id).map((r) => r.result ?? '') : [],
  )
  const [wants, said] = [came.filter((v) => ['✗', 'Unsatisfactory', URGENT, IMPROVE, LOOK_INTO, NOT_AS_IT].includes(v)).length, observations(data).length]
  if (wants > said) return { level: 'none', label: 'Not coded yet', text: `${wants} ${wants === 1 ? 'thing is' : 'things are'} put down as not right, with ${said ? `only ${said}` : 'no'} ${said === 1 ? 'observation' : 'observations'} to say what is wrong. Give each a code, and the result follows from those.` }
  if (fi) return { level: 'warn', label: 'Check: FI recorded', text: `${tally}. Decide whether what has still to be looked into affects your overall assessment, and say so in the general condition.` }
  if (!said && !came.some((v) => v && v !== 'N/A')) return { level: 'none', label: 'Not inspected yet', text: 'Nothing has been recorded yet, so there is no result to give.' }
  return { level: 'ok', label: 'SATISFACTORY', text: tally ? `${tally}. Improvement is recommended, but nothing that was seen prevents continued use.` : 'Nothing that was seen is coded C1 or C2.' }
}

export const VISUAL: FormDef = {
  id: 'visual',
  title: 'Domestic Visual Condition Report',
  short: 'Visual condition report',
  prefix: 'VCR',
  standard: STANDARD,
  category: 'BS 7671 model forms',
  description: 'What can be seen without tests in a home: the origin, the consumer unit and the accessories, with anything found and when a full inspection is due.',
  aka: ['visual inspection', 'VIR', 'VCR', 'home check', 'visual only', 'change of tenant', 'homebuyer', 'landlord check'],
  assess: assessVisual,
  sections: [
    CLIENT,
    {
      kind: 'fields',
      id: 'installation',
      title: 'Details of the installation',
      fields: [a('siteAddress', 'Installation address', { need: 'must' }), a('extent', 'What was looked at', { ask: true, need: 'must', placeholder: 'e.g. The whole of the house and the garage, inside and out' })],
    },
    {
      kind: 'fields',
      id: 'visit',
      title: 'The inspection and its limitations',
      note: 'This was an inspection by eye. No measurements were made and, unless it is said below, nothing was taken apart, so a fault that is out of sight, or that only a test would show, will not have been found.',
      fields: [
        d('inspDateFrom', 'Date of the inspection', 6, { need: 'should' }),
        d('lastInspection', 'Date of the last full inspection and test, where it is known', 6, { na: true }),
        a('operationalLimitations', 'Limitations: what could not be seen, and the reasons', { ask: true, need: 'should', placeholder: 'e.g. The loft, which is boarded over; behind the fitted wardrobes in both bedrooms' }),
      ],
    },
    {
      kind: 'fields',
      id: 'supply',
      title: 'Origin of the installation',
      fields: [
        sel('earthing', 'System earthing arrangement', ['TN-S', 'TN-C-S', 'TN-C-S (PME)', 'TN-C-S (PNB)', 'TT'], 4),
        sel('meansEarthing', 'Means of earthing', ["Distributor's facility", 'Installation earth electrode', BOTH_EARTHS], 8),
        t('electrodeType', 'Earth electrode type (rod, tape etc.)', 4, { when: IF_ROD }),
        t('electrodeLocation', 'Electrode location', 8, { when: IF_ROD }),
        t('supplyBs', 'Supply protective device BS (EN)', 3),
        t('supplyType', 'Supply protective device: type', 3),
        t('supplyRating', 'Supply protective device: rated current', 3, { unit: 'A' }),
        t('supplyKa', 'Supply protective device: breaking capacity', 3, { unit: 'kA', hint: 'On the fuse or the cut-out. LIM where it cannot be seen.' }),
        sel('earthCondition', 'Condition of the earthing conductor', LOOKED, 6, { need: 'should' }),
        sel('metCondition', 'Condition of the main earthing terminal (MET)', LOOKED, 6, { need: 'should' }),
        ck('bondWater', 'Bonded: water installation pipes', 3, true),
        ck('bondGas', 'Bonded: gas installation pipes', 3, true),
        ck('bondOil', 'Bonded: oil installation pipes', 3, true),
        t('bondOther', 'Bonded: other (specify)', 3),
      ],
    },
    {
      kind: 'fields',
      id: 'particulars',
      title: 'Consumer unit',
      fields: [
        t('dbWhere', 'Consumer unit: location and type', 8, { need: 'should', placeholder: 'e.g. Hall cupboard, metal' }),
        sel('mainSwitch', 'Main switch: type', ['Isolator', 'RCD', 'Switch-fuse', 'Other'], 4, { need: 'should' }),
        t('mainSwitchOther', 'Main switch: what it is', 12, { quiet: true, when: 'mainSwitch=Other' }),
        any('cuDevices', 'Overcurrent protective devices', [BREAKERS, RCBOS, 'Rewirable fuses (BS 3036)', 'Cartridge fuses (BS 1361)', 'Cartridge fuses (BS 88)', 'Other'], 8, { need: 'should' }),
        t('cuBreakers', 'Circuit-breakers: type', 4, { need: 'should', placeholder: 'e.g. B', when: `cuDevices=${BREAKERS}|${RCBOS}` }),
        t('cuDevicesOther', 'Overcurrent protective devices: other', 12, { quiet: true, when: 'cuDevices=Other' }),
        sel('cuRcd', 'RCD protection', ['Every circuit', 'Some circuits', 'None'], 3, { need: 'should' }),
        t('cuRcdBs', 'RCD BS (EN)', 3, { need: 'should', placeholder: 'e.g. BS EN 61008', when: 'cuRcd!=None' }),
        t('cuRcdIdn', 'RCD: rated residual operating current IΔn', 3, { need: 'should', unit: 'mA', when: 'cuRcd!=None' }),
        sel('cuCondition', 'Overall condition of the consumer unit', LOOKED, 3, { need: 'should' }),
      ],
    },
    {
      kind: 'checklist',
      id: 'cuNotices',
      title: 'Schedule and notices at the consumer unit',
      outcomes: PASS_FAIL,
      cols: 2,
      items: bare(
        ['Schedule of circuit details', '514.9.1'],
        ['Notice for the six-monthly test of the RCD', '514.12.2'],
        ['Notice of when the next inspection is due', '514.12.1'],
        ['Warning of wiring in two versions of the colours', undefined, 'Where some of it is red and black and some is brown and blue. Otherwise N/A.'],
      ),
    },
    {
      kind: 'table',
      id: 'finals',
      title: 'Final circuits',
      columns: [{ id: 'what', label: 'Final circuit', w: 8 }, { id: 'result', label: 'Condition', w: 9, type: 'select', options: ['', 'Satisfactory', URGENT, IMPROVE, LOOK_INTO, NOT_AS_IT, 'N/A'], need: 'should' }, { id: 'notes', label: 'Observations', w: 15 }],
      // there is most often nothing besides these ten. What it is gets written over the word
      starts: [...['Lighting upstairs', 'Lighting downstairs', 'Socket-outlets upstairs', 'Socket-outlets downstairs', 'Cooker', 'Immersion heater', 'Shower', 'Heating', 'Smoke alarms', 'Equipment outdoors'].map((what) => ({ what })), { what: 'Other', result: 'N/A' }, { what: 'Other', result: 'N/A' }],
      fixed: true,
    },
    {
      kind: 'checklist',
      id: 'bathroom',
      title: 'Location containing a bath or shower: additional protection',
      outcomes: PASS_FAIL,
      cols: 2,
      items: bare(
        ['Supplementary equipotential bonding, unless not required', '701.415.2', 'Not required where every circuit of the room has a 30 mA RCD and the pipes are connected to the main bonding.'],
        ['All final circuits of the location protected by an RCD', '701.411.3.3'],
      ),
    },
    {
      kind: 'fields',
      id: 'cabling',
      title: 'Wiring system',
      fields: [
        any('wiringSystem', 'Type of wiring', ['PVC twin and earth', 'PVC singles in conduit', 'Rubber-insulated', 'Lead-sheathed', 'Mineral-insulated', 'Other'], 8),
        sel('wiringCondition', 'Condition of the wiring', LOOKED, 4, { need: 'should' }),
        t('wiringOther', 'Other wiring: what it is', 12, { quiet: true, when: 'wiringSystem=Other' }),
      ],
    },
    {
      kind: 'checklist',
      id: 'tried',
      title: 'Operational tests',
      outcomes: PASS_FAIL,
      cols: 2,
      items: bare(['RCD test button', '643.10'], ['Functional tests', '643.10', 'Switches, controls and timers do what they should.'], ['Main switch', '643.10'], ['Smoke alarm(s), by the test button']),
    },
    { kind: 'observations', id: 'obs', title: 'Observations and recommendations for actions to be taken', own: true, asks: true, none: 'There are no visually-evident items affecting electrical safety.' },
    {
      kind: 'fields',
      id: 'summary',
      title: 'Summary of the condition of the installation',
      note: 'This goes by what could be seen. SATISFACTORY means visually not unsatisfactory: nothing was seen that is dangerous or potentially dangerous. UNSATISFACTORY means that significant damage, deterioration or defects were evident.',
      fields: [
        a('generalCondition', 'General condition of the installation (in terms of electrical safety)', { need: 'should' }),
        t('wiringAge', 'Estimated age of the installation', 4, { unit: 'years' }),
        yn('alterations', 'Evidence of additions/alterations', 4, ['Yes', 'No', 'Not apparent'], { fact: true }),
        t('alterationsAge', 'If yes, estimated age', 4, { unit: 'years', when: 'alterations=Yes' }),
        sel('overall', 'Overall assessment of the condition of the installation', ['SATISFACTORY', 'UNSATISFACTORY'], 12),
      ],
    },
    {
      kind: 'fields',
      id: 'next',
      title: 'Next inspection',
      fields: [
        d('nextInspectionDate', 'I recommend that this installation is further inspected by', 6, { need: 'should' }),
        yn('nextKind', 'And that the inspection is', 6, ['Full periodic, with tests', 'Visual'], { need: 'should' }),
        t('nextReason', 'Reason for the recommended interval', 12, { quiet: true }),
      ],
    },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [sign('inspector', 'Inspected by', 'I, being the person responsible for the visual inspection of the electrical installation, particulars of which are described above, having exercised reasonable skill and care when carrying out the inspection, hereby declare that the information in this report, including the observations and the schedules, provides an accurate assessment of the condition of the electrical installation taking into account the limitations of a visual-only inspection. I further declare that in my judgement its condition is as given in the summary above.')],
    },
    {
      kind: 'text',
      id: 'guidance',
      title: 'Guidance for recipients',
      body: [
        'This report says what could be seen of the electrical installation in this home on the day it was inspected. It is of most use between full inspections, or when a home changes hands.',
        'It does not take the place of an Electrical Installation Condition Report, for which the installation is tested as well as looked at. Where the law or a contract asks for an inspection and test, as the law does of most landlords, this report is not enough by itself.',
        'Anything classified C1 puts people at risk now. It should have been made safe, or you should have been told of it, before the person who inspected it left. Anything classified C2 has to be put right as a matter of urgency, and FI looked into without delay, by a skilled person or persons competent in such work. C3 is not dangerous, but you would be safer with it improved.',
        'Keep this report, with the certificates for any work that is done because of it, and show it to anybody who inspects the installation or works on it in future. If you do not own the property, pass it, or a full copy of it, to whoever does.',
        ...LOOK_AFTER,
        'Test every smoke, heat and carbon monoxide alarm at least once a month with its test button, and replace each one by the date marked on it.',
      ],
    },
  ],
}

/** What a confirmation of remedial work can come to. */
export const REMEDIAL_PART = 'Some of it is still to be done'

export const REMEDIAL: FormDef = {
  id: 'remedial',
  title: 'Confirmation of Remedial Work',
  short: 'Remedial work',
  prefix: 'RW',
  standard: STANDARD,
  category: 'BS 7671 follow-up',
  description: 'Goes with an unsatisfactory EICR: each C1, C2 and FI with what was done about it, when, and the certificate for the work.',
  aka: ['remedials', 'remedial works certificate', 'remedial action', 'written confirmation', 'C1', 'C2', 'FI', '28 days', 'landlord', 'put right'],
  sections: [
    { kind: 'fields', id: 'client', title: 'Client and installation', fields: [...clientBoxes(), a('siteAddress', 'Installation address', { need: 'must' })] },
    {
      kind: 'fields',
      id: 'report',
      title: 'The report this follows',
      fields: [t('reportNo', 'Report number', 4), d('reportInspected', 'Date of the inspection', 4), d('reportDate', 'Date of the report', 4), t('reportBy', 'Inspected by', 12)],
    },
    {
      kind: 'table',
      id: 'works',
      title: 'Work done',
      screenNote: 'Tick each one when it is done, or has been looked into and settled. In England a landlord has to have whatever is coded C1 or C2 put right within 28 days of the inspection, or sooner where the report says so, and then to give this confirmation to the tenants and the council. Where the inspection was before 30 November 2026 the same goes for FI.',
      columns: [
        { id: 'code', label: 'Code', w: 3, type: 'select', options: ['C1', 'C2', 'FI', 'C3'] },
        { id: 'item', label: 'Item', w: 3 },
        { id: 'fault', label: 'What was found', w: 12 },
        { id: 'done', label: 'Done', w: 3, type: 'tick', need: 'should' },
        { id: 'how', label: 'What was done', w: 12, need: 'should' },
        { id: 'date', label: 'Date', w: 5, type: 'date', need: 'should' },
        { id: 'cert', label: 'Certificate no.', w: 6 },
      ],
      addLabel: 'Add a line',
    },
    {
      kind: 'fields',
      id: 'result',
      title: 'Result',
      note: 'For a rented home in England this is the written confirmation that the law asks for. With everything coded C1, C2 or FI put right or settled, the electrical safety standards are met. With some of it still to be done, further investigative or remedial work is required.',
      fields: [
        sel('remedialResult', 'Where this leaves the report', [REMEDIAL_DONE, REMEDIAL_PART], 8),
        d('dateCompleted', 'Date this work was completed', 4, { need: 'should' }),
        a('outstanding', 'Still to be done, and anything else to say', { ask: true, need: 'should', when: `remedialResult=${REMEDIAL_PART}` }),
        a('remedialNotes', 'Anything else to say', { quiet: true, when: `remedialResult=${REMEDIAL_DONE}` }),
      ],
    },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [
        sign('engineer', 'Work carried out and confirmed by', `I confirm that the work recorded above as done has been carried out, inspected and tested, and that the installation as altered complies with ${STANDARD} so far as that work goes. Where the work needs a certificate of its own, its number is given.`),
        sign('customer', 'Received by', 'I have received this confirmation. It is to be kept with the report it follows.'),
      ],
    },
    {
      kind: 'text',
      id: 'guidance',
      title: 'Guidance for recipients',
      body: [
        'Keep this confirmation with the report that it follows and with the certificates for the work. Together they show that what the report found has been put right.',
        'It is about the items listed on it. It is not a new inspection of the installation, and the next inspection is still due when the report says.',
        'In England, work that a report asks for in a rented home has to be done within 28 days of the inspection, or sooner where the report says so. The landlord then has to give this confirmation, with a copy of the report, to every tenant and to the local council within 28 days of the work being completed. Other parts of the United Kingdom have rules of their own.',
        'Anything shown here as still to be done has to be put right, or looked into, before the installation can be called satisfactory. Whatever is coded C1 is dangerous now, and should not be used until it has been put right.',
      ],
    },
  ],
}

export const DANGER: FormDef = {
  id: 'danger',
  title: 'Electrical Danger Notification',
  short: 'Danger notice',
  prefix: 'EDN',
  standard: 'Electricity at Work Regulations 1989 · BS 7671',
  category: 'Safety and site records',
  description: 'Written notice to the person responsible when a dangerous condition is found, recording what was done to make it safe.',
  aka: ['danger notice', 'dangerous condition notification', 'EDN', 'warning notice', 'unsafe', 'immediate danger', 'C1', 'made safe', 'disconnected', 'condemned'],
  sections: [
    {
      kind: 'fields',
      id: 'client',
      title: 'Notified to',
      note: 'If you are not the person responsible for the safety of the electrical installation or equipment concerned, pass this notice to whoever is, without delay.',
      loud: true,
      fields: clientBoxes('Client or person responsible'),
    },
    {
      kind: 'fields',
      id: 'installation',
      title: 'Address and specific location of the dangerous condition',
      fields: [
        a('siteAddress', 'Address', { need: 'must' }),
        t('dangerWhere', 'Specific location', 6, { ask: true, need: 'should', placeholder: 'e.g. Consumer unit in the hall cupboard' }),
        d('dangerDate', 'Date found', 3),
        t('dangerTime', 'Time found', 3),
      ],
    },
    {
      kind: 'fields',
      id: 'danger',
      title: 'Details of the dangerous condition',
      note: 'An electrical condition was found at this address which, in the opinion of the competent person who signs this notice, is a real and immediate danger to persons, property or livestock or, where it is classed C2, could become one. Whoever is responsible for the safety of the electrical installation or equipment has a duty to see that the danger is removed without delay. The person who signs this notice can give further advice.',
      fields: [
        a('dangerWhat', 'Dangerous condition', { ask: true, need: 'must', placeholder: 'e.g. Front of the consumer unit missing, with live parts that can be touched' }),
        t('circuitRef', 'Circuit or equipment affected', 6),
        sel('dangerCode', 'Classification', ['C1 — Danger present, risk of injury', 'C2 — Potentially dangerous'], 6, { need: 'should' }),
      ],
    },
    {
      kind: 'checklist',
      id: 'risks',
      title: 'Risk of injury or loss from',
      outcomes: ['✓'],
      pick: true,
      cols: 2,
      items: bare(['Electric shock'], ['Fire'], ['Burns from the passage of electric current'], ['Burns from hot surfaces'], ['Arcing or burning, excessive pressure and/or toxic gases'], ['Explosion'], ['Mechanical movement of electrically-actuated equipment'], ['Power supply interruptions and/or loss of safety services']),
    },
    {
      kind: 'fields',
      id: 'action',
      title: 'Immediate action taken',
      fields: [
        a('dangerAction', 'What was done to remove the danger', { ask: true, need: 'should', placeholder: 'e.g. Circuit isolated and locked off at the consumer unit; warning label fitted' }),
        yn('dangerLive', 'Has the affected part been left isolated?', 12, ['Yes', 'No'], { ask: true, need: 'should' }),
        a('dangerWhyOn', 'Why it was not left isolated, and who decided that', { ask: true, need: 'should', when: 'dangerLive=No' }),
      ],
    },
    {
      kind: 'fields',
      id: 'further',
      title: 'Further urgent action recommended',
      fields: [
        a('dangerNext', 'What has to be done, and how soon', { ask: true, need: 'should' }),
        t('dangerTold', 'Others who have been told of it, how and when', 12, { quiet: true, placeholder: 'e.g. The letting agent, by phone at 14:20' }),
      ],
    },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Issue and receipt',
      roles: [
        sign('engineer', 'Issued by', 'I found the dangerous condition described above and took the action recorded. I am giving this notice so that whoever is responsible for the installation or equipment can have the danger removed.'),
        sign('customer', 'Received by', 'I acknowledge receipt of this dangerous condition notification, and that I have been told of the danger and of what is recommended. If I am the person responsible and have not allowed the danger to be removed, that was my decision.'),
      ],
    },
    {
      kind: 'text',
      id: 'guidance',
      title: 'What to do now',
      body: [
        'Do not use the installation or equipment described in this notice, do not switch it back on, and do not take off any lock or label fitted to it, until it has been put right by a skilled person or persons competent in such work and you have been told that it is safe. Keep everybody away from it until then.',
        'At a place of work, the Health and Safety at Work etc. Act 1974 and the Electricity at Work Regulations 1989 (and the laws in Northern Ireland that match them) put duties on employers, on the self-employed and on whoever has control of the premises. Electrical systems have to be maintained so as to prevent danger, so far as is reasonably practicable, and to leave a danger that you have been told of can be an offence.',
        'In a home that is let, the landlord has to keep the electrical installation safe and in repair, and should have this put right at once. A tenant or an agent who is given this notice should pass it to the landlord straight away. In your own home it is for you to have it put right and, until it has been, to warn everybody who lives, visits or works there.',
        'Where the danger is in equipment of the electricity network operator, such as the service cable or the main fuse, ring 105 (free) in England, Scotland or Wales, or NIE Networks in Northern Ireland. Where there is a fire, or somebody is hurt, ring 999 first.',
        'When it has been put right, ask for the certificate for the work and keep it with this notice.',
      ],
    },
  ],
}

export const ISOLATION: FormDef = {
  id: 'isolation',
  title: 'Safe Isolation Record',
  short: 'Safe isolation',
  prefix: 'ISO',
  standard: 'Electricity at Work Regulations 1989 · HSE GS38',
  category: 'Safety and site records',
  description: 'Step-by-step record that a circuit or item of equipment was isolated, locked off and proved dead before work began.',
  aka: ['electrical isolation certificate', 'isolation certificate', 'lock off', 'lockout', 'LOTO', 'tag out', 'prove dead', 'GS38', 'permit to work'],
  sections: [
    // whoever fills this in is standing at the board: whose it is will do
    { kind: 'fields', id: 'client', title: 'Details of the client', fields: clientBoxes('Client', false) },
    {
      kind: 'fields',
      id: 'what',
      title: 'What is isolated',
      fields: [
        a('siteAddress', 'Installation address', { need: 'must' }),
        t('circuitRef', 'Circuit or equipment isolated', 6, { ask: true, need: 'must' }),
        t('equipmentWhere', 'Location of the circuit or equipment', 6, { need: 'should' }),
        t('dbRef', 'Point of isolation (board and device)', 6, { need: 'should' }),
        t('isoWhere', 'Location of the point of isolation', 6),
        a('extent', 'Work to be carried out', { ask: true }),
      ],
    },
    {
      // apart from what it is: what was locked off today says nothing about the next one of the same circuit
      kind: 'fields',
      id: 'isolated',
      title: 'Details of the isolation',
      fields: [
        d('isoDate', 'Date of isolation', 3),
        t('isoTime', 'Time of isolation', 3, { need: 'should' }),
        t('isoLock', 'Lock or tag number', 3),
        t('isoKey', 'Key held by', 3),
        any('isoHow', 'How it was isolated', ['Fuses removed', 'Isolator in the OFF position', 'Circuit-breaker (MCB) in the OFF position', 'Safety locks fitted', 'Tags fitted', 'Conductors disconnected', 'Other'], 8, { need: 'should' }),
        t('isoHowOther', 'Other way of isolating it', 4, { quiet: true, when: 'isoHow=Other' }),
        t('isoLocksAt', 'Safety locks have been fitted at', 6),
        t('isoNoticesAt', 'Caution notices posted at', 6),
        a('isoOther', 'Other supplies or stored energy, and how each was made dead', { w: 6, need: 'should', placeholder: 'e.g. Solar panels: inverter isolated on both sides. No battery, generator or UPS' }),
        a('isoComments', 'Comments on the isolation', { w: 3, usual: 'None' }),
        t('isoHandedTo', 'Handed over for the work to', 3, { quiet: true, placeholder: 'e.g. The boiler engineer, by name' }),
      ],
    },
    { kind: 'checklist', id: 'steps', title: 'Procedure', outcomes: PASS_FAIL, items: items('', ['Permission obtained and those affected told', 'Circuit or equipment correctly identified', 'Isolated at the point of isolation', 'Isolating device secured in the OFF position with a unique lock', 'Caution notice fitted at the point of isolation', 'Approved voltage indicator (GS38) checked on a proving unit or known live source', 'Proved dead: line to neutral, line to earth, neutral to earth (and between all lines on three-phase)', 'Voltage indicator re-checked on the proving unit', 'Adjacent live parts screened or isolated']) },
    { kind: 'fields', id: 'instruments', title: 'Voltage indicator and proving unit', note: 'State make, and serial and/or asset numbers.', fields: [t('instVoltage', 'Voltage indicator', 6), t('instProving', 'Proving unit', 6)] },
    { kind: 'fields', id: 'restore', title: 'Restoration', fields: [t('isoRestoredTime', 'Time re-energised', 4), yn('isoTested', 'Work complete, tested and safe to energise', 4, ['Yes', 'No']), a('isoNotes', 'Notes')] },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration of handover for service, and restoration',
      roles: [
        sign('engineer', 'Isolated and proved dead by', 'I confirm that the circuit or equipment described was isolated, secured and proved dead by me as recorded, that I am electrically authorised and competent to do so, and that it is handed over for the work to be carried out.'),
        sign('restored', 'Re-energised by', 'I confirm that work is complete, all persons are clear and the supply has been restored.', { must: 'isoRestoredTime' }),
      ],
    },
    {
      kind: 'text',
      id: 'guidance',
      title: 'Guidance for recipients',
      body: [
        'Once the handover has been signed, the circuit or equipment described on this record has been disconnected from every source of electrical energy, secured so that it cannot be switched back on by mistake, and proved dead. That is so of what is described and of nothing else: everything else has to be taken to be live. Anything that can store a charge, such as a capacitor, a battery or a high-voltage cable, should have been safely discharged or made safe as well.',
        'Each switch or circuit-breaker should be locked in the OFF position with a lock that has a key or a combination of its own, the key should be kept by the person named, and there should be a notice at every place of disconnection. Nobody else may take off a lock or a notice, or switch anything back on. Regulation 13 of the Electricity at Work Regulations 1989 asks for adequate precautions, so that what has been made dead for work cannot become live again while the work is going on.',
        'Whoever is going to work on it should prove it dead again, at the place of the work, before they start.',
        'Keep this record where the work is being done, and show it to everybody who works on the installation. If you ordered the work but are not in charge of the installation, pass it at once to whoever is. Keep it afterwards with the other records of the installation.',
        'Once the restoration has been signed, the supply is back on and nothing on this record may be relied on any longer.',
      ],
    },
  ],
}

export const RISK: FormDef = {
  id: 'risk',
  title: 'Point-of-Work Risk Assessment',
  short: 'Risk assessment',
  prefix: 'RA',
  standard: 'Management of Health and Safety at Work Regulations 1999',
  category: 'Safety and site records',
  description: 'Quick dynamic risk assessment before starting electrical work on site.',
  aka: ['dynamic risk assessment', 'POWRA', 'RAMS', 'method statement', 'site safety', 'hazards'],
  sections: [
    {
      kind: 'fields',
      id: 'job',
      title: 'Job',
      fields: [
        a('siteAddress', 'Site', { need: 'must' }),
        a('extent', 'Work to be carried out', { ask: true }),
        d('raDate', 'Date', 3),
        // whoever signs for it is who assessed it: this is there only on one from before that has the name here
        t('raBy', 'Assessed by', 3, { when: 'raBy' }),
        any('raWho', 'Who could be harmed', ['Those doing the work', 'Other trades', 'Occupants', 'Children or vulnerable people', 'Visitors and the public'], 6, { need: 'should' }),
        t('raOthers', 'Others working under this assessment', 3, { quiet: true }),
      ],
    },
    { kind: 'checklist', id: 'hazards', title: 'Hazards considered and controlled', note: 'A cross means that the hazard is not controlled yet. Do not start until it is, and stop and assess it again if anything changes.', outcomes: ['✓', '✗', 'N/A'], cols: 2, items: items('', ['Safe isolation possible and planned; no live working', 'Asbestos: survey or register checked before disturbing the fabric', 'Work at height: suitable access equipment, inspected', 'Hidden services: cables and pipes located before drilling or cutting', 'Dust, noise and manual handling controlled', 'Occupants, children, pets and the public kept clear of the work area', 'Lone working arrangements and emergency contact in place', 'First aid kit and fire extinguisher available', 'Tools and test equipment inspected, in calibration and suitable', 'Loft, floor void or confined space hazards assessed', 'Weather and outdoor conditions suitable']) },
    {
      kind: 'fields',
      id: 'controls',
      title: 'Additional controls',
      fields: [
        any('raPpe', 'Protective equipment to be used', ['Safety footwear', 'Eye protection', 'Gloves', 'Insulating gloves', 'Dust mask', 'Hearing protection', 'Head protection', 'High-visibility clothing'], 6),
        yn('raLive', 'Work on or near live conductors, other than testing', 6, ['Yes', 'No'], { ask: true, need: 'should', fact: true }),
        a('raLiveWhy', 'Why it cannot be made dead, and the precautions taken', { ask: true, need: 'should', when: 'raLive=Yes', hint: 'Regulation 14 of the Electricity at Work Regulations 1989 allows it only where it is unreasonable for it to be dead, reasonable for you to work on it live, and suitable precautions are taken.' }),
        a('raControls', 'Other hazards and the control measures in place'),
        sel('raResidual', 'Residual risk', ['Low — proceed', 'Medium — proceed with care', 'High — do not proceed'], 4, { need: 'should' }),
        t('raContact', 'Emergency contact', 4, { quiet: true }),
        t('raHospital', 'Nearest emergency department', 4, { quiet: true }),
        a('raChanges', 'What changed while the work was going on, and what was done about it', { quiet: true }),
      ],
    },
    { kind: 'signatures', id: 'sign', title: 'Sign-off', roles: [sign('engineer', 'Assessed by', 'I have assessed the risks of this work and the controls recorded are in place.')] },
  ],
}

export const HANDOVER: FormDef = {
  id: 'handover',
  title: 'Job Completion and Handover Record',
  short: 'Job sheet',
  prefix: 'JOB',
  standard: 'Site record',
  category: 'Safety and site records',
  description: 'Work done, materials used, time on site and customer sign-off.',
  aka: ['job sheet', 'worksheet', 'day sheet', 'daywork', 'timesheet', 'completion', 'sign-off', 'customer signature'],
  sections: [
    { kind: 'fields', id: 'client', title: 'Customer', fields: [...clientBoxes('Customer'), a('siteAddress', 'Site address', { need: 'must' })] },
    {
      kind: 'fields',
      id: 'work',
      title: 'Work',
      fields: [
        d('jobDate', 'Date', 3),
        t('jobArrive', 'Arrived', 2),
        t('jobLeave', 'Left', 2),
        t('jobRef', 'Job reference', 2, { quiet: true }),
        yn('jobDone', 'The work is', 3, ['Finished', 'To be continued'], { need: 'should' }),
        a('extent', 'Work carried out', { ask: true }),
        a('jobRest', 'What is still to be done', { ask: true, need: 'should', when: 'jobDone=To be continued' }),
        a('jobExtra', 'Work asked for on top of what was agreed, and who asked for it', { quiet: true }),
        a('jobFurther', 'Further work recommended'),
        t('jobHours', 'Time on site, everybody together', 6, { unit: 'hours', quiet: true }),
        t('jobCerts', 'Certificate number(s) for this work', 6, { quiet: true }),
        a('jobComments', 'Customer’s comments', { quiet: true }),
      ],
    },
    { kind: 'table', id: 'materials', title: 'Materials', columns: [{ id: 'item', label: 'Item', w: 14 }, { id: 'qty', label: 'Qty', w: 3 }, { id: 'notes', label: 'Notes', w: 8 }], addLabel: 'Add item', none: 'None listed.' },
    { kind: 'checklist', id: 'handover', title: 'Handover', outcomes: ['✓', 'N/A'], cols: 2, items: items('', ['Work area left clean and tidy', 'Operation of new equipment demonstrated', 'Certificates and manufacturer’s instructions provided', 'Circuit chart at the consumer unit updated', 'Customer advised of any limitations or further work']) },
    { kind: 'signatures', id: 'sign', title: 'Sign-off', roles: [sign('engineer', 'Engineer', 'I confirm that the work described above has been carried out.'), sign('customer', 'Customer', 'I confirm that the work described above has been carried out to my satisfaction.')] },
  ],
}

/** The earth electrode of a charge point is there for a TT supply, or where it has an earth of its own. */
const EV_ROD = 'Separate earth electrode (TT island)'
const EV_TN = 'Not applicable (TN-S or TT)'

export const EV: FormDef = {
  id: 'ev',
  title: 'Electric Vehicle Charging Equipment — Installation Checklist and Record',
  short: 'EV charge point',
  prefix: 'EV',
  standard: 'BS 7671 Section 722 · IET Code of Practice',
  category: 'EV, solar and storage',
  description: 'Charge point details, earthing and open-PEN arrangements, RCD and load management checks. Issue with the EIC for the circuit.',
  aka: ['EV charger', 'car charger', 'wallbox', 'electric car', 'electric vehicle', 'EVSE', 'home charger', 'charging point', 'Section 722'],
  sections: [
    { kind: 'fields', id: 'client', title: 'Client and location', fields: [...clientBoxes(), a('siteAddress', 'Installation address', { need: 'must' }), t('evLocation', 'Location of charge point', 12)] },
    {
      kind: 'fields',
      id: 'charger',
      title: 'Charging equipment',
      fields: [
        t('evMake', 'Make', 4),
        t('evModel', 'Model', 4),
        t('evSerial', 'Serial number', 4),
        sel('evRating', 'Rating', ['3.6 kW (16 A)', '7.4 kW (32 A)', '11 kW (3-phase 16 A)', '22 kW (3-phase 32 A)', 'Other'], 4),
        sel('evMode', 'Charging mode', ['Mode 3 — tethered', 'Mode 3 — socket-outlet', 'Mode 2', 'Mode 4 (DC)'], 4),
        t('evCount', 'Number of charging points', 4, { usual: '1' }),
        t('evRatingOther', 'Other rating: what it is', 12, { quiet: true, when: 'evRating=Other' }),
        yn('evSmart', 'Smart charging functionality set up and explained', 6),
        yn('evSmartRegs', 'Statement of compliance (Smart Charge Points Regulations 2021)', 6),
      ],
    },
    {
      kind: 'fields',
      id: 'supply',
      title: 'Supply and network operator',
      fields: [
        sel('earthing', 'Supply earthing arrangement', EARTHING, 4),
        yn('evPhases', 'Supply phases', 4, ['Single-phase', 'Three-phase']),
        yn('evLooped', 'Supply looped with another property', 4, ['Yes', 'No', 'Not known'], { fact: true }),
        ...SUPPLY_FUSE,
        t('maxDemand', 'Assessed maximum demand including the charge point', 6, { unit: 'A', need: 'should' }),
        yn('evLoad', 'Load curtailment / load management fitted', 6),
        t('evLoadHow', 'Load management: what it measures, and what it is set to', 12, { placeholder: 'e.g. Clamp on the meter tails, set to 60 A', when: 'evLoad=Yes' }),
        yn('evDno', 'Distribution network operator notified / approval obtained', 6, undefined, { need: 'should', hint: 'Most ask to be told within 28 days of it being put in, where the whole property needs no more than 60 A and the supply is not looped. Otherwise they have to approve it first.' }),
        d('evDnoDate', 'Date notified / approved', 3, { when: 'evDno=Yes' }),
        t('evDnoRef', 'Network operator’s reference', 3, { when: 'evDno=Yes' }),
        ...OPERATOR,
      ],
    },
    {
      kind: 'fields',
      id: 'protection',
      title: 'Circuit and protection',
      fields: [
        t('circuitRef', 'Supplying circuit', 6),
        t('devRating', 'Protective device', 3),
        t('liveCsa', 'Cable', 3),
        sel('evRcd', 'RCD protection', ['Type A 30 mA with 6 mA DC detection (RDC-DD) in the charge point', 'Type B 30 mA', 'Type F 30 mA with RDC-DD', 'Other'], 12, { need: 'should' }),
        t('evRcdOther', 'Other RCD protection: what it is', 12, { quiet: true, when: 'evRcd=Other' }),
        sel('evPen', 'Protection against an open-circuit PEN conductor', [EV_TN, 'Device built into the charge point (722.411.4.1 (iv))', 'Separate open-PEN detection device', EV_ROD, 'Three-phase balanced arrangement'], 12, { need: 'should' }),
        t('electrodeRa', 'Earth electrode resistance (where installed)', 6, { unit: 'Ω', when: `evPen=${EV_TN}|${EV_ROD}` }),
        t('evCert', 'Certificate number for the circuit', 6),
      ],
    },
    {
      kind: 'checklist',
      id: 'checks',
      title: 'Inspection and commissioning',
      outcomes: PASS_FAIL,
      items: items('', [['Dedicated final circuit for each charging point', '722.311'], ['Charge point location suitable; protected against impact; IP rating adequate', '722.512.2'], ['Simultaneous contact with other earthing systems assessed for outdoor charging', '722.411.4.1'], ['Adequacy of the existing supply and earthing confirmed', '132.16'], ['RCD type correct for the charge point; DC fault protection provided', '722.531.3'], ['Isolation and switching provided', '722.537'], 'Functional test with a vehicle or test adaptor satisfactory', 'RCD and (where fitted) open-PEN device tested', 'Labels fitted; user instructed; manufacturer’s documents handed over', 'Electrical Installation Certificate issued for the circuit']),
    },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [
        sign('installer', 'Installer', 'I certify that the electric vehicle charging equipment described above has been installed and commissioned in accordance with BS 7671 Section 722, the IET Code of Practice for Electric Vehicle Charging Equipment Installation and the manufacturer’s instructions.'),
        sign('customer', 'Received by', 'The charge point has been shown to me working, and I have been given this record and the manufacturer’s instructions for it.'),
      ],
    },
    {
      kind: 'text',
      id: 'guidance',
      title: 'Guidance for recipients',
      body: [
        'Use the charge point as the manufacturer’s instructions say. Do not use it through an extension lead or an adaptor, keep the cable where nobody can trip over it or drive over it, and put it away when it is not in use.',
        'If the charge point, its cable or its connector is damaged, or its circuit-breaker or RCD goes off again after it has been switched back on, stop using it, switch it off and have it looked at by a skilled person.',
        LOOK_AFTER[0],
        'A smart charge point comes set to charge outside the busiest hours, and may wait a few minutes before it starts. Both can be changed in its settings.',
        'The electricity network operator has to know of every charge point. They have to be told again if it is changed for a more powerful one, or if another charge point, a heat pump, solar panels or a battery is added.',
        'Keep this record with the Electrical Installation Certificate for the circuit, show both to anybody who works on the installation, and leave them for the next owner if you move.',
      ],
    },
  ],
}
