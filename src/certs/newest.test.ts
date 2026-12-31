import { describe, expect, it } from 'vitest'
import type { Certificate } from '../model/types'
import { FORM, layoutOf, onNewest } from './forms'
import { moves, movesSay } from './newest'
import { chkKey, partsOn, str } from './schema'
import { SECOND } from './second'

const cert = (formId: string, data: Record<string, unknown>, more: Partial<Certificate> = {}): Certificate => ({ id: 'c1', formId, number: 'X-1', status: 'draft', created: '', updated: '', data, ...more })
/** One of the form as it was, with every item of its lists ticked. */
const ticked = (id: string) => Object.fromEntries(SECOND[id]!.sections.flatMap((s) => (s.kind === 'checklist' ? s.items.filter((i) => !i.head).map((i) => [chkKey(s.id, i.no), '✓']) : [])))
const old = Object.keys(SECOND).filter((id) => layoutOf(cert(id, ticked(id))) === 2)

describe('moving a draft to the newest layout of its form', () => {
  it('is not offered where there is nothing to move: on the newest, issued, or copied', () => {
    expect(old.length).toBeGreaterThan(0)
    expect(moves(cert('eic', {}))).toBeUndefined()
    expect(moves(cert(old[0], {}))).toBeUndefined()
    expect(moves(cert(old[0], ticked(old[0]), { status: 'issued', laid: 2 }))).toBeUndefined()
    expect(moves(cert(old[0], ticked(old[0]), { from: { app: 'other', standard: 'BS 1' } as Certificate['from'] }))).toBeUndefined()
  })

  it('says beforehand what will come of it, and changes nothing by saying so', () => {
    for (const id of old) {
      const c = cert(id, { ...ticked(id), clientName: 'Sam Carter' })
      const as = JSON.stringify(c)
      const to = moves(c)!
      expect(JSON.stringify(c), id).toBe(as)
      const lost = onNewest(c)
      expect(to.again, id).toBe(lost)
      expect(to.over, id).toBeGreaterThanOrEqual(Object.keys(c.data).filter((k) => k.startsWith('chk:')).length)
      expect(to.off, id).not.toContain('Client')
      expect(c.data.clientName, id).toBe('Sam Carter')
    }
  })

  it('has every list with a tick on it on the certificate, and says what was chosen for that', () => {
    for (const id of old) {
      const c = cert(id, ticked(id))
      const says = moves(c)!.chosen
      onNewest(c)
      const on = new Set(partsOn(FORM[id], c.data).map((s) => s.id))
      for (const k of Object.keys(c.data)) if (k.startsWith('chk:')) expect(on.has(k.split(':')[1]), `${id} ${k}`).toBe(true)
      for (const [answers, label] of says) expect(FORM[id].sections.some((s) => s.kind === 'fields' && s.fields.some((f) => f.label === label && answers.every((x) => str(c.data[f.id]).includes(x)))), `${id} ${label}`).toBe(true)
    }
    // what somebody has chosen already stays
    const c = cert('fire-service', { ...ticked('fire-service'), visitCovers: 'Quarterly inspection of vented batteries' })
    onNewest(c)
    expect(str(c.data.visitCovers).split('; ')[0]).toBe('Quarterly inspection of vented batteries')
    expect(str(c.data.visitCovers).split('; ').length).toBeGreaterThan(1)
  })

  it('names the boxes with something in them that the newest has no place for', () => {
    for (const id of old) {
      const has = new Set(FORM[id].sections.flatMap((s) => (s.kind === 'fields' ? s.fields.map((f) => f.id) : [])))
      const gone = SECOND[id]!.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.filter((f) => !f.auto && !has.has(f.id)) : []))
      const data = { ...ticked(id), ...Object.fromEntries(gone.map((f) => [f.id, 'x'])) }
      expect(moves(cert(id, data))?.off, id).toEqual(expect.arrayContaining(gone.map((f) => f.label)))
      expect(moves(cert(id, ticked(id)))?.off, id).toEqual([])
    }
  })

  it('is said in plain words', () => {
    expect(movesSay({ over: 4, again: 0, off: [], chosen: [] })).toBe('What is filled in comes over.')
    expect(movesSay({ over: 4, again: 0, off: [], chosen: [[['Yearly test'], 'This visit covers']] })).toBe('What is filled in comes over. “Yearly test” is chosen under “This visit covers”, as that was gone through.')
    expect(movesSay({ over: 4, again: 0, off: [], chosen: [[['A', 'B'], 'C']] })).toContain('“A” and “B” are chosen under “C”')
    expect(movesSay({ over: 1, again: 2, off: [], chosen: [] })).toBe('What is filled in comes over. 1 of the 3 answers in its lists does too. The other 2 have no item of the same words there, so go through the lists again.')
    expect(movesSay({ over: 2, again: 1, off: [], chosen: [] })).toBe('What is filled in comes over. 2 of the 3 answers in its lists do too. The other has no item of the same words there, so go through the lists again.')
    expect(movesSay({ over: 0, again: 1, off: ['Bells', 'Log book'], chosen: [] })).toBe('What is filled in comes over. The answer in its lists has no item of the same words there, so go through the lists again. Not on it any more: Bells, Log book.')
    expect(movesSay({ over: 0, again: 3, off: [], chosen: [] })).toBe('What is filled in comes over. The 3 answers in its lists have no item of the same words there, so go through the lists again.')
  })
})
