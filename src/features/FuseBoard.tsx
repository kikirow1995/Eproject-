// What a customer has in place of the electrician's table of circuits: each fuse board as it looks on the wall, and what
// every switch in it works. For when something has gone off, and for knowing what to turn off before picking up a drill.

import { ChevronRight, CircuitBoard, Eye, HandHelping, Power } from 'lucide-react'
import { useMemo, useState } from 'react'
import { accountsOn } from '../account/config'
import { useRole } from '../account/state'
import { roomNameAt } from '../geom/geom'
import { useProject, useStore } from '../model/store'
import type { Board, Circuit, ID, Project } from '../model/types'
import { waysOf, wayRef, worksWhat } from '../model/ways'
import { Pick } from '../ui/Arrange'
import { Empty, Modal } from '../ui/kit'
import './fuse.css'

const levelOf = (p: Project, x: { buildingId?: ID; levelId?: ID }) => p.buildings.find((b) => b.id === x.buildingId)?.levels.find((l) => l.id === x.levelId)

/** The board that a circuit goes on to, if that is what it is for. */
const feeds = (p: Project, c: Circuit): Board | undefined => p.boards.find((b) => b.fedBy === c.id)

export function FuseBoard({ onFigures }: { onFigures: () => void }) {
  const p = useProject()
  const customer = useRole() === 'customer'
  const [room, setRoom] = useState('')
  const [open, setOpen] = useState<ID>()
  const boards = p.boards.filter((b) => p.circuits.some((c) => c.boardId === b.id))
  const works = useMemo(() => new Map(p.circuits.map((c) => [c.id, worksWhat(p, c)])), [p])
  const rooms = useMemo(() => [...new Set([...works.values()].flatMap((x) => x.map((y) => y.room)))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [works])
  /** Works something in the room asked for, or is what the board that does is fed from. */
  const isIn = (c: Circuit, seen: ID[] = []): boolean => {
    if (!room || works.get(c.id)!.some((x) => x.room === room)) return true
    const next = feeds(p, c)
    return !!next && !seen.includes(next.id) && p.circuits.some((x) => x.boardId === next.id && isIn(x, [...seen, next.id]))
  }
  const it = p.circuits.find((c) => c.id === open)
  const by = p.shared?.by.name || 'your electrician'
  /** To the plan, with nothing on it but this one. */
  const show = (c: Circuit) => {
    const s = useStore.getState()
    const x = p.points.find((y) => y.circuitId === c.id)
    s.jump({ tab: 'model', mode: '2d', face: 'plan', solo: c.id, activeCircuitId: c.id, ...(x?.levelId ? { buildingId: x.buildingId, levelId: x.levelId } : {}), layers: { ...s.ui.layers, plain: false, cables: true }, fitNonce: Date.now() })
  }
  const ask = (c?: Circuit) => void (__ACCOUNTS__ && import('../account/requests').then((m) => m.askFor({ kind: 'fault', copy: p.id, ...(c ? { title: `${c.name} keeps going off` } : {}) })))
  return (
    <>
      <div className="topbar">
        <div className="title grow ellipsis">Fuse board</div>
        <button className="btn" onClick={onFigures}>
          The figures
        </button>
      </div>
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 820 }}>
          {!boards.length ? (
            <Empty icon={<CircuitBoard size={28} />} title="No fuse board here yet" text={`When ${by} has put one in, it shows here with what each switch works.`} />
          ) : (
            <>
              <div className="card fuse-say">
                <Power size={20} color="var(--accent)" />
                <div className="grow">
                  <b>Something gone off?</b> Look for a switch that points the other way from the rest. Turn off what was on last, then push the switch right down and back up. If it goes again, leave it off.
                </div>
                {accountsOn && customer && (
                  <button className="btn" onClick={() => ask()}>
                    <HandHelping size={16} /> Ask for help
                  </button>
                )}
              </div>
              {rooms.length > 1 && (
                <div className="arr">
                  <Pick label="What works in" value={room} onChange={setRoom} options={[{ value: '', label: 'Every room' }, ...rooms.map((r) => ({ value: r, label: r }))]} />
                </div>
              )}
              {boards.map((b) => {
                const ways = waysOf(p, b)
                const on = ways.filter((w) => w.c && isIn(w.c))
                if (!on.length) return null
                const at = roomNameAt(levelOf(p, b), b)
                return (
                  <section key={b.id} className="col gap8" data-tour="fuse-board">
                    <h2>
                      {b.name}
                      {at && !b.name.toLowerCase().includes(at.toLowerCase()) && <span className="muted fuse-at"> in {/\b[A-Z\d]$/.test(at) ? at : `the ${at.toLowerCase()}`}</span>}
                    </h2>
                    <div className="fuse-box">
                      <span className="fuse-main" title="The main switch: it turns off all of these">
                        <i />
                        Main
                      </span>
                      {ways.map((w) =>
                        w.c ? (
                          <button key={w.c.id} className={isIn(w.c) ? '' : 'dim'} style={{ '--c': w.c.color } as React.CSSProperties} title={w.c.name} aria-label={`${wayRef(b, w)}: ${w.c.name}`} onClick={() => setOpen(w.c!.id)}>
                            <i />
                            {wayRef(b, w)}
                          </button>
                        ) : (
                          <span key={wayRef(b, w)} className="fuse-none" title="Nothing on this one">
                            <i />
                            {wayRef(b, w)}
                          </span>
                        ),
                      )}
                    </div>
                    <div className="fuse-list">
                      {on.map((w) => {
                        const c = w.c!
                        const next = feeds(p, c)
                        const here = room ? works.get(c.id)!.find((x) => x.room === room)?.what.join(', ') : works.get(c.id)!.map((x) => x.room).join(', ')
                        return (
                          <button key={c.id} onClick={() => setOpen(c.id)} data-circuit={c.id}>
                            <span className="fuse-no" style={{ '--c': c.color } as React.CSSProperties}>
                              {wayRef(b, w)}
                            </span>
                            <span className="grow">
                              <b>{c.name}</b>
                              {(next || here) && <span className="small muted">{next ? `Everything on ${next.name}` : here}</span>}
                            </span>
                            <ChevronRight size={17} color="var(--muted)" />
                          </button>
                        )
                      })}
                    </div>
                  </section>
                )
              })}
            </>
          )}
        </div>
      </div>
      {it && (
        <Modal
          title={it.name}
          onClose={() => setOpen(undefined)}
          footer={
            <>
              {accountsOn && customer && (
                <button className="btn" onClick={() => ask(it)}>
                  <HandHelping size={16} /> It keeps going off
                </button>
              )}
              {p.points.some((x) => x.circuitId === it.id) && (
                <button className="btn primary" onClick={() => show(it)}>
                  <Eye size={16} /> Show me where
                </button>
              )}
            </>
          }
        >
          <div className="col gap12">
            <p className="muted">{feeds(p, it) ? `This one turns off ${feeds(p, it)!.name}, and everything on it.` : works.get(it.id)!.length ? 'With this one off, all of these are off.' : 'What is on this one has not been put on the drawing.'}</p>
            {works.get(it.id)!.map((x) => (
              <div key={x.room}>
                <b>{x.room}</b>
                <div className="small muted">{x.what.join(', ')}</div>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </>
  )
}
