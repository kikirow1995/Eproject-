import { describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { mayBeAbsent } from './absent'
import { pickOf } from './forms'
import { chkKey, codedSchedule, itemLabel } from './schema'

describe('what a job may not have, on the schedules of a condition report', () => {
  const p = newProject('Flat')
  const on = (pick: string) => {
    const form = pickOf(pick)!
    const sec = codedSchedule(form)!
    return { form, sec, list: mayBeAbsent(form, sec, {}, p) }
  }

  it('is asked of the long one and the short one alike, each by the lines it has itself', () => {
    for (const pick of ['eicr', 'eicr:rented', 'eicr:full']) {
      const { sec, list } = on(pick)
      expect(list.map((x) => x.what), pick).toEqual(expect.arrayContaining(['battery', 'bath or shower room', 'RCD', 'AFDD']))
      for (const x of list) for (const no of x.items) expect(sec.items.some((i) => i.no === no && !i.head), `${pick} ${no}`).toBe(true)
    }
    // recessed lights have lines of their own on the long one only
    expect(on('eicr').list.some((x) => x.what === 'recessed downlighters')).toBe(false)
    expect(on('eicr:full').list.find((x) => x.what === 'recessed downlighters')?.says).toEqual(['9.7.1', '9.7.2', '9.7.3', '9.7.4'])
  })

  it('takes in every line of the parts that only some installations have, and says them by the numbers they have there', () => {
    const { sec, list } = on('eicr:full')
    const under = (part: string) => sec.items.filter((x) => !x.head && (x.as ?? x.no).startsWith(`${part}.`)).map((x) => x.no)
    const marked = new Set(list.flatMap((x) => x.items))
    for (const part of ['2', '10', '11', '12', '13']) for (const no of under(part)) expect(marked.has(no), `${part}: ${no}`).toBe(true)
    expect(list.find((x) => x.what === 'bath or shower room')!.says[0]).toBe('10.1')
    for (const x of list) expect(x.says).toEqual(x.items.map((no) => itemLabel(no, sec.items)))
  })

  it('leaves out what is recorded already, and whatever the job does have', () => {
    const { form, sec } = on('eicr:full')
    expect(mayBeAbsent(form, sec, { [chkKey(sec.id, '9.1')]: '✓' }, p).some((x) => x.what === 'battery')).toBe(false)
    const lit = { ...p, points: [{ kind: 'downlight' }] } as unknown as typeof p
    expect(mayBeAbsent(form, sec, {}, lit).some((x) => x.what === 'recessed downlighters')).toBe(false)
  })
})
