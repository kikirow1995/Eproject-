// What the list of certificates says of a report that is past its day, to a customer whose place has been tested since.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { useTested } from '../account/tested'
import { newProject } from '../model/ops'
import { useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { CertsTab } from './CertsTab'

const report = { id: 'old', formId: 'eicr', number: 'EICR-0041', status: 'issued', created: '', updated: '', firstIssued: '2021-12-28', issued: '2021-12-28', data: { nextInspectionDate: '2026-12-28' } } as Certificate
/** All that it says, in a customer's copy or on the job itself. `tested`: what their first page has to say of when the next is due. */
const says = (shared: boolean, tested: Record<string, string>): string => {
  // what is drawn into a string is drawn from what the stores began with
  Object.assign(useStore.getInitialState(), { project: { ...newProject('3 Mill Lane'), certificates: [report], ...(shared && { shared: { at: '2026-12-19', by: { name: 'Carter Electrical', phone: '', email: '', website: '', logo: '' } } }) } })
  const had = useTested.getInitialState()
  for (const id of Object.keys(had)) delete had[id]
  Object.assign(had, tested)
  return renderToStaticMarkup(createElement(CertsTab)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
}

describe('a report that is past its day', () => {
  beforeAll(() => void vi.useFakeTimers({ now: Date.parse('2026-12-31T12:00:00Z'), toFake: ['Date'] }))
  afterAll(() => void vi.useRealTimers())

  it('says that the next was due, and wants looking at', () => {
    expect(says(true, {})).toMatch(/Needs attention.*Next was due 28 Dec 2026/)
  })
  it('says what their first page does where the place has been tested since', () => {
    const now = says(true, { old: '2031-12-31' })
    expect(now).toContain('Tested since. Next due 31 Dec 2031. The new report has not been shared with you yet')
    expect(now).not.toMatch(/Needs attention|was due/)
  })
  it('says so to nobody but the customer', () => {
    expect(says(false, { old: '2031-12-31' })).toMatch(/Needs attention.*Next was due 28 Dec 2026/)
  })
})
