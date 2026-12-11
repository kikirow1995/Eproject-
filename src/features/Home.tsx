import { Copy, Download, FileText, FolderOpen, Home as HouseIcon, Plus, Sparkles, Trash2, Upload, Zap } from 'lucide-react'
import { useRef, useState } from 'react'
import { STANDARD } from '../elec/bs7671'
import { downloadText, safeName } from '../model/actions'
import { migrate, useStore } from '../model/store'
import type { Project } from '../model/types'
import { storage } from '../platform/storage'
import { confirmDialog, fmtDate, Modal, Text } from '../ui/kit'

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
  const { importProject, toast } = useStore.getState()
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const raw = JSON.parse(String(reader.result))
      const p = (raw?.project ?? raw) as Project
      if (!p || !Array.isArray(p.buildings) || !Array.isArray(p.circuits)) throw new Error('not a project')
      void importProject(migrate(p)).then(() => toast('Project imported'))
    } catch {
      toast('That file is not an EProject backup.')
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
  const file = useRef<HTMLInputElement>(null)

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
                <button className="btn lg" onClick={() => run(createProject('', true))}>
                  <Sparkles size={18} /> Open the example house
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
        {storageKind === 'memory' ? (
          <div className="issue fail">
            <div>
              <b>This browser is not letting the app save.</b> Work done here is lost when the page closes. Download a backup of each project (More → Data) before you leave, or open the app in an ordinary browser tab.
            </div>
          </div>
        ) : (
          window.top !== window.self && (
            <div className="issue info">
              <div>
                <b>Preview.</b> Projects opened here are kept in this browser only and do not follow you to another device. Download a backup (More → Data) of anything you want to keep.
              </div>
            </div>
          )
        )}

        <div className="row between">
          <h2>Projects</h2>
          <span className="tiny faint">{index.length ? `${index.length} saved on this device` : ''}</span>
        </div>

        {index.length === 0 ? (
          <div className="card">
            <div className="empty">
              <div className="ico">
                <FolderOpen size={26} />
              </div>
              <div className="bold" style={{ color: 'var(--text)', fontSize: 15 }}>
                No projects yet
              </div>
              <div style={{ maxWidth: 440 }}>Start a new project, or open the example house to see a wired, tested two-storey home with a garage sub-main and a fault to find.</div>
            </div>
          </div>
        ) : (
          <div className="grid cards">
            {index.map((m) => (
              <div key={m.id} className="card click col" onClick={() => run(openProject(m.id))} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && run(openProject(m.id))}>
                <div className="row" style={{ alignItems: 'flex-start' }}>
                  <div className="proj-ico">
                    <HouseIcon size={18} />
                  </div>
                  <div className="grow">
                    <div className="bold ellipsis" style={{ fontSize: 15 }}>
                      {m.name}
                    </div>
                    <div className="small muted ellipsis">{m.siteAddress || m.clientName || 'No address yet'}</div>
                  </div>
                </div>
                <div className="row" style={{ gap: 14, marginTop: 4 }}>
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
                  <button
                    className="icon-btn sm"
                    title="Delete"
                    onClick={async (e) => {
                      e.stopPropagation()
                      if (await confirmDialog(`Delete “${m.name}”?`, 'The model, test results and certificates in this project will be removed from this device. This cannot be undone — download a backup first if you may need it.')) run(deleteProject(m.id))
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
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
          Design checks and forms follow {STANDARD}. Projects are saved on this device ({storageKind === 'indexeddb' ? 'offline storage' : storageKind || 'local'}) — download a backup to move them between devices.
        </p>
      </div>

      {creating && (
        <Modal
          title="New project"
          onClose={() => setCreating(false)}
          footer={
            <>
              <button className="btn" onClick={() => setCreating(false)}>
                Cancel
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  run(createProject(name.trim()))
                  setCreating(false)
                  setName('')
                }}
              >
                Create
              </button>
            </>
          }
        >
          <Text label="Project name" value={name} placeholder="e.g. 22 High Street rewire" onChange={setName} />
          <p className="small muted" style={{ marginTop: 10 }}>
            You will start on an empty ground floor. Draw the rooms, place the consumer unit, then wire circuits point by point.
          </p>
        </Modal>
      )}
    </div>
  )
}
