// Theirs for solar panels, and the notice to the network operator: see theirs.ts.

import { firm, pick, r, signed, type Kind, type Line } from './theirs'
import { HEAD_LINES } from './theirsCircuits'

const [SYSTEM, MAKER, OPERATOR, SITE, OWNER] = [/^details of the solar pv system/, /contractor/, /^distribution network operator/, /^installation site/, /^sseg owner/]
/** The top of all of them. */
const TOP: Line[] = [...HEAD_LINES, r(SYSTEM, /^installation address/, 'siteAddress')]
/** And what the ones that go together have besides. */
const REPORT: Line[] = [
  ...pick(SYSTEM, 'pvVerify', [/^initial verification/, 'Initial verification'], [/^periodic verification/, 'Periodic verification']),
  r(SYSTEM, /^description of/, 'extent'),
  // the only box in its panel, with nothing beside it
  r(/^(additional )?comments/, /./, 'comments'),
  r(/^(additional )?comments/, /^$/, 'comments'),
]

export const THEIRS_SOLAR: Kind[] = [
  {
    title: /^solar pv system verification certificate$/,
    form: 'pv',
    lines: [
      ...TOP,
      ...REPORT,
      r(SYSTEM, /^circuits tested/, 'circuitsTested'),
      r(SYSTEM, /^rated power/, 'pvRated', 'unit'),
      r(SYSTEM, /^location/, 'pvWhere'),
      r(/^related reference/, /60364-6 inspection/, 'refInspection'),
      r(/^related reference/, /60364-6 test/, 'refTest'),
      r(/^related reference/, /array inspection/, 'refArrayInspection'),
      r(/^related reference/, /array test/, 'refArrayTest'),
      r(/^next inspection/, /recommend that/, 'nextInterval'),
      // which of the two it is here goes by whether it is an initial or a periodic one
      ...signed(/^design, construction/, 'installer+inspector'),
      ...firm(),
    ],
  },
  {
    title: /^solar pv array test report$/,
    form: 'pv-array',
    // the client and their address are one box on this one
    lines: [r(/^details of the client/, /^client address/, 'clientName+clientAddress'), ...TOP, ...REPORT, r(SYSTEM, /^test instruments/, 'instMft'), ...signed(MAKER, 'tester'), ...firm()],
    grids: [
      {
        sec: /^array test results/,
        to: 'tbl:strings',
        cols: [
          [/^array > item/, 'string'],
          [/^array > module/, 'module'],
          [/^array > quantity/, 'modules'],
          [/^array parameters > voc/, 'vocStc'],
          [/^array parameters > isc/, 'iscStc'],
          [/device > type/, 'devType'],
          [/device > rating/, 'devRating'],
          [/device > d.* rating/, 'devVolts'],
          [/device > capacity/, 'devKa'],
          [/^wiring > type/, 'cable'],
          [/^wiring > phase/, 'live'],
          [/^wiring > earth/, 'cpc'],
          [/^wiring > mppt/, 'mppt'],
          [/^string test > voc/, 'voc'],
          [/^string test > isc/, 'isc'],
          [/^string test > irradiance/, 'irr'],
          [/^string test > polarity/, 'pol'],
          [/resistance > test voltage/, 'irV'],
          [/resistance > pos/, 'irPos'],
          [/resistance > neg/, 'irNeg'],
          [/^other tests > earth/, 'cont'],
          [/^other tests > switch/, 'works'],
          [/^inverter > make/, 'inv'],
          [/^inverter > serial/, 'serial'],
          [/^inverter > functioning/, 'invOk'],
          [/^inverter > loss/, 'loss'],
        ],
      },
    ],
  },
  {
    title: /^solar pv system inspection report$/,
    form: 'pv-inspect',
    lines: [...TOP, ...REPORT, r(SYSTEM, /^circuits tested/, 'circuitsTested'), r(/meter$/, /serial number/, 'meterSerial'), r(/meter$/, /meter read/, 'meterReading', 'unit'), ...signed(MAKER, 'inspector'), ...firm()],
    grids: [
      { sec: /^solar pv array design/, to: 'chk:inArray' },
      { sec: /protection against overvoltage/, to: 'chk:inShock' },
      { sec: /ac circuit/, to: 'chk:inAc' },
      { sec: /labelling and identification/, to: 'chk:inLabels' },
      { sec: /general installation/, to: 'chk:inFixing' },
    ],
  },
  {
    title: /^solar pv installation check list$/,
    form: 'pv-check',
    lines: [
      ...TOP,
      // the heading of the part on protection is a line of the part on the mounting there
      r(/^general installation/, /^protection against overvoltage/, 'chk:ckShock:3.1', 'tick'),
      ...signed(MAKER, 'installer'),
      ...firm(),
    ],
    grids: [
      { sec: /^protection against overvoltage/, to: 'chk:ckGeneral' },
      { sec: /^solar pv array design/, to: 'chk:ckShock', lines: [[/^array frame equipotential/, '3.3'], [/^live parts/, '3.2']] },
      { sec: /^a\.?c\.? system/, to: 'chk:ckAc' },
      { sec: /^general installation/, to: 'chk:ckFixing' },
      { sec: /^d\.?c\.? system/, to: 'chk:ckDc', lines: [[/^d\.c\. switch/, '4.2']] },
      { sec: /^labelling and isolation/, to: 'chk:ckLabels', lines: [[/schematic/, '6.1']] },
    ],
  },
  {
    title: /^solar pv client handover certificate$/,
    form: 'pv-handover',
    lines: [
      r(/^details of the client/, /^ofgem/, 'ofgemNo'),
      ...TOP,
      r(SYSTEM, /^type of system/, 'pvType'),
      r(SYSTEM, /^date of commissioning/, 'pvCommissioned', 'date'),
      r(/^system performance/, /^energy supplied/, 'pvYield', 'unit'),
      ...signed(MAKER, 'installer', { lead: /^for the installation/ }),
      ...signed(MAKER, 'designer', { lead: /^for the design/ }),
      ...signed(MAKER, 'verifier', { lead: /^for the verifier/ }),
      ...firm(),
    ],
    grids: [
      { sec: /^product/, to: 'tbl:products', cols: [[/^item/, 'item'], [/^description/, 'desc'], [/^make/, 'make'], [/^mcs/, 'mcs'], [/^quantity/, 'qty']] },
      { sec: /documents attached/, to: 'chk:papers' },
    ],
  },
  {
    title: /^(g[\d/]+ )?sseg installation commissioning confirmation$/,
    form: 'sseg',
    lines: [
      ...HEAD_LINES,
      r(OPERATOR, /./, 'dno'),
      r(SITE, /^client/, 'clientName'),
      r(SITE, /^telephone/, 'clientPhone'),
      r(SITE, /^mobile/, 'clientMobile'),
      r(SITE, /^(address|postcode)/, 'siteAddress'),
      r(SITE, /mpan/, 'mpan'),
      r(OWNER, /^client/, 'ownerName'),
      r(OWNER, /^telephone/, 'ownerPhone'),
      r(OWNER, /^mobile/, 'ownerMobile'),
      r(OWNER, /^(address|postcode)/, 'ownerAddress'),
      r(MAKER, /^accreditation/, 'accreditation'),
      ...signed(MAKER, 'installer'),
      ...firm(),
    ],
    grids: [
      {
        sec: /^small scale embedded/,
        to: 'tbl:sources',
        // the two words are on every line of it, for one of them to be struck out
        paper: /^new ?\/ ?existing$/,
        cols: [
          [/^capacities/, 'state'],
          [/^phase 1/, 'kw1'],
          [/^phase 2/, 'kw2'],
          [/^phase 3/, 'kw3'],
          [/^type test/, 'typeRef'],
          [/^primary energy/, 'source'],
        ],
      },
    ],
  },
]
