// Another like one that is there, made by hand: a name of its own, another size, other colours, and what is filled in about a finish or a piece
// of a building filled in otherwise. It is seen as it is changed. Nothing is in the library before it is kept, and what somebody has begun is
// still here when they come back to it.

import { ChevronLeft, Minus, Plus, Trash2, Undo2 } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { colour } from '../../model/fields'
import { LIMITS, SHELVES, thingsIn, type LibThing, type ModelSpec, type PartSpec } from '../../model/library'
import { cannotChange, cannotKeep, keepMine, useMine } from '../../model/made'
import { boxesIn, bondsOf, builtSo, comesTo, drawnSo, freeLetters, inColour, isRound, laidIn, ofPiece, partBoxes, pieceOf, relaid, tonesIn, type Box, type Making, type Size as Sizes } from '../../model/makeown'
import { sizeSpan, type Model } from '../../model/putting'
import { useStore } from '../../model/store'
import { USES, type SurfaceUse, type TextureSpec } from '../../model/surfaces'
import type { Elec } from '../../model/types'
import { Field, Fold, Num, Select, Toggle } from '../../ui/kit'
import { Size } from '../../ui/size'
import { Paint } from '../Openings'
import { AnyTone, Colours } from '../ThingBits'
import { useShelf } from '../useShelf'
import { back, change, put, useMaking } from './making'
import { Big } from './Pics'
import { toThing } from './shown'

const act = () => useStore.getState()

// ───────────────────────── What each thing is filled in with ─────────────────────────

/** One colour, out of a few that go well or any other there is. */
function Shade({ label, now, all = [], onPick, none }: { label: string; now: string | undefined; all?: readonly string[]; onPick: (c: string) => void; /** It can do without. */ none?: () => void }) {
  const is = now?.toLowerCase()
  return (
    <div className="tones" role="group" aria-label={label}>
      <span className="tiny muted">{label}</span>
      <div>
        {all.map((c) => (
          <button key={c} type="button" className="tone" style={{ background: c }} aria-label={c} aria-pressed={c === is} onClick={() => onPick(c)} />
        ))}
        <AnyTone name={label} now={now ?? '#808080'} on={!!is && !all.includes(is)} onPick={onPick} />
        {none && now && (
          <button type="button" className="btn sm ghost" onClick={none}>
            None
          </button>
        )}
      </div>
    </div>
  )
}
/** The most colours that there may be of one thing in a finish. */
const TONES = 8
/** A few colours together, each of which can be another. */
function Shades({ label, now, onPick }: { label: string; now: readonly string[]; onPick: (all: string[]) => void }) {
  return (
    <div className="tones" role="group" aria-label={label}>
      <span className="tiny muted">{label}</span>
      <div>
        {now.map((c, i) => (
          <AnyTone key={i} name={`${label}, ${i + 1}`} now={c} on onPick={(v) => onPick(now.map((x, j) => (j === i ? v : x)))} />
        ))}
        {now.length < TONES && (
          <button type="button" className="tone add" aria-label="One more colour" title="One more colour" onClick={() => onPick([...now, now.at(-1)!])}>
            <Plus size={16} />
          </button>
        )}
        {now.length > 1 && (
          <button type="button" className="tone add" aria-label="One colour fewer" title="One colour fewer" onClick={() => onPick(now.slice(0, -1))}>
            <Minus size={16} />
          </button>
        )}
      </div>
    </div>
  )
}
/** How much of something there is, from none of it to all that there can be. */
const Much = ({ label, now, onChange }: { label: string; now: number; onChange: (n: number) => void }) => (
  <Field label={label}>
    <input type="range" className="range" min={0} max={100} step={5} value={Math.round(now * 100)} style={{ '--v': `${now * 100}%` } as CSSProperties} onChange={(e) => onChange(Number(e.target.value) / 100)} />
  </Field>
)
/** A size that is only ever said in millimetres. */
const Mm = ({ label, now, least, most, onChange }: { label: string; now: number | undefined; least: number; most: number; onChange: (metres: number) => void }) => (
  <Num label={label} unit="mm" dp={1} min={0} required value={now === undefined ? undefined : now * 1000} onChange={(n) => n !== undefined && onChange(Math.max(least, Math.min(most, n / 1000)))} />
)

/** Whatever there is to fill in, by what may be put there. `usual`: what a colour is called that nobody has chosen. */
function Boxes({ boxes, has, set, usual }: { boxes: readonly Box[]; has: Record<string, unknown>; set: (k: string, v: unknown) => void; usual?: string }) {
  const to = (b: Box): ReactNode => {
    const v = has[b.k]
    const on = (x: unknown) => set(b.k, x)
    switch (b.as) {
      case 'mm':
        return <Mm key={b.k} label={b.label} now={v as number | undefined} least={b.least} most={b.most} onChange={on} />
      case 'm':
        return <Size key={b.k} label={b.label} value={v as number | undefined} min={b.least} onChange={(n) => on(Math.min(b.most, n))} />
      case 'whole':
        return <Num key={b.k} label={b.label} dp={0} min={b.least} required={!b.may} value={v as number | undefined} onChange={(n) => on(n === undefined ? n : Math.round(Math.min(b.most, n)))} />
      case 'part':
        return <Much key={b.k} label={b.label} now={(v as number | undefined) ?? 0} onChange={on} />
      case 'yes':
        return <Toggle key={b.k} label={b.label} checked={!!v} onChange={(x) => on(x || undefined)} />
      case 'pick':
        return <Select key={b.k} label={b.label} value={v as string} options={b.of} onChange={on} />
      case 'colours':
        return <Shades key={b.k} label={b.label} now={v as string[]} onPick={on} />
      default:
        return usual ? <Paint key={b.k} label={b.label} usual={usual} value={colour(v)} onChange={on} /> : <Shade key={b.k} label={b.label} now={colour(v)} onPick={on} none={b.may ? () => on(undefined) : undefined} />
    }
  }
  const small = boxes.filter((b) => b.as !== 'colour' && b.as !== 'colours')
  return (
    <>
      {small.length > 0 && <div className="grid c2">{small.map(to)}</div>}
      {boxes.filter((b) => b.as === 'colour' || b.as === 'colours').map(to)}
    </>
  )
}

// ───────────────────────── Furniture and equipment ─────────────────────────

const CLASSES = [
  { value: 'I', label: 'I, earthed' },
  { value: 'II', label: 'II, double insulated' },
  { value: 'III', label: 'III, extra-low voltage' },
] as const
const FUSES = [1, 2, 3, 5, 7, 10, 13]
/** So many of its other colours: a thing may have twenty, most of them a screw or a foot. */
const SOME = 10

function ModelForm({ m, from, spec }: { m: Making; from: Model; spec: ModelSpec }) {
  const round = useMemo(() => isRound(from.spec), [from])
  const others = useMemo(() => tonesIn(from.spec).slice(0, SOME), [from])
  const [letters, setLetters] = useState(spec.code)
  const size: Sizes = m.size ?? { w: from.spec.w, d: from.spec.d, ht: from.spec.ht }
  const set = (what: string, more: Partial<ModelSpec>) => change(what, ({ spec: s }) => ({ spec: { ...(s as ModelSpec), ...more } }))
  const resize = (k: 'w' | 'd' | 'ht', v: number) => {
    const n = Math.min(sizeSpan(from, k)[1], v)
    change(k, () => ({ size: { ...size, [k]: n, ...(round && k !== 'ht' ? { w: (from.spec.w * n) / from.spec[k], d: (from.spec.d * n) / from.spec[k] } : {}) } }))
  }
  const plate = (more: Partial<Elec>, what: string) => set(what, { elec: { ...spec.elec!, ...more } })
  return (
    <>
      <section className="lib-part">
        <h3>Size</h3>
        <div className="grid c3">
          {(round ? (['w', 'ht'] as const) : (['w', 'd', 'ht'] as const)).map((k) => (
            <Size key={k} label={{ w: round ? 'Across' : 'Width', d: 'Depth', ht: 'Height' }[k]} value={size[k]} min={sizeSpan(from, k)[0]} onChange={(v) => resize(k, v)} />
          ))}
        </div>
        {m.size && (
          <button type="button" className="btn sm lib-was" onClick={() => change('size', () => ({ size: undefined }))}>
            <Undo2 size={15} /> The size it was
          </button>
        )}
      </section>
      {(!!from.spec.tints?.length || others.length > 0) && (
        <section className="lib-part">
          <h3>Colours</h3>
          {!!from.spec.tints?.length && <Colours t={from} tints={spec.tints!.map((x) => x.tone)} onPick={(all) => set('tints', { tints: from.spec.tints!.map((x, i) => ({ ...x, tone: all?.[i] ?? x.tone })) })} />}
          {others.length > 0 && (
            <div className="tones" role="group" aria-label={from.spec.tints?.length ? 'Its other colours' : 'The colours in it'}>
              <span className="tiny muted">{from.spec.tints?.length ? 'Its other colours' : 'The colours in it'}, the biggest part first</span>
              <div>
                {others.map((c, i) => (
                  <AnyTone key={c} name={`Colour ${i + 1}`} now={m.tones?.[c] ?? c} on onPick={(v) => change(`tone ${c}`, () => ({ tones: { ...m.tones, [c]: v } }))} />
                ))}
              </div>
            </div>
          )}
        </section>
      )}
      <section className="lib-part">
        <h3>{spec.elec ? 'Its plate and its number' : 'Its number'}</h3>
        <div className="grid c2">
          {spec.elec && (
            <>
              <Select label="Class" className="span2" value={spec.elec.cls} options={CLASSES} onChange={(cls) => plate({ cls }, 'cls')} />
              {spec.elec.cls !== 'III' && spec.elec.plug !== false && (
                <Field label="Fuse in the plug">
                  <select value={spec.elec.fuse ?? ''} onChange={(e) => plate({ fuse: Number(e.target.value) || undefined }, 'fuse')}>
                    <option value="">Not known</option>
                    {FUSES.map((n) => (
                      <option key={n} value={n}>
                        {n} A
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Num label="Power, watts" min={0} dp={0} value={spec.elec.watts} onChange={(n) => plate({ watts: n || undefined }, 'watts')} />
            </>
          )}
          <Field label="Letters before its number" hint={letters === spec.code || freeLetters(letters) ? `${letters}-001 and on` : letters ? 'Those are what something else goes by.' : 'One to four letters.'}>
            <input
              type="text"
              value={letters}
              maxLength={4}
              autoCapitalize="characters"
              autoComplete="off"
              onChange={(e) => {
                const v = e.target.value.toUpperCase().replace(/[^A-Z]/g, '')
                setLetters(v)
                if (v === from.spec.code || freeLetters(v)) set('code', { code: v })
              }}
              onBlur={() => setLetters(spec.code)}
            />
          </Field>
        </div>
      </section>
    </>
  )
}

// ───────────────────────── A finish ─────────────────────────

function FinishForm({ m, from, spec }: { m: Making; from: LibThing & { spec: TextureSpec }; spec: TextureSpec }) {
  const shelf = useShelf()
  // the colours that others of its group come in are the ones that such a thing is to be had in
  const like = useMemo(() => {
    const all = [...shelf.values()].flatMap((t) => (t.group === m.group && t.spec.t === 'texture' ? [t.spec.base.toLowerCase()] : []))
    return [...new Set([from.spec.base.toLowerCase(), ...all])].slice(0, 16)
  }, [shelf, m.group, from])
  const set = (what: string, to: (s: TextureSpec) => TextureSpec) => change(what, ({ spec: s }) => ({ spec: to(s as TextureSpec) }))
  const { look } = spec
  const laid = laidIn(look)
  const one = laid && pieceOf(laid)
  const bonds = laid && bondsOf(laid)
  const piece = (what: string, to: { w?: number; h?: number; joint?: number }) => set(what, (s) => relaid(s, ofPiece(laidIn(s.look)!, to)))
  const joints = laid && ('l' in laid ? { k: 'joint', now: laid.joint } : laid.kind === 'boards' ? undefined : { k: 'joints', now: laid.joints })
  const use = (u: SurfaceUse) => set('use', (s) => ({ ...s, use: s.use.includes(u) ? s.use.filter((x) => x !== u) : [...s.use, u] }))
  return (
    <>
      {look.kind !== 'picture' && (
        <section className="lib-part">
          <h3>Colour</h3>
          <Shade label="All of it" now={spec.base} all={like} onPick={(c) => set('base', (s) => inColour(s, c, from.spec))} />
          {laid && <Shades label={laid.tones.length > 1 ? 'Each of its colours' : 'Its colours'} now={laid.tones} onPick={(tones) => set('tones', (s) => relaid(s, { tones }))} />}
          {joints && <Shade label="The joints" now={joints.now} onPick={(c) => set('joints', (s) => relaid(s, { [joints.k]: c }))} />}
        </section>
      )}
      {laid && one && (
        <section className="lib-part">
          <h3>What it is laid in</h3>
          <div className="grid c3">
            <Mm label={one.h === undefined ? 'Width of each' : 'Length of each'} now={one.w} least={0.01} most={3} onChange={(w) => piece('w', { w })} />
            {one.h !== undefined && <Mm label="Height of each" now={one.h} least={0.01} most={3} onChange={(h) => piece('h', { h })} />}
            <Mm label="Joint" now={one.joint} least={0} most={0.05} onChange={(joint) => piece('joint', { joint })} />
          </div>
          {bonds && <Select label="How it is laid" value={(laid as { bond: string }).bond} options={bonds} onChange={(bond) => set('bond', (s) => relaid(s, { bond }))} />}
        </section>
      )}
      {look.kind === 'picture' && (
        <section className="lib-part">
          <h3>How big it is</h3>
          <Size label="How much the photo shows, from side to side" value={look.w} min={0.05} onChange={(w) => set('photo', (s) => (s.look.kind === 'picture' ? { ...s, look: { ...s.look, w: Math.min(6, w), h: Math.max(0.05, Math.min(6, (s.look.h * Math.min(6, w)) / s.look.w)) } } : s))} />
        </section>
      )}
      <section className="lib-part">
        <h3>What it is for</h3>
        <div className="chip-row" role="group" aria-label="What it is for">
          {USES.map((u) => {
            const on = spec.use.includes(u.id)
            return (
              <button key={u.id} type="button" className={`find-chip ${on ? 'on' : ''}`} aria-pressed={on} disabled={on && spec.use.length === 1} onClick={() => use(u.id)}>
                {u.label}
              </button>
            )
          })}
        </div>
      </section>
      <div>
        {boxesIn(look)
          .filter((x) => x.boxes.length)
          .map((x, i) => (
            <Fold key={`${x.name} ${i}`} title={x.name ?? 'How it is drawn'}>
              <div className="col gap10 lib-in">
                <Boxes boxes={x.boxes} has={(look.kind === 'layers' && x.at !== undefined ? look.layers[x.at] : look) as unknown as Record<string, unknown>} set={(k, v) => set(`${x.at} ${k}`, (s) => drawnSo(s, x.at, k, v))} />
              </div>
            </Fold>
          ))}
      </div>
    </>
  )
}

// ───────────────────────── A piece of a building ─────────────────────────

function PartForm({ spec }: { spec: PartSpec }) {
  if (spec.of === 'piece') return <p className="small muted">Its walls and its rooms are altered on the drawing once it is up, as any others are.</p>
  return (
    <section className="lib-part">
      <h3>How it is made</h3>
      <Boxes boxes={partBoxes(spec)} has={spec as unknown as Record<string, unknown>} set={(k, v) => change(k, ({ spec: s }) => ({ spec: builtSo(s as PartSpec, k, v) }))} usual={spec.of === 'door' ? 'As such doors are' : 'White'} />
    </section>
  )
}

// ───────────────────────── The page ─────────────────────────

/** What is wrong with it, as somebody can do something about it. */
const wrongIn = (m: Making, wrong: readonly string[]): string | undefined => {
  if (!m.name.trim()) return 'It wants a name.'
  if (!wrong.length) return undefined
  return `That cannot be kept as it is. ${wrong[0]}.`
}

export function MakeOwn() {
  const m = useMaking((s) => s.now)!
  const past = useMaking((s) => s.past)
  const shelf = useShelf()
  const mine = thingsIn(useMine())
  const { from, same, spec } = m
  // a big one takes a moment to be worked out afresh, and nobody is to wait for it to type
  const late = useDeferredValue(m)
  const read = useMemo(() => comesTo(late), [late])
  // while something about it will not do, what is shown is how it was before that
  const [good, setGood] = useState<LibThing>()
  if (read.thing && read.thing !== good) setGood(read.thing)
  const shown = read.thing ?? good ?? from
  const groups = useMemo(() => [...new Set([m.group, ...[...shelf.values(), ...mine].flatMap((t) => (t.kind === from.kind ? [t.group] : []))])].sort((a, b) => a.localeCompare(b)), [shelf, mine, m.group, from.kind])
  const wrong = wrongIn(m, late === m ? read.wrong : [])

  // Undo is for this while this is what they are at
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement | null
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z' || at?.matches('input:not([type=range], [type=checkbox], [type=color]), textarea')) return
      e.preventDefault()
      e.stopPropagation()
      back()
    }
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [])

  const leave = () => {
    if (!past.length) put()
    toThing(from.id)
  }
  const keep = () => {
    const { thing, wrong: no } = comesTo(m)
    const why = (same ? cannotChange() : cannotKeep()) ?? wrongIn(m, no)
    if (why || !thing) return act().toast(why ?? 'That cannot be kept as it is.', 6000)
    keepMine(thing)
    put()
    toThing(thing.id)
    if (same) act().toastWith(`${thing.name} is changed. Builds that have it keep the one that they have.`, { label: 'Undo', run: () => keepMine({ ...from, v: thing.v + 1 }) })
    else act().toast(`${thing.name} is in your library.`)
  }
  const drop = () => {
    const was = useMaking.getState()
    put()
    toThing(from.id)
    act().toastWith('Thrown away.', { label: 'Undo', run: () => (useMaking.setState(was), act().setUi({ screen: 'things', thingId: '+' })) })
  }
  return (
    <>
      <div className="topbar">
        <button className="icon-btn" onClick={leave} aria-label={`Back to ${from.name}`} title={`Back to ${from.name}`}>
          <ChevronLeft size={20} />
        </button>
        <div className="title grow ellipsis">{same ? `Change ${from.name}` : `One like ${from.name}`}</div>
        <button className="icon-btn" onClick={back} disabled={!past.length} aria-label="Undo" title="Undo  ( Ctrl+Z )">
          <Undo2 size={18} />
        </button>
        <button className="btn sm primary" onClick={keep} data-tour="own-keep">
          Keep it
        </button>
      </div>
      <div className="page">
        <div className="page-inner lib-thing making">
          <div className="lib-see">
            <Big t={shown} quick />
            {wrong && (
              <p className="small lib-wrong" role="status">
                {wrong}
              </p>
            )}
          </div>
          <div className="lib-about">
            <section className="lib-part">
              <div className="grid c2">
                <Field label="Name" className="span2">
                  <input type="text" value={m.name} maxLength={LIMITS.name} onChange={(e) => change('name', () => ({ name: e.target.value }))} data-tour="own-name" />
                </Field>
                <Field label="What it is, and what else it is called" className="span2" hint="It is found by these words as well.">
                  <textarea rows={2} value={m.words} maxLength={LIMITS.words} onChange={(e) => change('words', () => ({ words: e.target.value }))} />
                </Field>
                <Select label={`Where it is under ${SHELVES.find((s) => s.id === from.kind)?.label}`} className="span2" value={m.group} options={groups} onChange={(group) => change('group', () => ({ group }))} />
              </div>
            </section>
            {spec.t === 'model' && <ModelForm m={m} from={from as Model} spec={spec} />}
            {spec.t === 'texture' && <FinishForm m={m} from={from as LibThing & { spec: TextureSpec }} spec={spec} />}
            {spec.t === 'part' && <PartForm spec={spec} />}
            <button className="btn sm ghost lib-out" onClick={drop}>
              <Trash2 size={16} /> Throw it away
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
