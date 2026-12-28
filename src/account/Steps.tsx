// What a customer shows with what they ask for, one picture at a time: a photo, or a picture taken on their build. Any of them
// pressed can have something pointed out on it, and be put in words.

import { Box, Camera } from 'lucide-react'
import { useState } from 'react'
import { Frame, PhotoStep } from '../features/Frames'
import { EditStep } from '../features/StepSheet'
import { sayIt } from '../model/explain'
import { nowIso, uid } from '../model/ops'
import { useStore } from '../model/store'
import type { Explain, ExplainStep } from '../model/types'
import { putPicture, readPicture } from '../platform/pictures'

const MOST = 60

export function Steps({ e, set, more, onPdf, wrong }: { e: Explain | undefined; set: (e: Explain | undefined) => void; /** To their build, to take more of them there. */ more?: () => void; onPdf: (files: File[]) => void; /** It is about something that has gone wrong, and not something they want. */ wrong?: boolean }) {
  const [at, setAt] = useState<ExplainStep>()
  const [busy, setBusy] = useState(false)
  const steps = e?.steps ?? []
  const n = at ? steps.findIndex((s) => s.id === at.id) : -1
  const put = (next: ExplainStep[]) => set(next.length ? { ...(e ?? { id: uid(), name: '', created: nowIso() }), steps: next } : undefined)
  const add = async (files: File[]) => {
    const pdfs = files.filter((f) => f.type === 'application/pdf')
    if (pdfs.length) onPdf(pdfs)
    const { toast } = useStore.getState()
    const pictures = files.filter((f) => f.type !== 'application/pdf').slice(0, MOST - steps.length)
    const made: ExplainStep[] = []
    setBusy(true)
    for (const f of pictures)
      try {
        const pic = await readPicture(f, 1600, 0.82)
        const id = uid()
        await putPicture(id, pic.data)
        made.push({ id: uid(), pic: id, w: pic.w, h: pic.h, view: 'photo', marks: [], words: '' })
      } catch {
        toast(`${f.name} could not be read as a picture.`)
      }
    setBusy(false)
    if (!made.length) return
    put([...steps, ...made])
    // one by itself: straight on to pointing at what is meant
    if (made.length === 1) setAt(made[0])
  }
  const drawn = steps.some((s) => s.view !== 'photo')
  const say = `say what ${wrong ? 'is wrong' : 'you would like'}.`
  return (
    <div className="col gap8" data-tour="ask-steps">
      <div className="label">{drawn ? 'Step by step' : 'Photos'}</div>
      {steps.length > 0 && (
        <div className="step-film told">
          {steps.map((s, i) => (
            <Frame key={s.id} s={s} n={i + 1} onClick={() => setAt(s)} />
          ))}
        </div>
      )}
      <div className="row wrap" style={{ gap: 8 }}>
        <PhotoStep className={`btn ${busy ? 'busy' : ''}`} icon={<Camera size={16} />} label={busy ? 'One moment…' : steps.length ? 'Add another photo' : 'Add a photo'} many pdf onFiles={(f) => void add(f)} />
        {more && (
          <button className="btn" onClick={more}>
            <Box size={16} /> Take one in 3D
          </button>
        )}
      </div>
      <div className="tiny faint">{steps.length ? `Press one to point at something in it and ${say}` : `On each one you can point at what you mean and ${say}`}</div>
      {at && (
        <EditStep
          key={at.id}
          s={at}
          title={n < 0 ? 'Photo' : steps.length > 1 ? `${n + 1} of ${steps.length}` : at.view === 'photo' ? 'Photo' : 'Step 1'}
          onClose={() => setAt(undefined)}
          onSave={(x) => {
            put(steps.map((s) => (s.id === at.id ? sayIt(s, x) : s)))
            setAt(undefined)
          }}
          onDrop={() => {
            put(steps.filter((s) => s.id !== at.id))
            setAt(undefined)
          }}
        />
      )}
    </div>
  )
}
