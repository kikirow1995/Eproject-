// What is not on a job yet, said once it has been completed, with the way to put each right. None of it has to be done, then or
// at all: a job is as completed without it.

import { useCp, useMe, useRow } from '../data/store'
import { missing, type Short } from '../model/archive'
import type { ID } from '../model/types'
import { Btn } from '../ui/kit'
import { close, go, open } from '../ui/nav'
import { AttachCerts, CertForm } from './later'

/** What is worth saying there and then. That the time has not been approved, or an invoice not checked, comes with going through the job afterwards. */
const NOW: Short['key'][] = ['certs', 'pdf', 'scenes', 'tasks']
export function NotYet({ job: id, invoice }: { job: ID; /** Whether it has been invoiced is said here, for the creator. */ invoice?: boolean }) {
  const me = useMe()
  const job = useRow('jobs', id)
  const all = useCp((s) => s.all)
  if (!job) return null
  const list = missing(all, job).filter((s) => NOW.includes(s.key) || (s.key === 'invoice' && invoice && me.boss))
  if (!list.length) return null
  const to = (tab: string) => () => (close(), go('job', { id, tab }))
  const ways: Partial<Record<Short['key'], [name: string, act: () => void]>> = {
    certs: ['Add certificate', () => open(me.boss ? <AttachCerts job={id} /> : <CertForm job={id} />)],
    pdf: ['View', to('certs')],
    scenes: ['View', to('job')],
    tasks: ['View', to('job')],
    invoice: ['Add invoice', to('money')],
  }
  return (
    <ul className="cp-offer" style={{ marginBottom: 0 }}>
      {list.map((s) => {
        const way = ways[s.key]
        return (
          <li key={s.key}>
            <span className="cp-grow">{s.words}</span>
            {way && <Btn small onClick={way[1]}>{way[0]}</Btn>}
          </li>
        )
      })}
    </ul>
  )
}
