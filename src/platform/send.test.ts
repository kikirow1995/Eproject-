import { describe, expect, it } from 'vitest'
import { whatsApp } from './send'

const at = (phone?: string) => whatsApp('Hello & welcome', phone).match(/^https:\/\/wa\.me\/(\d*)\?text=Hello%20%26%20welcome$/)?.[1]

describe('words sent by WhatsApp', () => {
  it('go to a mobile, however it was typed', () => {
    for (const x of ['07700 900123', '07700-900-123', '+44 7700 900123', '+44 (0)7700 900123', '0044 7700 900123', '447700900123']) expect([x, at(x)]).toEqual([x, '447700900123'])
    expect(at('+353 85 012 3456')).toBe('353850123456')
  })
  it('ask there who they are for, where the number is not one it could go to', () => {
    for (const x of ['', undefined, '01632 960100', '+44 1632 960100', '07700 900123 / 01632 960100', '999', 'ask at the shop']) expect([x, at(x)]).toEqual([x, ''])
  })
  it('keep their lines, and the link in them', () => {
    const words = 'Hello Sam,\n\nHere it is: https://made-up.example/films/home/?a=1&b=2'
    expect(new URL(whatsApp(words, '07700 900123')).searchParams.get('text')).toBe(words)
  })
})
