// Photos of the job, each pinned to what it is of — an item, a room, a board, an observation, a
// note, a day in the log — in the same way as a note is.

import { picturesOf } from './explain'
import { finishPictures } from './library'
import { obsWhere, subjectOf, type Subject } from './notes'
import { nowIso } from './ops'
import type { Explain, ExplainStep, ID, Photo, Project } from './types'

export const photosOn = (p: Project, on: Photo['on']): Photo[] => (p.photos ?? []).filter((x) => x.on.t === on.t && (x.on.id ?? '') === (on.id ?? '') && (on.t !== 'roof' || (x.on.part ?? 0) === (on.part ?? 0)))

export function addPhoto(p: Project, x: Pick<Photo, 'id' | 'w' | 'h' | 'on'> & Partial<Photo>): Photo {
  p.photos ??= []
  const photo: Photo = { created: nowIso(), ...x }
  p.photos.push(photo)
  return photo
}

/** What a photo that goes with a scene of a job is of, among the photos of the build. */
export function photoOn(p: Project, s: Pick<ExplainStep, 'on' | 'at'>): Photo['on'] {
  const on = s.on
  return on && on.t !== 'job' && subjectOf(p, on, s.at) ? { t: on.t, ...(on.id ? { id: on.id } : {}) } : { t: 'job' }
}
/** The photos that a job came with are on the build as well, each on what it is of. */
export function pinPhotos(p: Project, e: Pick<Explain, 'steps'>): void {
  for (const s of e.steps) {
    const its = [...(s.view === 'photo' && s.pic ? [{ id: s.pic, w: s.w, h: s.h }] : []), ...(s.photos ?? [])]
    for (const { id, w, h } of its) if (!p.photos?.some((x) => x.id === id)) addPhoto(p, { id, w, h, on: photoOn(p, s) })
  }
}

export function editPhoto(p: Project, id: ID, fn: (x: Photo) => void) {
  const x = p.photos?.find((q) => q.id === id)
  if (x) fn(x)
}

export function removePhoto(p: Project, id: ID) {
  if (!p.photos) return
  p.photos = p.photos.filter((x) => x.id !== id)
  if (!p.photos.length) delete p.photos
}

/** What a photo is of, where that is, and how to get there. Undefined: it has gone. */
export function photoSubject(p: Project, on: Photo['on']): Subject | undefined {
  if (on.t === 'obs') {
    const o = p.observations.find((x) => x.id === on.id)
    return o && { name: o.text || 'Observation', where: obsWhere(p, o), target: o.x !== undefined && o.buildingId ? { t: 'obs', id: o.id } : undefined }
  }
  if (on.t === 'note') {
    const n = p.notebook?.find((x) => x.id === on.id)
    if (!n) return undefined
    const s = subjectOf(p, n.on, n.at)
    return { name: n.text || 'Note', where: n.on.t === 'job' ? '' : s?.name ?? '', target: n.at ? { t: 'note', id: n.id } : s?.target }
  }
  if (on.t === 'day') {
    const d = p.progress?.days.find((x) => x.id === on.id)
    return d && { name: 'Daily log', where: new Date(`${d.date}T12:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) }
  }
  return subjectOf(p, on as Parameters<typeof subjectOf>[1])
}

/**
 * A photo of a room or an item outlives it and moves to the job as a whole. One
 * put with a note, an observation or a day's log was part of it, and goes with it.
 */
export function keepPhotos(p: Project) {
  if (!p.photos?.length) return
  for (const x of [...p.photos]) {
    if (x.on.t === 'job' || photoSubject(p, x.on)) continue
    if (x.on.t === 'obs' || x.on.t === 'note' || x.on.t === 'day') removePhoto(p, x.id)
    else x.on = { t: 'job' }
  }
}

/** Every picture and file a build needs: its photos, the certificates brought into it, those an issued certificate was sent out with, the drawings put under its plans, and the finishes made from a picture. */
export function pictureIds(p: Project): ID[] {
  const out = (p.photos ?? []).map((x) => x.id)
  for (const c of p.certificates as { photos?: { id: ID }[]; file?: { id: ID; was?: ID }; from?: { pdf: { id: ID } } }[]) {
    for (const x of c.photos ?? []) out.push(x.id)
    // one from outside is a PDF, kept in the same way
    if (c.file) out.push(c.file.id, ...(c.file.was ? [c.file.was] : []))
    // and one copied from one has it behind it
    if (c.from) out.push(c.from.pdf.id)
  }
  for (const b of p.buildings) for (const l of b.levels) if (l.underlay) out.push(l.underlay.photoId)
  // and those of the jobs on it, scene by scene
  for (const e of p.explains ?? []) out.push(...picturesOf(e))
  out.push(...finishPictures(p.lib))
  return [...new Set(out)]
}
