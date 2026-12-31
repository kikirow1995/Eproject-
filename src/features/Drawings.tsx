// Drawings to print: a plan of each floor to scale, and the chart for the door of each board.

import { FileText, PanelTop, Printer } from 'lucide-react'
import { useState } from 'react'
import { safeName } from '../model/actions'
import { today } from '../model/ops'
import { isLinked } from '../model/site'
import { readOnly, useProject, useStore } from '../model/store'
import type { DrawingInfo, ID } from '../model/types'
import { whoIsHere } from '../platform/me'
import { showPdfSoon } from '../ui/pdf'
import { printAs, showDoorChart } from '../print/doorChart'
import { defaultChartOpts, defaultPlanOpts, drawnAs, nextRev, sheets } from '../print/sheets'
import { twice } from '../ui/lazy'
import { Empty, Fold, Seg, Text, Toggle } from '../ui/kit'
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

/** What is written in the corner of every sheet. It is kept with the job, and what is left blank is filled in as it says. */
function Corner({ by }: { by?: string }) {
  const p = useProject()
  const mutate = useStore((s) => s.mutate)
  const now = drawnAs(p, by)
  const set = (more: DrawingInfo) =>
    mutate((d) => {
      const all = { ...d.drawings, ...more }
      for (const k of Object.keys(all) as (keyof DrawingInfo)[]) if (!all[k]) delete all[k]
      if (Object.keys(all).length) d.drawings = all
      else delete d.drawings
    }, `drawings-${Object.keys(more)[0]}`)
  // a revision is dated the day it is made
  const revise = (rev: string) => set({ rev, date: rev ? today() : '' })
  return (
    <Fold title="Drawing number and revision" say={`${now.no}, revision ${now.rev}${now.by ? `, drawn by ${now.by}` : ''}`}>
      <div className="grid c2">
        <Text label="Drawing number" value={p.drawings?.no} placeholder={now.no} onChange={(no) => set({ no })} />
        <Text label="Drawn by" value={p.drawings?.by} placeholder={now.by || 'Name'} onChange={(v) => set({ by: v })} />
        <Text label="Revision" value={p.drawings?.rev} placeholder={now.rev} onChange={revise} />
        <Text label="Date of the revision" type="date" value={now.date} onChange={(date) => set({ date })} />
      </div>
      <div>
        <button className="btn" onClick={() => revise(nextRev(now.rev))}>
          Start revision {nextRev(now.rev)}
        </button>
      </div>
    </Fold>
  )
}

export function DrawingsView() {
  const p = useProject()
  // a copy that was handed over was drawn by somebody else, and so was another firm's job
  const engineers = useStore((s) => s.settings.engineers)
  const by = p.shared || p.from ? undefined : whoIsHere({ engineers })?.name
  const looking = useStore(readOnly)
  const [busy, setBusy] = useState<'plan' | 'chart'>()
  const [plan, setPlan] = useState(defaultPlanOpts)
  // an attic with nothing in it can be asked for, and is not printed unless it is
  const [offLevels, setOffLevels] = useState(() => new Set<ID>(without(sheets(p, true).map((s) => s.l.id), new Set(sheets(p).map((s) => s.l.id)))))
  const [chart, setChart] = useState(defaultChartOpts)
  const [offBoards, setOffBoards] = useState(new Set<ID>())
  const floors = sheets(p, true).map((s) => ({ id: s.l.id, name: s.title }))
  const boards = p.boards.filter((b) => b.kind !== 'meter').map((b) => ({ id: b.id, name: b.name }))
  const levels = without(floors.map((x) => x.id), offLevels)
  const doors = without(boards.map((x) => x.id), offBoards)

  const make = async (what: 'plan' | 'chart') => {
    const { settings, toast } = useStore.getState()
    const show = showPdfSoon()
    setBusy(what)
    try {
      if (what === 'chart') return await showDoorChart({ ...chart, boards: doors })
      const doc = await twice(() => import('../print/planPdf')).then((m) => m.buildPlanPdf(p, printAs(p, settings), { ...plan, levels, by }))
      show({ blob: doc.output('blob'), name: `${safeName(p.name)}-drawings.pdf`, title: `Drawings — ${p.name}` })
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
          <FileText size={22} style={{ color: 'var(--accent)', flex: '0 0 auto' }} />
          <div className="grow">
            <b>Floor plans</b>
            <div className="small muted">Each floor on its own sheet, to scale, with a key to what is on it, the circuits, and the job and your name in the corner.</div>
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
          {p.assets.some((a) => !isLinked(a)) && <Toggle label="Furniture and equipment" checked={!!plan.furniture} onChange={(furniture) => setPlan({ ...plan, furniture })} />}
        </div>
        {!looking && <Corner by={by} />}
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
            <PanelTop size={22} style={{ color: 'var(--accent)', flex: '0 0 auto' }} />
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
