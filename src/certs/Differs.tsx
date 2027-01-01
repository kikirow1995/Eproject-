// Where the job says something else than a certificate: one quiet line at the foot of the part it is in, with a way to
// settle it either way. Put away, it is not said again.

import { X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { differs, leaveApart, putOnJob, takeFromJob, type Differs } from './both'
import './certs.css'
import { said } from './said'

/** What is different, once whoever is typing has stopped for a moment. One that has been settled goes at once. */
export function useDiffers(p: Project, cert: Certificate, on: boolean): Differs[] {
  const now = useMemo(() => (on ? differs(p, cert) : []), [p, cert, on])
  const [seen, setSeen] = useState(now)
  useEffect(() => {
    const t = window.setTimeout(() => setSeen(now), 900)
    return () => window.clearTimeout(t)
  }, [now])
  return now.filter((x) => seen.some((y) => y.id === x.id))
}

/** How many other certificates being written changed along with something done here. */
function followed(was: Project, id: string): number {
  const now = useStore.getState().project
  return now ? now.certificates.filter((c) => c.id !== id && was.certificates.some((x) => x.id === c.id && x.data !== c.data)).length : 0
}

export function DiffersLine({ cert, list }: { cert: Certificate; list: readonly Differs[] }) {
  const [all, setAll] = useState(false)
  if (!list.length) return null
  const ids = list.map((x) => x.id)
  const shown = all || list.length < 5 ? list : list.slice(0, 3)
  const change = (fn: (d: Project, c: Certificate) => void, text: (others: number) => string) => {
    const { mutate, project } = useStore.getState()
    mutate((d) => {
      const c = d.certificates.find((x) => x.id === cert.id)
      if (!c || c.status === 'issued') return
      fn(d, c)
      c.updated = new Date().toISOString()
    })
    said(text(project ? followed(project, cert.id) : 0))
  }
  return (
    <div className="cx-differs cx-edit" role="note">
      <span className="cx-grow">
        The build says:{' '}
        {shown.map((x, i) => (
          <span key={x.id}>
            {i > 0 && ', '}
            {x.label} <b>{x.text}</b>
          </span>
        ))}
        {shown.length < list.length && (
          <>
            {' '}
            <button type="button" className="cx-word-btn" onClick={() => setAll(true)}>
              and {list.length - shown.length} more
            </button>
          </>
        )}
      </span>
      <span className="row wrap" style={{ gap: 6 }}>
        <button type="button" className="btn sm" onClick={() => change((d, c) => void putOnJob(d, c, ids), (n) => (n ? `Put on the build, and on ${n === 1 ? 'the other certificate' : `${n} other certificates`} being written` : 'Put on the build'))}>
          Put {list.length === 1 ? 'this' : 'these'} on the build
        </button>
        <button type="button" className="btn sm" onClick={() => change((d, c) => takeFromJob(d, c, ids), () => 'Taken from the build')}>
          Use the build’s
        </button>
        <button type="button" className="icon-btn sm" aria-label="Leave it like this, and do not say so again" title="Leave it like this" onClick={() => change((_, c) => leaveApart(c, ids), () => 'Left as it is')}>
          <X size={15} />
        </button>
      </span>
    </div>
  )
}
