import { Download, Eye, Footprints, Hash, LandPlot, Package, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { addMonths } from '../certs/due'
import { deleteSelection, downloadText, safeName } from '../model/actions'
import { ASSET_CATEGORIES, ASSET_CATEGORY } from '../model/catalog'
import { today } from '../model/ops'
import { ASSET_TYPE, ASSET_TYPES, buildingCode, codeAssets, isAutoCode, isLinked, nextAssetCode } from '../model/site'
import { useProject, useStore, useUi } from '../model/store'
import type { Asset, Building, ID, PatRecord, Project } from '../model/types'
import { confirmDialog, Empty, Field, fmtDate, Modal, Num, Select, Text, Toggle } from '../ui/kit'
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
  if (b?.grounds) return b.name
  const l = b?.levels.find((x) => x.id === a.levelId)
  return [roomNameOf(p, a), l?.name, p.buildings.length > 1 ? b?.name : ''].filter((x, i, arr) => x && arr.indexOf(x) === i).join(' · ')
}

/** What an asset is, in a word or two. */
const typeName = (a: Asset): string => (a.kind && ASSET_TYPE[a.kind]?.label) || ASSET_CATEGORY[a.category].label
/** The thing on the plan that an asset is: itself, or the wired item it is the record of. */
const targetOf = (a: Asset) => (a.pointId ? ({ t: 'point', id: a.pointId } as const) : a.boardId ? ({ t: 'board', id: a.boardId } as const) : ({ t: 'asset', id: a.id } as const))

function DueChip({ a }: { a: Asset }) {
  const d = dueState(a)
  if (d === 'none') return <span className="chip">No date</span>
  return <span className={`chip ${d === 'overdue' ? 'bad' : d === 'soon' ? 'warn' : 'ok'}`}>{d === 'overdue' ? 'Overdue' : 'Due'} {fmtDate(a.nextDue)}</span>
}

function AssetModal({ id, onClose }: { id: ID; onClose: () => void }) {
  const p = useProject()
  const a = p.assets.find((x) => x.id === id)
  const [rec, setRec] = useState<PatRecord | null>(null)
  /** Months until the next test, put in the next-due date when a pass is saved. */
  const [again, setAgain] = useState(12)
  if (!a) return null
  const { mutate, goTo, select } = useStore.getState()
  const linked = isLinked(a)
  const bld = p.buildings.find((b) => b.id === a.buildingId)
  const set = (fn: (x: Asset) => void, key?: string) =>
    mutate((d) => {
      const x = d.assets.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  // everything else here is saved as it is typed; a test is not until it is added
  const unsaved = !!rec && (rec.earthOhm !== undefined || rec.irMOhm !== undefined || !!rec.by || !!rec.note || !rec.visual || rec.result !== 'pass')
  return (
    <Modal
      wide
      dirty={unsaved}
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
            data-edit
            onClick={async () => {
              if (linked) {
                // the record of something wired: it goes when that goes
                if (!(await confirmDialog(a.boardId ? 'Delete the board itself?' : `Delete this ${typeName(a).toLowerCase()}?`, 'This record belongs to an item on the plan. Deleting it takes the item, and its wiring, off the plan too. You can undo this.'))) return
                onClose()
                select({ t: 'asset', id })
                void deleteSelection()
                return
              }
              if (!(await confirmDialog('Delete this asset?', 'Its record and test history will be removed. You can undo this.'))) return
              onClose()
              mutate((d) => void (d.assets = d.assets.filter((x) => x.id !== id)))
              useStore.getState().toastUndo(`${a.name} deleted`)
            }}
          >
            <Trash2 size={16} /> Delete
          </button>
          <span className="grow" />
          <button className="btn" onClick={() => goTo(targetOf(a))}>
            <Eye size={16} /> Show on plan
          </button>
          <button className="btn primary" onClick={() => goTo(targetOf(a), true)}>
            <Footprints size={16} /> Walk to it
          </button>
        </>
      }
    >
      <div className="split">
        <div className="col gap12">
          <div className="grid c2">
            {a.boardId ? (
              <div className="issue info span2">The record of a board: its name and place follow the board on the plan.</div>
            ) : (
              <Text label="Name" value={a.name} className="span2" onChange={(v) => set((x) => void (x.name = v), `an${id}`)} />
            )}
            <Field label="Asset code" hint={bld && p.kind === 'site' ? `${bld.name} — codes begin ${buildingCode(p, bld)}-` : undefined}>
              <input value={a.tag} style={{ fontWeight: 700 }} onChange={(e) => set((x) => void (x.tag = e.target.value), `at${id}`)} />
            </Field>
            <Field label="What it is">
              <select
                value={a.kind ?? ''}
                disabled={linked}
                onChange={(e) =>
                  set((x) => {
                    const t = ASSET_TYPE[e.target.value]
                    if (!t) return
                    const renamed = !x.kind || x.name === ASSET_TYPE[x.kind]?.label || /^New .* asset$/.test(x.name)
                    x.kind = t.id
                    x.category = t.category
                    if (renamed) x.name = t.label
                    if (isAutoCode(x.tag)) x.tag = nextAssetCode(useStore.getState().project!, x.buildingId, t.code, x.id)
                  })
                }
              >
                {!a.kind && <option value="">{ASSET_CATEGORY[a.category].label}</option>}
                <optgroup label="In a building">
                  {ASSET_TYPES.filter((t) => !t.outdoor).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} — {t.code}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Out of doors">
                  {ASSET_TYPES.filter((t) => t.outdoor).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} — {t.code}
                    </option>
                  ))}
                </optgroup>
              </select>
            </Field>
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
            {!linked && <CircuitSelect p={p} value={a.circuitId} onChange={(cid) => set((x) => void (x.circuitId = cid))} label="Supplied by" none="Not recorded" />}
          </div>
          <Text label="Notes" value={a.notes} area rows={3} onChange={(v) => set((x) => void (x.notes = v), `ano${id}`)} />
          <div className="small muted">Location: {where(p, a)}</div>
        </div>
        <div className="col gap12">
          <div className="row between">
            <div className="section-title" style={{ margin: 0 }}>
              Inspection and test history
            </div>
            <button className="btn sm" data-edit onClick={() => setRec({ date: today(), cls: 'I', visual: true, result: 'pass', by: '', note: '' })}>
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
              {rec.result === 'pass' && (
                <Select
                  label="Test again in"
                  value={again}
                  onChange={setAgain}
                  options={[
                    { value: 0, label: 'Leave the next-due date as it is' },
                    { value: 3, label: '3 months' },
                    { value: 6, label: '6 months' },
                    { value: 12, label: '1 year' },
                    { value: 24, label: '2 years' },
                    { value: 48, label: '4 years' },
                  ]}
                />
              )}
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
                      x.pat.push(rec)
                      // the latest by date heads the list, whatever order they were typed in
                      x.pat.sort((m, n) => n.date.localeCompare(m.date))
                      x.lastService = x.pat[0].date
                      if (again && x.pat[0] === rec && rec.result === 'pass') x.nextDue = addMonths(rec.date, again)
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
              <button className="icon-btn sm" data-edit aria-label="Remove test" onClick={() => set((x) => void x.pat.splice(i, 1))}>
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
  const rows = [['Asset code', 'Name', 'Building code', 'Building', 'Type', 'Category', 'Make', 'Model', 'Serial', 'Location', 'Condition', 'Installed', 'Last inspected', 'Next due', 'Supplied by', 'Last test result', 'Notes']]
  const order = new Map(p.buildings.map((b, i) => [b.id, i]))
  const list = [...p.assets].sort((a, b) => (order.get(a.buildingId) ?? 99) - (order.get(b.buildingId) ?? 99) || a.tag.localeCompare(b.tag, undefined, { numeric: true }))
  for (const a of list) {
    const c = p.circuits.find((x) => x.id === a.circuitId)
    const b = p.buildings.find((x) => x.id === a.buildingId)
    rows.push([a.tag, a.name, buildingCode(p, b), b?.name ?? '', typeName(a), ASSET_CATEGORY[a.category].label, a.make, a.model, a.serial, where(p, a), a.condition, a.installed, a.lastService, a.nextDue, c?.name ?? '', a.pat[0]?.result ?? '', a.notes])
  }
  return rows.map((r) => r.map(esc).join(',')).join('\r\n')
}

export function AssetsTab() {
  const p = useProject()
  const ui = useUi()
  const { setUi, goTo, toast, mutate } = useStore.getState()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>('all')
  const [due, setDue] = useState<'all' | 'attention'>('all')
  const site = p.kind === 'site'
  // on a site the register is kept building by building
  const byBuilding = site || p.buildings.length > 1
  const bld = byBuilding && ui.assetBuilding && p.buildings.some((b) => b.id === ui.assetBuilding) ? ui.assetBuilding : undefined
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    const order = new Map(p.buildings.map((b, i) => [b.id, i]))
    return p.assets
      .filter((a) => !bld || a.buildingId === bld)
      .filter((a) => cat === 'all' || a.category === cat)
      .filter((a) => due === 'all' || dueState(a) === 'overdue' || dueState(a) === 'soon' || a.condition === 'defective' || a.condition === 'poor')
      .filter((a) => !s || [a.name, a.tag, a.make, a.model, a.serial, typeName(a), where(p, a)].some((x) => x.toLowerCase().includes(s)))
      .sort((a, b) => (byBuilding ? (order.get(a.buildingId) ?? 99) - (order.get(b.buildingId) ?? 99) || a.tag.localeCompare(b.tag, undefined, { numeric: true }) : (a.nextDue || '9999').localeCompare(b.nextDue || '9999')))
  }, [p, q, cat, due, bld, byBuilding])
  const inScope = bld ? p.assets.filter((a) => a.buildingId === bld) : p.assets
  const attention = inScope.filter((a) => dueState(a) === 'overdue' || dueState(a) === 'soon' || a.condition === 'defective').length
  const cats = ASSET_CATEGORIES.filter((c) => inScope.some((a) => a.category === c.id))
  const uncoded = p.assets.filter((a) => !a.tag || /^A\d{3,}$/.test(a.tag)).length
  const place = () => {
    const b = p.buildings.find((x) => x.id === bld)
    setUi({ tab: 'model', mode: '2d', tool: 'asset', ...(b ? { buildingId: b.id, levelId: b.levels[0].id } : {}) })
    toast(b ? `Tap the plan where the asset is — it will be coded for ${b.name}` : 'Tap the plan where the asset is')
  }
  const groups: { b?: Building; items: Asset[] }[] = byBuilding ? p.buildings.map((b) => ({ b, items: list.filter((a) => a.buildingId === b.id) })).filter((g) => g.items.length) : [{ items: list }]
  const card = (a: Asset) => {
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
              <span className="code-chip">{a.tag || 'No code'}</span> {typeName(a)}
            </div>
          </div>
          <button
            className="icon-btn sm"
            title="Walk to it in 3D"
            aria-label="Walk to it in 3D"
            onClick={(e) => {
              e.stopPropagation()
              goTo(targetOf(a), true)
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
  }
  return (
    <>
      <div className="topbar">
        <div className="title ellipsis">Assets</div>
        <div className="grow" style={{ position: 'relative', maxWidth: 360 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--faint)' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Search by name, code, type…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search assets" />
        </div>
        <span className="grow desk-only" />
        {p.assets.length > 0 && (
          <button className="icon-btn" title="Download the register as a spreadsheet (CSV)" aria-label="Download CSV" onClick={() => downloadText(assetsCsv(p), `${safeName(p.name)}-assets.csv`, 'text/csv')}>
            <Download size={18} />
          </button>
        )}
        <button className="btn primary" data-edit onClick={place}>
          <Plus size={16} /> <span className="desk-only">Asset</span>
        </button>
      </div>
      <div className="page">
        <div className="page-inner col gap12">
          {byBuilding && (
            <div className="row wrap bld-tabs" role="tablist" aria-label="Building">
              <button className={`bld-tab ${!bld ? 'on' : ''}`} role="tab" aria-selected={!bld} onClick={() => setUi({ assetBuilding: undefined })}>
                <b>All buildings</b>
                <span className="tiny muted">{p.assets.length} assets</span>
              </button>
              {p.buildings.map((b) => {
                const n = p.assets.filter((a) => a.buildingId === b.id).length
                const att = p.assets.filter((a) => a.buildingId === b.id && (dueState(a) === 'overdue' || a.condition === 'defective')).length
                return (
                  <button key={b.id} className={`bld-tab ${bld === b.id ? 'on' : ''}`} role="tab" aria-selected={bld === b.id} onClick={() => setUi({ assetBuilding: b.id })}>
                    <span className="row" style={{ gap: 6 }}>
                      <span className="code-chip">{buildingCode(p, b)}</span>
                      <b className="ellipsis">{b.name}</b>
                    </span>
                    <span className="tiny muted">
                      {n} asset{n === 1 ? '' : 's'}
                      {att ? <span className="warn-text"> · {att} overdue</span> : null}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
          {p.assets.length === 0 ? (
            <div className="card">
              <Empty
                icon={<Package size={26} />}
                title="No assets yet"
                text={
                  site
                    ? 'Every board and feeder pillar, and every lighting column, charge post and gate you wire, is put on the register for you — numbered under its own building’s code. Place anything else (fire panels, plant, draw pits) on the plan.'
                    : 'Boilers, fire panels, EV chargers, plant, appliances — place each one on the plan so anyone can find it, see what supplies it and when it is next due.'
                }
              >
                <button className="btn primary" data-edit onClick={place}>
                  Place an asset
                </button>
              </Empty>
            </div>
          ) : (
            <>
              <div className="row wrap" style={{ gap: 6 }}>
                <button className={`btn sm ${cat === 'all' && due === 'all' ? 'on' : ''}`} onClick={() => (setCat('all'), setDue('all'))}>
                  All {inScope.length}
                </button>
                <button className={`btn sm ${due === 'attention' ? 'on' : ''}`} onClick={() => setDue(due === 'attention' ? 'all' : 'attention')}>
                  Needs attention {attention}
                </button>
                {cats.map((c) => (
                  <button key={c.id} className={`btn sm ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(cat === c.id ? 'all' : c.id)}>
                    <span className="dot" style={{ background: c.color }} /> {c.label} {inScope.filter((a) => a.category === c.id).length}
                  </button>
                ))}
                <span className="grow" />
                {uncoded > 0 ? (
                  <button
                    className="btn sm primary"
                    data-edit
                    title="Give each asset a code made of its building, what it is and a number: B01-DB-001"
                    onClick={() => {
                      mutate((d) => void codeAssets(d))
                      toast(`${uncoded} asset${uncoded === 1 ? '' : 's'} coded by building and type.`)
                    }}
                  >
                    <Hash size={14} /> Give codes to {uncoded}
                  </button>
                ) : (
                  <button
                    className="btn sm ghost"
                    data-edit
                    title="Number every asset again from 001 within its building and type. Codes typed in by hand are left alone."
                    onClick={async () => {
                      if (!(await confirmDialog('Renumber the assets?', 'Every code the app made is made again, counting from 001 within each building and type — useful after a building’s code has changed. Codes you typed in yourself are left alone. You can undo this.', 'Renumber', false))) return
                      mutate((d) => void codeAssets(d, true))
                      useStore.getState().toastUndo('Assets renumbered')
                    }}
                  >
                    <Hash size={14} /> Renumber
                  </button>
                )}
              </div>
              {groups.map((g) => (
                <div key={g.b?.id ?? 'all'} className="col gap8">
                  {g.b && !bld && (
                    <div className="row bld-head">
                      {g.b.grounds ? <LandPlot size={16} /> : null}
                      <span className="code-chip">{buildingCode(p, g.b)}</span>
                      <h3 className="grow ellipsis">{g.b.name}</h3>
                      <span className="tiny muted">
                        {g.items.length} asset{g.items.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  )}
                  <div className="grid cards">{g.items.map(card)}</div>
                </div>
              ))}
              {list.length === 0 && <div className="muted small">No assets match.</div>}
            </>
          )}
        </div>
      </div>
      {ui.assetId && <AssetModal id={ui.assetId} onClose={() => setUi({ assetId: undefined })} />}
    </>
  )
}
