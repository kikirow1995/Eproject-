// One of the app's own builds opened: to look round with nothing of it kept, or a copy of it put among the person's own jobs.

import { storage } from '../../platform/storage'
import { putPicture } from '../../platform/pictures'
import { nowIso, uid } from '../ops'
import { shareFor } from '../share'
import { type Target, useStore } from '../store'
import type { ID, Project } from '../types'
import { CARTER } from './carter'
import { type Example, exampleOf, type Made } from './index'

const asData = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(b)
  })

/** Its photos, put on this device. They come with the app (public/demos) and are only fetched for a build that is opened. One that cannot be had is left out, and looked for again the next time. */
export async function photosOf({ pics }: Pick<Made, 'pics'>): Promise<void> {
  const kv = await storage()
  await Promise.all(
    Object.entries(pics).map(async ([id, file]) => {
      try {
        if (await kv.get(`photo:${id}`)) return
        const r = await fetch(`demos/${file}`)
        const b = await r.blob()
        // where there is no such file, some hosts send the front page in place of it
        if (r.ok && b.type.startsWith('image/')) await putPicture(id, await asData(b))
      } catch {
        // no signal, or no room for it
      }
    }),
  )
}

/** Nobody waits longer than this for photos: they are further in, and most people look at the building first. */
const LONG = 2500
const soon = (p: Promise<void>) => Promise.race([p, new Promise<void>((r) => setTimeout(r, LONG))])

/** The papers and certificates on a build are those of the company that did the work, which is made up as well, and not of whoever is looking. */
export const theirs = (p: Project): Project => ({ ...p, from: { firm: 'example', id: p.id, name: CARTER.name, company: CARTER } })

export interface OpenAs {
  /** As the client it was made for sees it. */
  asThey?: boolean
  /** Straight to something on it. What anything goes by is new each time one is made, so it is looked for on the build. */
  to?: (p: Project) => Target | undefined
  walk?: boolean
}

/** Look round one. It is no job of anybody's, and none of it is saved: it is gone when it is left. */
export async function openExample(id: Example['id'], { asThey, to, walk }: OpenAs = {}): Promise<void> {
  const made = await exampleOf(id).make()
  await soon(photosOf(made))
  const { lookAt, viewAsClient, setUi } = useStore.getState()
  const at = to?.(made.p)
  await lookAt(theirs(made.p), at, walk)
  if (made.p.kind === 'site') {
    // nothing on it can be laid out, so it opens as one that was shared does, and on the road with every plot round it
    const grounds = made.p.buildings.find((b) => b.grounds)
    setUi({ tool: 'select', ...(!at && grounds ? { buildingId: grounds.id, levelId: grounds.levels[0].id } : {}) })
  }
  if (asThey) await viewAsClient(true, shareFor(made.p))
}

/** What a copy goes by, so that every list says what it is: “Example — 8 Orchard Road”, and a number after it for one more. */
function nameFor(p: Project): string {
  const name = /^Example/.test(p.name) ? p.name : `Example — ${p.name}`
  const had = new Set(useStore.getState().index.map((m) => m.name))
  if (!had.has(name)) return name
  let n = 2
  while (had.has(`${name} (${n})`)) n++
  return `${name} (${n})`
}

/** Whoever is on a copy that is kept is made up and is not to be reached from it, by a slip or otherwise: they keep their name and lose their phone and email, on the job and on what was made out to them. */
const outOfReach = (p: Project): Project => ({
  ...p,
  client: { ...p.client, phone: '', email: '' },
  certificates: p.certificates.map((c) => ({ ...c, data: Object.fromEntries(Object.entries(c.data).filter(([k]) => !/^(client|owner)(Phone|Mobile|Email)$/.test(k))) })),
})

/** One for somebody to keep and change. */
export async function freshExample(id: Example['id']): Promise<Project> {
  const made = await exampleOf(id).make()
  await soon(photosOf(made))
  return { ...outOfReach(made.p), name: nameFor(made.p) }
}

/** A copy of the one that is being looked at, kept among the person's own jobs and opened. It is marked for what it is (see `isExample`), so it stays on this device and counts for nothing. */
export async function keepCopy(): Promise<ID | undefined> {
  const s = useStore.getState()
  const at = s.own ?? s.project
  if (!at?.example) return undefined
  const now = nowIso()
  const p: Project = { ...outOfReach(structuredClone(at)), id: uid(), name: nameFor(at), created: now, updated: now }
  await s.importProject(p)
  // the strip over it has room for all of this only on a large screen
  s.toast('This copy is among your own builds, to try things on. It stays on this device, and nothing on it counts as yours.', 7000)
  return p.id
}
