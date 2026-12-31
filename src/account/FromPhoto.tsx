// The circuit details of a certificate, filled in from photos of the board: taking them, waiting while they are read, and going
// through what was read, each circuit beside the place on the photo that it came from, before any of it goes on the certificate.

import { Camera, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Images, Maximize2, Square, SquareCheckBig, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { alreadyOn, limits, PHOTO_COLS, putOn, tidyRead, usualCable, type BoardRead, type ReadLine } from '../certs/boardPhoto'
import type { Data, SetFn } from '../certs/EditorParts'
import { blank, BOARD_FIELDS, boards, WIRING_KEY, type Row } from '../certs/schema'
import { uid } from '../model/ops'
import { addPhoto } from '../model/photos'
import { isAside, useStore } from '../model/store'
import type { ID } from '../model/types'
import { keep, kept } from '../platform/kept'
import { getPicture, putPicture } from '../platform/pictures'
import { useTry } from '../try/state'
import { confirmDialog, Modal, Text, Toggle } from '../ui/kit'
import { Zoom } from '../ui/Zoom'
import { useAi } from '../ai/state'
import { inPence } from '../ai/text'
import { AiSteps } from './AiSteps'
import { sorry } from './api'
import { getReady, PHOTOS, putAway, sendBoard, stopBoard, useBoards, type About, type BoardRow, type Can } from './boardPhoto'
import { useAccount } from './state'
import { tryTo } from './Account'

interface Props {
  cert: ID
  form: string
  data: Data
  set: SetFn
  can?: Can
  read?: BoardRow
  onRead: (id: ID | 'new') => void
  onClose: () => void
  onDone: (board: ID) => void
}

export default function FromPhoto(p: Props) {
  const { read } = p
  // while this is in front of them they are not told again that it is ready
  useEffect(() => {
    useBoards.setState({ open: read?.id })
    return () => useBoards.setState({ open: undefined })
  }, [read?.id])
  if (!read) return p.can && !p.can.on ? <SwitchOn onClose={p.onClose} /> : <Take {...p} />
  if (read.status === 'reading') return <Reading read={read} onClose={p.onClose} />
  if (read.status === 'done') return <Through {...p} read={read} />
  return <NotRead read={read} onClose={p.onClose} onAgain={() => p.onRead('new')} />
}

// ───────── Before it has been set up ─────────

function SwitchOn({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="Fill in from a photo"
      onClose={onClose}
      footer={
        <button className="btn primary" onClick={onClose}>
          Close
        </button>
      }
    >
      <div className="col gap12">
        <p>You take a photo of the board, and Claude reads it and fills in the circuit details for you to check. It needs a key of your own from Anthropic, who charge you for each board that is read.</p>
        <AiSteps />
      </div>
    </Modal>
  )
}

// ───────── Taking the photos ─────────

const NEW = 'new'

function Take({ cert, data, can, onRead, onClose }: Props) {
  const list = boards(data)
  const [shots, setShots] = useState<{ file: File; url: string }[]>([])
  const [to, setTo] = useState(list.length === 1 || list.some((b) => !b.circuits.length) ? (list.find((b) => !b.circuits.length) ?? list[0]).id : (list[0]?.id ?? NEW))
  const [words, setWords] = useState('')
  const [busy, setBusy] = useState<number>()
  const [bad, setBad] = useState('')
  const job = useStore((s) => s.project)
  const offline = useAccount((s) => s.offline)
  const ai = useAi((s) => s.can)
  const trying = useTry((s) => !!s.on)
  const all = useRef(shots)
  all.current = shots
  useEffect(() => () => all.current.forEach((x) => URL.revokeObjectURL(x.url)), [])

  const add = (files: FileList | null) => {
    const room = PHOTOS - shots.length
    const got = [...(files ?? [])].slice(0, room)
    if ((files?.length ?? 0) > room) useStore.getState().toast(`Up to ${PHOTOS} photos of a board can be read together.`)
    setShots([...shots, ...got.map((file) => ({ file, url: URL.createObjectURL(file) }))])
    setBad('')
  }
  const off = (i: number) => {
    URL.revokeObjectURL(shots[i].url)
    setShots(shots.filter((_, n) => n !== i))
  }
  const go = async () => {
    if (!job) return
    setBad('')
    setBusy(0)
    try {
      const ready = await getReady(shots.map((x) => x.file))
      setBusy(0.2)
      // a copy of each stays with the job: with the board where it is one of the job's own
      const on = to !== NEW && job.boards.some((b) => b.id === to) ? { t: 'board' as const, id: to } : { t: 'job' as const }
      const photos: About['photos'] = []
      for (const [i, c] of ready.copies.entries()) {
        const id = uid()
        await putPicture(id, c.data)
        photos.push({ id, ...ready.about.photos[i] })
      }
      useStore.getState().mutate((d) => ready.copies.forEach((c, i) => void addPhoto(d, { id: photos[i].id, w: c.w, h: c.h, on, caption: 'For the circuit details' })))
      onRead(await sendBoard(job.id, cert, { board: to === NEW ? '' : to, photos, parts: ready.about.parts, words: words.trim() }, ready.pics, (x) => setBusy(0.2 + x * 0.7)))
    } catch (e) {
      setBad(sorry(e))
      setBusy(undefined)
    }
  }
  return (
    <Modal
      title="Fill in from a photo"
      onClose={onClose}
      dirty={shots.length > 0 || !!words.trim()}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!shots.length || busy !== undefined || offline || can?.left === 0} onClick={() => void go()}>
            {busy === undefined ? 'Read it' : 'Sending…'}
          </button>
        </>
      }
    >
      <div className="col gap12 bp-take">
        <p className="small muted">Claude reads the board and fills in the circuits for you to check. Open the cover, get the whole board in, straight on and in good light. Then add its circuit chart, and a close-up of anything small. Up to {PHOTOS} photos of the one board.</p>
        <div className="bp-shots">
          {shots.map((x, i) => (
            <figure key={x.url}>
              <img src={x.url} alt={`Photo ${i + 1}`} />
              {busy === undefined && (
                <button type="button" className="icon-btn sm" onClick={() => off(i)} aria-label={`Take off photo ${i + 1}`}>
                  <X size={15} />
                </button>
              )}
            </figure>
          ))}
          {shots.length < PHOTOS && busy === undefined && (
            <>
              <label className="bp-add">
                <Camera size={22} />
                {shots.length ? 'Take another' : 'Take a photo'}
                <input type="file" accept="image/*" capture="environment" onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
              </label>
              <label className="bp-add">
                <Images size={22} />
                Choose photos
                <input type="file" accept="image/*" multiple onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
              </label>
            </>
          )}
        </div>
        {busy !== undefined && (
          <div className="bp-bar" role="progressbar" aria-valuenow={Math.round(busy * 100)} aria-label="Sending the photos">
            <i style={{ width: `${Math.max(4, busy * 100)}%` }} />
          </div>
        )}
        {bad && (
          <div className="issue fail" role="alert">
            <CircleAlert size={16} />
            <span>{bad}</span>
          </div>
        )}
        {list.length > 0 && (
          <div className="field">
            <label htmlFor="bp-to">Which board it is</label>
            <select id="bp-to" value={to} disabled={busy !== undefined} onChange={(e) => setTo(e.target.value)}>
              {list.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.f.name || 'Distribution board'}
                </option>
              ))}
              <option value={NEW}>A new board</option>
            </select>
          </div>
        )}
        <Text label="Anything it should know (you can leave this empty)" value={words} onChange={setWords} area rows={2} placeholder="Ways 1 to 5 are behind the left-hand RCD" />
        {offline && <div className="small warn-text">There is no connection just now. It can be read when you have signal.</div>}
        {can?.left === 0 && <div className="small warn-text">You have had as many boards read as you can this month.</div>}
        {ai?.pays && !trying && (
          <p className="small">
            It comes off your AI credit, which has {inPence(ai.pence ?? 0)} left.{' '}
            <button
              type="button"
              className="link"
              onClick={() => {
                onClose()
                useStore.getState().jump({ screen: 'account' })
              }}
            >
              Add credit
            </button>
          </p>
        )}
        <p className="tiny muted">{trying ? 'This is made up. The photos go to nobody and nothing is paid for. Whatever they are of, it is the same made-up board that is read.' : 'The photos go to Anthropic, who make Claude, and they may keep them for up to 30 days. A copy stays with this job. Leave people, and anything private, out of the picture.'}</p>
      </div>
    </Modal>
  )
}

// ───────── While it is being read ─────────

/** One of the photos as it is kept with the job, from this device or the account. */
function useShot(id: ID | undefined): string | undefined | null {
  const [got, setGot] = useState<{ id?: ID; src: string | null }>()
  useEffect(() => {
    let on = true
    if (id) void getPicture(id).then((src) => on && setGot({ id, src: src ?? null }))
    return () => void (on = false)
  }, [id])
  return got && got.id === id ? got.src : undefined
}
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

function Reading({ read, onClose }: { read: BoardRow; onClose: () => void }) {
  const src = useShot(read.about.photos[0]?.id)
  const from = useRef(Date.parse(read.started_at ?? '') || Date.now())
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const stop = async () => {
    if (await confirmDialog('Stop reading the board?', 'Nothing will be filled in. What has been read so far is still paid for.', 'Stop it', true)) if (await tryTo(() => stopBoard(read.id))) onClose()
  }
  return (
    <Modal
      title="Reading the board"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={() => void stop()}>
            Stop
          </button>
          <button className="btn primary" onClick={onClose}>
            Carry on with something else
          </button>
        </>
      }
    >
      <div className="col gap12">
        <div className="bp-reading">
          {src && (
            <span>
              <img src={src} alt="The board" />
              <i />
            </span>
          )}
        </div>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b>Claude is reading it</b>
          <span className="mono muted">{clock(Math.max(0, now - from.current))}</span>
        </div>
        <p className="small muted">A careful reading can take a few minutes. You can close this: it carries on by itself, and it will be here and on Home when it is ready, on any of your devices.</p>
      </div>
    </Modal>
  )
}

function NotRead({ read, onClose, onAgain }: { read: BoardRow; onClose: () => void; onAgain: () => void }) {
  const src = useShot(read.about.photos[0]?.id)
  const away = async (then: () => void) => {
    if (await tryTo(() => putAway(read.id))) then()
  }
  return (
    <Modal
      title="It could not be read"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={() => void away(onClose)}>
            Put it away
          </button>
          <button className="btn primary" onClick={() => void away(onAgain)}>
            Try again
          </button>
        </>
      }
    >
      <div className="col gap12">
        {src && (
          <div className="bp-reading">
            <span>
              <img src={src} alt="The board" />
            </span>
          </div>
        )}
        <p>{read.why || 'It could not be read. Please try again.'}</p>
      </div>
    </Modal>
  )
}

// ───────── Going through it ─────────

interface Line extends ReadLine {
  /** It is to go on the certificate. */
  on: boolean
  /** Boxes that are worked out from the others, which have been typed in instead. */
  hand?: Record<string, true>
}
interface Draft {
  lines: Line[]
  board: Row
  boardOn: boolean
  boardDoubt: Record<string, string>
  usual: boolean
}
const BOARD_COLS = BOARD_FIELDS.filter((f) => ['name', 'location', 'suppliedFrom', 'phases', 'rcdBs', 'rcdType', 'rcdRating', 'rcdIdn', 'spdType'].includes(f.id))
const GROUPS: [string, string[]][] = [
  ['Circuit', ['no', 'points', 'desc']],
  ['Protective device', ['bs', 'type', 'rating', 'ka']],
  ['RCD', ['rcdBs', 'rcdType', 'rcdIdn', 'rcdRating']],
  ['Cable', ['wiring', 'method', 'live', 'cpc']],
  ['Worked out from these', ['maxT', 'maxZs']],
]
const WIDE = new Set(['desc', 'bs', 'rcdBs', 'name', 'location', 'suppliedFrom'])
const OPTIONS: Record<string, [string, string][]> = {
  wiring: WIRING_KEY.map(([k, v]) => [k, `${k}  ${v}`]),
  rcdType: ['AC', 'A', 'F', 'B', 'N/A'].map((x) => [x, x]),
}
const FIGURES = new Set(['points', 'rating', 'ka', 'rcdIdn', 'rcdRating', 'live', 'cpc', 'maxT', 'maxZs'])

/** What a box is, without what the heading over it has said already. */
function inGroup(label: string, name: string): string {
  const rest = label.replace(/^(RCD|Circuit|Protective device|Device|Maximum) /, (m) => (name.startsWith(m.trim()) || (name === GROUPS[1][0] && m === 'Device ') ? '' : m))
  return rest === label ? label : rest.replace(/^[a-z]/, (m) => m.toUpperCase())
}

/** The device and cable of a circuit, in a few words. */
function inShort(r: Row): string {
  const kind = /61009/.test(r.bs) ? 'RCBO' : /60898/.test(r.bs) ? 'MCB' : r.bs
  const amps = blank(r.rating) ? '' : /^[BCD]$/.test(r.type) ? `${r.type}${r.rating}` : `${r.rating} A`
  return [`${kind} ${amps}`.trim(), blank(r.rcdIdn) || r.rcdIdn === 'N/A' ? '' : `${r.rcdIdn} mA`, blank(r.live) ? '' : `${r.live} mm²`].filter(Boolean).join(' · ')
}

function Through({ read, data, set, form, onClose, onDone, onRead }: Props & { read: BoardRow }) {
  const got = useMemo(() => tidyRead(read.found, read.about.photos), [read.found, read.about.photos])
  if (!got) return <NotRead read={{ ...read, why: 'What came back could not be used. Please try again.' }} onClose={onClose} onAgain={() => onRead('new')} />
  return <Check1 key={read.id} read={read} got={got} data={data} set={set} form={form} onClose={onClose} onDone={onDone} />
}

function Check1({ read, got, data, set, form, onClose, onDone }: Pick<Props, 'data' | 'set' | 'form' | 'onClose' | 'onDone'> & { read: BoardRow; got: BoardRead }) {
  // what has been put right already is still there if this was closed half way through
  const KEEP = `board-read:${read.id}`
  const [d, setD] = useState<Draft>(() => kept<Draft>(KEEP) ?? { lines: got.lines.map((l) => ({ ...l, on: true })), board: got.board, boardOn: true, boardDoubt: got.boardDoubt, usual: false })
  useEffect(() => void (!isAside() && keep(KEEP, d)), [KEEP, d])
  const doubtful = (l: Line) => l.on && Object.keys(l.doubt).length > 0
  const [open, setOpen] = useState<number | 'board' | undefined>(() => {
    const first = d.lines.findIndex(doubtful)
    return Object.keys(d.boardDoubt).length ? 'board' : first < 0 ? undefined : first
  })
  const [nth, setNth] = useState(0)
  const [whole, setWhole] = useState(false)
  const [over, setOver] = useState(false)
  const list = useRef<HTMLDivElement>(null)

  const was = boards(data).find((b) => b.id === read.about.board)
  const tt = String(data.earthing ?? '').startsWith('TT')
  const there = alreadyOn(was, got.lines)
  const line = typeof open === 'number' ? d.lines[open] : undefined
  const spots = line?.seen ?? []
  const spot = whole ? undefined : spots[Math.min(nth, spots.length - 1)]
  const [photo, setPhoto] = useState(0)
  const at = spot?.photo ?? photo
  const pic = read.about.photos[at]
  const src = useShot(pic?.id)

  /** A line as it will go on: with what is worked out from it, and the usual cable where that was asked for. */
  const full = (l: Line): Row => {
    if (l.spare) return l.row
    const row = { ...l.row }
    if (d.usual) for (const [k, v] of Object.entries(usualCable(row))) if (blank(row[k])) row[k] = v
    const w = limits(row, tt)
    if (!l.hand?.maxT) row.maxT = w.maxT
    if (!l.hand?.maxZs) row.maxZs = w.maxZs
    return row
  }
  const edit = (i: number, fn: (l: Line) => Line) => setD((x) => ({ ...x, lines: x.lines.map((l, n) => (n === i ? fn(l) : l)) }))
  const type = (i: number, k: string, v: string) =>
    edit(i, (l) => {
      const { [k]: _said, ...doubt } = l.doubt
      return { ...l, row: { ...l.row, [k]: v }, doubt, ...(k === 'maxT' || k === 'maxZs' ? { hand: { ...l.hand, [k]: true } } : {}) }
    })
  /** The one that is open brought up to where it can be seen, with as much of it as there is room for. */
  const upTo = (i: number | 'board') => {
    const [box, el] = [list.current, list.current?.querySelector<HTMLElement>(`[data-line="${i}"]`)]
    if (!box || !el) return
    const [a, b] = [box.getBoundingClientRect(), el.getBoundingClientRect()]
    if (b.top < a.top || b.bottom > a.bottom) box.scrollTo({ top: box.scrollTop + b.top - a.top - 8, behavior: 'smooth' })
  }
  useEffect(() => {
    const t = window.setTimeout(() => typeof open === 'number' && upTo(open), 60)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const show = (i: number | 'board' | undefined) => {
    setOpen(i)
    setNth(0)
    setWhole(false)
    if (i === undefined) return void window.setTimeout(() => list.current?.scrollTo({ top: 0, behavior: 'smooth' }), 30)
    if (i !== 'board') setPhoto(d.lines[i]?.seen[0]?.photo ?? 0)
    // the one that was open folds away above it, so where it is has to be found again
    window.setTimeout(() => upTo(i), 30)
  }
  /** On to the next one that is in doubt, wherever it is. With none left, back to the top, where it says so. */
  const nextDoubt = (i: number) => {
    const all = d.lines.flatMap((l, n) => (n !== i && doubtful(l) ? [n] : []))
    show(all.find((n) => n > i) ?? all[0] ?? (i >= 0 && Object.keys(d.boardDoubt).length ? 'board' : undefined))
  }

  const on = d.lines.filter((l) => l.on)
  const spare = on.filter((l) => l.spare).length
  const unsure = on.filter(doubtful).length + (d.boardOn && Object.keys(d.boardDoubt).length ? 1 : 0)
  const mainToo = Object.keys(got.main).filter((k) => blank(data[k]) && k in FORM_MAIN(form))
  const save = () => {
    let id = ''
    set((x) => {
      const r = putOn(x, { to: was?.id, called: `DB${boards(x).length + 1}`, lines: on.map(full), board: d.boardOn ? d.board : {}, over })
      x.boards = r.boards
      id = r.id
      // the certificate's own boxes for the main switch, where this is the board that it starts at
      if (d.boardOn && r.boards[0]?.id === r.id) for (const k of mainToo) x[k] = got.main[k]
    })
    keep(KEEP, undefined)
    void putAway(read.id).catch(() => {})
    useStore.getState().toastUndo(`${on.length} way${on.length === 1 ? '' : 's'} put on the certificate.`)
    onDone(id)
  }
  const away = async () => {
    if (!(await confirmDialog('Leave out what was read?', 'Nothing goes on the certificate, and what was read is thrown away. The photos stay with the job.', 'Leave it out', true))) return
    keep(KEEP, undefined)
    if (await tryTo(() => putAway(read.id))) onClose()
  }

  const box = (k: string, label: string, v: string, why: string | undefined, put: (v: string) => void, options?: [string, string][]) => (
    <label key={k} className={`bp-box ${WIDE.has(k) ? 'wide' : ''} ${why ? 'doubt' : ''}`}>
      <span>{label}</span>
      {options ? (
        <select className="input" value={v} onChange={(e) => put(e.target.value)}>
          <option value="" />
          {options.map(([o, says]) => (
            <option key={o} value={o}>
              {says}
            </option>
          ))}
          {v && !options.some(([o]) => o === v) && <option value={v}>{v}</option>}
        </select>
      ) : (
        <input className="input" value={v} inputMode={FIGURES.has(k) ? 'decimal' : undefined} autoComplete="off" onChange={(e) => put(e.target.value)} />
      )}
      {why && <em>{why}</em>}
    </label>
  )

  return (
    <Modal
      title="Check what was read"
      className="bp-full"
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={() => void away()}>
            Leave it out
          </button>
          <button className="btn primary" disabled={!on.length && !d.boardOn} onClick={save}>
            Put {on.length} way{on.length === 1 ? '' : 's'} on the certificate
          </button>
        </>
      }
    >
      <div className="bp-check">
        <div className="bp-photo">
          {src ? <Zoom src={src} w={pic.w} h={pic.h} at={spot} label={line && !whole ? `Where circuit ${line.row.no} is on the photo` : 'The photo of the board'} /> : <div className="bp-none">{src === null ? 'This photo is not on this device, and could not be fetched.' : ''}</div>}
          <div className="bp-tools">
            {spots.length > 1 && !whole && (
              <button type="button" className="btn sm" onClick={() => setNth((n) => (n + 1) % spots.length)} title="It was read from more than one place">
                {Math.min(nth, spots.length - 1) + 1} of {spots.length} <ChevronRight size={14} />
              </button>
            )}
            {(whole || !spots.length) && read.about.photos.length > 1 && (
              <button type="button" className="btn sm" onClick={() => (setPhoto((at + 1) % read.about.photos.length), setWhole(true))}>
                <ChevronLeft size={14} /> Photo {at + 1} of {read.about.photos.length} <ChevronRight size={14} />
              </button>
            )}
            {spots.length > 0 && (
              <button type="button" className={`icon-btn sm ${whole ? 'on' : ''}`} onClick={() => (setPhoto(at), setWhole(!whole))} aria-label={whole ? 'Back to the circuit' : 'Show the whole photo'} title={whole ? 'Back to the circuit' : 'Show the whole photo'}>
                <Maximize2 size={15} />
              </button>
            )}
          </div>
        </div>
        <div className="bp-list" ref={list}>
          <div className="bp-sum">
            <b>
              {on.length - spare} circuit{on.length - spare === 1 ? '' : 's'}
              {spare ? ` and ${spare} spare way${spare === 1 ? '' : 's'}` : ''}.{' '}
            </b>
            {unsure ? <span className="bp-flag">{unsure} to look at</span> : <span className="ok-text">Nothing left in doubt</span>}
            {got.say && <p className="small">{got.say}</p>}
            {read.why && <p className="small warn-text">{read.why}</p>}
          </div>
          {there && (
            <div className="bp-way">
              <span className="small">{was?.f.name || 'This board'} has some of these on it already.</span>
              <div className="seg" role="radiogroup" aria-label="What to do with what is there">
                <button type="button" role="radio" aria-checked={!over} className={over ? '' : 'on'} onClick={() => setOver(false)}>
                  Only fill in what is empty
                </button>
                <button type="button" role="radio" aria-checked={over} className={over ? 'on' : ''} onClick={() => setOver(true)}>
                  Go by the photo
                </button>
              </div>
              <span className="tiny muted">{over ? 'What was read takes the place of what is there. Test results stay.' : 'What is there already stays as it is.'}</span>
            </div>
          )}
          <Section i="board" open={open === 'board'} on={d.boardOn} no="" name={d.board.name || 'The board'} short={[got.make, d.board.spdType && d.board.spdType !== 'N/A' ? `Surge ${d.board.spdType}` : ''].filter(Boolean).join(' · ')} doubt={Object.keys(d.boardDoubt).length > 0} onOpen={() => show(open === 'board' ? undefined : 'board')} onOn={(v) => setD((x) => ({ ...x, boardOn: v }))}>
            {d.boardDoubt.main && <p className="bp-why">The main switch: {d.boardDoubt.main}</p>}
            {d.boardDoubt[''] && <p className="bp-why">{d.boardDoubt['']}</p>}
            <div className="bp-boxes">
              {BOARD_COLS.map((f) =>
                box(f.id, `${f.label}${f.unit ? ` (${f.unit})` : ''}`, d.board[f.id] ?? '', d.boardDoubt[f.id], (v) =>
                  setD((x) => {
                    const { [f.id]: _said, ...boardDoubt } = x.boardDoubt
                    return { ...x, board: { ...x.board, [f.id]: v }, boardDoubt }
                  }),
                  f.type === 'select' ? f.options!.filter(Boolean).map((o) => [o, o]) : undefined,
                ),
              )}
            </div>
            <div className="bp-next">
              {Object.keys(d.boardDoubt).length > 0 && (
                <button type="button" className="btn sm" onClick={() => (setD((x) => ({ ...x, boardDoubt: {} })), nextDoubt(-1))}>
                  <Check size={14} /> These are right
                </button>
              )}
              <button type="button" className="btn sm" onClick={() => show(0)}>
                Next <ChevronRight size={14} />
              </button>
            </div>
          </Section>
          <div className="bp-usual">
            <Toggle label="Put in the usual cable where the board does not say" checked={d.usual} onChange={(v) => setD((x) => ({ ...x, usual: v }))} />
            {d.usual && <span className="tiny muted">It has not been seen: check each one against what is there.</span>}
          </div>
          {d.lines.map((l, i) => {
            const row = full(l)
            const isOpen = open === i
            const last = i === d.lines.length - 1
            return (
              <Section key={i} i={i} open={isOpen} on={l.on} no={row.no} name={row.desc || 'Nothing written for it'} short={l.spare ? '' : inShort(row)} doubt={Object.keys(l.doubt).length > 0} spare={l.spare} onOpen={() => (isOpen ? setOpen(undefined) : show(i))} onOn={(v) => edit(i, (x) => ({ ...x, on: v }))}>
                {isOpen && (
                  <>
                    {l.doubt[''] && <p className="bp-why">{l.doubt['']}</p>}
                    {(l.spare ? ([['Spare way', ['no', 'desc']]] as typeof GROUPS) : GROUPS).map(([name, cols]) => (
                      <fieldset key={name}>
                        <legend>{name}</legend>
                        <div className="bp-boxes">
                          {cols.map((k) => {
                            const c = PHOTO_COLS.find((x) => x.id === k)!
                            return box(k, inGroup(c.label, name), row[k] ?? '', l.doubt[k], (v) => type(i, k, v), OPTIONS[k])
                          })}
                        </div>
                      </fieldset>
                    ))}
                    <div className="bp-next">
                      {l.spare ? (
                        <button type="button" className="btn sm" onClick={() => edit(i, (x) => ({ ...x, spare: false, row: { ...x.row, desc: '' } }))}>
                          There is a circuit on it
                        </button>
                      ) : (
                        Object.keys(l.doubt).length > 0 && (
                          <button type="button" className="btn sm" onClick={() => (edit(i, (x) => ({ ...x, doubt: {} })), nextDoubt(i))}>
                            <Check size={14} /> These are right
                          </button>
                        )
                      )}
                      {!last && (
                        <button type="button" className="btn sm" onClick={() => show(i + 1)}>
                          Next <ChevronRight size={14} />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </Section>
            )
          })}
          {read.cents > 0 && useAccount.getState().me?.role === 'creator' && <p className="tiny faint">Reading this board cost you ${(read.cents / 100).toFixed(2)} at Anthropic.</p>}
        </div>
      </div>
    </Modal>
  )
}

/** The certificate's own boxes for the main switch: the ones that a form has. */
const FORM_MAIN = (form: string): Record<string, true> => (form === 'eic' || form === 'eicr' ? { mainBs: true, mainPoles: true, mainRating: true, mainRcdType: true, mainIdn: true, mainDelay: true } : {})

function Section(p: { i: number | 'board'; open: boolean; on: boolean; no: string; name: string; short: string; doubt: boolean; spare?: boolean; onOpen: () => void; onOn: (v: boolean) => void; children?: React.ReactNode }) {
  return (
    <section data-line={p.i} className={`bp-item ${p.open ? 'open' : ''} ${p.on ? '' : 'off'} ${p.spare ? 'spare' : ''}`}>
      <div className="bp-head">
        <button type="button" className="icon-btn sm" role="checkbox" aria-checked={p.on} aria-label={`Put ${p.no ? `circuit ${p.no}` : 'the board’s details'} on the certificate`} onClick={() => p.onOn(!p.on)}>
          {p.on ? <SquareCheckBig size={18} /> : <Square size={18} />}
        </button>
        <button type="button" className="bp-name" aria-expanded={p.open} onClick={p.onOpen}>
          {p.no && <span className="mono">{p.no}</span>}
          <span className="grow">
            <b>{p.name}</b>
            {p.short && <small>{p.short}</small>}
          </span>
          {p.doubt && p.on && <CircleAlert size={16} className="bp-mark" aria-label="Something here is in doubt" />}
          {p.open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
      </div>
      {p.open && p.children}
    </section>
  )
}
