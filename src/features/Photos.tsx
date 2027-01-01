// Photos of the job: added from the panel of whatever they are of, looked at full size, drawn on,
// and all of them together in one place.

import { ArrowUpRight, Camera, Check, ChevronLeft, ChevronRight, Circle, Download, EyeOff, ImageOff, Images, MapPin, Pencil, Trash2, Undo2, X } from 'lucide-react'
import { memo, useEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react'
import { createPortal } from 'react-dom'
import { downloadBlob, safeName } from '../model/actions'
import { hasWords } from '../model/arrange'
import { uid } from '../model/ops'
import { addPhoto, editPhoto, photoSubject, photosOn, removePhoto } from '../model/photos'
import { putIn, readOnly, useProject, useStore } from '../model/store'
import type { ID, Photo, Project } from '../model/types'
import { useKept } from '../platform/kept'
import { getPicture, getThumb, putPicture, readPicture } from '../platform/pictures'
import { FindBox, Pick, Under } from '../ui/Arrange'
import { useNear } from '../ui/near'
import { Empty, Seg, Text, Toggle, useLayer } from '../ui/kit'
import { useSought } from './jobs'
import './work.css'

const act = () => useStore.getState()
type On = Photo['on']

/** Read pictures in, keep them, and pin them to what they are of. */
export async function takeIn(files: FileList | File[] | null, on: On) {
  const all = [...(files ?? [])]
  // the job they are of, wherever the screen has got to by the time they have been read
  const job = act().project
  if (!all.length || !job) return
  const { toast } = act()
  if (all.length > 1) toast(`Adding ${all.length} photos…`)
  let bad = 0
  let full = false
  let gone = false
  let n = 0
  for (const f of all) {
    try {
      const pic = await readPicture(f)
      const id = uid()
      try {
        await putPicture(id, pic.data)
      } catch {
        full = true
        break
      }
      const add = (d: Project) => void addPhoto(d, { id, w: pic.w, h: pic.h, on })
      if (act().project?.id === job.id && !act().own) act().mutate(add)
      else if (!(await putIn(job.id, add))) {
        gone = true
        break
      }
      n++
    } catch {
      bad++
    }
  }
  if (full) toast('This device is out of space, so the photo was not kept. Clear some space and try again.')
  else if (gone) toast(`${job.name} is not on this device any more, so the photos have not been kept.`)
  else if (bad) toast(bad === 1 ? 'One file could not be read as a picture.' : `${bad} files could not be read as pictures.`)
  else if (n > 1 || (n && act().project?.id !== job.id)) toast(`${n === 1 ? 'Photo' : `${n} photos`} added${act().project?.id === job.id ? '' : ` to ${job.name}`}`)
}

/** The button that takes a photo, or chooses one already taken. */
export function AddPhoto({ on, label = 'Add photo', className = 'btn' }: { on: On; label?: string; className?: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <label className={`${className} photo-add ${busy ? 'busy' : ''}`}>
      <Camera size={16} /> {busy ? 'Adding…' : label}
      <input
        type="file"
        accept="image/*"
        multiple
        disabled={busy}
        onChange={(e) => {
          const files = e.target.files ? [...e.target.files] : []
          e.target.value = ''
          setBusy(true)
          void takeIn(files, on).finally(() => setBusy(false))
        }}
      />
    </label>
  )
}

/** A photo as it is in a list. The picture is only read, and made small the first time, once it is nearly on the screen: a big job has hundreds. */
export function Thumb({ x, onClick }: { x: Photo; onClick: () => void }) {
  const [box, near] = useNear<HTMLButtonElement>()
  const [src, setSrc] = useState<string | null>()
  useEffect(() => {
    if (!near) return
    let live = true
    void getThumb(x.id).then((d) => live && setSrc(d ?? null))
    return () => {
      live = false
    }
  }, [x.id, near])
  return (
    <button ref={box} className="photo-thumb" onClick={onClick} aria-label={x.caption ? `Photo: ${x.caption}` : 'Photo'}>
      {src ? <img src={src} alt="" loading="lazy" /> : <span className="photo-none">{src === null && <ImageOff size={18} />}</span>}
      {x.private && (
        <span className="photo-flag" title="Kept out of the client's copy">
          <EyeOff size={12} />
        </span>
      )}
      {x.caption && <span className="photo-cap">{x.caption}</span>}
    </button>
  )
}

/** The photos of one thing, in that thing's own panel. `add` false: only to be looked at there. */
export function PhotosOn({ on, title = true, add = true }: { on: On; title?: boolean; add?: boolean }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const [open, setOpen] = useState<ID>()
  const list = photosOn(p, on)
  if ((ro || !add) && !list.length) return null
  return (
    <div className="photos-on">
      {title && (
        <div className="section-title" style={{ margin: '6px 0 2px' }}>
          Photos{list.length ? ` · ${list.length}` : ''}
        </div>
      )}
      <div className="photo-row">
        {list.map((x) => (
          <Thumb key={x.id} x={x} onClick={() => setOpen(x.id)} />
        ))}
        {!ro && add && <AddPhoto on={on} className={list.length ? 'btn photo-tile' : 'btn'} />}
      </div>
      {open && <PhotoViewer ids={list.map((x) => x.id)} at={open} onClose={() => setOpen(undefined)} />}
    </div>
  )
}

/** One made once: to ask for the words of a day by its options each time takes thirty times as long, and every photo is asked at each letter typed to find one. */
const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const when = (iso: string) => {
  const d = new Date(iso)
  return isNaN(d.getTime()) ? String(d) : day.format(d)
}

/** One photo, as large as the screen allows, with the others a swipe away. */
export function PhotoViewer({ ids, at, onClose }: { ids: ID[]; at: ID; onClose: () => void }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const [id, setId] = useState(at)
  const [src, setSrc] = useState<string | null>()
  const [marking, setMarking] = useState(false)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  // drawing on one gives it a new id: carry on from the one that took its place
  const list = useMemo(() => (p.photos ?? []).filter((x) => ids.includes(x.id) || x.id === id), [p.photos, ids, id])
  const i = list.findIndex((x) => x.id === id)
  const x = list[i]
  useEffect(() => {
    let live = true
    setSrc(undefined)
    void getPicture(id).then((d) => live && setSrc(d ?? null))
    return () => {
      live = false
    }
  }, [id])
  useEffect(() => {
    if (!x) onClose()
  }, [x, onClose])
  const step = (n: number) => {
    const to = list[i + n]
    if (to) setId(to.id)
  }
  useEffect(() => box.current?.focus({ preventScroll: true }), [])
  useLayer((e) => {
    // with the words being typed the key only leaves the box. The Back of a phone puts the photo away
    if (e.isTrusted && box.current?.querySelector('input[type=text]:focus')) box.current.focus({ preventScroll: true })
    else onClose()
  })
  if (!x) return null
  const about = photoSubject(p, x.on)
  const edit = (fn: (q: Photo) => void, key?: string) => act().mutate((d) => editPhoto(d, x.id, fn), key)

  return createPortal(
    <div
      ref={box}
      className="photo-view"
      role="dialog"
      aria-modal="true"
      aria-label="Photo"
      tabIndex={-1}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (marking || (e.target as HTMLElement).tagName === 'INPUT') return
        if (e.key === 'ArrowLeft') step(-1)
        else if (e.key === 'ArrowRight') step(1)
      }}
    >
      {marking && src ? (
        <MarkUp
          src={src}
          onClose={() => setMarking(false)}
          onSave={async (pic) => {
            // the marked one is a new picture, so that taking the change back brings the clean one back
            const next = uid()
            try {
              await putPicture(next, pic.data)
            } catch {
              return act().toast('This device is out of space, so the marks were not kept.')
            }
            edit((q) => {
              q.id = next
              q.w = pic.w
              q.h = pic.h
            })
            setId(next)
            setMarking(false)
          }}
        />
      ) : (
        <>
          <div className="photo-bar">
            <span className="grow ellipsis">
              <b>{x.on.t === 'job' ? 'The build' : (about?.name ?? 'Photo')}</b>
              <span className="photo-sub">{[x.on.t === 'job' ? '' : about?.where, when(x.created), list.length > 1 ? `${i + 1} of ${list.length}` : ''].filter(Boolean).join(' · ')}</span>
            </span>
            <button className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={22} />
            </button>
          </div>
          <div
            className="photo-stage"
            onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
            onPointerUp={(e) => {
              const s = swipe.current
              swipe.current = null
              if (s && Math.abs(e.clientX - s.x) > 50 && Math.abs(e.clientX - s.x) > Math.abs(e.clientY - s.y) * 1.5) step(e.clientX < s.x ? 1 : -1)
            }}
          >
            {src && <img src={src} alt={x.caption ?? ''} draggable={false} />}
            {src === null && (
              <div className="photo-missing">
                <ImageOff size={30} />
                This picture is not on this device.
              </div>
            )}
            {i > 0 && (
              <button className="photo-step prev" onClick={() => step(-1)} aria-label="Previous photo">
                <ChevronLeft size={26} />
              </button>
            )}
            {i < list.length - 1 && (
              <button className="photo-step next" onClick={() => step(1)} aria-label="Next photo">
                <ChevronRight size={26} />
              </button>
            )}
          </div>
          <div className="photo-foot">
            {ro ? x.caption && <p>{x.caption}</p> : <Text label="What it shows" value={x.caption} placeholder="Such as: borrowed neutral at the landing switch" onChange={(v) => edit((q) => void (v ? (q.caption = v) : delete q.caption), `cap${x.id}`)} />}
            {!ro && <Toggle label="Keep out of the client's copy" checked={!!x.private} onChange={(v) => edit((q) => void (v ? (q.private = true) : delete q.private))} />}
            <div className="row wrap gap8">
              {about?.target && (
                <button
                  className="btn"
                  onClick={() => {
                    onClose()
                    act().goTo(about.target!)
                  }}
                >
                  <MapPin size={16} /> Show me where
                </button>
              )}
              {!ro && src && (
                <button className="btn" onClick={() => setMarking(true)}>
                  <Pencil size={16} /> Draw on it
                </button>
              )}
              {src && (
                <button className="btn" onClick={() => void fetch(src).then(async (r) => downloadBlob(await r.blob(), `${safeName(x.caption || about?.name || p.name).slice(0, 60)}.jpg`))}>
                  <Download size={16} /> Save
                </button>
              )}
              {!ro && (
                <button
                  className="btn danger"
                  onClick={() => {
                    const next = list[i + 1] ?? list[i - 1]
                    act().mutate((d) => removePhoto(d, x.id))
                    act().toastUndo('Photo deleted')
                    if (next) setId(next.id)
                    else onClose()
                  }}
                >
                  <Trash2 size={16} /> Delete
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>,
    document.body,
  )
}

type Mark = { t: 'pen' | 'arrow' | 'ring'; c: string; pts: { x: number; y: number }[] }
const PENS = ['#ff2d2d', '#ffd400', '#ffffff', '#101418']

/** Draw on a photo: a line, an arrow or a ring round something, in a colour that shows up. */
function MarkUp({ src, onSave, onClose }: { src: string; onSave: (pic: { data: string; w: number; h: number }) => Promise<void> | void; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const img = useRef<HTMLImageElement | null>(null)
  const [marks, setMarks] = useState<Mark[]>([])
  const [tool, setTool] = useState<Mark['t']>('arrow')
  const [colour, setColour] = useState(PENS[0])
  const live = useRef<Mark | null>(null)
  const [ready, setReady] = useState(false)
  const [saving, setSaving] = useState(false)
  // what has been drawn is nowhere else, and nothing brings it back
  const [asking, setAsking] = useState(false)
  const leave = () => (marks.length ? setAsking(true) : onClose())
  useLayer(() => (asking ? setAsking(false) : leave()))

  useEffect(() => {
    const el = new Image()
    el.onload = () => {
      img.current = el
      setReady(true)
    }
    el.src = src
  }, [src])

  const paint = (all: Mark[]) => {
    const c = canvas.current
    const g = c?.getContext('2d')
    const el = img.current
    if (!c || !g || !el) return
    if (c.width !== el.naturalWidth) {
      c.width = el.naturalWidth
      c.height = el.naturalHeight
    }
    g.drawImage(el, 0, 0)
    const w = Math.max(4, Math.round(Math.max(c.width, c.height) / 190))
    g.lineCap = g.lineJoin = 'round'
    for (const m of all) {
      const a = m.pts[0]
      const b = m.pts[m.pts.length - 1]
      // an edge the other way, dark or light, so that it shows on any background
      for (const [colour, width] of [[m.c === '#101418' ? 'rgba(255,255,255,.75)' : 'rgba(0,0,0,.55)', w * 1.8], [m.c, w]] as const) {
        g.strokeStyle = colour
        g.lineWidth = width
        g.beginPath()
        if (m.t === 'pen') m.pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)))
        else if (m.t === 'ring') g.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(2, Math.abs(b.x - a.x) / 2), Math.max(2, Math.abs(b.y - a.y) / 2), 0, 0, Math.PI * 2)
        else {
          const dir = Math.atan2(b.y - a.y, b.x - a.x)
          const head = Math.min(w * 6, Math.hypot(b.x - a.x, b.y - a.y) * 0.6)
          g.moveTo(a.x, a.y)
          g.lineTo(b.x, b.y)
          for (const s of [-1, 1]) {
            g.moveTo(b.x, b.y)
            g.lineTo(b.x - Math.cos(dir + s * 0.5) * head, b.y - Math.sin(dir + s * 0.5) * head)
          }
        }
        g.stroke()
      }
    }
  }
  useEffect(() => paint(marks), [marks, ready])

  const at = (e: PE) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * canvas.current!.width, y: ((e.clientY - r.top) / r.height) * canvas.current!.height }
  }
  return (
    <>
      <div className="photo-bar">
        <button className="btn ghost" onClick={leave}>
          Cancel
        </button>
        <span className="grow" />
        <button className="btn" disabled={!marks.length} onClick={() => setMarks((m) => m.slice(0, -1))}>
          <Undo2 size={16} /> Undo
        </button>
        <button
          className="btn primary"
          disabled={!marks.length || saving}
          onClick={() => {
            const c = canvas.current!
            setSaving(true)
            void Promise.resolve(onSave({ data: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height })).finally(() => setSaving(false))
          }}
        >
          <Check size={16} /> Done
        </button>
      </div>
      <div className="photo-stage marking">
        <canvas
          ref={canvas}
          onPointerDown={(e) => {
            e.preventDefault()
            e.currentTarget.setPointerCapture(e.pointerId)
            live.current = { t: tool, c: colour, pts: [at(e)] }
            // drawing on is going back to it
            setAsking(false)
          }}
          onPointerMove={(e) => {
            const m = live.current
            if (!m) return
            m.pts = m.t === 'pen' ? [...m.pts, at(e)] : [m.pts[0], at(e)]
            paint([...marks, m])
          }}
          onPointerUp={() => {
            const m = live.current
            live.current = null
            const [a, b] = m ? [m.pts[0], m.pts[m.pts.length - 1]] : []
            // a tap without a drag is not a mark
            if (m && a && b && (m.t === 'pen' ? m.pts.length > 2 : Math.hypot(b.x - a.x, b.y - a.y) > 12)) setMarks((all) => [...all, m])
            else paint(marks)
          }}
          onPointerCancel={() => {
            live.current = null
            paint(marks)
          }}
        />
      </div>
      {asking ? (
        <div className="photo-foot pens" role="alert">
          <b style={{ flexBasis: '100%', textAlign: 'center' }}>This has not been saved.</b>
          <button className="btn" onClick={onClose}>
            Close without saving
          </button>
          <button className="btn primary" onClick={() => setAsking(false)}>
            Go back to it
          </button>
        </div>
      ) : (
        <div className="photo-foot pens">
          <Seg
            value={tool}
            onChange={setTool}
            options={[
              { value: 'arrow', label: <span className="pen-opt"><ArrowUpRight size={17} /> Arrow</span> },
              { value: 'ring', label: <span className="pen-opt"><Circle size={16} /> Ring</span> },
              { value: 'pen', label: <span className="pen-opt"><Pencil size={15} /> Pen</span> },
            ]}
          />
          <div className="row gap8">
            {PENS.map((c, i) => (
              <button key={c} className={`pen-dot ${c === colour ? 'on' : ''}`} style={{ background: c }} onClick={() => setColour(c)} aria-label={['Red', 'Yellow', 'White', 'Black'][i]} />
            ))}
          </div>
        </div>
      )}
    </>
  )
}

/** One in the list of them all. The ones that stay on the page while others come and go are left as they are. */
const Tile = memo(function Tile({ x, onOpen }: { x: Photo; onOpen: (id: ID) => void }) {
  return <Thumb x={x} onClick={() => onOpen(x.id)} />
})

type PhotosBy = 'date' | 'place'

/** Every photo on the job. */
export function PhotosView() {
  const p = useProject()
  const ro = useStore(readOnly)
  const [by, setBy] = useKept<PhotosBy>('photos-by', 'date', ['date', 'place'])
  const [order, setOrder] = useKept<'new' | 'old'>('photos-order', 'new', ['new', 'old'])
  const [typed, setTyped] = useState('')
  const [open, setOpen] = useState<ID>()
  const all = p.photos ?? []
  // looked for by name: it is up as soon as the page is
  const sought = useSought((s) => s.id)
  useEffect(() => {
    if (!sought || !p.photos?.some((x) => x.id === sought)) return
    useSought.setState({ id: undefined })
    setOpen(sought)
  }, [sought, p.photos])
  const groups = useMemo(() => {
    const m = new Map<string, Photo[]>()
    const found = (p.photos ?? []).filter((x) => {
      if (!typed.trim()) return true
      const s = x.on.t === 'job' ? undefined : photoSubject(p, x.on)
      return hasWords(typed, [x.caption, s?.name, s?.where, when(x.created)].filter(Boolean).join(' '))
    })
    for (const x of found.sort((a, b) => (order === 'new' ? b.created.localeCompare(a.created) : a.created.localeCompare(b.created)))) {
      const s = by === 'place' && x.on.t !== 'job' ? photoSubject(p, x.on) : undefined
      const k = by === 'date' ? when(x.created) : x.on.t === 'job' ? 'The build as a whole' : [s?.where, s?.name].filter(Boolean).join(' · ') || 'The build as a whole'
      if (m.has(k)) m.get(k)!.push(x)
      else m.set(k, [x])
    }
    const out = [...m]
    return by === 'place' ? out.sort((a, b) => a[0].localeCompare(b[0], 'en-GB', { numeric: true })) : out
  }, [p, by, order, typed])
  return (
    <>
      <div className="row wrap">
        <div className="grow muted small">{all.length === 1 ? '1 photo' : all.length ? `${all.length} photos` : ''}</div>
        {!ro && <AddPhoto on={{ t: 'job' }} className="btn primary" />}
      </div>
      {all.length === 0 ? (
        <Empty icon={<Images size={30} />} title="No photos yet" text={ro ? 'There are none with this copy.' : 'Add one here for the build as a whole, or from the panel of any room, item, board, cable, note or observation so that it stays with it. Photos of a coded observation are printed with the report.'} />
      ) : (
        <>
          {all.length > 6 && <FindBox value={typed} onChange={setTyped} placeholder="What it shows, a room, a day…" label="Search the photos" />}
          <div className="arr">
            <Pick<PhotosBy>
              label="Show by"
              value={by}
              onChange={setBy}
              options={[
                { value: 'date', label: 'The day' },
                { value: 'place', label: 'What it is of' },
              ]}
            />
            <Pick
              label="Order"
              value={order}
              onChange={setOrder}
              options={[
                { value: 'new', label: 'Newest first' },
                { value: 'old', label: 'Oldest first' },
              ]}
            />
          </div>
          {groups.map(([k, list]) => (
            <Under key={`${by}:${k}`} label={k} n={list.length}>
              <div className="photo-grid">
                {list.map((x) => (
                  <Tile key={x.id} x={x} onOpen={setOpen} />
                ))}
              </div>
            </Under>
          ))}
          {!groups.length && <p className="small muted">None of them match that.</p>}
        </>
      )}
      {open && <PhotoViewer ids={groups.flatMap(([, l]) => l.map((x) => x.id))} at={open} onClose={() => setOpen(undefined)} />}
    </>
  )
}
