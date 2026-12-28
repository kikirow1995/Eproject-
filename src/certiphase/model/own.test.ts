import { describe, expect, it } from 'vitest'
import { heldAs, originalOf, ownName, ownPath, ownTwin } from './own'
import type { Cert, Filed, Link } from './types'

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
  const file = (id: string, path = `boss/papers/${id}.pdf`, type = 'application/pdf') => ({ id, path, type, thumb: null, name: 'x.pdf' }) as unknown as Filed
  const cert = (id: string, x: Partial<Cert> = {}) => ({ id, kind: 'EIC', number: 'A1', issued_on: '2026-08-01', file_id: `f${id}`, eproject: null, ...x }) as Cert
  it('is asked about by what it goes by in EProject, on it or linked to it', () => {
    const links = [{ cert_id: 'b', eproject: 'there' }] as Link[]
    expect(heldAs(cert('a', { eproject: 'e' }), file('fa'), links)).toEqual({ id: 'a', there: 'e', kind: 'EIC', file: 'fa', path: 'boss/papers/fa.pdf' })
    expect(heldAs(cert('b'), file('fb'), links)?.there).toBe('there')
    expect(heldAs(cert('c'), file('fc'), links)).not.toHaveProperty('there')
    expect([heldAs(cert('a'), undefined, links), heldAs(cert('a'), file('fa', 'x.jpg', 'image/jpeg'), links)]).toEqual([undefined, undefined])
  })
  it('is found where the PDF alone has been filed as well', () => {
    const files = { fa: file('fa'), fb: file('fb', ownPath('b-1')), fc: file('fc') }
    const [a, b, c] = [cert('a'), cert('b', { number: 'a1 ' }), cert('c')]
    expect(ownTwin(a, [a, b, c], files)?.id).toBe('b')
    expect([ownTwin(b, [a, b, c], files), ownTwin(a, [a, c], files), ownTwin(cert('a', { number: '' }), [b], files), ownTwin(a, [a, cert('b', { issued_on: '2025-01-01' })], files)]).toEqual([undefined, undefined, undefined, undefined])
  })
})
