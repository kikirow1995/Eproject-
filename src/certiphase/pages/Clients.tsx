// Who the work is for.

import { Archive, ArchiveRestore, Building2, Download, FileText, MapPin, MessageSquare, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { takeOut } from '../data/acts'
import { csv } from '../data/csv'
import { add, change, set, useCp, useFull, useLatest, useRow, useRows } from '../data/store'
import { bitsOf, isPutAway } from '../model/archive'
import { worthOf } from '../model/charge'
import { CLIENT_KIND } from '../model/choices'
import { byNewest, callTo, inOneLine, inOneList, isDone, isLive, mapTo, matches, oneLine } from '../model/jobs'
import { balance, pounds, poundsShort } from '../model/money'
import type { Cert, Client, ClientKind, ID, Job } from '../model/types'
import { addDays, today, full } from '../model/when'
import { Btn, Card, Empty, Head, Item, LinkBtn, Live, Pill, Search, sure, useSome } from '../ui/kit'
import { useWidth } from '../ui/brand'
import { Dotted, JobRow } from '../ui/jobbits'
import { go, open, say, useNav } from '../ui/nav'
import { SeeFile } from '../ui/photos'
import { drawerFor } from './Archive'
import { Figure } from './BossHome'
import { ClientForm, NewJob } from './JobForm'
import { CertForm } from './CertForm'
import { DocsFor, MessageSheet, NewDocument } from './later'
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
      if (isDone(j)) x.worth += worthOf(all, j.id) ?? 0
      if (j.created_at > x.last) x.last = j.created_at
      out.set(j.client_id, x)
    }
    return out
  }, [jobs, all])
  const hit = (c: Client) => matches(find, c.name, c.contact, c.phone, c.phone2, c.email, c.address, c.postcode)
  const list = clients.filter((c) => (kind === 'old' ? c.archived : !c.archived && (!kind || c.kind === kind)) && hit(c)).sort((a, b) => a.name.localeCompare(b.name))
  // somebody looked for by name is not told that there is no such client, where they are among the archived ones
  const old = find && kind !== 'old' && !list.length ? clients.filter((c) => c.archived && hit(c)).length : 0
  const [shown, more] = useSome(list, 60)
  const kinds = [...new Set(clients.filter((c) => !c.archived).map((c) => c.kind))]
  const save = () => csv('Clients', ['Name', 'Type', 'Contact', 'Phone', 'Other phone', 'Email', 'Address', 'Postcode', 'Jobs', 'Value'], list.map((c) => [c.name, CLIENT_KIND[c.kind], c.contact, c.phone, c.phone2, c.email, c.address.replace(/\n/g, ', '), c.postcode, sums.get(c.id)?.jobs ?? 0, (sums.get(c.id)?.worth ?? 0) / 100]))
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
        <div style={{ flex: '1 1 190px', maxWidth: 460 }}><Search value={find} set={setFind} placeholder={w > 600 ? 'Search by name, address, phone or email' : 'Search clients'} /></div>
        <div style={{ flex: '1 1 150px', maxWidth: 180 }}>
          <select className="cp-input" aria-label="Client type" value={kind ?? ''} onChange={(e) => setKind((e.target.value || undefined) as ClientKind | 'old' | undefined)}>
            <option value="">All types</option>
            {kinds.map((k) => <option key={k} value={k}>{CLIENT_KIND[k]}</option>)}
            {clients.some((c) => c.archived) && <option value="old">Archived</option>}
          </select>
        </div>
      </div>
      <Card className="none">
        {list.length ? (
          <>
            {w > 860 ? (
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
                          <td className="cut"><span className="cp-cut2">{inOneLine(c)}</span></td>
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
                        <span className="cp-b cp-cut2">{c.name}</span>
                        <span className="cp-2 cp-sm cp-cut2">{[c.contact, inOneLine(c)].filter(Boolean).join(' · ') || CLIENT_KIND[c.kind]}</span>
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
          <Empty icon={<Building2 />} title={find ? 'No clients found' : 'No clients'} more={old > 0 && <Btn onClick={() => setKind('old')}>Show {old === 1 ? 'archived client' : `${old} archived clients`}</Btn>}>
            {old ? `${old === 1 ? 'One archived client matches' : `${old} archived clients match`} this search.` : !find && 'Add a client here or when creating a job.'}
          </Empty>
        )}
      </Card>
    </div>
  )
}

export function ClientPage() {
  const at = useNav((s) => s.at)
  const c = useRow('clients', at.id)
  const own = useRow('client_notes', at.id)
  const latest = useLatest()
  const all = useCp((s) => s.all)
  const jobs = useRows('jobs')
  const certs = useRows('certs')
  if (!c) return <div className="cp-page"><Empty title="Client not found" more={<Btn onClick={() => go('clients')}>Clients</Btn>} /></div>
  const theirs = jobs.filter((j) => j.client_id === c.id).sort(byNewest)
  const live = theirs.filter(isLive).sort(inOneList)
  const past = theirs.filter((j) => !isLive(j)).sort(inOneList)
  const said = !!(c.phone || c.phone2 || c.email || oneLine(c))
  const worth = theirs.filter(isDone).reduce((n, j) => n + (worthOf(all, j.id) ?? 0), 0)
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
        <Btn onClick={() => open(<NewDocument client={c.id} />)}><FileText size={16} /><span className="cp-wide-only">New document</span><span className="cp-phone-only">Document</span></Btn>
        <Btn as="lead" onClick={() => open(<NewJob client={c.id} />)}><Plus size={17} />New job</Btn>
      </Head>
      <div className="cp-cols">
        <div className="cp-col">
          <div className="cp-kpis three">
            <Figure name="Jobs" value={theirs.length} than={live.length ? `${live.length} open` : 'None open'} />
            <Figure name="Total value" value={poundsShort(worth)} than={theirs.length ? `Client since ${theirs.at(-1)!.created_at.slice(0, 4)}` : undefined} />
            <Figure name="Outstanding" value={pounds(owed)} than={owed ? 'Invoiced and not yet paid' : 'No unpaid invoices'} />
          </div>
          {live.length > 0 && <Card className="none" title="Open jobs"><Rows list={live} /></Card>}
          <Card className="none" title="Job history">
            {past.length ? <Rows list={past} end={(j) => <span className="cp-b cp-num">{worthOf(all, j.id) ? pounds(worthOf(all, j.id)) : ''}</span>} /> : <Empty title="No completed jobs" />}
          </Card>
          <DocsFor client={c.id} />
          <DrawnFor client={c} jobs={theirs} />
        </div>
        <div className="cp-col">
          <Card title="Contact details">
            <div className="cp-col">
              {!said && <p className="cp-2">No contact details recorded. <button type="button" className="cp-link" onClick={() => open(<ClientForm was={c} />)}>Add contact details</button></p>}
              <dl className="cp-dl">
                {c.phone && (<><dt>Phone</dt><dd>{c.phone}</dd></>)}
                {c.phone2 && (<><dt>Other phone</dt><dd>{c.phone2}</dd></>)}
                {c.email && (<><dt>Email</dt><dd>{c.email}</dd></>)}
                {oneLine(c) && (<><dt>Address</dt><dd className="cp-words">{[c.address, c.postcode].filter(Boolean).join('\n')}</dd></>)}
              </dl>
              <div className="cp-btns">
                {c.phone && <LinkBtn small href={callTo(c.phone)}><Phone size={16} />Call</LinkBtn>}
                {(c.phone || c.phone2 || c.email) && <Btn small onClick={() => open(<MessageSheet client={c.id} />)}><MessageSquare size={16} />Message</Btn>}
                {oneLine(c) && <LinkBtn small href={mapTo(c)} target="_blank" rel="noreferrer"><MapPin size={16} />Map</LinkBtn>}
              </div>
            </div>
          </Card>
          <Card title="Client notes">
            <Live area value={c.notes} save={(notes) => set('clients', c.id, { notes })} placeholder="Access, parking and anything else that helps on site" aria-label="Client notes" />
            <p className="cp-hint" style={{ marginTop: 8 }}>Shown to everyone on this client’s jobs.</p>
          </Card>
          {latest && (
            <Card title="Private notes">
              <Live area value={own?.notes ?? ''} save={(notes) => (own ? set('client_notes', c.id, { notes }) : add('client_notes', { id: c.id, notes }))} placeholder="How they pay, and anything else that is not for employees" aria-label="Private notes" />
              <p className="cp-hint" style={{ marginTop: 8 }}>Only you can see these.</p>
            </Card>
          )}
          <Papers client={c.id} list={papers} />
          <div className="cp-btns">
            <Btn onClick={() => say(c.archived ? 'Client restored' : 'Client archived. Job records are kept.', { name: 'Undo', act: change('clients', c.id, { archived: !c.archived }) })}>
              {c.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
              {c.archived ? 'Restore client' : 'Archive client'}
            </Btn>
            {!keep && <Btn as="bad" onClick={() => sure({ title: `Delete ${c.name}?`, children: 'This client has no jobs or certificates. Their contact details will be deleted.', yes: 'Delete client', as: 'stop', act: () => (go('clients'), say(`${c.name} deleted`, { name: 'Undo', act: takeOut('clients', c) })) })}><Trash2 size={16} />Delete client</Btn>}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Their jobs, so many of them at a time: a letting agent has hundreds. */
function Rows({ list, end }: { list: Job[]; end?: (j: Job) => ReactNode }) {
  const [shown, more] = useSome(list, 12)
  return (
    <>
      <div className="cp-list">{shown.map((j) => <JobRow key={j.id} job={j} theirs more={end?.(j)} />)}</div>
      {more}
    </>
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
                <span className="cp-b cp-cut2">{x.kind}</span>
                <span className="cp-2 cp-sm"><Dotted of={[x.number, x.issued_on && full(x.issued_on), jobs[x.job_id ?? '']?.number]} /></span>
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
