// Theirs for emergency lighting: see theirs.ts.

import { firm, firmOf, pick, r, signed, type Grid, type Kind, type Line } from './theirs'
import { HEAD_LINES } from './theirsCircuits'

const [PLACE, NEXT, CONFORMS] = [/^details of the (emergency lighting installation|installation address)/, /^next inspection/, /system conforms/]
/** Who and where, on every one of them. */
const TOP: Line[] = [...HEAD_LINES, r(PLACE, /^installation address/, 'siteAddress')]
/** The first page of the three completion certificates is the same but for what the work was. */
const COMPLETION: Line[] = [
  ...TOP,
  r(PLACE, /^extent of/, 'extent'),
  // the only box in its panel, whatever stands beside it
  r(/^related reference/, /./, 'related'),
  r(NEXT, /recommend that/, 'nextInterval'),
]
/** What the work was, which is not asked where the installation was there already. */
const WORK = pick(PLACE, 'workIs', [/^new$/, 'New'], [/^an addition/, 'An addition'], [/^an alteration/, 'An alteration'])
/** The box for anything else has only the heading of its panel to say what it is. */
const REMARKS = r(/^additional comments/, /^$/, 'comments')
const CONTRACTOR = /^details of the contractor/
const DEVIATIONS: Grid = { sec: /^details of deviations/, to: 'tbl:deviations', cols: [[/^declaration/, 'decl'], [/^clause/, 'clause'], [/^details/, 'detail']] }

export const THEIRS_EMERGENCY: Kind[] = [
  {
    title: /^emergency lighting completion certificate$/,
    form: 'el-completion',
    lines: [
      ...COMPLETION,
      ...WORK,
      ...signed(/^declaration of conformity/, 'conformity'),
      ...([['design', /^details of the design contractor/], ['install', /^details of the installation contractor/], ['verify', /^details of the verification contractor/]] as const).flatMap(([who, sec]) => [...firmOf(who, sec), ...signed(sec, who)]),
      ...firm(),
    ],
    grids: [
      DEVIATIONS,
      { sec: /^design - declaration/, to: 'chk:design', cols: [[CONFORMS, 'chk']] },
      { sec: /^installation - declaration/, to: 'chk:install', cols: [[CONFORMS, 'chk']] },
      // the last four lines of theirs are only for an installation that was there already, and are a part of their own here
      { sec: /^verification - declaration/, to: 'chk:verify+existing', cols: [[CONFORMS, 'chk']] },
    ],
  },
  ...([[/^emergency lighting completion certificate for small new installations$/, 'el-small', WORK], [/^emergency lighting existing site compliance certificate$/, 'el-existing', []]] as const).map(([title, form, work]): Kind => ({
    title,
    form,
    lines: [
      ...COMPLETION,
      ...work,
      // two panels have the one title: the second is under the list, and says whose name goes in it
      ...signed(/^declaration of conformity/, 'verify', { lead: /competent person/ }),
      ...signed(/^declaration of conformity/, 'conformity'),
      r(/^action recommended/, /^action recommended/, 'defects'),
      ...firm(),
    ],
    grids: [DEVIATIONS, { sec: /compliance checklist/, to: 'chk:compliance', cols: [[CONFORMS, 'chk']] }],
  })),
  {
    title: /^emergency lighting periodic inspection and testing certificate$/,
    form: 'el-periodic',
    lines: [
      ...TOP,
      r(PLACE, /^extent of/, 'extent'),
      r(PLACE, /^system manufacturer/, 'systemMaker'),
      r(PLACE, /^system installer/, 'systemInstaller'),
      // both of these are called the same: the maker's is the upper one
      r(PLACE, /^telephone/, 'systemMakerPhone', 'text', { nth: 0 }),
      r(PLACE, /^telephone/, 'systemInstallerPhone', 'text', { nth: 1 }),
      ...pick(PLACE, 'elMode', [/^non-maintained$/, 'Non-maintained'], [/^non-maintained luminaires, maintained signs$/, 'Non-maintained luminaires, maintained signs'], [/^maintained$/, 'Maintained']),
      r(PLACE, /^other$/, 'elModeOther'),
      r(PLACE, /^system duration/, 'elDuration', 'unit'),
      r(PLACE, /automatic test system/, 'autoTest', 'yes'),
      r(PLACE, /^date the system was commissioned/, 'commissioned'),
      r(/^details of modifications/, /^details of additions/, 'modifiedSince'),
      r(NEXT, /recommend that/, 'nextInterval'),
      ...signed(/^details of the electrical contractor/, 'engineer'),
      ...firm(),
    ],
    grids: [
      { sec: /^emergency lighting inspection and test record/, to: 'tbl:luminaires', cols: [[/^item no/, 'ref'], [/^test date/, 'date'], [/^location/, 'location'], [/^test type/, 'test'], [/^which test/, 'which'], [/^test result/, 'notes']] },
      { sec: /^emergency lighting fault action record/, to: 'tbl:faults', cols: [[/^item no/, 'ref'], [/^date of failure/, 'failed'], [/^location/, 'location'], [/safeguard/, 'safeguard'], [/rectify/, 'rectify'], [/^date system repaired/, 'repaired']] },
    ],
  },
  {
    title: /^emergency lighting monthly service report$/,
    form: 'el-monthly',
    lines: [...TOP, r(/^extent and limitations/, /^extent of/, 'extent'), REMARKS, ...signed(CONTRACTOR, 'engineer'), ...firm()],
    grids: [{ sec: /^emergency lighting tests/, to: 'tbl:fittings', cols: [[/^no/, 'ref'], [/^lamp normal/, 'normal'], [/^led/, 'charge'], [/^lamp emergency/, 'lamp'], [/^battery time/, 'minutes'], [/^comments/, 'notes']] }],
  },
  {
    title: /^emergency lighting device list$/,
    form: 'el-devices',
    lines: [...TOP, REMARKS, ...signed(CONTRACTOR, 'engineer'), ...firm()],
    grids: [{ sec: /^emergency lighting device list/, to: 'tbl:fittings', cols: [[/^no/, 'ref'], [/^location/, 'location'], [/^type of device/, 'type'], [/^lamp type/, 'lampType'], [/^mode of/, 'mode'], [/^test switch no/, 'switchNo'], [/^test switch location/, 'switchWhere']] }],
  },
]
