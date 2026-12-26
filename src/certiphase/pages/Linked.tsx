// What the creator sees of the link with EProject: how customers and certificates are getting on with being kept the
// same in both, and what a customer has there.

import { DraftingCompass, RefreshCw } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { theHost } from '../data/store'
import type { Linked } from '../host'
import { oneLine, plainName } from '../model/jobs'
import type { Client, Job } from '../model/types'
import { full } from '../model/when'
import { Btn, Card, Item, useSome } from '../ui/kit'
import { oops, say } from '../ui/nav'
import { openThere } from '../ui/ways'

const some = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`

export const LinkCard = () => (theHost().eproject?.link ? <Link of={theHost().eproject!.link!} /> : null)

function Link({ of }: { of: NonNullable<NonNullable<ReturnType<typeof theHost>['eproject']>['link']> }) {
  const at = useSyncExternalStore(of.watch, of.now)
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
        <div className="cp-btns">
          <Btn busy={at.busy} onClick={of.go}><RefreshCw size={16} />Check now</Btn>
          {at.gone > 0 && <Btn onClick={() => void of.again().then(() => say('Copying them again'), oops)}>Copy deleted records again</Btn>}
        </div>
      </div>
    </Card>
  )
}

/** Whatever there is to know, or to put right. */
function Notes({ at }: { at: Linked }) {
  const out = [
    at.wrong,
    at.left > 0 && `${some(at.left, 'certificate')} still to be copied.`,
    at.unnamed > 0 && `${some(at.unnamed, 'certificate')} in EProject ${at.unnamed === 1 ? 'has' : 'have'} no customer name, so ${at.unnamed === 1 ? 'it' : 'they'} cannot be filed here. Add the name to the job in EProject.`,
    at.bare > 0 && `${some(at.bare, 'certificate')} here ${at.bare === 1 ? 'has' : 'have'} no PDF or photo attached, so ${at.bare === 1 ? 'it has' : 'they have'} not been copied to EProject.`,
    at.failed > 0 && `${some(at.failed, 'certificate')} could not be copied. ${at.failed === 1 ? 'It' : 'They'} will be tried again the next time the app is opened.`,
    at.gone > 0 && `${some(at.gone, 'record')} deleted here ${at.gone === 1 ? 'is' : 'are'} not copied again.`,
  ].filter((x): x is string => !!x)
  if (!out.length) return null
  return <ul className="cp-notes">{out.map((x) => <li key={x}>{x}</li>)}</ul>
}

/** The jobs in EProject that are for this client. */
export function DrawnFor({ client, jobs }: { client: Client; jobs: Job[] }) {
  const there = theHost().eproject
  const ids = new Set(jobs.map((j) => j.eproject).filter(Boolean))
  const name = plainName(client.name)
  const list = (there?.jobs() ?? []).filter((d) => !d.sample && (ids.has(d.id) || plainName(d.client) === name)).sort((a, b) => b.updated - a.updated)
  const [shown, more] = useSome(list, 6)
  if (!list.length) return null
  return (
    <Card className="none" title="EProject jobs">
      <div className="cp-list">
        {shown.map((d) => (
          <Item key={d.id} press={() => openThere(d.id)}>
            <DraftingCompass size={18} />
            <span className="cp-grow">
              <span className="cp-b cp-cut" style={{ display: 'block' }}>{d.name}</span>
              <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>{[d.ref, oneLine(d), d.updated && full(new Date(d.updated).toISOString().slice(0, 10))].filter(Boolean).join(' · ')}</span>
            </span>
          </Item>
        ))}
      </div>
      {more}
    </Card>
  )
}
