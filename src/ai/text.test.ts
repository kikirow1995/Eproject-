import { describe, expect, it } from 'vitest'
import { bitsOf, blocksOf, inPence } from './text'

const flat = (t: string) => blocksOf(t).map((b) => ('items' in b ? `${b.t}${b.t === 'ol' ? b.from : ''}: ${b.items.map((i) => '>'.repeat(i.deep) + i.bits.map((x) => (x.b ? `[${x.s}]` : x.s)).join('')).join(' | ')}` : `${b.t}: ${b.bits.map((x) => (x.b ? `[${x.s}]` : x.s)).join('')}`))

describe('what the AI writes', () => {
  it('comes apart into paragraphs, lists and what is in bold', () => {
    expect(flat('I have built it.\n\nHave a look at:\n- the **hall**\n- the stairs\n\n1. Press **Undo**\n2. Try again')).toEqual(['p: I have built it.', 'p: Have a look at:', 'ul: the [hall] | the stairs', 'ol1: Press [Undo] | Try again'])
  })
  it('keeps a list together over an empty line, and what goes on under one of its lines', () => {
    expect(flat('- one\n\n- two\n  and more\n  - deeper')).toEqual(['ul: one | two and more | >deeper'])
    expect(flat('3. third\n4. fourth')).toEqual(['ol3: third | fourth'])
  })
  it('shows headings, code and links as words, and never as something to press', () => {
    expect(flat('## What I did\nSee [this page](https://example.test/x?y=1) and `Undo`.')).toEqual(['h: What I did', 'p: See this page (https://example.test/x?y=1) and Undo.'])
    expect(flat('one\n\n---\n\ntwo')).toEqual(['p: one', 'p: two'])
  })
  it('does not take a sum or a size for something else', () => {
    expect(bitsOf('It is 3 * 4 * 2.4 m, and 2.5*10').map((b) => b.s).join('')).toBe('It is 3 * 4 * 2.4 m, and 2.5*10')
    expect(bitsOf('that is *very* likely').map((b) => b.s).join('')).toBe('that is very likely')
  })
  it('has bold that is still being written in bold already, with no stars to be seen', () => {
    expect(bitsOf('Go to **Peo')).toEqual([{ s: 'Go to ' }, { s: 'Peo', b: true }])
  })
  it('says what something came to', () => {
    expect([0, 0.3, 3.4, 99.6, 124].map(inPence)).toEqual(['nothing', 'less than 1p', '3p', '£1', '£1.24'])
  })
})
