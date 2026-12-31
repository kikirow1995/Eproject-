import { describe, expect, it } from 'vitest'
import { noNumber, testersOf } from './testers'
import type { Kit } from './types'

const kit = (id: string, x: Partial<Kit> = {}): Kit => ({ id, created_at: '', updated_at: '', kind: 'tester', name: 'Multifunction tester', ident: `MT-${id}`, staff_id: null, dates: [], note: '', fault: '', fault_by: null, fault_at: null, retired: false, ...x })

describe('the testers a certificate can name', () => {
  it('are those in use with a serial number, and nothing else on the list of equipment', () => {
    const all = [kit('1'), kit('2', { retired: true }), kit('3', { ident: '  ' }), kit('4', { kind: 'van', ident: 'AB12 CDE' }), kit('5', { kind: 'tool' })]
    expect(testersOf(all).map((t) => t.ident)).toEqual(['MT-1'])
    // the one that only wants its number is said to
    expect(all.filter(noNumber).map((k) => k.id)).toEqual(['3'])
    expect(noNumber(kit('6', { ident: '', retired: true }))).toBe(false)
  })
  it('come with whoever is asking’s own first', () => {
    const all = [kit('1', { name: 'Loop tester', staff_id: 'jo' }), kit('2', { staff_id: 'sam' }), kit('3', { name: 'RCD tester' })]
    expect(testersOf(all, 'sam').map((t) => t.ident)).toEqual(['MT-2', 'MT-1', 'MT-3'])
    expect(testersOf(all, 'jo').map((t) => t.ident)).toEqual(['MT-1', 'MT-2', 'MT-3'])
  })
  it('say when the calibration is due, and take no other date for it', () => {
    expect(testersOf([kit('1', { dates: [{ name: 'Calibration', on: '2027-03-01' }, { name: 'PAT test', on: '2027-01-01' }] })])[0].until).toBe('2027-03-01')
    expect(testersOf([kit('1', { dates: [{ name: 'Return date', on: '2027-01-01' }] })])[0].until).toBeUndefined()
    expect(testersOf([kit('1', { dates: [{ name: 'Annual calibration check', on: '2027-05-01' }, { name: 'calibration', on: '2027-02-01' }] })])[0].until).toBe('2027-02-01')
  })
})
