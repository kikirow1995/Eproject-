import { Calculator, ChevronLeft, CirclePlay, ClipboardList, Copy, DatabaseBackup, Download, DraftingCompass, FolderOpen, Folders, Images, Library, ListChecks, Mail, MessageSquareWarning, Moon, Navigation, NotebookText, Package, Phone, PoundSterling, Printer, Search, Send, SlidersHorizontal, Sun, Workflow } from 'lucide-react'
import type { ReactNode } from 'react'
import { STANDARD_LONG } from '../elec/bs7671'
import { exportProject } from '../model/backup'
import { openCount } from '../model/notes'
import { JOB_STATUSES, overall } from '../model/progress'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { JobStatus, Party, Project } from '../model/types'
import { useAccount } from '../account/state'
import { accountsOn } from '../account/config'
import { openTourMenu } from '../tour/state'
import { Num, Select, Text } from '../ui/kit'
import { DrawingsView } from './Drawings'
import { FilesView } from './Files'
import { tellUs } from './feedback'
import { DeviceSettings } from './OnThisDevice'
import { PhotosView } from './Photos'
import { PricesView } from './Prices'
import { ShareView } from './Share'
import { CompanyStrip } from '../ui/Company'
import { UndoRedo } from '../ui/Undo'
import { setBuildKind } from '../model/site'

type View = NonNullable<ReturnType<typeof useUi>['moreView']>

const VIEW_TITLE: Record<View, string> = {
  menu: 'More',
  project: 'Job details',
  files: 'Files on this job',
  photos: 'Photos',
  prices: 'Materials and prices',
  // the name this page went by before prices were on it
  materials: 'Materials and prices',
  drawings: 'Drawings to print',
  data: 'Backup and settings',
  share: accountsOn ? 'Send to a customer or engineer' : 'Share with the client',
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
  const customer = useAccount((s) => s.me?.role) === 'customer'
  const { mutate, setUi, jump, setSettings, closeProject, toastUndo } = useStore.getState()
  const view: View = ro && ui.moreView && OWN.includes(ui.moreView) ? 'menu' : (ui.moreView && ui.moreView in VIEW_TITLE ? ui.moreView : 'menu')
  // nothing is drawn on this job: leave out what only a drawing can answer
  const bare = !!p.only
  const setView = (v: View) => setUi({ moreView: v })
  const todo = openCount(p)
  const pct = p.progress?.stages.length ? Math.round(overall(p.progress)) : undefined

  const addBuild = () => {
    mutate((d) => void delete d.only)
    setUi({ tab: 'model' })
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
        <div className="title ellipsis">{view === 'menu' ? p.name : view === 'prices' && p.only === 'paper' ? 'Quote and invoice' : VIEW_TITLE[view]}</div>
        <span className="grow" />
        <UndoRedo />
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
                <Tile icon={<NotebookText size={20} />} title={ro || bare ? 'Notes and observations' : 'Notes, observations and faults'} text={ro ? 'What your electrician has noted for you' : bare ? 'To do, waiting on, snags, and what was found' : 'All in one list, each with the way to where it is'} onClick={() => jump({ tab: 'notes', noteShow: undefined })} badge={todo} tone="#a78bfa" tour="tile-notes" />
                {!bare && <Tile icon={<ClipboardList size={20} />} title="Progress" text={pct === undefined ? 'Stages of the job and the daily log' : `${pct}% of the job done`} onClick={() => jump({ tab: 'progress' })} tone="var(--ok)" tour="tile-progress" />}
                <Tile icon={<FolderOpen size={20} />} title="Files" text={ro ? 'Certificates, photos and drawings, all in one place' : 'Certificates, quotes, photos and drawings, all in one place'} onClick={() => setView('files')} tone="var(--accent)" tour="tile-files" />
                <Tile icon={<Images size={20} />} title="Photos" text={p.photos?.length ? `${p.photos.length} on this job, each with what it is of` : 'Boards, cable runs and faults, kept with what they are of'} onClick={() => setView('photos')} tone="#38bdf8" />
                {!bare && <Tile icon={<Package size={20} />} title="Assets" text="Every piece of equipment, its tag, service dates and where it is" onClick={() => jump({ tab: 'assets' })} badge={p.assets.length} tone="var(--blue)" tour="tile-assets" />}
                {bare && !ro && <Tile icon={<DraftingCompass size={20} />} title="Add a build" text="Draw the building, wire it and walk round it. The certificates stay as they are" onClick={addBuild} tone="var(--accent)" tour="tile-build" />}
              </Tiles>
              {!(bare && ro) && <Tiles title="Paperwork">
                {!bare && <Tile icon={<Printer size={20} />} title="Drawings to print" text="A plan of each floor, and the chart for the board door" onClick={() => setView('drawings')} />}
                {!ro && <Tile icon={<PoundSterling size={20} />} title={bare ? 'Quote and invoice' : 'Materials and prices'} text={bare ? 'What the job comes to, as a PDF' : 'What to buy, a quote and an invoice'} onClick={() => setView('prices')} tone="var(--ok)" />}
                {!ro && <Tile icon={<Send size={20} />} title={VIEW_TITLE.share} text={accountsOn ? 'Pick them from your list, and see who has it' : 'A read-only copy they can walk round and search'} onClick={() => setView('share')} tone="var(--accent)" tour="tile-share" />}
              </Tiles>}
              <Tiles title="Set-up">
                <Tile icon={<ListChecks size={20} />} title="Job details" text={ro ? 'The address and who the work is for' : 'Address, client, and where the job has got to'} onClick={() => setView('project')} />
                {!ro && <Tile icon={<SlidersHorizontal size={20} />} title="Company and engineers" text="Your details, logo and test instruments" onClick={() => jump({ screen: 'settings' })} />}
                <Tile icon={<DatabaseBackup size={20} />} title={ro ? 'Settings' : 'Backup and settings'} text={ro ? 'Light or dark, and where this copy came from' : 'Keep your jobs safe, wiring hints, light or dark'} onClick={() => setView('data')} />
              </Tiles>
              <Tiles title="Tools">
                {!customer && <Tile icon={<Calculator size={20} />} title="Calculators" text="Cable size, highest Zs, R1+R2, adiabatic, and kW to amps" onClick={() => jump({ screen: 'tools' })} />}
                <Tile icon={<Workflow size={20} />} title="Working diagrams" text="Lighting and control circuits you can switch on and watch" onClick={() => jump({ tab: 'circuits', labId: 'home' })} tone="#f472b6" tour="tile-lab" />
                {!ro && <Tile icon={<Library size={20} />} title="Certificate library" text="Every certificate on this device" onClick={() => jump({ screen: 'library' })} />}
                {!ro && <Tile icon={<CirclePlay size={20} />} title="Guided demo" text="Watch how everything is done, a part at a time" onClick={() => void openTourMenu()} />}
                <Tile icon={<MessageSquareWarning size={20} />} title="Feedback" text="Something wrong with the app, or an idea for it? Say so" onClick={() => tellUs()} tone="var(--bad)" tour="tile-feedback" />
                <Tile icon={<Folders size={20} />} title={customer ? 'My builds' : 'All jobs'} text="Close this one and choose another" onClick={() => void closeProject().then(() => customer || setUi({ screen: 'jobs' }))} />
              </Tiles>
            </>
          )}

          {view === 'project' && ro && <ReadOnlyDetails p={p} />}
          {view === 'project' && !ro && (
            <>
              <div className="card col gap12">
                <div className="section-title">Job</div>
                <div className="grid c2">
                  <Text label="Job name" value={p.name} onChange={(v) => mutate((d) => void (d.name = v), 'pn')} />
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
                  <Select<'' | 'certs' | 'paper'>
                    label="What this job is for"
                    value={p.only ?? ''}
                    onChange={(v) => mutate((d) => void (v ? (d.only = v) : delete d.only))}
                    options={[
                      { value: '', label: 'A drawing to build and wire, with its certificates' },
                      { value: 'certs', label: 'Certificates only' },
                      { value: 'paper', label: 'Only a quote or an invoice' },
                    ]}
                    hint={bare ? 'The pages for drawing, wiring and testing are put away. Nothing on them is lost.' : undefined}
                  />
                  {!bare && (
                    <Select<'house' | 'site'>
                      label="A house, or a site"
                      value={p.kind ?? 'house'}
                      onChange={(v) => {
                        mutate((d) => setBuildKind(d, v))
                        toastUndo(v === 'site' ? 'Now a site: add buildings and roads on the site plan' : 'Now a house or single building')
                      }}
                      options={[
                        { value: 'house', label: 'A house or single building' },
                        { value: 'site', label: 'A site of several buildings' },
                      ]}
                      hint="Nothing drawn is lost either way"
                    />
                  )}
                  {!bare && <Num label="Cable slack allowance" unit="%" value={p.slackPct} min={0} required hint="Added to modelled cable lengths for terminations and routing" onChange={(v) => mutate((d) => void (d.slackPct = v!), 'ps')} />}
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
                <Text label="Job notes" value={p.notes} area rows={4} onChange={(v) => mutate((d) => void (d.notes = v), 'pnotes')} />
              </div>
            </>
          )}

          {view === 'files' && <FilesView />}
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
                    <Download size={16} /> Back up this job
                  </button>
                </div>
              )}
              {!ro && <DeviceSettings />}
              {ro && p.shared && (
                <div className="card col gap8">
                  <div className="section-title">This copy</div>
                  <p className="small muted">
                    A read-only copy{p.shared.by.name ? ` from ${p.shared.by.name}` : ''}. {customer ? 'It is brought up to date whenever they share it again.' : 'It shows the job as it stood when it was sent to you, and does not update itself: ask for a new copy when work has moved on.'}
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
