import { describe, expect, it } from 'vitest'
import { howFar } from './opening'

describe('bringing into view what a button has opened', () => {
  it('leaves the page alone when all of it can be seen', () => {
    expect(howFar(300, 420, 100, 500)).toBe(0)
  })
  it('moves up just far enough to show the end of it', () => {
    expect(howFar(460, 600, 100, 500)).toBe(112)
  })
  it('does not lose the beginning of one that is too long to be seen all at once', () => {
    expect(howFar(460, 2000, 100, 500)).toBe(348)
  })
  it('never moves the page the other way', () => {
    expect(howFar(90, 700, 100, 500)).toBe(0)
  })
})
