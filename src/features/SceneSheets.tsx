// What is asked about a scene of a job: which readings are shown beside a thing, what is to go in a place, and one of its photos up large.

import { Check, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useRole } from '../account/state'
import { readingsAt } from '../elec/readingsAt'
import { kindName } from '../model/catalog'
import { subjectOf } from '../model/notes'
import { uid } from '../model/ops'
import { litOf, turned } from '../model/scenes'
import { useProject } from '../model/store'
import type { About, Explain, ExplainStep, ID, Lit, ScenePhoto } from '../model/types'
import { WISH_GARDEN, WISH_KINDS } from '../model/wishes'
import { KindIcon } from '../plan/symbols'
import { Modal, Text } from '../ui/kit'
import { editScene, setLit } from './explaining'
import { MarkPad, StepPicture, useStepPicture } from './Marks'
import { useScene } from './scene'

const shut = () => useScene.setState({ asking: undefined, photo: undefined })

export function SceneSheets({ s, making }: { e: Explain; s: ExplainStep; making: boolean }) {
  const asking = useScene((x) => x.asking)
  const photo = useScene((x) => x.photo)
  const place = asking?.t === 'place' ? litOf(s).find((x) => x.t === 'place' && x.id === asking.id) : undefined
  return (
    <>
      {making && asking?.t === 'reading' && <Readings s={s} on={asking.on} />}
      {making && place?.t === 'place' && <PlaceSheet key={place.id} x={place} />}
      {photo && <PhotoUp key={photo} s={s} id={photo} making={making} />}
    </>
  )
}

/** The readings of one thing: each that is ticked is written beside it. */
function Readings({ s, on }: { s: ExplainStep; on: About }) {
  const p = useProject()
  const [own, setOwn] = useState('')
  const list = readingsAt(p, on)
  const same = (x: Lit) => x.t === 'reading' && x.on.t === on.t && x.on.id === on.id
  const lit = litOf(s).filter(same)
  // one in their own words, or one that has been put right since it was shown, is there to be taken off as well
  const rest = lit.flatMap((x) => (x.t === 'reading' && !list.some((y) => y.key === x.key) ? [x] : []))
  const add = () => {
    const say = own.trim()
    if (!say) return
    setLit((all) => [...all, { id: uid(), t: 'reading', on, say }])
    setOwn('')
  }
  return (
    <Modal
      className="scene-ask"
      title={`Readings at ${subjectOf(p, on)?.name || 'this'}`}
      onClose={() => (add(), shut())}
      footer={
        <button className="btn primary" onClick={() => (add(), shut())}>
          <Check size={16} /> Done
        </button>
      }
    >
      <div className="col gap12">
        {list.length + rest.length > 0 ? (
          <div className="read-list" role="group" aria-label="Readings to show">
            {list.map((r) => {
              const had = lit.find((x) => x.t === 'reading' && x.key === r.key)
              return (
                <label key={r.key} className={`read-row ${r.bad ? 'bad' : ''} ${r.should ? 'should' : ''}`}>
                  <input type="checkbox" checked={!!had} onChange={() => setLit((all) => (had ? all.filter((x) => x !== had && x.id !== had.id) : turned(all, { id: uid(), t: 'reading', on, key: r.key, say: r.say })))} />
                  <span>{r.say}</span>
                </label>
              )
            })}
            {rest.map((x) => (
              <label key={x.id} className="read-row">
                <input type="checkbox" checked onChange={() => setLit((all) => all.filter((y) => y.id !== x.id))} />
                <span>{x.say}</span>
              </label>
            ))}
          </div>
        ) : (
          <div className="small muted">Nothing has been tested here yet. Write what there is to say.</div>
        )}
        <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
          <div className="grow">
            <Text label="In your own words" value={own} onChange={setOwn} placeholder="Such as: 0.9 Ω before, should be under 0.6 Ω" />
          </div>
          <button className="btn" disabled={!own.trim()} onClick={add}>
            <Plus size={16} /> Add
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** What is to go where a letter has been put. */
function PlaceSheet({ x }: { x: Extract<Lit, { t: 'place' }> }) {
  const p = useProject()
  const customer = useRole() === 'customer'
  const outside = !!p.buildings.find((b) => b.id === x.at.buildingId)?.grounds
  const set = (fn: (y: Extract<Lit, { t: 'place' }>) => Lit) => setLit((all) => all.map((y) => (y.id === x.id && y.t === 'place' ? fn(y) : y)))
  const usual = outside ? WISH_GARDEN : WISH_KINDS
  const kinds = x.kind && !usual.includes(x.kind) ? [x.kind, ...usual] : usual
  return (
    <Modal
      className="scene-ask"
      title={`What is to go at ${x.letter}?`}
      onClose={shut}
      footer={
        <>
          <button
            className="btn danger"
            onClick={() => {
              setLit((all) => all.filter((y) => y.id !== x.id))
              shut()
            }}
          >
            <Trash2 size={15} /> Take it off
          </button>
          <button className="btn primary" onClick={shut}>
            <Check size={16} /> Done
          </button>
        </>
      }
    >
      <div className="col gap12">
        <Text
          label={customer ? 'Anything to say about it' : 'What it is, or anything to say about it'}
          value={x.say ?? ''}
          onChange={(say) => set(({ say: _, ...y }) => ({ ...y, ...(say ? { say: say.slice(0, 200) } : {}) }))}
          placeholder="Such as: 450 mm from the corner"
        />
        <div className="kind-grid" role="group" aria-label="What is to go here">
          {kinds.map((k) => (
            <button key={k} type="button" className={`tray-item ${x.kind === k ? 'on' : ''}`} aria-pressed={x.kind === k} onClick={() => set(({ kind: had, ...y }) => ({ ...y, ...(had === k ? {} : { kind: k }) }))}>
              <KindIcon kind={k} color={x.kind === k ? 'var(--accent-text)' : 'var(--text)'} size={30} />
              {kindName(k)}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  )
}

/** One of its photos, as big as there is room for. Whoever is making the job can point things out on it. */
function PhotoUp({ s, id, making }: { s: ExplainStep; id: ID; making: boolean }) {
  const own = s.photos?.find((x) => x.id === id)
  const x: ScenePhoto | undefined = own ?? (s.pic === id ? { id, w: s.w, h: s.h, marks: s.marks } : undefined)
  const src = useStepPicture(x?.id)
  if (!x) return null
  const mark = (marks: ExplainStep['marks']) =>
    editScene((y) => (own ? { ...y, photos: y.photos?.map((z) => (z.id === id ? { ...z, marks } : z)) } : { ...y, marks }), { key: `marks:${id}` })
  return (
    <Modal
      wide
      className="step-sheet"
      title="Photo"
      onClose={shut}
      footer={
        <>
          {making && own && (
            <button
              className="btn danger"
              onClick={() => {
                editScene(({ photos, ...y }) => {
                  const left = photos?.filter((z) => z.id !== id) ?? []
                  return { ...y, ...(left.length ? { photos: left } : {}) }
                })
                shut()
              }}
            >
              <Trash2 size={15} /> Take it out
            </button>
          )}
          <button className="btn primary" onClick={shut}>
            <Check size={16} /> {making ? 'Done' : 'Close'}
          </button>
        </>
      }
    >
      {making && src ? <MarkPad src={src} w={x.w} h={x.h} marks={x.marks ?? []} onChange={mark} /> : <StepPicture s={{ w: x.w, h: x.h, marks: x.marks ?? [], pic: x.id }} />}
    </Modal>
  )
}
