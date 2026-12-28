// Every certificate there has been, and the ones that are due again: those are work waiting to be asked for.

import { Download, FileBadge, FileCheck2, Phone, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { csv } from '../data/csv'
import { theHost, useCp, useMe, useRows } from '../data/store'
import { byNewest, callTo, clientOf, matches, oneLine, placeOf, town } from '../model/jobs'
import { heldAs, ownName, ownTwin } from '../model/own'
import type { Cert } from '../model/types'
import { addDays, full, today } from '../model/when'
import { Btn, Card, Empty, Head, Item, LinkBtn, Note, Pill, Search, Seg, useAsked, useSome } from '../ui/kit'
import { useWidth } from '../ui/brand'
import { go, oops, open, say, turn, useNav } from '../ui/nav'
import { SeeFile } from '../ui/photos'
import { CertForm } from './CertForm'
import { NewJob } from './JobForm'

const shortKind = (k: string) => /\(([^)]+)\)/.exec(k)?.[1] ?? k
const Outcome = ({ of }: { of: NonNullable<Cert['outcome']> }) => <Pill look={of === 'satisfactory' ? 'good' : 'bad'}>{of === 'satisfactory' ? 'Satisfactory' : 'Unsatisfactory'}</Pill>
/** When the next one is due, coloured once it is near. */
const Due = ({ on, plain }: { on: string; plain?: boolean }) => {
  const look = on < today() ? 'bad' : on <= addDays(today(), 60) ? 'warn' : undefined
  return plain && !look ? <span className="cp-num">{full(on)}</span> : <Pill look={look}>{on < today() ? `Overdue: ${full(on)}` : full(on)}</Pill>
}
export function Certs() {
  const me = useMe()
  const at = useNav((s) => s.at)
  const { jobs, clients, files } = useCp((s) => s.all)
  const certs = useRows('certs')
  const [find, setFind] = useState('')
  const [kind, setKind] = useState('')
  const due = at.tab === 'due'
  const [ref, w] = useWidth<HTMLDivElement>()
  const wide = w > 760
  // the last one of its kind at that place is the one that counts for when it is due again
  const latest = useMemo(() => {
    const by = new Map<string, Cert>()
    for (const c of certs) {
      if (!c.next_on || c.superseded) continue
      const j = jobs[c.job_id ?? '']
      const key = `${c.kind}|${c.client_id ?? j?.client_id}|${j?.address || j?.site || ''}`
      const had = by.get(key)
      if (!had || (had.issued_on ?? '') < (c.issued_on ?? '')) by.set(key, c)
    }
    return [...by.values()].sort((a, b) => (a.next_on! < b.next_on! ? -1 : 1))
  }, [certs, jobs])
  const soon = latest.filter((c) => c.next_on! <= addDays(today(), 90)).length
  const kinds = [...new Set(certs.map((c) => c.kind))].filter(Boolean)
  /** The job it is on, who it is for, and where. */
  const about = (c: Cert) => {
    const j = jobs[c.job_id ?? '']
    const x = j ? clientOf(j, clients) : clients[c.client_id ?? '']
    return { j, x, p: j ? placeOf(j, x) : x }
  }
  const list = (due ? latest : [...certs].sort((a, b) => ((a.issued_on ?? '') < (b.issued_on ?? '') ? 1 : (a.issued_on ?? '') > (b.issued_on ?? '') ? -1 : byNewest(a, b)))).filter((c) => {
    const { j, x } = about(c)
    return (!kind || c.kind === kind) && matches(find, c.kind, c.number, j?.number, j?.title, j?.address, j?.postcode, j?.site, x?.name, x?.address, x?.postcode)
  })
  /** Turned from a PDF into one of the company's own. */
  const mine = (c: Cert) => me.boss && !!ownName(files[c.file_id ?? '']?.path ?? '')
  const [shown, more] = useSome(list, 60)
  const renew = (c: Cert) => {
    const { j, x } = about(c)
    return <Btn small onClick={(e) => (e.stopPropagation(), open(<NewJob client={x?.id} like={{ title: `${shortKind(c.kind) === 'EICR' ? 'EICR' : c.kind} renewal`, kind: 'Inspection and test', site: j?.site, address: j?.address, postcode: j?.postcode, contact: j?.contact, contact_phone: j?.contact_phone, access: j?.access, due_on: c.next_on }} />))}>Create job</Btn>
  }
  const save = () => csv(due ? 'Certificates due for renewal' : 'Certificates', ['Type', 'Number', 'Outcome', 'Issued', 'Next due', 'Job', 'Client', 'Phone', 'Address'], list.map((c) => {
    const { j, x, p } = about(c)
    return [c.kind, c.number, c.outcome && c.outcome[0].toUpperCase() + c.outcome.slice(1), c.issued_on, c.next_on, j?.number, x?.name, x?.phone, p ? oneLine(p) : '']
  }))
  return (
    <div className="cp-page" ref={ref}>
      <Head title="Certificates">
        {me.boss && <Btn icon="Export to spreadsheet" onClick={save}><Download size={16} /></Btn>}
        <Btn as="lead" onClick={() => open(<CertForm />)}><Plus size={17} />Add certificate</Btn>
      </Head>
      {me.boss && <Seg full label="Certificates shown" value={due ? 'due' : 'all'} set={(t) => turn({ tab: t })} options={[['all', 'All certificates'], ['due', <>Next due {soon > 0 && <span className="cp-count">{soon}</span>}</>]]} />}
      <div className="cp-row wrap">
        <div style={{ flex: '1 1 240px', maxWidth: 460 }}><Search value={find} set={setFind} placeholder="Search by certificate number, client, address or postcode" /></div>
        {kinds.length > 1 && (
          <div style={{ flex: '0 1 220px' }}>
            <select className="cp-input" aria-label="Certificate type" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">All certificate types</option>
              {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </div>
        )}
      </div>
      {me.boss && !due && <Convert certs={certs} />}
      <Card className="none">
        {list.length ? (
          <>
            {wide ? (
              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead><tr><th>Certificate no.</th><th>Type</th><th>Client</th><th>Job</th>{due ? <th>Next due</th> : <><th>Issued</th><th>Next due</th><th>Outcome</th></>}<th /></tr></thead>
                  <tbody>
                    {shown.map((c) => {
                      const { j, x, p } = about(c)
                      return (
                        <tr key={c.id} className="press" onClick={() => open(<CertForm was={c} />)}>
                          <th><button type="button" className="cp-num" onClick={(e) => (e.stopPropagation(), open(<CertForm was={c} />))}>{c.number || 'No number'}</button></th>
                          <td className="cut"><span title={c.kind}>{shortKind(c.kind)}</span>{mine(c) && <span className="cp-2 cp-sm">Converted</span>}</td>
                          <td className="cut"><span>{x?.name}</span>{p && <span className="cp-2 cp-sm">{town(p)}</span>}</td>
                          <td onClick={(e) => e.stopPropagation()}>{j && <button type="button" className="cp-link cp-num" onClick={() => go('job', { id: j.id })}>{j.number}</button>}</td>
                          {!due && <td className="cp-num">{c.issued_on ? full(c.issued_on) : '–'}</td>}
                          <td>{c.next_on ? <Due on={c.next_on} plain={!due} /> : '–'}</td>
                          {!due && <td>{c.superseded ? <Pill>Superseded</Pill> : c.outcome ? <Outcome of={c.outcome} /> : '–'}</td>}
                          <td className="n" onClick={(e) => e.stopPropagation()}><span className="cp-row tight" style={{ justifyContent: 'flex-end' }}><SeeFile id={c.file_id} name={`certificate ${c.number}`} />{due && x?.phone && <LinkBtn small icon={`Call ${x.name}`} href={callTo(x.phone)}><Phone size={16} /></LinkBtn>}{due && renew(c)}</span></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="cp-list">
                {shown.map((c) => {
                  const { x, p } = about(c)
                  return (
                    <Item key={c.id} press={() => open(<CertForm was={c} />)} act={due ? renew(c) : <SeeFile id={c.file_id} name={`certificate ${c.number}`} />}>
                      <span className="cp-grow">
                        <span className="cp-b cp-cut" style={{ display: 'block' }}>{[shortKind(c.kind), x?.name].filter(Boolean).join(', ')}</span>
                        <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>{[c.number, p && town(p), !due && c.issued_on && full(c.issued_on)].filter(Boolean).join(' · ')}</span>
                        {!due && mine(c) && <span className="cp-2 cp-sm" style={{ display: 'block' }}>Converted</span>}
                        {due && <span className="cp-row tight" style={{ marginTop: 6 }}><Due on={c.next_on!} /></span>}
                        {!due && (c.superseded || c.outcome === 'unsatisfactory') && <span className="cp-row tight" style={{ marginTop: 6 }}>{c.superseded ? <Pill>Superseded</Pill> : <Outcome of="unsatisfactory" />}</span>}
                      </span>
                    </Item>
                  )
                })}
              </div>
            )}
            {more}
          </>
        ) : (
          <Empty icon={<FileBadge />} title={find || kind ? 'No certificates found' : due ? 'No renewals due' : 'No certificates'}>{due ? 'Certificates with a next due date will be listed here so you can contact the client.' : !find && (me.boss ? 'Certificates on your jobs, and any you have uploaded from elsewhere, will be listed here.' : 'Certificates added to jobs will be listed here.')}</Empty>
        )}
      </Card>
      {!me.boss && certs.length > 0 && <p className="cp-3 cp-sm">Certificates from jobs you have been assigned to. <button type="button" className="cp-link" onClick={() => go('jobs', { tab: 'done' })}>View completed jobs</button></p>}
    </div>
  )
}

/** The ones that are only a PDF, and could be the company's own: all of them in one go. */
function Convert({ certs }: { certs: Cert[] }) {
  const own = theHost().eproject?.own
  const links = useRows('links')
  const files = useCp((s) => s.all.files)
  const held = certs.flatMap((c) => (c.superseded || ownTwin(c, certs, files) ? [] : heldAs(c, files[c.file_id ?? ''], links) ?? []))
  const { got, again } = useAsked(async (): Promise<string[]> => (own ? own.waiting(held) : []), [certs, links, files])
  const [at, setAt] = useState('')
  /** The ones that were not, and what was in the way. */
  const [not, setNot] = useState<{ id: string; why: string }[]>([])
  const list = held.filter((h) => got?.includes(h.id))
  if (!own || (!list.length && !at && !not.length)) return null
  const all = async () => {
    setNot([])
    let done = 0
    const left: typeof not = []
    for (const [i, h] of list.entries()) {
      setAt(`${i + 1} of ${list.length}`)
      const why = await own.turn(h).catch((e: Error) => e.message || 'Something went wrong.')
      if (why) left.push({ id: h.id, why })
      else done++
    }
    if (done) say(`${done} converted to your own ${done === 1 ? 'certificate' : 'certificates'}.`)
    setNot(left)
    setAt('')
    again()
  }
  const n = list.length
  return (
    <>
      {(n > 0 || at) && (
        <Note as="info">
          <b className="cp-b">{n === 1 ? 'One EIC or EICR is' : `${n} EICs and EICRs are`} filed as a PDF only.</b> Any completed in Tysoft EasyCert can become your own certificates, here and in EProject. The originals are kept.
          <div className="cp-btns" style={{ marginTop: 8 }}>
            <Btn small as="lead" busy={!!at} onClick={() => void all()}><FileCheck2 size={16} />{at ? `Converting ${at}` : n === 1 ? 'Convert' : `Convert all ${n}`}</Btn>
            {!at && <Btn small onClick={() => void own.leave(list).then(again)}>Leave as {n === 1 ? 'a PDF' : 'PDFs'}</Btn>}
          </div>
        </Note>
      )}
      {not.length > 0 && (
        <Note as="warn">
          <b className="cp-b">{not.length === 1 ? 'One certificate was not converted.' : `${not.length} certificates were not converted.`}</b>
          <ul className="cp-reasons">
            {not.map(({ id, why }) => {
              const c = certs.find((x) => x.id === id)
              return <li key={id}>{c && <button type="button" className="cp-link" onClick={() => open(<CertForm was={c} />)}>{[shortKind(c.kind), c.number].filter(Boolean).join(' ')}</button>} {why}</li>
            })}
          </ul>
          <div className="cp-btns" style={{ marginTop: 8 }}><Btn small onClick={() => setNot([])}>Close</Btn></div>
        </Note>
      )}
    </>
  )
}
