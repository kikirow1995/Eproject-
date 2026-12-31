import { describe, expect, it } from 'vitest'
import { calledFor } from './names'

describe('what somebody is called for short', () => {
  it('is their first name', () => {
    expect(calledFor('Tom Okafor', ['Sam Carter', 'Tommy Price'])).toBe('Tom')
    expect(calledFor('  Priya   Shah ')).toBe('Priya')
  })
  it('tells two with the same first name apart, by as much of the surname as that takes', () => {
    expect(calledFor('Tom Okafor', ['Tom Price'])).toBe('Tom O')
    expect(calledFor('Tom van der Berg', ['tom Price'])).toBe('Tom B')
    expect(calledFor('Tom Okafor', ['Tom Oliver', 'Sam Carter'])).toBe('Tom Okafor')
  })
  it('makes do with the first name where there is no other', () => {
    expect(calledFor('Tom', ['Tom Okafor'])).toBe('Tom')
    expect(calledFor('Tom Okafor', ['Tom'])).toBe('Tom O')
  })
})
