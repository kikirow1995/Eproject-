import { describe, expect, it } from 'vitest'
import type { Bit } from '../platform/pdf'
import { FORM_NAME } from './names'
import { datesIn, readCertificate } from './reader'

/** Words at places on a page: what, how far across, how far down, how big. */
const page = (...bits: [string, number, number, number?][]): Bit[] => bits.map(([s, x, y, h = 9]) => ({ s, x, y, h, w: s.length * h * 0.5 }))
const TODAY = '2026-06-01'

describe('reading a certificate made somewhere else', () => {
  it('reads what is written beside its labels', () => {
    const got = readCertificate(
      [
        page(
          ['Electrical Installation Condition Report', 50, 40, 16],
          ['Report No: ECR/20417', 50, 70],
          ['Client: Mrs P Sample', 50, 100],
          ['Installation address: Flat 3, 9 Mill Lane, Ilkley, LS29 8AA', 50, 120],
          ['Contractor: Example Electrical Ltd', 50, 140],
          ['Date of inspection: 12/06/2023', 50, 160],
          ['Next inspection due: 12/06/2028', 50, 180],
          ['Overall assessment: UNSATISFACTORY', 50, 200],
        ),
      ],
      'scan.pdf',
      TODAY,
    )
    expect(got).toMatchObject({ formId: 'eicr', number: 'ECR/20417', client: 'Mrs P Sample', by: 'Example Electrical Ltd', issued: '2023-06-12', due: '2028-06-12', result: 'bad' })
    expect(got.address).toMatch(/^Flat 3, 9 Mill Lane/)
    expect(got.address).toMatch(/LS29 8AA$/)
  })

  it('reads boxes with their labels above them, side by side, without mixing them up', () => {
    const got = readCertificate(
      [
        page(
          ['Electrical Installation Certificate', 300, 40, 16],
          ['Certificate number', 50, 90, 7],
          ['Date of issue', 250, 90, 7],
          ['EIC-0092', 50, 102],
          ['28 August 2024', 250, 102],
          ['Client name', 50, 130, 7],
          ['Installation address', 250, 130, 7],
          ['Dr L Example', 50, 142],
          ['The Old Forge', 250, 142],
          ['High Street', 250, 153],
          ['AB1 2CD', 250, 164],
        ),
      ],
      '1.pdf',
      TODAY,
    )
    expect(got).toMatchObject({ formId: 'eic', number: 'EIC-0092', issued: '2024-08-28', client: 'Dr L Example' })
    expect(got.address).toBe('The Old Forge\nHigh Street\nAB1 2CD')
  })

  it('works out when the next one is due from how long is given', () => {
    const got = readCertificate([page(['Electrical Installation Condition Report', 50, 40, 16], ['Date of issue: 31/08/2023', 50, 80], ['Recommended next inspection: not more than 5 years', 50, 100])], '', TODAY)
    expect(got).toMatchObject({ issued: '2023-08-31', due: '2028-08-31' })
  })

  it('names one that is none of the forms here', () => {
    expect(readCertificate([page(['LANDLORD GAS SAFETY RECORD', 50, 40, 16], ['Serial No: 558120', 300, 40])], '', TODAY)).toMatchObject({ formId: 'other', kind: 'Gas safety record', number: '558120' })
  })

  const kind = (...title: string[]) => readCertificate([page(...title.map((s, i): [string, number, number, number] => [s, 50, 40 + i * 18, 16]), ['Certificate number', 50, 120], ['A-1', 150, 120])], '', TODAY).formId

  it('knows every one of the forms here by its title', () => {
    for (const [id, { title }] of Object.entries(FORM_NAME)) expect([title, kind(title)]).toEqual([title, id])
  })

  it('knows a kind by its title in capitals, over a few lines, or put the other way round', () => {
    expect(kind('EMERGENCY LIGHTING MONTHLY SERVICE REPORT')).toBe('el-monthly')
    expect(kind('Certificate of commissioning', 'for a fire detection and', 'fire alarm system')).toBe('fire-commission')
    expect(kind('DESIGN AND INSTALLATION OF FIRE', 'DETECTION AND FIRE ALARM', 'SYSTEMS OF GRADE D')).toBe('fire-domestic')
    expect(kind('Fire alarm certificate')).toBe('fire-install')
    expect(kind('Smoke alarm inspection report')).toBe('fire-domestic-service')
  })

  it('takes no heading further down for the title, however big the number beside it is', () => {
    const got = readCertificate([page(['EMERGENCY LIGHTING PERIODIC INSPECTION', 50, 40, 10], ...Array.from({ length: 12 }, (_, i): [string, number, number] => [`Line ${i}`, 50, 60 + i * 12]), ['2', 40, 230, 14], ['INSTALLATION OF THE EMERGENCY LIGHTING AND ITS COMPLETION', 60, 231, 10.2])], '', TODAY)
    expect(got.formId).toBe('el-periodic')
  })

  it('goes by the name of the file where there are no words to read, and otherwise says nothing', () => {
    expect(readCertificate([[]], 'EICR 12 Sample Road.pdf', TODAY).formId).toBe('eicr')
    const none = readCertificate([[]], 'scan0001.pdf', TODAY)
    expect(Object.values(none).filter(Boolean)).toEqual([])
  })

  it('takes the day first, and only dates there are', () => {
    expect(datesIn('03/04/2024 to 2025-01-31, then 1st Feb 26')).toEqual(['2024-04-03', '2025-01-31', '2026-02-01'])
    expect(datesIn('31/02/2024, 12.13.2024, 01274 555 0199')).toEqual([])
  })
})
