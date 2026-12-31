// The form that a customer asks with, filled in by the assistant and once more in other words while it is up.

import { afterAll, describe, expect, it, vi } from 'vitest'

// what asks the account stands in the same file, and wants to know where that is
vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
const { fillAgain } = await import('./requests')
afterAll(() => void vi.unstubAllEnvs())

describe('the form for asking, filled in again while it is up', () => {
  it('has what is said now in the place of what was put there before, and nothing where nothing is said', () => {
    expect(fillAgain('Two more sockets', 'Two more sockets', 'An outside light over the front door', '. ')).toBe('An outside light over the front door')
    expect(fillAgain('Kitchen, by the fridge', 'Kitchen, by the fridge', undefined, ', ')).toBe('')
    expect(fillAgain('', undefined, 'Landing', ', ')).toBe('Landing')
  })
  it('keeps what they have typed round it', () => {
    const dog = 'Ring first: the dog bites, and the key is with next door at number 9.'
    expect(fillAgain(`Double ones, white. ${dog}`, 'Double ones, white.', 'Double ones, white, three of them.')).toBe(`Double ones, white, three of them. ${dog}`)
    expect(fillAgain(`Double ones, white. ${dog}`, 'Double ones, white.')).toBe(dog)
    expect(fillAgain('Kitchen, left of the window', 'Kitchen', 'Utility room', ', ')).toBe('Utility room, left of the window')
    // and once only, where what is said now has it in it
    expect(fillAgain(`Double ones, white. ${dog}`, 'Double ones, white.', `Three of them. ${dog}`)).toBe(`Three of them. ${dog}`)
  })
  it('keeps what is all their own, with the new words after it', () => {
    expect(fillAgain('The ceiling is high: bring the long ladder.', undefined, 'It flickers when it rains.')).toBe('The ceiling is high: bring the long ladder.\nIt flickers when it rains.')
    expect(fillAgain('No lights upstairs since last night.', undefined, 'A cracked socket in the kitchen', '. ')).toBe('No lights upstairs since last night. A cracked socket in the kitchen')
    expect(fillAgain('3 Market Row, Westbury', undefined, undefined, ', ')).toBe('3 Market Row, Westbury')
    expect(fillAgain('kitchen', undefined, 'Kitchen, by the fridge', ', ')).toBe('Kitchen, by the fridge')
  })
  it('leaves a box alone where the same is said again, and does not cut a word in two', () => {
    expect(fillAgain('Utility room', 'Kitchen', 'Kitchen', ', ')).toBe('Utility room')
    expect(fillAgain('', 'Double ones, white.', 'Double ones, white.')).toBe('')
    expect(fillAgain('Hallway by the door', 'Hall', 'Landing', ', ')).toBe('Hallway by the door, Landing')
  })
})
