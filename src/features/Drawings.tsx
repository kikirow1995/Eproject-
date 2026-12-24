// Drawings to print: a plan of each floor to scale, and the chart for the door of each board.

import { FileText, PanelTop, Printer } from 'lucide-react'
import { useState } from 'react'
import { safeName } from '../model/actions'
import { settingsOn } from '../model/company'
import { useProject, useStore } from '../model/store'
import type { ID } from '../model/types'
import { showPdf } from '../ui/pdf'
import { defaultChartOpts, defaultPlanOpts, sheets } from '../print/sheets'
import { twice } from '../ui/lazy'
import { Empty, Seg, Toggle } from '../ui/kit'
import './work.css'

const without = (all: ID[], off: Set<ID>) => all.filter((x) => !off.has(x))

/** Which to print, by tapping the ones not wanted off. One on its own needs no choosing. */
function Pick({ items, off, onChange }: { items: { id: ID; name: string }[]; off: Set<ID>; onChange: (s: Set<ID>) => void }) {
  if (items.length < 2) return null
  return (
    <div className="cover-list">
      {items.map((x) => (
        <button
          key={x.id}
          className={`cover ${off.has(x.id) ? '' : 'on'}`}
          aria-pressed={!off.has(x.id)}
          onClick={() => {
            const s = new Set(off)
            if (!s.delete(x.id)) s.add(x.id)
            onChange(s)
          }}
        >
          <span className="ellipsis">{x.name}</span>
        </button>
      ))}
    </div>
  )
}

export function DrawingsView() {
  const p = useProject()
  const [busy, setBusy] = useState<'plan' | 'chart'>()
  const [plan, setPlan] = useState(defaultPlanOpts)
  const [offLevels, setOffLevels] = useState(new Set<ID>())
  const [chart, setChart] = useState(defaultChartOpts)
  const [offBoards, setOffBoards] = useState(new Set<ID>())
  const floors = sheets(p).map((s) => ({ id: s.l.id, name: s.title }))
  const boards = p.boards.filter((b) => b.kind !== 'meter').map((b) => ({ id: b.id, name: b.name }))
  const levels = without(floors.map((x) => x.id), offLevels)
  const doors = without(boards.map((x) => x.id), offBoards)

  const make = async (what: 'plan' | 'chart') => {
    const { settings: own, toast } = useStore.getState()
    // on a copy that was handed over, the drawings carry the name of whoever drew them
    const settings = p.shared ? { ...own, company: { ...own.company, address: '', postcode: '', ...p.shared.by } } : settingsOn(p, own)
    setBusy(what)
    try {
      const doc = what === 'plan' ? await twice(() => import('../print/planPdf')).then((m) => m.buildPlanPdf(p, settings, { ...plan, levels })) : await twice(() => import('../print/chartPdf')).then((m) => m.buildChartPdf(p, settings, { ...chart, boards: doors }))
      showPdf({ blob: doc.output('blob'), name: `${safeName(p.name)}-${what === 'plan' ? 'drawings' : 'circuit-chart'}.pdf`, title: `${what === 'plan' ? 'Drawings' : 'Circuit chart'} — ${p.name}` })
    } catch {
      toast('The PDF could not be made. Please try again.')
    } finally {
      setBusy(undefined)
    }
  }

  if (!floors.length) return <Empty icon={<Printer size={30} />} title="Nothing to print yet" text="Draw a room or two, and each floor can be printed to scale from here." />
  return (
    <>
      <div className="card col gap12">
        <div className="row gap12">
          <FileText size={22} style={{ color: 'var(--accent)' }} />
          <div className="grow">
            <b>Floor plans</b>
            <div className="small muted">Each floor on its own sheet, to scale, with a key, the circuits and your name in the corner.</div>
          </div>
        </div>
        <Pick items={floors} off={offLevels} onChange={setOffLevels} />
        <div className="row wrap gap12">
          <Seg
            value={plan.paper}
            onChange={(paper) => setPlan({ ...plan, paper })}
            options={[
              { value: 'a3', label: 'A3' },
              { value: 'a4', label: 'A4' },
            ]}
          />
          <Toggle label="Cable routes" checked={plan.cables} onChange={(cables) => setPlan({ ...plan, cables })} />
          <Toggle label="Circuit numbers" checked={plan.numbers} onChange={(numbers) => setPlan({ ...plan, numbers })} />
          <Toggle label="Room sizes" checked={plan.sizes} onChange={(sizes) => setPlan({ ...plan, sizes })} />
        </div>
        <div>
          <button className="btn primary" disabled={!levels.length || !!busy} onClick={() => void make('plan')}>
            <Printer size={16} /> {busy === 'plan' ? 'Drawing…' : levels.length === 1 ? 'Make the drawing' : `Make ${levels.length} drawings`}
          </button>
        </div>
        <div className="tiny muted">To measure off the paper, print at actual size and not “fit to page”. The bar in the corner shows whether it came out right.</div>
      </div>
      {boards.length > 0 && (
        <div className="card col gap12">
          <div className="row gap12">
            <PanelTop size={22} style={{ color: 'var(--accent)' }} />
            <div className="grow">
              <b>Circuit chart for the board door</b>
              <div className="small muted">What each way feeds and what protects it, with the notices to go beside it.</div>
            </div>
          </div>
          <Pick items={boards} off={offBoards} onChange={setOffBoards} />
          <div className="row wrap gap12">
            <Seg
              value={chart.paper}
              onChange={(paper) => setChart({ ...chart, paper })}
              options={[
                { value: 'a5', label: 'A5' },
                { value: 'a4', label: 'A4' },
              ]}
            />
            <Toggle label="Rooms each one serves" checked={chart.rooms} onChange={(rooms) => setChart({ ...chart, rooms })} />
            <Toggle label="RCD and inspection notices" checked={chart.notices} onChange={(notices) => setChart({ ...chart, notices })} />
          </div>
          <div>
            <button className="btn primary" disabled={!doors.length || !!busy} onClick={() => void make('chart')}>
              <Printer size={16} /> {busy === 'chart' ? 'Making…' : doors.length === 1 ? 'Make the chart' : `Make ${doors.length} charts`}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
