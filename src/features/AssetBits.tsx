// What the plan and the Assets page both need of an asset: the boxes of its record, and the ways onto the register for
// what is drawn already.

import { ClipboardList, Copy, Plug, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { onRegister } from '../model/actions'
import { assetWhere, dueState, makerOf, typeName } from '../model/assets'
import { setAssetType } from '../model/assettype'
import { isAway, putAwayKind } from '../model/away'
import { ASSET_CATEGORY, kindName } from '../model/catalog'
import { count } from '../model/included'
import { toTest } from '../model/patround'
import { ASSET_TYPES, buildingCode, isLinked, notOnRegister, recordType, staysOn, whoHas } from '../model/site'
import { useProject, useStore } from '../model/store'
import type { Asset, ID, Project } from '../model/types'
import { Field, fmtDate, Select, Text } from '../ui/kit'
import { roomNameOf } from './Diagram'

const act = () => useStore.getState()

/**
 * The number of a thing, to be changed. It is kept when Enter is pressed or the box is left, and not at every letter: on the way to
 * 12 there is a 1, and that is somebody else's. One that another has already is not kept, however it is written, and it says whose it is.
 */
export function NumberField({ a, label = 'Number', hint }: { a: Pick<Asset, 'id' | 'tag'>; label?: string; hint?: string }) {
  const p = useProject()
  const [typed, setTyped] = useState<string>()
  const tag = typed?.trim() ?? ''
  const has = tag && tag !== a.tag ? whoHas(p, tag, a.id) : undefined
  const keep = () => {
    if (typed === undefined || has) return
    setTyped(undefined)
    if (tag && tag !== a.tag)
      act().mutate((d) => {
        const x = d.assets.find((q) => q.id === a.id)
        if (x) x.tag = tag
      })
  }
  // a panel that is put away with a tap on a phone goes without the box ever having been left
  const last = useRef(keep)
  useEffect(() => void (last.current = keep))
  useEffect(() => () => last.current(), [])
  return (
    <Field label={label} hint={has ? <span className="bad-text">{`That is the number of ${has.name}, ${assetWhere(p, has, roomNameOf(p, has))}. This is still ${a.tag || 'without one'}.`}</span> : hint}>
      <input
        value={typed ?? a.tag}
        style={{ fontWeight: 700 }}
        aria-invalid={!!has}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => setTyped(e.target.value)}
        onBlur={keep}
        onKeyDown={(e) => {
          if (e.key === 'Enter') keep()
          else if (e.key === 'Escape' && typed !== undefined) {
            e.stopPropagation()
            setTyped(undefined)
          }
        }}
      />
    </Field>
  )
}

/** On the card of something that plugs in: how it stands, and the way to test it. */
export function PatOnCard({ a }: { a: Asset }) {
  if (!toTest(a)) return null
  const last = a.pat[0]
  const due = dueState(a)
  return (
    <div className="row record-link">
      <span className={`chip ${last ? (last.result === 'pass' ? 'ok' : 'bad') : ''}`}>{last ? (last.result === 'pass' ? 'Pass' : 'Fail') : 'Not tested'}</span>
      <span className={`small grow ellipsis ${due === 'overdue' ? 'bad-text' : 'muted'}`}>{[last && fmtDate(last.date), a.nextDue && `${due === 'overdue' ? 'was due' : 'due'} ${fmtDate(a.nextDue)}`].filter(Boolean).join(' · ') || 'It plugs in, so it wants a PAT test'}</span>
      <button className="btn sm" data-edit onClick={() => act().jump({ tab: 'assets', pat: a.id })}>
        <Plug size={15} /> Test it
      </button>
    </div>
  )
}

/** The boxes of a record, saved as they are typed. `full`: with the ones that are only on the Assets page. Furniture has a name and a number, and nothing that is ever due. */
export function AssetFields({ id, full, naming }: { id: ID; full?: boolean; naming?: boolean }) {
  const p = useProject()
  const a = p.assets.find((x) => x.id === id)
  if (!a) return null
  const set = (fn: (x: Asset) => void, key?: string) =>
    act().mutate((d) => {
      const x = d.assets.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  const bld = p.buildings.find((b) => b.id === a.buildingId)
  /** What the app puts on the register is what it is drawn as. */
  const fixed = isLinked(a) && (!!a.boardId || staysOn(p, a))
  const like = a.plain ? undefined : makerOf(p, a)
  return (
    <div className="grid c2">
      {a.boardId ? (
        <div className="issue info span2">The record of a board: its name and place follow the board on the plan.</div>
      ) : (
        <Field label="Name" className="span2">
          {/* one that has just been added is waiting to be called what it is */}
          <input key={id} value={a.name} autoFocus={naming} onFocus={(e) => naming && e.target.select()} onChange={(e) => set((x) => void (x.name = e.target.value), `an${id}`)} />
        </Field>
      )}
      <NumberField key={a.id} a={a} label={a.plain ? 'Number' : 'Asset number'} hint={full && bld && p.kind === 'site' ? `${bld.name} — numbers begin ${buildingCode(p, bld)}-` : undefined} />
      <Field label="What it is" hint={full && fixed ? 'This is the record of something on the plan. To change what it is, press Show it on the plan and change it there.' : undefined}>
        <select value={a.lib ? '' : (a.kind ?? '')} disabled={fixed} onChange={(e) => set((x) => setAssetType(p, x, e.target.value))}>
          {(a.lib || !a.kind) && <option value="">{a.lib ? typeName(a, p) : ASSET_CATEGORY[a.category].label}</option>}
          {[false, true].map((outdoor) => (
            <optgroup key={String(outdoor)} label={outdoor ? 'Out of doors' : 'In a building'}>
              {ASSET_TYPES.filter((t) => !!t.outdoor === outdoor).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} — {t.code}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </Field>
      {!a.plain && (
        <>
          <Text label="Make" value={a.make} onChange={(v) => set((x) => void (x.make = v), `am${id}`)} />
          <Text label="Model" value={a.model} onChange={(v) => set((x) => void (x.model = v), `amo${id}`)} />
          {like && (
            <button className="btn sm ghost span2 like-last" data-edit title="Put in the make and model of the last one like it" onClick={() => set((x) => void Object.assign(x, { make: like.make, model: like.model }))}>
              <Copy size={14} /> <span className="ellipsis">Same as {like.tag || like.name}: {[like.make, like.model].filter(Boolean).join(' ')}</span>
            </button>
          )}
          {full && <Text label="Serial number" value={a.serial} onChange={(v) => set((x) => void (x.serial = v), `as${id}`)} />}
          <Select
            label="Condition"
            value={a.condition}
            onChange={(v) => set((x) => void (x.condition = v))}
            options={[
              { value: 'good', label: 'Good' },
              { value: 'fair', label: 'Fair' },
              { value: 'poor', label: 'Poor' },
              { value: 'defective', label: 'Defective' },
            ]}
          />
          {full && <Text label="Installed" type="date" value={a.installed} onChange={(v) => set((x) => void (x.installed = v))} />}
          {full && <Text label="Last inspected / serviced" type="date" value={a.lastService} onChange={(v) => set((x) => void (x.lastService = v))} />}
          <Text label="Next due" type="date" value={a.nextDue} onChange={(v) => set((x) => void (x.nextDue = v))} />
        </>
      )}
    </div>
  )
}

const recordOf = (p: Project, of: { pointId?: ID; boardId?: ID }) => p.assets.find((x) => (of.pointId ? x.pointId === of.pointId : x.boardId === of.boardId))

/** On the panel of an item or a board that has no record and may have one: the way to give it one. */
export function PutOnRegister({ pointId, boardId }: { pointId?: ID; boardId?: ID }) {
  const p = useProject()
  const pt = pointId ? p.points.find((x) => x.id === pointId) : undefined
  if (recordOf(p, { pointId, boardId }) || (pointId && !(pt && recordType(p, pt.kind)))) return null
  return (
    <button className="btn sm" data-edit title="Keep its make, serial number, service dates and tests" onClick={() => onRegister(pointId ? { pointId } : { boardId: boardId! })}>
      <ClipboardList size={15} /> Put it on the register
    </button>
  )
}

/** On the panel of an item or a board that is on the register: its code, and the way to its record. */
export function RecordLink({ p, pointId, boardId }: { p: Project; pointId?: ID; boardId?: ID }) {
  const a = recordOf(p, { pointId, boardId })
  if (!a) return null
  return (
    <div className="row record-link">
      <span className="code-chip">{a.tag}</span>
      <span className="small muted grow ellipsis">On the asset register</span>
      <button className="btn sm" onClick={() => act().jump({ tab: 'assets', assetId: a.id })}>
        <ClipboardList size={15} /> Record
      </button>
    </div>
  )
}

/** What is put away once and for all when nobody wants the offer below. */
const AWAY = 'register'

/** What is drawn and could be on the register, a press for each sort or for all of it. Put away, it does not come back. */
export function FromDrawing() {
  const p = useProject()
  const missing = useMemo(() => notOnRegister(p), [p])
  if (!missing.length || isAway(p, AWAY)) return null
  const all = missing.flatMap((x) => x.ids)
  return (
    <div className="card tight row wrap from-drawing" data-edit>
      <span className="small muted">On the drawing, but not on this list</span>
      {missing.map((x) => (
        <button key={x.kind} className="btn sm" title="Put on the register" onClick={() => onRegister(...x.ids.map((pointId) => ({ pointId })))}>
          <Plus size={14} /> {x.ids.length === 1 ? kindName(x.kind).replace(/ supply$/i, '') : count(x.ids.length, kindName(x.kind))}
        </button>
      ))}
      {missing.length > 1 && (
        <button className="btn sm primary" onClick={() => onRegister(...all.map((pointId) => ({ pointId })))}>
          {all.length === 2 ? 'Put both on it' : `Put all ${all.length} on it`}
        </button>
      )}
      <span className="grow" />
      <button
        className="icon-btn sm"
        aria-label="Put this away"
        title="Put this away"
        onClick={() => {
          act().mutate((d) => putAwayKind(d, AWAY, 'What is on the drawing and not on the asset register'))
          act().toastUndo('Put away. Anything drawn can still go on the register from its own panel')
        }}
      >
        <X size={16} />
      </button>
    </div>
  )
}
