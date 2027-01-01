// Tracing over a drawing: a photo of one, or a page of a PDF, laid under the
// plan of a storey. It is sized by tapping two places on it and saying how far
// apart they are; after that it stays put while the walls are drawn over it.

import { ChevronDown, ChevronUp, Eye, EyeOff, ImagePlus, Lock, Move, RotateCcw, RotateCw, Ruler, Trash2 } from 'lucide-react'
import { memo, useEffect, useRef, useState } from 'react'
import { whatWentWrong } from '../features/feedback'
import { bbox, levelPoints } from '../geom/geom'
import { uid } from '../model/ops'
import { useStore } from '../model/store'
import { levelOf } from '../model/storeys'
import { layDrawing, setTraceScale, shareDrawing, turnTrace } from '../model/trace'
import type { Building, Level, Underlay, Vec2 } from '../model/types'
import { isPdf, NeedsSignal, openPdf, type Pdf } from '../platform/pdf'
import { getPicture, putPicture, readPicture, type Picture } from '../platform/pictures'
import { Modal } from '../ui/kit'
import { BIG_WALL, Turn, asMetres } from '../ui/size'

/** Longer side of a drawing as it is kept, in dots: enough to read a line on it when it is zoomed into. */
const SIDE = 2400

/** The picture of a drawing: undefined while it is being fetched, null if it is not on this device. */
export function useDrawing(id: string | undefined): string | null | undefined {
  const [got, setGot] = useState<{ id: string; data: string | null }>()
  useEffect(() => {
    if (!id) return
    let on = true
    getPicture(id)
      .catch(() => undefined)
      .then((data) => void (on && setGot({ id, data: data ?? null })))
    return () => {
      on = false
    }
  }, [id])
  return id && got?.id === id ? got.data : undefined
}

/** The drawing itself, to go under the plan. */
export const Drawing = memo(function Drawing({ u }: { u: Underlay }) {
  const data = useDrawing(u.photoId)
  if (!data) return null
  return (
    <g transform={`translate(${u.x} ${u.y}) rotate(${u.turn ?? 0}) scale(${u.scale})`} pointerEvents="none" data-tracing="">
      <image href={data} x={-u.w / 2} y={-u.h / 2} width={u.w} height={u.h} opacity={u.opacity} preserveAspectRatio="none" />
    </g>
  )
})

// ───────── Choosing one ─────────

let ask: (() => void) | undefined
/** Ask for a photo or a PDF to trace over. Has to be called from a press. */
export const pickDrawing = () => ask?.()

/** The storey on show: where a drawing is to go, whatever is on show once it has been read. */
const here = () => {
  const { project, own, ui } = useStore.getState()
  return own ? undefined : { job: project?.id, b: ui.buildingId, l: ui.levelId }
}

/** Put a picture under a storey, and go on to setting its size. */
async function lay(pic: Picture, name: string, on: ReturnType<typeof here>) {
  const gone = () => !on || useStore.getState().own || useStore.getState().project?.id !== on.job
  if (gone()) throw new Error('That build was closed before the drawing had been read, so it has not been put in.')
  const id = uid()
  try {
    await putPicture(id, pic.data)
  } catch {
    throw new Error('There is no room left on this device for the drawing. Clear some space and try again.')
  }
  const st = useStore.getState()
  const at = !gone() && st.project && on ? levelOf(st.project, on.b, on.l) : undefined
  if (!at) return
  const pts = levelPoints(at.l, at.b)
  const bb = pts.length ? bbox(pts) : { minX: 0, minY: 0, maxX: 12, maxY: 8 }
  st.mutate((d) => {
    const to = levelOf(d, at.b.id, at.l.id)
    if (to) layDrawing(to.l, { id, w: pic.w, h: pic.h, name }, { x: (bb.minX + bb.maxX) / 2, y: (bb.minY + bb.maxY) / 2 }, Math.max(6, bb.maxX - bb.minX, bb.maxY - bb.minY) * 1.2)
  })
  st.setUi({ buildingId: at.b.id, levelId: at.l.id, face: 'plan', tool: 'trace', selection: null, pickWall: false, fitNonce: (st.ui.fitNonce ?? 0) + 1 })
}

/** Stands by, unseen, to take a file and show the pages of a PDF. */
export function DrawingPicker() {
  const input = useRef<HTMLInputElement>(null)
  const [pdf, setPdf] = useState<{ doc: Pdf; name: string; on: ReturnType<typeof here> }>()
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    ask = () => input.current?.click()
    return () => {
      ask = undefined
    }
  }, [])
  const work = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      useStore.getState().toast(whatWentWrong(e, 'That file could not be read.'), 6000)
    } finally {
      setBusy(false)
    }
  }
  const take = (file: File) =>
    work(async () => {
      const on = here()
      if (!isPdf(file)) return lay(await readPicture(file, SIDE, 0.82), file.name, on)
      const doc = await openPdf(file)
      if (doc.pages > 1) return setPdf({ doc, name: file.name, on })
      try {
        await lay(await doc.page(1, SIDE), file.name, on)
      } finally {
        doc.close()
      }
    })
  const shut = () => {
    pdf?.doc.close()
    setPdf(undefined)
  }
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf,.pdf"
        style={{ display: 'none' }}
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void take(file)
        }}
      />
      {busy && (
        <div className="float trace-busy" role="status">
          Reading the drawing…
        </div>
      )}
      {pdf && (
        <PdfPages
          doc={pdf.doc}
          busy={busy}
          onClose={shut}
          onUse={(n) =>
            void work(async () => {
              await lay(await pdf.doc.page(n, SIDE), `${pdf.name}, page ${n}`, pdf.on)
              shut()
            })
          }
        />
      )}
    </>
  )
}

/** A PDF often has the whole job in it: choose the page with this floor on. */
function PdfPages({ doc, busy, onUse, onClose }: { doc: Pdf; busy: boolean; onUse: (n: number) => void; onClose: () => void }) {
  const [n, setN] = useState(1)
  const [seen, setSeen] = useState<Record<number, string>>({})
  const [empty, setEmpty] = useState('This page came out empty.')
  useEffect(() => {
    if (seen[n] !== undefined) return
    let on = true
    doc
      .page(n, 900)
      .then((q) => q.data)
      .catch((e: unknown) => {
        if (on && e instanceof NeedsSignal) setEmpty(e.message)
        return ''
      })
      .then((data) => void (on && setSeen((s) => ({ ...s, [n]: data }))))
    return () => {
      on = false
    }
  }, [doc, n, seen])
  return (
    <Modal
      title="Which page?"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy || !seen[n]} onClick={() => onUse(n)}>
            Use this page
          </button>
        </>
      }
    >
      <div className="col gap8">
        <div className="pdf-page">{seen[n] ? <img src={seen[n]} alt={`Page ${n}`} /> : <span className="muted small">{seen[n] === '' ? empty : 'Reading the page…'}</span>}</div>
        <div className="row center" style={{ gap: 12 }}>
          <button className="btn" disabled={n <= 1} onClick={() => setN(n - 1)}>
            Back
          </button>
          <span className="small bold">
            Page {n} of {doc.pages}
          </span>
          <button className="btn" disabled={n >= doc.pages} onClick={() => setN(n + 1)}>
            Next
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ───────── Sizing it and putting it in place ─────────

export function TraceBar(props: {
  building: Building
  level: Level
  /** The places tapped on the drawing so far, to set its size by. */
  marks: Vec2[]
  setMarks: (m: Vec2[]) => void
  /** Its size is being set. */
  sizing: boolean
  setSizing: (on: boolean) => void
}) {
  const { building, level, marks, setMarks, sizing, setSizing } = props
  const u = level.underlay
  const { mutate, setUi, toastUndo } = useStore.getState()
  const data = useDrawing(u?.photoId)
  const [text, setText] = useState('')
  const [more, setMore] = useState(false)
  const change = (fn: (x: Underlay) => void, key?: string, over?: boolean) =>
    mutate(
      (d) => {
        const x = levelOf(d, building.id, level.id)?.l.underlay
        if (x) fn(x)
      },
      key,
      over,
    )
  const floors = building.levels.filter((l) => l.id !== level.id)
  const takeAway = () => {
    mutate((d) => {
      const l = levelOf(d, building.id, level.id)?.l
      if (l) delete l.underlay
    })
    toastUndo('Drawing taken away')
  }

  if (!u) {
    const others = floors.filter((l) => l.underlay)
    return (
      <div className="float pick-bar draw-bar trace-bar" role="group" aria-label="The drawing to trace over">
        <span>Put a drawing under this floor and draw over it. A photo of one will do, or a PDF.</span>
        <button className="btn primary sm" onClick={pickDrawing}>
          <ImagePlus size={16} /> Choose a photo or PDF
        </button>
        {others.map((l) => (
          <button
            key={l.id}
            className="btn sm"
            onClick={() =>
              mutate((d) => {
                const from = levelOf(d, building.id, l.id)
                const to = levelOf(d, building.id, level.id)
                if (from && to) shareDrawing(from.l, to.l)
              })
            }
          >
            Use the one under {l.name}
          </button>
        ))}
      </div>
    )
  }
  if (data === null)
    return (
      <div className="float pick-bar draw-bar trace-bar" role="group" aria-label="The drawing to trace over">
        <span>The drawing under this floor is not on this device. Choose it again, or take it away.</span>
        <button className="btn primary sm" onClick={pickDrawing}>
          <ImagePlus size={16} /> Choose a photo or PDF
        </button>
        <button className="btn sm" onClick={takeAway}>
          Take it away
        </button>
      </div>
    )
  if (sizing) {
    const n = asMetres(parseFloat(text.replace(',', '.')), BIG_WALL)
    const good = isFinite(n) && n >= 0.05
    const set = () => {
      if (!good || marks.length < 2) return
      change((x) => void setTraceScale(x, marks[0], marks[1], n))
      setMarks([])
      setText('')
      setSizing(false)
      setUi({ fitNonce: (useStore.getState().ui.fitNonce ?? 0) + 1 })
    }
    return (
      <div className="float pick-bar draw-bar trace-bar" role="group" aria-label="Setting the size of the drawing">
        <span>
          {marks.length === 0
            ? 'Tap one end of something you know the length of. A long wall is best — zoom in to be exact.'
            : marks.length === 1
              ? 'Now tap the other end of it.'
              : 'How long is that really? Drag either cross to put it right.'}
        </span>
        {marks.length === 2 && (
          <form
            className="row"
            style={{ gap: 6 }}
            onSubmit={(e) => {
              e.preventDefault()
              set()
            }}
          >
            <span className="with-unit trace-len">
              <input className="input" inputMode="decimal" autoFocus value={text} placeholder="e.g. 4.2" aria-label="The real distance, in metres or millimetres" onChange={(e) => setText(e.target.value)} />
              <span className="unit">{parseFloat(text) > BIG_WALL ? 'mm' : 'm'}</span>
            </span>
            <button type="submit" className="btn primary sm" disabled={!good}>
              Set the size
            </button>
          </form>
        )}
        {marks.length > 0 && (
          <button className="btn sm" onClick={() => setMarks([])}>
            Start again
          </button>
        )}
        {u.scaled ? (
          <button
            className="btn sm ghost"
            onClick={() => {
              setMarks([])
              setSizing(false)
            }}
          >
            Leave it as it was
          </button>
        ) : (
          marks.length === 0 && (
            <button className="btn sm ghost" onClick={takeAway}>
              Take it away
            </button>
          )
        )}
      </div>
    )
  }
  const spare = floors.filter((l) => !l.underlay)
  return (
    <div className="float pick-bar draw-bar trace-bar" role="group" aria-label="The drawing to trace over">
      <span>{u.hidden ? 'The drawing is hidden.' : u.loose ? 'Drag the drawing to where it goes, then lock it. Two fingers move the plan.' : 'Sized, and locked where it is. Draw the walls over it.'}</span>
      {!u.loose && !u.hidden && (
        <button className="btn primary sm" onClick={() => setUi({ tool: 'wall' })}>
          Draw walls over it
        </button>
      )}
      {u.hidden ? (
        <button className="btn primary sm" onClick={() => change((x) => void delete x.hidden)}>
          <Eye size={15} /> Show it
        </button>
      ) : (
        <button className={`btn sm ${u.loose ? 'primary' : ''}`} onClick={() => change((x) => void (x.loose ? delete x.loose : (x.loose = true)))}>
          {u.loose ? <Lock size={15} /> : <Move size={15} />} {u.loose ? 'Lock it' : 'Move it'}
        </button>
      )}
      {(u.loose || more) && !u.hidden && (
        <span className="trace-turn">
          <button className="icon-btn" aria-label="Quarter turn to the left" title="Quarter turn to the left" onClick={() => change((x) => turnTrace(x, (x.turn ?? 0) - 90))}>
            <RotateCcw size={17} />
          </button>
          <Turn value={u.turn && u.turn > 180 ? u.turn - 360 : (u.turn ?? 0)} onChange={(n, visit) => change((x) => turnTrace(x, n), `turn${level.id}:${visit}`, true)} />
          <button className="icon-btn" aria-label="Quarter turn to the right" title="Quarter turn to the right" onClick={() => change((x) => turnTrace(x, (x.turn ?? 0) + 90))}>
            <RotateCw size={17} />
          </button>
        </span>
      )}
      <button className="btn sm ghost" aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? 'Less' : 'More'} {more ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </button>
      {more && (
        <>
          {!u.hidden && (
            <>
              <label className="trace-fade">
                Faint
                <input type="range" min={0.1} max={1} step={0.05} value={u.opacity} aria-label="How strongly the drawing shows" onChange={(e) => change((x) => void (x.opacity = Number(e.target.value)), `fade${level.id}`)} />
                Strong
              </label>
              <button className="btn sm" onClick={() => change((x) => void ((x.hidden = true), delete x.loose))}>
                <EyeOff size={15} /> Hide it
              </button>
              <button
                className="btn sm"
                onClick={() => {
                  setMarks([])
                  setSizing(true)
                }}
              >
                <Ruler size={15} /> Set its size again
              </button>
            </>
          )}
          {spare.length > 0 && (
            <select
              className="input trace-floors"
              value=""
              aria-label="Use this drawing under another floor as well"
              onChange={(e) => {
                const id = e.target.value
                mutate((d) => {
                  const from = levelOf(d, building.id, level.id)
                  const to = levelOf(d, building.id, id)
                  if (from && to) shareDrawing(from.l, to.l)
                })
                setUi({ levelId: id, selection: null })
              }}
            >
              <option value="">Use it on another floor…</option>
              {spare.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          )}
          <button className="btn sm" onClick={takeAway}>
            <Trash2 size={15} /> Take it away
          </button>
        </>
      )}
    </div>
  )
}
