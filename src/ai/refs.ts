// What things on a job go by when the AI talks about them: a letter for what it is and the start of its id, r:x3k9 for a
// room. Short, so that a long list of them costs little to send, and the same for as long as the job is open.

import { paperId, papersOf } from '../model/papers'
import type { Target } from '../model/store'
import type { About, ID, Project } from '../model/types'

export type RefKind = 'building' | 'floor' | 'room' | 'opening' | 'stairs' | 'wall' | 'roofwindow' | 'item' | 'board' | 'circuit' | 'cable' | 'asset' | 'ground' | 'road' | 'note' | 'job' | 'observation' | 'certificate' | 'quote'
const LETTER: Record<RefKind, string> = { building: 'h', floor: 'f', room: 'r', opening: 'o', stairs: 's', wall: 'w', roofwindow: 'v', item: 'i', board: 'b', circuit: 'c', cable: 'k', asset: 'a', ground: 'g', road: 'd', note: 'n', job: 'j', observation: 'x', certificate: 't', quote: 'q' }

/** The same things as the app goes to them, for those that have a place on the drawing. */
export const TARGET: Partial<Record<RefKind, Target['t']>> = { building: 'building', floor: 'level', room: 'room', opening: 'opening', stairs: 'stair', wall: 'wall', roofwindow: 'roofwin', item: 'point', board: 'board', circuit: 'circuit', cable: 'cable', asset: 'asset', ground: 'ground', road: 'road', note: 'note', observation: 'obs' }

export interface Ref {
  t: RefKind
  id: ID
}
/** What a note can be on, and what can be lit up. A certificate is no place, so an observation that is given one says nowhere. */
export const onOf = (ref: Ref | undefined): (About & Target) | undefined => {
  const t = ref && TARGET[ref.t]
  return t && t !== 'obs' && t !== 'note' && t !== 'wish' ? { t, id: ref.id } : undefined
}

/** Every thing on the job that has an id of its own. */
function everything(p: Project): Ref[] {
  const out: Ref[] = []
  const put = (t: RefKind, list: readonly { id?: ID }[] | undefined) => list?.forEach((x) => x.id && out.push({ t, id: x.id }))
  put('building', p.buildings)
  for (const b of p.buildings) {
    put('floor', b.levels)
    for (const l of b.levels) {
      put('room', l.rooms)
      put('opening', l.openings)
      put('stairs', l.stairs)
      put('wall', l.walls)
      put('roofwindow', l.roofWindows)
    }
  }
  put('item', p.points)
  put('board', p.boards)
  put('circuit', p.circuits)
  put('cable', p.cables)
  put('asset', p.assets)
  put('ground', p.ground)
  put('road', p.roads)
  put('note', p.notebook)
  put('job', p.explains)
  put('observation', p.observations)
  put('certificate', p.certificates)
  put('quote', papersOf(p).map((q) => ({ id: paperId(q) })))
  return out
}

const LEAST = 4
/** What a thing goes by. Four letters of its id do nearly always; where two begin alike they are both given more. */
export function refsOf(p: Project): (t: RefKind, id: ID | undefined) => string {
  const all = everything(p)
  const starts = new Map<string, number>()
  for (const x of all) for (let n = LEAST; n <= x.id.length; n++) starts.set(LETTER[x.t] + x.id.slice(0, n), (starts.get(LETTER[x.t] + x.id.slice(0, n)) ?? 0) + 1)
  return (t, id) => {
    if (!id) return ''
    let n = LEAST
    while (n < id.length && (starts.get(LETTER[t] + id.slice(0, n)) ?? 0) > 1) n++
    return `${LETTER[t]}:${id.slice(0, n)}`
  }
}

/** The thing that is meant by one of them, however it was copied out. */
export function refTo(p: Project, said: unknown, only?: readonly RefKind[]): Ref | undefined {
  if (typeof said !== 'string') return undefined
  const m = /^\s*\[?([a-z]):\s*([\w-]+)\]?\s*$/i.exec(said)
  const start = (m ? m[2] : said.trim()).toLowerCase()
  if (start.length < LEAST) return undefined
  const all = everything(p).filter((x) => (!m || LETTER[x.t] === m[1].toLowerCase()) && (!only || only.includes(x.t)) && x.id.toLowerCase().startsWith(start))
  if (all.length) return all.length === 1 ? all[0] : all.find((x) => x.id.toLowerCase() === start)
  // a road that was given a height is a piece of ground since, by the id that it had
  return m?.[1].toLowerCase() === 'd' && (!only || only.includes('ground')) ? refTo(p, `g:${start}`, ['ground']) : undefined
}
