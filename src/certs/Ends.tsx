// What stands at the two ends of a certificate being written: at the top, that there is a newer version of its form; at the
// end, its photos, and what has been filled in in parts that are not on it as it stands.

import { Images, RefreshCw } from 'lucide-react'
import { useMemo } from 'react'
import { PhotosOn } from '../features/Photos'
import { useProject } from '../model/store'
import type { Certificate } from '../model/types'
import { onNewLayout } from './actions'
import './certs.css'
import './editor.css'
import { photosWith } from './life'
import { moves, movesSay } from './newest'
import { offTogether, partsOff } from './parts'
import type { FormDef } from './schema'

/** Said on a draft that was started before its form was laid out anew. Nothing is moved until it is asked for, and it can be undone. */
export function NewerForm({ cert }: { cert: Certificate }) {
  const to = useMemo(() => moves(cert), [cert])
  if (!to) return null
  return (
    <div className="cx-banner">
      <RefreshCw size={17} />
      <b className="cx-grow">There is a newer version of this form</b>
      <button type="button" className="btn sm" onClick={() => onNewLayout(cert)}>
        Use it
      </button>
      <span className="cx-under tiny muted">{movesSay(to)}</span>
    </div>
  )
}

/** What is kept and not printed, as the part it is in is not on the certificate as it stands: which part, how much of it, and what brings it back. */
export function PartsOff({ cert, form, onBox }: { cert: Certificate; form: FormDef; onBox: (section: string, field: string) => void }) {
  const off = partsOff(form, cert)
  if (!off.length) return null
  return (
    <div className="cx-off small" role="note">
      <span className="muted">Filled in, but not on this certificate as it stands, so not printed:</span>
      {offTogether(off).map((of) => {
        const [{ says, section, field }] = of
        const back = `${says} to bring ${of.length === 1 ? 'it' : 'them'} back`
        return (
          <div key={of[0].id}>
            {of.map((x) => (
              <div key={x.id}>
                <b>{x.title}</b> · {x.has.replace(' ', '\u00a0')}
              </div>
            ))}
            {says &&
              (section && field ? (
                <button type="button" className="cx-word-btn" onClick={() => onBox(section, field)}>
                  {back}
                </button>
              ) : (
                <span className="muted">{back}</span>
              ))}
          </div>
        )
      })}
    </div>
  )
}

/** The photos of a certificate that is being written, and how many went out with one that has been issued. */
export function CertPhotos({ no, cert, closed }: { no?: number; cert: Certificate; closed: boolean }) {
  const p = useProject()
  const issued = cert.status === 'issued'
  const list = photosWith(p, cert)
  const from = list.find((x) => x.on.t === 'obs')?.on
  const n = issued ? (cert.photos ?? []).length : list.length
  if (closed && !n) return null
  const kept = list.filter((x) => x.private).length
  if (issued)
    return (
      <section id="sec-photos" className="cert-section card row small" style={{ gap: 9 }}>
        <Images size={17} />
        <span>
          {n} photo{n === 1 ? ' is' : 's are'} at the end of the PDF.
        </span>
      </section>
    )
  return (
    <section id="sec-photos" className="cert-section card">
      <h2 className="cx-heading">
        {no !== undefined && <span className="cx-no">{no}</span>}
        Photos{n ? ` (${n})` : ''}
      </h2>
      {from && (
        <>
          <p className="small muted" style={{ margin: '0 0 6px' }}>
            Taken of it already:
          </p>
          <div style={{ marginBottom: 8 }}>
            <PhotosOn on={from} title={false} add={false} />
          </div>
        </>
      )}
      <PhotosOn on={{ t: 'cert', id: cert.id }} title={false} />
      <p className="tiny faint" style={{ margin: '8px 0 0' }}>
        They go at the end of the PDF{kept ? `, but for ${kept === n && n > 1 ? 'these, which are' : kept === 1 ? 'the one' : `the ${kept}`} kept out of the client’s copy` : ''}.
      </p>
    </section>
  )
}
