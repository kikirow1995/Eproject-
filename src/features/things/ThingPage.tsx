// The page of one thing in the library: what it looks like from all sides, how big it is and what is on its plate, where it is on the job that
// is open, and all that can be done with it. Of their own there is how it stands with everybody else as well, and for whoever runs the app
// what somebody wants everybody to have, with a yes or a no to be said to it.

import { Check, ChevronLeft, CopyPlus, PackagePlus, Pencil, Plus, RefreshCw, Trash2, UsersRound, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAccount } from '../../account/state'
import { JobPick } from '../../certs/JobPick'
import { kindName } from '../../model/catalog'
import { colour } from '../../model/fields'
import { LIMITS, libOf, loadShelf, shelfNow, SHELVES, thingsIn, type LibThing, type PartSpec } from '../../model/library'
import { cannotChange, cannotKeep, dropMine, keepMine, madeNow, useEverybodys, useMade, useMine, type Asked, type Stand, type Ways } from '../../model/made'
import { BONDS, laidIn, partBoxes, pieceOf } from '../../model/makeown'
import { bringNewer, isOlder } from '../../model/newer'
import type { Model } from '../../model/putting'
import { readOnly, useStore, wayBack, type UI } from '../../model/store'
import { USES } from '../../model/surfaces'
import type { Elec, ID, Project, ProjectMeta } from '../../model/types'
import { confirmDialog, Empty, Modal } from '../../ui/kit'
import { NewJob } from '../NewJob'
import { putItIn, useWhichJob } from '../putItIn'
import { Colours } from '../ThingBits'
import { useShelf } from '../useShelf'
import { begin } from './making'
import { placesOn } from './onJob'
import { Big } from './Pics'
import { toLibrary, toThing, useLook, whoMade } from './shown'

const act = () => useStore.getState()
const mm = (n: number) => Math.round(n * 1000)
const isModel = (t: LibThing): t is Model => t.spec.t === 'model'

// ───────────────────────── What there is to know of it ─────────────────────────

const STANDS = { floor: 'On the floor', top: 'On a desk or a worktop', wall: 'On a wall', ceiling: 'Hung from the ceiling' }
const CLASS: Record<Elec['cls'], string> = { I: 'I, earthed', II: 'II, double insulated', III: 'III, extra-low voltage' }

type Fact = [name: string, is: ReactNode]
/** What there is to say about a piece of a building: what is filled in about it, by the names that it is filled in under. */
function builtOf(spec: PartSpec): Fact[] {
  if (spec.of === 'piece') {
    const all = spec.rooms.flatMap((r) => r.poly)
    const far = (k: 'x' | 'y') => Math.max(...all.map((q) => q[k])) - Math.min(...all.map((q) => q[k]))
    return [
      ['Size', `${far('x').toFixed(2)} m along, ${far('y').toFixed(2)} m out`],
      ['Goes', spec.against === 'wall' ? 'Against a building' : 'By itself'],
      ['Rooms', spec.rooms.map((r) => r.name).join(', ')],
    ]
  }
  const has = spec as unknown as Record<string, unknown>
  return partBoxes(spec).flatMap((b): Fact[] => {
    const v = has[b.k]
    if (v === undefined || v === false || (b.k !== 'dwarf' && v === 0)) return []
    if (b.as === 'yes') return [[b.label, 'Yes']]
    if (b.as === 'pick') return [[b.label, b.of.find((o) => o.value === v)?.label ?? String(v)]]
    if (b.as === 'colour') return colour(v) ? [[b.label, <i key="c" className="lib-dot" style={{ background: colour(v) }} title={String(v)} />]] : []
    return [[b.label, b.as === 'm' ? `${v as number} m` : b.as === 'mm' ? `${mm(v as number)} mm` : String(v)]]
  })
}
function factsOf({ spec }: LibThing): Fact[] {
  if (spec.t === 'part') return builtOf(spec)
  if (spec.t === 'texture') {
    const laid = laidIn(spec.look)
    const one = laid && pieceOf(laid)
    const long = laid && 'kind' in laid && laid.kind === 'boards' ? laid.long : undefined
    const bond = laid && 'bond' in laid ? BONDS[laid.bond] : undefined
    return [
      ['For', spec.use.map((u) => USES.find((x) => x.id === u)?.label).join(', ')],
      ...(one ? [[one.h || long ? 'Each is' : 'Width of each', `${[one.w, one.h ?? long].flatMap((n) => (n ? mm(n) : [])).join(' × ')} mm`] satisfies Fact] : []),
      ...(one && one.joint > 0 ? [['Joint', `${Number((one.joint * 1000).toFixed(1))} mm`] satisfies Fact] : []),
      ...(bond ? [['Laid', bond] satisfies Fact] : []),
      ...(spec.look.kind === 'picture' ? [['Shows', `${mm(spec.look.w)} mm of it, from side to side`] satisfies Fact] : []),
      ...(spec.clear ? [['Light', 'Comes through it'] satisfies Fact] : []),
    ]
  }
  const { elec: e, like, kw } = spec
  return [
    ['Size', `${mm(spec.w)} wide, ${mm(spec.d)} deep, ${mm(spec.ht)} high, mm`],
    ['Goes', `${STANDS[spec.stands]}${spec.h ? `, ${mm(spec.h)} mm up` : ''}`],
    ['Numbered', `${spec.code}-001 and on`],
    ...(e ? [['Class', CLASS[e.cls]] satisfies Fact] : []),
    ...(e?.fuse ? [['Fuse in the plug', `${e.fuse} A`] satisfies Fact] : []),
    ...(e?.watts ? [['Power', `${e.watts} W`] satisfies Fact] : []),
    ...(like ? [[e ? 'Can be wired in as' : 'Wired in as', `${kindName(like)}${kw ? `, ${kw} kW` : ''}`] satisfies Fact] : []),
  ]
}

// ───────────────────────── On the job that is open ─────────────────────────

const FEW = 12

function OnJob({ p, t }: { p: Project; t: LibThing }) {
  const places = useMemo(() => placesOn(p, t.id), [p, t.id])
  const [all, setAll] = useState(false)
  const older = isOlder(p, t) && !readOnly(act())
  if (!places.length && !older) return null
  const some = all ? places : places.slice(0, FEW)
  const newer = () => {
    act().mutate((d) => void bringNewer(d, t, madeNow()))
    act().toastUndo(`${p.name} has ${t.name} as it is now.`)
  }
  return (
    <section className="lib-part">
      <h3>
        On {p.name} <span className="muted">{places.length}</span>
      </h3>
      <div className="lib-places">
        {some.map((x) => (
          <button key={x.key} className="btn sm" onClick={() => act().goTo(x.target)}>
            {x.label}
          </button>
        ))}
        {places.length > some.length && (
          <button className="btn sm ghost" onClick={() => setAll(true)}>
            All {places.length}
          </button>
        )}
      </div>
      {older && (
        <p className="lib-say">
          It is there as it was before it was changed.
          <button className="btn sm" onClick={newer}>
            <RefreshCw size={15} /> Have it as it is now
          </button>
        </p>
      )}
    </section>
  )
}

// ───────────────────────── Everybody ─────────────────────────

/** Do something with the account about it, and say so if it cannot be done. */
function useDoing(): [busy: boolean, run: (what: () => Promise<void>, done?: string) => Promise<boolean>] {
  const [busy, setBusy] = useState(false)
  const run = async (what: () => Promise<void>, done?: string) => {
    const no = cannotChange()
    if (no) {
      act().toast(no, 6000)
      return false
    }
    setBusy(true)
    try {
      await what()
      if (done) act().toast(done)
      return true
    } catch (e) {
      act().toast(e instanceof Error && e.message ? e.message : 'That did not go. Check your signal, then try again.', 7000)
      return false
    } finally {
      setBusy(false)
    }
  }
  return [busy, run]
}

/** A few words to go with a yes or a no. They are always free to say nothing. */
const Words = ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => (
  <label className="field">
    <span className="label">{label}</span>
    <textarea className="input" rows={2} maxLength={LIMITS.words} value={value} onChange={(e) => onChange(e.target.value)} />
  </label>
)

/** How one of their own stands with everybody else, and what can be done about that. */
function Standing({ t, x, ways, creator }: { t: LibThing; x: Stand; ways: Ways; creator: boolean }) {
  const [busy, run] = useDoing()
  // they have it in front of them now
  useEffect(() => {
    if (x.news) ways.read()
  }, [x.news, ways])
  const offer = async () => {
    // where it cannot be done at all, that is said and nothing is asked
    const ok = creator || !!cannotChange() || (await confirmDialog(`Offer ${t.name} to everybody?`, 'Whoever runs the app looks at it first. If they take it, everybody gets a copy of it as it is now. Your name is not on it, and your own stays yours.', 'Offer it', false))
    if (ok) void run(() => ways.offer(t.id), creator ? 'Everybody has it now.' : 'It has gone to be looked at.')
  }
  const give = (say: string) => (
    <button className="btn sm" disabled={busy} onClick={() => void offer()} data-tour="thing-offer">
      <UsersRound size={16} /> {say}
    </button>
  )
  const said = x.answer && <span className="lib-said">“{x.answer}”</span>
  return (
    <section className="lib-part">
      <h3>Everybody</h3>
      {x.waits && <p className="small muted">{x.why ?? 'It is on this device, and goes to your account as soon as there is a signal.'}</p>}
      {x.state === 'offered' ? (
        <p className="lib-say">
          It has gone to be looked at. You will see here what is said.
          <button className="btn sm" disabled={busy} onClick={() => void run(() => ways.unoffer(t.id))}>
            Do not offer it
          </button>
        </p>
      ) : x.state === 'no' ? (
        <p className="lib-say">
          <span>It is not in everybody’s library. {said}</span>
          {give('Offer it again')}
        </p>
      ) : x.everybody === 'this' ? (
        <p className="lib-say">
          <span>Everybody has it. {said}</span>
        </p>
      ) : x.everybody === 'before' ? (
        <p className="lib-say">
          <span>Everybody has it as it was before you changed it. {said}</span>
          {give(creator ? 'Give them this one' : 'Offer it as it is now')}
        </p>
      ) : (
        <p className="lib-say">
          <span>Only {creator ? 'you have' : 'your company has'} this.</span>
          {give(creator ? 'Give it to everybody' : 'Offer it to everybody')}
        </p>
      )}
      {creator && x.state === 'shared' && <TakeAway t={t} ways={ways} />}
    </section>
  )
}

/** For whoever runs the app: take one that everybody has away from them again. */
function TakeAway({ t, ways, theirs }: { t: LibThing; ways: Ways; theirs?: boolean }) {
  const [busy, run] = useDoing()
  const [up, setUp] = useState(false)
  const [said, setSaid] = useState('')
  const box = useRef<HTMLDivElement>(null)
  // it is at the foot of the page, and what it opens into would be below the edge of a phone
  useEffect(() => void (up && box.current?.scrollIntoView({ block: 'nearest' })), [up])
  if (!up)
    return (
      <button className="btn sm" onClick={() => setUp(true)}>
        <X size={16} /> Take it away from everybody
      </button>
    )
  return (
    <div className="col gap8" ref={box}>
      <p className="small muted">Nobody can put it in any more. Builds that have it keep their own copy{theirs ? ', and whoever made it keeps theirs' : ''}.</p>
      {theirs && <Words value={said} onChange={setSaid} label="Why, for whoever made it" />}
      <div className="row wrap gap8">
        <button className="btn sm bad" disabled={busy} onClick={() => void run(() => ways.takeBack(t.id, said), `Nobody else has ${t.name} now.`)}>
          Take it away
        </button>
        <button className="btn sm" onClick={() => setUp(false)}>
          Cancel
        </button>
      </div>
    </div>
  )
}

/** For whoever runs the app: what somebody wants everybody to have. */
function Answer({ x, t, ways }: { x: Asked; t: LibThing | undefined; ways: Ways }) {
  const [busy, run] = useDoing()
  const [said, setSaid] = useState('')
  const answer = async (yes: boolean) => {
    // and on to the next of them, if there is one
    if (await run(() => ways.decide(x, yes, said), yes ? `Everybody has ${x.thing.name} now.` : 'Whoever made it is told that it was not taken.')) toLibrary('asked')
  }
  return (
    <section className="lib-part lib-answer">
      <h3>For everybody?</h3>
      <p className="small">
        <b>{whoMade(x)}</b> wants everybody to have this.{x.before ? ' Everybody has it as it was before it was changed.' : ''}
      </p>
      {!t && <p className="small">It cannot be shown here, so nobody can be given it.</p>}
      <Words value={said} onChange={setSaid} label="A few words for whoever made it" />
      <div className="row wrap gap8">
        {t && (
          <button className="btn sm primary" disabled={busy} onClick={() => void answer(true)}>
            <Check size={16} /> Yes, everybody
          </button>
        )}
        <button className="btn sm" disabled={busy} onClick={() => void answer(false)}>
          <X size={16} /> No
        </button>
      </div>
    </section>
  )
}

// ───────────────────────── The page ─────────────────────────

/** Where one is out of the library, that is said with a way to have it back. */
function takeOut(t: LibThing): void {
  const no = cannotChange()
  if (no) return act().toast(no, 6000)
  dropMine(t.id)
  act().setUi({ thingId: undefined })
  act().toastWith(`${t.name} is out of your library. Builds that have it keep their own copy.`, {
    label: 'Undo',
    run: () => {
      const full = cannotKeep()
      if (full) return act().toast(full)
      keepMine(t)
      toThing(t.id)
    },
  })
}

/** Which job it is for, where none is open that it could go in. */
function WhichJob({ t, tints }: { t: LibThing; tints?: string[] }) {
  const index = useStore((s) => s.index)
  const [busy, setBusy] = useState(false)
  const shut = () => useWhichJob.setState({ for: undefined })
  // it is asked on this page and nowhere else: once they have really left it, and not where it is only being set up twice over
  const here = useRef(false)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
      queueMicrotask(() => here.current || shut())
    }
  }, [])
  const pick = async (m: ProjectMeta) => {
    setBusy(true)
    const from = wayBack(act())
    await act().openProject(m.id)
    shut()
    if (act().project?.id === m.id) putItIn(t.id, from, tints)
  }
  // a new one is open as soon as it is made, and this page is what it is come back from
  const [fresh, setFresh] = useState<{ from: UI['from'] }>()
  if (fresh) return <NewJob onClose={shut} onMade={(id) => act().project?.id === id && putItIn(t.id, fresh.from, tints)} />
  const jobs = index.filter((m) => !m.example && !m.sharedBy)
  return (
    <Modal
      title={`Put ${t.name} in which build?`}
      onClose={shut}
      footer={
        <button className={`btn ${jobs.length ? '' : 'primary'}`} disabled={busy} onClick={() => setFresh({ from: wayBack(act()) })}>
          <Plus size={16} /> New build
        </button>
      }
    >
      {jobs.length ? <JobPick jobs={jobs} onPick={(m) => void pick(m)} busy={busy} /> : <p className="small">There is no build yet.</p>}
    </Modal>
  )
}

export function ThingPage({ id }: { id: ID }) {
  const shelf = useShelf()
  const own = thingsIn(useMine()).find((t) => t.id === id)
  const given = thingsIn(useEverybodys()).find((t) => t.id === id)
  const x = useMade((s) => s.stands.get(id))
  const asked = useMade((s) => s.asked?.find((a) => a.thing.id === id))
  const ways = useMade((s) => s.ways)
  const known = useMade((s) => !s.ways || !!s.own)
  const creator = useAccount((s) => s.me?.role === 'creator')
  const p = useStore((s) => s.project)
  const which = useWhichJob((s) => s.for === id)
  const [tints, setTints] = useState<string[]>()
  // what somebody else wants everybody to have is read as everything else is, before anything is made of it
  const [shown] = asked && shelf.size ? thingsIn([asked.thing]) : []
  const there = own ?? given ?? shelf.get(id) ?? shown
  const t = there ?? libOf(p ?? undefined, id)
  useLook()
  useEffect(() => void loadShelf(), [])
  const { setUi } = act()
  const top = (name: string) => (
    <div className="topbar">
      <button className="icon-btn" onClick={() => setUi({ thingId: undefined })} aria-label="Back to the library" title="Back to the library">
        <ChevronLeft size={20} />
      </button>
      <div className="title grow ellipsis">{name}</div>
    </div>
  )
  if (!t)
    return (
      <>
        {top(asked?.thing.name ?? 'Library')}
        <div className="page">
          <div className="page-inner col gap16">
            {asked && ways && shelf.size > 0 ? <Answer x={asked} t={undefined} ways={ways} /> : shelf.size && known ? <Empty icon={<PackagePlus size={26} />} title="It is not in the library any more" /> : <p className="muted">Fetching the library. It is only fetched once.</p>}
          </div>
        </div>
      </>
    )
  const under = SHELVES.find((s) => s.id === t.kind)?.label
  // one that everybody has is for whoever runs the app to change, as well as their own. Where it is their company's, it is still for nobody else in it
  const everybodys = x?.state === 'shared'
  const changes = own ? creator || !everybodys : creator && !!given
  const from = own ? (t.made === 'ai' ? 'Made for you by the AI' : 'Your own') : given ? 'Everybody has it' : asked ? '' : there ? 'Comes with the app' : 'It is not in the library any more: this is the copy that the build has'
  return (
    <>
      {top(t.name)}
      <div className="page">
        <div className="page-inner lib-thing">
          <div className="lib-see">
            <Big t={t} tints={tints} />
            <div className="lib-do">
              {!asked && (
                <button className="btn primary" onClick={() => putItIn(id, undefined, tints)} data-tour="thing-put">
                  <PackagePlus size={17} /> Put it in
                </button>
              )}
              <button className="btn" onClick={() => void begin(t)} data-tour="thing-like">
                <CopyPlus size={17} /> Make one like it
              </button>
              {changes && (
                <button className="btn" onClick={() => void begin(t, true)} data-tour="thing-change">
                  <Pencil size={16} /> Change it
                </button>
              )}
            </div>
          </div>
          <div className="lib-about">
            {asked && ways && <Answer x={asked} t={t} ways={ways} />}
            <section className="lib-part">
              <h3>
                {under} <span className="muted">{t.group}</span>
              </h3>
              {/* those of the app's own are only what they are found by */}
              {t.words && !shelfNow().has(id) && <p className="lib-words">{t.words}</p>}
              <dl className="lib-facts">
                {factsOf(t).map(([name, is]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{is}</dd>
                  </div>
                ))}
              </dl>
              {from && <p className="tiny muted">{from}</p>}
            </section>
            {isModel(t) && !!t.spec.tints?.length && (
              <section className="lib-part">
                <h3>Colours</h3>
                <Colours t={t} tints={tints} onPick={setTints} />
              </section>
            )}
            {p && <OnJob p={p} t={t} />}
            {own && x && ways && <Standing t={own} x={x} ways={ways} creator={creator} />}
            {!own && given && creator && ways && (
              <section className="lib-part">
                <h3>Everybody</h3>
                <TakeAway t={given} ways={ways} theirs />
              </section>
            )}
            {/* it is taken away from everybody first, just above, where it says what comes of that */}
            {own && !everybodys && (
              <button className="btn sm lib-out" onClick={() => takeOut(own)} data-tour="thing-delete">
                <Trash2 size={16} /> Delete it
              </button>
            )}
          </div>
        </div>
      </div>
      {which && <WhichJob t={t} tints={tints} />}
    </>
  )
}
