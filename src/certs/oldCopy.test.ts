// Knowing a PDF that this app made a while ago, and which certificate it is of, by what is printed on it.

import { describe, expect, it } from 'vitest'
import type { Bit } from '../platform/pdf'
import type { Certificate } from '../model/types'
import { isCopyOf, oldCopyIn } from './oldCopy'

const bit = (s: string, x: number, y: number): Bit => ({ s, x, y, w: s.length * 3, h: 6 })
const page = (foot: string, mid: string, key = 'No. = Circuit number · Description = Circuit description · Wire = Type of wiring'): Bit[] => [bit('Sockets', 40, 200), bit(key, 28, 300), bit('Page 6 of 7', 700, 570), bit(mid, 380, 570), bit(foot, 28, 570)]
const cert = (x: Partial<Certificate> = {}): Certificate => ({ id: 'c', formId: 'eicr', number: 'EICR-0001', status: 'issued', issued: '2026-12-23', created: '', updated: '', data: { siteAddress: '4 Mill Lane\nOtley' }, ...x })
const of = (foot: string, c = cert(), mid = 'Issued 23/12/2026') => {
  const x = oldCopyIn([[], page(foot, mid)])
  return !!x && isCopyOf(x, c, { siteAddress: '9 High Street\nOtley' })
}

describe('a PDF from before the page of circuits was laid out anew', () => {
  it('is known by the line under the circuits, and says what it is of along the foot', () => {
    expect(oldCopyIn([[], page('EICR · EICR-0001 · 4 Mill Lane', 'Issued 23/12/2026')])).toEqual({ foot: 'EICR · EICR-0001 · 4 Mill Lane', issued: 'Issued 23/12/2026' })
    // drawn since, or by somebody else
    expect(oldCopyIn([page('EICR · EICR-0001 · 4 Mill Lane', 'Issued 23/12/2026', 'Codes for type of wiring')])).toBeUndefined()
    // never issued
    expect(oldCopyIn([page('EICR · EICR-0001 · 4 Mill Lane', 'DRAFT — not for issue')])).toBeUndefined()
    expect(oldCopyIn([])).toBeUndefined()
  })
  it('is of the certificate with the same number, address and day, and of no other', () => {
    expect(of('EICR · EICR-0001 · 4 Mill Lane')).toBe(true)
    expect(of('EICR · EICR-0001 · 4 Mill…')).toBe(true)
    expect(of('EICR · EICR-0001 · 9 High Street', cert({ data: {} }))).toBe(true)
    expect(of('EICR · EICR-0001 Rev A · 4 Mill Lane', cert({ rev: 1 }), 'Issued 23/12/2026 · first issued 20/12/2026')).toBe(true)
    // the number was used again for somewhere else, or on another day
    expect(of('EICR · EICR-0001 · 7 Mill Lane')).toBe(false)
    expect(of('EICR · EICR-0001 · 4 Mill Lane', cert(), 'Issued 22/12/2026')).toBe(false)
    expect(of('EICR · EICR-00012 · 4 Mill Lane')).toBe(false)
    expect(of('EIC · EICR-0001 · 4 Mill Lane')).toBe(false)
    expect(of('EICR · EICR-0001 · 4 Mill Lane', cert({ rev: 1 }))).toBe(false)
    expect(of('EICR · EICR-0001 · 4 Mill Lane', cert({ status: 'draft' }))).toBe(false)
  })
})
