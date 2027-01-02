// For the tests: the practice company, with somebody of it at work in the app, and the AI doing what it is asked to on their sign-in. What
// the account would refuse is refused here too, by the rules that the database has.

import { vi } from 'vitest'
import type { Lot, SentOne, Told } from '../../certiphase/ai'
import type { Op } from '../../certiphase/data/rules'
import { Refused } from '../../certiphase/data/backend'
import type { All, ID } from '../../certiphase/model/types'

vi.mock('../../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))

/** `name`: 'boss' for the creator, or the first name of somebody who works there. What goes on at the company goes by the day, so it is the same one each time: a Friday evening, unless another is asked for. */
export async function atWork(name: string, on = '2027-01-01T20:30:00Z') {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(on), shouldAdvanceTime: true })
  vi.stubGlobal('window', { setTimeout: () => 0, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1200, innerHeight: 800 })
  // a picture is as good as made smaller the moment that it is asked for
  vi.stubGlobal('Image', class {
    naturalWidth = 800
    naturalHeight = 600
    onload?: () => void
    set src(_: string) {
      queueMicrotask(() => this.onload?.())
    }
  })
  const canvas = () => ({ width: 0, height: 0, getContext: () => ({ fillRect() {}, drawImage() {} }), toBlob: (to: (b: Blob) => void) => to(new Blob(['small'], { type: 'image/jpeg' })) })
  vi.stubGlobal('document', { createElement: canvas, documentElement: { classList: { contains: () => false } }, hidden: false, addEventListener() {}, removeEventListener() {} })
  const { company } = await import('../../try/team/company')
  const { backendFor } = await import('../../try/team/backend')
  const { start, stop, sync, useCp } = await import('../../certiphase/data/store')
  const { run, takeBack } = await import('../../certiphase/ai')
  const world = company(new Date())
  const who = Object.values(world.all.staff).find((s) => (name === 'boss' ? s.boss : s.name.startsWith(name)))!
  const me = { id: who.id, name: who.name, email: 'made@up.example', boss: who.boss }
  /** What the account is to do in place of what it is sent: have no signal, or refuse it. */
  const account: { gone?: boolean; refuses?: (c: Op) => string | undefined } = {}
  const theirs = backendFor(world, me, () => false)
  const cut = () => {
    if (account.gone) throw new TypeError('Failed to fetch')
  }
  await start({
    me,
    backend: {
      ...theirs,
      pull: async (...x: Parameters<typeof theirs.pull>) => (cut(), theirs.pull(...x)),
      send: async (c: Op) => {
        cut()
        const no = account.refuses?.(c)
        if (no) throw new Refused(no)
        return theirs.send(c)
      },
    },
  } as never)
  const lots: Lot[] = [{ done: [] }]
  const sent: SentOne[][] = []
  const files = new Map<string, Blob>()
  const means = { sent: async () => sent, file: async (key: string) => files.get(key), look: async (of: { says: string }[]) => of.map((x) => ({ data: x.says })) }
  const all = (): All => useCp.getState().all
  return {
    world, me, lots, account, sync, all,
    state: () => useCp.getState(),
    /** They ask for something else. */
    asks: () => void lots.push({ done: [] }),
    /** They send some pictures, each called this. */
    send: (...names: string[]) => {
      sent.unshift(names.map((n, i) => ({ key: n, n: i + 1, name: n, label: '', note: '' })))
      for (const n of names) files.set(n, new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }))
    },
    run: (tool: string, x: Record<string, unknown> = {}): Promise<Told> => run(tool, x, means, lots),
    undo: () => takeBack(lots),
    person: (n: string): ID => Object.values(all().staff).find((s) => s.name.startsWith(n))!.id,
    stop: () => {
      stop()
      vi.useRealTimers()
    },
  }
}
export type AtWork = Awaited<ReturnType<typeof atWork>>
/** The first reference in an answer. */
export const refIn = (x: Told, letter = '[a-z]'): string => new RegExp(`\\b${letter}:[0-9a-f-]{6,}`).exec(x.text)?.[0] ?? ''
/** A day so many from now. */
export const day = (n: number): string => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
