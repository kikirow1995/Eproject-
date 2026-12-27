import { RotateCw, X } from 'lucide-react'
import { useState } from 'react'
import { loadNewer, useNewer } from '../platform/newer'

/** Says so when there is a newer version of the app, on the pages where nothing is being worked on, and all over the Certiphase part. */
export function NewerLine() {
  const { ready, loading } = useNewer()
  const [not, setNot] = useState(false)
  if (!ready || not) return null
  return (
    <div className="ro-bar newer" role="status">
      <RotateCw size={15} />
      <span className="grow">There is a newer version of the app.</span>
      <button className="btn sm" disabled={loading} onClick={() => void loadNewer()}>
        {loading ? 'One moment…' : 'Load it'}
      </button>
      <button className="icon-btn sm" onClick={() => setNot(true)} aria-label="Not now" title="Not now: it loads by itself the next time you open the app">
        <X size={15} />
      </button>
    </div>
  )
}
