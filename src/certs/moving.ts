// A certificate started on the wrong job, put on the right one. What was typed on it goes with it. What only the first job
// had told it is not so there: who and where, the supply and the circuits drawn are taken from the job it goes to.

import { isSamePlace } from '../model/address'
import { keepPhotos, photosOn, removePhoto } from '../model/photos'
import { uid } from '../model/ops'
import type { Certificate, Photo, Observation, Project, Settings } from '../model/types'
import { autofill, DAY_READINGS, gave, selfOf, wording } from './autofill'
import { alike, followCert, giveUp, putOnJob, WHOSE, writtenOn } from './both'
import { dropCert, photosWith } from './life'
import { catchUp, planPull } from './merge'
import { blank, boards, keepCode, observations, rows, tblKey, type BoardSched, type FormDef, type ObsRow, type Row } from './schema'

const copyOf = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** Nothing has been written on this row but what the job put there. */
const asGiven = (r: Row, g: Row | undefined): boolean => !!g && Object.keys(r).every((k) => k === 'exp' || k === 'tested' || blank(r[k]) || alike(r[k], g[k]))

/** The certificate as it is to be on the job it goes to. `from` is the job it was started on. */
export function onto(cert: Certificate, form: FormDef, from: Project, to: Project, s: Settings): Certificate {
  const c = { ...copyOf(cert), updated: new Date().toISOString() }
  const d = c.data
  // one from outside is what it is
  if (c.file || c.from) return c
  // the same place under another name, with nothing drawn there: what was drawn on the first is of it too, and goes along
  const [here, there] = [from, to].map((p) => ({ address: p.siteAddress, postcode: p.sitePostcode }))
  const twin = !to.circuits.length && !blank(from.siteAddress) && isSamePlace(here, there)
  const had = copyOf(cert.pulled?.got ?? gave(autofill(form, from, s, cert.covers, selfOf(cert))))
  // a notice of a danger is about that danger, whichever job it is for
  if (form.id === 'danger' && d.of) for (const id of ['dangerWhat', 'dangerWhere', 'circuitRef', 'dangerCode', 'dangerDate']) delete had[id]
  delete d.of
  // typed on this, and only then on the job
  for (const id of c.gave ?? []) delete had[id]
  const mine = writtenOn(c)

  // ── what is drawn there is not drawn here: a row that only says what was drawn goes, and one with a reading on it stays as if it had been typed ──
  if (d.boards) {
    const was = new Map(((had.boards as BoardSched[] | undefined) ?? []).map((b) => [b.id, b]))
    d.boards = boards(d).flatMap((b): BoardSched[] => {
      const g = was.get(b.id)
      if (!g) return [b]
      const given = new Map(g.circuits.map((r) => [r.cid, r]))
      const circuits = b.circuits.flatMap((r) => {
        if (!r.cid) return [r]
        const { cid, ...rest } = r
        return !twin && asGiven(rest, given.get(cid)) ? [] : [rest as Row]
      })
      return circuits.length || twin || !asGiven(b.f, g.f) ? [{ id: uid(), f: b.f, circuits }] : []
    })
  }
  for (const sec of form.sections) {
    if (sec.kind !== 'table' || !d[tblKey(sec.id)]) continue
    const was = new Map(rows(had, sec.id).map((r) => [r.rid, r]))
    d[tblKey(sec.id)] = rows(d, sec.id).flatMap((r) => {
      if (!r.rid) return [r]
      const { rid, ...rest } = r
      return !twin && asGiven(rest, was.get(rid)) ? [] : [rest as Row]
    })
  }

  // ── nor was what is wrong there found here, unless it was written on this ──
  if (d.obs) {
    const was = new Map(observations(had).map((o) => [o.oid, o]))
    const gone: string[] = []
    d.obs = observations(d).flatMap((o): ObsRow[] => {
      if (!o.oid || mine.has(o.oid)) return [o]
      const { oid, ...rest } = o
      const g = was.get(oid)
      if (twin || !g || (['code', 'text', 'where'] as const).some((k) => (o[k] ?? '') !== (g[k] ?? ''))) return [rest]
      gone.push(o.item)
      return []
    })
    for (const item of gone) keepCode(d, item)
  }

  // ── what it is for is written from the circuits there ──
  const [said, now] = [wording(form, from, cert.covers), wording(form, to)]
  if (twin) for (const id of Object.keys(had)) if (!WHOSE.has(id)) delete had[id]
  for (const id of ['workType', 'extent']) if (!twin && !blank(d[id]) && (alike(d[id], said[id]) || alike(d[id], had[id]))) d[id] = now[id] ?? ''

  for (const k of ['covers', 'about', 'apart'] as const) delete c[k]
  if (c.gave) c.gave = c.gave.filter((x) => x.startsWith('obs:'))
  const afresh = !!cert.pulled?.afresh
  const empty = afresh ? [...DAY_READINGS].filter((id) => blank(d[id])) : []
  c.pulled = { at: '', mark: '', got: had, ...(afresh ? { afresh } : {}) }
  catchUp(planPull(form, c, to, s), c, form, to, s)
  // started with the readings blank, it stays so
  for (const id of empty) delete d[id]
  return c
}

/** What was found, with the photos of it, that goes with a certificate because it was written on it. */
export interface Found {
  observations: Observation[]
  photos: Photo[]
}
export function foundOn(c: Certificate, from: Project): Found {
  const mine = writtenOn(c)
  const observations = from.observations.filter((o) => mine.has(o.id))
  // the observation that a notice of a danger was made from stays where it is, and the photos of that are the notice's own from then on
  const its = photosWith(from, c).map((x): Photo => (x.on.t === 'obs' ? { ...x, on: { t: 'cert', id: c.id } } : x))
  return { observations, photos: [...observations.flatMap((o) => photosOn(from, { t: 'obs', id: o.id })), ...its] }
}

/** Put it on the job (inside a store change), which takes from it what it has nothing for, as from any certificate. */
export function landOn(d: Project, c: Certificate, found: Found): void {
  d.certificates.unshift(c)
  for (const o of found.observations) {
    if (d.observations.some((x) => x.id === o.id)) continue
    const mine = copyOf(o)
    // where it was on that job's drawing is nowhere on this one
    for (const k of ['buildingId', 'levelId', 'x', 'y', 'h', 'on', 'circuitId', 'from'] as const) delete mine[k]
    d.observations.push(mine)
  }
  if (found.photos.length) d.photos = [...(d.photos ?? []), ...found.photos.filter((x) => !d.photos?.some((y) => y.id === x.id)).map(copyOf)]
  followCert(d, {}, c)
}

/** Take a certificate off a job it was never for, with whatever the job only knew from it. */
export function liftOff(d: Project, id: string): void {
  const c = d.certificates.find((x) => x.id === id)
  if (!c) return
  if (!c.file && !c.from) giveUp(d, c)
  for (const x of photosOn(d, { t: 'cert', id })) removePhoto(d, x.id)
  dropCert(d, id)
  // the photos of what was found go with it
  keepPhotos(d)
}

/** Put it back where it was, as it was. */
export function putBack(d: Project, cert: Certificate, at: number, found: Found): void {
  if (d.certificates.some((x) => x.id === cert.id)) return
  const c = copyOf(cert)
  d.certificates.splice(Math.max(0, Math.min(at, d.certificates.length)), 0, c)
  for (const o of found.observations) if (!d.observations.some((x) => x.id === o.id)) d.observations.push(copyOf(o))
  if (found.photos.length) d.photos = [...(d.photos ?? []), ...found.photos.filter((x) => !d.photos?.some((y) => y.id === x.id)).map(copyOf)]
  const boxes = (cert.gave ?? []).filter((x) => !x.startsWith('obs:'))
  if (boxes.length) putOnJob(d, c, boxes)
}
