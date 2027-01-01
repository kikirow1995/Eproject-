// What the forms are made of: the short ways of writing a box down, and the parts that more than one form has. The forms
// themselves are in formsCircuits, formsMinor, formsPat, formsFire, formsHome, formsEmergency, formsSolar and formsSheets, and
// forms.ts has the list of them all.

import type { CheckItem, FieldDef, SectionDef, SignRole } from './schema'

type W = FieldDef['w']
type More = Partial<FieldDef>
export const t = (id: string, label: string, w?: W, x: More = {}): FieldDef => ({ id, label, type: 'text', w, ...x })
export const a = (id: string, label: string, x: More = {}): FieldDef => ({ id, label, type: 'area', w: 12, ...x })
export const d = (id: string, label: string, w: W = 3, x: More = {}): FieldDef => ({ id, label, type: 'date', w, ...x })
export const sel = (id: string, label: string, options: string[], w: W = 4, x: More = {}): FieldDef => ({ id, label, type: 'select', options, w, ...x })
export const yn = (id: string, label: string, w: W = 4, options = ['Yes', 'No', 'N/A'], x: More = {}): FieldDef => ({ id, label, type: 'choice', options, w, ...x })
export const ck = (id: string, label: string, w: W = 4, na?: boolean): FieldDef => ({ id, label, type: 'check', w, ...(na ? { na } : {}) })
/** Any number of these can be chosen. */
export const any = (id: string, label: string, options: string[], w: W = 6, x: More = {}): FieldDef => ({ id, label, type: 'choice', options, w, many: true, ...x })
export const items = (prefix: string, list: (string | [string, string])[]): CheckItem[] => list.map((x, i) => (typeof x === 'string' ? { no: `${prefix}${i + 1}`, text: x } : { no: `${prefix}${i + 1}`, text: x[0], ref: x[1] }))
/** An item, and a heading over some of them. */
export const it = (no: string, text: string, x: Partial<CheckItem> = {}): CheckItem => ({ no, text, ...x })
export const head = (no: string, text: string, x: Partial<CheckItem> = {}): CheckItem => ({ no, text, head: true, ...x })
export const sign = (id: string, label: string, declaration: string, x: Partial<SignRole> = {}): SignRole => ({ id, label, declaration, ...x })

export const EARTHING = ['TN-S', 'TN-C-S (PME)', 'TN-C-S (PNB)', 'TT', 'TN-C', 'IT']
export const LIVE = ['1-phase, 2-wire', '2-phase, 3-wire', '3-phase, 3-wire', '3-phase, 4-wire', 'Other']

/**
 * Who it is for, and how to get hold of them: the same four boxes on everything that goes to somebody. `who`: what they are to
 * this one. A certificate or a report names its client with an address, which is one press where it is the one the work was at:
 * `asked` is for the papers that nobody is to be kept waiting for on that account.
 */
export const clientBoxes = (who = 'Client', asked = who === 'Client'): FieldDef[] => [t('clientName', who, 6), t('clientPhone', 'Telephone', 3), t('clientEmail', 'Email', 3), a('clientAddress', `${who === 'Client' || who === 'Customer' ? who : 'Their'} address`, asked ? { need: 'should' } : {})]
export const CLIENT: SectionDef = { kind: 'fields', id: 'client', title: 'Details of the client', fields: clientBoxes() }

export const SUPPLY: SectionDef = {
  kind: 'fields',
  id: 'supply',
  title: 'Supply characteristics and earthing arrangements',
  fields: [
    sel('earthing', 'Earthing arrangement', EARTHING),
    sel('acdc', 'Nature of supply', ['AC', 'DC'], 2, { usual: 'AC' }),
    sel('liveConductors', 'Number and type of live conductors', LIVE, 4, { when: 'acdc!=DC' }),
    sel('dcWires', 'Number of live conductors (DC)', ['2-wire', '3-wire'], 4, { when: 'acdc=DC' }),
    t('supplies', 'Number of supplies', 2, { usual: '1' }),
    t('liveOther', 'Other live conductors: what they are', 12, { quiet: true, when: 'liveConductors=Other' }),
    // a single-phase supply has no second line for it to be between
    t('u', 'Nominal voltage U', 3, { unit: 'V', hint: 'Three-phase: 400, from line to line. Single-phase: 230.' }),
    t('u0', 'Nominal voltage U0 (line to earth)', 3, { unit: 'V', usual: '230' }),
    t('freq', 'Nominal frequency', 3, { unit: 'Hz', usual: '50', when: 'acdc!=DC' }),
    t('ipf', 'Prospective fault current Ipf', 3, { unit: 'kA' }),
    t('ze', 'External earth fault loop impedance Ze', 3, { unit: 'Ω' }),
    sel('zeHow', 'Ze and Ipf obtained by', ['Measurement', 'Enquiry', 'Calculation'], 3),
    yn('polaritySupply', 'Confirmation of supply polarity', 3, ['Yes', 'No']),
    yn('otherSources', 'Other sources of supply (as detailed on attached schedule)', 3, ['Yes', 'No'], { fact: true }),
    t('supplyBs', 'Supply protective device BS (EN)', 3),
    t('supplyType', 'Supply protective device: type', 3),
    t('supplyRating', 'Supply protective device: rated current', 3, { unit: 'A' }),
    t('supplyKa', 'Supply protective device: breaking capacity', 3, { unit: 'kA', hint: 'On the fuse or the cut-out. LIM where it cannot be seen.' }),
  ],
}

export const BOTH_EARTHS = "Distributor's facility and installation earth electrode"
/** What there is to say of an earth electrode, and of a main switch that is an RCD, is asked for until it is known that there is none. */
const [IF_ROD, IF_RCD] = ["meansEarthing!=Distributor's facility", 'mainRcdType!=N/A']
export const PARTICULARS: SectionDef = {
  kind: 'fields',
  id: 'particulars',
  title: 'Particulars of the installation',
  fields: [
    sel('meansEarthing', 'Means of earthing', ["Distributor's facility", 'Installation earth electrode', BOTH_EARTHS], 4),
    t('electrodeType', 'Earth electrode type (rod, tape etc.)', 4, { when: IF_ROD }),
    t('electrodeLocation', 'Electrode location', 4, { when: IF_ROD }),
    t('electrodeRa', 'Electrode resistance to earth', 3, { unit: 'Ω', when: IF_ROD }),
    t('electrodeMethod', 'Electrode: method of measurement', 3, { placeholder: 'Electrode tester or loop tester', when: IF_ROD }),
    t('maxDemand', 'Maximum demand (load)', 3, { unit: 'A', hint: 'In amps. Where it is in kVA, write kVA after the figure.' }),
    t('maxDemandBasis', 'Demand given as', 3, { quiet: true, placeholder: 'e.g. A per phase, after diversity' }),
    sel('earthMaterial', 'Earthing conductor material', ['Copper', 'Aluminium', 'Steel'], 4, { usual: 'Copper' }),
    t('earthCsa', 'Earthing conductor csa', 4, { unit: 'mm²' }),
    yn('earthVerified', 'Earthing conductor connection/continuity verified', 4, ['Yes', 'No']),
    sel('bondMaterial', 'Main protective bonding material', ['Copper', 'Aluminium', 'Steel', 'N/A'], 4, { usual: 'Copper' }),
    t('bondCsa', 'Main protective bonding csa', 4, { unit: 'mm²' }),
    yn('bondVerified', 'Bonding connection/continuity verified', 4),
    ck('bondWater', 'Bonded: water installation pipes', 3, true),
    ck('bondGas', 'Bonded: gas installation pipes', 3, true),
    ck('bondOil', 'Bonded: oil installation pipes', 3, true),
    ck('bondSteel', 'Bonded: structural steel', 3, true),
    ck('bondLightning', 'Bonded: lightning protection', 3, true),
    t('bondOther', 'Bonded: other (specify)', 8),
    t('mainLocation', 'Main switch / switch-fuse / circuit-breaker / RCD — location', 6),
    t('mainBs', 'Main switch BS (EN)', 3),
    sel('mainPoles', 'Main switch: number of poles', ['1', '2', '3', '4'], 3),
    t('mainRating', 'Main switch: current rating', 2, { unit: 'A' }),
    t('mainVoltage', 'Main switch: voltage rating', 2, { unit: 'V' }),
    t('mainFuse', 'Fuse / device rating or setting', 3, { unit: 'A', hint: 'N/A for a plain switch' }),
    t('mainType', 'If overcurrent device: type', 3, { when: 'mainFuse!=N/A' }),
    t('mainKa', 'Device breaking capacity', 2, { unit: 'kA', when: 'mainFuse!=N/A' }),
    // it is not put in as N/A for anybody: one at the head of a TT supply has readings of its own that would never be asked for
    sel('mainRcdType', 'If RCD main switch: RCD type', ['AC', 'A', 'F', 'B', 'N/A'], 3),
    t('mainIdn', 'RCD: rated residual operating current IΔn', 3, { unit: 'mA', when: IF_RCD }),
    t('mainDelay', 'RCD: rated time delay', 2, { unit: 'ms', when: IF_RCD }),
    t('mainTime', 'RCD: measured operating time', 2, { unit: 'ms', when: IF_RCD }),
    t('mainRcdKa', 'RCD: breaking capacity', 2, { unit: 'kA', when: IF_RCD }),
  ],
}

export const INSTRUMENTS: SectionDef = {
  kind: 'fields',
  id: 'instruments',
  title: 'Test instruments used',
  note: 'State serial and/or asset numbers.',
  fields: [t('instMft', 'Multifunction tester', 4), t('instContinuity', 'Continuity', 4), t('instInsulation', 'Insulation resistance', 4), t('instLoop', 'Earth fault loop impedance', 4), t('instRcd', 'RCD', 4), t('instElectrode', 'Earth electrode resistance', 4)],
}

export const SCHED_TESTS = t('schedTests', 'Schedules of test results attached (number)', 3, { auto: true })

export const BOARDS: SectionDef = {
  kind: 'boards',
  id: 'boards',
  title: 'Schedule of circuit details and test results',
  screenNote: 'One schedule for each consumer unit or distribution board. Bring the circuits and your recorded readings straight in from the build, or add the usual circuits, then adjust anything by hand.',
}

/** What the person who has the installation is told to do with it, on both of the forms that go with one. */
export const LOOK_AFTER = [
  'Where the installation includes a residual current device (RCD), it should be tested six-monthly by pressing the button marked ‘T’ or ‘Test’. The device should switch off the supply and should then be switched on to restore the supply. If the device does not switch off the supply when the button is pressed, seek expert advice. For safety reasons it is important that this instruction is followed.',
  'Where the installation includes an arc fault detection device (AFDD) with a manual test facility, it should be tested six-monthly by pressing the test button. Where an AFDD has both a test button and an automatic test function, follow the manufacturer’s instructions for the test button.',
  'Where the installation includes a surge protective device (SPD), the status indicator should be checked to confirm that it is in operational condition in accordance with the manufacturer’s information. If the indication shows that the device is not operational, seek expert advice. For safety reasons it is important that this instruction is followed.',
  'Where the installation includes alternative or additional sources of supply, warning notices should be found at the origin or meter position or, if remote from the origin, at the consumer unit or distribution board, and at all points of isolation of all sources of supply.',
]

/** Who the network operator is, and what they know the supply by: it is asked for with every notice to them. */
export const OPERATOR: FieldDef[] = [t('dno', 'Distribution network operator', 6, { quiet: true }), t('mpan', 'Supply number (MPAN)', 6, { quiet: true })]

// ───────── Parts that the forms for fire alarms, emergency lighting, solar and the rest share ─────────

/** Where it is, and how much of it the certificate is for. */
export const place = (title: string, extent: string, ...more: FieldDef[]): SectionDef => ({ kind: 'fields', id: 'installation', title, fields: [a('siteAddress', 'Installation address', { need: 'must' }), a('extent', extent, { ask: true, need: 'must' }), ...more] })
/** What the work was. */
export const WORK_IS = any('workIs', 'The installation is', ['New', 'An addition', 'An alteration'], 6, { ask: true })
/** Drawings, specifications, reports and certificates that it goes with. */
export const RELATED = a('related', 'Related reference documents', { usual: 'None' })
/** What was not done as the standard has it, and which of those who sign it is for. */
export const deviations = (title: string, note?: string): SectionDef => ({
  kind: 'table',
  id: 'deviations',
  title,
  ...(note ? { note } : {}),
  columns: [{ id: 'decl', label: 'Declaration', w: 5, type: 'select', options: ['Design', 'Installation', 'Verification'] }, { id: 'clause', label: 'Clause number', w: 5 }, { id: 'detail', label: 'Details of the deviation', w: 20 }],
  addLabel: 'Add a deviation',
  none: 'None.',
})
/** How long until the next one, in words, and the day that comes to: either will do, and the day is worked out from the other where it is not given. */
export const nextOne = (label: string, usual: string, by = 'Which is by'): FieldDef[] => [t('nextInterval', label, 8, { usual, placeholder: `e.g. ${usual}`, need: 'should' }), d('nextVisit', by, 4)]
