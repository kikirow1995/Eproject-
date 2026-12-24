import { Building2, Footprints, FileText, House as HouseIcon } from 'lucide-react'
import { useStore } from '../model/store'
import type { ProjectMeta } from '../model/types'
import { OnThisDevice } from '../features/OnThisDevice'
import { Empty, fmtDate } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import MyPapers from './MyPapers'
import { useAccount } from './state'

/** The first page a customer sees: their own buildings, and nothing to do with running a business. */
export default function CustomerHome() {
  const index = useStore((s) => s.index)
  const me = useAccount((s) => s.me)
  const synced = useAccount((s) => s.synced)
  const open = (m: ProjectMeta, tab: 'model' | 'certs') =>
    tryTo(async () => {
      await useStore.getState().openProject(m.id)
      useStore.getState().setUi({ tab: m.only ? 'certs' : tab })
    })
  return (
    <div className="page">
      <div className="page-inner col gap16" style={{ maxWidth: 900 }}>
        <div>
          <h1 style={{ fontSize: 22 }}>{index.length === 1 ? 'Your build' : 'Your builds'}</h1>
          <p className="muted small">Look round, go straight to any circuit, and see your certificates.</p>
        </div>
        {!index.length && <Empty icon={<HouseIcon size={28} />} title={synced ? 'Nothing here yet' : 'Fetching your builds…'} text={synced ? `Your electrician has to share it with ${me?.email}. It will show here as soon as they do.` : undefined} />}
        <div className="grid cards">
          {index.map((m) => (
            <div key={m.id} className="card who" data-build={m.id}>
              <div className="who-line">
                <span className="proj-ico">{m.only ? <FileText size={18} /> : m.kind === 'site' ? <Building2 size={18} /> : <HouseIcon size={18} />}</span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="bold ellipsis" style={{ fontSize: 15 }}>
                    {m.name}
                  </div>
                  <div className="small muted ellipsis">{m.siteAddress || `From ${m.sharedBy}`}</div>
                </div>
              </div>
              <div className="small muted">
                {m.only ? '' : `${m.counts.circuits} circuits, ${m.counts.points} points, `}
                {m.counts.certificates} certificate{m.counts.certificates === 1 ? '' : 's'}. From {m.sharedBy}, {fmtDate(m.sharedAt)}.
              </div>
              <div className="acts">
                {!m.only && (
                  <button className="btn primary" onClick={() => void open(m, 'model')}>
                    <Footprints size={16} /> Look round
                  </button>
                )}
                <button className="btn" onClick={() => void open(m, 'certs')}>
                  <FileText size={16} /> Certificates
                </button>
              </div>
            </div>
          ))}
        </div>
        <MyPapers />
        <OnThisDevice look />
      </div>
    </div>
  )
}
