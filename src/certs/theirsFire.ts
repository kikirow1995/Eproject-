// Theirs for fire detection and alarm in premises other than homes, to BS 5839-1: see theirs.ts.

import { firm, pick, r, signed, type Kind, type Line } from './theirs'
import { HEAD_LINES } from './theirsCircuits'

const [PLACE, SYSTEM, SEEN, SUMMARY] = [/^details of the (fire detection and alarm system|installation address)$/, /^type of premises/, /^system examination/, /^summary of the/]
/** Who it is for, where it is and what it covers, the papers it goes with, and the firm: on every one of them, but for the papers of the device list. */
const EVERY: Line[] = [
  ...HEAD_LINES,
  r(PLACE, /^installation address/, 'siteAddress'),
  r(PLACE, /^extent of/, 'extent'),
  r(/^related reference/, /^related/, 'related'),
  ...firm(),
]
/** What the work is, on the ones that are for a system that has just been put in or changed. */
const WORK = pick(PLACE, 'workIs', [/^new$/, 'New'], [/^an (addition|extension)$/, 'An addition'], [/^an alteration$/, 'An alteration'])
/** The box for what is varied stands under the declaration, and on most of them it is the declaration that is beside it. */
const varied = (sec: RegExp): Line => r(sec, /^(variations|i\/we being)/, 'variations')

export const THEIRS_FIRE: Kind[] = [
  {
    title: /^fire detection and alarm system design certificate$/,
    form: 'fire-design',
    lines: [
      ...EVERY,
      ...WORK,
      r(/^objectives/, /^objectives/, 'objectives'),
      r(SYSTEM, /^type of premises/, 'premisesType'),
      r(SYSTEM, /^estimated age/, 'propertyAge'),
      // the last two are for the rest of a combined system, and the second of them has the name of the box before it
      ...pick(SYSTEM, 'fireCategory', ...(['L1', 'L2', 'L3', 'L4', 'L5', 'P1', 'P2'] as const).map((x): [RegExp, string] => [new RegExp(`^${x}$`, 'i'), x])),
      r(SYSTEM, /^m$/, 'fireCategory', 'tick', { is: 'M', nth: 0 }),
      r(SYSTEM, /^(combined systems|m)$/, 'fireCategory'),
      varied(/^certification of design/),
      ...signed(/^certification of design/, 'designer'),
      r(/^description of areas/, /^brief/, 'areasProtected'),
      r(/^limitations of false/, /details$/, 'ask:limits:5', 'text', { little: false }),
      r(/^limitations of false/, /^fire alarm signals/, 'ask:limits:6', 'unit', { nth: 1 }),
      r(/^limitations of false/, /^other measures/, 'ask:limits:8', 'text', { little: false }),
      r(/^soak test/, /^in accordance/, 'soakTest', 'tick', { is: 'Recommended', nth: 0 }),
      r(/^soak test/, /^in accordance/, 'soakWeeks', 'unit'),
      r(/^soak test/, /^as the system/, 'soakTest', 'tick', { is: 'Not necessary: no more than 50 automatic fire detectors' }),
      ...pick(/^verification$/, 'verification', [/^yes$/, 'Yes'], [/^no$/, 'No'], [/^to be decided/, 'To be decided by the purchaser or user']),
    ],
    grids: [{ sec: /^limitations of false/, to: 'chk:limits' }],
  },
  {
    title: /^fire detection and alarm system installation certificate$/,
    form: 'fire-install',
    lines: [
      ...EVERY,
      ...WORK,
      r(/^inspection and testing of wiring/, /^test results/, 'resultsTo'),
      r(/^inspection and testing of wiring/, /^unless supplied/, 'drawingsTo'),
      r(/^specification/, /^specification/, 'specification'),
      varied(/^certificate of installation/),
      ...signed(/^certificate of installation/, 'installer'),
    ],
  },
  {
    title: /^fire detection and alarm system commissioning certificate$/,
    form: 'fire-commission',
    lines: [
      ...EVERY,
      ...WORK,
      // two of the ticks say what a line of our own list of checks says
      r(SEEN, /^taking into account/, 'chk:checks:12', 'tick'),
      r(SEEN, /^the documentation/, 'chk:checks:13', 'tick'),
      r(SEEN, /^the system performs/, 'ask:examined:18', 'text', { little: false }),
      r(SEEN, /^the following work/, 'outstanding'),
      r(SEEN, /^the following potential/, 'falseAlarmCauses'),
      r(SEEN, /^before the system/, 'soakWeeks', 'unit'),
      varied(/^certificate of commissioning/),
      ...signed(/^certificate of commissioning/, 'commissioner'),
    ],
    grids: [{ sec: SEEN, to: 'chk:examined' }],
  },
  {
    title: /^fire detection and alarm system acceptance certificate$/,
    form: 'fire-accept',
    lines: [
      ...EVERY,
      ...WORK,
      r(/^acceptance procedures/, /^the following work/, 'outstanding'),
      r(/^certificate of acceptance/, /^i\/we being/, 'sig:customer:company'),
      ...signed(/^certificate of acceptance/, 'customer'),
    ],
    grids: [{ sec: /^acceptance procedures/, to: 'chk:accepted' }],
  },
  {
    title: /^fire detection and alarm system verification certificate$/,
    form: 'fire-verify',
    lines: [
      ...EVERY,
      ...WORK,
      r(/^scope and extent/, /^scope/, 'verifyScope'),
      r(/^scope and extent/, /^the following non-compliances/, 'nonCompliances'),
      ...signed(/^certificate of verification/, 'verifier'),
    ],
    grids: [{ sec: /^scope and extent/, to: 'chk:opinion' }],
  },
  {
    title: /^fire detection and alarm system extensions or modifications certificate$/,
    form: 'fire-modify',
    lines: [
      ...EVERY,
      r(/^details of the modification/, /^details/, 'modification'),
      varied(/^certificate of modification/),
      ...signed(/^certificate of modification/, 'engineer'),
    ],
    grids: [{ sec: /^testing and drawings/, to: 'chk:after' }],
  },
  {
    title: /^fire detection and alarm system device list$/,
    form: 'fire-devices',
    lines: [...EVERY.filter((x) => x.id !== 'related'), r(/^additional comments/, /^/, 'comments'), ...signed(/contractor$/, 'engineer')],
    grids: [{ sec: /^fire alarm device list/, to: 'tbl:devices', cols: [[/^no/, 'no'], [/^zone/, 'zone'], [/^type/, 'type'], [/^location/, 'location'], [/^comments/, 'comments']] }],
  },
  {
    title: /^fire detection and alarm system inspection and servicing report$/,
    form: 'fire-service',
    lines: [
      ...EVERY,
      r(PLACE, /^details of the system/, 'systemDetails'),
      r(/^extent of the installation/, /^extent/, 'extent'),
      r(/^extent of the installation/, /^agreed/, 'operationalLimitations'),
      varied(/^certification of inspection/),
      ...signed(/^certification of inspection/, 'engineer'),
      r(SUMMARY, /^overall/, 'overall'),
      r(SUMMARY, /^general condition/, 'generalCondition'),
      r(SUMMARY, /^date of/, 'visitDate', 'date'),
      r(SUMMARY, /^outstanding defects/, 'defectsReported', 'yes'),
      r(SUMMARY, /^relevant details/, 'logEntered', 'yes'),
      r(SUMMARY, /^during the past/, 'falseAlarms'),
      r(SUMMARY, /^this number/, 'falseAlarmRate'),
      r(/^observations/, /^there are no items/, 'obs:none', 'tick'),
      r(/^observations/, /^the following/, 'obs:some', 'tick'),
      r(/^observations/, /for items$/, 'obs:counted'),
      r(/^next inspection/, /recommend that/, 'nextInterval'),
      r(/^schedule of items inspected/, /^action taken/, 'ask:inspected:1.20', 'text', { little: false }),
    ],
    grids: [
      { sec: /^observations/, to: 'observations' },
      { sec: /^quarterly/, to: 'chk:batteries' },
      { sec: /^schedule of items inspected/, to: 'chk:inspected' },
      { sec: /^schedule of items tested/, to: 'chk:tested' },
      { sec: /^arrangements in place/, to: 'chk:repairs' },
      { sec: /^over a 12.month period - schedule of items inspected/, to: 'chk:yearInspected' },
      { sec: /^over a 12.month period - schedule of items tested/, to: 'chk:yearTested' },
      { sec: /^additional checks/, to: 'chk:takeover' },
    ],
  },
]
