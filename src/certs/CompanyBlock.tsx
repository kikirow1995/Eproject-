// Who the certificate is from: the company's name, address and registration
// number, at the head of every form. They are kept in Settings, so they are typed
// once; an issued certificate keeps them as they were that day.

import { useAccount } from '../account/state'
import { useProject, useStore } from '../model/store'
import type { Settings } from '../model/types'
import { Logo } from '../ui/Company'
import { PartHead } from './EditorBits'
import { str } from './schema'

type Company = Settings['company']

const BOXES: { k: keyof Company; label: string; wide?: boolean; area?: boolean; type?: string; placeholder?: string }[] = [
  { k: 'name', label: 'Company name' },
  { k: 'registration', label: 'Registration number' },
  { k: 'address', label: 'Address', area: true, wide: true },
  { k: 'postcode', label: 'Postcode' },
  { k: 'scheme', label: 'Registered with', placeholder: 'e.g. NICEIC, NAPIT' },
  { k: 'phone', label: 'Phone', type: 'tel' },
  { k: 'email', label: 'Email', type: 'email' },
]

/** Everything a certificate is expected to say about who it is from. */
export const companyDone = (co: Company): boolean => !!(co.name.trim() && co.address.trim() && co.registration.trim())

export function CompanyBlock({ no, co, locked, viewer, open, onOpen }: { no?: number; co: Company; locked: boolean; viewer: boolean; open: boolean; onOpen: () => void }) {
  const set = (k: keyof Company, v: string) => useStore.getState().setSettings((s) => void (s.company[k] = v))
  // a job that belongs to another firm goes out in that firm's name; in a firm with an account, whoever set it up keeps the details.
  // On an example they are only shown, so that nothing that is tried there is at the top of a real one
  const { from, example } = useProject()
  const theirs = from?.company
  const kept = useAccount((x) => !!x.me?.firm && !x.me.firm.owner)
  const shut = locked || !!theirs || kept || !!example
  const head = (
    <PartHead
      no={no}
      title="Company details"
      open={open}
      onOpen={onOpen}
      finished={!locked && companyDone(co)}
      say={[co.name, co.registration && [co.scheme, co.registration].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}
      extra={open && co.logo ? <Logo src={co.logo} name={co.name} /> : undefined}
    />
  )
  if (!open)
    return (
      <section id="sec-company" className="cert-section card cx-folded" data-tour="cert-company">
        {head}
      </section>
    )
  return (
    <section id="sec-company" className="cert-section card" data-tour="cert-company">
      {head}
      {!locked && (
        <p className="small muted cx-edit" style={{ marginBottom: 10 }}>
          {theirs
            ? `This build belongs to ${theirs.name?.trim() || 'another company'}, so the certificate goes out with their details on it, not yours.`
            : kept
              ? 'These print at the top of every certificate. They are kept by whoever set up your company’s account, and are the same for everyone in it.'
              : example
                ? 'These print at the top of every certificate. They are kept in Settings, and on an example they are only shown.'
                : 'These print at the top of every certificate. They are kept in Settings, so you only type them once: a change here is a change for every certificate not issued yet.'}
        </p>
      )}
      {shut ? (
        <dl className="kv">
          {BOXES.map((b) => (
            <div key={b.k} style={{ display: 'contents' }}>
              <dt>{b.label}</dt>
              <dd style={{ whiteSpace: 'pre-line' }}>{str(co[b.k]).trim() || (viewer ? '—' : 'Not given')}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="grid c2">
          {BOXES.map((b) => (
            <div key={b.k} className={`field ${b.wide ? 'span2' : ''}`} data-f={`co-${b.k}`}>
              <label htmlFor={`co-${b.k}`}>{b.label}</label>
              {b.area ? <textarea id={`co-${b.k}`} rows={2} value={co[b.k]} onChange={(e) => set(b.k, e.target.value)} /> : <input id={`co-${b.k}`} type={b.type ?? 'text'} value={co[b.k]} placeholder={b.placeholder} onChange={(e) => set(b.k, e.target.value)} />}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
