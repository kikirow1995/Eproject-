// Extra sheets that go with a certificate written already, by its number. One written here runs on by itself and needs none.

import { STANDARD } from '../elec/bs7671'
import { a, BOARDS, deviations, INSTRUMENTS, sign, t } from './formKit'
import type { FormDef, SectionDef } from './schema'

/** Which certificate it is a part of. */
const BELONGS: SectionDef = { kind: 'fields', id: 'belongs', title: 'Belongs with', fields: [t('belongsTo', 'Belongs with certificate number', 4, { ask: true, need: 'must' }), t('clientName', 'Client', 8), a('siteAddress', 'Installation address')] }

export const SHEET_BOARD: FormDef = {
  id: 'sheet-board',
  title: 'Continuation Sheet — Circuit Details and Test Results',
  short: 'Extra board',
  prefix: 'CS',
  standard: STANDARD,
  category: 'Continuation sheets',
  description: 'One more distribution board to go with a certificate or a report that has been written already.',
  aka: ['additional DB', 'extra schedule'],
  sections: [
    BELONGS,
    BOARDS,
    INSTRUMENTS,
    // whoever tested is named with the board as well, as on any other schedule of results. The number of the other one stands over it or under it, so it says neither
    { kind: 'signatures', id: 'sign', title: 'Signature', roles: [sign('inspector', 'Tested by', 'This sheet is part of the certificate whose number is on it, and is only valid with it.')] },
  ],
}

export const SHEET_DEVIATIONS: FormDef = {
  id: 'sheet-deviations',
  title: 'Continuation Sheet — Deviations from the Standard',
  short: 'More deviations',
  prefix: 'CS',
  standard: 'BS 5266-1',
  category: 'Continuation sheets',
  description: 'More room for what was not done as the standard has it, to go with an emergency lighting certificate.',
  aka: ['deviations'],
  sections: [
    BELONGS,
    deviations('Details of deviations from the standard'),
    { kind: 'signatures', id: 'sign', title: 'Signature', roles: [sign('engineer', 'Completed by', 'This sheet is part of the certificate named above, and is only valid with it.')] },
  ],
}

export const SHEET_COMMENTS: FormDef = {
  id: 'sheet-comments',
  title: 'Continuation Sheet — General Comments',
  short: 'More comments',
  prefix: 'CS',
  // it goes with any of them, so there is no one standard to name
  standard: 'Part of another certificate',
  category: 'Continuation sheets',
  description: 'More room for what there is to say about the installation or the inspection of it.',
  aka: ['general comments'],
  sections: [
    BELONGS,
    { kind: 'fields', id: 'comments', title: 'General comments', fields: [a('comments', 'General comments on the installation or the inspection', { ask: true, need: 'must' })] },
    { kind: 'signatures', id: 'sign', title: 'Signature', roles: [sign('engineer', 'Completed by', 'This sheet is part of the certificate named above, and is only valid with it.')] },
  ],
}

export const SHEET_OBSERVATIONS: FormDef = {
  id: 'sheet-observations',
  title: 'Continuation Sheet — Observations and Recommendations',
  short: 'More observations',
  prefix: 'CS',
  standard: STANDARD,
  category: 'Continuation sheets',
  description: 'More room for what was found, with a code for each, to go with a report.',
  aka: ['observations'],
  sections: [
    BELONGS,
    { kind: 'observations', id: 'obs', title: 'Observations and recommendations for actions to be taken', note: 'The numbers here are this sheet’s own, and start again at 1.', own: true, asks: true },
    { kind: 'signatures', id: 'sign', title: 'Signature', roles: [sign('engineer', 'Completed by', 'This sheet is part of the certificate named above, and is only valid with it.')] },
  ],
}
