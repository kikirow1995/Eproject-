import { Zap } from 'lucide-react'

/** The whole page, while what goes on it is on its way. The same as index.html shows before the app is here, so nothing jumps. */
export function Loading() {
  return (
    <div className="row center" style={{ height: '100%', flexDirection: 'column', gap: 14 }}>
      <div className="brand-mark">
        <Zap size={26} />
      </div>
      <div className="muted" role="status">
        Loading…
      </div>
    </div>
  )
}
