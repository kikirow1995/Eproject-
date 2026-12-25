import { describe, expect, it } from 'vitest'
import { type Contact, findPeople, goodEmail, startOf, withClient } from './contacts'

const who = (name: string, email: string, kind: Contact['kind'] = 'customer', company = ''): Contact => ({ name, email, kind, company, joined: true, can_see: true, free: false, id: null, ours: false })
const list = [who('Zoe Hart', 'zoe@example.com'), who('', 'anon@example.com'), who('bob Best', 'bob@example.com', 'engineer', 'Best Electrical'), who('Ann Lee', 'ann@example.com')]
const names = (x: Contact[]) => x.map((c) => c.name || c.email)

describe('picking who to send a job to', () => {
  it('lists everybody by name, or by address if there is no name', () => expect(names(findPeople(list, '', 'all'))).toEqual(['Ann Lee', 'anon@example.com', 'bob Best', 'Zoe Hart']))
  it('puts whoever the job is for first', () => expect(names(findPeople(list, '', 'all', ' ZOE@example.com '))[0]).toBe('Zoe Hart'))
  it('finds by name, address or company, whatever order the words are in', () => {
    expect(names(findPeople(list, 'hart zo', 'all'))).toEqual(['Zoe Hart'])
    expect(names(findPeople(list, 'ANON@', 'all'))).toEqual(['anon@example.com'])
    expect(names(findPeople(list, 'electrical', 'all'))).toEqual(['bob Best'])
    expect(findPeople(list, 'nobody', 'all')).toEqual([])
  })
  it('can show only customers, or only engineers', () => {
    expect(names(findPeople(list, '', 'engineer'))).toEqual(['bob Best'])
    expect(findPeople(list, '', 'customer')).toHaveLength(3)
  })
  it('starts somebody new from what was typed', () => {
    expect(startOf(' New@Example.com ')).toEqual({ email: 'new@example.com', name: '' })
    expect(startOf('New Person')).toEqual({ email: '', name: 'New Person' })
    expect(startOf('')).toEqual({ email: '', name: '' })
    // the two together, typed or out of an email
    expect(startOf('Ann O’Neil ann@Example.com')).toEqual({ email: 'ann@example.com', name: 'Ann O’Neil' })
    expect(startOf('"Ann Lee" <ann@example.com>, ')).toEqual({ email: 'ann@example.com', name: 'Ann Lee' })
    expect(names(findPeople(list, 'Ann Lee <ann@example.com>', 'all'))).toEqual(['Ann Lee'])
    expect([goodEmail(' a@b.co '), goodEmail('a@b'), goodEmail('a b@c.de')]).toEqual([true, false, false])
  })
  it('has the client of the job in hand, once', () => {
    expect(withClient(list, { name: 'Cal', email: 'Cal@example.com' }).at(-1)).toMatchObject({ name: 'Cal', email: 'cal@example.com', kind: 'customer', joined: null })
    expect(withClient(list, { name: 'Zoe', email: 'zoe@example.com' })).toBe(list)
    expect(withClient(list, { name: 'Cal', email: '' })).toBe(list)
  })
})
