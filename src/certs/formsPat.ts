// Portable appliance testing: what was inspected and tested, item by item, what the readings were held against and how each
// item came out. It follows the IET Code of Practice, whose own model forms are registers and records, and no certificate.

import { a, any, CLIENT, d, sel, sign, t } from './formKit'
import type { ColumnDef, FormDef } from './schema'

const CODE = 'IET Code of Practice for In-Service Inspection and Testing of Electrical Equipment, 5th Edition'

/**
 * One line for each item. The ids are the ones its record on the register goes by, so what is typed here can go back there. The
 * headings of the narrow ones stand on end: that way all of them go on one page on its side, in letters that can be read.
 */
const ITEM: ColumnDef[] = [
  { id: 'tag', label: 'Item ID', w: 13 },
  { id: 'desc', label: 'Description', w: 24, need: 'should' },
  { id: 'make', label: 'Make', w: 14 },
  { id: 'model', label: 'Model', w: 15 },
  { id: 'serial', label: 'Serial number', w: 15 },
  { id: 'location', label: 'Location', w: 23, ask: true },
  { id: 'sort', label: 'Kind', w: 12, type: 'select', options: ['', 'Hand-held', 'Portable', 'Movable', 'Stationary', 'Fixed', 'IT', 'Lead'] },
  { id: 'cls', label: 'Class', w: 7, type: 'select', options: ['', 'I', 'II', 'II FE', 'III'], upright: true, ask: true },
]
const LEAD: ColumnDef[] = [
  { id: 'lead', label: 'Length and size (m×mm²)', short: 'Lead (m×mm²)', w: 14 },
  { id: 'fuseNeeded', label: 'Fuse needed (A)', w: 5.5, type: 'select', options: ['', '3', '5', '10', '13', 'N/A'], upright: true },
  { id: 'fuse', label: 'Fuse fitted (A)', w: 5.5, upright: true },
]
const TESTS: ColumnDef[] = [
  { id: 'visual', label: 'Visual inspection', short: 'Visual', w: 5.5, type: 'tick', upright: true },
  { id: 'polarity', label: 'Polarity', w: 5.5, type: 'tick', upright: true },
  { id: 'earth', label: 'Earth continuity (Ω)', short: 'Earth (Ω)', w: 8, upright: true, ask: true, options: ['N/A'] },
  { id: 'irV', label: 'Insulation test voltage (V)', short: 'Test volts', w: 7, type: 'select', options: ['', '250', '500'], upright: true },
  // what testers of appliances show for more than they can read
  { id: 'ir', label: 'Insulation resistance (MΩ)', short: 'IR (MΩ)', w: 9, upright: true, ask: true, options: ['>299', '>19.99', 'N/A'] },
  { id: 'leak', label: 'Protective conductor or touch current (mA)', short: 'Leakage (mA)', w: 8, upright: true },
  // only a lead or an adaptor with an RCD in it has one, and the list is no wider for all the others
  { id: 'rcdMs', label: 'RCD trip time (ms)', short: 'RCD (ms)', w: 6, upright: true, quiet: true, key: 'RCD trip time: at the current that the RCD is rated at, 300 ms at most, or 200 ms for one made to BS 7071.' },
  { id: 'works', label: 'Functional check', short: 'Works', w: 5.5, type: 'tick', upright: true },
]
const OUTCOME: ColumnDef[] = [
  { id: 'result', label: 'Result', w: 10, type: 'select', options: ['Pass', 'Fail', 'Not tested'], need: 'should' },
  { id: 'action', label: 'Action taken, or why not tested', short: 'Action, or why not', w: 17, type: 'select', options: ['', 'Repaired and passed', 'Fuse changed', 'Plug changed', 'Lead changed', 'Taken out of use', 'Sent for repair', 'Replaced', 'Scrapped', 'Client told', 'Not found', 'In use', 'No access'] },
  { id: 'date', label: 'Date tested', short: 'Tested', w: 13, type: 'date' },
  { id: 'next', label: 'Next test', w: 13, type: 'date' },
  { id: 'label', label: 'Label number', w: 10.5 },
  { id: 'notes', label: 'Notes', w: 15 },
]

export const PAT: FormDef = {
  id: 'pat',
  title: 'PAT Testing Certificate — In-Service Inspection and Testing of Electrical Equipment',
  short: 'PAT testing',
  prefix: 'PAT',
  standard: CODE,
  category: 'Appliances',
  description: 'Appliances, leads and other equipment inspected and tested one by one, with the readings, what failed and when it is all due again.',
  aka: ['PAT certificate', 'PAT register', 'PAT test report', 'portable appliance testing', 'appliance test', 'in-service inspection and testing', 'equipment register'],
  sections: [
    CLIENT,
    {
      kind: 'fields',
      id: 'installation',
      title: 'What was tested, and where',
      fields: [
        a('siteAddress', 'Site address', { w: 8, need: 'must' }),
        sel('usedIn', 'Where the equipment is used', ['Office', 'Shop', 'Hotel or guest house', 'Kitchen or catering', 'School or college', 'Health or care', 'Public building', 'Workshop or factory', 'Construction site', 'Rented home', 'Home', 'Several of these', 'Other'], 4),
        t('usedInOther', 'Other kind of place: what it is', 12, { quiet: true, when: 'usedIn=Other' }),
        d('visitDate', 'Date of testing', 4, { need: 'should' }),
        a('extent', 'Equipment covered by this certificate', { w: 8, need: 'must', usual: 'All the electrical equipment made available on the day' }),
      ],
    },
    {
      kind: 'fields',
      id: 'instruments',
      title: 'Test instrument',
      fields: [
        t('instMake', 'Make and model', 4),
        t('instMft', 'Serial number', 4),
        d('instCal', 'Last calibrated or checked', 4),
        sel('instEarth', 'Earth continuity tested at', ['20 to 200 mA', '10 A', '25 A'], 6, { quiet: true }),
        sel('instIr', 'Insulation tested at, unless the list says otherwise', ['500 V DC', '250 V DC'], 6, { quiet: true }),
      ],
    },
    {
      kind: 'table',
      id: 'items',
      title: 'Equipment inspected and tested',
      key: 'Class: I earthed · II double insulated · II FE double insulated, with a functional earth · III extra-low voltage. Visual inspection: its lead, plug, fuse, casing and switches, and whether it suits where it is used. Functional check: it works as it should. ✓ in order · ✗ not in order · N/A does not apply. Where an item has no date of its own, the date of testing on the first page applies.',
      screenNote: 'One line for each item. Leave empty what you did not do. The label number is only for a label that does not have the item ID on it.',
      columns: [...ITEM, ...LEAD, ...TESTS, ...OUTCOME],
      groups: [['The item', ITEM.length], ['Lead and plug', LEAD.length], ['Inspection and tests', TESTS.length], ['Outcome', OUTCOME.length]],
      addLabel: 'Add item',
      wide: true,
    },
    {
      kind: 'fields',
      id: 'summary',
      title: 'Summary',
      note: 'Every item is in the list at the back. Pass: found safe to go on being used. Fail: not safe as it was found, and not to be used until put right and passed.',
      fields: [
        t('patTested', 'Items tested', 3, { auto: true }),
        t('patPassed', 'Passed', 3, { auto: true }),
        t('patFailed', 'Failed', 3, { auto: true }),
        t('patLeft', 'Not tested', 3, { auto: true }),
        a('patWhich', 'Items that failed, and what was done', { auto: true }),
        a('defects', 'More about the items that failed', { quiet: true }),
        a('comments', 'Comments and recommendations', { quiet: true }),
      ],
    },
    {
      kind: 'table',
      id: 'untested',
      title: 'Items not tested',
      note: 'An item in the list that could not be tested is marked there, with the reason. Any others are given here.',
      columns: [
        { id: 'tag', label: 'Item ID', w: 5 },
        { id: 'desc', label: 'Description', w: 10 },
        { id: 'location', label: 'Location', w: 8 },
        { id: 'why', label: 'Why not', w: 8, type: 'select', options: ['Not found', 'In use', 'No access', 'Taken out of use', 'Left out at the client’s request', 'Other'] },
        { id: 'notes', label: 'Notes', w: 8 },
      ],
      addLabel: 'Add item',
      none: 'No others.',
    },
    {
      kind: 'table',
      id: 'passLimits',
      title: 'Limits for a pass',
      key: 'R is the resistance of the earth wire in the item’s own lead. Insulation is tested at 500 V DC, or at 250 V DC where 500 V could do harm.',
      screenNote: 'These are the limits of the 5th Edition. A figure can be changed where the items were held to another one, such as the 3.5 mA and 0.5 mA of BS EN 50699.',
      // the current has one limit for everything since this edition: the ones before it had one for each class and kind
      columns: [
        { id: 'reading', label: 'Test', w: 12 },
        { id: 'classI', label: 'Class I', w: 14 },
        { id: 'classII', label: 'Class II and II FE', w: 5 },
        { id: 'classIII', label: 'Class III', w: 4 },
      ],
      starts: [
        { reading: 'Earth continuity, at most', classI: '0.1 Ω + R', classII: '—', classIII: '—' },
        { reading: 'Insulation resistance, at least', classI: '1.0 MΩ (0.3 MΩ for heating or cooking of 3 kW and over)', classII: '2.0 MΩ', classIII: '0.25 MΩ' },
        { reading: 'Protective conductor or touch current, at most', classI: '5 mA', classII: '5 mA', classIII: '—' },
      ],
      fixed: true,
    },
    {
      kind: 'fields',
      id: 'next',
      title: 'Next inspection and test',
      note: 'There is no fixed time between tests. How long it can be is judged by the risk, and an item with a date of its own in the list is due on that.',
      fields: [
        sel('nextInterval', 'To be inspected and tested again within', ['1 month', '3 months', '6 months', '12 months', '2 years', '3 years', '4 years', '5 years', 'As listed for each item'], 8, { need: 'should', ask: true }),
        // it follows from the one before it and the day of testing, so nobody is asked for both, and there is none where each item has its own
        d('nextVisit', 'Which is by', 4, { quiet: true }),
        any('nextBasis', 'Judged by', ['Where it is used', 'Who uses it', 'How often it is used', 'What kind of equipment it is', 'How it came out this time', 'Its records so far', 'What its maker says', 'The client’s own risk assessment'], 12, { ask: true }),
      ],
    },
    {
      kind: 'signatures',
      id: 'sign',
      title: 'Declaration',
      roles: [
        sign('engineer', 'Inspected and tested by', `I certify that the equipment in the list was inspected and tested as recorded, with reasonable skill and care, following the ${CODE}, and that to the best of my knowledge and belief every item marked Pass was safe to go on being used on the day it was tested.`),
        sign('customer', 'Received by', 'I have received this certificate, and I know which items are not to be used.'),
      ],
    },
    {
      kind: 'text',
      id: 'guidance',
      title: 'Looking after the equipment',
      body: [
        'The law asks that electrical equipment at work is kept so that it is not a danger to anybody. It does not say how that is done, or how often it has to be tested. Regular inspection and testing is the usual way of doing it, and this certificate is the record of it: keep it with the ones before it, as how things came out last time helps to say how soon they are due again.',
        'A test says how an item was on the day. Whoever uses it should look at it first, every time: a cut or frayed lead, a loose or cracked plug, scorch marks, a broken casing, or anything spilt on it. If something is wrong, stop using it, take it away from where others would pick it up, and have it seen to.',
        'An item that failed is not to be used, or lent to anybody, until it has been repaired and has passed a test, or has been replaced. Do not change a fuse for a larger one, and do not mend a lead with tape.',
        'Something bought or brought in since is not on the list. Have it looked at before it is used if it is not new, and add it to what is tested next time.',
      ],
    },
  ],
}
