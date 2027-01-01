// What looks out of place on a job, in words for the AI: the list that Notes has under Faults, each thing in it by what it goes by here.
// The AI hears who has looked at something and said that it is right as it is, and why. It has no way of saying so itself: only
// somebody who was there can. A copy that a customer was sent has nothing to say of any of this.

import { certFaults } from '../certs/faults'
import { cardsOf, kindSaid, sortFaults, type Fault, type Lots } from '../elec/faults'
import { holds, markOf } from '../model/checked'
import { settingsOn } from '../model/company'
import { today } from '../model/ops'
import type { Target } from '../model/store'
import type { Project, Settings } from '../model/types'
import { refsOf, type RefKind } from './refs'

const KIND_OF: Partial<Record<Target['t'], RefKind>> = { room: 'room', wall: 'wall', opening: 'opening', point: 'item', board: 'board', asset: 'asset', building: 'building', stair: 'stairs', level: 'floor', circuit: 'circuit', ground: 'ground', road: 'road' }
/** So many of one kind are named by what they go by. The rest are only counted. */
const NAMED = 12

/** All of it, in the lots that it stands in. `s`: with what its certificates have to say as well. */
export const lotsOn = (p: Project, s?: Settings): Lots => sortFaults(p, s && !p.shared && p.certificates.length ? certFaults(p, settingsOn(p, s).company, today()) : undefined)

/** To be put right or looked at. What somebody has written down themselves is with the notes. */
export const isWrong = (f: Fault): boolean => f.level !== 'info' && f.group !== 'observation'

/** Which of the three it is, in the words of the pages (features/Faults.tsx). */
export const LEVEL: Record<Fault['level'], string> = { fail: 'To put right', warn: 'To check', info: 'Good to know' }

/** What nobody is asked about any more: it has been written up, said to be right as it is, or put away. It is no more right than it was for that. */
export const dealtWith = (lots: Lots): Fault[] => [...lots.written, ...lots.checked, ...lots.away]

/** Who has looked at it, for those that somebody has. `open`: it is asked about again. */
export function whoLooked({ was, bare }: Pick<Fault, 'was' | 'bare'>, open: boolean): string {
  if (!was) return ''
  const now = !open ? '' : bare ? ', with no reason given' : ', and it has changed since'
  return ` (checked by ${was.by ?? 'somebody'}, ${was.at.slice(0, 10)}${was.why ? `: ${was.why}` : ''}${now})`
}

/** Each in a line, with many of a kind in one. `open`: false for those that somebody has said are right as they are. */
export function wrongLines(p: Project, list: readonly Fault[], { open = true, most = 60 } = {}): string[] {
  const ref = refsOf(p)
  const at = (f: Fault): string => {
    // the supply is changed by that name, whatever it is shown at on the plan
    if (f.title === 'Supply') return ''
    if (f.cert) return `${ref('certificate', f.cert.id)}${f.cert.at ? ` [${f.cert.at}]` : ''}`
    if (f.circuitId && (f.group === 'design' || f.group === 'test')) return ref('circuit', f.circuitId)
    const kind = f.target && KIND_OF[f.target.t]
    return kind ? ref(kind, f.target!.id) : f.circuitId ? ref('circuit', f.circuitId) : ''
  }
  const level = (f: Fault) => (!open || f.level === 'info' ? '' : `${LEVEL[f.level]}: `)
  const cards = cardsOf(list)
  const out = cards.slice(0, most).map(({ all }) => {
    const [f] = all
    const up = [...new Set(all.flatMap((x) => (x.written ? ref(x.written.t === 'obs' ? 'observation' : 'note', x.written.id) : [])))].slice(0, NAMED)
    const is = `${f.text}${whoLooked(f, open)}${up.length ? ` [written up as ${up.join(', ')}]` : ''}${f.fix ? ` [Notes has a button for it: ${f.fix.label}]` : ''}`
    if (all.length === 1) return `${level(f)}${[at(f), f.title].filter(Boolean).join(' ')}${f.where ? `, ${f.where}` : ''}: ${is}`
    const refs = [...new Set(all.map(at).filter(Boolean))]
    return `${level(f)}${kindSaid(f)}, ${all.length} like this${refs.length ? ` (${refs.slice(0, NAMED).join(', ')}${refs.length > NAMED ? ` and ${refs.length - NAMED} more` : ''})` : ''}: ${is}`
  })
  const left = cards.slice(most).reduce((n, c) => n + c.all.length, 0)
  return left ? [...out, `And ${left} more: read_build { part: "notes" } has all of it.`] : out
}

/**
 * What looks wrong now and did not before. What was there already is not said again for a figure that has moved a little, but is where it
 * has come to something else, as it would be asked about again if somebody had looked at it.
 */
export function newSince(was: readonly Fault[], now: readonly Fault[]): Fault[] {
  const had = new Map(was.map((f) => [f.key, f]))
  return now.filter((f) => {
    const x = had.get(f.key)
    return !x || (f.level === 'fail' && x.level !== 'fail') || !holds(markOf(x), markOf(f))
  })
}
