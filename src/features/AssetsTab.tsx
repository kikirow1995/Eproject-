import { Download, Eye, Footprints, Package, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { downloadText, safeName } from '../model/actions'
import { ASSET_CATEGORIES, ASSET_CATEGORY } from '../model/catalog'
import { today } from '../model/ops'
import { useProject, useStore, useUi } from '../model/store'
import type { Asset, ID, PatRecord, Project } from '../model/types'
import { confirmDialog, Empty, fmtDate, Modal, Num, Select, Text, Toggle } from '../ui/kit'
import { roomNameOf } from './Diagram'
import { CircuitSelect } from './Inspector'

export type Due = 'overdue' | 'soon' | 'ok' | 'none'

export function dueState(a: Asset): Due {
  if (!a.nextDue) return 'none'
  const t = today()
  if (a.nextDue < t) return 'overdue'
  const soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10)
  return a.nextDue <= soon ? 'soon' : 'ok'
}

function where(p: Project, a: Asset): string {
  const b = p.buildings.find((x) => x.id === a.buildingId)
  const l = b?.levels.find((x) => x.id === a.levelId)
  return [roomNameOf(p, a), l?.name, p.buildings.length > 1 ? b?.name : ''].filter((x, i, arr) => x && arr.indexOf(x) === i).join(' · ')
}

function DueChip({ a }: { a: Asset }) {
  const d = dueState(a)
  if (d === 'none') return <span className="chip">No date</span>
  return <span className={`chip ${d === 'overdue' ? 'bad' : d === 'soon' ? 'warn' : 'ok'}`}>{d === 'overdue' ? 'Overdue' : 'Due'} {fmtDate(a.nextDue)}</span>
}

function AssetModal({ id, onClose }: { id: ID; onClose: () => void }) {
  const p = useProject()
  const a = p.assets.find((x) => x.id === id)
  const [rec, setRec] = useState<PatRecord | null>(null)
  if (!a) return null
  const { mutate, goTo } = useStore.getState()
  const set = (fn: (x: Asset) => void, key?: string) =>
    mutate((d) => {
      const x = d.assets.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  return (
    <Modal
      wide
      title={
        <span className="row">
          <span className="dot" style={{ background: ASSET_CATEGORY[a.category].color, width: 12, height: 12, borderRadius: 3 }} />
          <span className="ellipsis">{a.name}</span>
          <DueChip a={a} />
        </span>
      }
      onClose={onClose}
      footer={
        <>
          <button
            className="btn danger"
            onClick={async () => {
              if (!(await confirmDialog('Delete this asset?', 'Its record and test history will be removed. You can undo this.'))) return
              onClose()
              mutate((d) => void (d.assets = d.assets.filter((x) => x.id !== id)))
            }}
          >
            <Trash2 size={16} /> Delete
          </button>
          <span className="grow" />
          <button className="btn" onClick={() => goTo({ t: 'asset', id })}>
            <Eye size={16} /> Show on plan
          </button>
          <button className="btn primary" onClick={() => goTo({ t: 'asset', id }, true)}>
            <Footprints size={16} /> Walk to it
          </button>
        </>
      }
    >
      <div className="split">
        <div className="col gap12">
          <div className="grid c2">
            <Text label="Name" value={a.name} className="span2" onChange={(v) => set((x) => void (x.name = v), `an${id}`)} />
            <Text label="Tag / asset ID" value={a.tag} onChange={(v) => set((x) => void (x.tag = v), `at${id}`)} />
            <Select label="Category" value={a.category} onChange={(v) => set((x) => void (x.category = v))} options={ASSET_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} />
            <Text label="Make" value={a.make} onChange={(v) => set((x) => void (x.make = v), `am${id}`)} />
            <Text label="Model" value={a.model} onChange={(v) => set((x) => void (x.model = v), `amo${id}`)} />
            <Text label="Serial number" value={a.serial} onChange={(v) => set((x) => void (x.serial = v), `as${id}`)} />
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
            <Text label="Installed" type="date" value={a.installed} onChange={(v) => set((x) => void (x.installed = v))} />
            <Text label="Last inspected / serviced" type="date" value={a.lastService} onChange={(v) => set((x) => void (x.lastService = v))} />
            <Text label="Next due" type="date" value={a.nextDue} onChange={(v) => set((x) => void (x.nextDue = v))} />
            <CircuitSelect p={p} value={a.circuitId} onChange={(cid) => set((x) => void (x.circuitId = cid))} label="Supplied by" none="Not recorded" />
          </div>
          <Text label="Notes" value={a.notes} area rows={3} onChange={(v) => set((x) => void (x.notes = v), `ano${id}`)} />
          <div className="small muted">Location: {where(p, a)}</div>
        </div>
        <div className="col gap12">
          <div className="row between">
            <div className="section-title" style={{ margin: 0 }}>
              Inspection and test history
            </div>
            <button className="btn sm" onClick={() => setRec({ date: today(), cls: 'I', visual: true, result: 'pass', by: '', note: '' })}>
              <Plus size={14} /> Add test
            </button>
          </div>
          {rec && (
            <div className="work">
              <div className="grid c2">
                <Text label="Date" type="date" value={rec.date} onChange={(v) => setRec({ ...rec, date: v })} />
                <Select
                  label="Class"
                  value={rec.cls}
                  onChange={(v) => setRec({ ...rec, cls: v })}
                  options={[
                    { value: 'I', label: 'Class I (earthed)' },
                    { value: 'II', label: 'Class II (double insulated)' },
                    { value: 'III', label: 'Class III (SELV)' },
                  ]}
                />
                <Num label="Earth continuity" unit="Ω" value={rec.earthOhm} dp={2} min={0} onChange={(v) => setRec({ ...rec, earthOhm: v })} />
                <Num label="Insulation resistance" unit="MΩ" value={rec.irMOhm} dp={1} min={0} onChange={(v) => setRec({ ...rec, irMOhm: v })} />
                <Text label="Tested by" value={rec.by} onChange={(v) => setRec({ ...rec, by: v })} />
                <Select
                  label="Result"
                  value={rec.result}
                  onChange={(v) => setRec({ ...rec, result: v })}
                  options={[
                    { value: 'pass', label: 'Pass' },
                    { value: 'fail', label: 'Fail' },
                  ]}
                />
              </div>
              <Toggle label="Visual inspection satisfactory" checked={rec.visual} onChange={(v) => setRec({ ...rec, visual: v })} />
              <Text label="Note" value={rec.note} onChange={(v) => setRec({ ...rec, note: v })} />
              <div className="row">
                <span className="grow" />
                <button className="btn sm" onClick={() => setRec(null)}>
                  Cancel
                </button>
                <button
                  className="btn sm primary"
                  onClick={() => {
                    set((x) => {
                      x.pat.unshift(rec)
                      x.lastService = rec.date
                      if (rec.result === 'fail') x.condition = 'defective'
                    })
                    setRec(null)
                  }}
                >
                  Save test
                </button>
              </div>
            </div>
          )}
          {a.pat.length === 0 && !rec && <div className="muted small">No tests recorded yet. Add in-service inspection and test results here and they stay with the asset.</div>}
          {a.pat.map((r, i) => (
            <div key={i} className="card tight row" style={{ alignItems: 'flex-start' }}>
              <span className={`chip ${r.result === 'pass' ? 'ok' : 'bad'}`}>{r.result === 'pass' ? 'Pass' : 'Fail'}</span>
              <div className="grow small">
                <b>{fmtDate(r.date)}</b> · Class {r.cls}
                {r.by ? ` · ${r.by}` : ''}
                <div className="muted">
                  Visual {r.visual ? 'OK' : 'failed'}
                  {r.earthOhm !== undefined ? ` · earth ${r.earthOhm} Ω` : ''}
                  {r.irMOhm !== undefined ? ` · IR ${r.irMOhm} MΩ` : ''}
                  {r.note ? ` · ${r.note}` : ''}
                </div>
              </div>
              <button className="icon-btn sm" aria-label="Remove test" onClick={() => set((x) => void x.pat.splice(i, 1))}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}

export function assetsCsv(p: Project): string {
  const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`
  const rows = [['Tag', 'Name', 'Category', 'Make', 'Model', 'Serial', 'Location', 'Condition', 'Installed', 'Last inspected', 'Next due', 'Supplied by', 'Last test result', 'Notes']]
  for (const a of p.assets) {
    const c = p.circuits.find((x) => x.id === a.circuitId)
    rows.push([a.tag, a.name, ASSET_CATEGORY[a.category].label, a.make, a.model, a.serial, where(p, a), a.condition, a.installed, a.lastService, a.nextDue, c?.name ?? '', a.pat[0]?.result ?? '', a.notes])
  }
  return rows.map((r) => r.map(esc).join(',')).join('\r\n')
}

export function AssetsTab() {
  const p = useProject()
  const ui = useUi()
  const { setUi, goTo, toast } = useStore.getState()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>('all')
  const [due, setDue] = useState<'all' | 'attention'>('all')
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return p.assets
      .filter((a) => cat === 'all' || a.category === cat)
      .filter((a) => due === 'all' || dueState(a) === 'overdue' || dueState(a) === 'soon' || a.condition === 'defective' || a.condition === 'poor')
      .filter((a) => !s || [a.name, a.tag, a.make, a.model, a.serial, where(p, a)].some((x) => x.toLowerCase().includes(s)))
      .sort((a, b) => (a.nextDue || '9999').localeCompare(b.nextDue || '9999'))
  }, [p, q, cat, due])
  const attention = p.assets.filter((a) => dueState(a) === 'overdue' || dueState(a) === 'soon' || a.condition === 'defective').length
  const cats = ASSET_CATEGORIES.filter((c) => p.assets.some((a) => a.category === c.id))
  const place = () => {
    setUi({ tab: 'model', mode: '2d', tool: 'asset' })
    toast('Tap the plan where the asset is')
  }
  return (
    <>
      <div className="topbar">
        <div className="title ellipsis">Assets</div>
        <div className="grow" style={{ position: 'relative', maxWidth: 360 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--faint)' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Search assets…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search assets" />
        </div>
        <span className="grow desk-only" />
        {p.assets.length > 0 && (
          <button className="icon-btn" title="Download the register as a spreadsheet (CSV)" aria-label="Download CSV" onClick={() => downloadText(assetsCsv(p), `${safeName(p.name)}-assets.csv`, 'text/csv')}>
            <Download size={18} />
          </button>
        )}
        <button className="btn primary" onClick={place}>
          <Plus size={16} /> <span className="desk-only">Asset</span>
        </button>
      </div>
      <div className="page">
        <div className="page-inner col gap12">
          {p.assets.length === 0 ? (
            <div className="card">
              <Empty icon={<Package size={26} />} title="No assets yet" text="Boilers, fire panels, EV chargers, plant, appliances — place each one on the plan so anyone can find it, see what supplies it and when it is next due.">
                <button className="btn primary" onClick={place}>
                  Place an asset
                </button>
              </Empty>
            </div>
          ) : (
            <>
              <div className="row wrap" style={{ gap: 6 }}>
                <button className={`btn sm ${cat === 'all' && due === 'all' ? 'on' : ''}`} onClick={() => (setCat('all'), setDue('all'))}>
                  All {p.assets.length}
                </button>
                <button className={`btn sm ${due === 'attention' ? 'on' : ''}`} onClick={() => setDue(due === 'attention' ? 'all' : 'attention')}>
                  Needs attention {attention}
                </button>
                {cats.map((c) => (
                  <button key={c.id} className={`btn sm ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(cat === c.id ? 'all' : c.id)}>
                    <span className="dot" style={{ background: c.color }} /> {c.label} {p.assets.filter((a) => a.category === c.id).length}
                  </button>
                ))}
              </div>
              <div className="grid cards">
                {list.map((a) => {
                  const c = p.circuits.find((x) => x.id === a.circuitId)
                  return (
                    <div key={a.id} className="card click col gap4" onClick={() => setUi({ assetId: a.id })} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setUi({ assetId: a.id })}>
                      <div className="row" style={{ alignItems: 'flex-start' }}>
                        <span className="proj-ico" style={{ background: `${ASSET_CATEGORY[a.category].color}22`, color: ASSET_CATEGORY[a.category].color }}>
                          <Package size={18} />
                        </span>
                        <div className="grow">
                          <div className="bold ellipsis">{a.name}</div>
                          <div className="tiny muted ellipsis">
                            {a.tag} · {ASSET_CATEGORY[a.category].label}
                          </div>
                        </div>
                        <button
                          className="icon-btn sm"
                          title="Walk to it in 3D"
                          aria-label="Walk to it in 3D"
                          onClick={(e) => {
                            e.stopPropagation()
                            goTo({ t: 'asset', id: a.id }, true)
                          }}
                        >
                          <Footprints size={16} />
                        </button>
                      </div>
                      <div className="small muted ellipsis">{where(p, a)}</div>
                      <div className="small ellipsis">
                        {[a.make, a.model].filter(Boolean).join(' ') || '—'}
                        {c ? ` · fed by ${c.name}` : ''}
                      </div>
                      <div className="row wrap" style={{ gap: 5, marginTop: 2 }}>
                        <DueChip a={a} />
                        {a.condition !== 'good' && <span className={`chip ${a.condition === 'fair' ? 'warn' : 'bad'}`}>{a.condition}</span>}
                        {a.pat[0] && <span className={`chip ${a.pat[0].result === 'pass' ? 'ok' : 'bad'}`}>Test {a.pat[0].result}</span>}
                      </div>
                    </div>
                  )
                })}
              </div>
              {list.length === 0 && <div className="muted small">No assets match.</div>}
            </>
          )}
        </div>
      </div>
      {ui.assetId && <AssetModal id={ui.assetId} onClose={() => setUi({ assetId: undefined })} />}
    </>
  )
}
