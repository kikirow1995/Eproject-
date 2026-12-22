import { Calculator, ChevronLeft, CirclePlay, ClipboardList, Copy, DatabaseBackup, Download, FolderOpen, Images, Library, ListChecks, Mail, MapPin, Moon, Navigation, NotebookText, Package, Phone, Plus, PoundSterling, Printer, Search, Send, SlidersHorizontal, Sun, TriangleAlert, Workflow } from 'lucide-react'
import type { ReactNode } from 'react'
import { STANDARD_LONG } from '../elec/bs7671'
import { exportProject } from '../model/backup'
import { openCount } from '../model/notes'
import { addObservation } from '../model/ops'
import { JOB_STATUSES, overall } from '../model/progress'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { JobStatus, Party, Project } from '../model/types'
import { OBS_COLOR } from '../plan/symbols'
import { openTourMenu } from '../tour/state'
import { Modal, Num, Select, Text } from '../ui/kit'
import { DrawingsView } from './Drawings'
import { ObsEditor } from './Inspector'
import { DeviceSettings } from './OnThisDevice'
import { PhotosView } from './Photos'
import { PricesView } from './Prices'
import { ShareView } from './Share'
import { CompanyStrip } from '../ui/Company'

type View = NonNullable<ReturnType<typeof useUi>['moreView']>

const VIEW_TITLE: Record<View, string> = {
  menu: 'More',
  project: 'Project details',
  obs: 'Issues',
  photos: 'Photos',
  prices: 'Materials and prices',
  // the name this page went by before prices were on it
  materials: 'Materials and prices',
  drawings: 'Drawings to print',
  data: 'Backup and settings',
  share: 'Share with the client',
}
const failed = (e: unknown) => {
  console.error(e)
  useStore.getState().toast('The file could not be made. Please try again.', 7000)
}

/** What is the electrician's own, and is not on a copy handed to a client. */
const OWN: View[] = ['prices', 'materials', 'share']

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

const lines = (address: string, postcode: string) => [address.trim(), postcode.trim()].filter(Boolean).join('\n')

/** Ring, write to, or set off for whoever or wherever it is. */
function Reach({ phone, email, address }: { phone?: string; email?: string; address?: string }) {
  if (!phone?.trim() && !email?.trim() && !address?.trim()) return null
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      {phone?.trim() && (
        <a className="btn" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
          <Phone size={16} /> Call
        </a>
      )}
      {email?.trim() && (
        <a className="btn" href={`mailto:${email.trim()}`}>
          <Mail size={16} /> Email
        </a>
      )}
      {address?.trim() && (
        <a className="btn" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.replace(/\s*\n\s*/g, ', '))}`} target="_blank" rel="noreferrer">
          <Navigation size={16} /> Directions
        </a>
      )}
    </div>
  )
}

/** The headings of the menu, and what is under each. */
function Tiles({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="col gap8">
      <h2 className="section-title" style={{ margin: 0 }}>
        {title}
      </h2>
      <div className="tiles">{children}</div>
    </section>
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
  const { mutate, setUi, select, goTo, setSettings, closeProject, toastUndo } = useStore.getState()
  const view: View = ro && ui.moreView && OWN.includes(ui.moreView) ? 'menu' : (ui.moreView ?? 'menu')
  const setView = (v: View) => setUi({ moreView: v })
  const obsSel = ui.selection?.t === 'obs' ? ui.selection.id : null
  const issues = p.observations.filter((o) => !o.resolved && o.code !== 'NOTE').length
  const todo = openCount(p)
  const pct = p.progress?.stages.length ? Math.round(overall(p.progress)) : undefined

  const openObs = (o: Project['observations'][number]) => {
    if (!ro) select({ t: 'obs', id: o.id })
    else if (o.x !== undefined) goTo({ t: 'obs', id: o.id })
  }
  /** One address taken from the other, which may be put back. */
  const sameAs = (fn: (d: Project) => void) => {
    mutate(fn)
    toastUndo('Address copied')
  }
  const site = lines(p.siteAddress, p.sitePostcode)
  const theirs = lines(p.client.address, p.client.postcode)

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
          <CompanyStrip ask />
          {view === 'menu' && (
            <>
              <Tiles title="On this job">
                <Tile icon={<Search size={20} />} title="Find anything" text="Rooms, circuits, items, assets, notes — and go straight to them" onClick={() => setUi({ explorer: true, findFocus: true })} tone="var(--accent)" />
                <Tile icon={<NotebookText size={20} />} title="Notes" text={ro ? 'What your electrician has noted for you' : 'To do, waiting on, snags — pinned to where they belong'} onClick={() => setUi({ tab: 'notes' })} badge={todo} tone="#a78bfa" tour="tile-notes" />
                <Tile icon={<ClipboardList size={20} />} title="Progress" text={pct === undefined ? 'Stages of the job and the daily log' : `${pct}% of the job done`} onClick={() => setUi({ tab: 'progress' })} tone="var(--ok)" tour="tile-progress" />
                <Tile icon={<TriangleAlert size={20} />} title="Issues" text="Observations and defects, coded for the report" onClick={() => setView('obs')} badge={issues} tone="var(--bad)" />
                <Tile icon={<Images size={20} />} title="Photos" text={p.photos?.length ? `${p.photos.length} on this job, each with what it is of` : 'Boards, cable runs and faults, kept with what they are of'} onClick={() => setView('photos')} tone="#38bdf8" />
                <Tile icon={<Package size={20} />} title="Assets" text="Every piece of equipment, its tag, service dates and where it is" onClick={() => setUi({ tab: 'assets' })} badge={p.assets.length} tone="var(--blue)" tour="tile-assets" />
              </Tiles>
              <Tiles title="Paperwork">
                <Tile icon={<Printer size={20} />} title="Drawings to print" text="A plan of each floor, and the chart for the board door" onClick={() => setView('drawings')} />
                {!ro && <Tile icon={<PoundSterling size={20} />} title="Materials and prices" text="What to buy, a quote and an invoice" onClick={() => setView('prices')} tone="var(--ok)" />}
                {!ro && <Tile icon={<Send size={20} />} title="Share with the client" text="A read-only copy they can walk round and search" onClick={() => setView('share')} tone="var(--accent)" tour="tile-share" />}
              </Tiles>
              <Tiles title="Set-up">
                <Tile icon={<ListChecks size={20} />} title="Project details" text={ro ? 'The address and who the work is for' : 'Address, client, and where the job has got to'} onClick={() => setView('project')} />
                {!ro && <Tile icon={<SlidersHorizontal size={20} />} title="Company and engineers" text="Your details, logo and test instruments" onClick={() => setUi({ screen: 'settings' })} />}
                <Tile icon={<DatabaseBackup size={20} />} title={ro ? 'Settings' : 'Backup and settings'} text={ro ? 'Light or dark, and where this copy came from' : 'Keep your builds safe, wiring hints, light or dark'} onClick={() => setView('data')} />
              </Tiles>
              <Tiles title="Tools">
                <Tile icon={<Calculator size={20} />} title="Calculators" text="Cable size, highest Zs, R1+R2, adiabatic, and kW to amps" onClick={() => setUi({ screen: 'tools' })} />
                <Tile icon={<Workflow size={20} />} title="Working diagrams" text="Lighting and control circuits you can switch on and watch" onClick={() => setUi({ tab: 'circuits', labId: 'home' })} tone="#f472b6" tour="tile-lab" />
                {!ro && <Tile icon={<Library size={20} />} title="Certificate library" text="Every certificate on this device" onClick={() => setUi({ screen: 'library' })} />}
                {!ro && <Tile icon={<CirclePlay size={20} />} title="Guided demo" text="Watch how everything is done, a part at a time" onClick={() => void openTourMenu()} />}
                <Tile icon={<FolderOpen size={20} />} title="All projects" text="Close this one and choose another" onClick={() => void closeProject()} />
              </Tiles>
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
                  <Select<JobStatus | ''>
                    label="Where the job has got to"
                    value={p.status ?? ''}
                    onChange={(v) => mutate((d) => void (v ? (d.status = v) : delete d.status))}
                    options={[{ value: '', label: 'Not set' }, ...JOB_STATUSES.map((x) => ({ value: x.id, label: x.label }))]}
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
                <Reach address={site} />
                {theirs && !site && (
                  <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => sameAs((d) => void ((d.siteAddress = d.client.address), (d.sitePostcode = d.client.postcode)))}>
                    <Copy size={16} /> Same as the client’s
                  </button>
                )}
              </div>
              <div className="card col gap12">
                <div className="section-title">Client</div>
                <PartyFields v={p.client} k="cl" onChange={(fn, key) => mutate((d) => fn(d.client), key)} />
                <Reach phone={p.client.phone} email={p.client.email} address={theirs !== site ? theirs : ''} />
                {site && theirs !== site && (
                  <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => sameAs((d) => void ((d.client.address = d.siteAddress), (d.client.postcode = d.sitePostcode)))}>
                    <Copy size={16} /> Same as the installation address
                  </button>
                )}
              </div>
              <div className="card col gap12">
                <Text label="Project notes" value={p.notes} area rows={4} onChange={(v) => mutate((d) => void (d.notes = v), 'pnotes')} />
              </div>
            </>
          )}

          {view === 'obs' && (
            <>
              <div className="row">
                <span className="grow" />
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
              {p.observations.length === 0 && <div className="card muted">Nothing found so far. Add what you find here, or drop a pin on the plan so that the place is saved with it. Give each one its code and it goes straight onto an EICR as an observation.</div>}
              {p.observations.map((o) => {
                const c = p.circuits.find((x) => x.id === o.circuitId)
                return (
                  <div key={o.id} className="card tight click row" style={{ alignItems: 'flex-start', opacity: o.resolved ? 0.6 : 1 }} role="button" tabIndex={0} onClick={() => openObs(o)} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && openObs(o)}>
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
                        aria-label="Show on plan"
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

          {view === 'photos' && <PhotosView />}
          {(view === 'prices' || view === 'materials') && <PricesView />}
          {view === 'drawings' && <DrawingsView />}
          {view === 'share' && <ShareView />}

          {view === 'data' && (
            <>
              {!ro && (
                <div className="card col gap12">
                  <div className="section-title">This build</div>
                  <p className="small muted">It is saved on this device as you work. Make a file of just this one, with its photos, to send to a colleague or to keep.</p>
                  <button className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={() => void exportProject(p.id).catch(failed)}>
                    <Download size={16} /> Back up this build
                  </button>
                </div>
              )}
              {!ro && <DeviceSettings />}
              {ro && p.shared && (
                <div className="card col gap8">
                  <div className="section-title">This copy</div>
                  <p className="small muted">
                    A read-only copy{p.shared.by.name ? ` from ${p.shared.by.name}` : ''}. It shows the job as it stood when it was sent to you, and does not update itself: ask for a new copy when work has moved on.
                  </p>
                </div>
              )}
              <div className="card col gap12">
                <div className="section-title">App</div>
                <div className="row wrap">
                  <button className="btn" onClick={() => setSettings((s) => void (s.theme = theme === 'dark' ? 'light' : 'dark'))}>
                    {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} {theme === 'dark' ? 'Light' : 'Dark'} theme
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
        <Modal title="Issue" onClose={() => select(null)}>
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
