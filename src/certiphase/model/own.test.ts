import { describe, expect, it } from 'vitest'
import { originalOf, ownName, ownPath } from './own'

describe('a certificate that has been turned into one of the company’s own', () => {
  it('has the PDF it came from kept with it', () => {
    expect(originalOf({ path: ownPath('a-1'), thumb: 'boss/papers/b.pdf', name: 'EICR-0104.pdf' })).toEqual({ path: 'boss/papers/b.pdf', name: 'EICR-0104 (original).pdf' })
    expect(originalOf({ path: ownPath('a-1'), thumb: null, name: 'EICR-0104.pdf' })).toBeUndefined()
  })
  it('is not taken for a photo, nor for a PDF that was only drawn again', () => {
    expect(originalOf({ path: 'jobs/j/a.jpg', thumb: 'jobs/j/b.jpg', name: '' })).toBeUndefined()
    expect(originalOf({ path: 'boss/certs/a.pdf', thumb: 'boss/certs/b.pdf', name: 'x.pdf' })).toBeUndefined()
    expect([ownName(ownPath('a-1')), ownName('boss/certs/a.pdf')]).toEqual(['a-1', undefined])
  })
})
