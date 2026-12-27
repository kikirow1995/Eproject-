// Inspection schedules for the BS 7671 certificates. The items and their numbers follow the forms electricians use for
// Appendix 6. Each list can be extended in the editor with site-specific items.

import { chkKey, str, type CheckItem } from './schema'

const h = (no: string, text: string, ref?: string): CheckItem => ({ no, text, head: true, ref })
const i = (no: string, text: string, ref?: string, more?: Partial<CheckItem>): CheckItem => ({ no, text, ref, ...more })
/** One kept under a name of its own, with the number it is known by. */
const as = (no: string, says: string, text: string, ref?: string, more?: Partial<CheckItem>): CheckItem => ({ no, as: says, text, ref, ...more })

/** Schedule of inspections for new work (Electrical Installation Certificate): one outcome for each part of the installation. */
export const EIC_ITEMS: CheckItem[] = [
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
export const EICR_ITEMS: CheckItem[] = [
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

export const EICR_OUTCOMES = ['✓', 'C1', 'C2', 'C3', 'FI', 'N/V', 'LIM', 'N/A']
export const EIC_OUTCOMES = ['✓', '✗', 'LIM', 'N/A']
export const EIC_OUTCOMES_BEFORE = ['✓', 'N/A']
export const PASS_FAIL = ['✓', '✗', 'N/A']

/** Which items of the long list there used to be on an installation certificate each part stands for now. */
const STOOD_FOR: Record<string, RegExp> = {
  '1.0': /^1\.[1-6]$/,
  '2.0': /^2\.[12]$/,
  '3.0': /^3\.[1235]$/,
  '4.0': /^4\.[12]$/,
  '5.0': /^6\.[1-4]$/,
  '6.0': /^5\.[12]$/,
  '7.0': /^7\.([1256789]|1[78])$/,
  '8.0': /^8\.(\d|1[0-8])$/,
  '9.0': /^(7\.[34]|8\.(19|2[0-2]))$/,
  '10.0': /^9\.[1-4]$/,
  '11.0': /^(3\.4|7\.1[0-6])$/,
  '12.0': /^10\.1$/,
  '13.0': /^11\.1$/,
  '14.0': /^14\.1$/,
  '15.0': /^12\.1$/,
  '16.0': /^13\.1$/,
}
const LONG = /^chk:insp:(\d+\.[1-9]\d*)$/

/**
 * An installation certificate still being written, or a template for one, from when its schedule was a long list: what was
 * recorded there goes on the short one. A part with something still open stays open, one with nothing that applied is N/A.
 */
export function shortList(formId: string, d: Record<string, unknown>): void {
  if (formId !== 'eic') return
  const had = Object.keys(d).flatMap((k) => (LONG.exec(k) ? [LONG.exec(k)![1]] : []))
  if (!had.length) return
  const was = EIC_LONG
  for (const [no, of] of Object.entries(STOOD_FOR)) {
    const said = was.filter((x) => of.test(x)).map((x) => str(d[chkKey('insp', x)]))
    if (str(d[chkKey('insp', no)]) || said.some((x) => !x)) continue
    d[chkKey('insp', no)] = said.every((x) => x === 'N/A') ? 'N/A' : '✓'
  }
  for (const no of had) delete d[chkKey('insp', no)]
}
/** The numbers on the long list. */
const upTo = (head: number, n: number) => Array.from({ length: n }, (_, i) => `${head}.${i + 1}`)
const EIC_LONG = [6, 2, 5, 2, 2, 4, 18, 22, 4, 1, 1, 1, 1, 1].flatMap((n, i) => upTo(i + 1, n))
