// The two steps of the quick way that are the schedules of a board: what the circuits are, and what was read on them. The
// readings can be gone through circuit by circuit, as somebody does at the board, or test by test, as they are copied from a
// sheet of notes.

import { ArrowUp, BookCopy, Camera, Check, CircuitBoard, ListPlus, PenLine, Plus, Trash2 } from 'lucide-react'
import { lazy, memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { uid } from '../model/ops'
import { useStore } from '../model/store'
import { useKept } from '../platform/kept'
import { fmtDate, Modal } from '../ui/kit'
import { twice } from '../ui/lazy'
import { askNow, atOrigin, boardName as nameOf, byCircuit, fedFrom, follows, ORIGIN, SPDS, wholeBoard, withRcd, withSpd } from './boardAsks'
import { cableOf, CABLES, COL, DEVICES, deviceWords, FOR_ALL, forAll, isRing, namedAs, putForAll, putWorked, READ_AS, readFor, remade, roundOf, sameSpot, tell, toNa, toRead, USUAL_IN, wiringSays, type ForAll, type Spot } from './circuitAsks'
import { schedules } from './gives'
import { earlierOn, samePlace } from './life'
import { certNo } from './numbering'
import { colKey, saved } from './phrases'
import { offered, tidy, workedOut } from './quick'
import { Big, comeTo, enterOn, FINE, finish, isTyping, More, pressedOn, PressRow, ReadBox, several, startIn, told, useFoot, useQuick, type Press } from './QuickBits'
import { AT_THE_BOARD } from './quickOffers'
import { boardGaps, detailGaps, inWords, type Step } from './quickSteps'
import { blank, BOARD_FIELDS, boards, isExpectedIn, isSpare, newBoard, notHere, str, typed, type BoardSched, type Row } from './schema'
import { isReading, sameAgain } from './tables'
import { lastNumber, USUAL } from './usual'
import { UsualSheet } from './UsualSheet'

const PhotoButton = __ACCOUNTS__ ? lazy(() => twice(() => import('../account/PhotoButton'))) : undefined
const LINES = { columns: [...COL.values()] }

/** The boards of the certificate, and how one line or one board of them is changed. */
function useBoards() {
  const q = useQuick()
  const list = boards(q.data)
  const putBoard = (i: number, fn: (b: BoardSched) => BoardSched, key?: string) => q.set((d) => void (d.boards = boards(d).map((b, n) => (n === i ? fn(b) : b))), key)
  const putRow = (at: Spot, fn: (r: Row) => Row, key?: string) => putBoard(at.b, (b) => ({ ...b, circuits: b.circuits.map((r, n) => (n === at.r ? fn(r) : r)) }), key)
  return { ...q, list, putBoard, putRow, tt: str(q.data.earthing) === 'TT', whole: wholeBoard(q.form) }
}
const called = (r: Row) => (!blank(r.desc) ? [r.no, r.desc].map((x) => x?.trim()).filter(Boolean).join('. ') : blank(r.no) ? 'New circuit' : `Circuit ${r.no.trim()}`)

// ───────── One reading ─────────

/** What is offered for a reading: its usual marks, what the circuit before it has there, and what it can be worked out from. */
function pressesFor(col: string, r: Row, above?: string): Press[] {
  const list: Press[] = (col === 'irV' ? ['500', '250', '1000', 'N/A'] : offered(COL.get(col)!, [], [], r)).map((x) => ({ says: x, v: x }))
  if (above && (col === 'irLL' || col === 'irLE') && !list.some((x) => x.v === above)) list.unshift({ says: `↑ ${above}`, v: above, title: `As above, ${above}` })
  return list
}
interface ReadingProps {
  col: string
  r: Row
  b: BoardSched
  at: Spot
  tt: boolean
  putRow: (at: Spot, fn: (r: Row) => Row, key?: string) => void
  above?: string
  /** They stand one under another, so it is called by its circuit, and what can be pressed for it is in a bar under all of them. */
  lined?: boolean
  onIn?: () => void
  /** The other of the two that are one or the other, R1+R2 and R2. */
  swap?: ReactNode
}
/** One reading of one circuit. It is drawn again when something of its own has changed: with a hundred circuits under one another a letter would draw them all otherwise. */
const Reading = memo(ReadingOf, (a, z) => a.r === z.r && a.b.f === z.b.f && a.col === z.col && sameSpot(a.at, z.at) && a.tt === z.tt && a.above === z.above && a.lined === z.lined && a.swap === z.swap)
function ReadingOf({ col, r, b, at, tt, putRow, above, lined, onIn, swap }: ReadingProps) {
  const def = COL.get(col)!
  const [short, unit] = READ_AS[col]
  const name = lined ? (
    <span className="qk-lineof">
      <b>{r.no || '–'}</b> {r.desc}
    </span>
  ) : (
    short
  )
  const v = r[col] ?? ''
  const mark = `b${at.b}:r${at.r}:${col}`
  const { tone, say } = tell(col, r, b, tt)
  if (def.type === 'tick') return <PressRow label={name} mark={mark} options={offered(def, [])} value={v} onChange={(to) => putRow(at, (x) => typed(x, col, to))} />
  const w = blank(v) ? workedOut(r, col, b.f) : undefined
  return (
    <div className="qk-same" onFocus={onIn}>
      <ReadBox
        label={name}
        unit={unit}
        value={v}
        mark={mark}
        exp={isExpectedIn(r, col)}
        onChange={(to) => putRow(at, (x) => typed(x, col, to), mark)}
        leave={(to) => tidy(def, to) !== to && putRow(at, (x) => typed(x, col, tidy(def, to)), mark)}
        presses={lined ? [] : pressesFor(col, r, above)}
        tone={tone}
        say={isExpectedIn(r, col) ? 'Expected, not measured. Type over it with what you read' : say}
        more={
          w ? (
            <button type="button" className="cx-chip qk-worked" title={`Worked out: ${w.how}. The remarks say so`} onPointerDown={(e) => e.preventDefault()} onClick={() => putRow(at, (x) => putWorked(x, col, w))}>
              = {w.v}
            </button>
          ) : (
            blank(v) && swap
          )
        }
      />
    </div>
  )
}

// ───────── What the circuits are ─────────

export function CircuitsStep() {
  const { form, cert, data, p, set, setCert, list, open, nth } = useBoards()
  const [usual, setUsual] = useState(false)
  const [at, setAt] = useState<Spot | undefined>()
  useEffect(() => {
    const to = spotIn(open)
    if (to) setAt(to)
  }, [open, nth])
  const last = useMemo(() => earlierOn(p, form.id).filter((c) => c.id !== cert.id && boards(c.data).some((b) => b.circuits.length))[0], [p, form.id, cert.id])
  const none = !list.some((b) => b.circuits.length)
  const inJob = p.circuits.length > 0
  const photo = PhotoButton && (
    <Suspense fallback={null}>
      <PhotoButton cert={cert.id} form={form.id} data={data} set={set} first={none} draw={none ? (press) => <Big icon={<Camera size={20} />} title="From a photo of the board" say="Its circuits are read from the photo, for you to check" onClick={press} /> : undefined} onDone={() => {}} />
    </Suspense>
  )
  const add = (b = 0) => {
    set((d) => {
      const now = boards(d).length ? boards(d) : [newBoard(d, uid())]
      d.boards = now.map((x, i) => (i === b ? { ...x, circuits: [...x.circuits, { no: String(lastNumber(x.circuits) + 1), desc: '' }] } : x))
    })
    setAt({ b, r: list[b]?.circuits.length ?? 0 })
  }
  const again = (b: number, n = 1) => {
    set((d) => void (d.boards = boards(d).map((x, i) => (i === b ? { ...x, circuits: [...x.circuits, ...sameAgain(LINES, x.circuits, n, isReading)] } : x))))
    setAt({ b, r: list[b].circuits.length })
  }
  const sheets = (
    <>
      {usual && <UsualSheet data={data} set={set} found={form.id === 'eicr'} onClose={() => setUsual(false)} onDone={() => setUsual(false)} />}
      {at && list[at.b] && (at.r < 0 || list[at.b].circuits[at.r]) && (at.r < 0 ? <BoardSheet i={at.b} onClose={() => setAt(undefined)} /> : <CircuitSheet at={at} onAt={setAt} onAgain={() => again(at.b)} onClose={() => setAt(undefined)} />)}
    </>
  )
  if (none)
    return (
      <>
        {inJob && (
          <Big
            main
            icon={<CircuitBoard size={20} />}
            title="From the build"
            say={`${several(p.circuits.length, 'circuit')}, with whatever has been read on them`}
            onClick={() => {
              setCert((c) => void (c.data.boards = schedules(p, c.covers)))
              told('Brought in from the build')
            }}
          />
        )}
        {photo}
        <Big main={!inJob} icon={<ListPlus size={20} />} title="The usual circuits of a home" say="Press what there is, and each has its device, its cable and its highest Zs" onClick={() => setUsual(true)} />
        {last && (
          <Big
            icon={<BookCopy size={20} />}
            title="As on the last one here"
            say={`${several(boards(last.data).reduce((n, b) => n + b.circuits.filter((r) => !isSpare(r)).length, 0), 'circuit')} from ${certNo(last)}${last.issued ? `, ${fmtDate(last.issued)}` : ''}. None of its readings`}
            onClick={() => {
              set((d) => void (d.boards = (samePlace(last, form).boards as BoardSched[] | undefined)?.map((b) => ({ ...b, circuits: b.circuits.length ? b.circuits : boards(last.data).find((x) => x.id === b.id)!.circuits.filter((r) => !isSpare(r)).map(({ no, desc }) => ({ no, desc })) })) ?? []))
              told(`Brought in from ${certNo(last)}`)
            }}
          />
        )}
        <Big icon={<PenLine size={20} />} title="Type them in" say="One at a time, each like the last with what is different changed" onClick={() => add()} />
        {sheets}
      </>
    )
  return (
    <>
      {list.map((b, i) => (
        <section key={b.id} className="qk-group">
          <button type="button" className="qk-boardhead" onClick={() => setAt({ b: i, r: -1 })}>
            <h3 className="cx-grow">{nameOf(b)}</h3>
            <span className="small muted">{several(b.circuits.filter((r) => !isSpare(r)).length, 'circuit')}</span>
            <PenLine size={15} />
          </button>
          <div className="qk-card">
            {b.circuits.map((r, k) => {
              const gaps = detailGaps(r)
              return (
                <button key={k} type="button" className="qk-cir" onClick={() => setAt({ b: i, r: k })} data-box={`b${i}:r${k}`}>
                  <b className="qk-no">{r.no || '–'}</b>
                  <span className="cx-grow">
                    <span className={`qk-what ${blank(r.desc) ? 'faint' : ''}`}>{r.desc || 'Not named yet'}</span>
                    {!isSpare(r) && <span className="small muted">{deviceWords(r) || 'No device yet'}</span>}
                  </span>
                  {gaps.length > 0 && <span className="chip warn">{several(gaps.length, 'box', 'boxes')}</span>}
                </button>
              )
            })}
            {!b.circuits.length && <p className="qk-none small muted">No circuits yet.</p>}
          </div>
          <div className="qk-presses">
            {b.circuits.length > 0 && (
              <button type="button" className="btn" onClick={() => again(i)} title="The next number, with the same device and cable">
                <Plus size={16} /> Like the last
              </button>
            )}
            <button type="button" className="btn" onClick={() => add(i)}>
              <Plus size={16} /> Another circuit
            </button>
          </div>
        </section>
      ))}
      <div className="qk-foot-of">
        <button type="button" className="btn ghost" onClick={() => setUsual(true)}>
          <ListPlus size={16} /> Usual circuits
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            set((d) => void (d.boards = [...boards(d), newBoard(d, uid(), `DB${boards(d).length + 1}`)]))
            setAt({ b: list.length, r: -1 })
          }}
        >
          <Plus size={16} /> Another board
        </button>
        {photo}
      </div>
      {sheets}
    </>
  )
}

/** Photos of a board go on being read while the rest is filled in. Whoever is told that they have been, and asks to see it, has it in front of them at whichever step they are, and then the circuits as they are with it. */
export function ReadMeanwhile({ step }: { step: Step }) {
  const { form, cert, data, set, steps, go } = useQuick()
  const to = steps.find((x) => x.kind === 'circuits')
  if (!PhotoButton || !to || to === step) return null
  const done = () => {
    // how many were put on is said over the circuits as well
    const { said } = useStore.getState()
    go(to.id)
    useStore.setState({ said })
  }
  return (
    <div hidden>
      <Suspense fallback={null}>
        <PhotoButton cert={cert.id} form={form.id} data={data} set={set} first={false} draw={() => null} onDone={done} />
      </Suspense>
    </div>
  )
}

/** Everything a circuit is made of, to be pressed. What follows from it, as the most its Zs may be, follows by itself. */
function CircuitSheet({ at, onAt, onAgain, onClose }: { at: Spot; onAt: (at: Spot) => void; onAgain: () => void; onClose: () => void }) {
  const { list, putRow, putBoard, s, tt, open } = useBoards()
  const b = list[at.b]
  const r = b.circuits[at.r]
  const put = (to: Row, key?: string) => putRow(at, (x) => remade(x, to, tt), key && `b${at.b}:r${at.r}:${key}`)
  const offer = (col: string, more: readonly string[] = []): Press[] => [...new Set([...more, ...offered(COL.get(col)!, b.circuits, saved(s, colKey(col)), r)])].map((v) => ({ says: v, v }))
  const box = (col: string, label: string, unit?: string, more?: { wide?: boolean; long?: boolean; number?: boolean; presses?: readonly Press[]; say?: string; onPress?: (v: string) => void }) => (
    <ReadBox label={label} unit={unit} value={r[col] ?? ''} mark={`b${at.b}:r${at.r}:${col}`} onChange={(v) => put({ [col]: v }, col)} onPress={more?.onPress} presses={more?.presses ?? offer(col)} wide={more?.wide} long={more?.long} number={more?.number ?? !!unit} say={more?.say} />
  )
  // one that was put there like another has its name still to be given
  const twin = !blank(r.desc) && b.circuits.some((x, k) => k !== at.r && x.desc === r.desc)
  // the names stay for as long as this one is open: whoever has pressed the wrong one has the right one to press
  const here = `${at.b}:${at.r}`
  const [came, setCame] = useState({ here: '', naming: false, like: undefined as Row | undefined, usual: false })
  if (came.here !== here) setCame({ here, naming: blank(r.desc) || twin, like: twin ? r : undefined, usual: false })
  const name = (v: string) => {
    // that it is one more of the same is said already
    if (!v && twin) return
    const to = namedAs(r, v, came.like)
    put(to)
    setCame({ ...came, usual: !!v && (!blank(to.rating) || !blank(to.live)) })
  }
  const more = b.circuits.length > at.r + 1
  // each is begun from the top of it, with its name ready to be typed for whoever is typing
  const sheet = useRef<HTMLDivElement>(null)
  const typing = useRef(false)
  const went = useRef(false)
  useLayoutEffect(() => {
    const el = sheet.current
    const desk = window.matchMedia(FINE).matches
    el?.closest('.modal-body')?.scrollTo({ top: 0 })
    const name = twin ? el?.querySelector<HTMLInputElement>('[data-box$=":desc"] input') : undefined
    if (name && (typing.current || desk)) {
      comeTo(name, true)
      name.select()
    } else if (!startIn(el, typing.current) && went.current && desk) {
      // all of it is there: for whoever is going through them with Enter the next press goes on again, and the last one is done with
      el?.closest('.modal')?.querySelector<HTMLElement>(more ? '.qk-onto' : '.qk-shut')?.focus({ preventScroll: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each time another one is come to
  }, [at.b, at.r])
  const onward = () => {
    typing.current = isTyping()
    went.current = true
    if (more) onAt({ ...at, r: at.r + 1 })
    else onAgain()
  }
  return (
    <Modal
      title={called(r)}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn qk-bin"
            onClick={() => {
              onClose()
              putBoard(at.b, (x) => ({ ...x, circuits: x.circuits.filter((_, n) => n !== at.r) }))
              told('Circuit taken off')
            }}
            aria-label="Take this circuit off"
          >
            <Trash2 size={16} />
          </button>
          <button type="button" className="btn qk-onto" onPointerDown={(e) => e.preventDefault()} onClick={onward}>
            <span className="ellipsis">{more ? `Next: ${inWords(called(b.circuits[at.r + 1]))}` : 'One more like it'}</span>
          </button>
          <button type="button" className="btn primary qk-shut" onClick={onClose}>
            <Check size={16} /> Done
          </button>
        </>
      }
    >
      <div ref={sheet} key={at.r} className="cx-root qk-reads" onPointerDownCapture={(e) => pressedOn(e.target)} onKeyDown={(e) => enterOn(e, onward)}>
        {box('no', 'Number', undefined, { presses: [] })}
        {box('desc', 'What it is', undefined, { wide: true, presses: came.naming || blank(r.desc) ? NAMES : [], onPress: name, say: came.usual ? USUAL_IN : undefined })}
        {!isSpare(r) && (
          <>
            {box('bs', 'Its device', undefined, { wide: true, presses: DEVICES.map(([v, says]) => ({ says, v, title: v })) })}
            {!/^BS (88|3036|1361)/.test(r.bs ?? '') && box('type', 'Type')}
            {box('rating', 'Rating', 'A')}
            <CableBox live={r.live ?? ''} cpc={r.cpc ?? ''} mark={`b${at.b}:r${at.r}:live`} onChange={(live, cpc) => put({ live, cpc }, 'live')} />
            {box('rcdType', 'RCD type', undefined, { presses: ['A', 'AC', 'F', 'B', 'N/A'].map((v) => ({ says: v === 'N/A' ? 'No RCD' : v, v })) })}
            {!notHere(r.rcdType) && box('rcdIdn', 'RCD trips at', 'mA')}
            <More say="Everything else about it" start={REST.some((k) => open === `b${at.b}:r${at.r}:${k}`)}>
              <div className="qk-reads">
                {box('wiring', 'Type of wiring', undefined, { say: wiringSays(r.wiring ?? '') })}
                {box('method', 'Reference method')}
                {box('points', 'Points served', undefined, { number: true, presses: [] })}
                {box('ka', 'Breaking capacity', 'kA')}
                {box('maxT', 'Must trip within', 's')}
                {box('maxZs', 'Highest Zs', 'Ω', { presses: [] })}
                {box('rcdBs', 'RCD standard', undefined, { wide: true })}
                {box('rcdRating', 'RCD rating', 'A')}
                {box('remarks', 'Remarks', undefined, { wide: true, long: true })}
              </div>
            </More>
          </>
        )}
      </div>
    </Modal>
  )
}

/** What is under “Everything else about it”, which is open where somebody has been brought to one of these. */
const REST = ['wiring', 'method', 'points', 'ka', 'maxT', 'maxZs', 'rcdBs', 'rcdRating', 'remarks']
const NAMES = [...USUAL.map((x) => x.name), 'Spare'].map((v): Press => ({ says: v, v }))
const PAIRS = CABLES.map(([live, cpc]): Press => ({ says: `${live}/${cpc}`, v: `${live}/${cpc}`, title: `${live} mm² with a ${cpc} mm² earth` }))
/** The two sizes of a cable in one box, as they are said: 2.5/1.5. What is typed stays as it is typed until the box is left. */
function CableBox({ live, cpc, mark, onChange }: { live: string; cpc: string; mark: string; onChange: (live: string, cpc: string) => void }) {
  const [typed, setTyped] = useState<string>()
  const put = (v: string) => onChange(...cableOf(v))
  return <ReadBox label="Cable, mm²" value={typed ?? [live, cpc].filter((x) => !blank(x)).join('/')} mark={mark} number={false} onChange={(v) => (setTyped(v), put(v))} onPress={(v) => (setTyped(undefined), put(v))} leave={() => setTyped(undefined)} presses={PAIRS} say={blank(live) ? undefined : 'Live, then earth'} />
}

/** What a board is, and what feeds it. */
function BoardSheet({ i, onClose }: { i: number; onClose: () => void }) {
  const { list, set } = useBoards()
  const b = list[i]
  return (
    <Modal
      title={nameOf(b)}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn qk-bin"
            aria-label="Take this board off"
            onClick={() => {
              onClose()
              set((d) => void (d.boards = boards(d).filter((_, n) => n !== i)))
              told(`${nameOf(b)} taken off this certificate`)
            }}
          >
            <Trash2 size={16} />
          </button>
          <span className="grow" />
          <button type="button" className="btn primary" onClick={onClose}>
            <Check size={16} /> Done
          </button>
        </>
      }
    >
      <div className="cx-root qk-reads" onPointerDownCapture={(e) => pressedOn(e.target)} onKeyDown={(e) => enterOn(e, onClose)}>
        {BOARD_FIELDS.filter((f) => !READ_HERE.has(f.id) && (!f.quiet || !blank(b.f[f.id]))).map((f) => (
          <BoardBox key={f.id} i={i} id={f.id} />
        ))}
      </div>
    </Modal>
  )
}
/** One box of what a board is. */
function BoardBox({ i, id }: { i: number; id: string }) {
  const { list, data, putBoard, p } = useBoards()
  const f = BOARD_FIELDS.find((x) => x.id === id)!
  const [v, mark] = [list[i].f[id] ?? '', `b${i}:${id}`]
  const put = (to: string) => putBoard(i, (x) => ({ ...x, f: { ...x.f, [id]: to } }), mark)
  if (f.type === 'select') return <PressRow label={f.label} mark={mark} fact options={f.options!.filter(Boolean)} value={v} onChange={put} />
  const others = list.flatMap((x, n) => (n === i ? [] : [nameOf(x)]))
  // two of them are not called the same, and one is fed from another
  const names = id === 'name' ? p.boards.map((x) => x.name).filter((x) => !others.includes(x)) : [...p.boards.map((x) => x.name), ...others]
  return <ReadBox label={f.label} unit={f.unit} mark={mark} number={!!f.unit} wide={!f.unit} value={v} onChange={put} presses={boardOffers(id, [...new Set(names)], str(data.mainLocation))} />
}
const READ_HERE = new Set(['zdb', 'ipf', 'polarity', 'phaseSeq', 'spdStatus'])
const boardOffers = (id: string, names: readonly string[], main: string): Press[] => {
  const of: Record<string, readonly string[]> = { name: names, suppliedFrom: [ORIGIN, ...names], location: [...new Set([main, ...AT_THE_BOARD])].filter(Boolean).slice(0, 5), ocpdBs: ['BS 1361', 'BS 88-3', 'BS 88-2', 'BS EN 60898'], ocpdType: ['2', 'gG', 'B', 'C'], ocpdRating: ['60', '80', '100'], rcdBs: ['BS EN 61008', 'N/A'], rcdRating: ['63', '80', '100', 'N/A'], rcdIdn: ['30', '100', 'N/A'] }
  return (of[id] ?? []).map((v) => ({ says: v, v }))
}

// ───────── What was read ─────────

type Way = 'circuit' | 'test'

export function ReadingsStep({ step }: { step: Step }) {
  const { list, go, steps } = useBoards()
  const [way, setWay] = useKept<Way>('cert-read', 'circuit', ['circuit', 'test'])
  const round = roundOf(list)
  if (!round.length)
    return (
      <>
        <p className="muted">There are no circuits on it yet.</p>
        <Big main icon={<CircuitBoard size={20} />} title="The circuits first" onClick={() => go(steps[steps.indexOf(step) - 1]?.id ?? 'who')} />
      </>
    )
  return (
    <>
      <div className="seg qk-way" role="group" aria-label="How to go through them">
        {(['circuit', 'test'] as const).map((x) => (
          <button key={x} type="button" className={way === x ? 'on' : ''} aria-pressed={way === x} onClick={() => setWay(x)}>
            {x === 'circuit' ? 'Circuit by circuit' : 'Test by test'}
          </button>
        ))}
      </div>
      {way === 'circuit' ? <ByCircuit round={round} /> : <ByTest round={round} />}
    </>
  )
}

/**
 * What can be put down for all of them at once. Every one is somebody's finding, so nothing goes in without its press.
 * They are pressed one after another: one that has been stays where it is, or the next would move from under the finger.
 */
function ForEvery({ start, at }: { start?: boolean; /** Which page of the readings it is on. */ at: string }) {
  const { set, p, list } = useBoards()
  const [had, setHad] = useState<{ at: string; is: Partial<Record<ForAll['id'], { x: ForAll; v?: string }>> }>({ at, is: {} })
  const left = forAll(list, p)
  const done = had.at === at ? had.is : {}
  const all = FOR_ALL.flatMap((id) => left.find((x) => x.id === id) ?? done[id]?.x ?? [])
  if (!all.length) return null
  const put = (x: ForAll, v?: string) => {
    set((d) => void (d.boards = putForAll(boards(d), x.id, p, v)))
    setHad({ at, is: { ...done, [x.id]: { x, v } } })
    told(`${[x.says, v, v && x.unit].filter(Boolean).join(' ')}: ${several(x.n, 'circuit')}`)
  }
  const isDone = (x: ForAll) => !left.includes(x)
  return (
    <More say="For every circuit at once" start={start}>
      <p className="small muted">Only where nothing is written yet: the number is how many circuits.</p>
      <div className="qk-everyone">
        {all.map((x) =>
          x.of ? (
            <span key={x.id} className="qk-of" role="group" aria-label={x.says}>
              <span className="small">{x.says}</span>
              {x.of.map((v) => (
                <button key={v} type="button" className={`btn sm ${isDone(x) ? (done[x.id]?.v === v ? 'qk-did' : 'qk-past') : ''}`} aria-disabled={isDone(x) || undefined} onClick={() => !isDone(x) && put(x, v)}>
                  {[v, x.unit].filter(Boolean).join(' ')}
                </button>
              ))}
            </span>
          ) : (
            <button key={x.id} type="button" className={`btn sm ${isDone(x) ? 'qk-did' : ''}`} aria-disabled={isDone(x) || undefined} aria-label={`${x.says}, ${isDone(x) ? 'done for' : 'for'} ${several(x.n, 'circuit')}`} onClick={() => !isDone(x) && put(x)}>
              {x.says} <span className="qk-n">{x.n}</span>
            </button>
          ),
        )}
      </div>
    </More>
  )
}

/** What is still empty at one of them. */
function openAt(at: Spot, list: readonly BoardSched[], p: Parameters<typeof toRead>[2], whole: boolean): number {
  const b = list[at.b]
  return at.r < 0 ? boardGaps(b, whole).length : toRead(b.circuits[at.r], b, p).length
}
function spotIn(open: string): Spot | undefined {
  const m = /^b(\d+):(?:r(\d+):)?/.exec(open)
  return m ? { b: Number(m[1]), r: m[2] === undefined ? -1 : Number(m[2]) } : undefined
}
/** Its place in the row of them all is brought into sight. */
const intoSight = (el: HTMLElement | null) => el?.closest('.qk-room')?.querySelector('.qk-spots .qk-here')?.scrollIntoView({ block: 'nearest', inline: 'center' })

/** One card at a time: the board, and then each of its circuits. */
function ByCircuit({ round }: { round: readonly Spot[] }) {
  const { list, p, open, nth, putRow, tt, whole } = useBoards()
  const [now, setNow] = useState<Spot>(() => spotIn(open) ?? round.find((x) => openAt(x, list, p, whole)) ?? round[0])
  useEffect(() => {
    const to = spotIn(open)
    if (to) setNow(to)
  }, [open, nth])
  const i = Math.max(0, round.findIndex((x) => sameSpot(x, now)))
  const at = round[i]
  const b = list[at.b]
  const r = at.r < 0 ? undefined : b.circuits[at.r]
  const card = useRef<HTMLDivElement>(null)
  const typing = useRef(false)
  /** The one where R2 was read, and not R1+R2. */
  const [alone, setAlone] = useState<Spot>()
  const r2 = !!alone && sameSpot(alone, at)
  const to = (x: Spot) => {
    typing.current = isTyping()
    finish()
    setNow(x)
  }
  const next = round.find((x, k) => k > i && openAt(x, list, p, whole) > 0)
  const say = (x: Spot) => (x.r < 0 ? `at ${nameOf(list[x.b])}` : inWords(called(list[x.b].circuits[x.r])))
  useFoot({ ...(next ? { says: `Next: ${say(next)}`, next: () => to(next) } : {}), ...(i > 0 ? { back: () => to(round[i - 1]) } : {}) })
  useLayoutEffect(() => {
    intoSight(card.current)
    if (!open || !sameSpot(at, spotIn(open) ?? { b: -1, r: -1 })) startIn(card.current, typing.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each time another one is come to
  }, [at.b, at.r])
  const before = [...b.circuits.slice(0, Math.max(0, at.r))].reverse().find((x) => !isSpare(x))
  const none = r ? toNa(r, b, p) : []
  return (
    <>
      <div className="qk-spots" role="group" aria-label="The circuits">
        {round.map((x) => {
          const left = openAt(x, list, p, whole)
          return (
            <button key={`${x.b}:${x.r}`} type="button" className={`${sameSpot(x, at) ? 'qk-here' : ''} ${left ? '' : 'qk-done'}`} aria-label={`${say(x)}${left ? '' : ', filled in'}`} aria-current={sameSpot(x, at) || undefined} onPointerDown={(e) => e.preventDefault()} onClick={() => to(x)}>
              {x.r < 0 ? <CircuitBoard size={16} /> : list[x.b].circuits[x.r].no || '–'}
            </button>
          )
        })}
      </div>
      {!r && <ForEvery start at={`${at.b}`} />}
      <div ref={card} key={`${at.b}:${at.r}`} className="qk-card qk-cirread">
        <header>
          {r ? <b className="qk-no">{r.no || '–'}</b> : <CircuitBoard size={22} />}
          <span className="cx-grow">
            <b>{r ? r.desc || 'Not named yet' : `At ${nameOf(b)}`}</b>
            <span className="small muted">{r ? [deviceWords(r), list.length > 1 ? nameOf(b) : ''].filter(Boolean).join(' · ') : 'Read at the board itself'}</span>
          </span>
        </header>
        <div className="qk-reads qk-close">
          {r ? (
            <>
              {readFor(r, b, p, r2).map((col) => (
                <Reading
                  key={col}
                  col={col}
                  r={r}
                  b={b}
                  at={at}
                  tt={tt}
                  putRow={putRow}
                  above={before?.[col]}
                  swap={
                    (col === 'r1r2' || col === 'r2only') && (
                      <button type="button" className="cx-chip" title={col === 'r1r2' ? 'It was R2 that was read, with a long lead' : 'It was R1+R2 that was read'} onPointerDown={(e) => e.preventDefault()} onClick={() => setAlone(col === 'r1r2' ? at : undefined)}>
                        {col === 'r1r2' ? 'R2' : 'R1+R2'} instead
                      </button>
                    )
                  }
                />
              ))}
              {none.length > 0 && (
                <button type="button" className="btn sm qk-self" onClick={() => putRow(at, (x) => none.reduce((y, k) => typed(y, k, 'N/A'), x))}>
                  N/A for {none.map((k) => READ_AS[k][0].split(',')[0]).join(', ')}
                </button>
              )}
              <Served at={at} />
              <ReadBox label="Remarks" wide long spare number={false} value={r.remarks ?? ''} mark={`b${at.b}:r${at.r}:remarks`} onChange={(v) => putRow(at, (x) => typed(x, 'remarks', v), `b${at.b}:r${at.r}:remarks`)} />
            </>
          ) : (
            <BoardReads i={at.b} />
          )}
        </div>
      </div>
      {r && <ForEvery at={`${at.b}:${at.r}`} />}
    </>
  )
}

/** How many points a circuit serves, where nobody has said: a drawn job has counted them. It can be left, and nothing stops at it. */
function Served({ at }: { at: Spot }) {
  const { list, putRow } = useBoards()
  const v = list[at.b].circuits[at.r].points
  const [ask] = useState(() => blank(v))
  if (!ask) return null
  const mark = `b${at.b}:r${at.r}:points`
  return <ReadBox label={READ_AS.points[0]} spare value={v ?? ''} mark={mark} onChange={(to) => putRow(at, (x) => typed(x, 'points', to), mark)} />
}

/** What a board is, as far as nobody has said it yet, and what is read at it. */
function BoardReads({ i }: { i: number }) {
  const { list, data, putBoard, whole } = useBoards()
  const b = list[i]
  const [all, setAll] = useState(false)
  // what has been asked since it was come to stays on the screen once it is filled in
  const [asked, setAsked] = useState<readonly string[]>([])
  const now = whole ? askNow(b).filter((k) => !asked.includes(k)) : []
  if (now.length) setAsked([...asked, ...now])
  const others = list.filter((_, n) => n !== i)
  const from = (to: Row) => putBoard(i, (x) => fedFrom(x, to, follows(x, list, data)))
  const feeder = others.find((x) => str(b.f.suppliedFrom).startsWith(nameOf(x)))
  const by = feeder?.circuits.filter((r) => !isSpare(r) && !blank(r.no)) ?? []
  const put = (id: string, key?: boolean) => (v: string) => putBoard(i, (x) => ({ ...x, f: { ...x.f, [id]: v } }), key ? `b${i}:${id}` : undefined)
  // the first board is at the origin more often than not, and what was read there is a press away
  const at = (id: 'ze' | 'ipf', says: string): Press[] => (i === 0 && !blank(data[id]) ? [{ says: `${says} ${str(data[id])}`, v: str(data[id]), title: `The same as at the origin, ${str(data[id])}` }] : [])
  const spd = b.f.spdType
  return (
    <>
      {asked.includes('suppliedFrom') && (
        <ReadBox
          label="Supplied from"
          wide
          number={false}
          mark={`b${i}:suppliedFrom`}
          value={b.f.suppliedFrom ?? ''}
          onChange={put('suppliedFrom', true)}
          onPress={(v) => from(v === ORIGIN ? atOrigin(data, others) : { suppliedFrom: v })}
          presses={[ORIGIN, ...new Set(others.map(nameOf))].map((v) => ({ says: v, v }))}
          say={blank(b.f.suppliedFrom) && !blank(data.supplyBs) ? `${ORIGIN} puts in what you have said of the supply and the main switch` : undefined}
        />
      )}
      {asked.includes('suppliedFrom') && feeder && by.length > 0 && (
        <PressRow label="By its circuit" fact options={by.map((r) => r.no)} value={by.find((r) => byCircuit(feeder, r).suppliedFrom === b.f.suppliedFrom)?.no ?? ''} onChange={(no) => from(no ? byCircuit(feeder, by.find((r) => r.no === no)!) : { suppliedFrom: nameOf(feeder) })} />
      )}
      {(['location', 'ocpdBs', 'ocpdType', 'ocpdRating', 'rcdType', 'rcdBs', 'rcdRating', 'rcdIdn'] as const).map((id) =>
        !asked.includes(id) ? null : id === 'rcdType' ? (
          <PressRow key={id} label="An RCD for all of it" fact mark={`b${i}:rcdType`} options={['None', 'A', 'AC', 'F', 'B']} value={notHere(b.f.rcdType) ? 'None' : (b.f.rcdType ?? '')} onChange={(v) => putBoard(i, (x) => withRcd(x, v === 'None' ? 'N/A' : v))} />
        ) : (
          <BoardBox key={id} i={i} id={id} />
        ),
      )}
      {asked.includes('spdType') && <PressRow label="Surge device" fact mark={`b${i}:spdType`} options={['None', ...new Set([...SPDS, ...(blank(spd) || notHere(spd) ? [] : [spd])])]} value={notHere(spd) ? 'None' : (spd ?? '')} onChange={(v) => putBoard(i, (x) => withSpd(x, v === 'None' ? 'N/A' : v))} />}
      <ReadBox label="Zdb" unit="Ω" mark={`b${i}:zdb`} value={b.f.zdb ?? ''} onChange={put('zdb', true)} presses={[...at('ze', 'Ze'), { says: 'LIM', v: 'LIM' }]} />
      <ReadBox label="Ipf" unit="kA" mark={`b${i}:ipf`} value={b.f.ipf ?? ''} onChange={put('ipf', true)} presses={[...at('ipf', 'Origin'), { says: 'LIM', v: 'LIM' }]} />
      <PressRow label="Supply polarity confirmed" mark={`b${i}:polarity`} options={['Yes', 'No']} value={b.f.polarity ?? ''} onChange={put('polarity')} />
      {(b.f.phases === '3' || (!blank(b.f.phaseSeq) && !notHere(b.f.phaseSeq))) && <PressRow label="Phase sequence confirmed" mark={`b${i}:phaseSeq`} options={['Yes', 'No', 'N/A']} value={b.f.phaseSeq ?? ''} onChange={put('phaseSeq')} />}
      {((!blank(spd) && !notHere(spd)) || (!blank(b.f.spdStatus) && !notHere(b.f.spdStatus))) && <PressRow label="Surge device shows" mark={`b${i}:spdStatus`} options={['Operational', 'Not operational', 'N/A']} value={b.f.spdStatus ?? ''} onChange={put('spdStatus')} />}
      <button type="button" className="btn sm qk-self" onClick={() => setAll(true)}>
        Everything about this board
      </button>
      {all && <BoardSheet i={i} onClose={() => setAll(false)} />}
    </>
  )
}

/** One test at a time, every circuit that has it under one another: a sheet of notes is typed straight down, and what is the same as usual is one press each. */
function ByTest({ round }: { round: readonly Spot[] }) {
  const { list, p, open, nth, set, putRow, tt, whole } = useBoards()
  const lines = round.filter((x) => x.r >= 0)
  const row = (x: Spot) => list[x.b].circuits[x.r]
  const tests = new Map(lines.map((x) => [x, readFor(row(x), list[x.b], p)]))
  const wants = (x: Spot, col: string) => tests.get(x)!.includes(col)
  // R2 alone can be put in for any that has no R1+R2, and nothing waits for it
  const asks = (x: Spot, col: string) => wants(x, col) || col === 'points' || (col === 'r2only' && blank(row(x).r1r2) && !isRing(row(x), p))
  const cols = Object.keys(READ_AS).filter((k) => k !== 'remarks' && lines.some((x) => asks(x, k)))
  const left = (k: string) => (k === 'board' ? list.filter((b) => boardGaps(b, whole).length).length : lines.filter((x) => (k === 'points' || wants(x, k)) && blank(row(x)[k])).length)
  const all = ['board', ...cols]
  const colIn = () => /^b\d+:(?:r\d+:)?(.+)$/.exec(open)?.[1]
  const [now, setNow] = useState(() => colIn() ?? all.find((k) => left(k)) ?? all[0])
  useEffect(() => {
    const to = colIn()
    if (to) setNow(/^b\d+:r/.test(open) ? to : 'board')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each time somebody is sent here
  }, [open, nth])
  const col = all.includes(now) ? now : all[0]
  const at = all.indexOf(col)
  const next = all.find((k, n) => n > at && left(k) > 0)
  const typing = useRef(false)
  const to = (k: string) => {
    typing.current = isTyping()
    finish()
    setNow(k)
  }
  const name = (k: string) => (k === 'board' ? 'at the board' : READ_AS[k][0])
  const box = useRef<HTMLDivElement>(null)
  useFoot({ ...(next ? { says: `Next: ${name(next)}`, next: () => to(next) } : {}), ...(at > 0 ? { back: () => to(all[at - 1]) } : {}) })
  const mine = lines.filter((x) => asks(x, col))
  /** The one the keyboard is in, or else the first with nothing in it: what is pressed in the bar goes there. */
  const [on, setOn] = useState<Spot>()
  const here = on && mine.some((x) => sameSpot(x, on)) ? on : (mine.find((x) => blank(row(x)[col])) ?? mine[0])
  useLayoutEffect(() => {
    intoSight(box.current)
    setOn(undefined)
    if (!open) startIn(box.current, typing.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each time another one is come to
  }, [col])
  const def = COL.get(col)
  const empty = mine.filter((x) => blank(row(x)[col]))
  const fill = (v: string) => {
    set((d) => void (d.boards = boards(d).map((b, bi) => ({ ...b, circuits: b.circuits.map((r, ri) => (empty.some((x) => x.b === bi && x.r === ri) ? typed(r, col, v) : r)) }))))
    told(`${name(col)} ${v}: ${several(empty.length, 'circuit')}`)
  }
  const work = empty.flatMap((x) => {
    const w = def && !def.type ? workedOut(row(x), col, list[x.b].f) : undefined
    return w ? [{ x, w }] : []
  })
  /** One pressed goes in, and the next is ready for its own. */
  const press = (v: string) => {
    if (!here) return
    const k = mine.findIndex((x) => sameSpot(x, here))
    putRow(here, (x) => typed(x, col, v))
    const after = mine.slice(k + 1).find((x) => blank(row(x)[col])) ?? mine[k + 1]
    if (!after) return setOn(here)
    setOn(after)
    if (isTyping()) box.current?.querySelector<HTMLElement>(`[data-box="b${after.b}:r${after.r}:${col}"] input`)?.focus()
    else box.current?.querySelector(`[data-box="b${after.b}:r${after.r}:${col}"]`)?.scrollIntoView({ block: 'nearest' })
  }
  /** What can be put down for all that are left: how many points each serves is counted for one at a time. */
  const whatFor = def?.type === 'tick' ? ['✓', 'LIM', 'N/A'] : def ? pressesFor(col, {}).map((x) => x.v) : []
  const over = here && mine[mine.findIndex((x) => sameSpot(x, here)) - 1]
  const above = over && row(over)[col]
  const bar = def && !def.type && here ? pressesFor(col, row(here), above) : []
  return (
    <>
      <div className="qk-spots" role="group" aria-label="The tests">
        {all.map((k) => (
          <button key={k} type="button" className={`${k === col ? 'qk-here' : ''} ${left(k) ? '' : 'qk-done'}`} aria-current={k === col || undefined} onPointerDown={(e) => e.preventDefault()} onClick={() => to(k)}>
            {k === 'board' ? 'Board' : READ_AS[k][0]}
          </button>
        ))}
      </div>
      {col === 'board' && <ForEvery start at={col} />}
      <div ref={box} key={col} className={`qk-card ${col === 'board' ? '' : 'qk-column'}`}>
        {col === 'board'
          ? list.map((b, i) => (
              <section key={b.id} className="qk-reads qk-close">
                {list.length > 1 && <h3>{nameOf(b)}</h3>}
                <BoardReads i={i} />
              </section>
            ))
          : list.map((b, bi) => {
              const those = mine.filter((x) => x.b === bi)
              if (!those.length) return null
              return (
                <section key={b.id} className="qk-reads qk-close">
                  {list.length > 1 && <h3>{nameOf(b)}</h3>}
                  {those.map((x) => (
                    <div key={x.r} className={here && sameSpot(x, here) && bar.length ? 'qk-now' : ''}>
                      <Reading
                        col={col}
                        r={row(x)}
                        b={b}
                        at={x}
                        tt={tt}
                        putRow={putRow}
                        lined
                        onIn={() => setOn(x)}
                      />
                    </div>
                  ))}
                </section>
              )
            })}
        {lines.length > mine.length && col !== 'board' && <p className="small muted qk-foot">{several(lines.length - mine.length, 'circuit has', 'circuits have')} nothing to read here.</p>}
        {bar.length > 0 && (
          <div className="qk-keys" data-foot role="group" aria-label={`For ${here ? called(row(here)) : ''}`}>
            {above && !bar.some((x) => x.v === above) && (
              <button type="button" className="btn sm" onPointerDown={(e) => e.preventDefault()} onClick={() => press(above)} aria-label={`As above, ${above}`}>
                <ArrowUp size={15} /> {above}
              </button>
            )}
            {bar.map((x) => (
              <button key={x.says} type="button" className="btn sm" onPointerDown={(e) => e.preventDefault()} onClick={() => press(x.v)}>
                {x.says}
              </button>
            ))}
          </div>
        )}
      </div>
      {((empty.length > 1 && whatFor.length > 0) || work.length > 0) && col !== 'board' && (
        <div className="qk-presses">
          {work.length > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                set((d) => void (d.boards = boards(d).map((b, bi) => ({ ...b, circuits: b.circuits.map((r, ri) => work.reduce((y, { x, w }) => (x.b === bi && x.r === ri ? putWorked(y, col, w) : y), r)) }))))
                told(`${name(col)} worked out for ${several(work.length, 'circuit')}`)
              }}
            >
              Work out {several(work.length, 'circuit')}: {work[0].w.how}
            </button>
          )}
          {empty.length > 1 && whatFor.length > 0 && (
            <span className="qk-of">
              <span className="small muted">All {empty.length} left</span>
              {whatFor.map((v) => (
                <button key={v} type="button" className="btn sm" onClick={() => fill(v)}>
                  {v}
                </button>
              ))}
            </span>
          )}
        </div>
      )}
      {col !== 'board' && <ForEvery at={col} />}
    </>
  )
}
