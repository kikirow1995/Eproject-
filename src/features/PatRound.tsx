// Going round the appliances with a tester: what there is to test room by room, what is due first, and one at a time with its boxes,
// the next a press away. What is done here goes on the record of each, and the certificate takes it from there.

import { ArrowLeft, Check, ChevronLeft, ChevronRight, ClipboardList, FilePlus2, FileText, Footprints, MapPin, Plug, Plus, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { aboutThis } from '../certs/equipment'
import { nameAndNo } from '../certs/names'
import { testerHere } from '../certs/testers'
import { roomForItem } from '../geom/geom'
import { judgePat } from '../elec/pat'
import { dueState, monthsOf, plateOf, typeName, whichAre } from '../model/assets'
import { count } from '../model/included'
import { FAILED_SO, WHY_NOT, keepTest, missTest, nextRound, patRecord, patRound, startPat, testedNow, testWords, wantsTest, type PatDraft, type Round } from '../model/patround'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { Asset, ID, PatRecord, Project } from '../model/types'
import { whoIsHere } from '../platform/me'
import { Chips, FindBox, Heads, Some, Under } from '../ui/Arrange'
import { CompanyStrip } from '../ui/Company'
import { confirmDialog, fmtDate, Modal, Text } from '../ui/kit'
import { twice } from '../ui/lazy'
import { UndoRedo } from '../ui/Undo'
import { PatBoxes, PatMore } from './PatBoxes'
import { sure } from './patSure'
import { toForm } from './onCert'
import './pat.css'

/** What it is chosen from is fetched when something is to be added, and not before. */
const PatAdd = lazy(() => twice(() => import('./PatAdd')))

const act = () => useStore.getState()

/** The round, as a line on the Assets page: how many there are, and how many of them want testing. */
export function PatLine() {
  const p = useProject()
  const ro = useStore(readOnly)
  const r = useMemo(() => patRound(p), [p])
  if (ro || !r.list.length) return null
  const due = r.list.filter((a) => testedNow(a) === 'todo' && wantsTest(a)).length
  const on = r.done > 0 && r.done < r.list.length
  return (
    <button className="card click pat-line" data-edit onClick={() => act().setUi({ pat: 'round' })}>
      <Plug size={20} />
      <span className="grow">
        <b>PAT testing</b>
        <small>
          {count(r.list.length, 'appliance')}
          {on ? `, ${r.done} done` : due ? `, ${due} due` : ', none due yet'}
        </small>
      </span>
      {on && <b className="small">Carry on</b>}
      <ChevronRight size={18} />
    </button>
  )
}

/** How one of them stands: by what became of it on this visit or, before that, by when it is due. */
function Stands({ a }: { a: Asset }) {
  const now = testedNow(a)
  if (now === 'pass') return <span className="chip ok">Pass</span>
  if (now === 'fail') return <span className="chip bad">Fail</span>
  if (now === 'missed') return <span className="chip warn">{a.missed!.why}</span>
  const d = dueState(a)
  if (d === 'none') return <span className="chip">{a.pat.length ? `Tested ${fmtDate(a.pat[0].date)}` : 'Never tested'}</span>
  return <span className={`chip ${d === 'overdue' ? 'bad' : d === 'soon' ? 'warn' : ''}`}>{`${d === 'overdue' ? 'Was due' : 'Due'} ${fmtDate(a.nextDue)}`}</span>
}

type Show = 'all' | 'due' | 'todo' | 'failed' | 'missed'

/** What was put down last: whoever did it, the day and the tester go on to the next. With the job as it was left by it, so that it can be taken back for as long as nothing else has been done. */
interface Saved {
  rec?: PatRecord
  id: ID
  name: string
  how: string
  p: Project | null
}

export function PatRound() {
  const p = useProject()
  const { pat } = useUi()
  const { setUi } = act()
  const [show, setShow] = useState<Show>('all')
  const [q, setQ] = useState('')
  const [last, setLast] = useState<Saved>()
  /** Something is being added: in this room, unless another is said. */
  const [adding, setAdding] = useState<{ roomId?: ID }>()
  const all = useMemo(() => patRound(p), [p])
  const due = useMemo(() => patRound(p, { due: true }), [p])
  const round = show === 'due' ? due : all
  const rooms = useMemo(() => {
    const stands: Partial<Record<Show, ReturnType<typeof testedNow>>> = { todo: 'todo', failed: 'fail', missed: 'missed' }
    const want = stands[show]
    const room = new Map(round.rooms.flatMap((r) => r.items.map((a) => [a.id, `${r.room} ${r.where}`])))
    const asked = new Set(whichAre(round.list, q, (a) => [a.name, typeName(a, p), a.make, a.model, a.serial, room.get(a.id)].join(' ')))
    return round.rooms.map((r) => ({ ...r, rows: r.items.filter((a) => asked.has(a) && (!want || testedNow(a) === want)) })).filter((r) => r.rows.length)
  }, [round, show, q, p])
  const now = pat === 'round' ? undefined : p.assets.find((a) => a.id === pat)
  const next = nextRound(round, undefined)
  const cert = aboutThis(p, 'pat')
  const left = round.list.length - round.done
  // in the room of the one that was seen to last, which is where somebody will be standing
  const add = () => setAdding({ roomId: all.rooms.find((r) => r.items.some((a) => a.id === (last?.id ?? next?.id)))?.id })
  return (
    <>
      <div className="topbar">
        <button className="icon-btn" aria-label="Back to the assets" title="Back to the assets" onClick={() => setUi({ pat: undefined })}>
          <ArrowLeft size={18} />
        </button>
        <div className="title grow ellipsis">PAT testing</div>
        <UndoRedo />
        {next ? (
          <button className="btn primary" onClick={() => setUi({ pat: next.id })}>
            {round.done ? 'Carry on' : 'Start'} <ChevronRight size={16} />
          </button>
        ) : (
          <button className="btn primary" onClick={() => toForm('pat')}>
            {cert ? <FileText size={16} /> : <FilePlus2 size={16} />} Certificate
          </button>
        )}
      </div>
      <div className="page">
        <div className="page-inner col gap12">
          <CompanyStrip phone />
          <div className="card tight pat-top">
            <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={round.list.length} aria-valuenow={round.done} aria-label="How far round">
              <i style={{ width: `${(round.done / Math.max(1, round.list.length)) * 100}%` }} />
            </div>
            <div className="pat-sum">
              <b>
                {round.done} of {round.list.length} done
              </b>
              {round.failed > 0 && <span className="bad-text">{round.failed} failed</span>}
              {round.missed > 0 && <span className="warn-text">{round.missed} not tested</span>}
              <span className="grow" />
              <span className="row" style={{ gap: 6 }}>
                <button className="btn sm" title="Something that plugs in and is not on the drawing yet" onClick={add}>
                  <Plus size={14} /> Add one
                </button>
                {next && (
                  <button className="btn sm" title="Every appliance here goes on it, with its results where it has been tested" onClick={() => toForm('pat')}>
                    {cert ? <FileText size={14} /> : <FilePlus2 size={14} />} {cert ? nameAndNo(cert) : 'Make the certificate'}
                  </button>
                )}
              </span>
            </div>
          </div>
          <Chips<Show>
            label="Which of them to show"
            value={show}
            onChange={setShow}
            all={[
              { id: 'all', label: 'All', n: all.list.length },
              { id: 'due', label: 'Due', n: due.list.length - due.done },
              { id: 'todo', label: 'To do', n: left },
              { id: 'failed', label: 'Failed', n: all.failed },
              { id: 'missed', label: 'Not tested', n: all.missed },
            ]}
          />
          {all.list.length > 8 && <FindBox value={q} onChange={setQ} placeholder="A number, a name or a room" label="Find an appliance" />}
          {rooms.length === 0 && <div className="muted small">{q ? 'None of them match.' : all.list.length ? 'None here.' : 'Nothing that plugs in is on the drawing yet. Add each one as you come to it.'}</div>}
          <Heads groups={rooms} every={`${show}:${q}`}>
            {(r, folded) => {
              const done = r.items.filter((a) => testedNow(a) !== 'todo').length
              return (
                <Under key={r.id} label={[r.room, r.where].filter(Boolean).join(' · ')} n={r.rows.length} folded={folded || (show === 'all' && !q && done === r.items.length)} extra={done > 0 && <span className="tiny muted">{done === r.items.length ? 'All done' : `${done} done`}</span>}>
                  <div className="pat-rows">
                    <Some rows={r.rows} every={`${show}:${q}`}>
                      {(some) =>
                        some.map((a) => (
                          <button key={a.id} className="pat-row" onClick={() => setUi({ pat: a.id })}>
                            <span className="code-chip">{a.tag || 'No number'}</span>
                            <span className="grow">
                              <span className="two-lines small bold">{a.name}</span>
                              {(a.make || a.model) && <small className="ellipsis">{[a.make, a.model].filter(Boolean).join(' ')}</small>}
                            </span>
                            <Stands a={a} />
                          </button>
                        ))
                      }
                    </Some>
                    {!q && show === 'all' && (
                      <button className="pat-row more" onClick={() => setAdding({ roomId: r.id })}>
                        <Plus size={16} /> Something else in here
                      </button>
                    )}
                  </div>
                </Under>
              )
            }}
          </Heads>
        </div>
      </div>
      {adding && (
        <Suspense fallback={null}>
          <PatAdd roomId={adding.roomId} onClose={() => setAdding(undefined)} />
        </Suspense>
      )}
      {now && <Sheet key={now.id} a={now} round={round} due={show === 'due'} last={last} onSaved={setLast} />}
    </>
  )
}

/** Where to look for it. */
const roomOf = (p: Project, a: Asset): string => {
  const l = p.buildings.find((b) => b.id === a.buildingId)?.levels.find((x) => x.id === a.levelId)
  return roomForItem(l, a)?.name ?? l?.name ?? ''
}

/** One of them, to be tested. One that has been done on this visit is there to be put right, or to be tested again. */
function Sheet({ a, round, due, last, onSaved }: { a: Asset; round: Round; /** Only what was due is being gone round. */ due: boolean; last?: Saved; onSaved: (x: Saved | undefined) => void }) {
  const p = useProject()
  const settings = useStore((s) => s.settings)
  const { setUi, mutate, goTo } = act()
  const begin = (fresh: boolean): { rec: PatDraft; months: number; fix?: number } => {
    const done = testedNow(a)
    if (fresh || (done !== 'pass' && done !== 'fail')) return startPat(p, a, whoIsHere(settings)?.name, testerHere(settings, true), last?.rec)
    const { was: _was, before: _before, months: _months, ...rec } = a.pat[0]
    return { rec, months: monthsOf(a, 0), fix: 0 }
  }
  const [start, setStart] = useState(() => begin(false))
  const [rec, setRec] = useState(start.rec)
  const [again, setAgain] = useState(start.months)
  /** What is known of it, with what has been read off its plate beside this test. */
  const [known] = useState(() => plateOf(p, a))
  const [plate, setPlate] = useState(known)
  /** What is being asked before it is put away: what became of one that failed, or why one could not be tested. */
  const [ask, setAsk] = useState<'fail' | 'missed'>()
  const body = useRef<HTMLDivElement>(null)
  const foot = useRef<HTMLButtonElement>(null)
  const set = (x: Partial<PatDraft>) => setRec((r) => ({ ...r, ...x }))
  const says = judgePat(rec, plate)
  const at = round.list.findIndex((x) => x.id === a.id)
  const dirty = plate !== known || JSON.stringify(rec) !== JSON.stringify(start.rec)

  // with a keyboard there to type on, straight to the first reading. On a phone one would come up over the rest
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) body.current?.querySelector<HTMLInputElement>('.pat-read input')?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    if (ask === 'fail') body.current?.querySelector('.pat-fail')?.scrollIntoView({ block: 'end' })
  }, [ask])

  const leave = async () => !dirty || (await confirmDialog('Leave this test?', 'What you have put in has not been saved to the record yet.', 'Leave it', false))
  const to = async (by: number) => {
    const next = round.list[(at + by + round.list.length) % round.list.length]
    if (next && next.id !== a.id && (await leave())) setUi({ pat: next.id })
  }
  /** On to the next that nobody has been to, or back to the list when that was the last of them. */
  const onward = (how: string, r: PatRecord | undefined) => {
    const now = act().project
    onSaved({ rec: r, id: a.id, name: [a.tag, a.name].filter(Boolean).join(' '), how, p: now })
    const next = now && nextRound(patRound(now, { due }), a.id)
    setUi({ pat: next?.id ?? 'round' })
    if (!next) act().toastUndo(`${a.name}: ${how}. That is all of them`)
  }
  const save = async (result: PatRecord['result']) => {
    if (!(await sure(says, result))) return
    const r = patRecord(a, rec, result)
    mutate((d) => keepTest(d, a.id, r, again, plate, start.fix))
    onward(result, r)
  }
  const miss = (why: string) => {
    mutate((d) => {
      const x = d.assets.find((k) => k.id === a.id)
      if (x) missTest(x, why)
    })
    onward(why.toLowerCase(), last?.rec)
  }
  const go = async (walk?: boolean) => {
    if (await leave()) goTo({ t: 'asset', id: a.id }, walk)
  }
  const fail = () => {
    if (!rec.note.trim() && says.why.length) set({ note: says.why.join('. ') })
    setAsk('fail')
  }
  const done = testedNow(a)
  const canUndo = !!last && last.p === p && last.id !== a.id
  return (
    <Modal
      className="guide pat"
      dirty={dirty}
      title={
        <span className="row" style={{ minWidth: 0 }}>
          <span className="code-chip">{a.tag || 'No number'}</span>
          <span className="ellipsis">{a.name}</span>
        </span>
      }
      onClose={() => setUi({ pat: 'round' })}
      footer={
        ask ? (
          <>
            <button className="btn guide-back" aria-label="Back" onClick={() => setAsk(undefined)}>
              <ChevronLeft size={18} />
            </button>
            {ask === 'fail' ? (
              <button className="btn fail" onClick={() => void save('fail')}>
                Save as failed
              </button>
            ) : (
              <div className="pat-why">
                {WHY_NOT.map((x) => (
                  <button key={x} className="btn" onClick={() => miss(x)}>
                    {x}
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <button ref={says.says === 'fail' ? foot : undefined} className={`btn ${says.says === 'fail' ? 'fail' : ''}`} onClick={fail}>
              <X size={18} /> Fail
            </button>
            {start.fix === undefined && (
              <button className="btn" onClick={() => setAsk('missed')}>
                Not tested
              </button>
            )}
            <button ref={says.says === 'fail' ? undefined : foot} className={`btn ${says.says === 'fail' ? '' : 'pass'}`} onClick={() => void save('pass')}>
              <Check size={18} /> Pass
            </button>
          </>
        )
      }
    >
      <div ref={body} className="col gap12">
        <div className="pat-at">
          <button className="icon-btn" aria-label="The one before" title="The one before" onClick={() => void to(-1)}>
            <ChevronLeft size={18} />
          </button>
          <span className="grow pat-far">
            <b className="ellipsis">{roomOf(p, a)}</b>
            <span className="muted">{`${round.done} of ${round.list.length} done`}</span>
          </span>
          <button className="icon-btn" aria-label="Show it on the plan" title="Show it on the plan" onClick={() => void go()}>
            <MapPin size={18} />
          </button>
          <button className="icon-btn" aria-label="Walk to it" title="Walk to it" onClick={() => void go(true)}>
            <Footprints size={18} />
          </button>
          <button className="icon-btn" aria-label="Its record" title="Its record: make, serial number, history" onClick={() => setUi({ assetId: a.id })}>
            <ClipboardList size={18} />
          </button>
          <button className="icon-btn" aria-label="The next one" title="The next one, leaving this for later" onClick={() => void to(1)}>
            <ChevronRight size={18} />
          </button>
        </div>
        {canUndo && (
          <div className="pat-was" role="status">
            <span className="grow ellipsis">
              {last.name}: <b className={last.how === 'pass' ? 'ok-text' : last.how === 'fail' ? 'bad-text' : ''}>{last.how}</b>
            </span>
            <button
              className="btn sm"
              onClick={() => {
                act().undo()
                onSaved(undefined)
                setUi({ pat: last.id })
              }}
            >
              Undo
            </button>
          </div>
        )}
        {(done === 'pass' || done === 'fail') && (
          <div className="pat-was">
            <span className="grow two-lines">
              {start.fix === undefined ? 'Testing it again' : `${done === 'pass' ? 'Passed' : 'Failed'} on ${fmtDate(a.pat[0].date)}: ${testWords(a.pat[0])}`}
            </span>
            {start.fix !== undefined && (
              <button
                className="btn sm"
                onClick={() => {
                  const x = begin(true)
                  setStart(x)
                  setRec(x.rec)
                  setAgain(x.months)
                }}
              >
                Test it again
              </button>
            )}
          </div>
        )}
        {(a.make || a.model || a.serial) && <div className="tiny muted two-lines">{[[a.make, a.model].filter(Boolean).join(' '), a.serial && `serial number ${a.serial}`].filter(Boolean).join(' · ')}</div>}
        <PatBoxes rec={rec} set={set} plate={plate} setPlate={setPlate} onEnter={() => foot.current?.focus()} />
        {ask === 'fail' ? (
          <div className="col gap8 pat-fail">
            <Text label="What is wrong with it" value={rec.note} area rows={2} onChange={(note) => set({ note })} />
            <div className="label">What was done about it</div>
            <div className="row wrap" style={{ gap: 6 }}>
              {FAILED_SO.map((x) => (
                <button key={x} type="button" className={`find-chip ${rec.did === x ? 'on' : ''}`} aria-pressed={rec.did === x} onClick={() => set({ did: rec.did === x ? undefined : x })}>
                  {x}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <PatMore rec={rec} set={set} plate={plate} setPlate={setPlate} again={again} setAgain={setAgain} />
        )}
      </div>
    </Modal>
  )
}
