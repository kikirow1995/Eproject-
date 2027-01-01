// Everybody the company does work for, under the customers with an account of their own: whoever is on a job here, and
// whoever is a customer in the Certiphase part. A press on one opens everything there is for them.

import { ChevronRight, UserRound } from 'lucide-react'
import { useMemo } from 'react'
import { showClient } from '../features/jobs'
import { useAllClients } from '../features/Who'
import type { Client } from '../model/party'
import { inOneLine } from '../model/address'
import { Some } from '../ui/Arrange'

/** The ones with all of these words in them, in order of name. */
export function useYours(q: string): Client[] {
  const all = useAllClients()
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const list = useMemo(() => [...all].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })), [all])
  return list.filter((c) => {
    const text = `${c.name} ${c.phone} ${c.email} ${inOneLine(c.address, c.postcode)}`.toLowerCase()
    return words.every((w) => text.includes(w))
  })
}

export function Yours({ q, found }: { q: string; found: Client[] }) {
  if (!found.length) return null
  return (
    <section className="col gap8" data-tour="yours">
      <div>
        <div className="section-title">Everyone you work for ({found.length})</div>
        <p className="small muted">The clients on your builds here, and your customers in Certiphase. The two are kept the same automatically.</p>
      </div>
      <div className="pick-list">
        <Some rows={found} first={30} every={q}>
          {(rows) =>
            rows.map((c) => {
              const certs = c.jobs.reduce((n, m) => n + (m.certs ?? []).filter((x) => x.status === 'issued' && !x.old).length, 0)
              return (
                <button key={c.name.toLowerCase()} className="who-row" onClick={() => showClient(c.name)} data-client={c.name}>
                  <UserRound size={18} color="var(--muted)" />
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="bold two-lines">{c.name}</span>
                    <span className="tiny muted two-lines">
                      {[c.jobs.length ? `${c.jobs.length} ${c.jobs.length === 1 ? 'build' : 'builds'}` : 'In Certiphase', certs > 0 && `${certs} ${certs === 1 ? 'certificate' : 'certificates'}`, inOneLine(c.address, c.postcode) || c.phone || c.email].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <ChevronRight size={17} color="var(--muted)" />
                </button>
              )
            })
          }
        </Some>
      </div>
    </section>
  )
}
