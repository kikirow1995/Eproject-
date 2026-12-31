// Theirs for fire alarms in homes, and for fire extinguishers: see theirs.ts.

import { firm, pick, r, signed, type Kind } from './theirs'
import { HEAD_LINES } from './theirsCircuits'

const [CLIENT, SYSTEM, GRADE, COMMISSIONING, SIGNED] = [/^details of the client/, /^details of the (fire detection|installation)/, /^description of system grade/, /^commissioning/, /^certificate of (design|inspection)/]

export const THEIRS_HOME: Kind[] = [
  {
    title: /^certificate of design, installation and commissioning of fire detection and fire alarm systems of grade c, grade d and grade f systems$/,
    form: 'fire-domestic',
    lines: [
      // who it is for and where they live are one box
      r(CLIENT, /^client and address/, 'clientName+clientAddress'), ...HEAD_LINES, r(SYSTEM, /^installation address/, 'siteAddress'), r(SYSTEM, /^extent of/, 'extent'), ...pick(SYSTEM, 'workIs', [/^new$/, 'New'], [/^an addition$/, 'An addition'], [/^an alteration$/, 'An alteration']),
      ...pick(GRADE, 'fireGrade', [/^c$/, 'C'], [/^d1$/, 'D1'], [/^d2$/, 'D2'], [/^f1$/, 'F1'], [/^f2$/, 'F2']), ...pick(GRADE, 'fireCategoryDom', [/^ld1$/, 'LD1'], [/^ld2$/, 'LD2'], [/^ld3$/, 'LD3'], [/^pd1$/, 'PD1'], [/^pd2$/, 'PD2']),
      // two of these are among the checks that ours has on every alarm
      r(COMMISSIONING, /^test buttons/, 'chk:checks:5', 'tick'), r(COMMISSIONING, /^bedroom sound level/, 'chk:checks:6', 'tick'), r(COMMISSIONING, /^sound level test instrument/, 'instSound'), r(COMMISSIONING, /^serial no/, 'workCert'),
      r(SIGNED, /^variations/, 'variations'), ...signed(SIGNED, 'installer'), ...firm(),
    ],
    grids: [
      { sec: COMMISSIONING, to: 'chk:commissioning' },
      // ours says each of these in fewer words
      { sec: /^user instructions/, to: 'chk:instructions', lines: [[/^operation of/, '1'], [/^action to be taken/, '2'], [/^avoidance of false/, '3'], [/^warning that/, '4'], [/^routine testing/, '5'], [/^servicing and/, '6'], [/^the need to keep/, '7'], [/^special precautions/, '8'], [/^checking the system/, '9'], [/^the need to avoid/, '10'], [/^as-fitted/, '11']] },
    ],
  },
  {
    title: /^domestic fire detection and alarm system inspection and servicing report$/,
    form: 'fire-domestic-service',
    lines: [
      ...HEAD_LINES, r(SYSTEM, /^installation address/, 'siteAddress'), r(SYSTEM, /^extent of/, 'extent'), r(GRADE, /^grade of/, 'fireGrade'), r(GRADE, /^category of/, 'fireCategoryDom'), r(/^recommendations/, /^the following|^$/, 'defects'), r(/^related reference/, /^related|^$/, 'related'),
      r(SIGNED, /^variations/, 'variations'), ...signed(SIGNED, 'engineer'), ...firm(),
    ],
  },
  {
    title: /^portable fire extinguishers service report$/,
    form: 'extinguishers',
    lines: [...HEAD_LINES, r(SYSTEM, /^installation address/, 'siteAddress'), r(/^additional comments/, /^$/, 'comments'), ...signed(/^details of the contractor/, 'engineer'), ...firm()],
    grids: [{ sec: /^portable fire extinguishers/, to: 'tbl:extinguishers', cols: [[/^item/, 'item'], [/^location/, 'location'], [/^make/, 'make'], [/^type/, 'type'], [/^fire class/, 'fireClass'], [/^capacity/, 'capacity'], [/^working codes/, 'codes'], [/^due date/, 'next']], says: { type: [[/^dp$/i, 'Dry powder'], [/^f$/i, 'Foam'], [/^w$/i, 'Water'], [/^wm$/i, 'Water mist'], [/^wc$/i, 'Wet chemical'], [/^fb$/i, 'Fire blanket']] } }],
  },
]
