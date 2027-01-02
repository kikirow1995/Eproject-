// Photos and papers: adding them, a wall of small ones, looking at one or reading it, and signing with a finger.

import { Camera, ChevronLeft, ChevronRight, Download, Eye, EyeOff, FileText, ImagePlus, Send, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react'
import { type ReactNode, useContext, useEffect, useRef, useState } from 'react'
import { takeOut } from '../data/acts'
import { addFile, canChange, handOver, openFile, PDF, savedName, TAKES, useBlob, useFile, type Where } from '../data/files'
import { ROOM } from '../data/room'
import { set, useCp, useRow } from '../data/store'
import { FILE_KIND } from '../model/choices'
import type { Filed, FileKind, ID } from '../model/types'
import { near, timeOf, dayOf } from '../model/when'
import { Btn, type BtnProps, Choose, cls, Live, Name } from './kit'
import { close, Held, oops, open, say } from './nav'
import { canRead, nextZoom, Pages, useZoom } from './Pdf'

export const isPicture = (f: Pick<Filed, 'type'>) => f.type.startsWith('image/')
export const PHOTO_KINDS: FileKind[] = ['before', 'during', 'after', 'photo']
/** What a document on a job can be. */
export const PAPER_KINDS: [FileKind, string][] = [['drawing', 'Drawing'], ['safety', 'Health and safety'], ['other', 'Other']]
/** A picture of the job itself, and not of an invoice for it or of who signed for it. */
export const isPhoto = (f: Pick<Filed, 'type' | 'kind'>) => isPicture(f) && !['invoice', 'receipt', 'signature'].includes(f.kind)

/** Whether this is something held in the hand. On a computer the camera is not offered: there it would only ask for a file. */
export const HELD = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
/** A button for choosing files, or for the camera. What becomes of them is up to whoever put it there. */
export function FileBtn({ take, camera, any, one, alone, children, ...btn }: Omit<BtnProps, 'onClick' | 'busy'> & { take: (files: File[]) => Promise<void>; camera?: boolean; any?: boolean; one?: boolean; /** They go where they belong by themselves, so nothing round it has to wait for them. */ alone?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const held = useContext(Held)
  const taken = async (list: FileList | null) => {
    if (!list?.length) return
    setBusy(true)
    if (!alone) held(1)
    await take([...list]).catch(oops)
    if (!alone) held(-1)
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
    <FileBtn as={as} small={small} full={full} className={className} camera={camera} any={any} one={one} alone={!done} take={take}>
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
  const waiting = useCp((s) => s.queue.some((o) => o.do === 'up' && !o.sent && o.path === f.path))
  const online = useCp((s) => s.online)
  const inside = (
    <>
      {isPicture(f) ? url && url === bad ? <span className="cp-xs">Image damaged</span> : url ? <img src={url} alt={f.caption || FILE_KIND[f.kind]} loading="lazy" onError={() => setBad(url)} /> : url === null ? <span className="cp-xs">{online ? 'Could not be loaded' : 'Not available offline'}</span> : null : <span className="cp-paper"><FileText size={26} /><span className="cp-xs cp-cut2">{f.name}</span></span>}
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
    <button type="button" className={cls('cp-shot', tall && 'tall', f.kind === 'signature' && 'cp-signature')} onClick={press} aria-label={f.caption || (isPicture(f) ? '' : f.name) || `${FILE_KIND[f.kind]} ${near(dayOf(f.created_at))}`}>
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

/** What is over the whole screen while something is looked at. */
export function Over({ name, title, under, acts, children, foot, way, from, className }: { className?: string; name: string; title: ReactNode; under?: ReactNode; acts?: ReactNode; children: ReactNode; foot?: ReactNode; /** On to the next one, or back to the one before, where there is one. */ way?: (n: 1 | -1) => void; from?: [number, number] }) {
  const box = useRef<HTMLDivElement>(null)
  const down = useRef<number | undefined>(undefined)
  useEffect(() => box.current?.focus(), [])
  const key = (e: { key: string; target: EventTarget | null; stopPropagation: () => void }) => {
    const on = (e.target as HTMLElement).tagName
    if (on === 'INPUT') return
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
    }
    // with a list in hand they go through what is on it, which would then be the next photo's
    if (on === 'SELECT') return
    if (e.key === 'ArrowLeft') way?.(-1)
    if (e.key === 'ArrowRight') way?.(1)
  }
  // at the last picture, or as near as it goes, the button that was pressed is no longer one: the keys go on working
  const keys = useRef(key)
  useEffect(() => void (keys.current = key))
  useEffect(() => {
    const hear = (e: KeyboardEvent) => {
      if (!box.current?.contains(e.target as Node) && [...document.querySelectorAll('.cp-over, .cp-look')].at(-1) === box.current) keys.current(e)
    }
    document.addEventListener('keydown', hear)
    return () => document.removeEventListener('keydown', hear)
  }, [])
  return (
    <div
      className={cls('cp-look', className)}
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={name}
      onKeyDown={key}
      // with a second finger down it is being zoomed, and not turned over. Nor is it by one that goes along the caption
      onPointerDown={(e) => (down.current = e.isPrimary && !(e.target as HTMLElement).closest('footer') ? e.clientX : undefined)}
      onPointerUp={(e) => {
        const by = e.clientX - (down.current ?? e.clientX)
        if (Math.abs(by) > 60 && e.pointerType !== 'mouse') way?.(by < 0 ? 1 : -1)
      }}
    >
      <header>
        <div className="cp-grow">
          <div className="cp-b cp-cut2">{title}</div>
          {under && <div className="cp-sm" style={{ opacity: 0.75 }}>{under}</div>}
        </div>
        {acts}
        <button type="button" className="cp-round" aria-label="Close" onClick={close}>
          <X size={24} />
        </button>
      </header>
      <div className="cp-look-pic">
        {children}
        {way && from && from[0] > 0 && (
          <button type="button" className="cp-look-way" onClick={() => way(-1)} aria-label="Previous">
            <ChevronLeft size={28} />
          </button>
        )}
        {way && from && from[0] < from[1] - 1 && (
          <button type="button" className="cp-look-way next" onClick={() => way(1)} aria-label="Next">
            <ChevronRight size={28} />
          </button>
        )}
      </div>
      {foot}
    </div>
  )
}
/** Nearer, further away, and on to somebody else or another app. */
const PdfFoot = ({ zoom, setZoom, pages, blob, name }: { zoom: number; setZoom: (z: number) => void; /** How many there are to see. With none, there is nothing to go nearer to. */ pages: number | undefined; blob: Blob | null | undefined; name: string }) => (
  <footer className="cp-pdf-foot">
    {!!pages && (
      <>
        <button type="button" className="cp-round" aria-label="Zoom out" title="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(nextZoom(zoom, -1))}><ZoomOut size={20} /></button>
        <span className="cp-num cp-sm" aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" className="cp-round" aria-label="Zoom in" title="Zoom in" disabled={zoom >= 3.5} onClick={() => setZoom(nextZoom(zoom, 1))}><ZoomIn size={20} /></button>
      </>
    )}
    <span className="cp-grow" />
    <Btn disabled={!blob} onClick={() => void handOver(blob!, name).catch(oops)}>{HELD ? <Send size={16} /> : <Download size={16} />}{HELD ? 'Send or save' : 'Download'}</Btn>
  </footer>
)
/** A photo: all of it to begin with, and nearer to whatever is in it that has to be read. */
export function Photo({ src, name, zoom, setZoom, bad }: { src: string; name: string; zoom: number; setZoom: (z: number) => void; bad: () => void }) {
  const roll = useRef<HTMLDivElement>(null)
  const to = useZoom(roll, zoom, setZoom)
  const all = `${zoom * 100}%`
  return (
    // nearer to it, a finger going sideways is moving over it, and not going on to the next one
    <div className={cls('cp-photo', zoom > 1 && 'in')} ref={roll} onPointerUp={(e) => zoom > 1 && e.stopPropagation()} onDoubleClick={() => to(zoom > 1 ? 1 : NEAR)}>
      <img src={src} alt={name} draggable={false} style={{ width: all, height: all }} onError={bad} />
    </div>
  )
}
/** How near a press of the button, or two on the photo, goes. */
const NEAR = 2.5
export const Nearer = ({ zoom, setZoom }: { zoom: number; setZoom: (z: number) => void }) => (
  <button type="button" className="cp-round" aria-label={zoom > 1 ? 'Zoom out' : 'Zoom in'} title={zoom > 1 ? 'Zoom out' : 'Zoom in'} onClick={() => setZoom(zoom > 1 ? 1 : NEAR)}>
    {zoom > 1 ? <ZoomOut size={21} /> : <ZoomIn size={21} />}
  </button>
)
const pageCount = (n: number | undefined) => (n ? `${n} ${n === 1 ? 'page' : 'pages'}` : '')

/** It could not be fetched. With no signal it is asked for again by itself, as soon as there is one. */
export function NotHere({ what, again }: { what: 'image' | 'file'; again: () => void }) {
  const online = useCp((s) => s.online)
  return online ? (
    <div className="cp-col" style={{ alignItems: 'center' }}>
      <p>This {what} could not be loaded.</p>
      <Btn onClick={again}>Try again</Btn>
    </div>
  ) : (
    <p>This {what} is not on this device and cannot be downloaded while offline.</p>
  )
}

const isJobPaper = (f: Filed) => !!f.job_id && PAPER_KINDS.some(([k]) => k === f.kind)
/** One at a time, as big as it will go. A PDF is read here as well. */
export function Look({ files, at }: { files: Filed[]; at: number }) {
  const [i, setI] = useState(at)
  const all = useCp((s) => s.all)
  const here = files[Math.min(i, files.length - 1)]
  const f = all.files[here?.id] ?? here
  const me = useCp((s) => s.me)
  const [turn, setTurn] = useState(0)
  const url = useFile(isPicture(f) ? f.path : undefined, turn)
  const small = useFile(isPicture(f) ? f.thumb : undefined, turn)
  // the small one is shown until the full one is here, and in its place if that is damaged
  const [bad, setBad] = useState<string[]>([])
  const shown = [url, small].find((x) => x && !bad.includes(x))
  const pdf = f.type === PDF && canRead()
  const blob = useBlob(pdf ? f.path : undefined, turn)
  // found out beforehand, as a phone only opens its Share sheet straight from a press
  const [saveAs, setSaveAs] = useState('')
  useEffect(() => {
    let gone = false
    setSaveAs('')
    if (pdf) void savedName(f).then((n) => !gone && setSaveAs(n))
    return () => void (gone = true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by the file, and not by what else is changed on it
  }, [f.id, pdf])
  const [zoom, setZoom] = useState(1)
  const [pages, setPages] = useState<number>()
  const mine = canChange(all, f, me)
  const way = (n: number) => {
    const to = Math.min(files.length - 1, Math.max(0, i + n))
    if (to === i) return
    setI(to)
    setZoom(1)
    setPages(undefined)
  }
  return (
    <Over
      name={isPicture(f) ? FILE_KIND[f.kind] : f.name || FILE_KIND[f.kind]}
      title={<>{isPicture(f) ? FILE_KIND[f.kind] : f.name || FILE_KIND[f.kind]}{files.length > 1 && <span style={{ opacity: 0.7 }}> {i + 1} of {files.length}</span>}</>}
      under={<>{pages && `${pageCount(pages)}, `}<Name who={f.by_id} first />, {near(dayOf(f.created_at))} {timeOf(f.created_at)}</>}
      way={way}
      from={[i, files.length]}
      acts={
        <>
          {isPicture(f) && shown && <Nearer zoom={zoom} setZoom={setZoom} />}
          {!pdf && (
            <button type="button" className="cp-round" aria-label="Download" title="Download" onClick={() => openFile(f).catch(oops)}>
              <Download size={21} />
            </button>
          )}
          {mine && (
            <button
              type="button"
              className="cp-round"
              aria-label="Delete"
              title="Delete"
              onClick={() => {
                const back = takeOut('files', f)
                close()
                say(isPicture(f) ? 'Photo deleted' : 'File deleted', { name: 'Undo', act: back })
              }}
            >
              <Trash2 size={20} />
            </button>
          )}
        </>
      }
      foot={
        <>
          {pdf && <PdfFoot zoom={zoom} setZoom={setZoom} pages={pages} blob={blob} name={saveAs || f.name || 'Certiphase.pdf'} />}
          {mine && isPicture(f) && (
            <footer>
              <Live key={f.id} value={f.caption} save={(caption) => set('files', f.id, { caption })} placeholder="Add a caption" aria-label="Caption" maxLength={ROOM.files!.caption} />
              {PHOTO_KINDS.includes(f.kind) && <Choose label="Stage" value={f.kind} set={(kind) => set('files', f.id, { kind })} options={PHOTO_KINDS.map((k) => [k, FILE_KIND[k]])} />}
              {isJobPaper(f) && <Choose label="Type" value={f.kind} set={(kind) => set('files', f.id, { kind })} options={PAPER_KINDS} />}
            </footer>
          )}
          {mine && !isPicture(f) && isJobPaper(f) && <footer><Choose label="Type of document" value={f.kind} set={(kind) => set('files', f.id, { kind })} options={PAPER_KINDS} /></footer>}
          {!mine && f.caption && <footer>{f.caption}</footer>}
        </>
      }
    >
      {isPicture(f) ? (
        shown ? (
          <Photo key={f.id} src={shown} name={f.caption || FILE_KIND[f.kind]} zoom={zoom} setZoom={setZoom} bad={() => setBad([...bad, shown])} />
        ) : url || small ? (
          <p>This image is damaged.</p>
        ) : url !== null ? (
          <p>Loading…</p>
        ) : (
          <NotHere what="image" again={() => setTurn(turn + 1)} />
        )
      ) : pdf && blob !== null ? (
        <Pages key={f.id} blob={blob} zoom={zoom} setZoom={setZoom} got={setPages} />
      ) : pdf ? (
        <NotHere what="file" again={() => setTurn(turn + 1)} />
      ) : (
        <div className="cp-col" style={{ alignItems: 'center' }}>
          <FileText size={60} />
          <p>{f.name}</p>
          <Btn as="lead" onClick={() => openFile(f).catch(oops)}>
            Open file
          </Btn>
        </div>
      )}
    </Over>
  )
}
/** One that is not filed anywhere, such as what was sent with some feedback. */
export function SeePicture({ url, name }: { url: string; name: string }) {
  const [zoom, setZoom] = useState(1)
  const [bad, setBad] = useState(false)
  return (
    <Over name={name} title={name} acts={!bad && <Nearer zoom={zoom} setZoom={setZoom} />}>
      {bad ? <p>This image is damaged.</p> : <Photo src={url} name={name} zoom={zoom} setZoom={setZoom} bad={() => setBad(true)} />}
    </Over>
  )
}
/** Straight to the file that goes with something, where there is one. */
export function SeeFile({ id, name }: { id: ID | null; /** What it is of, for somebody who cannot see where the button is. */ name: string }) {
  const f = useRow('files', id)
  return f ? <Btn small aria-label={`View ${name}`} onClick={(e) => (e.stopPropagation(), open(<Look files={[f]} at={0} />))}><Eye size={16} />View</Btn> : null
}
/** Read a PDF that is not filed anywhere, or not yet. */
export function ReadPdf({ blob, name, title = name }: { blob: Blob; name: string; title?: string }) {
  const [zoom, setZoom] = useState(1)
  const [pages, setPages] = useState<number>()
  return (
    <Over name={title} title={title} under={pageCount(pages)} foot={<PdfFoot zoom={zoom} setZoom={setZoom} pages={pages} blob={blob} name={name} />}>
      <Pages blob={blob} zoom={zoom} setZoom={setZoom} got={setPages} />
    </Over>
  )
}
/** Read one here, or hand it over where there is nothing here to read it with. */
export const readPdf = (blob: Blob, name: string, title?: string): void => void (canRead() ? open(<ReadPdf blob={blob} name={name} title={title} />) : handOver(blob, name).catch(oops))

/** Somewhere to sign with a finger. `got` is given the picture of it each time it changes. */
export function Sign({ got }: { got: (b: Blob | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const [any, setAny] = useState(false)
  // the same thing, known at once: a quick stroke can be over before the page has been drawn again
  const drawn = useRef(false)
  const ink = () => ref.current!.getContext('2d')!
  const wipe = () => {
    const c = ref.current!
    const g = ink()
    g.fillStyle = '#fff'
    g.fillRect(0, 0, c.width, c.height)
    g.lineWidth = 5
    g.lineCap = g.lineJoin = 'round'
    g.strokeStyle = '#151513'
    drawn.current = false
    setAny(false)
    got(null)
  }
  useEffect(wipe, [])
  /** The finger is off it, or the phone has taken over part of the way through. */
  const lift = () => {
    if (!last.current) return
    last.current = null
    if (!drawn.current) return
    ref.current!.toBlob((b) => drawn.current && got(b), 'image/png')
    // it counts as filled in, for the sheet that it is on: a customer is not asked to sign twice
    ref.current!.dispatchEvent(new Event('input', { bubbles: true }))
  }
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
          drawn.current = true
          setAny(true)
        }}
        onPointerUp={lift}
        onPointerCancel={lift}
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
