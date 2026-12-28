// How both halves of keeping the two sides the same (certiphaseLink.ts, certiphaseRedraw.ts) get at what is there and here.

import { DEMO_ID } from '../model/demoid'
import { migrate, useStore } from '../model/store'
import type { ID, Project, ProjectMeta } from '../model/types'
import { storage } from '../platform/storage'
import { db } from './api'
import { everything } from './sync'

export const fine = <T>(r: { data: T; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}
export const table = <T>(name: string, cols: string) => everything<T>((a, b) => db.from(name).select(cols).order('id').range(a, b))

/** The company's own jobs here: not one that somebody else has shared, nor the example. */
export const mine = (): ProjectMeta[] => useStore.getState().index.filter((m) => !m.sharedBy && !m.from && m.id !== DEMO_ID)

/** A job here with everything in it, whether or not it is the one that is open. */
export async function jobAt(id: ID): Promise<Project | undefined> {
  const now = useStore.getState()
  const open = now.own ?? now.project
  if (open?.id === id) return open
  const raw = await (await storage()).get<Project>(`project:${id}`).catch(() => undefined)
  return raw && migrate(raw)
}

const BUCKET = 'certiphase'
export const putThere = async (path: string, pdf: Blob): Promise<void> => void fine(await db.storage.from(BUCKET).upload(path, pdf, { contentType: 'application/pdf', upsert: true, cacheControl: '31536000' }))
export const takeFrom = async (path: string): Promise<Blob> => fine(await db.storage.from(BUCKET).download(path)) as Blob
