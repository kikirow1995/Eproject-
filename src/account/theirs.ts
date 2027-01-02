// The customers in the Certiphase part, for the rest of the app to offer beside its own, which of the jobs there are drawn up
// here, and how the two are getting on with being kept the same. It is small, as every place where a customer is picked asks
// for it. Only for the creator, but for the jobs: the engineers who work for them have those on both sides as well.

import { create } from 'zustand'
import type { Doc } from '../certiphase/model/doc'
import type { Client as Row, ID as RowId, Scene } from '../certiphase/model/types'
import type { Linked } from '../certiphase/host'
import { BOXES, clientsOf, nameKey, type Client } from '../model/party'
import { isAside, useStore } from '../model/store'
import { type Listed, useListed } from '../model/testerlist'
import type { ID, ProjectMeta } from '../model/types'
import { accountsOn } from './config'
import { inEProject, onTeam, useAccount } from './state'

export type Theirs = Pick<Row, 'id' | 'name' | 'phone' | 'phone2' | 'email' | 'address' | 'postcode' | 'archived'>
/** A job there that is one here. `says`: how it stands, in a few words. */
export interface TheirJob {
  id: RowId
  number: string
  title: string
  eproject: ID
  says: string
  /** The job on that build that it was made for, and no more than that. */
  explain?: ID
  cancelled?: true
  done?: true
  /** It has been archived there, and is kept as it was. */
  away?: true
}
export const resting = (): Linked => ({ busy: false, clients: 0, certs: 0, left: 0, stuck: [], gone: 0 })

const NO_DOCS: readonly Doc[] = []
/** `who` and `whose`: whose list of customers and of jobs it is. Nobody else who signs in here is shown it. `scenes`: which of those each of the jobs on the builds here is there, and `takes`: whether the account has a place for them yet. `team`: the names of everybody who works there. `docs`: every document there, for whoever can make them there. */
export const useTheirs = create<{ who?: ID; list: Theirs[]; whose?: ID; jobs: TheirJob[]; scenes: Readonly<Record<string, RowId>>; takes: boolean; team: readonly string[]; docs: readonly Doc[]; at: Linked }>(() => ({ list: [], jobs: [], scenes: {}, takes: false, team: [], docs: NO_DOCS, at: resting() }))

const boss = () => {
  const me = useAccount.getState().me
  return me?.role === 'creator' && !me.madeUp ? me.id : undefined
}
export function setTheirs(list: Theirs[]): void {
  const who = boss()
  if (who) useTheirs.setState({ who, list })
}
/** Whoever has the company's jobs on both sides: somebody on the team with an EProject of their own has other jobs in it. */
export const both = (): ID | undefined => {
  const me = useAccount.getState().me
  return me && !me.madeUp && onTeam(me) && inEProject(me) && (me.role === 'creator' || (me.role === 'engineer' && me.ours !== false)) ? me.id : undefined
}
export function setTheirJobs(jobs: TheirJob[]): void {
  const whose = both()
  const had = useTheirs.getState()
  if (whose && (had.whose !== whose || JSON.stringify(had.jobs) !== JSON.stringify(jobs))) useTheirs.setState({ whose, jobs })
}
const sceneKey = (build: ID, job: ID) => `${build} ${job}`
/** The scenes there, as far as says which job each of them is of. `place`: the account has been brought up to date with there being any. Put on a build before that, the mark that makes one a job there would be made nothing of. */
export function setTheirScenes(rows: readonly Pick<Scene, 'eproject' | 'explain' | 'job_id'>[], place: boolean): void {
  const scenes = both() ? Object.fromEntries(rows.map((r) => [sceneKey(r.eproject, r.explain), r.job_id])) : {}
  const takes = place && !!both()
  const had = useTheirs.getState()
  if (had.takes !== takes || JSON.stringify(had.scenes) !== JSON.stringify(scenes)) useTheirs.setState({ scenes, takes })
}
/** Everybody who works there: a job on a build that one of them is named on is theirs there as well. */
export function setTheirTeam(names: readonly string[]): void {
  const team = both() ? [...new Set(names.map((x) => x.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)) : []
  if (useTheirs.getState().team.join('\n') !== team.join('\n')) useTheirs.setState({ team })
}
/** The documents there: the quotes, the invoices, the certificates and all that is uploaded to a job. Nobody is given any who cannot see them there. */
export const setTheirDocs = (list: readonly Doc[]): void => {
  const docs = both() && list.length ? list : NO_DOCS
  if (useTheirs.getState().docs !== docs) useTheirs.setState({ docs })
}
/** The job there that one on a build here is, or is a part of. */
export function jobFor(build: ID, job: ID): TheirJob | undefined {
  const id = useTheirs.getState().scenes[sceneKey(build, job)]
  return id ? jobsOf(build).find((j) => j.id === id) : undefined
}
/** The testers on the list of equipment there, for a certificate here to name. */
export const setTheirTesters = (list: Listed[]): void => void useListed.setState({ list: both() ? list : [] })
/** The jobs there that this one is, for whoever is signed in. */
const NONE: TheirJob[] = []
export function jobsOf(project: ID): TheirJob[] {
  const { whose, jobs } = useTheirs.getState()
  return whose && whose === both() && jobs.some((j) => j.eproject === project) ? jobs.filter((j) => j.eproject === project) : NONE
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
