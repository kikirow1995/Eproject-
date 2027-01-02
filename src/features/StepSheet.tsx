// One scene of a job, on a build with nothing drawn: the picture that has just been taken, or that is there already, with what is meant
// pointed out on it, and what needs doing put in words. It is kept the moment it is finished with, so that nothing said is lost
// if the phone is put away half way through.

import { ArrowRight, Check, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { DOINGS, beginning } from '../model/explain'
import { useRole } from '../account/state'
import { uid } from '../model/ops'
import { useProject, useStore, useUi } from '../model/store'
import type { ExplainStep, Mark } from '../model/types'
import { putPicture } from '../platform/pictures'
import { typeOn } from '../ui/caret'
import { Modal } from '../ui/kit'
import { dropShot, finishExplaining, keepStep, useShot } from './explaining'
import { MarkPad, useStepPicture } from './Marks'
import './explain.css'

interface Said {
  marks: Mark[]
  name: string
  words: string
}

/** What a step says, for both of the ways of coming to one. */
function Body({ src, s, said, set }: { src: string | null | undefined; s: Pick<ExplainStep, 'w' | 'h' | 'on' | 'view'>; said: Said; set: (x: Partial<Said>) => void }) {
  const p = useStore((x) => x.project)
  const words = useRef<HTMLTextAreaElement>(null)
  const customer = useRole() === 'customer'
  const ways = DOINGS.map((d) => ({ d, says: beginning(p, d, s.on) }))
  const fresh = !said.words.trim() || ways.some((x) => x.says === said.words)
  // with a keyboard there to type on, straight to it. On a phone one would come up over the picture
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) typeOn(words.current)
  }, [])
  return (
    <div className="step-work">
      <div className="step-see">{src ? <MarkPad src={src} w={s.w} h={s.h} marks={said.marks} onChange={(marks) => set({ marks })} /> : <div className="marked" style={{ aspectRatio: `${s.w} / ${s.h}`, ['--r' as string]: s.w / s.h }} />}</div>
      <div className="step-say">
        <label className="field">
          <span>{customer ? 'What would you like done here?' : 'What needs doing'}</span>
          <textarea ref={words} className="input" rows={4} value={said.words} placeholder={customer ? 'Such as: a double socket here for the television. The cable could come up from the one below' : 'Such as: replace this cable from the fuse board to A. It is damaged'} onChange={(e) => set({ words: e.target.value })} data-tour="step-words" />
        </label>
        {fresh && (
          <div className="row wrap" style={{ gap: 6 }}>
            {ways.map((x) => (
              <button
                key={x.d}
                type="button"
                className={`chip ${said.words === x.says ? 'on' : ''}`}
                onClick={() => {
                  set({ words: x.says })
                  const el = words.current
                  el?.focus()
                  requestAnimationFrame(() => el?.setSelectionRange(x.says.length, x.says.length))
                }}
              >
                {x.d}
              </button>
            ))}
          </div>
        )}
        {/* the app fills this in for whatever is on the drawing: it is only there to be put right */}
        <label className="field">
          <span>What it is</span>
          <input className="input" value={said.name} placeholder={s.view === 'photo' ? 'Such as: the old fuse board' : 'Such as: the cable to the kitchen light'} onChange={(e) => set({ name: e.target.value })} data-tour="step-name" />
        </label>
      </div>
    </div>
  )
}

/** The picture that has just been taken. */
export default function StepSheet() {
  const shot = useShot((s) => s.shot)!
  const p = useProject()
  const ui = useUi()
  const [said, setSaid] = useState<Said>({ marks: shot.marks, name: shot.name ?? '', words: '' })
  const [busy, setBusy] = useState(false)
  const there = p.explains?.find((e) => e.id === ui.explaining?.id)?.steps.length ?? 0
  const n = (ui.explaining?.at ?? there) + 1
  /** On the drawing, the next one is a tap away. */
  const drawing = ui.tab === 'model' && ui.tool === 'explain'
  const keep = async (more: boolean) => {
    setBusy(true)
    try {
      const pic = uid()
      await putPicture(pic, shot.pic.data)
      const { marks: _m, name: _n, pic: x, ...rest } = shot
      const name = said.name.trim()
      keepStep({ id: uid(), pic, w: x.w, h: x.h, ...rest, ...(name ? { name } : {}), marks: said.marks, words: said.words.trim() })
      dropShot()
      if (!more) finishExplaining()
    } catch {
      setBusy(false)
      useStore.getState().toast('This device is out of space, so the picture was not kept. Clear some space and try again.')
    }
  }
  return (
    <Modal
      wide
      className="step-sheet"
      title={`Step ${n}`}
      dirty={!!said.words.trim()}
      onClose={dropShot}
      footer={
        <>
          <button className={`btn ${drawing ? '' : 'primary'}`} disabled={busy} onClick={() => void keep(false)} data-tour="step-finish">
            <Check size={16} /> {drawing ? 'Finish' : 'Save'}
          </button>
          {drawing && (
            <button className="btn primary" disabled={busy} onClick={() => void keep(true)} data-tour="step-next">
              Next step <ArrowRight size={16} />
            </button>
          )}
        </>
      }
    >
      <Body src={shot.pic.data} s={{ w: shot.pic.w, h: shot.pic.h, on: shot.on, view: shot.view }} said={said} set={(x) => setSaid({ ...said, ...x })} />
    </Modal>
  )
}

/** One that is there already, to be put another way. */
export function EditStep({ s, title, onSave, onClose, onDrop }: { s: ExplainStep; title: string; onSave: (x: Pick<ExplainStep, 'marks' | 'words' | 'name'>) => void; onClose: () => void; onDrop?: () => void }) {
  const src = useStepPicture(s.pic)
  const [said, setSaid] = useState<Said>({ marks: s.marks, name: s.name ?? '', words: s.words })
  const [moved, setMoved] = useState(false)
  return (
    <Modal
      wide
      className="step-sheet"
      title={title}
      dirty={moved}
      onClose={onClose}
      footer={
        <>
          {onDrop && (
            <button className="btn danger" onClick={onDrop}>
              <Trash2 size={15} /> Take it out
            </button>
          )}
          <button className="btn primary" onClick={() => onSave({ marks: said.marks, words: said.words.trim(), name: said.name.trim() || undefined })}>
            <Check size={16} /> Save
          </button>
        </>
      }
    >
      <Body
        src={src}
        s={s}
        said={said}
        set={(x) => {
          setMoved(true)
          setSaid({ ...said, ...x })
        }}
      />
    </Modal>
  )
}
