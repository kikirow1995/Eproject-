// Share with the client: choose what goes into their copy, look at it the way
// they will, and save it as one file to send them.

import { Download, Eye, FileCheck2, Lock } from 'lucide-react'
import { useMemo, useState } from 'react'
import { downloadText, safeName } from '../model/actions'
import { defaultShare, makePack, shareCounts, sharedBy, type ShareOpts } from '../model/share'
import { migrate, useProject, useStore } from '../model/store'
import type { Project } from '../model/types'
import { storage } from '../platform/storage'
import { Seg, Toggle } from '../ui/kit'

export function ShareView() {
  const p = useProject()
  const index = useStore((s) => s.index)
  const company = useStore((s) => s.settings.company)
  const [o, setO] = useState<ShareOpts>(defaultShare)
  const [also, setAlso] = useState<Record<string, boolean>>({})
  const [busy, setBusy] = useState(false)
  const n = useMemo(() => shareCounts(p, o), [p, o])
  // other jobs of one's own: a client with several buildings can be given them all in one file
  const others = index.filter((m) => m.id !== p.id && !m.sharedBy)
  const sameClient = (name: string) => !!name.trim() && name.trim().toLowerCase() === p.client.name.trim().toLowerCase()
  const picked = others.filter((m) => also[m.id])
  const set = (patch: Partial<ShareOpts>) => setO((x) => ({ ...x, ...patch }))

  const download = async () => {
    setBusy(true)
    try {
      const st = useStore.getState()
      await st.save()
      const kv = await storage()
      const list: Project[] = [st.project ?? p]
      for (const m of picked) {
        const raw = await kv.get<Project>(`project:${m.id}`).catch(() => undefined)
        if (raw) list.push(migrate(raw))
      }
      const pack = makePack(list, sharedBy(st.settings), o)
      const name = `${safeName(p.client.name || p.name)}-for-the-client.eproject.json`
      downloadText(JSON.stringify(pack), name, 'application/json')
      st.toast(list.length > 1 ? `${list.length} builds saved into one file for the client` : 'The client’s copy has been saved as a file')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="card col gap12">
        <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <span className="tile-ico" style={{ color: 'var(--accent)', background: 'var(--accent-soft)' }}>
            <Lock size={20} />
          </span>
          <div className="grow">
            <div className="bold" style={{ fontSize: 15 }}>A copy your client can look round — and cannot change</div>
            <p className="small muted" style={{ marginTop: 4 }}>
              They can walk the building in 3D, look anything up and be taken straight to it, read the test results at every point, and open the certificates. Nothing in their copy can be edited{company.name ? `, and it carries ${company.name}’s name${company.logo ? ' and logo' : ''}` : ''}.
            </p>
          </div>
        </div>
      </div>

      <div className="card col gap12">
        <div className="section-title">What goes in it</div>
        <div className="share-row">
          <div className="grow">
            <div className="bold">Certificates</div>
            <div className="tiny muted">
              {n.certs} to go{o.certs === 'issued' && n.drafts ? ` · ${n.drafts} not yet issued stay with you` : ''}
            </div>
          </div>
          <Seg<ShareOpts['certs']>
            value={o.certs}
            onChange={(v) => set({ certs: v })}
            options={[
              { value: 'issued', label: 'Issued' },
              { value: 'all', label: 'All' },
              { value: 'none', label: 'None' },
            ]}
          />
        </div>
        <Toggle label={<Label title="Test results" text="The readings taken at each circuit, point and cable — as well as the design figures" />} checked={o.readings} onChange={(v) => set({ readings: v })} />
        <Toggle label={<Label title="Remarks on items" text={`${n.remarks} remark${n.remarks === 1 ? '' : 's'} typed against rooms, circuits and items`} />} checked={o.remarks} onChange={(v) => set({ remarks: v })} />
        <Toggle label={<Label title="Progress" text={n.stages ? `How far on each of the ${n.stages} stages is` : 'No stages have been set up yet'} />} checked={o.progress} onChange={(v) => set({ progress: v })} />
        {o.progress && n.days > 0 && <Toggle label={<Label title="The daily log" text={`${n.days} day${n.days === 1 ? '' : 's'} of who did what, and the hours`} />} checked={o.dayLog} onChange={(v) => set({ dayLog: v })} />}
        <div className="issue info">
          <div>
            <b>
              {n.notes} note{n.notes === 1 ? '' : 's'} marked for the client {n.notes === 1 ? 'goes' : 'go'} with it.
            </b>{' '}
            {n.private ? `Your other ${n.private} stay private — mark a note “client sees it” on the Notes screen to include it.` : 'Notes are private unless you mark them “client sees it”.'}
          </div>
        </div>
      </div>

      {others.length > 0 && (
        <div className="card col gap8">
          <div className="section-title">More than one building for this client?</div>
          <div className="small muted">Tick any other builds to put in the same file. The client sees them listed together and can open each one.</div>
          {[...others]
            .sort((a, b) => Number(sameClient(b.clientName)) - Number(sameClient(a.clientName)))
            .map((m) => (
              <label key={m.id} className="share-pick">
                <input type="checkbox" checked={!!also[m.id]} onChange={(e) => setAlso((x) => ({ ...x, [m.id]: e.target.checked }))} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="ellipsis bold" style={{ display: 'block' }}>
                    {m.name}
                  </span>
                  <span className="ellipsis tiny muted" style={{ display: 'block' }}>
                    {m.siteAddress || m.clientName || 'No address yet'}
                  </span>
                </span>
                {sameClient(m.clientName) && <span className="chip accent">same client</span>}
              </label>
            ))}
        </div>
      )}

      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn lg" onClick={() => void useStore.getState().viewAsClient(true, o)} data-tour="share-preview">
          <Eye size={18} /> See it as the client will
        </button>
        <button className="btn primary lg" onClick={() => void download()} disabled={busy} data-tour="share-download">
          <Download size={18} /> Save the client’s copy{picked.length ? ` (${picked.length + 1} builds)` : ''}
        </button>
      </div>

      <div className="card col gap8">
        <div className="section-title">How the client opens it</div>
        <ol className="steps">
          <li>Send them the file — by email, message or however suits — with the link to this app.</li>
          <li>
            On the first screen they choose <b>Import</b> and pick the file.
          </li>
          <li>
            It opens read-only, under <b>Shared with you</b>, with your details on it.
          </li>
        </ol>
        <div className="tiny faint">
          <FileCheck2 size={12} style={{ verticalAlign: -2 }} /> Everything is kept on the device it is used on — there is no online account. A copy does not update itself: when the job has moved on, or circuits have been added, save and send a new file and it takes the place of the old one.
        </div>
      </div>
    </>
  )
}

function Label({ title, text }: { title: string; text: string }) {
  return (
    <span>
      <span className="bold" style={{ display: 'block' }}>
        {title}
      </span>
      <span className="tiny muted">{text}</span>
    </span>
  )
}
