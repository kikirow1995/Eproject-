// The customers in the Certiphase part, for the rest of the app to offer beside its own, and how the two are getting on
// with being kept the same. It is small, as every place where a customer is picked asks for it. Only for the creator.

import { create } from 'zustand'
import type { Client as Row, ID as RowId } from '../certiphase/model/types'
import type { Linked } from '../certiphase/host'
import { BOXES, clientsOf, nameKey, type Client } from '../model/party'
import { isAside, useStore } from '../model/store'
import type { ID, ProjectMeta } from '../model/types'
import { accountsOn } from './config'
import { useAccount } from './state'

export type Theirs = Pick<Row, 'id' | 'name' | 'phone' | 'phone2' | 'email' | 'address' | 'postcode' | 'archived'>
export const resting = (): Linked => ({ busy: false, clients: 0, certs: 0, left: 0, unnamed: 0, bare: 0, failed: 0, gone: 0 })

/** `who`: whose list it is. Nobody else who signs in here is shown it. */
export const useTheirs = create<{ who?: ID; list: Theirs[]; at: Linked }>(() => ({ list: [], at: resting() }))

const boss = () => {
  const me = useAccount.getState().me
  return me?.role === 'creator' && !me.madeUp ? me.id : undefined
}
export function setTheirs(list: Theirs[]): void {
  const who = boss()
  if (who) useTheirs.setState({ who, list })
}
export const putAt = (at: Partial<Linked>): void => useTheirs.setState((s) => ({ at: { ...s.at, ...at } }))

/** The ones that part of the app has on the device, until the account has been asked. */
export async function readTheirs(): Promise<void> {
  const who = boss()
  if (!who || useTheirs.getState().who === who) return
  const kept = await import('../certiphase/data/kv').then((m) => m.onDevice(who).get<Record<RowId, Theirs>>('base:clients')).catch(() => undefined)
  if (kept && useTheirs.getState().who !== who) setTheirs(Object.values(kept))
}

/** The ones there with the ones here: what is not known of somebody here is filled in, and whoever there is no job for yet comes after. */
export function withTheirs(list: readonly Client[], theirs: readonly Theirs[]): Client[] {
  if (!theirs.length) return [...list]
  const rows = new Map<string, Theirs>()
  for (const r of theirs) if (nameKey(r.name) && !(rows.has(nameKey(r.name)) && r.archived)) rows.set(nameKey(r.name), r)
  const as = (r: Theirs): Client => ({ name: r.name.trim(), phone: r.phone || r.phone2, email: r.email, address: r.address, postcode: r.postcode, jobs: [], there: r.id })
  const known = new Set(list.map((c) => nameKey(c.name)))
  return [
    ...list.map((c) => {
      const r = rows.get(nameKey(c.name))
      if (!r) return c
      const x = as(r)
      const out: Client = { ...c, there: r.id }
      for (const b of BOXES) if (b !== 'address' && b !== 'postcode') out[b] ||= x[b]
      if (!c.address && !c.postcode) Object.assign(out, { address: x.address, postcode: x.postcode })
      return out
    }),
    ...[...rows].filter(([key, r]) => !known.has(key) && !r.archived).map(([, r]) => as(r)),
  ]
}

/** Everybody there is a job for on this list, and everybody there. Not in a demo: nobody real is in one. */
export const clientsIn = (index: readonly ProjectMeta[], theirs: readonly Theirs[] = useTheirs.getState().list): Client[] => withTheirs(clientsOf(index), accountsOn && !isAside() ? theirs : [])
/** The same, as things stand. */
export const allClients = (): Client[] => clientsIn(useStore.getState().index)
