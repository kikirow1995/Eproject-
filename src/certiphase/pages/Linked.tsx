// What there is of EProject on the pages here: how customers and certificates are getting on with being kept the same in both,
// the project that a job is linked to, and what a customer has there.

import { CircleCheck, DraftingCompass, Link2Off, RefreshCw, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { set, theHost, useCp, useMe, useRows } from '../data/store'
import type { Linked, Stuck } from '../host'
import { inOneLine } from '../model/jobs'
import { isPart } from '../model/scenes'
import { couldBe, drawnFor, nameOf, onItSaid } from '../model/there'
import type { Client, Job } from '../model/types'
import { dayOf, full } from '../model/when'
import { useClientOf } from '../ui/jobbits'
import { Btn, Card, Empty, Item, Note, Sheet, useAsked, useSome } from '../ui/kit'
import { useDrawn, useLinked } from '../ui/linked'
import { leaveFor, oops, open, say } from '../ui/nav'
import { openThere } from '../ui/ways'
import { CertForm } from './later'

const some = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`

export function LinkCard() {
  const at = useLinked()
  const of = theHost().eproject?.link
  if (!of || !at) return null
  return (
    <Card title="EProject link">
      <div className="cp-col">
        <p className="cp-2 cp-sm">Customers and issued certificates are copied between Certiphase and EProject automatically. A correction to a customer’s details in one is made in the other.</p>
        <dl className="cp-dl">
          <dt>Customers in both</dt><dd className="cp-num">{at.clients.toLocaleString('en-GB')}</dd>
          <dt>Certificates in both</dt><dd className="cp-num">{at.certs.toLocaleString('en-GB')}</dd>
          <dt>Last checked</dt><dd>{at.at ? new Date(at.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : 'Not yet'}</dd>
        </dl>
        <Notes at={at} />
        {at.stuck.length > 0 && <Note as={at.stuck.some((x) => x.why !== 'bare') ? 'warn' : 'info'} more={<Btn small onClick={() => open(<StuckSheet />)}>View</Btn>}>{some(at.stuck.length, 'certificate has', 'certificates have')} not been copied</Note>}
        <div className="cp-btns">
          <Btn busy={at.busy} onClick={of.go}><RefreshCw size={16} />Check now</Btn>
          {at.gone > 0 && <Btn onClick={() => void of.again().then(() => say('Copying them again'), oops)}>Copy deleted records again</Btn>}
        </div>
      </div>
    </Card>
  )
}
/** Whatever else there is to know. */
function Notes({ at }: { at: Linked }) {
  const out = [
    at.wrong,
    at.left > 0 && `${some(at.left, 'certificate')} waiting to be copied.`,
    at.gone > 0 && `${some(at.gone, 'record')} deleted here ${at.gone === 1 ? 'is' : 'are'} not copied again.`,
  ].filter((x): x is string => !!x)
  if (!out.length) return null
  return <ul className="cp-notes">{out.map((x) => <li key={x}>{x}</li>)}</ul>
}

const WHY: { why: Stuck['why']; title: string; about: string }[] = [
  { why: 'failed', title: 'Could not be copied', about: 'Each is tried again every hour, or when you select Check now.' },
  { why: 'unnamed', title: 'No customer name', about: 'Add the customer to the project in EProject, and the certificate will be copied here.' },
  { why: 'bare', title: 'No document attached', about: 'Attach the PDF or a photo of the certificate, and it will be copied to EProject.' },
]
/** Each certificate that is in only one of the two, and the way to where it is put right. */
export function StuckSheet() {
  const at = useLinked()
  const certs = useCp((s) => s.all.certs)
  const go = (x: Stuck) => {
    const here = certs[x.here ?? '']
    const own = theHost().eproject?.own
    if (x.there && own) return () => void leaveFor(() => own.open(x.there!), true).catch(oops)
    return here && (() => open(<CertForm was={here} />))
  }
  const list = at?.stuck ?? []
  return (
    <Sheet title="Certificates not copied" loses={false} foot={<Btn big busy={at?.busy} onClick={() => theHost().eproject?.link?.go()}><RefreshCw size={16} />Check now</Btn>}>
      {WHY.map(({ why, title, about }) => {
        const these = list.filter((x) => x.why === why)
        return these.length > 0 && <StuckList key={why} title={title} about={about} list={these} go={go} />
      })}
      {!list.length && <Empty icon={<CircleCheck />} title="Everything has been copied" />}
    </Sheet>
  )
}
function StuckList({ title, about, list, go }: { title: string; about: string; list: Stuck[]; go: (x: Stuck) => (() => void) | undefined }) {
  const [shown, more] = useSome(list, 20)
  return (
    <section>
      <h3 className="cp-h sm">{title}</h3>
      <p className="cp-hint" style={{ margin: '2px 0 8px' }}>{about}</p>
      <div className="cp-card none">
        <div className="cp-list">
          {shown.map((x) => (
            <Item key={x.id} press={go(x)}>
              <span className="cp-grow">
                <span className="cp-b">{x.name}</span>
                {x.said && <span className="cp-2 cp-sm" style={{ display: 'block' }}>{x.said}</span>}
              </span>
              <span className="cp-3 cp-sm">{x.there ? 'EProject' : ''}</span>
            </Item>
          ))}
        </div>
        {more}
      </div>
    </section>
  )
}

const LOST: Partial<Record<string, string>> = {
  deleted: 'The EProject project for this job has been deleted. Unlink it to create a new one, or to link another.',
  unsent: 'The EProject project for this job has not been uploaded from the device it was created on. Open EProject on that device, or unlink it to create a new one.',
}
/** It is linked to one that is not on the list. Another is never made in its place: the two of them would then be the same job. */
function NotHere({ there, unlink }: { there: string; unlink: () => void }) {
  const { got, again } = useAsked(async () => theHost().eproject?.lost?.(there), [there])
  // it may come from another device at any moment
  useEffect(() => {
    const t = setInterval(again, 30_000)
    return () => clearInterval(t)
  }, [])
  const lost = LOST[got ?? '']
  return (
    <Card title="Design and testing">
      <p className="cp-2 cp-sm">{lost ?? 'The EProject project for this job is not on this device yet. It will appear here once EProject has been updated.'}</p>
      {lost && <Btn onClick={unlink} style={{ marginTop: 12 }}><Link2Off size={16} />Unlink</Btn>}
    </Card>
  )
}

/** The same job in EProject, for drawing, testing and certifying: what there is on it, and the way to it. */
export function InEProject({ job }: { job: Job }) {
  const host = theHost()
  const c = useClientOf(job)
  const me = useMe()
  const jobs = useRows('jobs')
  const drawn = useDrawn()
  const part = isPart(job, useRows('scenes'))
  const [busy, setBusy] = useState(false)
  if (!host.eproject) return null
  const there = job.eproject ? drawn.find((d) => d.id === job.eproject) : undefined
  // only the creator can write down that the two are the same job
  if (!there && !me.boss) return null
  const unlink = () => {
    const had = job.eproject
    set('jobs', job.id, { eproject: null })
    say('Unlinked from EProject', { name: 'Undo', act: () => set('jobs', job.id, { eproject: had }) })
  }
  if (there)
    return (
      <Card title="Design and testing">
        <p className="cp-2 cp-sm" style={{ marginBottom: 12 }}>{onItSaid(there.has) || 'Drawings, test results and certificates for this job are held in EProject.'}</p>
        <div className="cp-btns">
          <Btn onClick={() => openThere(there.id)}><DraftingCompass size={16} />Open in EProject</Btn>
          {!!there.has?.look && <Btn onClick={() => openThere(there.id, 'faults')}><TriangleAlert size={16} />{some(there.has.look, 'thing')} to look at</Btn>}
          {/* what was made on the build is taken off it there */}
          {me.boss && !part && <Btn as="plain" onClick={unlink}><Link2Off size={16} />Unlink</Btn>}
        </div>
      </Card>
    )
  if (job.eproject) return <NotHere there={job.eproject} unlink={unlink} />
  // nothing is drawn or tested for one that will not go ahead
  if (job.status === 'cancelled') return null
  const maybe = couldBe(job, c, jobs, drawn).slice(0, 5)
  const link = async (id: string, had: string) => {
    set('jobs', job.id, { eproject: id })
    // one with no reference of its own is given the number of the job, and with Undo it is without one again
    const number = (ref: string) => (had ? undefined : host.eproject!.number(id, ref).catch(oops))
    say('Linked to EProject', { name: 'Undo', act: () => (set('jobs', job.id, { eproject: null }), void number(had)) })
    await number(job.number)
  }
  const make = async () => {
    setBusy(true)
    try {
      set('jobs', job.id, { eproject: await host.eproject!.make(job, c) })
      say('Project created in EProject')
    } catch (e) {
      oops(e)
    }
    setBusy(false)
  }
  return (
    <Card title="Design and testing">
      <p className="cp-2 cp-sm" style={{ marginBottom: 12 }}>{maybe.length ? 'Link this job to one already in EProject, or create a new one.' : 'Create a linked EProject project for drawings, testing and certification.'}</p>
      {maybe.length > 0 && (
        <ul className="cp-offer">
          {maybe.map((d) => (
            <li key={d.id}>
              <span className="cp-grow">
                <span className="cp-b cp-cut2">{nameOf(d)}</span>
                <span className="cp-2 cp-sm cp-cut2">{[d.ref, inOneLine(d)].filter(Boolean).join(' · ') || 'No address'}</span>
              </span>
              <Btn small onClick={() => void link(d.id, d.ref)} aria-label={`Link to ${nameOf(d)}`}>Link</Btn>
            </li>
          ))}
        </ul>
      )}
      <Btn busy={busy} onClick={() => void make()}><DraftingCompass size={16} />Create EProject project</Btn>
    </Card>
  )
}

/** The jobs in EProject that are for this client. */
export function DrawnFor({ client, jobs }: { client: Client; jobs: Job[] }) {
  const clients = useRows('clients')
  const list = drawnFor(client, jobs, clients, useDrawn())
  const [shown, more] = useSome(list, 6)
  if (!list.length) return null
  return (
    <Card className="none" title="EProject projects">
      <div className="cp-list">
        {shown.map((d) => (
          <Item key={d.id} press={() => openThere(d.id)}>
            <DraftingCompass size={18} />
            <span className="cp-grow">
              <span className="cp-b cp-cut2">{nameOf(d)}</span>
              <span className="cp-2 cp-sm cp-cut2">{[d.ref, inOneLine(d), d.updated && full(dayOf(new Date(d.updated)))].filter(Boolean).join(' · ')}</span>
            </span>
          </Item>
        ))}
      </div>
      {more}
    </Card>
  )
}
