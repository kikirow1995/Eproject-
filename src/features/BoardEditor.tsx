// What a board is and what was found at it, to fill in: the same boxes wherever a board is opened, on the drawing, on the
// Circuits page or while testing.

import { Activity, Check, Eye, Printer } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { isStartingBs, MAIN_BS, mainBsOf } from '../certs/mainDevice'
import { boardZdb, feedsItself } from '../elec/calc'
import { reworkZs } from '../elec/readings'
import { circuitRef, feedBoard, setBoardPhases } from '../model/ops'
import { readOnly, useProject, useStore } from '../model/store'
import { boardSaid, saidOf } from '../model/supply'
import type { Board, ID } from '../model/types'
import { showDoorChart } from '../print/doorChart'
import { BIG_UP, Size } from '../ui/size'
import { Field, Modal, Num, Select, Text, Toggle } from '../ui/kit'
import { NotesOn } from './NoteBits'
import './circuits.css'

const st = () => useStore.getState()

/** Change a board. `said`: what is changed is its main device or its surge protection, which are then somebody's word and no longer only what a new board starts with. */
const change = (id: ID, fn: (b: Board) => void, key?: string, said?: boolean) =>
  st().mutate((d) => {
    const b = d.boards.find((x) => x.id === id)
    if (!b) return
    fn(b)
    if (said) b.said = true
  }, key)

/** The board itself: what kind it is, its main device, what feeds it, and its surge protection. */
export function BoardBoxes({ id }: { id: ID }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const b = p.boards.find((x) => x.id === id)
  if (!b) return null
  const set = (fn: (x: Board) => void, key?: string) => change(id, fn, key)
  const setMain = (fn: (x: Board) => void, key?: string) => change(id, fn, key, true)
  const said = boardSaid(b)
  // never from a circuit that this board feeds itself; whatever is set already is shown
  const feeders = p.circuits.filter((c) => c.id === b.fedBy || (c.kind === 'distribution' && !feedsItself(p, id, c.id)))
  return (
    <>
      <div className="grid c2">
        <Select
          label="Type"
          value={b.kind}
          onChange={(v) => set((x) => void (x.kind = v))}
          options={[
            { value: 'consumer-unit', label: 'Consumer unit' },
            { value: 'distribution-board', label: 'Distribution board' },
            { value: 'feeder-pillar', label: 'Feeder pillar (out of doors)' },
            { value: 'switch-fuse', label: 'Switch-fuse' },
            { value: 'isolator', label: 'Isolator' },
            { value: 'meter', label: 'Meter / intake' },
          ]}
        />
        <Select
          label="Phases"
          value={b.phases}
          onChange={(v) => {
            let cut = 0
            st().mutate((d) => void (cut = setBoardPhases(d, id, v as 1 | 3)))
            if (cut) st().toast(`${cut} three-phase circuit${cut === 1 ? ' is' : 's are'} now on one phase. Check the device and cable of ${cut === 1 ? 'it' : 'each'}.`)
          }}
          options={[
            { value: 1, label: 'Single phase' },
            { value: 3, label: 'Three phase' },
          ]}
        />
        <Num label="Ways" value={b.ways} min={1} required onChange={(v) => set((x) => void (x.ways = Math.round(v!)), `bw${id}`)} />
        <Size label="Mounting height" value={b.h} big={BIG_UP} min={0} onChange={(v, visit) => set((x) => void (x.h = v), `bh${id}:${visit}`)} />
      </div>
      <Field label="Supplied from">
        <select value={b.fedBy} onChange={(e) => st().mutate((d) => feedBoard(d, id, e.target.value))}>
          <option value="origin">Origin of the installation</option>
          {feeders.map((c) => (
            <option key={c.id} value={c.id}>
              {p.boards.find((q) => q.id === c.boardId)?.name} — {circuitRef(p, c)}. {c.name}
            </option>
          ))}
        </select>
      </Field>
      {!said && !ro && (
        <div className="issue info lead-on">
          <div className="lead-say">The main switch and surge protection are what a new board starts with, and are left off certificates until you say.</div>
          <div className="lead-btns">
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                setMain(() => {})
                st().toastUndo('The main switch and surge protection go on certificates now')
              }}
            >
              <Check size={14} /> This is what is there
            </button>
          </div>
        </div>
      )}
      <div className="grid c2">
        <Select
          label="Main device"
          value={b.mainType}
          onChange={(v) =>
            setMain((x) => {
              x.mainType = v
              // the standard goes with the kind of device, unless one was typed
              if (isStartingBs(x.mainBs)) x.mainBs = MAIN_BS[v]
            })
          }
          options={[
            { value: 'switch', label: 'Main switch' },
            { value: 'rcd', label: 'RCD' },
            { value: 'mcb', label: 'MCB' },
            { value: 'mccb', label: 'MCCB' },
            { value: 'fuse', label: 'Fuse' },
          ]}
        />
        <Num label="Rating" unit="A" value={said ? b.mainRating : undefined} placeholder={String(b.mainRating)} min={1} required onChange={(v) => setMain((x) => void (x.mainRating = v!), `br${id}`)} />
        <Text label="BS (EN)" value={said ? mainBsOf(b) : ''} placeholder={mainBsOf(b)} onChange={(v) => setMain((x) => void (x.mainBs = v), `bbs${id}`)} />
        <Select
          label="Poles"
          value={b.mainPoles ?? 0}
          onChange={(v) => setMain((x) => void (x.mainPoles = v || undefined))}
          options={[{ value: 0, label: b.phases === 1 ? '2 (as usual)' : 'Not said' }, ...(b.phases === 1 ? [1] : [3, 4]).map((n) => ({ value: n, label: String(n) }))]}
        />
        {b.mainType !== 'switch' && <Num label="Fuse in it, or its setting" unit="A" value={b.mainFuse} min={0} onChange={(v) => setMain((x) => void (x.mainFuse = v), `bmf${id}`)} />}
        {b.mainType === 'rcd' && (
          <>
            <Num label="RCD IΔn" unit="mA" value={b.mainIdn} min={1} onChange={(v) => setMain((x) => void (x.mainIdn = v), `bid${id}`)} />
            <Select label="RCD type" value={b.mainRcdType ?? ''} onChange={(v) => setMain((x) => void (x.mainRcdType = v || undefined))} options={[{ value: '', label: '—' }, 'AC', 'A', 'F', 'B']} />
            <Num label="RCD time delay" unit="ms" value={b.mainDelay} min={0} placeholder="None" onChange={(v) => setMain((x) => void (x.mainDelay = v), `bdl${id}`)} />
          </>
        )}
      </div>
      <div className="row between">
        <Toggle label="Surge protection (SPD)" checked={b.spd} onChange={(v) => setMain((x) => void (x.spd = v))} />
        {b.spd && (
          <select className="input" style={{ width: 92, height: 32 }} value={b.spdType} onChange={(e) => setMain((x) => void (x.spdType = e.target.value))} aria-label="SPD type">
            {['T1', 'T2', 'T3', 'T1+2', 'T2+3'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        )}
      </div>
    </>
  )
}

/** What is read and looked at standing in front of the board. `rest`: the supply's own readings are beside it, and say what the impedance, the fault current and the polarity are for the board it goes to. */
export function BoardReadings({ id, rest }: { id: ID; rest?: boolean }) {
  const p = useProject()
  const b = p.boards.find((x) => x.id === id)
  if (!b || (rest && b.phases === 1 && !b.spd)) return null
  const set = (fn: (x: Board) => void, key?: string) => change(id, fn, key)
  const z = boardZdb(p, { ...b, zdb: undefined })
  // the board the supply goes to has the supply's readings, until it is given its own
  const theirs = b.fedBy === 'origin' && saidOf(p.supply, 'pfc') ? p.supply.pfc : undefined
  return (
    <>
      {!rest && (
        <div className="grid c2">
          <Num
            label="Measured Zdb"
            unit="Ω"
            value={b.zdb}
            dp={2}
            min={0}
            placeholder={z.missing ? '' : z.z.toFixed(2)}
            hint={z.missing ? 'The sub-main is not wired yet' : z.source === 'origin' ? 'As the Ze, until it is read here' : `Worked out: ${z.z.toFixed(2)} Ω`}
            onChange={(v) =>
              st().mutate((d) => {
                const x = d.boards.find((q) => q.id === id)
                if (x) x.zdb = v
                reworkZs(d, id)
              }, `bz${id}`)
            }
          />
          <Num label="Measured Ipf" unit="kA" value={b.ipf} dp={2} min={0} placeholder={theirs === undefined ? undefined : String(theirs)} onChange={(v) => set((x) => void (x.ipf = v), `bi${id}`)} />
        </div>
      )}
      <div className="ticked">
        {!rest && <Toggle label="Polarity confirmed" checked={!!b.polarity} onChange={(v) => set((x) => void (x.polarity = v || undefined))} />}
        {b.phases === 3 && <Toggle label="Phase sequence confirmed" checked={!!b.phaseSeq} onChange={(v) => set((x) => void (x.phaseSeq = v || undefined))} />}
        {b.spd && <Toggle label="Surge device shows it is working" checked={!!b.spdOk} onChange={(v) => change(id, (x) => void (x.spdOk = v || undefined), undefined, v || undefined)} />}
      </div>
    </>
  )
}

/** Everything about a board that is filled in, the same on the plan and on the Circuits page. `under` goes beneath its name. */
export function BoardForm({ id, under }: { id: ID; under?: ReactNode }) {
  const b = useProject().boards.find((x) => x.id === id)
  if (!b) return null
  const set = (fn: (x: Board) => void, key?: string) => change(id, fn, key)
  return (
    <>
      <Text label="Board name" value={b.name} onChange={(v) => set((x) => void (x.name = v), `bn${id}`)} />
      {under}
      <BoardBoxes id={id} />
      <div className="section-title">Read at the board</div>
      <BoardReadings id={id} />
      <div className="section-title">Kept with it</div>
      <Text label="Make" value={b.make} placeholder="Maker and range" onChange={(v) => set((x) => void (x.make = v), `bm${id}`)} />

    </>
  )
}

/** A board on a sheet of its own, with the chart for its door, and ways to its tests and to where it is. */
export function BoardSheet({ id, onClose }: { id: ID; onClose: () => void }) {
  const p = useProject()
  const [busy, setBusy] = useState(false)
  const b = p.boards.find((x) => x.id === id)
  if (!b) return null
  const any = p.circuits.some((c) => c.boardId === id)
  return (
    <Modal
      title={b.name}
      onClose={onClose}
      footer={
        <>
          <button
            className="btn"
            onClick={() => {
              st().goTo({ t: 'board', id })
              onClose()
            }}
          >
            <Eye size={16} /> Show it on the plan
          </button>
          <button
            className="btn"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              await showDoorChart({ boards: [id] })
              setBusy(false)
            }}
          >
            <Printer size={16} /> {busy ? 'Making…' : 'Chart for the door'}
          </button>
          {any && (
            <button
              className="btn"
              onClick={() => {
                st().jump({ tab: 'test', testView: 'schedule', guideBoard: id })
                onClose()
              }}
            >
              <Activity size={16} /> Test it
            </button>
          )}
        </>
      }
    >
      <div className="col gap12">
        <BoardForm id={id} />
        <NotesOn on={{ t: 'board', id }} />
      </div>
    </Modal>
  )
}
