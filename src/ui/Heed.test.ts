// How a circuit comes out once somebody has looked at what the app says of it: the page of circuits and the list on Notes are not to say
// opposite things of the same one.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { calcAll } from '../elec/calc'
import { sortFaults, stillOpen, type Fault } from '../elec/faults'
import { tickFaults } from '../features/answer'
import { buildDemo } from '../model/demo'
import type { Project } from '../model/types'
import { allFine, CircuitChip } from './Heed'

/** A house where the cable of one circuit is far too long for what it carries. */
function long() {
  const p = buildDemo()
  const c = p.circuits.find((x) => x.kind === 'ring')!
  Object.assign(c, { lengthOverride: 400, ocpd: { ...c.ocpd, rating: 63 } })
  return { p, id: c.id }
}
const now = (p: Project, id: string) => calcAll(structuredClone(p)).get(id)!
const own = (p: Project, id: string) => sortFaults(structuredClone(p)).on.filter((f) => f.circuitId === id && f.level !== 'info')
const chip = (p: Project, id: string) => renderToStaticMarkup(createElement(CircuitChip, { p, r: now(p, id) }))
const says = (p: Project, list: Fault[], why?: string, by?: string) => tickFaults(p, list, by, why)

describe('a circuit that does not come out', () => {
  it('is not red any more once all of it has been looked at and is right as it is', () => {
    const { p, id } = long()
    expect(now(p, id).status).toBe('fail')
    expect(chip(p, id)).toContain('Fail')
    const list = own(p, id)
    expect(list.length).toBeGreaterThan(1)
    // with one of them left it is as it was
    says(p, list.slice(1), 'It is to be changed for a bigger one.', 'Sam Carter')
    expect(allFine(p, now(p, id), sortFaults(structuredClone(p)))).toBeUndefined()
    says(p, list, 'It is to be changed for a bigger one.', 'Sam Carter')
    expect(stillOpen(own(p, id))).toBe(0)
    expect(allFine(p, now(p, id), sortFaults(structuredClone(p)))).toMatchObject({ by: 'Sam Carter', why: 'It is to be changed for a bigger one.' })
    // and the same before the whole list has been worked out, with who said so and why behind the word
    expect(chip(p, id)).toMatch(/title="Checked by Sam Carter, .*: It is to be changed for a bigger one\."[^>]*>Checked</)
    expect(now(p, id).status).toBe('fail')
  })

  it('is, where nobody said why, where it is no longer as it was, and where it was written up', () => {
    const { p, id } = long()
    says(p, own(p, id))
    const lots = () => sortFaults(structuredClone(p))
    expect([allFine(p, now(p, id), lots()), allFine(p, now(p, id))]).toEqual([undefined, undefined])
    says(p, own(p, id), 'It is to be changed.')
    expect(allFine(p, now(p, id), lots())).toBeTruthy()
    p.circuits.find((c) => c.id === id)!.lengthOverride = 900
    expect([allFine(p, now(p, id), lots()), allFine(p, now(p, id))]).toEqual([undefined, undefined])

    const two = long()
    const list = own(two.p, two.id)
    says(two.p, list, 'It is to be changed.')
    two.p.observations.push({ id: 'o', code: 'C2', text: 'The cable is too small.', from: list[0].key } as Project['observations'][number])
    expect(allFine(two.p, now(two.p, two.id), sortFaults(structuredClone(two.p)))).toBeUndefined()
  })

  it('says as before that it passes, or is not wired', () => {
    const p = buildDemo()
    for (const r of calcAll(p).values()) if (r.status === 'pass' || r.status === 'open') expect(allFine(p, r)).toBeUndefined()
  })
})
