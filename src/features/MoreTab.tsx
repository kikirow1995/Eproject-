import { Calculator, CirclePlay, Download, FolderOpen, Library, MapPin, Moon, Plus, Settings as SettingsIcon, Sun, Upload } from 'lucide-react'
import { openTourMenu } from '../tour/tour'
import { useMemo, useRef } from 'react'
import { CABLE_TYPE, STANDARD_LONG } from '../elec/bs7671'
import { cableLength } from '../elec/routes'
import { downloadText, safeName } from '../model/actions'
import { pointKind } from '../model/catalog'
import { addObservation } from '../model/ops'
import { useProject, useStore, useUi } from '../model/store'
import type { Party, Project } from '../model/types'
import { OBS_COLOR } from '../plan/symbols'
import { Modal, Num, Select, Seg, Text } from '../ui/kit'
import { exportProject, importFile } from './Home'
import { ObsEditor } from './Inspector'

type View = 'project' | 'obs' | 'materials' | 'data'

export function materials(p: Project) {
  const cables = new Map<string, number>()
  for (const cb of p.cables) {
    const c = p.circuits.find((x) => x.id === cb.circuitId)
    if (!c) continue
    const t = CABLE_TYPE[c.cable]
    const key = `${t.label} — ${c.csa}${t.cpc || c.cable.startsWith('singles') ? `/${c.cpc}` : ''} mm²`
    cables.set(key, (cables.get(key) ?? 0) + cableLength(p, cb, c))
  }
  const acc = new Map<string, number>()
  for (const pt of p.points) {
    const k = pointKind(pt.kind).label
    acc.set(k, (acc.get(k) ?? 0) + 1)
  }
  const dev = new Map<string, number>()
  for (const c of p.circuits) {
    const k = `${c.ocpd.type} ${c.ocpd.type === 'MCB' || c.ocpd.type === 'RCBO' ? c.ocpd.curve : ''}${c.ocpd.rating} A${c.ocpd.type === 'RCBO' ? ` ${c.rcdIdn} mA type ${c.rcdType}` : ''}${c.afdd ? ' + AFDD' : ''}`
    dev.set(k, (dev.get(k) ?? 0) + 1)
  }
  const sort = (m: Map<string, number>) => [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  return { cables: sort(cables), acc: sort(acc), dev: sort(dev) }
}

function PartyFields({ v, onChange, k }: { v: Party; onChange: (fn: (x: Party) => void, key: string) => void; k: string }) {
  return (
    <div className="grid c2">
      <Text label="Name" value={v.name} onChange={(s) => onChange((x) => void (x.name = s), `${k}n`)} />
      <Text label="Phone" value={v.phone} type="tel" onChange={(s) => onChange((x) => void (x.phone = s), `${k}p`)} />
      <Text label="Address" value={v.address} className="span2" area rows={2} onChange={(s) => onChange((x) => void (x.address = s), `${k}a`)} />
      <Text label="Postcode" value={v.postcode} onChange={(s) => onChange((x) => void (x.postcode = s), `${k}pc`)} />
      <Text label="Email" value={v.email} type="email" onChange={(s) => onChange((x) => void (x.email = s), `${k}e`)} />
    </div>
  )
}

export function MoreTab() {
  const p = useProject()
  const ui = useUi()
  const theme = useStore((s) => s.settings.theme)
  const { mutate, setUi, select, goTo, setSettings, closeProject } = useStore.getState()
  const view: View = ui.moreView ?? 'project'
  const setView = (v: View) => setUi({ moreView: v })
  const file = useRef<HTMLInputElement>(null)
  const mat = useMemo(() => materials(p), [p])
  const obsSel = ui.selection?.t === 'obs' ? ui.selection.id : null
  const open = p.observations.filter((o) => !o.resolved)

  const csv = () => {
    const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`
    const rows: (string | number)[][] = [['Section', 'Item', 'Quantity', 'Unit']]
    for (const [k, v] of mat.cables) rows.push(['Cable', k, Math.ceil(v), 'm'])
    for (const [k, v] of mat.acc) rows.push(['Accessories', k, v, 'no.'])
    for (const [k, v] of mat.dev) rows.push(['Protective devices', k, v, 'no.'])
    downloadText(rows.map((r) => r.map(esc).join(',')).join('\r\n'), `${safeName(p.name)}-materials.csv`, 'text/csv')
  }

  return (
    <>
      <div className="topbar">
        <div className="title ellipsis desk-only">{p.name}</div>
        <span className="grow desk-only" />
        <Seg<View>
          value={view}
          onChange={setView}
          options={[
            { value: 'project', label: 'Project' },
            { value: 'obs', label: `Issues${open.length ? ` ${open.length}` : ''}` },
            { value: 'materials', label: 'Materials' },
            { value: 'data', label: 'Data' },
          ]}
        />
        <span className="grow" />
        <button className="icon-btn" onClick={openTourMenu} aria-label="Guided demo" title="Guided demo — watch how everything is done">
          <CirclePlay size={19} />
        </button>
      </div>
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 900 }}>
          {view === 'project' && (
            <>
              <div className="card col gap12">
                <div className="section-title">Project</div>
                <div className="grid c2">
                  <Text label="Project name" value={p.name} onChange={(v) => mutate((d) => void (d.name = v), 'pn')} />
                  <Text label="Job reference" value={p.ref} onChange={(v) => mutate((d) => void (d.ref = v), 'pr')} />
                  <Select
                    label="Type of premises"
                    value={p.premises}
                    onChange={(v) => mutate((d) => void (d.premises = v))}
                    options={[
                      { value: 'domestic', label: 'Domestic' },
                      { value: 'commercial', label: 'Commercial' },
                      { value: 'industrial', label: 'Industrial' },
                      { value: 'other', label: 'Other' },
                    ]}
                  />
                  <Num label="Cable slack allowance" unit="%" value={p.slackPct} min={0} required hint="Added to modelled cable lengths for terminations and routing" onChange={(v) => mutate((d) => void (d.slackPct = v!), 'ps')} />
                </div>
              </div>
              <div className="card col gap12">
                <div className="section-title">Installation address</div>
                <div className="grid c2">
                  <Text label="Address" value={p.siteAddress} className="span2" area rows={2} onChange={(v) => mutate((d) => void (d.siteAddress = v), 'psa')} />
                  <Text label="Postcode" value={p.sitePostcode} onChange={(v) => mutate((d) => void (d.sitePostcode = v), 'pspc')} />
                  <Text label="Occupier" value={p.occupier} onChange={(v) => mutate((d) => void (d.occupier = v), 'po')} />
                </div>
              </div>
              <div className="card col gap12">
                <div className="section-title">Client</div>
                <PartyFields v={p.client} k="cl" onChange={(fn, key) => mutate((d) => fn(d.client), key)} />
              </div>
              <div className="card col gap12">
                <Text label="Project notes" value={p.notes} area rows={4} onChange={(v) => mutate((d) => void (d.notes = v), 'pnotes')} />
              </div>
            </>
          )}

          {view === 'obs' && (
            <>
              <div className="row">
                <h2 className="grow">Observations and notes</h2>
                <button
                  className="btn primary"
                  onClick={() => {
                    let id = ''
                    mutate((d) => {
                      id = addObservation(d, { code: 'C3' }).id
                    })
                    select({ t: 'obs', id })
                  }}
                >
                  <Plus size={16} /> Add
                </button>
              </div>
              {p.observations.length === 0 && <div className="card muted">Nothing recorded. Add observations here, or drop a pin on the plan with the Note tool so the location is saved with it. Coded observations flow straight onto an EICR.</div>}
              {p.observations.map((o) => {
                const c = p.circuits.find((x) => x.id === o.circuitId)
                return (
                  <div key={o.id} className="card tight click row" style={{ alignItems: 'flex-start', opacity: o.resolved ? 0.6 : 1 }} onClick={() => select({ t: 'obs', id: o.id })}>
                    <span className="chip" style={{ background: OBS_COLOR[o.code], color: '#111', minWidth: 36, justifyContent: 'center' }}>
                      {o.code === 'NOTE' ? 'Note' : o.code}
                    </span>
                    <div className="grow">
                      <div>{o.text || <span className="muted">No description yet</span>}</div>
                      <div className="tiny muted">
                        {[o.where, c?.name, o.resolved ? 'resolved' : ''].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    {o.x !== undefined && (
                      <button
                        className="icon-btn sm"
                        title="Show on plan"
                        onClick={(e) => {
                          e.stopPropagation()
                          goTo({ t: 'obs', id: o.id })
                        }}
                      >
                        <MapPin size={15} />
                      </button>
                    )}
                  </div>
                )
              })}
            </>
          )}

          {view === 'materials' && (
            <>
              <div className="row">
                <h2 className="grow">Materials take-off</h2>
                <button className="btn" onClick={csv}>
                  <Download size={16} /> CSV
                </button>
              </div>
              {(
                [
                  ['Cable (including slack allowance)', mat.cables, 'm'],
                  ['Accessories and equipment', mat.acc, ''],
                  ['Protective devices', mat.dev, ''],
                ] as const
              ).map(([title, rows, unit]) => (
                <div key={title} className="col">
                  <div className="section-title">{title}</div>
                  <div className="table-wrap">
                    <table className="tbl">
                      <tbody>
                        {rows.length === 0 && (
                          <tr>
                            <td className="muted">Nothing yet</td>
                          </tr>
                        )}
                        {rows.map(([k, v]) => (
                          <tr key={k}>
                            <td style={{ whiteSpace: 'normal' }}>{k}</td>
                            <td className="num bold">
                              {unit ? Math.ceil(v) : v} {unit}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
              <p className="tiny faint">Cable lengths come from the modelled routes plus {p.slackPct} % — treat them as an estimate and allow for waste and drum sizes.</p>
            </>
          )}

          {view === 'data' && (
            <>
              <div className="card col gap12">
                <div className="section-title">Backup and transfer</div>
                <p className="small muted">This project is saved on this device as you work. Download a backup to keep a copy, send it to a colleague or move it to another phone, tablet or laptop.</p>
                <div className="row wrap">
                  <button className="btn primary" onClick={() => void exportProject(p.id)}>
                    <Download size={16} /> Download backup
                  </button>
                  <button className="btn" onClick={() => file.current?.click()}>
                    <Upload size={16} /> Import a project
                  </button>
                  <input
                    ref={file}
                    type="file"
                    accept=".json,application/json"
                    className="hide"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) importFile(f)
                      e.target.value = ''
                    }}
                  />
                </div>
              </div>
              <div className="card col gap12">
                <div className="section-title">App</div>
                <div className="row wrap">
                  <button className="btn" onClick={() => setSettings((s) => void (s.theme = theme === 'dark' ? 'light' : 'dark'))}>
                    {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} {theme === 'dark' ? 'Light' : 'Dark'} theme
                  </button>
                  <button className="btn" onClick={openTourMenu}>
                    <CirclePlay size={16} /> Guided demo
                  </button>
                  <button className="btn" onClick={() => setUi({ screen: 'settings' })}>
                    <SettingsIcon size={16} /> Company and engineers
                  </button>
                  <button className="btn" onClick={() => setUi({ screen: 'tools' })}>
                    <Calculator size={16} /> Calculators
                  </button>
                  <button className="btn" onClick={() => setUi({ screen: 'library' })}>
                    <Library size={16} /> Certificate library
                  </button>
                  <button className="btn" onClick={() => void closeProject()}>
                    <FolderOpen size={16} /> All projects
                  </button>
                  <claude-share />
                </div>
              </div>
              <p className="tiny faint">
                Design checks and certificate layouts follow {STANDARD_LONG}. Tabulated values are built into the app as an aid: the person signing a certificate remains responsible for the design, inspection and testing, and should confirm values against the current standard.
              </p>
            </>
          )}
        </div>
      </div>
      {obsSel && (
        <Modal title="Observation" onClose={() => select(null)}>
          <div className="col gap12">
            <ObsEditor id={obsSel} />
          </div>
        </Modal>
      )}
    </>
  )
}
