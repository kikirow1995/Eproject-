// What the app has worked out and the electrician has no use for: put away one at
// a time, a whole kind at a time, or everything that follows from the lengths
// drawn where a drawing was never to scale. Nothing is lost: it can all be
// brought back, and what is put away is kept with the job.

import type { Away, Project } from './types'

type On = Pick<Project, 'away'>

/** Whether this has been put away. `measured`: it was worked out from the lengths drawn. */
export const isAway = (p: On, key: string, kind = key, measured = false): boolean => {
  const a = p.away
  return !!a && (!!a.one?.[key] || !!a.kinds?.[kind] || (measured && !!a.loose))
}

const own = (d: On): Away => (d.away ??= {})

/** Leave nothing behind once it is all back. */
function tidy(d: On) {
  const a = d.away
  if (!a) return
  if (a.one && !Object.keys(a.one).length) delete a.one
  if (a.kinds && !Object.keys(a.kinds).length) delete a.kinds
  if (!a.loose) delete a.loose
  if (!Object.keys(a).length) delete d.away
}

export function putAway(d: On, key: string, title: string, text: string) {
  ;(own(d).one ??= {})[key] = { title, text, at: new Date().toISOString() }
}

/** Every one of a kind, on the whole job, now and from now on. The ones put away singly before are part of it. */
export function putAwayKind(d: On, kind: string, text: string) {
  const a = own(d)
  ;(a.kinds ??= {})[kind] = { title: 'Everywhere on this build', text, at: new Date().toISOString() }
}

export function bringBack(d: On, key: string) {
  if (d.away?.one) delete d.away.one[key]
  if (d.away?.kinds) delete d.away.kinds[key]
  tidy(d)
}

export function setLoose(d: On, loose: boolean) {
  own(d).loose = loose
  tidy(d)
}

export function bringAllBack(d: On) {
  delete d.away
}

/** What is put away, the latest first. */
export function awayList(p: On): { key: string; title: string; text: string; at: string; all: boolean }[] {
  const of = (m: Away['one'], all: boolean) => Object.entries(m ?? {}).map(([key, v]) => ({ key, ...v, all }))
  return [...of(p.away?.kinds, true), ...of(p.away?.one, false)].sort((a, b) => b.at.localeCompare(a.at))
}
