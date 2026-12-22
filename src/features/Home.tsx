import { Building2, CirclePlay, Copy, Download, Eye, FileText, FolderOpen, Home as HouseIcon, NotebookText, Plus, Search, Sparkles, Trash2, Upload, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { STANDARD } from '../elec/bs7671'
import { downloadText, safeName } from '../model/actions'
import { migrate, useStore } from '../model/store'
import { readPack } from '../model/share'
import { isBackup } from '../model/backup'
import type { Project, ProjectMeta } from '../model/types'
import { storage } from '../platform/storage'
import { confirmDialog, fmtDate, Modal, Text } from '../ui/kit'
import { ProgressBar } from './ProgressTab'
import { OnThisDevice } from './OnThisDevice'
import { openTourMenu } from '../tour/state'

export async function exportProject(id: string) {
  const kv = await storage()
  const cur = useStore.getState().project
  const p = cur?.id === id ? cur : await kv.get<Project>(`project:${id}`).catch(() => undefined)
  if (!p) {
    useStore.getState().toast('That project could not be loaded.')
    return
  }
  downloadText(JSON.stringify({ app: 'eproject', version: 1, project: p }, null, 1), `${safeName(p.name)}.eproject.json`, 'application/json')
}

export function importFile(file: File) {
  const { importProject, importShared, toast } = useStore.getState()
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const raw = JSON.parse(String(reader.result))
      if (isBackup(raw)) {
        void useStore
          .getState()
          .restoreBackup(raw.projects, raw.settings)
          .then(({ added, replaced, kept }) => {
            const said = [added && `${added} build${added === 1 ? '' : 's'} added`, replaced && `${replaced} brought up to date`, kept && `${kept} already here as up to date as the backup, so left as ${kept === 1 ? 'it is' : 'they are'}`].filter(Boolean).join(', ')
            toast(`Backup restored: ${said || 'nothing to change'}`, 6000)
          })
        return
      }
      const got = readPack(raw)
      if (!got) throw new Error('not a project')
      // a client's copy comes in as it is, read-only; a backup comes in as a job to carry on with
      if (got.shared) void importShared(got.projects).then(() => toast(got.projects.length > 1 ? `${got.projects.length} builds have been shared with you` : 'This is a read-only copy: look round it, search it, read the results'))
      else void importProject(migrate(got.projects[0])).then(() => toast('Project imported'))
    } catch {
      toast('That file is not an EProject backup or a client’s copy.')
    }
  }
  reader.readAsText(file)
}

/** Never let a failed action pass silently. */
const run = (work: Promise<unknown>) =>
  void work.catch((e: unknown) => {
    console.error(e)
    useStore.getState().toast(`That did not work: ${e instanceof Error ? e.message : String(e)}`, 7000)
  })

export function Home() {
  const index = useStore((s) => s.index)
  const storageKind = useStore((s) => s.storageKind)
  const { createProject, openProject, deleteProject, duplicateProject, setUi } = useStore.getState()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'house' | 'site'>('house')
  const file = useRef<HTMLInputElement>(null)

  // the first time the app is opened, offer the demo: watch it, pick a part, or skip it
  useEffect(() => {
    if (!useStore.getState().settings.welcomed) void openTourMenu()
  }, [])

  const mine = index.filter((m) => !m.sharedBy)
  const shared = index.filter((m) => m.sharedBy)
  const card = (m: ProjectMeta) => (
              <div key={m.id} className="card click col" onClick={() => run(openProject(m.id))} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && run(openProject(m.id))}>
                <div className="row" style={{ alignItems: 'flex-start' }}>
                  <div className="proj-ico" title={m.kind === 'site' ? 'A site of several buildings' : undefined}>
                    {m.kind === 'site' ? <Building2 size={18} /> : <HouseIcon size={18} />}
                  </div>
                  <div className="grow">
                    <div className="bold ellipsis" style={{ fontSize: 15 }}>
                      {m.name}
                    </div>
                    <div className="small muted ellipsis">{m.siteAddress || m.clientName || 'No address yet'}</div>
                  </div>
                  {m.sharedBy ? (
                    <span className="chip blue" title="A read-only copy that was shared with you">
                      <Eye size={12} /> {m.sharedBy}
                    </span>
                  ) : (
                    !!m.open && (
                      <span className="chip warn" title={`${m.open} note${m.open === 1 ? '' : 's'} still to deal with`}>
                        <NotebookText size={12} /> {m.open}
                      </span>
                    )
                  )}
                </div>
                <div className="row" style={{ gap: 14, marginTop: 4 }}>
                  {m.kind === 'site' && (
                    <div className="stat">
                      <b>{m.counts.buildings}</b>
                      <span className="tiny muted">buildings</span>
                    </div>
                  )}
                  <div className="stat">
                    <b>{m.counts.circuits}</b>
                    <span className="tiny muted">circuits</span>
                  </div>
                  <div className="stat">
                    <b>{m.counts.points}</b>
                    <span className="tiny muted">points</span>
                  </div>
                  <div className="stat">
                    <b>{m.counts.certificates}</b>
                    <span className="tiny muted">certificates</span>
                  </div>
                  <span className="grow" />
                </div>
                {m.progress !== undefined && (
                  <div className="proj-bar" title="Progress on the job">
                    <ProgressBar value={m.progress} label={`${m.name}: progress on the job`} />
                    <span className="tiny muted nowrap">
                      <b style={{ color: 'var(--text)' }}>{m.progress}%</b> done
                    </span>
                  </div>
                )}
                <div className="row" style={{ marginTop: 2 }}>
                  <span className="tiny faint grow">Updated {fmtDate(m.updated)}</span>
                  <button
                    className="icon-btn sm"
                    title="Download a backup"
                    onClick={(e) => {
                      e.stopPropagation()
                      void exportProject(m.id)
                    }}
                  >
                    <Download size={15} />
                  </button>
                  {!m.sharedBy && (
                    <button
                      className="icon-btn sm"
                      title="Duplicate"
                      onClick={(e) => {
                        e.stopPropagation()
                        run(duplicateProject(m.id))
                      }}
                    >
                      <Copy size={15} />
                    </button>
                  )}
                  <button
                    className="icon-btn sm"
                    title="Delete"
                    onClick={async (e) => {
                      e.stopPropagation()
                      if (await confirmDialog(`Delete “${m.name}”?`, m.sharedBy ? 'This read-only copy will be removed from this device. Whoever shared it with you still has the job itself.' : 'The model, test results and certificates in this project will be removed from this device. This cannot be undone — download a backup first if you may need it.')) run(deleteProject(m.id))
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
  )

  return (
    <div className="page">
      <div className="page-inner col gap16">
        <div className="hero">
          <div className="row" style={{ gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div className="brand-mark">
              <Zap size={28} />
            </div>
            <div className="grow" style={{ minWidth: 240 }}>
              <h1>Build it. Wire it. Certify it.</h1>
              <p className="muted" style={{ marginTop: 6, maxWidth: 640 }}>
                Draw the building, walk through it in 3D, wire every circuit with live design checks, find faults from point-to-point readings and issue the certificates — on your phone, tablet or laptop.
              </p>
              <div className="row wrap" style={{ marginTop: 16, gap: 8 }}>
                <button className="btn primary lg" onClick={() => setCreating(true)}>
                  <Plus size={18} /> New project
                </button>
                <button className="btn lg" onClick={() => void openTourMenu()} data-tour="demo">
                  <CirclePlay size={18} /> Guided demo
                </button>
                <button className="btn lg" onClick={() => run(createProject('', true))}>
                  <Sparkles size={18} /> Example house
                </button>
                <button className="btn lg" onClick={() => run(createProject('', 'site'))}>
                  <Building2 size={18} /> Example site
                </button>
                <button className="btn lg ghost" onClick={() => file.current?.click()}>
                  <Upload size={18} /> Import
                </button>
                <claude-share />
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
          </div>
        </div>
        <OnThisDevice onRestore={() => file.current?.click()} />

        {index.length > 0 && (
          <button className="find-open" onClick={() => setUi({ explorer: true, findFocus: true })} data-tour="home-find">
            <Search size={17} />
            <span className="grow">Search every build — a room, a circuit, an asset tag, a note…</span>
            <kbd className="desk-only">/</kbd>
          </button>
        )}

        {shared.length > 0 && (
          <>
            <div className="row between">
              <h2>Shared with you</h2>
              <span className="tiny faint">Read-only</span>
            </div>
            <div className="grid cards">{shared.map((m) => card(m))}</div>
          </>
        )}

        <div className="row between">
          <h2>{shared.length ? 'Your projects' : 'Projects'}</h2>
          <span className="tiny faint">{mine.length ? `${mine.length} saved on this device` : ''}</span>
        </div>

        {mine.length === 0 ? (
          <div className="card">
            <div className="empty">
              <div className="ico">
                <FolderOpen size={26} />
              </div>
              <div className="bold" style={{ color: 'var(--text)', fontSize: 15 }}>
                No projects yet
              </div>
              <div style={{ maxWidth: 460 }}>Start a new project, or open an example: the house is a wired, tested two-storey home with a garage sub-main and a fault to find; the site has three buildings, roads, street lighting and a job in progress.</div>
            </div>
          </div>
        ) : (
          <div className="grid cards">{mine.map((m) => card(m))}</div>
        )}

        <div className="grid c3">
          <button className="card click row" style={{ textAlign: 'left' }} onClick={() => setUi({ screen: 'library' })}>
            <FileText size={22} color="var(--accent)" />
            <div>
              <div className="bold">Certificate library</div>
              <div className="small muted">Every certificate from every project, searchable.</div>
            </div>
          </button>
          <button className="card click row" style={{ textAlign: 'left' }} onClick={() => setUi({ screen: 'tools' })}>
            <Zap size={22} color="var(--accent)" />
            <div>
              <div className="bold">Calculators</div>
              <div className="small muted">Cable size, voltage drop, Zs, adiabatic and more.</div>
            </div>
          </button>
          <button className="card click row" style={{ textAlign: 'left' }} onClick={() => setUi({ screen: 'settings' })}>
            <HouseIcon size={22} color="var(--accent)" />
            <div>
              <div className="bold">Company and engineers</div>
              <div className="small muted">Details, signatures and instruments for your certificates.</div>
            </div>
          </button>
        </div>

        <p className="tiny faint" style={{ textAlign: 'center' }}>
          Design checks and forms follow {STANDARD}. Projects are saved on this device ({storageKind === 'indexeddb' ? 'offline storage' : storageKind || 'local'}) — back them up to move them to another device.
        </p>
      </div>

      {creating && (
        <Modal
          title="New project"
          onClose={() => setCreating(false)}
          draft
          footer={
            <>
              <button className="btn" onClick={() => setCreating(false)}>
                Cancel
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  run(createProject(name.trim(), false, kind))
                  setCreating(false)
                  setName('')
                }}
              >
                Create
              </button>
            </>
          }
        >
          <Text label="Project name" value={name} placeholder={kind === 'site' ? 'e.g. Riverside Business Park' : 'e.g. 22 High Street rewire'} onChange={setName} />
          <div className="grid c2" style={{ marginTop: 12 }}>
            <button className={`card click kind-card ${kind === 'house' ? 'sel' : ''}`} aria-pressed={kind === 'house'} onClick={() => setKind('house')}>
              <HouseIcon size={22} />
              <div className="bold">A house or single building</div>
              <div className="small muted">One building, storey by storey. Outbuildings can be added later.</div>
            </button>
            <button className={`card click kind-card ${kind === 'site' ? 'sel' : ''}`} aria-pressed={kind === 'site'} onClick={() => setKind('site')}>
              <Building2 size={22} />
              <div className="bold">A site</div>
              <div className="small muted">Several buildings, each with its own code and assets, and grounds between them for roads, lighting columns and feeder pillars.</div>
            </button>
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>
            {kind === 'site'
              ? 'You will start on the site plan with one building. Add the others, draw the roads, then open each building to draw and wire it.'
              : 'You will start on an empty ground floor. Draw the rooms, place the consumer unit, then wire circuits point by point.'}
          </p>
        </Modal>
      )}
    </div>
  )
}
