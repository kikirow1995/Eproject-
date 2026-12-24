import { Building2, Footprints, FileText, House as HouseIcon } from 'lucide-react'
import { useState } from 'react'
import { hasWords } from '../model/arrange'
import { byName } from '../model/filing'
import { useStore } from '../model/store'
import type { ProjectMeta } from '../model/types'
import { OnThisDevice } from '../features/OnThisDevice'
import { useKept } from '../platform/kept'
import { FindBox, Pick, Some } from '../ui/Arrange'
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
  const [typed, setTyped] = useState('')
  const [order, setOrder] = useKept<'new' | 'name'>('builds-order', 'new', ['new', 'name'])
  const shown = index.filter((m) => hasWords(typed, `${m.name} ${m.siteAddress} ${m.postcode ?? ''} ${m.sharedBy ?? ''}`)).sort((a, b) => (order === 'name' ? byName(a.name, b.name) : (b.sharedAt ?? '').localeCompare(a.sharedAt ?? '')))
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
        {index.length > 4 && (
          <div className="arr wide">
            <FindBox value={typed} onChange={setTyped} placeholder="An address, a postcode, a name…" label="Search your builds" />
            <Pick
              label="Order"
              value={order}
              onChange={setOrder}
              options={[
                { value: 'new', label: 'Newest first' },
                { value: 'name', label: 'Name, A to Z' },
              ]}
            />
          </div>
        )}
        {index.length > 0 && !shown.length && <p className="small muted">Nothing matches that.</p>}
        <Some rows={shown} every={`${order}:${typed}`}>
          {(some) => (
            <div className="grid cards">
              {some.map((m) => (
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
          )}
        </Some>
        <MyPapers />
        <OnThisDevice look />
      </div>
    </div>
  )
}
