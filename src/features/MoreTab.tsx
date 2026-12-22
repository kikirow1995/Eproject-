import { Calculator, ChevronLeft, CirclePlay, ClipboardList, Download, FolderOpen, Library, ListChecks, MapPin, Moon, NotebookText, Package, Plus, Search, Send, Settings as SettingsIcon, ShoppingCart, SlidersHorizontal, Sun, TriangleAlert, Upload, DatabaseBackup, Workflow } from 'lucide-react'
import { openTourMenu } from '../tour/state'
import { useMemo, useRef, type ReactNode } from 'react'
import { CABLE_TYPE, STANDARD_LONG } from '../elec/bs7671'
import { cableSize } from '../elec/cables'
import { cableLength } from '../elec/routes'
import { downloadText, safeName } from '../model/actions'
import { pointKind } from '../model/catalog'
import { JOINT, cableMakeup, connectorCount } from '../model/lighting'
import { openCount } from '../model/notes'
import { addObservation } from '../model/ops'
import { overall } from '../model/progress'
import { readOnly, useHints, useProject, useStore, useUi } from '../model/store'
import type { Party, Project } from '../model/types'
import { OBS_COLOR } from '../plan/symbols'
import { Modal, Num, Select, Text, Toggle } from '../ui/kit'
import { exportProject, importFile } from './Home'
import { ObsEditor } from './Inspector'
import { ShareView } from './Share'
import { OnThisDevice } from './OnThisDevice'

type View = NonNullable<ReturnType<typeof useUi>['moreView']>

const VIEW_TITLE: Record<View, string> = { menu: 'More', project: 'Project details', obs: 'Issues', materials: 'Materials', data: 'Backup and settings', share: 'Share with the client' }

export function materials(p: Project) {
  const cables = new Map<string, number>()
  for (const cb of p.cables) {
    const c = p.circuits.find((x) => x.id === cb.circuitId)
    if (!c) continue
    const z = cableSize(c, cb)
    const t = CABLE_TYPE[z.type]
    const m = cableMakeup(p, cb)
    const what = cb.spec?.name || (z.type === 'te' ? m.name : `${t.label}, ${m.name}`)
    const key = `${what} — ${z.csa}${t.cpc || z.type.startsWith('singles') ? `/${z.cpc}` : ''} mm²`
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
  const conn = new Map<string, number>()
  for (const [k, n] of connectorCount(p)) conn.set(JOINT[k].label, n)
  const sort = (m: Map<string, number>) => [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  return { cables: sort(cables), acc: sort(acc), dev: sort(dev), conn: sort(conn) }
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

function Tile(props: { icon: ReactNode; title: string; text: string; onClick: () => void; badge?: ReactNode; tone?: string; tour?: string }) {
  return (
    <button className="tile" onClick={props.onClick} data-tour={props.tour}>
      <span className="tile-ico" style={props.tone ? { color: props.tone, background: `color-mix(in srgb, ${props.tone} 14%, transparent)` } : undefined}>
        {props.icon}
      </span>
      <span className="tile-text">
        <b>{props.title}</b>
        <span>{props.text}</span>
      </span>
      {props.badge !== undefined && props.badge !== 0 && props.badge !== '' && <span className="tile-badge">{props.badge}</span>}
    </button>
  )
}

export function MoreTab() {
  const p = useProject()
  const ui = useUi()
  const ro = useStore(readOnly)
  const theme = useStore((s) => s.settings.theme)
  const hints = useHints()
  const { mutate, setUi, select, goTo, setSettings, closeProject } = useStore.getState()
  const view: View = ui.moreView ?? 'menu'
  const setView = (v: View) => setUi({ moreView: v })
  const file = useRef<HTMLInputElement>(null)
  const mat = useMemo(() => materials(p), [p])
  const obsSel = ui.selection?.t === 'obs' ? ui.selection.id : null
  const open = p.observations.filter((o) => !o.resolved)
  const todo = openCount(p)
  const pct = p.progress?.stages.length ? Math.round(overall(p.progress)) : undefined

  const csv = () => {
    const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`
    const rows: (string | number)[][] = [['Section', 'Item', 'Quantity', 'Unit']]
    for (const [k, v] of mat.cables) rows.push(['Cable', k, Math.ceil(v), 'm'])
    for (const [k, v] of mat.acc) rows.push(['Accessories', k, v, 'no.'])
    for (const [k, v] of mat.dev) rows.push(['Protective devices', k, v, 'no.'])
    for (const [k, v] of mat.conn) rows.push(['Connectors', k, v, 'no.'])
    downloadText(rows.map((r) => r.map(esc).join(',')).join('\r\n'), `${safeName(p.name)}-materials.csv`, 'text/csv')
  }

  return (
    <>
      <div className="topbar">
        {view !== 'menu' && (
          <button className="btn ghost" onClick={() => setView('menu')} aria-label="Back to More" style={{ paddingLeft: 6 }}>
            <ChevronLeft size={18} /> More
          </button>
        )}
        <div className="title ellipsis">{view === 'menu' ? p.name : VIEW_TITLE[view]}</div>
        <span className="grow" />
        {!ro && (
          <button className="icon-btn" onClick={() => void openTourMenu()} aria-label="Guided demo" title="Guided demo — watch how everything is done">
            <CirclePlay size={19} />
          </button>
        )}
      </div>
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 900 }}>
          {view === 'menu' && (
            <>
              <div className="tiles">
                <Tile icon={<Search size={20} />} title="Find anything" text="Rooms, circuits, items, assets, notes — and go straight to them" onClick={() => setUi({ explorer: true, findFocus: true })} tone="var(--accent)" />
                <Tile icon={<NotebookText size={20} />} title="Notes" text={ro ? 'What your electrician has noted for you' : 'To do, waiting on, snags — pinned to where they belong'} onClick={() => setUi({ tab: 'notes' })} badge={todo || undefined} tone="#a78bfa" tour="tile-notes" />
                <Tile icon={<ClipboardList size={20} />} title="Progress" text={pct === undefined ? 'Stages of the job and the daily log' : `${pct}% of the job done`} onClick={() => setUi({ tab: 'progress' })} tone="var(--ok)" tour="tile-progress" />
                <Tile icon={<Package size={20} />} title="Assets" text="Every piece of equipment, its tag, service dates and where it is" onClick={() => setUi({ tab: 'assets' })} badge={p.assets.length || undefined} tone="var(--blue)" tour="tile-assets" />
                <Tile icon={<Workflow size={20} />} title="Working diagrams" text="Lighting and control circuits you can switch on and watch" onClick={() => setUi({ tab: 'circuits', labId: 'home' })} tone="#f472b6" tour="tile-lab" />
                <Tile icon={<TriangleAlert size={20} />} title="Issues" text="Observations and defects, coded for the report" onClick={() => setView('obs')} badge={open.length || undefined} tone="var(--bad)" />
                {!ro && <Tile icon={<ShoppingCart size={20} />} title="Materials" text="Cable, accessories and devices counted from the drawing" onClick={() => setView('materials')} />}
                <Tile icon={<ListChecks size={20} />} title="Project details" text={ro ? 'The address and who the work is for' : 'Name, address, client and premises'} onClick={() => setView('project')} />
                {!ro && <Tile icon={<Send size={20} />} title="Share with the client" text="A read-only copy they can walk round and search" onClick={() => setView('share')} tone="var(--accent)" tour="tile-share" />}
                <Tile icon={<DatabaseBackup size={20} />} title={ro ? 'Settings' : 'Backup and settings'} text={ro ? 'Light or dark, and where this copy came from' : 'Download a backup, import a job, light or dark'} onClick={() => setView('data')} />
                <Tile icon={<Calculator size={20} />} title="Calculators" text="Volt drop, Zs, cable size, conduit fill and more" onClick={() => setUi({ screen: 'tools' })} />
                {!ro && <Tile icon={<Library size={20} />} title="Certificate library" text="Every certificate on this device" onClick={() => setUi({ screen: 'library' })} />}
                {!ro && <Tile icon={<SlidersHorizontal size={20} />} title="Company and engineers" text="Your details, logo and test instruments" onClick={() => setUi({ screen: 'settings' })} />}
                {!ro && <Tile icon={<CirclePlay size={20} />} title="Guided demo" text="Watch how everything is done, a part at a time" onClick={() => void openTourMenu()} />}
                <Tile icon={<FolderOpen size={20} />} title="All projects" text="Close this one and choose another" onClick={() => void closeProject()} />
              </div>
            </>
          )}

          {view === 'project' && ro && <ReadOnlyDetails p={p} />}
          {view === 'project' && !ro && (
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
                {!ro && (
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
                )}
              </div>
              {p.observations.length === 0 && <div className="card muted">Nothing recorded. Add observations here, or drop a pin on the plan with the Note tool so the location is saved with it. Coded observations flow straight onto an EICR.</div>}
              {p.observations.map((o) => {
                const c = p.circuits.find((x) => x.id === o.circuitId)
                return (
                  <div key={o.id} className="card tight click row" style={{ alignItems: 'flex-start', opacity: o.resolved ? 0.6 : 1 }} onClick={() => (ro ? o.x !== undefined && goTo({ t: 'obs', id: o.id }) : select({ t: 'obs', id: o.id }))}>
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
                  ['Connectors', mat.conn, ''],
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

          {view === 'share' && !ro && <ShareView />}

          {view === 'data' && (
            <>
              {!ro && (
                <div className="card col gap12">
                  <div className="section-title">Backup and transfer</div>
                  <p className="small muted">This project is saved on this device as you work. Download a backup of this one to send it to a colleague, or back up every build below to keep them safe or move them to another phone, tablet or laptop.</p>
                  <div className="row wrap">
                    <button className="btn primary" onClick={() => void exportProject(p.id)}>
                      <Download size={16} /> Back up this build
                    </button>
                    <button className="btn" onClick={() => file.current?.click()}>
                      <Upload size={16} /> Import a project
                    </button>
                    <button className="btn" onClick={() => setView('share')}>
                      <Send size={16} /> Share with the client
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
              )}
              {!ro && <OnThisDevice compact onRestore={() => file.current?.click()} />}
              {ro && p.shared && (
                <div className="card col gap8">
                  <div className="section-title">This copy</div>
                  <p className="small muted">
                    A read-only copy{p.shared.by.name ? ` from ${p.shared.by.name}` : ''}. It shows the job as it stood when it was sent to you, and does not update itself: ask for a new copy when work has moved on.
                  </p>
                </div>
              )}
              {!ro && (
                <div className="card col gap8">
                  <div className="section-title">Wiring</div>
                  <Toggle label="Tell me when something looks wrong" checked={!!hints} onChange={(v) => setSettings((s) => void (s.hints = v))} />
                  <div className="tiny muted">Off: cables, switching and routes are taken just as you draw them, with nothing marked or questioned. On: anything unusual is pointed out on the plan and in the panels. Test results and the design figures for each circuit are not affected.</div>
                </div>
              )}
              <div className="card col gap12">
                <div className="section-title">App</div>
                <div className="row wrap">
                  <button className="btn" onClick={() => setSettings((s) => void (s.theme = theme === 'dark' ? 'light' : 'dark'))}>
                    {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} {theme === 'dark' ? 'Light' : 'Dark'} theme
                  </button>
                  {!ro && (
                    <>
                      <button className="btn" onClick={() => void openTourMenu()}>
                        <CirclePlay size={16} /> Guided demo
                      </button>
                      <button className="btn" onClick={() => setUi({ screen: 'settings' })}>
                        <SettingsIcon size={16} /> Company and engineers
                      </button>
                      <button className="btn" onClick={() => setUi({ screen: 'library' })}>
                        <Library size={16} /> Certificate library
                      </button>
                    </>
                  )}
                  <button className="btn" onClick={() => setUi({ screen: 'tools' })}>
                    <Calculator size={16} /> Calculators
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
      {obsSel && !ro && (
        <Modal title="Observation" onClose={() => select(null)}>
          <div className="col gap12">
            <ObsEditor id={obsSel} />
          </div>
        </Modal>
      )}
    </>
  )
}

/** What a client's copy says about the job and who it came from. */
function ReadOnlyDetails({ p }: { p: Project }) {
  const by = p.shared?.by
  return (
    <>
      <div className="card col gap8">
        <div className="section-title">The job</div>
        <dl className="kv">
          <dt>Name</dt>
          <dd>{p.name}</dd>
          {p.ref && (
            <>
              <dt>Reference</dt>
              <dd>{p.ref}</dd>
            </>
          )}
          <dt>Address</dt>
          <dd>{[p.siteAddress, p.sitePostcode].filter(Boolean).join(', ') || '—'}</dd>
          <dt>Client</dt>
          <dd>{p.client.name || '—'}</dd>
        </dl>
      </div>
      {by && (by.name || by.phone || by.email) && (
        <div className="card col gap8">
          <div className="section-title">Your electrician</div>
          <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
            {by.logo && <img src={by.logo} alt="" style={{ width: 72, height: 72, objectFit: 'contain', borderRadius: 10, background: '#fff', padding: 4 }} />}
            <dl className="kv grow">
              {by.name && (
                <>
                  <dt>Company</dt>
                  <dd>{by.name}</dd>
                </>
              )}
              {by.phone && (
                <>
                  <dt>Phone</dt>
                  <dd>
                    <a href={`tel:${by.phone.replace(/\s+/g, '')}`}>{by.phone}</a>
                  </dd>
                </>
              )}
              {by.email && (
                <>
                  <dt>Email</dt>
                  <dd>
                    <a href={`mailto:${by.email}`}>{by.email}</a>
                  </dd>
                </>
              )}
              {by.website && (
                <>
                  <dt>Website</dt>
                  <dd>{by.website}</dd>
                </>
              )}
            </dl>
          </div>
        </div>
      )}
    </>
  )
}
