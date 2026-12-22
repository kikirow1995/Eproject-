import { Cable as CableIcon, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CABLE_TYPE, CABLE_TYPES } from '../elec/bs7671'
import { cableSize, mergeSpec, ownSize, usualCpc } from '../elec/cables'
import { CORE_COUNTS, cableMakeup, coreName, isLighting, rewireLighting } from '../model/lighting'
import { keepCable, normaliseCable } from '../model/ops'
import { useProject, useStore, useUi } from '../model/store'
import type { Cable, CableSpec, CableTypeId, Circuit, ID } from '../model/types'
import { Field, Modal, Select } from '../ui/kit'

const act = () => useStore.getState()

/** A row of things to pick from with one tap; the one in use is kept in sight. */
function Chips<T extends string | number>(props: { label: string; value: T; options: { value: T; label: string; sub?: string }[]; onChange: (v: T) => void }) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('.on')
    const box = row.current
    if (on && box) box.scrollLeft = on.offsetLeft - box.clientWidth / 2 + on.clientWidth / 2
  }, [props.value, props.options.length])
  return (
    <div className="field">
      <label>{props.label}</label>
      <div className="pick-row" ref={row} role="radiogroup" aria-label={props.label}>
        {props.options.map((o) => (
          <button key={String(o.value)} role="radio" aria-checked={o.value === props.value} className={`pick ${o.value === props.value ? 'on' : ''}`} onClick={() => props.onChange(o.value)}>
            {o.label}
            {o.sub && <small>{o.sub}</small>}
          </button>
        ))}
      </div>
    </div>
  )
}

const CPCS = [1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95]

/** Type, size, cores and earth of a cable, each a tap away. */
export function CableFields(props: { type: CableTypeId; csa: number; cpc: number; cores: number; name?: string; onChange: (patch: CableSpec) => void }) {
  const t = CABLE_TYPE[props.type]
  const flat = t.cpc
  const cores = props.type === 'te' ? CORE_COUNTS.filter((n) => n <= 4) : CORE_COUNTS
  return (
    <>
      <Select label="Type" value={props.type} onChange={(type) => props.onChange({ type })} options={CABLE_TYPES.map((x) => ({ value: x.id, label: x.label }))} />
      <Chips label="Size, mm²" value={props.csa} onChange={(csa) => props.onChange({ csa })} options={t.sizes.map((s) => ({ value: s, label: String(s) }))} />
      <Chips label="Cores, besides the earth" value={props.cores} onChange={(n) => props.onChange({ cores: n })} options={(!props.cores || cores.includes(props.cores) ? cores : [...cores, props.cores]).map((n) => ({ value: n, label: String(n), sub: props.type === 'te' ? (n === 1 ? 'single' : n === 2 ? 'twin' : undefined) : undefined }))} />
      <div className="grid c2">
        {!flat && <Select label="Earth" value={props.cpc} onChange={(cpc) => props.onChange({ cpc })} options={[...new Set([...CPCS, props.cpc])].sort((a, b) => a - b).map((s) => ({ value: s, label: `${s} mm²` }))} />}
        <Field label="Called" className={flat ? 'span2' : undefined}>
          <input value={props.name ?? ''} placeholder={props.cores ? coreName(props.type, props.cores) : 'Cat 6, alarm cable…'} onChange={(e) => props.onChange({ name: e.target.value })} />
        </Field>
      </div>
    </>
  )
}

/** What a cable is, at the top of its panel: change any of it there and then. */
export function CableCard({ id }: { id: ID }) {
  const p = useProject()
  const cb = p.cables.find((x) => x.id === id)
  const c = p.circuits.find((x) => x.id === cb?.circuitId)
  if (!cb || !c) return null
  const z = cableSize(c, cb)
  const m = cableMakeup(p, cb)
  const own = ownSize(c, cb)
  const others = p.cables.filter((k) => k.circuitId === c.id).length - 1
  const change = (patch: CableSpec, key?: string) =>
    act().mutate((d) => {
      const k = d.cables.find((x) => x.id === id)
      const cc = d.circuits.find((x) => x.id === k?.circuitId)
      if (!k || !cc) return
      // a number of cores that is what the job takes anyway is not a difference worth keeping
      const next = { ...patch }
      if ('cores' in next) {
        delete k.uses
        if (next.cores === m.usual) next.cores = undefined
      }
      const spec = mergeSpec(cc, k.spec, next)
      if (spec) k.spec = spec
      else delete k.spec
      keepCable(k)
    }, key)
  return (
    <div className="card tight col gap8 cable-card">
      <div className="row between">
        <div className="section-title" style={{ margin: 0 }}>
          <CableIcon size={12} style={{ verticalAlign: -1 }} /> This cable
        </div>
        <span className={`chip ${own || cb.spec?.cores ? 'accent' : ''}`}>
          {m.name} · {z.csa} mm²
        </span>
      </div>
      <CableFields type={z.type} csa={z.csa} cpc={z.cpc} cores={m.cores} name={cb.spec?.name} onChange={(patch) => change(patch, 'name' in patch ? `cn${id}` : undefined)} />
      {(own || cb.spec) && (
        <div className="row gap6 wrap">
          {own && others > 0 && (
            <button
              className="btn sm"
              onClick={() => {
                act().mutate((d) => spreadToCircuit(d.circuits.find((x) => x.id === c.id)!, d.cables, z))
                act().toast(`${c.name}: every cable is now ${CABLE_TYPE[z.type].short} ${z.csa} mm²`)
              }}
            >
              Use for the whole circuit
            </button>
          )}
          <button
            className="btn sm ghost"
            onClick={() =>
              act().mutate((d) => {
                const k = d.cables.find((x) => x.id === id)
                if (!k) return
                delete k.spec
                delete k.uses
              })
            }
          >
            <RotateCcw size={14} /> Same as its circuit
          </button>
        </div>
      )}
    </div>
  )
}

/** Make a type and size the circuit's own, on every one of its cables. */
function spreadToCircuit(c: Circuit, cables: Cable[], z: { type: CableTypeId; csa: number; cpc: number }) {
  c.cable = z.type
  c.csa = z.csa
  c.cpc = z.cpc
  normaliseCable(c)
  for (const k of cables) {
    if (k.circuitId !== c.id || !k.spec) continue
    delete k.spec.type
    delete k.spec.csa
    delete k.spec.cpc
    if (!Object.keys(k.spec).length) delete k.spec
  }
}

/** On the Cable tool's bar: what the next cable drawn will be. */
export function CablePen() {
  const p = useProject()
  const ui = useUi()
  const [open, setOpen] = useState(false)
  const from = ui.cableDraft?.from
  const fromPt = from?.t === 'p' ? p.points.find((x) => x.id === from.id) : undefined
  const c = p.circuits.find((x) => x.id === (fromPt?.circuitId ?? ui.activeCircuitId)) ?? p.circuits[0]
  if (!c) return null
  const pen = ui.cablePen
  const z = cableSize(c, { spec: pen })
  const set = (patch: CableSpec) => {
    const next: CableSpec = { ...pen, ...patch }
    if ('type' in patch) {
      // a size this type is not made in moves to the next one up
      const sizes = CABLE_TYPE[next.type!].sizes
      const csa = next.csa ?? c.csa
      next.csa = sizes.includes(csa) ? csa : (sizes.find((x) => x >= csa) ?? sizes[sizes.length - 1])
    }
    if ('type' in patch || 'csa' in patch) delete next.cpc
    if (!next.name) delete next.name
    if (!next.cores) delete next.cores
    act().setUi({ cablePen: next })
  }
  const words = pen ? `${pen.name || (pen.cores ? coreName(z.type, pen.cores) : CABLE_TYPE[z.type].short)} · ${z.csa} mm²` : 'As the circuit'
  return (
    <>
      <button className={`chip leg-chip ${pen ? 'on' : ''}`} onClick={() => setOpen(true)} title="Choose the type, size and cores of the cable you are about to draw">
        <CableIcon size={13} /> {words}
      </button>
      {open && createPortal(
        <Modal
          title="The cable you are drawing"
          onClose={() => setOpen(false)}
          footer={
            <>
              {pen && (
                <button
                  className="btn"
                  onClick={() => {
                    act().setUi({ cablePen: undefined })
                    setOpen(false)
                  }}
                >
                  <RotateCcw size={15} /> As the circuit
                </button>
              )}
              <span className="grow" />
              <button className="btn primary" onClick={() => setOpen(false)}>
                Done
              </button>
            </>
          }
        >
          <div className="col gap8">
            <div className="small muted">Every cable you draw is this until you change it. Tap a cable once it is in to change just that one.</div>
            <CableFields type={z.type} csa={z.csa} cpc={pen?.cpc ?? (pen?.type || pen?.csa ? usualCpc(z.type, z.csa) : z.cpc)} cores={pen?.cores ?? 0} name={pen?.name} onChange={(patch) => set(patch.cores && patch.cores === pen?.cores ? { cores: undefined } : patch)} />
            <div className="tiny muted">{pen?.cores ? 'Tap the number of cores again to leave it to the app.' : 'Cores: left to the app — two for a supply or a switch drop, three between two-way switches or to a fan.'}</div>
          </div>
        </Modal>,
        // the bar scrolls and clips what is in it: the window belongs to the page
        document.body,
      )}
    </>
  )
}

/** After a cable's job or cores are changed by hand, lay the rest of a lighting circuit out round it. */
export function settleRound(d: { circuits: Circuit[] } & Parameters<typeof rewireLighting>[0], circuitId: ID) {
  if (isLighting(d.circuits.find((x) => x.id === circuitId))) rewireLighting(d, circuitId)
}
