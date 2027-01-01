// What the app has pointed out on the job, as the Notes page lists it: each thing once, what is to be put right first, with where
// it is and how to get there. It is right as it is, it is put right in one press, it is written up, or it is put away: whichever
// that is, it can be taken back. The rules are in src/elec/faults.ts, and what a press does in answer.ts.

import { Check, CheckCheck, CircleCheck, FileText, Footprints, MapPin, PencilLine, RotateCcw, Route, Ruler, Table2, Wrench, X, Zap } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useOnePress } from '../certs/pressed'
import { FAULT_GROUP, cardsOf, kindSaid, sameAnswer, sortFaults, stillOpen, writtenAs, type Card, type Fault, type Lots } from '../elec/faults'
import { awayList, bringAllBack, bringBack } from '../model/away'
import { readOnly, useProject, useStore, type Mode } from '../model/store'
import type { ID, Project } from '../model/types'
import { Some } from '../ui/Arrange'
import { setNotToScale } from '../ui/Heed'
import { Fold, SIDEWAYS, useIsPhone, useScreen } from '../ui/kit'
import { checkedSaid, fixesOf, getRid, itIsFine, lookAgain, mayBeFine, putRight, regSaid, sinceSaid, writeNote, writeObs, writing } from './answer'
import { certsToCome, keepSeen, typing, useCertFaults, useSeen } from './faultList'
import './faults.css'
import { goRound, isPlaced } from './goRound'
import { toTests } from './onPlan'

/** What is written down, or said back, and leaves the drawing and the readings as they were. */
const SAID = new Set<string>(['checked', 'away', 'notebook', 'observations', 'certificates', 'updated'])
const onlySaid = (was: Project, p: Project) => Object.keys({ ...was, ...p }).every((k) => SAID.has(k) || was[k as keyof Project] === p[k as keyof Project])

/** How everything on the job stands. `still`: beside a drawing that is being worked on, or under a box that is being typed in, where a change of that waits until it has been left alone for a moment. */
export function useLots(still = false): Lots {
  const p = useProject()
  const seen = useSeen()
  const before = still && seen.lots && seen.of?.id === p.id && seen.of !== p && (typing() || !onlySaid(seen.of, p)) ? seen.lots : undefined
  const certs = useCertFaults(p, !before)
  const lots = useMemo(() => before ?? sortFaults(p, certs), [before, p, certs])
  const all = !before && !certsToCome(p)
  useEffect(() => {
    if (all) keepSeen(p, lots, stillOpen(lots.on))
  }, [all, p, lots])
  return lots
}

/** What is open, but for what was written down by hand: that is with the notes. */
export const openOf = (lots: Lots): Fault[] => lots.on.filter((f) => f.group !== 'observation')

// ───────────────────────── One card ─────────────────────────

/** The page where it is put right: the certificate at the box it is about, the supply's own sheet, the circuit's panel or its readings. */
function toRight(f: Fault): { label: string; short: string; icon: ReactNode; go: () => void } | undefined {
  const { jump } = useStore.getState()
  const id = f.circuitId
  if (f.cert) return { label: 'Open the certificate', short: 'Certificate', icon: <FileText size={15} />, go: () => jump({ tab: 'certs', certId: f.cert!.id, certAt: { key: f.cert!.row ?? f.key, at: f.cert!.at } }) }
  if (f.key.startsWith('s:')) return { label: 'Open the supply', short: 'Supply', icon: <Zap size={15} />, go: () => jump({ tab: 'circuits', labId: undefined, circuitDetail: undefined, supplySheet: 'sizes' }) }
  if (id && f.group === 'design') return { label: 'Open the circuit', short: 'Circuit', icon: <Zap size={15} />, go: () => jump({ tab: 'circuits', labId: undefined, circuitDetail: id }) }
  if (id && f.group === 'test') return { label: 'See its readings', short: 'Readings', icon: <Table2 size={15} />, go: () => toTests(id) }
  return undefined
}

const LEVEL = { fail: 'To put right', warn: 'To check', info: 'Good to know' } as const

/** Which lot it is in: open, looked at and right as it is, or written up. */
type How = 'open' | 'checked' | 'written'

/** The one press for all that are on a card, and how many of them it is for. */
function fixOf(all: readonly Fault[]): { label: string; list: Fault[] } | undefined {
  const fix = fixesOf(all)
  if (!fix || all.length === 1) return fix
  return { list: fix.list, label: fix.list.length === all.length ? `${fix.label}: all ${all.length}` : `${fix.label}: ${fix.list.length} of them` }
}

const allFine = (n: number) => (n === 1 ? 'It is fine' : n === 2 ? 'Both are fine' : `All ${n} are fine`)

/** Where it is, on the plan and on foot. */
function Ways({ f, words, onShow }: { f: Fault; words?: boolean; onShow: (view: Mode) => void }) {
  const p = useProject()
  if (p.only || !isPlaced(f)) return null
  return (
    <span className="fault-ways">
      <button type="button" className={words ? 'btn sm' : 'icon-btn sm'} title="Show it on the plan" aria-label="Show it on the plan" onClick={() => onShow('2d')}>
        <MapPin size={16} />
        {words && ' Plan'}
      </button>
      <button type="button" className={words ? 'btn sm' : 'icon-btn sm'} title="Walk to it in 3D" aria-label="Walk to it in 3D" onClick={() => onShow('walk')}>
        <Footprints size={16} />
        {words && ' 3D'}
      </button>
    </span>
  )
}

/** One of the many on a card of a kind. */
function One({ f, how, ro, same, onShow }: { f: Fault; how: How; ro: boolean; /** They all say the same, so only where it is needs saying. */ same: boolean; onShow: (view: Mode) => void }) {
  // of many on several certificates each has its own box to be opened at
  const to = f.cert ? toRight(f) : undefined
  return (
    <div className={`fault-one ${same ? '' : 'long'}`}>
      <div>
        <b>{f.title}</b> {[f.where, !same && f.text].filter(Boolean).join(' · ')}
      </div>
      <span>
        {!ro &&
          (how === 'checked' ? (
            <button type="button" className="btn sm" onClick={() => lookAgain([f])}>
              Look again
            </button>
          ) : (
            !f.must && (
              <button type="button" className="btn sm" onClick={() => itIsFine([f])}>
                It is fine
              </button>
            )
          ))}
        {to && (
          <button type="button" className="icon-btn sm" title={to.label} aria-label={to.label} onClick={to.go}>
            {to.icon}
          </button>
        )}
        <Ways f={f} onShow={onShow} />
      </span>
    </div>
  )
}

export function FaultCard({ card, how, ro, alike, onShow, onWritten }: { card: Card; how: How; ro: boolean; /** Every one that is in the list, for "all others like it". */ alike: readonly Fault[]; /** Go to it, or to one of the many. */ onShow: (all: readonly Fault[], view: Mode) => void; /** One has been written up, or its note is wanted. */ onWritten: (w: NonNullable<Fault['written']>) => void }) {
  const [phone, sideways] = [useIsPhone(), useScreen(SIDEWAYS)]
  const [open, setOpen] = useState(false)
  const { all } = card
  const [f] = all
  const n = all.length
  // a certificate has no place on the drawing to be looked at, so it is opened from here whatever has been said to it
  const right = (n === 1 && how === 'open') || (how !== 'written' && all.every((x) => x.cert && x.cert.id === f.cert?.id)) ? toRight(f) : undefined
  const fix = how === 'open' && !ro ? fixOf(all) : undefined
  const may = mayBeFine(all)
  const as = how === 'open' && !ro && n === 1 && f.level !== 'info' && f.group !== 'cert' ? { code: writtenAs(f) } : undefined
  const write = () => {
    let id: ID = ''
    useStore.getState().mutate((d) => void (id = as!.code ? writeObs(d, f, as!.code) : writeNote(d, f, writing())))
    if (id) onWritten({ t: as!.code ? 'obs' : 'note', id })
  }
  const answers: Record<string, ReactNode> = {
    fine: how === 'open' && !ro && may.length > 0 && (
      <button key="fine" type="button" className={`btn sm ${f.level === 'info' ? '' : 'fault-fine'}`} onClick={() => itIsFine(may, { like: n === 1 && f.level === 'fail' ? mayBeFine(alike).filter((x) => x !== f && x.kind === f.kind && x.level === f.level) : [] })}>
        {may.length > 1 ? <CheckCheck size={16} /> : <Check size={16} />} {may.length < n ? `${may.length} of them ${may.length === 1 ? 'is' : 'are'} fine` : f.bare && n === 1 ? 'Say why' : allFine(n)}
      </button>
    ),
    fix: fix && (
      <button key="fix" type="button" className={`btn sm ${f.level === 'fail' ? 'fault-fine' : ''}`} onClick={() => putRight(fix.list)}>
        <Wrench size={15} /> {fix.label}
      </button>
    ),
    right: right && (
      <button key="right" type="button" className={`btn sm ${how === 'open' && f.level === 'fail' && !fix ? 'fault-fine' : ''}`} title={right.label} onClick={right.go}>
        {right.icon} {phone || sideways ? right.short : right.label}
      </button>
    ),
  }
  // what is to be put right has that first, and what is only to be checked has saying that it is fine
  const order = f.level === 'fail' ? ['fix', 'right', 'fine'] : f.level === 'warn' ? ['fine', 'fix', 'right'] : ['fix', 'right', 'fine']
  const same = all.every((x) => x.text === f.text)
  return (
    <div className={`fault ${how === 'checked' ? 'fine' : f.level}`}>
      <div className="fault-head">
        {how === 'checked' ? <CircleCheck size={17} className="ok-ink" /> : f.color && n === 1 ? <span className="swatch" style={{ background: f.color }} /> : null}
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold">{n > 1 ? `${kindSaid(f)}: ${n} like this` : f.title}</div>
          <div>{f.text}</div>
          {how === 'open' && f.was && <div className="fault-since">{sinceSaid(f)}</div>}
          {how === 'checked' && f.was && <div className="fault-since">{checkedSaid(f.was)}</div>}
          <div className="note-meta">
            {how !== 'checked' && <span className={`note-tag ${f.level}`}>{LEVEL[f.level]}</span>}
            <span>{[FAULT_GROUP[f.group], n > 1 ? `${[f.title, f.where].filter(Boolean).join(', ')} and ${n - 1} more` : f.where, f.reg && regSaid(f.reg)].filter(Boolean).join(' · ')}</span>
          </div>
        </div>
        {!ro && how === 'open' && (
          <button type="button" className="icon-btn sm rid" title="Get rid of this. You can bring it back at the end of this page." aria-label="Get rid of this" onClick={() => getRid(all, n === 1 ? alike.filter((x) => x.kind === f.kind) : [])}>
            <X size={15} />
          </button>
        )}
      </div>
      <div className="fault-do">
        {order.map((k) => answers[k])}
        {how === 'checked' && !ro && (
          <button type="button" className="btn sm" onClick={() => lookAgain(all)}>
            <RotateCcw size={15} /> Look again
          </button>
        )}
        {how === 'written' && (
          <button type="button" className="btn sm" onClick={() => onWritten(f.written!)}>
            <PencilLine size={15} /> {f.written!.t === 'obs' ? 'Open the observation' : 'Open the note'}
          </button>
        )}
        {as && (
          <button type="button" className="btn sm" title={as.code ? 'Write it up as an observation for the report' : 'Make it a note of something to do'} onClick={write}>
            <PencilLine size={15} /> {as.code ? 'Write it up' : 'Make it a note'}
          </button>
        )}
        {n > 1 && (
          <button type="button" className="btn sm" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Hide them' : 'Show them'}
          </button>
        )}
        <Ways f={f} words onShow={(view) => onShow(all, view)} />
      </div>
      {open && n > 1 && (
        <div className="fault-all">
          <Some rows={all} first={20}>
            {(some) => some.map((x) => <One key={x.key} f={x} how={how} ro={ro} same={same} onShow={(view) => onShow([x], view)} />)}
          </Some>
        </div>
      )}
    </div>
  )
}

// ───────────────────────── The list ─────────────────────────

/** So many cards are on the page before "Show the rest", where the notes are to be read under them. */
const FIRST = 5

interface ListProps {
  lots: Lots
  ro: boolean
  /** What is looked for on the page. */
  find: string
  onWritten: (w: NonNullable<Fault['written']>) => void
}

/** Whether one of them is what is looked for on the page. */
export const says = (find: string) => (f: Fault) => !find || `${f.title} ${f.text} ${f.where} ${kindSaid(f)}`.toLowerCase().includes(find)
/** Going to one of them starts there and goes on to the others after it, and those before it come last. */
const setOff = (cards: readonly Card[], all: readonly Fault[], view: Mode) => {
  const i = cards.findIndex((c) => c.all.includes(all[0]))
  if (i < 0) return goRound([all], view)
  const [here, rest] = [cards[i], [...cards.slice(i + 1), ...cards.slice(0, i)].map((c) => c.all)]
  // one of the many: the others of its kind are gone to one by one after it
  goRound(all.length < here.all.length ? [all, ...here.all.filter((x) => x !== all[0]).map((x) => [x])] : [all, ...rest], view)
}

/** What is to be put right or checked, worst first, and what is only good to know folded under it. `few`: with the notes to come after it. */
export function FaultList({ lots, ro, find, few, onWritten }: ListProps & { few: boolean }) {
  useOnePress()
  const [every, setEvery] = useState(false)
  const all = useMemo(() => openOf(lots), [lots])
  const { cards, know, wrote, open } = useMemo(() => {
    const open = all.filter((f) => f.level !== 'info').filter(says(find))
    return { open, cards: cardsOf(open), know: cardsOf(all.filter((f) => f.level === 'info').filter(says(find))), wrote: cardsOf(lots.written.filter(says(find)), (f) => f.key) }
  }, [all, lots, find])
  const [bad, warn] = (['fail', 'warn'] as const).map((l) => open.filter((f) => f.level === l))
  const fine = mayBeFine(warn)
  const cut = few && !every && !find && cards.length > FIRST + 1
  const card = (c: Card, how: How, of: readonly Card[]) => <FaultCard key={c.key} card={c} how={how} ro={ro} alike={all} onShow={(x, view) => setOff(of, x, view)} onWritten={onWritten} />
  const drawn = useStore((s) => !s.project?.only)
  if (!cards.length && !know.length && !wrote.length) return null
  return (
    <div className="col gap8">
      {(cards.length > 0 || lots.checked.length > 0) && !find && (
        <div className="fault-top">
          {bad.length > 0 && <span className="chip bad">{bad.length} to put right</span>}
          {warn.length > 0 && <span className="chip warn">{warn.length} to check</span>}
          {lots.checked.length > 0 && <span className="chip ok">{lots.checked.length} checked</span>}
          {drawn && open.some(isPlaced) && (
            <button type="button" className="btn" data-tour="faults-round" title="Go to each of them in turn, on the drawing" onClick={() => goRound(cards.map((c) => c.all))}>
              <Route size={16} /> Go round them
            </button>
          )}
        </div>
      )}
      <ScaleOffer list={open} />
      <Some rows={cut ? cards.slice(0, FIRST) : cards} every={find}>
        {(some) => some.map((c) => card(c, 'open', cards))}
      </Some>
      {(cut || (!ro && !find && open.length > 1)) && (
        <div className="row wrap" style={{ gap: 6 }}>
          {cut && (
            <button type="button" className="btn ghost" onClick={() => setEvery(true)}>
              Show the other {cards.length - FIRST}
            </button>
          )}
          {!ro && !find && fine.length > 1 && !cut && (
            <button type="button" className="btn ghost" onClick={() => itIsFine(fine)}>
              <CheckCheck size={16} /> {fine.length < warn.length ? `${fine.length} of those to check are fine` : bad.length ? `The ${fine.length} to check are fine` : allFine(fine.length)}
            </button>
          )}
          {!ro && !find && open.length > 1 && !cut && (
            <button type="button" className="btn ghost" title="Put away every one of these. You can bring them back." onClick={() => getRid(open)}>
              <X size={15} /> Get rid of all {open.length}
            </button>
          )}
        </div>
      )}
      {know.length > 0 && (
        <Fold key={`know ${!!find}`} start={!!find} title={`Good to know: ${know.reduce((n, c) => n + c.all.length, 0)}`} say="Nothing has to be done about these">
          {know.map((c) => card(c, 'open', []))}
        </Fold>
      )}
      {wrote.length > 0 && (
        <Fold key={`wrote ${!!find}`} start={!!find} title={`Written up: ${wrote.length}`} say="As an observation or a note, and that is what is still to deal with">
          {wrote.map((c) => card(c, 'written', []))}
        </Fold>
      )}
    </div>
  )
}

/** What has been looked at and is right as it is, and what has been put away: both are folded at the end of the page. */
export function FaultsDone({ lots, ro, find, open, onWritten }: ListProps & { /** It is what has been dealt with that is being looked at. */ open: boolean }) {
  useOnePress()
  const cards = useMemo(() => cardsOf(lots.checked.filter(says(find)), sameAnswer), [lots, find])
  const start = open || !!find
  return (
    <>
      {cards.length > 0 && (
        <div className="col gap8">
          <Fold key={`checked ${start}`} start={start} title={`Checked: ${cards.reduce((n, c) => n + c.all.length, 0)}`} say="Looked at, and right as they are" mark="faults-checked">
            {cards.map((c) => (
              <FaultCard key={c.key} card={c} how="checked" ro={ro} alike={[]} onShow={(x, view) => goRound([x], view)} onWritten={onWritten} />
            ))}
            {!ro && cards.length > 1 && (
              <button type="button" className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => lookAgain(cards.flatMap((c) => c.all))}>
                <RotateCcw size={15} /> Look again at all of them
              </button>
            )}
          </Fold>
        </div>
      )}
      {!find && <PutAway lots={lots} />}
    </>
  )
}

/** Offered above the faults for as long as any of them come from the lengths drawn. */
function ScaleOffer({ list }: { list: readonly Fault[] }) {
  const ro = useStore(readOnly)
  const n = list.filter((f) => f.measured).length
  if (ro || !n) return null
  return (
    <button type="button" className="btn scale-offer" onClick={() => setNotToScale(true)}>
      <Ruler size={16} />
      <span>
        <b>Not drawn to scale?</b> Get rid of {n === 1 ? 'the one that comes' : `all ${n} that come`} from the lengths on the drawing
      </span>
    </button>
  )
}

/** What has been put away, each with a way back. */
function PutAway({ lots }: { lots: Lots }) {
  const p = useStore((s) => s.project)
  const ro = useStore(readOnly)
  const list = useMemo(() => (p ? awayList(p) : []), [p])
  // three certificates may say the very same thing, so each says which of them it is on
  const places = useMemo(() => new Map(lots.away.map((f) => [f.key, f.where])), [lots])
  const byScale = p?.away?.loose ? lots.away.filter((f) => f.measured).length : 0
  const n = list.length + (p?.away?.loose ? 1 : 0)
  if (!p || ro || !n) return null
  return (
    <div className="col gap8">
      <Fold title={`Put away: ${n}`} say="Not said again, unless you bring it back">
        {p.away?.loose && (
          <div className="away-row">
            <div className="grow" style={{ minWidth: 0 }}>
              <b>This drawing is not to scale</b>
              <div className="small muted">Nothing that comes from the lengths on it is pointed out{byScale ? ` (${byScale} just now)` : ''}. A length you type into a circuit is still checked.</div>
            </div>
            <button type="button" className="btn sm" onClick={() => setNotToScale(false)}>
              Bring back
            </button>
          </div>
        )}
        {list.map((x) => (
          <div key={(x.all ? 'all ' : '') + x.key} className="away-row">
            <div className="grow" style={{ minWidth: 0 }}>
              <b>{x.title}</b>
              <div className="small muted">
                {x.all ? 'All like this: ' : ''}
                {x.text}
              </div>
              {!x.all && places.get(x.key) && <div className="tiny muted">{places.get(x.key)}</div>}
            </div>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                useStore.getState().mutate((d) => bringBack(d, x.key))
                useStore.getState().toastUndo('Brought back')
              }}
            >
              Bring back
            </button>
          </div>
        ))}
        {n > 1 && (
          <button
            type="button"
            className="btn ghost"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => {
              useStore.getState().mutate((d) => bringAllBack(d))
              useStore.getState().toastUndo('All brought back')
            }}
          >
            <RotateCcw size={14} /> Bring it all back
          </button>
        )}
      </Fold>
    </div>
  )
}
