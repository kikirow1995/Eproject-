import { describe, expect, it, vi } from 'vitest'
import { choices, chosen, EFFORTS, MODELS, nearest, type Open, USUAL } from '../../supabase/functions/_shared/models'
import { isOff, offWords, SKILLS, skillsOf } from '../../supabase/functions/_shared/skills'

vi.mock('./config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
const { isIn, onTheHouse, plain, setLevel, setModel, switchTo, usually } = await import('./aiPeople')
// @ts-expect-error it is for the server, and has no types
const server = (await import('../../supabase/ai/tools.mjs')) as Record<'TRADE' | 'CUSTOMER', { name: string }[]>
// @ts-expect-error nor has this
const team = (await import('../../supabase/ai/team.mjs')) as Record<'TEAM' | 'TEAM_BOSS', { name: string }[]>

const [opus, sonnet, haiku, fable] = MODELS.map((m) => m.id)
const ALL: Open = Object.fromEntries(MODELS.map((m) => [m.id, EFFORTS]))

describe('who has the AI', () => {
  const rules = { company: true, engineers: false, customers: false, staff: true }
  const ours = { id: 'a', kind: 'engineer', ours: true } as const
  const theirs = { id: 'b', kind: 'engineer', ours: false } as const
  const customer = { id: 'c', kind: 'customer', ours: false } as const
  it('is as it is for everybody like them', () => {
    expect([ours, theirs, customer].map((p) => usually(p, 'eproject', rules))).toEqual([true, false, false])
    // whoever works in the other app has it there by that, whatever they are in this one
    expect([ours, theirs, customer].map((p) => usually(p, 'certiphase', rules))).toEqual([true, true, true])
  })
  it('is only said of them by name where that is not how it is for the others, so that they go along with what is said of everybody', () => {
    expect(switchTo(ours, 'eproject', false, rules)).toEqual({ eproject: false })
    expect(switchTo(ours, 'eproject', true, rules)).toEqual({ eproject: null })
    expect(switchTo(customer, 'eproject', true, rules)).toEqual({ eproject: true })
    expect(switchTo(customer, 'certiphase', false, rules)).toEqual({ certiphase: false })
  })
  it('is paid for by the creator for whoever works for them, and for anybody else that they have said so of', () => {
    expect([onTheHouse(ours, plain('a')), onTheHouse(theirs, plain('b')), onTheHouse(theirs, { free: true })]).toEqual([true, false, true])
  })
  it('is spoken of for each of the two apps as soon as it does something there', () => {
    expect([isIn('eproject'), isIn('certiphase')]).toEqual([true, SKILLS.some((s) => s.side === 'certiphase')])
  })
})

describe('which Claude, and how hard it can think', () => {
  it('is all of it until something has been said', () => {
    for (const open of [null, undefined]) {
      const { models, efforts } = choices(open)
      expect(models).toEqual(MODELS)
      for (const m of MODELS) expect(efforts[m.id]).toEqual([...EFFORTS])
    }
  })
  it('is what is open and nothing else: a model with nothing in it is locked, and so is one that is not there', () => {
    const { models, efforts } = choices({ [opus]: ['medium', 'low'], [haiku]: [] })
    expect(models.map((m) => m.id)).toEqual([opus])
    expect(efforts).toEqual({ [opus]: ['low', 'medium'], [sonnet]: [], [haiku]: [], [fable]: [] })
    expect(choices({}).models).toEqual([])
  })
  it('is as near as can be to what was asked for', () => {
    expect(nearest(['low', 'high'], 'high')).toBe('high')
    // below it where there is one, so that nothing costs more than was meant, or else the least that there is
    expect(nearest(['low', 'high'], 'medium')).toBe('low')
    expect(nearest(['high', 'max'], 'low')).toBe('high')
    expect(nearest(['low', 'medium'], 'nonsense')).toBe(USUAL.effort)
    const open: Open = { [sonnet]: ['low'], [haiku]: ['medium', 'max'] }
    expect(chosen(open, haiku, 'high')).toEqual({ model: haiku, effort: 'medium' })
    // the one that was asked for is locked
    expect(chosen(open, fable, 'max')).toEqual({ model: sonnet, effort: 'low' })
    expect(chosen(ALL, 'made-up', 'max')).toEqual({ model: USUAL.model, effort: 'max' })
    expect(chosen({}, opus, 'low')).toBeUndefined()
  })
  it('is locked and opened a step at a time, and never so that there is none of it left', () => {
    const open: Open = { [opus]: ['low', 'medium'] }
    expect(setLevel(open, opus, 'high', true)).toEqual({ [opus]: ['low', 'medium', 'high'] })
    expect(setLevel(open, opus, 'low', false)).toEqual({ [opus]: ['medium'] })
    expect(setLevel({ [opus]: ['low'] }, opus, 'low', false)).toBeUndefined()
    expect(setLevel({ [opus]: ['low'], [haiku]: ['max'] }, opus, 'low', false)).toEqual({ [opus]: [], [haiku]: ['max'] })
    expect(setModel(open, opus, false)).toBeUndefined()
    // one that is opened can think as hard as the others can, or up to High
    expect(setModel(open, sonnet, true)).toEqual({ [opus]: ['low', 'medium'], [sonnet]: ['low', 'medium', 'high'] })
    expect(setModel({ [opus]: ['max'] }, sonnet, true)![sonnet]).toEqual([...EFFORTS])
    expect(setModel({ ...open, [haiku]: ['low'] }, opus, false)).toEqual({ [opus]: [], [haiku]: ['low'] })
    expect(open).toEqual({ [opus]: ['low', 'medium'] })
  })
})

describe('what it does for them', () => {
  it('is a list for each kind of person, each with a name of its own', () => {
    expect(new Set(SKILLS.map((s) => s.id)).size).toBe(SKILLS.length)
    for (const s of SKILLS) {
      expect(s.id).toMatch(/^[a-z_]+$/)
      expect([s.id, /^[A-Z]/.test(s.name), /[.]$/.test(s.name), s.says === undefined || /[.]$/.test(s.says)]).toEqual([s.id, true, false, true])
    }
    for (const who of ['trade', 'customer'] as const) expect(skillsOf('eproject', who).length).toBeGreaterThan(1)
    expect([skillsOf('certiphase', 'trade').length > 1, skillsOf('certiphase', 'customer'), isIn('certiphase')]).toEqual([true, [], true])
  })
  it('takes away what it does that with, and nothing that whoever has it is always to have', () => {
    const has = { trade: server.TRADE.map((t) => t.name), customer: server.CUSTOMER.map((t) => t.name) }
    for (const s of SKILLS.filter((x) => x.side === 'eproject')) for (const t of s.tools) expect([s.id, t, has[s.who].includes(t)]).toEqual([s.id, t, true])
    // every one of them that makes or changes something can be switched off
    const always = ['read_build', 'look', 'show', 'find', 'how', 'work_out', 'undo', 'builds', 'open_page', 'feedback']
    for (const who of ['trade', 'customer'] as const) {
      const off = new Set(skillsOf('eproject', who).flatMap((s) => s.tools))
      expect(has[who].filter((t) => !off.has(t) && !always.includes(t))).toEqual([])
    }
  })
  it('does the same for those who work in Certiphase, without a tool of the one app being taken for one of the other', () => {
    const has = team.TEAM.map((t) => t.name)
    for (const s of skillsOf('certiphase', 'trade')) for (const t of s.tools) expect([s.id, t, has.includes(t)]).toEqual([s.id, t, true])
    const off = new Set(skillsOf('certiphase', 'trade').flatMap((s) => s.tools))
    expect(has.filter((t) => !off.has(t)).sort()).toEqual(['cp_feedback', 'cp_find', 'cp_open', 'cp_read', 'cp_undo', 'work_out'])
    const there = new Set([...server.TRADE, ...server.CUSTOMER].map((t) => t.name))
    expect([...off].filter((t) => there.has(t))).toEqual([])
    expect([...team.TEAM, ...team.TEAM_BOSS].filter((t) => there.has(t.name) && t.name !== 'work_out')).toEqual([])
  })
  it('is off where it has been switched off, and is said in words', () => {
    expect([isOff('change', ['change']), isOff('note', ['change']), isOff('make', ['change']), isOff('change', []), isOff('change', undefined), isOff('look', SKILLS.map((s) => s.id))]).toEqual([true, true, false, false, false, false])
    expect(offWords(['quotes', 'certificates', 'not one'])).toEqual(['fill in certificates', 'write quotes and invoices'])
  })
})
