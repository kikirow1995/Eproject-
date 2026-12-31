// One observation, wherever it is written: on a report, from its mark on the plan or from the notes. It is the same one in
// all of them, so it has the same boxes: its code, what was found, where, on which circuit, the item of the inspection
// schedule it stands against, and photos. No forms are loaded for it.

import { BookOpen, Search } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { PhotosOn } from '../features/Photos'
import { circuitRef } from '../model/ops'
import { isWritten, obsFromPlan } from '../model/notes'
import { useProject, useStore } from '../model/store'
import type { ID, Observation, Project } from '../model/types'
import { Modal } from '../ui/kit'
import { Area } from './Area'
import './certs.css'
import { circuitWords } from './gives'
import { libraryText, OBS_KEY, saved, searchLibrary } from './phrases'
import { EICR_ITEMS } from './schedules'
import { boards, itemLabel, type CheckItem } from './schema'
import { ToForm } from './ToForm'

export const CODES = ['C1', 'C2', 'C3', 'FI']
export const CODE_TEXT: Record<string, string> = {
  C1: 'Danger present: risk of injury, put right at once',
  C2: 'Potentially dangerous: put right urgently',
  C3: 'Improvement recommended',
  FI: 'Further investigation advised',
  NOTE: 'A note to yourself, on no report',
}
/** What a code says on a report. `advised`: further investigation is advice on it, as on a condition report, which is where one of the job goes. */
export const codeText = (code: string, advised = true): string | undefined => (code === 'FI' && !advised ? 'Further investigation required' : CODE_TEXT[code])
/** One that whoever answers for the place is to be told of there and then, in writing. */
export const isDanger = (o: { code: string; text: string }): boolean => (o.code === 'C1' || o.code === 'C2') && !!o.text.trim()
export const DangerNotice = ({ of }: { of: ID }) => (
  <ToForm formId="danger" of={of}>
    Danger notice
  </ToForm>
)
const COLOUR: Record<string, string> = { C1: 'c1', C2: 'c2', C3: 'c3', FI: 'fi', NOTE: 'na' }

/** What picking one from the list puts in. */
export interface Ready {
  code?: string
  text: string
  item?: string
}

/** Common coded observations, and the user's own wording, to search and drop in. */
export function ObsLibrary({ onPick, onClose }: { onPick: (o: Ready) => void; onClose: () => void }) {
  const mine = useStore((s) => saved(s.settings, OBS_KEY))
  const [q, setQ] = useState('')
  const [code, setCode] = useState('')
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const own = mine.filter((t) => words.every((w) => t.toLowerCase().includes(w)))
  const hits = searchLibrary(q, code || undefined)
  return (
    <Modal wide title="Common observations" onClose={onClose}>
      <div className="cx-root col gap12">
        <div style={{ position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--faint)' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Search: bonding, RCD, 411.3.3…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search observations" />
        </div>
        <div className="cx-chips">
          {['', ...CODES].map((c) => (
            <button key={c} type="button" className={`cx-chip ${code === c ? 'cx-on' : ''}`} onClick={() => setCode(c)}>
              {c || 'All'}
            </button>
          ))}
        </div>
        {own.length > 0 && !code && (
          <div>
            <div className="section-title">Your wording</div>
            {own.map((t) => (
              <button key={t} type="button" className="cx-lib" onClick={() => onPick({ text: t })}>
                <span className="cx-code">—</span>
                <span>{t}</span>
              </button>
            ))}
          </div>
        )}
        <div>
          <div className="section-title">With the regulation each goes against</div>
          {hits.map((o) => (
            <button key={o.text} type="button" className="cx-lib" onClick={() => onPick({ code: o.code, text: libraryText(o), item: o.item })}>
              <span className={`cx-code cx-${o.code.toLowerCase()}`}>{o.code}</span>
              <span>
                {o.text} <span className="tiny faint">({o.reg})</span>
              </span>
            </button>
          ))}
          {hits.length === 0 && <div className="small muted">Nothing in the list matches. Write it in your own words; they will be offered next time.</div>}
        </div>
        <p className="tiny faint">The code shown is the one such a finding is usually given. It is yours to decide from what you found: change it on the observation.</p>
      </div>
    </Modal>
  )
}

export interface Found {
  code: string
  text: string
  where: string
  item: string
  /** The circuit it is on: whichever of the circuits given. */
  circuit: string
}
export interface Choice {
  value: string
  label: string
  group?: string
}

/** The circuits of the job to choose from, under the board each is on. By what they are called on a report, or by their own mark in the job. */
function circuitChoices(p: Project, by: 'words' | 'id'): Choice[] {
  return p.boards.flatMap((b) =>
    p.circuits
      .filter((c) => c.boardId === b.id)
      .sort((x, y) => x.way - y.way)
      .map((c) => ({ value: by === 'id' ? c.id : circuitWords(p, c), label: `${circuitRef(p, c)}. ${c.name}`, group: b.name })),
  )
}
/** Those, and any that are only on the schedules of this certificate. */
export function circuitsOn(p: Project | null | undefined, data: Record<string, unknown>): Choice[] {
  const own = p ? circuitChoices(p, 'words') : []
  const list = boards(data)
  const typed = list.flatMap((b) => b.circuits.flatMap((r) => (r.cid && p?.circuits.some((c) => c.id === r.cid) ? [] : r.no || r.desc ? [{ value: `${list.length > 1 && b.f.name ? `${b.f.name}, circuit` : 'Circuit'} ${[r.no, r.desc].filter(Boolean).join(' ')}`, label: [r.no, r.desc].filter(Boolean).join('. '), group: b.f.name || 'On this certificate' }] : [])))
  // a copied certificate calls its circuits what the job does: each is there to be chosen once
  const had = new Set(own.map((c) => c.value))
  return [...own, ...typed.filter((c) => !had.has(c.value) && !!had.add(c.value))]
}

/** The items, each with the heading it comes under. */
function underHeads(items: readonly CheckItem[]): (CheckItem & { group: string })[] {
  let head = ''
  return items.flatMap((x) => {
    if (x.note) return []
    if (x.head) head = x.text
    else if (x.as?.endsWith('.0')) head = 'Other sources of supply'
    return x.head ? [] : [{ ...x, group: head }]
  })
}
const inGroups = <T extends { group?: string }>(list: readonly T[]) => [...new Set(list.map((x) => x.group ?? ''))].map((g) => ({ g, of: list.filter((x) => (x.group ?? '') === g) }))

/** The options of a long list, made once for all the observations on a report that have the same one: with twenty of them and 160 items, drawing them all again took longer than everything else a press does. */
const made = new WeakMap<object, ReactNode>()
function once<T extends object>(list: T, make: (list: T) => ReactNode): ReactNode {
  if (!made.has(list)) made.set(list, make(list))
  return made.get(list)
}

/** Which item of the inspection schedule it stands against, by the part of the schedule each is in. */
function ItemPick({ value, items, onChange, name }: { value: string; items: readonly CheckItem[]; onChange: (v: string) => void; name: string }) {
  return (
    <select className="input" value={value} aria-label={`Item on the inspection schedule for ${name}`} onChange={(e) => onChange(e.target.value)}>
      <option value="">No item of the schedule chosen</option>
      {value && !items.some((x) => x.no === value && !x.head && !x.note) && <option value={value}>Item {itemLabel(value)}</option>}
      {once(items, (all) =>
        inGroups(underHeads(all)).map(({ g, of }) => (
          <optgroup key={g} label={g}>
            {of.map((x) => (
              <option key={x.no} value={x.no}>
                {x.as ?? itemLabel(x.no)} {x.text}
              </option>
            ))}
          </optgroup>
        )),
      )}
    </select>
  )
}

/**
 * The boxes. `put` changes one or several of them at once; its second word is given while something is being typed, so that
 * it is one step of Undo.
 */
export function ObsFields(props: {
  v: Found
  put: (to: Partial<Found>, box?: string) => void
  /** What it is called to somebody who cannot see it: "observation 3". */
  name: string
  circuits: readonly Choice[]
  /** The items of the inspection schedule. None: the report has no such schedule. */
  items: readonly CheckItem[]
  /** Where it is by the plan, shown until something is typed. */
  planned?: string
  codes?: readonly string[]
  /** Before and after its code. */
  before?: ReactNode
  after?: ReactNode
  /** It has just been added: put the keyboard in it. */
  start?: boolean
  /** False: the common ones go by the Wiring Regulations, and this one does not. */
  common?: boolean
  /** False: further investigation is called for on this report, and not only advised. */
  advised?: boolean
  photos?: ReactNode
}) {
  const { v, put, name } = props
  const [lib, setLib] = useState(false)
  return (
    <div className="cx-root cx-obs">
      <div className="cx-obs-head">
        {props.before}
        <span className="outcomes">
          {(props.codes ?? CODES).map((c) => (
            <button key={c} type="button" className={v.code === c ? `on ${COLOUR[c]}` : ''} title={codeText(c, props.advised)} aria-pressed={v.code === c} onClick={() => put({ code: c })}>
              {c === 'NOTE' ? 'Note' : c}
            </button>
          ))}
        </span>
        <span className="tiny muted cx-grow">{codeText(v.code, props.advised) ?? 'Choose its code'}</span>
        {props.after}
      </div>
      <Area className="input" style={{ height: 'auto', padding: 8 }} rows={2} value={v.text} placeholder="What you found, as it is to read on the report" label={`What was found, ${name}`} phrase={OBS_KEY} start={props.start} onChange={(text) => put({ text }, 'text')} />
      {!v.text.trim() && props.common !== false && (
        <button type="button" className="btn sm cx-edit" onClick={() => setLib(true)}>
          <BookOpen size={14} /> Choose a common one
        </button>
      )}
      <div className="cx-obs-where">
        <input className="input" value={v.where} placeholder={props.planned || 'Where, e.g. Kitchen, left of the sink'} aria-label={`Where it is, ${name}`} onChange={(e) => put({ where: e.target.value }, 'where')} />
        {(props.circuits.length > 0 || v.circuit) && (
          <select className="input" value={v.circuit} aria-label={`Circuit for ${name}`} onChange={(e) => put({ circuit: e.target.value })}>
            <option value="">No circuit chosen</option>
            {v.circuit && !props.circuits.some((c) => c.value === v.circuit) && <option value={v.circuit}>{v.circuit}</option>}
            {once(props.circuits, (all) =>
              inGroups(all).map(({ g, of }) => (
                <optgroup key={g} label={g}>
                  {of.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </optgroup>
              )),
            )}
          </select>
        )}
      </div>
      {props.items.length > 0 && <ItemPick value={v.item} items={props.items} name={name} onChange={(item) => put({ item })} />}
      {props.photos}
      {lib && (
        <ObsLibrary
          onClose={() => setLib(false)}
          onPick={(o) => {
            put({ text: o.text, ...(o.code ? { code: o.code } : {}), ...(o.item && !v.item ? { item: o.item } : {}) })
            setLib(false)
          }}
        />
      )}
    </div>
  )
}

/** An observation of the job, from its mark on the plan or from the notes. A report being written that has it goes with it. */
export function JobObs({ id }: { id: ID }) {
  const p = useProject()
  const o = p.observations.find((x) => x.id === id)
  if (!o) return null
  const put = (to: Partial<Found>, box?: string) =>
    useStore.getState().mutate(
      (d) => {
        const x = d.observations.find((q) => q.id === id)
        if (!x) return
        if (to.code !== undefined) x.code = to.code as Observation['code']
        if (to.text !== undefined) x.text = to.text
        if (to.where !== undefined) x.where = to.where
        if (to.item !== undefined) {
          if (to.item) x.item = to.item
          else delete x.item
        }
        if (to.circuit !== undefined) {
          if (to.circuit) x.circuitId = to.circuit
          else delete x.circuitId
        }
      },
      box && `ob${box}${id}`,
    )
  return (
    <>
      <ObsFields
        v={{ code: o.code, text: o.text, where: o.where, item: o.item ?? '', circuit: o.circuitId ?? '' }}
        put={put}
        name="this observation"
        circuits={circuitChoices(p, 'id')}
        items={o.code === 'NOTE' ? [] : EICR_ITEMS}
        planned={obsFromPlan(p, o)}
        // what only the electrician is to see is a note now; one put down as that before is left as it is
        codes={o.code === 'NOTE' ? [...CODES, 'NOTE'] : CODES}
        photos={<PhotosOn on={{ t: 'obs', id }} title={false} />}
      />
      {!isWritten(o) && o.code !== 'NOTE' && <div className="tiny faint">Kept off reports and out of the client’s copy until it has a code and some words.</div>}
      {!o.resolved && isDanger(o) && <DangerNotice of={id} />}
    </>
  )
}
