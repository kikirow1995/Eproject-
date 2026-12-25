// The declarations at the end of a certificate: who signs what, with one press for whoever has their signature kept.

import { PenLine, UserPlus } from 'lucide-react'
import { today } from '../model/ops'
import { useStore } from '../model/store'
import type { Engineer } from '../model/types'
import { knownHere, whoIsHere } from '../platform/me'
import { SignaturePad } from '../ui/Signature'
import { Chips } from './Area'
import './certs.css'
import { Boxes } from './DetailBoxes'
import { FieldInput, type Data, type SetFn } from './EditorParts'
import { OPTIONAL_ROLES, sigKey, str, type SectionDef } from './schema'
import { said } from './said'
import { keepPerson, signAs, waitingFor, worthKeeping } from './signing'

const ALL = ['name', 'position', 'date', 'signature', 'company'] as const

export function Signatures({ sec, data, set, locked, company }: { sec: Extract<SectionDef, { kind: 'signatures' }>; data: Data; set: SetFn; locked: boolean; company: string }) {
  const s = useStore((x) => x.settings)
  // the people who can be the same one: not the customer, nor whoever is asked to authorise it
  const ours = sec.roles.filter((r) => !OPTIONAL_ROLES.has(r.id)).map((r) => r.id)
  const label = (id: string) => sec.roles.find((r) => r.id === id)!.label
  const at = (r: string, k: string) => str(data[sigKey(r, k)])
  const sign = (e: Engineer, roles: readonly string[]) => {
    set((d) => signAs(d, roles, e, company, today()))
    said(roles.length > 1 ? `${roles.length === 2 ? 'Both' : `All ${roles.length}`} signed as ${e.name}` : `Signed as ${e.name}`)
  }
  // whoever has this device, where that is known: the first in the list is only a guess
  const me = knownHere(s) ? whoIsHere(s) : undefined
  const mine = me?.signature ? waitingFor(data, ours, me) : []
  // somebody whose signature is not kept has signed the first by hand, and the others are for them too, or are not
  const [one, ...others] = ours
  const rest = one && at(one, 'name').trim() && at(one, 'signature') ? others.filter((r) => !at(r, 'signature')) : []
  return (
    <div className="col gap12">
      {!locked && me && mine.length > 1 && (
        <button type="button" className="btn primary cx-edit cx-self" onClick={() => sign(me, mine)}>
          <PenLine size={16} /> Sign {mine.length === ours.length ? (mine.length === 2 ? 'both' : `all ${mine.length}`) : `the other ${mine.length}`} as {me.name}
        </button>
      )}
      {!locked && mine.length < 2 && rest.length > 0 && (
        <button
          type="button"
          className="btn cx-edit cx-self"
          onClick={() => {
            set((d) => void rest.forEach((r) => ALL.forEach((k) => (d[sigKey(r, k)] = d[sigKey(one, k)] ?? ''))))
            said(`Signed as ${at(one, 'name')}`)
          }}
        >
          <PenLine size={16} /> {at(one, 'name')} signs {rest.length === 1 ? 'the other one' : `the other ${rest.length}`} too
        </button>
      )}
      {sec.roles.map((r) => {
        const k = (part: string) => sigKey(r.id, part)
        const customer = r.id === 'customer'
        const [name, signature] = [at(r.id, 'name'), at(r.id, 'signature')]
        const keep = customer || locked ? undefined : worthKeeping(s, name, signature)
        // one press, unless the button at the top does this one as well
        const press = !customer && !!me?.signature && waitingFor(data, [r.id], me).length > 0 && !(mine.length > 1 && mine.includes(r.id))
        return (
          <div key={r.id} className="card col" data-f={`sig:${r.id}`}>
            <div className="row wrap">
              <b className="grow">{r.label}</b>
              {press && (
                <button type="button" className={`btn sm ${OPTIONAL_ROLES.has(r.id) ? '' : 'primary'} cx-edit`} onClick={() => sign(me, [r.id])}>
                  <PenLine size={14} /> Sign as {me.name}
                </button>
              )}
              {!customer && (s.engineers.length > 1 || (s.engineers.length === 1 && !press && !name.trim())) && (
                <select
                  className="input cx-edit cx-as"
                  value=""
                  aria-label={`${label(r.id)}: sign as`}
                  onChange={(e) => {
                    const who = s.engineers.find((x) => x.id === e.target.value)
                    if (who) sign(who, [r.id])
                  }}
                >
                  <option value="">Sign as…</option>
                  {s.engineers.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name || 'Unnamed engineer'}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {r.declaration && <p className="small muted">{r.declaration}</p>}
            <Boxes>
              <div className="w4">
                <FieldInput
                  f={{ id: 'n', label: 'Name (capitals)', type: 'text' }}
                  mark={k('name')}
                  value={data[k('name')]}
                  onChange={(v) => set((d) => void (d[k('name')] = v), k('name'))}
                  quick={customer && !name.trim() ? <Chips options={[...new Set([str(data.clientName).trim(), str(data.occupier).trim()].filter(Boolean))]} onPick={(v) => set((d) => void (d[k('name')] = v))} /> : undefined}
                />
              </div>
              <div className="w4">
                <FieldInput f={{ id: 'p', label: 'Position', type: 'text' }} mark={k('position')} value={data[k('position')]} onChange={(v) => set((d) => void (d[k('position')] = v), k('position'))} />
              </div>
              <div className="w4">
                <FieldInput f={{ id: 'd', label: 'Date', type: 'date' }} mark={k('date')} value={data[k('date')]} onChange={(v) => set((d) => void (d[k('date')] = v), k('date'))} />
              </div>
              {!customer && (
                <div className="w12">
                  <FieldInput f={{ id: 'c', label: 'For and on behalf of', type: 'text', placeholder: company }} mark={k('company')} value={data[k('company')]} onChange={(v) => set((d) => void (d[k('company')] = v), k('company'))} />
                </div>
              )}
            </Boxes>
            <SignaturePad
              locked={locked}
              value={signature || undefined}
              onChange={(v) =>
                set((d) => {
                  d[k('signature')] = v
                  if (v && !d[k('date')]) d[k('date')] = today()
                })
              }
            />
            {keep && signature && (
              <button type="button" className="btn sm ghost cx-edit cx-self" onClick={() => useStore.getState().changeSettings(keep === 'person' ? `${name.trim()} is kept in Settings, to sign with one press` : `${name.trim()}’s signature is kept, to sign with one press`, (x) => keepPerson(x, name, at(r.id, 'position'), signature))}>
                <UserPlus size={14} /> Keep {keep === 'person' ? `${name.trim()} and this signature` : 'this signature'} for next time
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
