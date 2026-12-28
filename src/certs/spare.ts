// Spare ways on a schedule: lines of their own, put in when they are asked for, and changed or taken off like any other.

import type { ID, Project } from '../model/types'
import { wayRef, waysOf } from '../model/ways'
import { isSpare, type Row } from './schema'

const flat = (no: string | undefined) => (no ?? '').replace(/\s+/g, '').toUpperCase()
/** The number of a way and which phase of it: "5 L2" is the second phase of way 5, and "5" is all of it. */
const parts = (no: string | undefined): [way: number, phase: string] => [parseInt(flat(no), 10), /^\d+(L[123])$/.exec(flat(no))?.[1] ?? '']
/** Whether two numbers are for the same way. */
export const clash = (a: string | undefined, b: string | undefined): boolean => {
  const [[x, p], [y, q]] = [parts(a), parts(b)]
  return (x === y && (!p || !q || p === q)) || (!!flat(a) && flat(a) === flat(b))
}

/** The ways with nothing on them, where the board is one of the job's. */
export function freeWays(p: Project, boardId: ID): string[] | undefined {
  const b = p.boards.find((x) => x.id === boardId)
  return b && waysOf(p, b).flatMap((w) => (w.c ? [] : [wayRef(b, w)]))
}
/** Every way of a board that is known only by how many it has. */
export const upTo = (n: number): string[] => Array.from({ length: Math.max(0, Math.round(n)) }, (_, i) => String(i + 1))

/** Those of them that the schedule has nothing against yet. */
export const unlisted = (rows: readonly Row[], ways: readonly string[]): string[] => ways.filter((w) => !rows.some((r) => clash(r.no, w)))

/** The schedule with a line for each of these ways that has none, in among the others by its number. */
export function withSpares(rows: readonly Row[], ways: readonly string[]): Row[] {
  return unlisted(rows, ways).reduce<Row[]>((out, no) => slotIn(out, { no, desc: 'Spare' }), [...rows])
}
/** The schedule with this line in among the others by its number. The others stay in the order they are in. */
export function slotIn(rows: readonly Row[], line: Row): Row[] {
  const [way, phase] = parts(line.no)
  const at = rows.findIndex((r) => {
    const [w, ph] = parts(r.no)
    return w > way || (w === way && ph > phase)
  })
  return at < 0 ? [...rows, line] : [...rows.slice(0, at), line, ...rows.slice(at)]
}

/** Put in by hand to say that a way is spare: no circuit of the job stands behind it. */
export const isSpareLine = (r: Row): boolean => !r.cid && isSpare(r)
/** The schedule without the spare ways that a circuit has since gone on to. */
export const withoutTaken = (rows: Row[]): Row[] => (rows.some(isSpareLine) ? rows.filter((r) => !isSpareLine(r) || !rows.some((x) => x.cid && clash(x.no, r.no))) : rows)
