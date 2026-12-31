// How both halves of keeping the two sides the same (certiphaseLink.ts, certiphaseRedraw.ts) get at what is there and here.

import { isExample } from '../model/demoid'
import { withJob } from '../model/job'
import { migrate, useStore } from '../model/store'
import type { ID, Project, ProjectMeta } from '../model/types'
import { storage } from '../platform/storage'
import { db } from './api'
import { useAccount } from './state'
import { everything, syncNow } from './sync'

export const fine = <T>(r: { data: T; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}
export const table = <T>(name: string, cols: string) => everything<T>((a, b) => db.from(name).select(cols).order('id').range(a, b))

/** The company's own jobs here: not one that somebody else has shared, nor anything made up. */
export const mine = (): ProjectMeta[] => useStore.getState().index.filter((m) => !m.sharedBy && !m.from && !isExample(m))

/** A job here with everything in it, whether or not it is the one that is open. */
export async function jobAt(id: ID): Promise<Project | undefined> {
  const now = useStore.getState()
  const open = now.own ?? now.project
  if (open?.id === id) return open
  const raw = await (await storage()).get<Project>(`project:${id}`).catch(() => undefined)
  await withJob()
  return raw && migrate(raw)
}

/**
 * What has become of a job that one there is linked to, where it is not here. Whichever device it was made on may only just have sent
 * it, or have it still to send, and the link gets there first: only the account can say that one has been deleted.
 */
export async function lostJob(id: ID): Promise<'deleted' | 'unsent' | 'coming'> {
  const ask = async () => {
    const line = fine(await db.from('jobs').select('deleted_at').eq('firm_id', useAccount.getState().me?.firm?.id ?? '').eq('id', id).maybeSingle()) as { deleted_at: string | null } | null
    return !line ? 'unsent' : line.deleted_at ? 'deleted' : 'coming'
  }
  const is = await ask()
  if (is !== 'coming') return is
  // it is fetched now, and not at the next time round. One that was deleted here a moment ago is told of in the same go
  await syncNow()
  return ask()
}

const BUCKET = 'certiphase'
export const putThere = async (path: string, pdf: Blob): Promise<void> => void fine(await db.storage.from(BUCKET).upload(path, pdf, { contentType: 'application/pdf', upsert: true, cacheControl: '31536000' }))
/** For one that is filed there and that the account has lost. One that it has is left alone. */
export async function putBack(path: string, pdf: Blob): Promise<void> {
  const at = path.lastIndexOf('/')
  const name = path.slice(at + 1)
  const files = db.storage.from(BUCKET)
  // not sure, or not to be had just now: it is no part of what was asked for
  const { data } = await files.list(path.slice(0, at), { search: name }).catch(() => ({ data: null }))
  if (!data || data.some((f) => f.name === name)) return
  await files.upload(path, pdf, { contentType: 'application/pdf', upsert: false, cacheControl: '31536000' }).catch(() => {})
}
export const takeFrom = async (path: string): Promise<Blob> => fine(await db.storage.from(BUCKET).download(path)) as Blob
