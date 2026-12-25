// Testing a board one test at a time, with a big box for the reading: what is read where the board is, the dead tests of
// every circuit, then a stop before the supply goes on, then the live ones.

import { ArrowUpToLine, Calculator, Check, ChevronLeft, ChevronRight, FileText, Power, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { isOpen } from '../elec/bs7671'
import { calcAll, judgeZs, measuredZdb, type CircuitResult } from '../elec/calc'
import { boardLeft, calcR1R2, calcZs, dateTest, findingKey, findings, fromPoints, recordReading, sameReading, takeCalcR1R2, takeCalcZs, takeFromPoints, testSteps, zsStale, type FromPoints, type TestKey, type TestStep } from '../elec/readings'
import { ringApart } from '../elec/ring'
import { isAway } from '../model/away'
import { pointKind } from '../model/catalog'
import { circuitRef } from '../model/ops'
import { useProject, useStore } from '../model/store'
import type { ID, Project } from '../model/types'
import { Heed } from '../ui/Heed'
import { fmtOhm, Modal, Seg, Toggle } from '../ui/kit'
import { BoardReadings } from './BoardEditor'
import { roomNameOf } from './Diagram'
import { toCertificate } from './onCert'
import { limitOhm, quickFor, ReadingInput, type ReadingValue, setTest } from './Reading'
import { SupplyReadings } from './Supply'

/** One screen: what is read at the board itself, or a test on one circuit or on every one that shares an RCD. */
type Stop = { t: 'board' } | { t: 'test'; key: TestKey; ids: ID[] } | { t: 'live' } | { t: 'end' }

function plan(p: Project, boardId: ID, missing: boolean): Stop[] {
  const res = calcAll(p)
  const board = p.boards.find((b) => b.id === boardId)
  const cs = p.circuits.filter((c) => c.boardId === boardId).sort((a, b) => a.way - b.way || a.phase.localeCompare(b.phase))
  const steps = cs.flatMap((c) => testSteps(res.get(c.id)!).filter((s) => !s.extra).map((s) => ({ c, s })))
  const dead: Stop[] = []
  const live: Stop[] = []
  const shared = new Set<TestKey>()
  for (const { c, s } of steps) {
    let ids = [c.id]
    let done = s.done
    // the main switch RCD is one device: it is tested once, for all it protects
    if ((s.key === 'rcdMs' || s.key === 'rcdButton') && res.get(c.id)!.rcd?.board) {
      if (shared.has(s.key)) continue
      shared.add(s.key)
      const all = steps.filter((x) => x.s.key === s.key && res.get(x.c.id)!.rcd?.board)
      // one that has it already comes first: it is what the box shows
      ids = [...all.filter((x) => x.s.done), ...all.filter((x) => !x.s.done)].map((x) => x.c.id)
      done = all.every((x) => x.s.done)
    }
    if (!(missing && done)) (s.live ? live : dead).push({ t: 'test', key: s.key, ids })
  }
  const first: Stop[] = board && (!missing || boardLeft(p, board).length) ? [{ t: 'board' }] : []
  return [...first, ...dead, ...(live.length ? [{ t: 'live' } as Stop] : []), ...live, { t: 'end' }]
}

/** Whether a board has a test on any of its circuits with nothing written down for it. */
const wants = (p: Project, boardId: ID) => plan(p, boardId, true).some((x) => x.t === 'test')

const TITLE: Partial<Record<TestKey, string>> = {
  r1: 'Ring r1: line, end to end',
  rn: 'Ring rn: neutral, end to end',
  r2: 'Ring r2: earth (cpc), end to end',
  irLL: 'Insulation, live to live',
  irLE: 'Insulation, live to earth',
  zs: 'Zs: earth fault loop',
  rcdMs: 'RCD trip time',
}

function howTo(r: CircuitResult, key: TestKey): string {
  const c = r.circuit
  switch (key) {
    case 'r1':
      return 'Take both legs out at the board. Read from one end of the line to the other.'
    case 'rn':
      return 'The same on the neutral. It should be within 0.05 Ω of r1.'
    case 'r2':
      return `The same on the earth.${r.r1m && r.r2m > r.r1m * 1.05 ? ` It is a smaller conductor, so expect about ${(r.r2m / r.r1m).toFixed(2)} times r1.` : ''}`
    case 'r1r2':
      return c.kind === 'ring'
        ? 'Join the line of one leg to the earth of the other, both ways. Read line to earth at every socket, and write down the highest.'
        : `Join line and earth at the board. Read between them at ${c.kind === 'lighting' ? 'the furthest light, with its switch on, and write down the highest' : c.kind === 'distribution' ? 'the far end' : 'the furthest point, and write down the highest'}.`
    case 'irLL':
      return `${r.phases === 3 ? 'Between the lines, and from each to neutral' : 'Line to neutral'}, with loads unplugged or isolated${c.kind === 'lighting' ? ', lamps out and switches on' : ''}. Use 250 V where surge protection or electronics cannot be taken out.`
    case 'irLE':
      return 'Line and neutral joined together, to earth.'
    case 'polarity':
      return 'The line goes to the switch or the fuse, and to the right terminal at every point.'
    case 'zs':
      return `At the ${c.kind === 'distribution' ? 'far end' : 'furthest point'}, with the supply on.${r.rcd ? ' Use the no-trip range, so that the RCD stays in.' : ''}`
    case 'rcdMs':
      return `Test at ${r.rcd?.idn ? `${r.rcd.idn} mA` : 'its rated current'}, on both half cycles. Write down the longer time.${r.rcd?.board ? ' This is the main switch: it puts the whole board off, and the time goes down for every circuit it protects.' : ''}`
    case 'rcdButton':
      return `Press the test button on the RCD. It should trip at once.${r.rcd?.board ? ' It puts the whole board off.' : ''}`
    default:
      return 'Press the test button on the AFDD. It should trip.'
  }
}

/** What to make of what has been written down. */
function verdict(r: CircuitResult, s: TestStep): { ok: boolean; warn?: boolean; text: string } | undefined {
  const t = r.circuit.test
  const v = t[s.key]
  // an expected figure is not a reading to pass or fail
  if (v === undefined || s.carried) return undefined
  if (typeof v === 'boolean') return v ? { ok: true, text: s.key === 'polarity' ? 'Correct' : 'It tripped' } : { ok: false, text: s.key === 'polarity' ? 'Recorded as wrong. Put it right before the supply goes on.' : 'Recorded as not working.' }
  if (s.kind === 'ir') return v < 1 ? { ok: false, text: 'Below the 1 MΩ minimum' } : v < 2 ? { ok: false, warn: true, text: 'Passes, but low. Worth finding out why.' } : { ok: true, text: 'Passes' }
  if (s.kind === 'ms') return isOpen(v) ? { ok: false, text: 'It did not trip' } : s.bad ? { ok: false, text: `Over the ${s.limit} ms limit` } : { ok: true, text: 'Passes' }
  if (isOpen(v)) return { ok: false, text: s.key === 'zs' ? 'No earth here, or no path back for a fault' : 'Open circuit: there is a break, or a conductor out of its terminal' }
  if (s.key === 'zs') {
    const z = judgeZs(r, v)
    return z ? { ok: false, warn: z.level === 'warn', text: z.text } : { ok: true, text: s.limit === undefined ? 'Written down. There is no limit to check it against: the maker gives it.' : 'Passes' }
  }
  if (s.key === 'rn' && t.r1 !== undefined && ringApart(t.r1, v)) return { ok: false, text: `${Math.abs(t.r1 - v).toFixed(2)} Ω away from r1. Look for a loose connection.` }
  if (s.bad) return { ok: false, text: `${(v - (s.expected ?? 0)).toFixed(2)} Ω more than the cable length gives. Check the joints.` }
  return { ok: true, text: s.expected === undefined ? 'Written down' : 'Agrees with the cable length' }
}

export function GuidedTest(props: { boardId: ID; onClose: () => void }) {
  const p = useProject()
  const { mutate } = useStore.getState()
  const [boardId, setBoardId] = useState(props.boardId)
  const [missing, setMissing] = useState(() => wants(p, props.boardId))
  // laid out once, so that what has just been filled in does not drop out from under the next one
  const [stops, setStops] = useState(() => plan(p, props.boardId, missing))
  const [i, setI] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  const boards = p.boards.filter((b) => p.circuits.some((c) => c.boardId === b.id))
  const board = p.boards.find((b) => b.id === boardId)
  const at = Math.min(i, stops.length - 1)
  const stop = stops[at]
  const res = calcAll(p)
  const over = (id: ID, only: boolean) => {
    setBoardId(id)
    setMissing(only)
    setStops(plan(p, id, only))
    setI(0)
  }
  const go = (by: number) => setI(Math.max(0, Math.min(stops.length - 1, at + by)))

  useEffect(() => {
    // on a small phone on its side what there is to read can be as tall as the dialog: the box to write in comes first
    wrap.current?.querySelector('.guide-read, .guide-ticks')?.scrollIntoView({ block: 'nearest' })
    wrap.current?.querySelector<HTMLInputElement>('.guide-box input')?.focus({ preventScroll: true })
  }, [at, stops])

  if (!board) return null
  const tests = stops.filter((x) => x.t === 'test')
  const n = stops.slice(0, at + 1).filter((x) => x.t === 'test').length
  const troubles = p.circuits.filter((c) => c.boardId === boardId).flatMap((c) => findings(p, res.get(c.id)!).filter((f) => f.level !== 'pass' && !isAway(p, findingKey(c.id, f), `t:${f.code}`)).map((f) => ({ c, f })))
  const trouble = troubles.length > 0 && (
    <div className="col gap4">
      {troubles.map(({ c, f }) => (
        <Heed key={findingKey(c.id, f)} k={findingKey(c.id, f)} kind={`t:${f.code}`} level={f.level === 'fail' ? 'fail' : 'warn'} title={`${circuitRef(p, c)}. ${c.name}`} text={f.text}>
          <b>
            {circuitRef(p, c)}. {c.name}:
          </b>{' '}
          {f.text}
        </Heed>
      ))}
    </div>
  )

  let body
  let foot
  const back = (
    <button className="btn guide-back" onClick={() => go(-1)} disabled={at === 0} aria-label="Back">
      <ChevronLeft size={18} />
    </button>
  )
  if (stop.t === 'board') {
    const origin = !p.circuits.some((c) => c.id === board.fedBy)
    const rod = p.supply.earthing === 'TT' || p.supply.earthing === 'IT'
    body = (
      <>
        <div>
          <h3>{origin ? 'Where the supply comes in' : 'At this board'}</h3>
          <p className="small muted" style={{ marginTop: 4 }}>
            {origin
              ? `Read Ze with the main switch off and the earthing conductor out of its terminal, so that nothing but ${rod ? 'the electrode' : 'the supplier’s earth'} is read, and put it back before anything goes on. ${p.supply.phases === 3 ? 'Ipf is what all three lines together would give: twice the line to neutral reading is near enough, and on the safe side.' : 'Ipf is the higher of line to neutral and line to earth.'}`
              : 'Zdb and Ipf are read at the terminals coming in, with the supply to this board on.'}
          </p>
        </div>
        {origin && <SupplyReadings />}
        <BoardReadings id={boardId} rest={origin} />
      </>
    )
    foot = (
      <button className="btn primary" onClick={() => go(1)}>
        On to the circuits <ChevronRight size={18} />
      </button>
    )
  } else if (stop.t === 'live') {
    const cut = plan(p, boardId, true).filter((x) => x.t !== 'board').findIndex((x) => x.t !== 'test')
    body = (
      <>
        <h3>{cut > 0 ? 'Before the live tests' : 'The dead tests are done'}</h3>
        {cut > 0 && (
          <div className="issue warn">
            {cut} dead test{cut === 1 ? ' has' : 's have'} nothing written down yet.
          </div>
        )}
        {trouble || (cut <= 0 && <div className="issue info">Nothing recorded so far is out of limits.</div>)}
        <p className="small">
          The rest are live tests. Before the supply goes on: put right anything above, put back every cover and blank, reconnect what was taken out, and make sure nobody is working on these circuits.
        </p>
      </>
    )
    foot = (
      <button className="btn primary" onClick={() => go(1)}>
        <Power size={17} /> The supply is on
      </button>
    )
  } else if (stop.t === 'end') {
    const left = plan(p, boardId, true).filter((x) => x.t === 'test').length
    const here = boardLeft(p, board)
    // the next one round that still has something to test
    const from = boards.findIndex((b) => b.id === boardId)
    const next = [...boards.slice(from + 1), ...boards.slice(0, Math.max(0, from))].find((b) => wants(p, b.id))
    const ids = p.circuits.filter((c) => c.boardId === boardId).map((c) => c.id)
    body = (
      <>
        <h3>{left ? 'That is the end of the list' : `Every test on ${board.name} is written down`}</h3>
        <p className="small">
          {left ? `${left} test${left === 1 ? ' has' : 's have'} nothing written down yet. ` : ''}
          {here.length > 0 ? `Still to put in at the board: ${here.join(', ')}.` : left ? '' : 'The readings are on the schedule, ready for the certificate.'}
        </p>
        {trouble}
        <div className="guide-on">
          {(left > 0 || here.length > 0) && (
            <button className="btn" onClick={() => over(boardId, true)}>
              Go back to what is missing
            </button>
          )}
          {next && (
            <button className={`btn ${left ? '' : 'primary'}`} onClick={() => over(next.id, true)}>
              <ChevronRight size={17} /> Next board: {next.name}
            </button>
          )}
          <button
            className={`btn ${left || next ? '' : 'primary'}`}
            onClick={() => {
              props.onClose()
              toCertificate(ids)
            }}
          >
            <FileText size={17} /> Fill in the certificate
          </button>
        </div>
      </>
    )
    foot = (
      <button className="btn" onClick={props.onClose}>
        Done
      </button>
    )
  } else {
    // one device for them all: a reading that was there already for one of them is the reading for the rest
    const next = () => {
      const [first, ...rest] = stop.ids
      const from = p.circuits.find((c) => c.id === first)
      const bare = rest.filter((id) => {
        const on = calcAll(p).get(id)
        return on && !testSteps(on).find((x) => x.key === stop.key)?.done
      })
      if (from && bare.length) mutate((d) => bare.forEach((id) => sameReading(from.test, d.circuits.find((c) => c.id === id)!.test, stop.key)))
      go(1)
    }
    body = <Test key={at} p={p} stop={stop} live={stops.slice(0, at).some((x) => x.t === 'live')} onNext={next} set={(fn) => mutate((d) => stop.ids.forEach((id) => fn(d, id)), `g${stop.key}${stop.ids[0]}`)} />
    const on = res.get(stop.ids[0])
    const done = !!on && !!testSteps(on).find((x) => x.key === stop.key)?.done
    foot = (
      <>
        <button className="btn" onClick={() => go(1)}>
          Skip
        </button>
        <button className="btn primary" disabled={!done} onClick={next}>
          Next <ChevronRight size={18} />
        </button>
      </>
    )
  }

  return (
    <Modal
      className="guide"
      title={`Testing ${board.name}`}
      onClose={props.onClose}
      footer={
        <>
          {back}
          {foot}
        </>
      }
    >
      <div ref={wrap} className="col gap12">
        <div className="col" style={{ gap: 6 }}>
          <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={tests.length} aria-valuenow={n} aria-label="How far through the tests">
            <i style={{ width: `${stop.t === 'end' ? 100 : (Math.max(0, n - (stop.t === 'test' ? 1 : 0)) / Math.max(1, tests.length)) * 100}%` }} />
          </div>
          <div className="row small muted guide-at">
            {boards.length > 1 && at === 0 ? (
              <select className="input grow" style={{ minWidth: 0 }} value={boardId} aria-label="Board" onChange={(e) => over(e.target.value, wants(p, e.target.value))}>
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="grow">{stop.t === 'test' ? `Test ${n} of ${tests.length}` : ''}</span>
            )}
            <Toggle label="Only what is missing" checked={missing} onChange={(v) => over(boardId, v)} />
          </div>
        </div>
        {body}
      </div>
    </Modal>
  )
}

function Test(props: { p: Project; stop: Extract<Stop, { t: 'test' }>; live: boolean; onNext: () => void; set: (fn: (d: Project, id: ID) => void) => void }) {
  const { p, stop, set } = props
  const r = calcAll(p).get(stop.ids[0])
  const s = r && testSteps(r).find((x) => x.key === stop.key)
  // the voltage the last circuit was tested at is the one the tester is still set to
  const c = r?.circuit
  const last = c?.test.irVolts ?? p.circuits.find((x) => x.boardId === c?.boardId && x.test.irVolts)?.test.irVolts ?? 500
  const [volts, setVolts] = useState(last)
  if (!r || !s || !c) return null
  const t = c.test
  const key = stop.key
  const tick = key === 'polarity' || key === 'rcdButton' || key === 'afddButton' ? key : undefined
  const kind = s.kind === 'tick' ? undefined : s.kind
  const v = verdict(r, s)
  const write = (x: ReadingValue) =>
    set((d, id) => {
      if (tick) return
      recordReading(d, id, key as Exclude<TestKey, 'polarity' | 'rcdButton' | 'afddButton'>, x)
      const on = d.circuits.find((q) => q.id === id)
      if (kind === 'ir' && on && typeof x === 'number') on.test.irVolts = volts
    })
  // tapped again, it is taken back
  const answer = (x: boolean) =>
    set((d, id) => {
      const on = d.circuits.find((q) => q.id === id)!.test
      on[tick!] = t[tick!] === x ? undefined : x
      dateTest(on)
    })
  const mark = tick ? undefined : t.marks?.[key as keyof NonNullable<typeof t.marks>]
  const zs = key === 'zs' && (!t.zsCalc || zsStale(p, c)) ? calcZs(p, c) : undefined
  const rr = key === 'r1r2' && !t.rrCalc ? calcR1R2(c) : undefined
  const zdb = measuredZdb(p, r.board)
  // written down point by point already
  const got = stop.ids.length === 1 ? fromPoints(p, c) : {}
  const high = key === 'r1r2' || key === 'zs' ? got[key] : undefined
  const at = high && p.points.find((x) => x.id === high.at)
  const several = p.points.filter((x) => x.circuitId === c.id).length
  const take = (of: FromPoints) => {
    const { mutate, toastUndo } = useStore.getState()
    mutate((d) => takeFromPoints(d, c.id, of))
    toastUndo('Taken from the points')
  }
  return (
    <>
      <div className="row" style={{ minWidth: 0 }}>
        <span className="swatch" style={{ background: stop.ids.length > 1 ? 'var(--muted)' : c.color }} />
        <b className="grow ellipsis">{stop.ids.length > 1 ? `Main switch RCD, for ${stop.ids.length} circuits` : `${circuitRef(p, c)}. ${c.name}`}</b>
        <span className={`chip ${props.live ? 'warn' : ''}`}>{props.live ? 'Live test' : 'Dead test'}</span>
      </div>
      <div>
        <h3>{TITLE[key] ?? s.label}</h3>
        <p className="small muted" style={{ marginTop: 4 }}>
          {howTo(r, key)}
        </p>
      </div>
      {kind === 'ir' && (
        <div className="row wrap">
          <span className="small muted">Tester set to</span>
          <Seg
            value={String(volts)}
            onChange={(x) => {
              setVolts(Number(x))
              if (t[key] !== undefined) set((d, id) => void (d.circuits.find((q) => q.id === id)!.test.irVolts = Number(x)))
            }}
            options={[250, 500, 1000].map((x) => ({ value: String(x), label: `${x} V` }))}
          />
        </div>
      )}
      {tick ? (
        <div className="guide-ticks">
          <button className={`btn ${t[tick] === true ? 'ok' : ''}`} aria-pressed={t[tick] === true} onClick={() => answer(true)}>
            <Check size={20} /> {tick === 'polarity' ? 'Correct' : 'It tripped'}
          </button>
          <button className={`btn ${t[tick] === false ? 'bad' : ''}`} aria-pressed={t[tick] === false} onClick={() => answer(false)}>
            <X size={20} /> {tick === 'polarity' ? 'Wrong' : 'It did not'}
          </button>
        </div>
      ) : (
        kind && (
          <div className="guide-read">
            <div className={`guide-box ${v ? (v.ok ? 'ok' : v.warn ? 'warn' : 'bad') : ''}`}>
              <ReadingInput kind={kind} plain label={`${TITLE[key] ?? s.label}, ${c.name}`} value={t[key as 'r1']} mark={mark} onChange={write} onEnter={() => s.done && props.onNext()} />
              <span className="unit">{kind === 'ir' ? 'MΩ' : kind === 'ms' ? 'ms' : 'Ω'}</span>
            </div>
            <div className="guide-quick">
              {quickFor(kind).map((q) => (
                <button key={q.label} className={`btn ${mark === q.value ? 'on' : ''}`} title={q.say} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => write(q.value)}>
                  {q.label}
                </button>
              ))}
            </div>
          </div>
        )
      )}
      <div className="guide-say" aria-live="polite">
        <span>
          {s.expected !== undefined && (
            <>
              Expect about <b className="mono">{fmtOhm(s.expected)} Ω</b>
            </>
          )}
          {s.expected !== undefined && s.limit !== undefined && ' · '}
          {s.limit !== undefined && (
            <>
              {kind === 'ir' ? 'At least' : s.expected !== undefined ? 'no more than' : 'No more than'}{' '}
              <b className="mono">
                {kind === 'ohm' ? limitOhm(s.limit) : s.limit} {kind === 'ir' ? 'MΩ' : kind === 'ms' ? 'ms' : 'Ω'}
              </b>
            </>
          )}
        </span>
        {v ? <b style={{ color: `var(--${v.ok ? 'ok' : v.warn ? 'warn' : 'bad'})` }}>{v.text}</b> : mark ? <b>{mark === 'LIM' ? 'Down as a limitation. Say why in the remarks.' : 'Down as not applicable'}</b> : s.carried ? <b style={{ color: 'var(--warn)' }}>This is the expected figure. Type what you read.</b> : null}
      </div>
      {high && at && (
        <button className="btn offer" onClick={() => take({ [key]: high })}>
          <ArrowUpToLine size={16} />
          <span>
            Use {fmtOhm(high.v)} Ω, the highest at the points: {at.label || pointKind(at.kind).label}, {roomNameOf(p, at)}
          </span>
        </button>
      )}
      {key === 'polarity' && got.polarity && (
        <button className="btn offer" onClick={() => take({ polarity: true })}>
          <ArrowUpToLine size={16} /> <span>It is right at {several === 1 ? 'its one point' : `all ${several} points`}: tick it</span>
        </button>
      )}
      {rr !== undefined && !high && (
        <button className="btn offer" onClick={() => set((d, id) => void takeCalcR1R2(d, d.circuits.find((q) => q.id === id)!))}>
          <Calculator size={16} />{' '}
          <span>
            Use (r1 {fmtOhm(t.r1)} + r2 {fmtOhm(t.r2)}) ÷ 4 = {fmtOhm(rr)} Ω
          </span>
        </button>
      )}
      {zs !== undefined && !high && (
        <button className="btn offer" onClick={() => set((d, id) => void takeCalcZs(d, d.circuits.find((q) => q.id === id)!))}>
          <Calculator size={16} />{' '}
          <span>
            Use Zdb {fmtOhm(zdb)} + R1+R2 {fmtOhm(t.r1r2)} = {fmtOhm(zs)} Ω
          </span>
        </button>
      )}
      {(key === 'r1r2' || key === 'zs' || key === 'polarity') && several > 1 && !s.done && !high && !got.polarity && (
        <button className="btn ghost" onClick={() => useStore.getState().setUi({ testView: 'points', activeCircuitId: c.id })}>
          Write it down point by point
        </button>
      )}
      {s.carried && (
        <button className="btn" onClick={() => write(t[key as 'r1'])}>
          <Check size={16} /> It reads that: I measured it
        </button>
      )}
      {stop.ids.length === 1 && (
        <div className="field">
          <label>Remarks on this circuit, for the certificate</label>
          <input value={t.remarks ?? ''} onChange={(e) => setTest(c.id, (x) => (e.target.value ? void (x.remarks = e.target.value) : void delete x.remarks), 'rem')} />
        </div>
      )}
    </>
  )
}
