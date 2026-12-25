import { ListPlus, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { kindName, POINT_GROUPS, ROOM_TYPE } from '../model/catalog'
import { findRoom, plural } from '../model/ops'
import { placeUsual } from '../model/placing'
import { useProject, useStore } from '../model/store'
import type { ID, RoomType } from '../model/types'
import { changeUsual, FOR_ROOMS, hasUsual, pointsByRoom, stillToGo, usualFor, usualWords, type UsualLine } from '../model/usual'
import { Stepper } from './StairShapes'

const CALLED: Partial<Record<RoomType, string>> = { wc: 'WC', other: 'room', commercial: 'work space' }
/** "a kitchen", "an en-suite". */
const called = (type: RoomType) => {
  const name = CALLED[type] ?? ROOM_TYPE[type].label.toLowerCase()
  return `${/^[aeio]/.test(name) ? 'an' : 'a'} ${name}`
}

/**
 * The points a room of this kind usually has, to put in all at once. The list is there in a line, and opens
 * out to be changed first; what is changed is kept for the next room of the kind.
 */
export function UsualPoints({ id }: { id: ID }) {
  const p = useProject()
  const own = useStore((s) => s.settings.usual)
  const setSettings = useStore((s) => s.setSettings)
  const [open, setOpen] = useState(false)
  const f = findRoom(p, id)
  const l = f?.l
  const by = useMemo(() => (l ? pointsByRoom(p, l) : undefined), [p, l])
  /** What every room on the floor still wants, with this one. */
  const floor = useMemo(
    () => (l && by ? l.rooms.filter((r) => hasUsual(r) && (r.source !== 'zone' || r.id === id)).map((r) => ({ r, left: stillToGo(r, usualFor(p, l, r, own), by.get(r.id)) })) : []),
    [p, l, by, own, id],
  )
  const here = floor.find((x) => x.r.id === id)
  if (!l || !here) return null
  const { r, left } = here
  const sum = (of: typeof left) => of.reduce((n, x) => n + x.add, 0)
  const n = sum(left)
  const rooms = floor.filter((x) => sum(x.left) > 0)
  const every = rooms.reduce((k, x) => k + sum(x.left), 0)
  const there = left.reduce((k, x) => k + x.there, 0)
  const change = (line: UsualLine, to: { n?: number; on?: boolean }) => setSettings((s) => changeUsual(s, r.type, line, to))
  const more = FOR_ROOMS.filter((k) => !left.some((x) => x.line.kind === k.id))
  return (
    <div className="card tight col gap8">
      <div className="row" style={{ gap: 8 }}>
        <b className="small grow">Usual points for {called(r.type)}</b>
        <button className="btn sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Done' : 'Change'}
        </button>
      </div>
      {open ? (
        <div className="col gap4">
          {left.map(({ line, there }) => (
            <Stepper
              key={line.kind}
              label={kindName(line.kind)}
              say={line.on && there ? `${there} there` : undefined}
              value={line.n}
              min={1}
              max={999}
              onChange={(v) => change(line, { n: v, on: true })}
              tick={{ on: line.on, set: (on) => change(line, { on }) }}
            />
          ))}
          <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
            <select className="input grow" style={{ minWidth: 0 }} value="" onChange={(e) => change({ kind: e.target.value, n: 1, on: true }, {})} aria-label="Something else for the list">
              <option value="">Something else…</option>
              {POINT_GROUPS.map((g) => {
                const of = more.filter((k) => k.group === g)
                return of.length ? (
                  <optgroup key={g} label={g}>
                    {of.map((k) => (
                      <option key={k.id} value={k.id}>
                        {kindName(k.id)}
                      </option>
                    ))}
                  </optgroup>
                ) : null
              })}
            </select>
            {own?.[r.type] && (
              <button className="btn" onClick={() => setSettings((s) => void delete s.usual?.[r.type])}>
                <RotateCcw size={15} /> As it was
              </button>
            )}
          </div>
          <span className="tiny muted">How many it is to have in all. The list is kept as you leave it, for the next {called(r.type).replace(/^an? /, '')}.</span>
        </div>
      ) : (
        <span className="small muted">
          {n ? `${usualWords(left.filter((x) => x.add).map((x) => ({ kind: x.line.kind, n: x.add })))}${there ? `, with ${there} there already` : ''}.` : there ? 'Everything on the list is here.' : 'Nothing is ticked on the list.'}
        </span>
      )}
      {n > 0 && (
        <button className="btn primary" onClick={() => placeUsual(l.id, [id])}>
          <ListPlus size={16} /> Add {n === 1 ? 'it' : `the ${plural(n, 'item')}`}
        </button>
      )}
      {rooms.length > (n ? 1 : 0) && (
        <button className="btn" onClick={() => placeUsual(l.id, rooms.map((x) => x.r.id))} title="Each room by its own list">
          {n ? 'The whole floor' : 'The rest of the floor'} · {plural(every, 'item')}
        </button>
      )}
    </div>
  )
}
