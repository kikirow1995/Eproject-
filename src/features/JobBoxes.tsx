// What a new job is asked, the same whichever way it is started: from the front page, from a certificate, or as a copy.

import { Building2, FileText, House } from 'lucide-react'
import { useState } from 'react'
import { inOneLine } from '../model/address'
import { clientNamed } from '../model/party'
import { askedOf, atPlace, forClient, putAsked, startName, type JobStart } from '../model/jobstart'
import { useStore } from '../model/store'
import type { ID, Project } from '../model/types'
import { Text, Toggle } from '../ui/kit'
import '../ui/arrange.css'
import { Reach, useClients, WhoBox } from './Who'

export { fillJob, noJob, startName, type JobStart } from '../model/jobstart'

const KINDS: { id: JobStart['kind']; label: string; say: string; icon: typeof House }[] = [
  { id: 'house', label: 'House', say: 'One building, drawn storey by storey. Outbuildings and a garden can be added.', icon: House },
  { id: 'site', label: 'Site', say: 'Several buildings, with the grounds, roads and equipment between them.', icon: Building2 },
  { id: 'none', label: 'No drawing', say: 'Only certificates, a quote or a daily log. It can be drawn later.', icon: FileText },
]

/**
 * `kinds` is left out where there is nothing to choose: the job is only for a certificate, or is drawn already. `job`: the
 * one these are about, once there is one. Then all the boxes are open, and its name is asked for elsewhere. `box` is the one
 * being typed in, so that it is one step of Undo; there is none where somebody was picked, or the tick was changed.
 */
export function JobBoxes({ value: v, onChange, kinds, job }: { value: JobStart; onChange: (v: JobStart, box?: string) => void; kinds?: boolean; job?: ID }) {
  const list = useClients(job)
  return (
    <div className="col gap12">
      {kinds && (
        <div className="col gap8">
          <div className="kind-row" role="group" aria-label="What there is to draw">
            {KINDS.map((k) => (
              <button key={k.id} type="button" className={`kind-pick ${v.kind === k.id ? 'on' : ''}`} aria-pressed={v.kind === k.id} onClick={() => onChange({ ...v, kind: k.id })}>
                <k.icon size={20} />
                {k.label}
              </button>
            ))}
          </div>
          <p className="tiny muted">{KINDS.find((k) => k.id === v.kind)?.say}</p>
        </div>
      )}
      <WhoBox label={job ? 'Name' : 'Client'} job={job} folded={!job} noAddress={v.there} addressIs="Their own address" value={v.client} onChange={(client, box) => onChange(box ? { ...v, client } : forClient(v, client, clientNamed(list, client.name)), box && `client-${box}`)} />
      <Text label="Address of the work" area rows={2} value={v.address} onChange={(address) => onChange(job ? { ...v, address } : atPlace(v, { address }), 'address')} />
      <div className="grid c2 place-two">
        <Text label="Postcode" value={v.postcode} onChange={(postcode) => onChange(job ? { ...v, postcode } : atPlace(v, { postcode }), 'postcode')} />
        <Toggle label="The client lives there" checked={v.there} onChange={(there) => onChange({ ...v, there })} />
      </div>
      {!job && <Text label="Name of the build" value={v.name} placeholder={startName(v) || 'Named after the address'} onChange={(name) => onChange({ ...v, name })} />}
    </div>
  )
}

/** Who the open job is for and where it is, to be put right on whichever page that is wanted. */
export function JobWho({ p }: { p: Project }) {
  // the client's address is the same as the job's until somebody says that it is to be another one
  const [apart, setApart] = useState(false)
  const asked = askedOf(p, apart)
  return (
    <>
      <JobBoxes
        job={p.id}
        value={asked}
        onChange={(v, box) => {
          setApart(!v.there && asked.there)
          useStore.getState().mutate((d) => putAsked(d, v), box && `jd-${box}`)
        }}
      />
      <Reach phone={p.client.phone} email={p.client.email} address={inOneLine(p.siteAddress, p.sitePostcode) || inOneLine(p.client.address, p.client.postcode)} name={p.client.name} />
    </>
  )
}
