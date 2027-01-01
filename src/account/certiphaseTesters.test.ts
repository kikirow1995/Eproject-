// The testers on the company's own list of equipment, and how they come to be there for a certificate to name.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Kit } from '../certiphase/model/types'
import { A, B, newDevice, page, signIn } from './devices'
import { fakeServer, person } from './fakeServer'

const kit = (id: string, x: Partial<Kit>): Kit => ({ id, created_at: '', updated_at: '', kind: 'tester', name: 'Multifunction tester', ident: '', staff_id: null, dates: [], note: '', fault: '', fault_by: null, fault_at: null, retired: false, ...x })

describe('the testers on the company’s list of equipment', () => {
  let s: ReturnType<typeof fakeServer>
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
    vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
    s = fakeServer()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  /** The app with somebody signed in, and that part of it read, as it is once the app has been started. */
  const opened = async (role: 'creator' | 'engineer') => {
    person(s, A, role, 'Alan')
    signIn(s, A, newDevice())
    const one = await page()
    const { warm } = await import('./Certiphase')
    const { useCp } = await import('../certiphase/data/store')
    const { useListed } = await import('../model/testerlist')
    warm()
    const has = (...some: Kit[]) => useCp.setState((x) => ({ phase: 'ready', me: { ...x.me, id: A, boss: true }, all: { ...x.all, kit: Object.fromEntries(some.map((k) => [k.id, k])) } }))
    return { one, has, list: () => useListed.getState().list }
  }

  it('are there for a certificate as soon as the list has been read, and whenever it is changed', async () => {
    const { has, list } = await opened('creator')
    expect(list()).toEqual([])
    has(kit('1', { ident: 'MT-0533', dates: [{ name: 'Calibration', on: '2027-07-05' }] }), kit('2', { kind: 'van', ident: 'AB12 CDE' }))
    expect(list()).toEqual([{ name: 'Multifunction tester', ident: 'MT-0533', until: '2027-07-05' }])
    has(kit('1', { ident: 'MT-0533', retired: true }))
    expect(list()).toEqual([])
  })
  it('come with the names of everybody who works there now, for a job on a build to be given to', async () => {
    const { one } = await opened('creator')
    const { useCp } = await import('../certiphase/data/store')
    const { useTheirs } = await import('./theirs')
    const staff = (...some: [string, boolean][]) => Object.fromEntries(some.map(([name, active], i) => [`${i}`, { id: `${i}`, name, active }])) as never
    useCp.setState((x) => ({ phase: 'ready', me: { ...x.me, id: A, boss: true }, all: { ...x.all, staff: staff(['Sam Carter', true], ['Jo Bright ', true], ['Ali Khan', false], ['', true]) } }))
    expect(useTheirs.getState().team).toEqual(['Jo Bright', 'Sam Carter'])
    one.useAccount.setState((x) => ({ me: { ...x.me!, id: B } }))
    expect(useTheirs.getState().team).toEqual([])
  })
  it('are nobody else’s who signs in on the same device', async () => {
    const { one, has, list } = await opened('creator')
    has(kit('1', { ident: 'MT-0533' }))
    expect(list()).toHaveLength(1)
    one.useAccount.setState((x) => ({ me: { ...x.me!, id: B } }))
    expect(list()).toEqual([])
  })
  it('are not given to somebody who does not work for the company', async () => {
    const { has, list } = await opened('engineer')
    has(kit('1', { ident: 'MT-0533' }))
    expect(list()).toEqual([])
  })
})
