import { describe, expect, it } from 'vitest'
import { wheelMoves } from './along'

const mouse = (down: number) => ({ down, across: 0, steps: -down })
const row = { left: 0, most: 300, inPage: true, gap: Infinity, same: false }

describe('a mouse wheel over a row that runs on to the side', () => {
  it('moves the row, to its end and back', () => {
    expect(wheelMoves(mouse(120), row)).toBe('row')
    expect(wheelMoves(mouse(120), { ...row, left: 240, gap: 40, same: true })).toBe('row')
    expect(wheelMoves(mouse(-120), { ...row, left: 300 })).toBe('row')
  })
  it('does not send the page off once the row is at its end, until it is turned again', () => {
    expect(wheelMoves(mouse(120), { ...row, left: 300, gap: 40, same: true })).toBe('none')
    expect(wheelMoves(mouse(120), { ...row, left: 300, gap: 900, same: true })).toBe('page')
    expect(wheelMoves(mouse(-120), row)).toBe('page')
  })
  it('leaves a page that is on its way to go on, whatever comes under the pointer', () => {
    expect(wheelMoves(mouse(120), { ...row, gap: 60 })).toBe('page')
    expect(wheelMoves(mouse(120), { ...row, gap: 800 })).toBe('row')
  })
  it('leaves a trackpad to the page, and to the row where there is no page to move', () => {
    const two = { down: 7, across: 1, steps: -21 }
    expect(wheelMoves(two, row)).toBe('page')
    expect(wheelMoves(two, { ...row, inPage: false })).toBe('row')
    // sideways it moves the row already
    expect(wheelMoves({ down: 2, across: 30, steps: 0 }, { ...row, inPage: false })).toBe('page')
  })
})
