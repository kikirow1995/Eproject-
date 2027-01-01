// What a customer has asked for, on the build that it is about: there it is a job like any other, with what they have shown and
// their photos, to be worked from and ticked off.

import { sameAddress } from '../model/address'
import { type Asked, askedJob, bringExplain } from '../model/explain'
import { uid } from '../model/ops'
import { pinPhotos } from '../model/photos'
import { readOnly, useStore } from '../model/store'
import type { ID, Project, ScenePhoto } from '../model/types'
import { OTHER, readWants, sayLine, wantLines } from '../model/wishes'
import { putPicture, readPicture } from '../platform/pictures'
import { fmtDate } from '../ui/kit'
import { db } from './api'
import type { Request, SentFile } from './requests'
import { FILES } from './sync'
import { takePictures, toldIn } from './told'

export const isPicture = (f: SentFile) => !/\.pdf$/i.test(f.path)
export async function fetchFiles(list: readonly SentFile[]): Promise<File[]> {
  const files: File[] = []
  for (const f of list) {
    const { data, error } = await db.storage.from(FILES).download(f.path)
    if (error || !data) throw new Error(`${f.name} could not be fetched just now.`)
    files.push(new File([data], f.name, { type: data.type || (isPicture(f) ? 'image/jpeg' : 'application/pdf') }))
  }
  return files
}

/** The note that something they asked for was, on a build that it went on before there were jobs. */
export const noteOf = (r: Pick<Request, 'id'>): ID => `ask-${r.id}`

/** All that they have said over and above what it is called. Where it is, only as far as the build that it goes on does not say so itself. */
const restOf = (r: Request, p: Project): string =>
  [r.done_by && `Done by ${r.done_by}${r.done_on ? `, ${fmtDate(r.done_on)}` : ''}`, r.visited_on && `Checked ${fmtDate(r.visited_on)}`, r.place && !sameAddress({ address: r.place }, { address: p.siteAddress, postcode: p.sitePostcode }) && `Where: ${r.place}`, ...wantLines(readWants(r.wants)).map(sayLine), r.details].filter(Boolean).join('\n')

/** Where they have put what they would like, for as much of it as has a storey here to stand on. */
const placesOf = (p: Project, r: Request) =>
  readWants(r.wants)
    .filter((w) => p.buildings.find((b) => b.id === w.buildingId)?.levels.some((l) => l.id === w.levelId))
    .map(({ buildingId, levelId, x, y, h, kind, words }) => ({ at: { buildingId, levelId, x, y, h }, ...(kind === OTHER ? {} : { kind }), ...(words?.trim() ? { say: words.trim() } : {}) }))

/** Photos that were sent as files, before they were shown scene by scene. */
async function photosIn(files: readonly SentFile[]): Promise<ScenePhoto[]> {
  const out: ScenePhoto[] = []
  for (const f of await fetchFiles(files)) {
    const pic = await readPicture(f, 1600, 0.82)
    const id = uid()
    await putPicture(id, pic.data)
    out.push({ id, w: pic.w, h: pic.h })
  }
  return out
}

/** What goes with what they have shown. */
const moreOf = (r: Request, p: Project): Asked => ({ name: r.title, say: restOf(r, p), ...(r.day ? { due: r.day } : {}) })

/** What they have shown is put on the build that is open to be looked at there, whether or not it has been said yes to. */
export async function lookAtIt(r: Request, by: string): Promise<void> {
  const told = toldIn(r)
  if (!told || readOnly(useStore.getState())) return
  await takePictures(told)
  useStore.getState().mutate((d) => void bringExplain(d, r.id, r.explain, by, moreOf(r, d)))
}

/**
 * What they asked for goes on the build that is open: once, however often the build is gone to from there, and brought up to date
 * if they have put it right since. Gives back the job that it is.
 */
export async function onTheJob(r: Request, by: string): Promise<ID | undefined> {
  const st = useStore.getState
  const p = st().project
  if (!p || readOnly(st())) return undefined
  const first = !p.asked?.includes(r.id)
  // one that was put on as a note, before there were jobs, stays as it is
  if (!first && !p.explains?.some((e) => e.ask === r.id)) return undefined
  const told = toldIn(r)
  if (told) await takePictures(told)
  const photos = first ? await photosIn(r.files.filter(isPicture)) : []
  if (st().project?.id !== p.id) return undefined
  // (after the first time, what it is called and what else there is to know are as they have been left here)
  const more = first ? moreOf(r, p) : r.day ? { due: r.day } : {}
  st().mutate((d) => {
    if (first) (d.asked ??= []).push(r.id)
    if (told) bringExplain(d, r.id, r.explain, by, more)
    else askedJob(d, r.id, by, more, placesOf(d, r), photos)
    const its = d.explains?.find((e) => e.ask === r.id)
    if (!its) return
    if (told && photos.length) its.steps[0].photos = [...(its.steps[0].photos ?? []), ...photos]
    pinPhotos(d, its)
  })
  if (first) st().toastUndo(`“${r.title.length > 60 ? `${r.title.slice(0, 58)}…` : r.title}” is one of the jobs on this build now`)
  return st().project?.explains?.find((e) => e.ask === r.id)?.id
}
