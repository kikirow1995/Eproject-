// What is on a circuit says how much it takes: a box for the figure off the plate of each thing
// on it, which the design current then goes by.

import { useState } from 'react'
import { plateAmps, plateVolts, platesOn, setPlate } from '../elec/load'
import { pointKind } from '../model/catalog'
import { useProject, useStore } from '../model/store'
import type { ID, Point } from '../model/types'
import { Num } from '../ui/kit'

const same = (a: Point, b: Point) => a.kw === b.kw && a.amps === b.amps

/** The two boxes for one item, or for several alike: whichever is typed in empties the other. */
export function PlateBox({ of, label, three }: { of: Point[]; label: string; three?: boolean }) {
  const u0 = useProject().supply.u0
  const pt = of[0]
  const kind = pointKind(pt.kind)
  const amps = plateAmps(pt, three ? 3 : 1, u0)
  const put = (x: Pick<Point, 'kw' | 'amps'>) =>
    useStore.getState().mutate(
      (d) =>
        setPlate(
          d,
          of.map((q) => q.id),
          x,
        ),
      `plate${pt.id}`,
    )
  return (
    <div className="grid c2 plate">
      <Num label={label} unit="kW" value={pt.kw} dp={2} min={0} placeholder={`${kind.watts / 1000} is usual`} onChange={(kw) => put({ kw })} hint={pt.kw && amps ? `${amps.toFixed(1)} A${three ? ' a phase' : ''} at ${Math.round(plateVolts(pt.kind, u0) * (three ? Math.sqrt(3) : 1))} V` : undefined} />
      <Num label={three ? 'or amps a phase' : 'or amps'} unit="A" value={pt.amps} dp={1} min={0} onChange={(a) => put({ amps: a })} />
    </div>
  )
}

/** Boxes for everything on a circuit that has a plate to read. Nothing at all for sockets, lights and alarms: what they carry is anybody's guess. */
export function PlateBoxes({ circuitId }: { circuitId: ID }) {
  const p = useProject()
  const [apart, setApart] = useState(false)
  const c = p.circuits.find((x) => x.id === circuitId)
  const on = c
    ? platesOn(
        c,
        p.points.filter((x) => x.circuitId === circuitId),
      )
    : []
  if (!c || !on.length) return null
  // several of a kind are asked about once, for as long as they are all alike
  const kinds = [...new Set(on.map((x) => x.kind))].map((k) => on.filter((x) => x.kind === k))
  const rows = kinds.flatMap((of) => (of.length > 1 && (apart || of.some((x) => !same(x, of[0]))) ? of.map((x) => [x]) : [of]))
  const name = (of: Point[]) => (of.length > 1 ? `${of.length} × ${pointKind(of[0].kind).label}, each` : of[0].label || pointKind(of[0].kind).label)
  return (
    <div className="col gap8">
      {rows.map((of) => (
        <PlateBox key={of[0].id} of={of} label={name(of)} three={c.phase === '3P'} />
      ))}
      <div className="row wrap" style={{ gap: 8 }}>
        <span className="tiny faint grow">What it says on the plate. The design current goes by it once there is a figure for everything here.</span>
        {rows.some((of) => of.length > 1) && (
          <button type="button" className="btn sm ghost" data-edit onClick={() => setApart(true)}>
            They are not all the same
          </button>
        )}
      </div>
    </div>
  )
}
