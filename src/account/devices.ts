// For the tests only: the app signed in, on as many devices and in as many windows as a test needs, against the
// stand-in server.

import { vi } from 'vitest'
import { fakeDevice } from '../platform/fakeDevice'
import { browser, fakeLocks, type fakeServer } from './fakeServer'

export const A = 'aaaaaaaa-0000-4000-8000-00000000000a'
export const B = 'bbbbbbbb-0000-4000-8000-00000000000b'

const RealChannel = globalThis.BroadcastChannel
const NAMES = ['indexedDB', 'IDBKeyRange', 'localStorage', 'window', 'document', 'BroadcastChannel', 'location', 'history', 'navigator'] as const
let n = 0

/** Another device altogether, with a database of its own: its windows talk only to each other. `pick` goes back to it from another. */
export function newDevice() {
  const d = fakeDevice()
  browser()
  const mine = ++n
  vi.stubGlobal(
    'BroadcastChannel',
    class extends RealChannel {
      constructor(name: string) {
        super(`${mine}/${name}`)
      }
    },
  )
  vi.stubGlobal('navigator', { locks: fakeLocks() })
  const all = globalThis as unknown as Record<string, unknown>
  const was = Object.fromEntries(NAMES.map((k) => [k, all[k]]))
  return Object.assign(d, { pick: () => Object.entries(was).forEach(([k, v]) => vi.stubGlobal(k, v)) })
}
export type Device = ReturnType<typeof newDevice>

export const signIn = (s: ReturnType<typeof fakeServer>, id: string, d: Device) => d.words.set('eproject-account', JSON.stringify(s.sessionOf(id)))

/** The page opened on the device in use: what Gate does, without the drawing of it. */
export async function page() {
  vi.resetModules()
  const api = await import('./api')
  const { useAccount } = await import('./state')
  const store = await import('../model/store')
  const { setSpaceOf } = await import('../platform/storage')
  const sync = await import('./sync')
  await api.begin()
  const { phase, me } = useAccount.getState()
  if (phase === 'in' && me) {
    setSpaceOf(me.id)
    await store.useStore.getState().init()
  }
  return { api, sync, store, useStore: store.useStore, useAccount, st: () => store.useStore.getState(), who: () => useAccount.getState() }
}
export type Page = Awaited<ReturnType<typeof page>>

export async function addPicture(p: Page, id: string) {
  const { putPicture } = await import('../platform/pictures')
  const { addPhoto } = await import('../model/photos')
  await putPicture(id, 'data:image/jpeg;base64,AAAA')
  p.st().mutate((x) => void addPhoto(x, { id, w: 10, h: 10, on: { t: 'job' } }))
}
