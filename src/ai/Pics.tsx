// Saying what each picture is: which room a photo is of, which floor a plan is, and anything to point out in it. One press names a
// photo and goes on to the next that has no name, so that a house full of them takes no time.

import { PencilRuler, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../model/store'
import { Modal, Seg, Text } from '../ui/kit'
import { about, drop, pictureFor } from './attach'
import { namesFor } from './names'
import { type Att, type PicKind, useAi } from './state'

export function Pics({ at, onClose, onDraw }: { at: number; onClose: () => void; onDraw: (att: Att) => void }) {
  const pics = useAi((s) => s.draft.pics)
  const project = useStore((s) => s.project)
  const [key, setKey] = useState(pics[at]?.key)
  const [src, setSrc] = useState<{ key: string; data?: string }>()
  const moving = useRef<ReturnType<typeof setTimeout>>(undefined)
  const n = Math.max(0, pics.findIndex((p) => p.key === key))
  const p = pics[n] as Att | undefined
  const gone = !p
  useEffect(() => {
    if (gone) onClose()
  }, [gone, onClose])
  useEffect(() => {
    let on = true
    if (p) void pictureFor(p.key).then((data) => on && setSrc({ key: p.key, data }))
    return () => void (on = false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.key])
  useEffect(() => () => clearTimeout(moving.current), [])
  const drawn = useMemo(() => (project?.shared ? [] : (project?.buildings.flatMap((b) => b.levels.flatMap((l) => l.rooms.map((r) => r.name))) ?? [])), [project])
  const kind = p?.kind
  const names = useMemo(() => (kind ? namesFor(kind, [...pics].reverse().filter((x) => x.kind === kind && x.label).map((x) => x.label), drawn) : []), [kind, pics, drawn])
  if (!p) return null
  const go = (to: Att | undefined) => {
    clearTimeout(moving.current)
    if (to) setKey(to.key)
  }
  const name = (label: string) => {
    about(p.key, { label: p.label === label ? '' : label })
    // on to the next one with no name, once this one has been seen to have got it
    const next = [...pics.slice(n + 1), ...pics.slice(0, n)].find((x) => !x.label && x.kind === p.kind)
    clearTimeout(moving.current)
    if (p.label !== label && next) moving.current = setTimeout(() => setKey(next.key), 260)
  }
  const last = n === pics.length - 1
  return (
    <Modal
      title={pics.length > 1 ? `Picture ${n + 1} of ${pics.length}` : 'What is it?'}
      onClose={onClose}
      wide
      className="ai-about"
      footer={
        <>
          <button type="button" className="btn" onClick={() => void drop([p.key]).then(() => go(pics[n + 1] ?? pics[n - 1]))} title="Take it off">
            <Trash2 size={16} /> Take off
          </button>
          <span className="grow" />
          {pics.length > 1 && (
            <button type="button" className="btn" disabled={!n} onClick={() => go(pics[n - 1])}>
              Back
            </button>
          )}
          <button type="button" className="btn primary" onClick={() => (last ? onClose() : go(pics[n + 1]))}>
            {last ? 'Done' : 'Next'}
          </button>
        </>
      }
    >
      <div className="ai-about-in">
        <div className="col gap8">
          <div className="ai-big">
            <img src={(src?.key === p.key && src.data) || p.thumb} alt={p.label || p.name} />
          </div>
          {pics.length > 1 && (
            <div className="ai-row" role="tablist" aria-label="The pictures">
              {pics.map((x, i) => (
                <button key={x.key} type="button" role="tab" aria-selected={x.key === p.key} aria-label={x.label || `Picture ${i + 1}`} className={x.key === p.key ? 'on' : ''} onClick={() => go(x)}>
                  <img src={x.thumb} alt="" />
                  {x.label && <i />}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="col gap12">
          {p.kind === 'sketch' || p.kind === 'view' ? (
            <b>{p.kind === 'sketch' ? `${p.label}, drawn by hand` : `What was on the screen: ${p.label.toLowerCase()}`}</b>
          ) : (
            <Seg<PicKind>
              value={p.kind === 'plan' ? 'plan' : 'photo'}
              onChange={(k) => about(p.key, { kind: k, label: '' })}
              options={[
                { value: 'photo', label: 'Photo' },
                { value: 'plan', label: 'Floor plan' },
              ]}
            />
          )}
          {p.sketch && (
            <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => onDraw(p)}>
              <PencilRuler size={16} /> Change the drawing
            </button>
          )}
          {(p.kind === 'photo' || p.kind === 'plan' || p.kind === 'page') && (
            <div className="col gap8">
              <Text label={p.kind === 'photo' ? 'Which room it is' : 'Which floor it is'} value={p.label} onChange={(label) => about(p.key, { label: label.slice(0, 80) })} placeholder={p.kind === 'photo' ? 'Kitchen' : 'Ground floor'} />
              <div className="ai-names">
                {names.map((x) => (
                  <button key={x} type="button" className={x === p.label ? 'on' : ''} onClick={() => name(x)}>
                    {x}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Text
            label="Anything to know about it"
            value={p.note}
            onChange={(note) => about(p.key, { note: note.slice(0, 1900) })}
            area
            rows={2}
            placeholder={p.kind === 'photo' ? 'The socket behind the sofa is dead. This wall is 3.4 m' : 'The lounge is 4.2 by 3.6 m. The wall by the stairs has gone'}
          />
        </div>
      </div>
    </Modal>
  )
}
