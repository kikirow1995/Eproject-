// What a customer has explained step by step, as it goes with what they ask for: its pictures are put with the request, for
// whoever it is sent to; and found there again, on any device, by whoever is looking at it.

import { readExplain, toSend } from '../model/explain'
import type { Explain, ID } from '../model/types'
import { gatherPictures, getPicture } from '../platform/pictures'
import { db } from './api'
import type { Request } from './asks'
import { FILES, withRequest } from './sync'

const pathOf = (request: ID, pic: ID) => `requests/${request}/${pic}.jpg`

/** What came with a request, where anything did. From then on its pictures can be shown like any other. */
export function toldIn(r: Pick<Request, 'id' | 'explain'>): Explain | undefined {
  const e = readExplain(r.explain)
  if (e) withRequest(r.id, e.steps.map((s) => s.pic))
  return e
}

/** The pictures that go with it, put with the request. One that has gone already stays as it is: a picture is never changed. */
export async function sendPictures(request: ID, e: Explain, had?: Explain): Promise<void> {
  const there = new Set(had?.steps.map((s) => s.pic))
  for (const s of e.steps) {
    if (there.has(s.pic)) continue
    const data = await getPicture(s.pic)
    if (!data) throw new Error('One of the pictures is not on this device any more. Take that step out and send it again.')
    const { error } = await db.storage.from(FILES).upload(pathOf(request, s.pic), await (await fetch(data)).blob(), { contentType: 'image/jpeg' })
    if (error && !/exist/i.test(error.message)) throw new Error(`A picture could not be sent: ${error.message}`)
  }
}

/** As it is kept with the request. */
export const asSent = toSend

/** Everything of it on this device, so that it can go on a job and stay there. */
export async function takePictures(e: Explain): Promise<void> {
  await gatherPictures(e.steps.map((s) => s.pic))
}

/** The files of a request, for when it is taken back. */
export const filesOf = (r: Pick<Request, 'id' | 'files' | 'explain'>): string[] => [...r.files.map((f) => f.path), ...(readExplain(r.explain)?.steps ?? []).map((s) => pathOf(r.id, s.pic))]
