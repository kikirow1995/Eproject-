// Photos: adding them, a wall of small ones, looking at one, and signing with a finger.

import { Camera, ChevronLeft, ChevronRight, Download, EyeOff, FileText, ImagePlus, Trash2, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { addFile, openFile, TAKES, useFile, type Where } from '../data/files'
import { add, del, set, useCp } from '../data/store'
import { FILE_KIND } from '../model/choices'
import type { Filed, FileKind, ID } from '../model/types'
import { near, timeOf, dayOf } from '../model/when'
import { Btn, type BtnProps, Choose, cls, Live, Name } from './kit'
import { close, oops, open, say } from './nav'

export const isPicture = (f: Pick<Filed, 'type'>) => f.type.startsWith('image/')
export const PHOTO_KINDS: FileKind[] = ['before', 'during', 'after', 'photo']
/** A picture of the job itself, and not of an invoice for it or of who signed for it. */
export const isPhoto = (f: Pick<Filed, 'type' | 'kind'>) => isPicture(f) && !['invoice', 'receipt', 'signature'].includes(f.kind)

/** Whether this is something held in the hand. On a computer the camera is not offered: there it would only ask for a file. */
export const HELD = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
/** A button for choosing files, or for the camera. What becomes of them is up to whoever put it there. */
export function FileBtn({ take, camera, any, one, children, ...btn }: Omit<BtnProps, 'onClick' | 'busy'> & { take: (files: File[]) => Promise<void>; camera?: boolean; any?: boolean; one?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const taken = async (list: FileList | null) => {
    if (!list?.length) return
    setBusy(true)
    await take([...list]).catch(oops)
    setBusy(false)
    if (input.current) input.current.value = ''
  }
  if (camera && !HELD) return null
  return (
    <>
      <input ref={input} type="file" hidden multiple={!one} accept={any ? TAKES : 'image/*'} capture={camera ? 'environment' : undefined} onChange={(e) => void taken(e.target.files)} />
      <Btn {...btn} busy={busy} onClick={() => input.current?.click()}>{children}</Btn>
    </>
  )
}
/** A button that takes photos or files, and puts them where they belong. */
export function AddPhotos({ where, kind = 'photo', children, as, small, camera, any, one, full, done, more, className }: { where: Where; kind?: FileKind; children?: ReactNode; as?: BtnProps['as']; small?: boolean; full?: boolean; /** Straight to the camera, on a phone. */ camera?: boolean; /** Papers as well as photos. */ any?: boolean; one?: boolean; done?: (ids: ID[]) => void; more?: Partial<Pick<Filed, 'caption' | 'hidden' | 'must_read' | 'name' | 'for_id'>>; className?: string }) {
  const take = async (files: File[]) => {
    const ids: ID[] = []
    for (const f of files)
      try {
        ids.push(await addFile(f, where, kind, more))
      } catch (e) {
        oops(e)
      }
    if (!ids.length) return
    if (done) done(ids)
    else say(ids.length === 1 ? (any ? 'File added' : 'Photo added') : `${ids.length} added`)
  }
  return (
    <FileBtn as={as} small={small} full={full} className={className} camera={camera} any={any} one={one} take={take}>
      {children ?? (
        <>
          {camera ? <Camera size={18} /> : <ImagePlus size={18} />}
          Add photos
        </>
      )}
    </FileBtn>
  )
}

export function Shot({ f, press, tall }: { f: Filed; press?: () => void; tall?: boolean }) {
  const small = useFile(isPicture(f) ? (f.thumb ?? f.path) : undefined)
  const full = useFile(small === null && f.thumb ? f.path : undefined)
  const url = small === null && f.thumb ? full : small
  const [bad, setBad] = useState<string>()
  const waiting = useCp((s) => s.queue.some((o) => o.do === 'up' && o.path === f.path))
  const online = useCp((s) => s.online)
  const inside = (
    <>
      {isPicture(f) ? url && url === bad ? <span className="cp-xs">Image damaged</span> : url ? <img src={url} alt={f.caption || FILE_KIND[f.kind]} loading="lazy" onError={() => setBad(url)} /> : url === null ? <span className="cp-xs">{online ? 'Image missing' : 'Not available offline'}</span> : null : <FileText size={26} />}
      {f.kind !== 'photo' && f.kind !== 'signature' && <b>{FILE_KIND[f.kind]}</b>}
      {f.hidden && (
        <i title="Visible to you only">
          <EyeOff size={14} />
        </i>
      )}
      {waiting && <em>Waiting to upload</em>}
    </>
  )
  return press ? (
    <button type="button" className={cls('cp-shot', tall && 'tall', f.kind === 'signature' && 'cp-signature')} onClick={press} aria-label={f.caption || `${FILE_KIND[f.kind]} ${near(dayOf(f.created_at))}`}>
      {inside}
    </button>
  ) : (
    <div className={cls('cp-shot', tall && 'tall')}>{inside}</div>
  )
}
export const Shots = ({ files, children }: { files: Filed[]; children?: ReactNode }) => (
  <div className="cp-shots">
    {children}
    {files.map((f, i) => (
      <Shot key={f.id} f={f} press={() => open(<Look files={files} at={i} />)} />
    ))}
  </div>
)

/** One at a time, as big as it will go. */
export function Look({ files, at }: { files: Filed[]; at: number }) {
  const [i, setI] = useState(at)
  const all = useCp((s) => s.all.files)
  const f = all[files[Math.min(i, files.length - 1)]?.id] ?? files[Math.min(i, files.length - 1)]
  const me = useCp((s) => s.me)
  const url = useFile(isPicture(f) ? f.path : undefined)
  const online = useCp((s) => s.online)
  const small = useFile(isPicture(f) ? f.thumb : undefined)
  // the small one is shown until the full one is here, and in its place if that is damaged
  const [bad, setBad] = useState<string[]>([])
  const shown = [url, small].find((x) => x && !bad.includes(x))
  const box = useRef<HTMLDivElement>(null)
  const down = useRef<number | undefined>(undefined)
  const to = (n: number) => setI((x) => Math.min(files.length - 1, Math.max(0, x + n)))
  useEffect(() => box.current?.focus(), [])
  const mine = me.boss || f.by_id === me.id
  return (
    <div
      className="cp-look"
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={FILE_KIND[f.kind]}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).tagName === 'INPUT') return
        if (e.key === 'Escape') {
          e.stopPropagation()
          close()
        }
        if (e.key === 'ArrowLeft') to(-1)
        if (e.key === 'ArrowRight') to(1)
      }}
      onPointerDown={(e) => (down.current = e.clientX)}
      onPointerUp={(e) => {
        const by = e.clientX - (down.current ?? e.clientX)
        if (Math.abs(by) > 60 && e.pointerType !== 'mouse') to(by < 0 ? 1 : -1)
      }}
    >
      <header>
        <div className="cp-grow">
          <div className="cp-b">
            {FILE_KIND[f.kind]}
            {files.length > 1 && <span style={{ opacity: 0.7 }}> {i + 1} of {files.length}</span>}
          </div>
          <div className="cp-sm" style={{ opacity: 0.75 }}>
            <Name who={f.by_id} first />, {near(dayOf(f.created_at))} {timeOf(f.created_at)}
          </div>
        </div>
        <button type="button" className="cp-round" aria-label="Download" title="Download" onClick={() => openFile(f).catch(oops)}>
          <Download size={21} />
        </button>
        {mine && (
          <button
            type="button"
            className="cp-round"
            aria-label="Delete"
            title="Delete"
            onClick={() => {
              const was = f
              del('files', f.id)
              close()
              say('Photo deleted', { name: 'Undo', act: () => add('files', was) })
            }}
          >
            <Trash2 size={20} />
          </button>
        )}
        <button type="button" className="cp-round" aria-label="Close" onClick={close}>
          <X size={24} />
        </button>
      </header>
      <div className="cp-look-pic">
        {isPicture(f) ? (
          shown ? <img src={shown} alt={f.caption || FILE_KIND[f.kind]} draggable={false} onError={() => setBad([...bad, shown])} /> : <p>{url || small ? 'This image is damaged.' : url !== null ? 'Loading…' : online ? 'This image is missing.' : 'This image is not on this device and cannot be downloaded while offline.'}</p>
        ) : (
          <div className="cp-col" style={{ alignItems: 'center' }}>
            <FileText size={60} />
            <p>{f.name}</p>
            <Btn as="lead" onClick={() => openFile(f).catch(oops)}>
              Open file
            </Btn>
          </div>
        )}
        {i > 0 && (
          <button type="button" className="cp-look-way" onClick={() => to(-1)} aria-label="Previous">
            <ChevronLeft size={28} />
          </button>
        )}
        {i < files.length - 1 && (
          <button type="button" className="cp-look-way next" onClick={() => to(1)} aria-label="Next">
            <ChevronRight size={28} />
          </button>
        )}
      </div>
      {mine && isPicture(f) && (
        <footer>
          <Live value={f.caption} save={(caption) => set('files', f.id, { caption })} placeholder="Add a caption" aria-label="Caption" />
          {PHOTO_KINDS.includes(f.kind) && <Choose label="Stage" value={f.kind} set={(kind) => set('files', f.id, { kind })} options={PHOTO_KINDS.map((k) => [k, FILE_KIND[k]])} />}
        </footer>
      )}
      {!mine && f.caption && <footer>{f.caption}</footer>}
    </div>
  )
}

/** Somewhere to sign with a finger. `got` is given the picture of it each time it changes. */
export function Sign({ got }: { got: (b: Blob | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const [any, setAny] = useState(false)
  const ink = () => ref.current!.getContext('2d')!
  const wipe = () => {
    const c = ref.current!
    const g = ink()
    g.fillStyle = '#fff'
    g.fillRect(0, 0, c.width, c.height)
    g.lineWidth = 5
    g.lineCap = g.lineJoin = 'round'
    g.strokeStyle = '#151513'
    setAny(false)
    got(null)
  }
  useEffect(wipe, [])
  const at = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * ref.current!.width, y: ((e.clientY - r.top) / r.height) * ref.current!.height }
  }
  return (
    <div className="cp-sign">
      <canvas
        ref={ref}
        width={1000}
        height={360}
        aria-label="Sign here"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          last.current = at(e)
        }}
        onPointerMove={(e) => {
          if (!last.current) return
          const p = at(e)
          const g = ink()
          g.beginPath()
          g.moveTo(last.current.x, last.current.y)
          g.lineTo(p.x, p.y)
          g.stroke()
          last.current = p
          if (!any) setAny(true)
        }}
        onPointerUp={() => {
          last.current = null
          if (any) ref.current!.toBlob(got, 'image/png')
        }}
      />
      {!any && <span>Sign here</span>}
      {any && (
        <Btn small as="soft" onClick={wipe}>
          Clear
        </Btn>
      )}
    </div>
  )
}
