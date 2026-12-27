// Who the work is for.

import { Archive, ArchiveRestore, Building2, Download, Mail, MapPin, MessageSquare, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { csv } from '../data/csv'
import { del, set, useCp, useFull, useRow, useRows } from '../data/store'
import { bitsOf, isPutAway } from '../model/archive'
import { CLIENT_KIND } from '../model/choices'
import { byNewest, callTo, isDone, isLive, mapTo, matches, oneLine, textTo } from '../model/jobs'
import { balance, pounds, poundsShort } from '../model/money'
import type { Cert, ClientKind, ID } from '../model/types'
import { addDays, today, full } from '../model/when'
import { Btn, Card, Empty, Head, Item, LinkBtn, Live, Pill, Search, sure, useSome } from '../ui/kit'
import { useWidth } from '../ui/brand'
import { JobRow } from '../ui/jobbits'
import { go, open, say, useNav } from '../ui/nav'
import { SeeFile } from '../ui/photos'
import { drawerFor } from './Archive'
import { Figure } from './BossHome'
import { ClientForm, NewJob } from './JobForm'
import { CertForm } from './CertForm'
import { DrawnFor } from './Linked'

export function Clients() {
  const clients = useRows('clients')
  const all = useCp((s) => s.all)
  const [find, setFind] = useState('')
  const [kind, setKind] = useState<ClientKind | 'old'>()
  const jobs = useRows('jobs')
  const [ref, w] = useWidth<HTMLDivElement>()
  const sums = useMemo(() => {
    const out = new Map<string, { jobs: number; live: number; worth: number; last: string }>()
    for (const j of jobs) {
      if (!j.client_id) continue
      const x = out.get(j.client_id) ?? { jobs: 0, live: 0, worth: 0, last: '' }
      x.jobs++
      if (isLive(j)) x.live++
      if (isDone(j)) x.worth += Number(all.money[j.id]?.invoice_pence ?? all.money[j.id]?.quote_pence ?? 0)
      if (j.created_at > x.last) x.last = j.created_at
      out.set(j.client_id, x)
    }
    return out
  }, [jobs, all.money])
  const list = clients.filter((c) => (kind === 'old' ? c.archived : !c.archived && (!kind || c.kind === kind)) && matches(find, c.name, c.contact, c.phone, c.phone2, c.email, c.address, c.postcode)).sort((a, b) => a.name.localeCompare(b.name))
  const [shown, more] = useSome(list, 60)
  const kinds = [...new Set(clients.filter((c) => !c.archived).map((c) => c.kind))]
  const save = () => csv('Clients', ['Name', 'Type', 'Contact', 'Phone', 'Alternative phone', 'Email', 'Address', 'Postcode', 'Jobs', 'Value'], list.map((c) => [c.name, CLIENT_KIND[c.kind], c.contact, c.phone, c.phone2, c.email, c.address.replace(/\n/g, ', '), c.postcode, sums.get(c.id)?.jobs ?? 0, (sums.get(c.id)?.worth ?? 0) / 100]))
  return (
    <div className="cp-page" ref={ref}>
      <Head title="Clients">
        <Btn icon="Export to spreadsheet" onClick={save}><Download size={16} /></Btn>
        <Btn as="lead" onClick={() => open(<ClientForm done={(id) => go('client', { id })} />)}>
          <Plus size={17} />
          New client
        </Btn>
      </Head>
      <div className="cp-row wrap">
        <div style={{ flex: '1 1 240px', maxWidth: 460 }}><Search value={find} set={setFind} placeholder="Search by name, address, phone or email" /></div>
        <div style={{ flex: '0 1 180px' }}>
          <select className="cp-input" aria-label="Client type" value={kind ?? ''} onChange={(e) => setKind((e.target.value || undefined) as ClientKind | 'old' | undefined)}>
            <option value="">All client types</option>
            {kinds.map((k) => <option key={k} value={k}>{CLIENT_KIND[k]}</option>)}
            {clients.some((c) => c.archived) && <option value="old">Archived</option>}
          </select>
        </div>
      </div>
      <Card className="none">
        {list.length ? (
          <>
            {w > 760 ? (
              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead><tr><th>Client</th><th>Type</th><th>Address</th><th>Phone</th><th className="n">Open jobs</th><th className="n">Total jobs</th><th className="n">Total value</th></tr></thead>
                  <tbody>
                    {shown.map((c) => {
                      const x = sums.get(c.id)
                      return (
                        <tr key={c.id} className="press" onClick={() => go('client', { id: c.id })}>
                          <th className="cut"><button type="button" onClick={(e) => (e.stopPropagation(), go('client', { id: c.id }))}>{c.name}</button>{c.contact && <span className="cp-2 cp-sm cp-plain">{c.contact}</span>}</th>
                          <td className="cp-2">{CLIENT_KIND[c.kind]}</td>
                          <td className="cut"><span>{oneLine(c)}</span></td>
                          <td onClick={(e) => e.stopPropagation()}>{c.phone && <a className="cp-link cp-num" href={callTo(c.phone)}>{c.phone}</a>}</td>
                          <td className="n">{x?.live || '–'}</td>
                          <td className="n">{x?.jobs ?? 0}</td>
                          <td className="n">{x?.worth ? pounds(x.worth) : '–'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="cp-list">
                {shown.map((c) => {
                  const x = sums.get(c.id)
                  return (
                    <Item key={c.id} press={() => go('client', { id: c.id })}>
                      <span className="cp-grow">
                        <span className="cp-b cp-cut" style={{ display: 'block' }}>{c.name}</span>
                        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>{[c.contact, oneLine(c)].filter(Boolean).join(' · ') || CLIENT_KIND[c.kind]}</span>
                      </span>
                      <span style={{ textAlign: 'right' }}>
                        <span className="cp-num" style={{ display: 'block' }}>{x?.worth ? poundsShort(x.worth) : ''}</span>
                        <span className="cp-3 cp-sm">{x?.live ? `${x.live} open` : `${x?.jobs ?? 0} ${x?.jobs === 1 ? 'job' : 'jobs'}`}</span>
                      </span>
                    </Item>
                  )
                })}
              </div>
            )}
            {more}
          </>
        ) : (
          <Empty icon={<Building2 />} title={find ? 'No clients found' : 'No clients'}>{!find && 'Add a client here or when creating a job.'}</Empty>
        )}
      </Card>
    </div>
  )
}

export function ClientPage() {
  const at = useNav((s) => s.at)
  const c = useRow('clients', at.id)
  const all = useCp((s) => s.all)
  const jobs = useRows('jobs')
  const certs = useRows('certs')
  if (!c) return <div className="cp-page"><Empty title="Client not found" more={<Btn onClick={() => go('clients')}>Clients</Btn>} /></div>
  const theirs = jobs.filter((j) => j.client_id === c.id).sort(byNewest)
  const live = theirs.filter(isLive)
  const past = theirs.filter((j) => !isLive(j))
  const worth = theirs.filter(isDone).reduce((n, j) => n + Number(all.money[j.id]?.invoice_pence ?? all.money[j.id]?.quote_pence ?? 0), 0)
  const owed = theirs.reduce((n, j) => n + balance(all.money[j.id], bitsOf(all).payments.get(j.id) ?? []), 0)
  const mine = new Set(theirs.map((j) => j.id))
  const papers = certs.filter((x) => x.client_id === c.id || mine.has(x.job_id ?? '')).sort((a, b) => ((a.issued_on ?? '') < (b.issued_on ?? '') ? 1 : -1))
  const filed = theirs.filter(isPutAway).length
  const keep = theirs.length + papers.length > 0
  return (
    <div className="cp-page">
      <Head always title={c.name} under={[CLIENT_KIND[c.kind], c.contact && `contact: ${c.contact}`].filter(Boolean).join(', ')}>
        <Btn onClick={() => open(<ClientForm was={c} />)}><Pencil size={16} />Edit</Btn>
        {filed > 0 && <Btn onClick={() => go('archive', drawerFor('client', c.id))}><Archive size={16} />Archive <span className="cp-3 cp-num">{filed}</span></Btn>}
        <Btn as="lead" onClick={() => open(<NewJob client={c.id} />)}><Plus size={17} />New job</Btn>
      </Head>
      <div className="cp-cols">
        <div className="cp-col">
          <div className="cp-kpis three">
            <Figure name="Jobs" value={theirs.length} than={live.length ? `${live.length} open` : 'None open'} />
            <Figure name="Total value" value={poundsShort(worth)} than={theirs.length ? `Client since ${theirs.at(-1)!.created_at.slice(0, 4)}` : undefined} />
            <Figure name="Outstanding" value={poundsShort(owed)} than={owed ? 'Awaiting payment' : 'No unpaid invoices'} />
          </div>
          {live.length > 0 && <Card className="none" title="Open jobs"><div className="cp-list">{live.map((j) => <JobRow key={j.id} job={j} theirs />)}</div></Card>}
          <Card className="none" title="Job history">
            {past.length ? <div className="cp-list">{past.map((j) => <JobRow key={j.id} job={j} theirs more={<span className="cp-b cp-num">{all.money[j.id]?.quote_pence ? pounds(all.money[j.id].quote_pence) : ''}</span>} />)}</div> : <Empty title="No completed jobs" />}
          </Card>
          <DrawnFor client={c} jobs={theirs} />
        </div>
        <div className="cp-col">
          <Card title="Contact details">
            <div className="cp-col">
              <dl className="cp-dl">
                {c.phone && (<><dt>Phone</dt><dd>{c.phone}</dd></>)}
                {c.phone2 && (<><dt>Alternative phone</dt><dd>{c.phone2}</dd></>)}
                {c.email && (<><dt>Email</dt><dd>{c.email}</dd></>)}
                {oneLine(c) && (<><dt>Address</dt><dd className="cp-words">{[c.address, c.postcode].filter(Boolean).join('\n')}</dd></>)}
              </dl>
              <div className="cp-btns">
                {c.phone && <LinkBtn small href={callTo(c.phone)}><Phone size={16} />Call</LinkBtn>}
                {c.phone && <LinkBtn small href={textTo(c.phone)}><MessageSquare size={16} />Text</LinkBtn>}
                {c.email && <LinkBtn small href={`mailto:${c.email}`}><Mail size={16} />Email</LinkBtn>}
                {oneLine(c) && <LinkBtn small href={mapTo(c)} target="_blank" rel="noreferrer"><MapPin size={16} />Map</LinkBtn>}
              </div>
            </div>
          </Card>
          <Card title="Client notes"><Live area value={c.notes} save={(notes) => set('clients', c.id, { notes })} placeholder="Access, billing arrangements and other information" aria-label="Client notes" /></Card>
          <Papers client={c.id} list={papers} />
          <div className="cp-btns">
            <Btn onClick={() => (set('clients', c.id, { archived: !c.archived }), say(c.archived ? 'Client restored' : 'Client archived. Job records are kept.', c.archived ? undefined : { name: 'Undo', act: () => set('clients', c.id, { archived: false }) }))}>
              {c.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
              {c.archived ? 'Restore client' : 'Archive client'}
            </Btn>
            {!keep && <Btn as="bad" onClick={() => sure({ title: `Delete ${c.name}?`, children: 'This client has no jobs or certificates. Their contact details will be permanently deleted.', yes: 'Delete client', as: 'stop', act: () => (go('clients'), del('clients', c.id), say(`${c.name} deleted`)) })}><Trash2 size={16} />Delete client</Btn>}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Every certificate in their name: on their jobs, and on file for them with no job of its own. */
function Papers({ client, list }: { client: ID; list: Cert[] }) {
  const jobs = useCp((s) => s.all.jobs)
  const full_ = useFull()
  const [shown, more] = useSome(list, 6)
  if (!list.length && !full_) return null
  return (
    <Card className="none" title="Certificates" more={full_ && <Btn small onClick={() => open(<CertForm client={client} />)}><Plus size={16} />Add</Btn>}>
      {list.length ? (
        <div className="cp-list">
          {shown.map((x) => (
            <Item key={x.id} press={() => open(<CertForm was={x} />)} act={<SeeFile id={x.file_id} name={`certificate ${x.number}`} />}>
              <span className="cp-grow">
                <span className="cp-b cp-cut" style={{ display: 'block' }}>{x.kind}</span>
                <span className="cp-2 cp-sm">{[x.number, x.issued_on && full(x.issued_on), jobs[x.job_id ?? '']?.number].filter(Boolean).join(' · ')}</span>
              </span>
              {x.superseded ? <Pill>Superseded</Pill> : x.next_on && <Pill look={x.next_on < today() ? 'bad' : x.next_on < addDays(today(), 60) ? 'warn' : undefined}>{x.next_on < today() ? 'Overdue' : `Due ${full(x.next_on)}`}</Pill>}
            </Item>
          ))}
        </div>
      ) : <Empty title="No certificates">Certificates on this client’s jobs, and any in their name, are listed here.</Empty>}
      {more}
    </Card>
  )
}
