// The declarations at the end of a certificate: who signs what, with one press for whoever has their signature kept.

import { ChevronDown, PenLine, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { today } from '../model/ops'
import { isBusiness } from '../model/party'
import { useStore } from '../model/store'
import type { Engineer } from '../model/types'
import { knownHere, whoIsHere } from '../platform/me'
import { SignaturePad } from '../ui/Signature'
import { Toggle } from '../ui/kit'
import { Chips } from './Area'
import './certs.css'
import { Boxes } from './DetailBoxes'
import './editor.css'
import { FieldInput, type Data, type SetFn } from './EditorParts'
import { FIRM_PARTS, mayBeUnsigned, rolesOn, sigKey, str, type FieldDef, type SectionDef, type SignRole } from './schema'
import { said } from './said'
import { asOne, firmOff, firmSigns, keepPerson, nobodyYet, signAs, signToo, waitingFor, willSign, worthKeeping } from './signing'

const NAME: FieldDef = { id: 'n', label: 'Name (capitals)', type: 'text' }
const POSITION: FieldDef = { id: 'p', label: 'Position', type: 'text' }
const DATE: FieldDef = { id: 'd', label: 'Date', type: 'date' }
/** What a customer is, as a rule. */
const THEIR_POSITION = ['Owner', 'Tenant', 'Manager', 'Director']

export function Signatures({ sec, data, set, locked, company }: { sec: Extract<SectionDef, { kind: 'signatures' }>; data: Data; set: SetFn; locked: boolean; company: string }) {
  const s = useStore((x) => x.settings)
  /** What has been pressed: another firm signs for this one, though nothing of it is put in yet, and this one that may be left out is to be signed. */
  const [firms, setFirms] = useState<Record<string, boolean>>({})
  const [wanted, setWanted] = useState<Record<string, boolean>>({})
  const [apart, setApart] = useState(false)
  const at = (r: string, k: string) => str(data[sigKey(r, k)])
  const on = rolesOn(sec, data)
  // what is on the certificate goes before what was pressed, so that Undo brings a firm back that was taken off
  const isFirm = (r: SignRole) => !!r.firm && (!!firms[r.id] || firmSigns(data, r.id, company))
  // the people who can be the same one: not the customer, nor whoever is asked to authorise it, nor somebody at another firm
  const must = on.filter((r) => !mayBeUnsigned(r))
  const ours = must.filter((r) => !isFirm(r)).map((r) => r.id)
  const sign = (e: Engineer, parts: readonly string[], once?: boolean) => {
    const signed = willSign(data, parts, e)
    set((d) => signAs(d, parts, e, company, today()))
    said(!signed ? `${e.name} is named. Sign in the box` : parts.length > 1 && !once ? `${parts.length === 2 ? 'Both' : `All ${parts.length}`} signed as ${e.name}` : `Signed as ${e.name}`)
  }
  // whoever has this device, where that is known: the first in the list is only a guess
  const me = knownHere(s) ? whoIsHere(s) : undefined
  const mine = me?.signature ? waitingFor(data, ours, me) : []
  // somebody whose signature is not kept has signed one of them by hand, and the others are for them too, or are not
  const by = ours.find((r) => at(r, 'name').trim() && at(r, 'signature'))
  const rest = by ? waitingFor(data, ours, { name: at(by, 'name') }) : []
  // signed once for all of it, it is one card here as it is one on paper
  const once = asOne(sec, data)
  const single = once && !apart ? once : undefined
  const cards: { r: SignRole; ids: string[] }[] = [
    ...(single ? [{ r: { ...single.role, id: single.ids[0], firm: must.every((r) => r.firm) }, ids: single.ids }] : []),
    ...on.filter((r) => !single?.ids.includes(r.id)).map((r) => ({ r, ids: [r.id] })),
  ]

  // whoever it is for signs with their own name, and somebody signs for a firm
  const theirs = [...new Set([str(data.clientName).trim(), str(data.occupier).trim()].filter(Boolean))]
  const known = (list: string[], put: (v: unknown) => void) => (list.length ? <Chips options={list} onPick={put} /> : undefined)

  const card = ({ r, ids }: { r: SignRole; ids: string[] }) => {
    const k = (part: string) => sigKey(r.id, part)
    const put = (part: string) => (v: unknown) => set((d) => void ids.forEach((x) => (d[sigKey(x, part)] = v)), k(part))
    const customer = r.id === 'customer'
    const may = mayBeUnsigned(r)
    const none = nobodyYet(data, r.id)
    // once it has gone out, what may be left out and was is not on it
    if (locked && may && !customer && !['name', 'signature', 'date'].some((x) => at(r.id, x).trim())) return null
    if (!locked && may && none && must.length > 0 && !wanted[r.id])
      return (
        <button key={r.id} type="button" className="card row cx-may" data-f={`sig:${r.id}`} aria-expanded={false} onClick={() => setWanted((x) => ({ ...x, [r.id]: true }))}>
          <b className="grow">{r.label}</b>
          <span className="small muted cx-by">May be left out</span>
          <ChevronDown size={17} />
        </button>
      )
    const [name, signature] = [at(r.id, 'name'), at(r.id, 'signature')]
    const firm = isFirm(r)
    const keep = customer || locked || firm ? undefined : worthKeeping(s, name, signature)
    // one press, unless the button at the top does this one as well
    const press = !customer && !firm && !!me?.signature && waitingFor(data, [r.id], me).length > 0 && !(mine.length > 1 && mine.includes(r.id))
    return (
      <div key={r.id} className="card col" data-f={`sig:${r.id}`}>
        <div className="row wrap">
          <b className="grow">{r.label}</b>
          {!locked && may && none && <span className="small muted">May be left out</span>}
          {press && (
            <button type="button" className={`btn sm ${may ? '' : 'primary'} cx-edit`} onClick={() => sign(me, ids, true)}>
              <PenLine size={14} /> Sign as {me.name}
            </button>
          )}
          {!customer && !firm && (s.engineers.length > 1 || (s.engineers.length === 1 && !press && !name.trim())) && (
            <select
              className="input cx-edit cx-as"
              value=""
              aria-label={`${r.label}: sign as`}
              onChange={(e) => {
                const who = s.engineers.find((x) => x.id === e.target.value)
                if (who) sign(who, ids, true)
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
              f={NAME}
              mark={k('name')}
              value={data[k('name')]}
              onChange={put('name')}
              quick={customer && !name.trim() ? known(theirs.filter((x) => !isBusiness(x)), put('name')) : undefined}
            />
          </div>
          <div className="w4">
            <FieldInput f={POSITION} mark={k('position')} value={data[k('position')]} onChange={put('position')} quick={customer && !locked && !at(r.id, 'position').trim() ? known(THEIR_POSITION, put('position')) : undefined} />
          </div>
          <div className="w4">
            <FieldInput f={DATE} mark={k('date')} value={data[k('date')]} onChange={put('date')} />
          </div>
          {r.firm && !locked && (
            <div className="w12 cx-edit">
              <Toggle
                label="Another firm signs for this"
                checked={firm}
                onChange={(to) => {
                  setFirms((x) => ({ ...x, ...Object.fromEntries(ids.map((id) => [id, to])) }))
                  // our own name goes from the box where theirs is to be
                  if (at(r.id, 'company') || !to) set((d) => firmOff(d, ids))
                }}
              />
            </div>
          )}
          {(firm || !r.firm || (locked && at(r.id, 'company'))) && (
            <div className="w12">
              <FieldInput f={{ id: 'c', label: customer ? 'Organisation' : 'For and on behalf of', type: 'text', placeholder: customer || locked ? undefined : firm ? 'The name of the firm' : company }} mark={k('company')} value={data[k('company')]} onChange={put('company')} quick={customer && !locked && !at(r.id, 'company').trim() ? known(theirs.filter(isBusiness), put('company')) : undefined} />
            </div>
          )}
          {firm &&
            // on one that is only to be read, what was left empty is not asked for
            FIRM_PARTS.filter(([part]) => !locked || at(r.id, part)).map(([part, label, w]) => (
              <div key={part} className={`w${w}`}>
                <FieldInput f={{ id: part, label, type: 'text' }} mark={k(part)} value={data[k(part)]} onChange={put(part)} />
              </div>
            ))}
        </Boxes>
        <SignaturePad
          locked={locked}
          value={signature || undefined}
          onChange={(v) =>
            set((d) => {
              for (const x of ids) {
                d[sigKey(x, 'signature')] = v
                if (v && !d[sigKey(x, 'date')]) d[sigKey(x, 'date')] = today()
              }
            })
          }
        />
        {keep && signature && (
          <button type="button" className="btn sm ghost cx-edit cx-self" onClick={() => useStore.getState().changeSettings(keep === 'person' ? `${name.trim()} is kept in Settings, to sign with one press` : `${name.trim()}’s signature is kept, to sign with one press`, (x) => keepPerson(x, name, at(r.id, 'position'), signature))}>
            <UserPlus size={14} /> Keep {keep === 'person' ? `${name.trim()} and this signature` : 'this signature'} for next time
          </button>
        )}
        {ids.length > 1 && !locked && (
          <button type="button" className="cx-word-btn small cx-edit cx-self" onClick={() => setApart(true)}>
            Somebody else signs for a part of it
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="col gap12">
      {!locked && me && mine.length > 1 && (
        <button type="button" className="btn primary cx-edit cx-self" onClick={() => sign(me, mine)}>
          <PenLine size={16} /> Sign {mine.length === ours.length ? (mine.length === 2 ? 'both' : `all ${mine.length}`) : `the other ${mine.length}`} as {me.name}
        </button>
      )}
      {!locked && by && mine.length < 2 && rest.length > 0 && (
        <button
          type="button"
          className="btn cx-edit cx-self"
          onClick={() => {
            set((d) => signToo(d, by, rest))
            said(`Signed as ${at(by, 'name')}`)
          }}
        >
          <PenLine size={16} /> {at(by, 'name')} signs {rest.length === 1 ? 'the other one' : `the other ${rest.length}`} too
        </button>
      )}
      {cards.map(card)}
      {!locked && once && apart && (
        <button type="button" className="cx-word-btn small cx-edit cx-self" onClick={() => setApart(false)}>
          {at(once.ids[0], 'name')} signs once for all of it
        </button>
      )}
    </div>
  )
}
