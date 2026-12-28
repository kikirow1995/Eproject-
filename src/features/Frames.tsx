// Going through something that has been explained step by step: the picture of each step with what is meant pointed out on it,
// what it is, and what needs doing. The same for one on a job, and for one that has come with what a customer asks for.

import { ArrowLeft, ArrowRight, Check, Plus } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { VIEW, stepName } from '../model/explain'
import type { ExplainStep } from '../model/types'
import { Modal } from '../ui/kit'
import { StepPicture } from './Marks'
import './explain.css'

export function Frames({
  name,
  steps,
  i,
  go,
  onClose,
  still,
  acts,
  add,
  end,
  children,
}: {
  /** What the whole of it has been called, if it has. */
  name: string
  steps: readonly ExplainStep[]
  i: number
  go: (i: number) => void
  onClose: () => void
  /** Something is up over it, so that the arrow keys are not for this. */
  still?: boolean
  /** What can be done with the step that is up. */
  acts?: ReactNode
  /** After the last of the small pictures. */
  add?: ReactNode
  /** The button on the last of them, in the place of Close: what it has all been gone through for. */
  end?: ReactNode
  /** Under it all. */
  children?: ReactNode
}) {
  const n = steps.length
  const s = steps[i]
  const film = useRef<HTMLDivElement>(null)
  const to = (x: number) => x >= 0 && x < n && go(x)
  useEffect(() => {
    // along its own row only: the page it is on stays where it is
    const [row, on] = [film.current, film.current?.querySelector<HTMLElement>('[aria-current]')]
    if (row && on) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' })
  }, [i, n])
  useEffect(() => {
    const onKey = (k: KeyboardEvent) => {
      if (still || (k.target as HTMLElement | null)?.closest('input, textarea, select') || (k.key !== 'ArrowRight' && k.key !== 'ArrowLeft')) return
      k.preventDefault()
      to(k.key === 'ArrowRight' ? i + 1 : i - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return (
    <Modal
      wide
      className="explain-play"
      title={name.trim() || `Step ${i + 1} of ${n}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" disabled={!i} onClick={() => to(i - 1)}>
            <ArrowLeft size={16} /> Back
          </button>
          <span className="step-n" aria-live="polite">
            {!!name.trim() && `${i + 1} of ${n}`}
          </span>
          {i < n - 1 ? (
            <button className="btn primary" onClick={() => to(i + 1)} data-tour="explain-next">
              Next <ArrowRight size={16} />
            </button>
          ) : (
            end || (
              <button className="btn primary" onClick={onClose}>
                <Check size={16} /> Close
              </button>
            )
          )}
        </>
      }
    >
      <div className="step-work">
        <div className="step-see">
          <StepPicture key={s.pic} s={s} />
        </div>
        <div className="step-say">
          <div className="step-head">
            <b className="grow">{stepName(s)}</b>
            {!!s.name?.trim() && <span className="chip">{VIEW[s.view]}</span>}
          </div>
          {s.words ? <div className="step-words">{s.words}</div> : !s.marks.length && <div className="step-words faint">Nothing written for this one.</div>}
          {acts}
        </div>
      </div>
      {(n > 1 || add) && (
        <div className="step-film" ref={film}>
          {steps.map((x, j) => (
            <Frame key={x.id} s={x} n={j + 1} on={j === i} onClick={() => go(j)} />
          ))}
          {add}
        </div>
      )}
      {children}
    </Modal>
  )
}

/** One of them, small. */
export const Frame = ({ s, n, on, onClick }: { s: ExplainStep; n: number; on?: boolean; onClick: () => void }) => (
  <button type="button" className={`film-one ${s.done ? 'done' : ''}`} aria-current={on || undefined} onClick={onClick} aria-label={`Step ${n}: ${stepName(s)}`} title={s.words || stepName(s)}>
    <StepPicture s={s} small />
    <span className="film-n">{s.done ? <Check size={12} /> : n}</span>
  </button>
)

/** A step that is a photo: off the camera, or one that was taken before. */
export function PhotoStep({ label, title = 'Add a photo', className = 'btn sm', many, pdf, onFiles, icon }: { label?: string; title?: string; className?: string; many?: boolean; /** A PDF will do as well. */ pdf?: boolean; onFiles: (files: File[]) => void; icon?: ReactNode }) {
  return (
    <label className={`${className} photo-add`} title={title}>
      {icon ?? <Plus size={label ? 15 : 20} />} {label}
      <input
        type="file"
        accept={pdf ? 'image/*,application/pdf' : 'image/*'}
        multiple={many}
        aria-label={label ?? title}
        onChange={(x) => {
          const files = [...(x.target.files ?? [])]
          x.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </label>
  )
}
