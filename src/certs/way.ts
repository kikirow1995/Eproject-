// Which way a new certificate opens: one thing at a time, or as the whole form. It goes by what was chosen last on this device.

import { keep, kept } from '../platform/kept'

export const opensQuick = (): boolean => kept('cert-way') !== 'form'
export const openThisWay = (quick: boolean): void => keep('cert-way', quick ? 'quick' : 'form')
