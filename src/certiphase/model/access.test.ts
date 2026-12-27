import { describe, expect, it } from 'vitest'
import { type App, askAbout, saidOf, type Somebody, whoIs } from './access'

const one = (x: Partial<Somebody & { staff: boolean }> = {}) => ({ name: 'Lee Fox', email: 'lee@example.com', kind: 'engineer' as const, ours: true, company: '', certiphase: true, eproject: false, staff: true, ...x })

describe('who can use which of the two', () => {
  it('says what somebody is', () => {
    expect(whoIs(one())).toBe('Employee')
    expect(whoIs(one({ certiphase: false }))).toBe('Former employee')
    expect(whoIs(one({ certiphase: false, eproject: true }))).toBe('EProject user in your company')
    expect(whoIs(one({ kind: 'customer', ours: false, certiphase: false, eproject: true, staff: false }))).toBe('EProject customer')
    expect(whoIs(one({ ours: false, company: 'Hall Electrical', certiphase: false, eproject: true, staff: false }))).toBe('EProject user, Hall Electrical')
    expect(whoIs(one({ ours: false, company: 'Hall Electrical', eproject: true }))).toBe('Employee and EProject user, Hall Electrical')
    // with that switched off, they are not one
    expect(whoIs(one({ ours: false, company: 'Hall Electrical' }))).toBe('Employee')
  })
  it('says before a change what becomes of the other one', () => {
    for (const app of ['certiphase', 'eproject'] as App[]) {
      const other = app === 'certiphase' ? 'eproject' : 'certiphase'
      const [name, rest] = app === 'certiphase' ? ['Certiphase', 'EProject'] : ['EProject', 'Certiphase']
      const kept = `Their access to ${rest} stays as it is.`
      expect(askAbout(one({ [app]: false, [other]: true }), app, true).words).toContain(kept)
      expect(askAbout(one({ [app]: true, [other]: true }), app, false).words).toContain(kept)
      expect(askAbout(one({ [app]: false, [other]: false }), app, true).words).toContain(`They will not have access to ${rest}.`)
      // the last of the two is their way in
      expect(askAbout(one({ [app]: true, [other]: false }), app, false).words).toContain('they will not be able to sign in at all')
      expect(askAbout(one(), app, true).title).toBe(`Give Lee Fox access to ${name}?`)
      expect(saidOf(one({ name: '' }), app, false)).toBe(`${name} access removed for lee@example.com`)
    }
  })
  it('warns that a customer is one, and never says that somebody from elsewhere sees the company’s projects', () => {
    expect(askAbout(one({ kind: 'customer', ours: false, certiphase: false }), 'certiphase', true).words).toContain('customer in EProject')
    expect(askAbout(one({ ours: false }), 'eproject', true).words).toContain('will not see your company’s projects')
    expect(askAbout(one(), 'eproject', true).words).toContain('all of your company’s projects')
  })
})
