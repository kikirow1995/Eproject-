// How the company likes things done, before anybody has changed any of it.

import type { Choices, ClientKind, CostKind, FileKind, ItemState, KitKind, MaterialState, PayWay, Settings, TimeKind, VisitKind } from './types'

export const CHOICES: Choices = {
  company: { name: 'Certiphase Electrical', phone: '', email: '', address: '', web: '' },
  day: { start: '08:00', end: '16:30', break_mins: 30, days: [1, 2, 3, 4, 5] },
  leave: { starts: '01-01', days: 28, banks: true, where: 'england' },
  shut: [],
  kinds: ['Consumer unit', 'Rewire', 'Inspection and test', 'Fault finding', 'Lighting', 'Sockets and power', 'EV charger', 'Solar and battery', 'Kitchen or bathroom', 'Outdoor', 'Fire and smoke alarms', 'Commercial', 'New build', 'Call-back', 'Other'],
  wrap: ['Testing completed and results recorded', 'Work area left clean and tidy', 'Installation demonstrated to the customer', 'Completion photos taken'],
  tasks: [],
  suppliers: [],
  mile_pence: 45,
  measures: [],
  handed: 'I confirm that I have been given the equipment listed above, in the condition described. I will take care of it, use it safely and for company work, report any loss, damage or fault straight away, and return it when asked to or when I leave the company.',
  review: '',
}

/** What the company has chosen, with the usual for anything it has not. */
export function choicesOf(s: Settings | undefined): Choices {
  const d = s?.data ?? {}
  const leave = { ...CHOICES.leave, ...d.leave }
  // Northern Ireland was kept under another word at first, which no list of bank holidays goes by
  if ((leave.where as string) === 'ni') leave.where = 'ireland'
  return { ...CHOICES, ...d, company: { ...CHOICES.company, ...d.company }, day: { ...CHOICES.day, ...d.day }, leave }
}

export const CLIENT_KIND: Record<ClientKind, string> = { home: 'Homeowner', business: 'Business', landlord: 'Landlord', builder: 'Builder', agent: 'Letting agent', other: 'Other' }
export const VISIT_KIND: Record<VisitKind, string> = { job: 'Job', quote: 'Quotation visit', training: 'Training', meeting: 'Meeting', other: 'Other', own: 'Personal' }
export const TIME_KIND: Record<TimeKind, string> = { job: 'Job', travel: 'Travel', yard: 'Yard / office', training: 'Training', other: 'Other' }
export const MATERIAL_STATE: Record<MaterialState, string> = { needed: 'Required', ordered: 'On order', got: 'Received', used: 'Used', spare: 'To return' }
export const PAY_WAY: Record<PayWay, string> = { bank: 'Bank transfer', card: 'Card', cash: 'Cash', cheque: 'Cheque', other: 'Other' }
export const COST_KIND: Record<CostKind, string> = { mileage: 'Mileage', parking: 'Parking', fuel: 'Fuel', materials: 'Materials', tools: 'Tools', food: 'Meals', stay: 'Accommodation', other: 'Other' }
export const KIT_KIND: Record<KitKind, string> = { van: 'Vehicle', tester: 'Test instrument', tool: 'Tool', ladder: 'Access equipment', key: 'Keys', other: 'Other' }
export const ITEM_STATE: Record<ItemState, string> = { new: 'New', good: 'Good', fair: 'Fair', worn: 'Worn or marked' }
export const FILE_KIND: Record<FileKind, string> = {
  photo: 'Photo', before: 'Before', during: 'During', after: 'After', signature: 'Signature', certificate: 'Certificate', drawing: 'Drawing', invoice: 'Invoice', receipt: 'Receipt',
  payslip: 'Payslip', contract: 'Contract', policy: 'Policy', safety: 'Health and safety', training: 'Training', sick: 'Fit note', other: 'Other', report: 'Job report',
}
/** What an electrician here is usually asked to hold, to pick from. */
export const CARDS = ['ECS gold card', 'ECS JIB approved electrician', '18th Edition (BS 7671)', '2391 Inspection and testing', '2919 EV charging', 'AM2', 'NVQ Level 3', 'Solar PV and battery', 'First aid at work', 'SSSTS', 'SMSTS', 'IPAF', 'PASMA', 'Asbestos awareness', 'Working at height', 'Manual handling', 'Driving licence', 'DBS check']
/**
 * What a certificate can be filed as. Each has the name that it has in EProject, so that one is called the same whichever of the two it was made in. Where
 * there are several of a sort, the first of them is for one that does not say which it is.
 */
export const CERT_KINDS = [
  'Electrical Installation Certificate (EIC)', 'Minor Works Certificate (MEIWC)', 'Condition Report (EICR)', 'Visual condition report', 'Remedial work',
  'Fire alarm certificate', 'Fire alarm design', 'Fire alarm installation', 'Fire alarm commissioning', 'Fire alarm acceptance', 'Fire alarm verification', 'Fire alarm extension or change', 'Fire alarm service', 'Domestic smoke alarms', 'Domestic smoke alarm service', 'Fire extinguishers',
  'Emergency lighting certificate', 'Emergency lighting completion', 'Emergency lighting test', 'Emergency lighting monthly',
  'EV charger certificate', 'Solar PV certificate', 'Solar PV inspection', 'Generation notice (G98, G99)', 'PAT test report', 'Danger notice', 'Safe isolation', 'Risk assessment', 'Building control notice', 'Other',
]
/** What one goes by where there is little room: EIC, MEIWC, EICR. */
export const shortKind = (kind: string): string => /\((EIC|MEIWC|EICR)\)/.exec(kind)?.[1] ?? kind
